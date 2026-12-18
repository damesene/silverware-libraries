// What every view has beside its picker, as icons (core/place.ts draws them in its bar: core/placechrome.tsx): the
// view's filter (a condition a property, in a panel under the bar: Silverware Table's filter syntax; how many shown on
// it), its sort (a menu: a property and its direction, or the order by hand; the property shown on it), Undo of the
// database's last change, the modules' tools and ⋯ with what the modules add (Properties). Kept in the view's own state
// (`<view>.filter`, `<view>.sort`), as the host's listing keeps them. A drawing of a view has tools of its own; what
// they show is in signals (docs/silverware-preact.md, *State in an island*), the filter's fields' texts and focus the
// place's (`FilterFields`: Preact keeps the fields from one drawing to the next).
import { afterPress, followPresses, pressHeld } from "./press.ts";
import { afterDrawn } from "../../../shared/afterdrawn.ts";
import { writeClipboard } from "../../../shared/clipboard.ts";
import type { Icons } from "../../../shared/icons.tsx";
import type { MenuEntry, MenuNaming } from "../../../shared/menu.tsx";
import { type FieldHelp, filterHelp } from "../domain/filtervalues.ts";
import type { Filter, SortKey } from "../domain/listing.ts";
import type { Database, Item } from "../model/database.ts";
import { isRefused } from "./core.ts";
import { focusGroupList, groupedBy, groupEntry, groupSourceOf } from "./groupmenu.tsx";
import { appliedToViews, type LookOf, type LookPart, type ToAll } from "./applyall.ts";
import { focusPropertyList, propertiesEntry } from "./propertiesmenu.tsx";
import { ICONS } from "./icons.ts";
import { colorable } from "./look.ts";
import type { PlaceContext } from "./module.ts";
import type { PlaceOptions } from "./place.ts";
import type { PlaceUi } from "./placeui.ts";
import { checkedGroups, type PlaceMenuBuilder, type PlaceMenuGroup, placeMenu, ToolMenu } from "./placemenu.ts";
import type { FieldHelpShown, FilterField, ToolsShown } from "./placechrome.tsx";
import type { Data } from "./data.ts";
import type { ViewDefinition, ViewHost } from "./view.ts";
import type { WithTools } from "../views/hosttools.ts";
import { createRef } from "preact";
import { type ReadonlySignal, type Signal, signal } from "@preact/signals";
import { errorText } from "../../../shared/errors.ts";

/**
 * The filter's fields as the place has them, from one drawing of its view to the next (Preact keeps the fields): each
 * field's text as typed or set (a field shows it), the field with the focus and one a press is taking the focus from
 * (its help shown under it), the fields themselves (focused, their selection put back) and their panel
 */
export class FilterFields {
  private readonly texts = signal<ReadonlyMap<string, string>>(new Map());
  /** The field with the focus (or about to take it: its help put in with the panel) */
  readonly focused = signal<string | undefined>(undefined);
  /** The field a press is taking the focus from: its help kept until that press is over (core/press.ts) */
  readonly leaving = signal<string | undefined>(undefined);
  readonly panel = createRef<HTMLDivElement>();
  private readonly inputs = new Map<string, HTMLInputElement>();
  private readonly refs = new Map<string, (input: HTMLInputElement | null) => void>();

  /** A field's text as it shows now (read as drawn: the field follows it) */
  text(key: string): string {
    return this.texts.value.get(key) ?? "";
  }

  /** The texts as they are now, followed by nothing */
  now(): ReadonlyMap<string, string> {
    return this.texts.peek();
  }

  /** Fields' texts set */
  set(texts: Readonly<Record<string, string>>): void {
    const now = this.texts.peek();
    if (Object.entries(texts).every(([key, text]) => now.get(key) === text)) return;
    const next = new Map(now);
    for (const [key, text] of Object.entries(texts)) next.set(key, text);
    this.texts.value = next;
  }

  /** A field as drawn (none where it is not) */
  input(key: string): HTMLInputElement | undefined {
    return this.inputs.get(key);
  }

  /** A field's ref (one per key, so a drawing anew does not give it again) */
  ref(key: string): (input: HTMLInputElement | null) => void {
    let ref = this.refs.get(key);
    if (!ref)
      this.refs.set(
        key,
        (ref = (input) => {
          if (input) this.inputs.set(key, input);
          else this.inputs.delete(key);
        }),
      );
    return ref;
  }
}

/** What the tools are given of their place */
export type ToolsPlace = {
  readonly options: PlaceOptions;
  readonly icons: Icons;
  /** What it has open now (core/placeui.ts; another once taken over: read as drawn) */
  readonly ui: PlaceUi;
  /** Whether it handed what it had open to the place drawn after it: it writes nothing of its tools then */
  readonly handedOver: boolean;
  /** The views on as it was last drawn: those Apply to all views gives to */
  readonly on: readonly ViewDefinition[];
  readonly fields: FilterFields;
  /** A filter's condition written by the place (one at a time), each field left meanwhile by its key, written after it in turn */
  readonly filterWrites: { writing: boolean; readonly again: Map<string, { readonly view: string; readonly input: HTMLInputElement }>; next(): void };
  /** An undo from this place being written, how far */
  readonly undoing: ReadonlySignal<{ readonly done: number; readonly of: number } | undefined>;
  undo(host: ViewHost & WithTools): void;
  /** A module's tool pressed (focused again once the place is drawn anew) */
  pressed(key: string): void;
  /** The place drawn whole */
  render(): Promise<void>;
  /** How many items show, told as the listing changes */
  counted(count: string): void;
  context(doc: Document, database: Database): PlaceContext;
};

/** Color by in ⋯: the properties of options a view may color its items by, None, the one picked checked */
function colorEntry(host: ViewHost, menu: PlaceMenuBuilder, toAll?: ToAll): MenuEntry {
  const eligible = colorable(host.database.peek().properties, (one) => host.type(one));
  const by = eligible.find((one) => one.key === host.look.peek().colorBy);
  const none = eligible.length ? {} : { disabled: "No property of options (a select, a multi-select)" };
  const option = (key: string | undefined, label: string) => menu.item({ label, checked: by?.key === key, run: () => void host.setColorBy(key) });
  return menu.submenu({ label: "Color by", icon: ICONS.color, value: { text: by?.label ?? "None" }, ...none }, () => [
    option(undefined, "None"),
    ...eligible.map((property) => option(property.key, property.label)),
    ...(toAll ? [menu.separator(), menu.item({ label: "Apply to all views", hint: "Every other view of this block colored so", ...toAll })] : []),
  ]);
}

/** A drawing's tools */
export class PlaceTools {
  private readonly doc: Document;
  private readonly columns: readonly { readonly key: string; readonly label: string }[];
  // Why each field's condition does not read
  private readonly problems = signal<ReadonlyMap<string, string>>(new Map());
  // The view's listing as the tools show it, with the fields' texts as their help shows them: shown with the view's
  // drawing it starts, in one frame with it (in SilverBullet each frame putting an element in or taking one out restyles
  // the whole page, its style's `:has()`, measured as the slow part of opening a database), or at once where a key typed
  // starts none
  private readonly listed: Signal<{ readonly filter: Filter; readonly sort: readonly SortKey[]; readonly texts: ReadonlyMap<string, string> }>;
  // The field typed in last (the focus in it, or gone with the place drawn anew), and one shown as typed, not kept yet
  // (left as it is by `sync`, which shows the conditions kept)
  private lastField: string | undefined;
  private held: string | undefined;
  private helpRead: { data: Data; key: string; help: FieldHelp } | undefined;
  private readonly sort: ToolMenu;
  private readonly more: ToolMenu;
  private readonly moduleTools: ToolsShown["modules"];
  private readonly buttons = new Map<string, HTMLButtonElement>();
  private readonly field: ToolsShown["field"];
  // Stopped: its place drawn anew, or what it had open handed over
  private stopped = false;

  constructor(
    private readonly place: ToolsPlace,
    private readonly host: ViewHost & WithTools,
    private readonly view: ViewDefinition,
    // The data its view was last given: every item of the database (the filter's help offers their values)
    private readonly data: () => Data,
    // A condition being typed shown (the view filters by it, nothing written): whether the view is drawn anew by it
    private readonly typing: (key: string, condition: string) => boolean,
    // The view's own entries in ⋯ (its `menu`, given its host and builder); one that throws throws
    private readonly viewMenu: (menu: PlaceMenuBuilder) => unknown,
  ) {
    this.doc = place.options.element.ownerDocument;
    const [listing, database] = [host.listing.peek(), host.database.peek()];
    this.columns = [{ key: "name", label: "Name" }, ...database.properties.map((one) => ({ key: one.key, label: one.label }))];
    this.listed = signal({ filter: listing.filter, sort: listing.sort, texts: place.fields.now() });
    this.sort = this.sortMenu();
    this.more = this.moreMenu();
    place.options.placeDrawn?.(place.context(this.doc, database));
    // The modules' icons, after Undo and before ⋯ (pressed, the place drawn anew: what they show follows)
    this.moduleTools = (place.options.moduleTools?.(place.context(this.doc, database)) ?? []).map((tool) => ({
      key: tool.key,
      icon: tool.icon,
      label: tool.label,
      ...(tool.pressed === undefined ? {} : { pressed: tool.pressed }),
      ref: (button: HTMLButtonElement | null) => void (button ? this.buttons.set(tool.key, button) : this.buttons.delete(tool.key)),
      press: () => {
        place.pressed(tool.key);
        tool.run();
      },
    }));
    this.field = this.fieldEvents();
  }

  private labelOf(key: string): string {
    return this.columns.find((one) => one.key === key)?.label ?? key;
  }

  /** A field's mark of why its condition does not read set: whether it changed */
  private marked(key: string, problem: string | undefined): boolean {
    const now = this.problems.peek();
    if (now.get(key) === problem) return false;
    const next = new Map(now);
    if (problem) next.set(key, problem);
    else next.delete(key);
    this.problems.value = next;
    return true;
  }

  /** The listing and the fields' texts shown as they are now */
  private showListing(): void {
    const listing = this.host.listing.peek();
    this.listed.value = { filter: listing.filter, sort: listing.sort, texts: this.place.fields.now() };
  }

  /** The field whose help shows under it: the one with the focus, else the one a press is taking it from */
  private helped(): string | undefined {
    const { fields } = this.place;
    const key = fields.focused.value ?? fields.leaving.value;
    return key !== undefined && this.columns.some((one) => one.key === key) ? key : undefined;
  }

  // Its hints, its property's values to tick: of every item, read once per data read and field
  private helpOf(key: string): FieldHelp {
    const now = this.data();
    if (this.helpRead?.data !== now || this.helpRead.key !== key) this.helpRead = { data: now, key, help: filterHelp(now.items, now.database, this.place.options.types, key) };
    return this.helpRead.help;
  }

  /**
   * A field's condition shown as it is typed (`typing`: the view filters by it, nothing written), where it reads; its
   * mark and help shown at once where that starts no drawing of the view, else with it (`listed`)
   */
  private preview(key: string, text: string): void {
    const problem = this.host.validateCondition(text);
    this.marked(key, problem);
    if (!problem && this.typing(key, text)) return;
    this.showListing();
  }

  /** What is typed in the field typed in last kept as it changes (core/placeui.ts): its text and selection */
  private typedIn(input: HTMLInputElement): void {
    const key = input.dataset.key!;
    if (key !== this.lastField) return;
    this.place.ui.typing = { key, value: input.value, start: input.selectionStart ?? input.value.length, end: input.selectionEnd ?? input.value.length };
  }

  /**
   * A field's condition kept (written) where it reads (`setFilter` writes nothing where it is kept so already); not by a
   * place that handed over (the next place keeps what was typed), nor from a field gone with its place
   */
  apply(input: HTMLInputElement): boolean {
    const { place, view } = this;
    if (place.handedOver || !input.isConnected) return false;
    const key = input.dataset.key!;
    const text = input.value;
    // (What the field holds is its text: a field drawn anew shows it)
    place.fields.set({ [key]: text });
    const problem = this.host.validateCondition(text);
    this.marked(key, problem);
    if (problem) return false;
    // (One write at a time, the place's, whichever drawing it was asked from: each builds on the block as the last left
    // it. Each field left meanwhile written after it, in turn, by the drawing there is then where it shows the same
    // view (Preact keeps the field): a write drawing a view without `update` anew ends the drawing, never the field's
    // write)
    const writes = place.filterWrites;
    if (writes.writing) {
      writes.again.set(key, { view: view.name, input });
      return false;
    }
    writes.writing = true;
    void this.host.setFilter(key, text).finally(() => {
      writes.writing = false;
      this.showListing();
      if (this.held === key && input.value === (this.host.listing.peek().filter[key] ?? "")) this.held = undefined;
      writes.next();
    });
    return true;
  }

  private showPanel(open: boolean): void {
    this.place.ui.filterOpen = open;
  }

  private sortMenu(): ToolMenu {
    const { host } = this;
    // The sort: the order by hand, or a property (checked where sorted by), each way: the shared menu, as ⋯
    return new ToolMenu(
      this.doc,
      () => "Sort",
      () => {
        const now = host.listing.peek().sort[0];
        const choose = (key: string, direction: "asc" | "desc") => void host.setSort(key ? [{ key, direction }] : []).then(() => this.showListing());
        const option = (key: string, label: string): MenuEntry => ({ kind: "item", label, checked: (now?.key ?? "") === key, run: () => choose(key, key && now?.key === key ? now.direction : "asc") });
        return [
          option("", "Order by hand"),
          { kind: "separator" },
          ...this.columns.map((column) => option(column.key, column.label)),
          { kind: "separator" },
          {
            kind: "segmented",
            label: "Direction",
            key: "direction",
            options: (["asc", "desc"] as const).map((direction) => ({
              icon: direction === "asc" ? ICONS.up : ICONS.down,
              title: direction === "asc" ? "Ascending" : "Descending",
              active: now?.direction === direction,
              run: () => now && choose(now.key, direction),
              ...(now ? {} : { disabled: "In the order by hand: pick a property first" }),
            })),
          },
        ];
      },
    );
  }

  /**
   * A part of how `view` shows its items (its host's now) given to every other
   * view on in this place (as its picker offers them), as each keeps it and where it takes it
   * (core/applyall.ts), in one write of the block; what was given and what was
   * left said
   */
  private async applyToAll(part: LookPart): Promise<void> {
    const { view } = this;
    const { notify } = this.place.options.ui;
    const { entries, given, left } = this.givenToAll(part);
    const what = part === "properties" ? "Visible properties" : part === "group" ? "Grouping" : "Color by";
    const why = left.map((one) => `${one.view.label} (${one.why})`).join(", ");
    if (!given.length) return void notify(`${what} of ${view.label}: no other view takes it${why ? `: ${why}` : ""}`);
    try {
      await this.place.options.state.set(entries);
    } catch (error) {
      return void notify(`${what} of ${view.label} could not be given to the other views: ${errorText(error)}`, { type: "error" });
    }
    notify(`${what} of ${view.label} given to ${given.map((one) => one.label).join(", ")}${why ? `; left: ${why}` : ""}`);
  }

  /** What Apply to all views gives of `part` of the view (its host's now) to the views on in this place, and leaves */
  private givenToAll(part: LookPart): ReturnType<typeof appliedToViews> {
    const { host, view } = this;
    const [shown, listing] = [host.look.peek(), host.listing.peek()];
    const look: LookOf = { shown: shown.shownProperties.map((one) => one.key), colorBy: shown.colorBy, group: groupedBy(view, groupSourceOf(host)), arrangement: listing.groupArrangement };
    return appliedToViews(part, view, look, this.place.on, host.database.peek().properties, (one) => host.type(one).name);
  }

  /**
   * The items shown, as the view orders them, written by a converter onto the clipboard (*Copy as …*), what it gave
   * said. Copied at once, nothing awaited first, so a page over http may still copy from the click (shared/clipboard.ts)
   */
  private copyAs(converter: NonNullable<ReturnType<NonNullable<PlaceOptions["converters"]>>[number]>, items: readonly Item[], database: Database): void {
    const { notify } = this.place.options.ui;
    if (!items.length) return void notify("No item shown: nothing copied");
    let text: string;
    try {
      text = converter.write!(items, database.properties);
      if (typeof text !== "string") throw new Error("its write gave no text");
    } catch (error) {
      notify(`The converter "${converter.name}" did not write: ${errorText(error)}`, { type: "error" });
      return;
    }
    const count = `${items.length} ${items.length === 1 ? "item" : "items"}`;
    writeClipboard(this.doc, text).then(
      () => notify(`${count} copied as ${converter.label.toLowerCase()}`),
      (error) => notify(`Not copied: ${errorText(error)}`, { type: "error" }),
    );
  }

  private moreMenu(): ToolMenu {
    const { place, host, view, doc } = this;
    const database = host.database.peek();
    const { editSource } = place.options;
    // ⋯: the place's menu (core/placemenu.ts): the core's entries (Group where the view is grouped, Edit source), the
    // modules' (Properties) and the view's own, each in a slot by what it does. ⋯ open at Group or Visible properties,
    // what has the focus in its list as it changed something (`ui.menu`: the place drawn anew, or after it for its
    // block, opens it so, the focus put back there)
    const coreGroups = (menu: PlaceMenuBuilder): PlaceMenuGroup[] => {
      const groups: PlaceMenuGroup[] = [];
      // A part of how this view shows given to the others of the block (Apply to all views), where there are others
      // (Its menu not opened again as the block is drawn anew by it: what the lists had the focus of let go first)
      const toAll = (part: LookPart): ToAll | undefined => {
        if (place.on.length < 2) return undefined;
        const { given, left } = this.givenToAll(part);
        const run = () => {
          place.ui.menu = undefined;
          void this.applyToAll(part);
        };
        return given.length ? { run } : { run, disabled: `No other view takes it: ${left.map((one) => `${one.view.label} (${one.why})`).join(", ")}` };
      };
      // (The menu handed on as it is, to the place drawn anew by the change: drawn anew in place there, not opened again)
      const changing = (at: NonNullable<PlaceUi["menu"]>) => {
        place.ui.menu = at;
        place.ui.held = more.handOn();
      };
      const properties = propertiesEntry(view, host, menu, (focus) => changing({ properties: focus }), toAll("properties"));
      if (properties) groups.push(menu.slot.view([properties]));
      const group = groupEntry(view, host, menu, (focus) => changing({ group: focus }), toAll("group"));
      if (group) groups.push(menu.slot.view([group]));
      if (view.colors !== false) groups.push(menu.slot.view([colorEntry(host, menu, toAll("colorBy"))]));
      const copies = (place.options.converters?.() ?? []).filter((one) => one.write);
      if (copies.length) groups.push(menu.slot.data(copies.map((one) => menu.item({ label: `Copy as ${one.label.toLowerCase()}`, icon: ICONS.copy, hint: `The items listed (those Load more has not drawn yet too), as ${one.label.toLowerCase()} on the clipboard`, run: () => this.copyAs(one, host.items.peek(), database) }))));
      if (editSource) groups.push(menu.slot.source([menu.item({ label: "Edit source", icon: ICONS.source, hint: "Show the block's text, to edit it as markdown", run: editSource })]));
      const remove = place.options.deleteDatabase;
      if (remove) groups.push(menu.slot.remove([menu.item({ label: "Delete database…", icon: ICONS.remove, hint: "The database, its items and its views, asked first", danger: true, run: () => remove(database.id, database.name) })]));
      return groups;
    };
    // The view's own (the user's too): asked as the menu opens, what it gives checked; failing, said and left out, the others shown
    const viewGroups = (menu: PlaceMenuBuilder): readonly PlaceMenuGroup[] => {
      if (!view.menu) return [];
      let made: unknown;
      try {
        made = this.viewMenu(menu);
      } catch (error) {
        place.options.ui.notify(`The view "${view.label}"'s menu failed: ${errorText(error)}`, { type: "error" });
        return [];
      }
      const checked = checkedGroups(made);
      if (typeof checked === "string") {
        place.options.ui.notify(`The view "${view.label}": ${checked}`, { type: "error" });
        return [];
      }
      return checked;
    };
    const moduleGroups = (menu: PlaceMenuBuilder) => place.options.moduleMenu?.(place.context(doc, database), menu) ?? [];
    // The database named in the menu's title: a pencil (its name only, in its record: its id, by which blocks show it, stays)
    const naming = (): MenuNaming => ({
      name: database.name,
      label: "Rename the database",
      save: async (name) => {
        const result = await place.options.core.renameDatabase(database.id, name);
        // (Drawn whole: the name is in the place's head, which a view's update leaves)
        if (!isRefused(result)) await place.render();
        return isRefused(result) && result.cause === "invalid" ? result.problem : undefined;
      },
    });
    // (Always there: the database's name at least)
    const more: ToolMenu = placeMenu(doc, () => database.name, (menu) => [...coreGroups(menu), ...moduleGroups(menu), ...viewGroups(menu)], { naming, closed: () => void Object.assign(place.ui, { menu: undefined, held: undefined }) });
    return more;
  }

  /** The controls as the view's state has them now (a header's sort, a filter set by the view itself), and how many items show */
  sync(): void {
    const { host, place } = this;
    const [items, total] = [host.items.peek(), host.total.peek()];
    place.counted(items.length === total ? String(total) : `${items.length} of ${total}`);
    const { filter } = host.listing.peek();
    // (The field with the focus as told, where it has it still: one taken out of the page, or hidden, tells nothing)
    const focused = place.fields.focused.peek();
    const typedIn = focused !== undefined && place.fields.input(focused) === this.doc.activeElement ? focused : undefined;
    const texts: Record<string, string> = {};
    for (const { key } of this.columns) {
      if (key === typedIn || key === this.held) continue;
      texts[key] = filter[key] ?? "";
      // (What it shows now is the condition kept, which reads: a mark of one typed before goes)
      this.marked(key, undefined);
    }
    place.fields.set(texts);
    this.showListing();
  }

  /** The place drawn anew: what is open closed (what was typed and not kept yet is the next place's to keep, handed over as typed) */
  stop(): void {
    this.stopped = true;
    this.sort.close();
    this.more.close();
  }

  /**
   * What it has open checked against the focus now: the field typed in only while the focus is in it, or went with the
   * place (to nothing)
   */
  settle(): void {
    const active = this.doc.activeElement;
    const input = this.lastField === undefined ? undefined : this.place.fields.input(this.lastField);
    if (!input || !(active === input || !active || active === this.doc.body || !input.isConnected)) this.place.ui.typing = undefined;
    // (Kept: its text and selection as the field has them now, a caret moved by no key nor press, a text set by `sync`)
    else this.typedIn(input);
  }

  /**
   * Shown as it has it open (drawn anew, or handed over): the panel open, the field as typed (the focus and the
   * selection in it; shown as typed where it differs from the condition kept, kept once the field is left), ⋯ open at
   * its list, the focus where it was. Done once what it opens is drawn
   */
  async restore(from: PlaceUi): Promise<void> {
    const { place, doc } = this;
    const { fields } = place;
    const typing = from.typing;
    const known = !!typing && this.columns.some((one) => one.key === typing.key);
    if (typing && known) fields.set({ [typing.key]: typing.value });
    // (The field to be focused helped as the panel is drawn, its help put in with the panel: the focus restyles the page
    // once for both, where its help put in after it, as the focus is told, restyled it all again)
    const focusing = from.filterOpen && known ? typing!.key : undefined;
    if (focusing !== undefined) fields.focused.value = focusing;
    if (from.filterOpen) this.showPanel(true);
    await drawnNow();
    // (Stopped meanwhile, or what it had open handed to the place drawn after it: that one's to show now, the help of a
    // field this one was about to focus gone)
    if (this.stopped || place.handedOver || place.ui !== from) {
      if (focusing !== undefined && fields.focused.peek() === focusing) fields.focused.value = undefined;
      return;
    }
    const input = typing && known ? fields.input(typing.key) : undefined;
    if (typing && input?.isConnected) input.focus({ preventScroll: true });
    // (Not focused after all: its help goes)
    if (focusing !== undefined && doc.activeElement !== input && fields.focused.peek() === focusing) fields.focused.value = undefined;
    if (typing && known) {
      this.lastField = typing.key;
      if (input?.isConnected) {
        input.setSelectionRange(typing.start, typing.end);
        // (Kept as it is now: its focus told it before its selection was put back)
        this.typedIn(input);
      }
      if (typing.value !== (this.host.listing.peek().filter[typing.key] ?? "")) {
        this.held = typing.key;
        this.preview(typing.key, typing.value);
      }
    }
    const at = from.menu;
    const handed = from.held;
    from.held = undefined;
    if (at) {
      const labels = ["group" in at ? "Group" : "Visible properties"];
      // (Handed on, still open: taken as it is, drawn anew in place; else opened again. Kept for the next drawing where
      // a change after the one drawn now waits for it)
      const shown = handed?.menu?.isOpen ? this.more.adopt(handed, labels) : this.more.openAt(labels);
      if (handed?.waiting && handed.owner === this.more) from.held = handed;
      if (!shown) from.menu = undefined;
      // (Its content drawn a moment after it is shown)
      else afterDrawn(() => ("group" in at ? focusGroupList(shown, at.group) : focusPropertyList(shown, at.properties)));
    }
  }

  /** A module's tool given the focus (pressed, the place drawn anew: the keys go on from there) */
  focusTool(key: string): void {
    this.buttons.get(key)?.focus({ preventScroll: true });
  }

  private fieldEvents(): ToolsShown["field"] {
    const { place, doc } = this;
    const { fields } = place;
    return {
      // Shown as it is typed; kept (written) once the field is left, by Enter or Esc too: no write, and so no block drawn
      // anew, while it is typed in
      input: (input) => {
        const key = input.dataset.key!;
        this.held = key;
        fields.set({ [key]: input.value });
        this.typedIn(input);
        // (Its help ticks what it names now)
        this.preview(key, input.value);
      },
      // (Its caret kept as it moves: a key, a press, a selection)
      caret: (input) => this.typedIn(input),
      // (Changed and left: `change`; left with a condition shown as handed over by the place before, which no change of
      // this field's own typed: `blur`. Either a second time writes nothing, kept so already)
      changed: (input) => void this.apply(input),
      // (Its typing ended as the focus leaves it for an element out of the panel, before the write: the block it writes
      // may be drawn anew before that focus is told out, its field gone and no focusout told, and the place drawn for it
      // would take the typing and focus the field again. Gone to nothing, it went with the place: the typing kept)
      blurred: (input, event) => {
        if (this.leftPanel(event)) this.typingEnded();
        void this.apply(input);
      },
      key: (input, event) => {
        if (event.key === "Enter") this.apply(input);
        // (Esc leaves the field, applied as it is left, and goes no further: not out of full screen. Its typing ended first:
        // its blur goes to nothing, as a field going with its place, and the place drawn for the block it writes would
        // focus it again)
        if (event.key === "Escape") {
          event.preventDefault();
          this.typingEnded();
          input.blur();
        }
      },
      focusIn: (event) => {
        if (!(event.target instanceof HTMLInputElement)) return;
        const key = event.target.dataset.key!;
        this.lastField = key;
        this.typedIn(event.target);
        fields.leaving.value = undefined;
        followPresses(doc);
        fields.focused.value = key;
      },
      // The focus gone elsewhere by the user (not with the place, drawn anew: no element then): no typing to go on with;
      // the help goes with the focus
      focusOut: (event) => {
        const next = event.relatedTarget as Node | null;
        if (next && fields.panel.current?.contains(next)) return;
        // (Left by a press: its help, in the flow above the items, stays until the press is over, so what was pressed is
        // still under the pointer as the press ends: an item's name, Open, a card)
        const left = event.target instanceof HTMLInputElement ? event.target.dataset.key : undefined;
        if (left !== undefined && pressHeld(doc)) {
          fields.leaving.value = left;
          afterPress(doc, () => {
            if (fields.leaving.peek() === left) fields.leaving.value = undefined;
          });
        }
        // (The help goes as it is drawn next, in a microtask: once what took the focus is done: a write's block drawn
        // anew, SilverBullet's editor focused as it puts the new block in, took the place out of the page by then, where
        // a drawing costs no style, as it did in the same step, the page restyled whole as the place was then taken out)
        if (left !== undefined && fields.focused.peek() === left) fields.focused.value = undefined;
        if (this.leftPanel(event)) this.typingEnded();
      },
    };
  }

  /** The focus gone from the panel to an element out of it, by the user (gone to nothing, it went with the place drawn anew: not left) */
  private leftPanel(event: FocusEvent): boolean {
    const next = event.relatedTarget;
    return next instanceof Node && !this.place.fields.panel.current?.contains(next);
  }

  /** No field typed in: none to go on with, nor to hand to the place drawn next */
  private typingEnded(): void {
    this.lastField = undefined;
    this.place.ui.typing = undefined;
  }

  /** The help of a field: a press of it puts its text into the field as typed (shown, written once the field is left) */
  private fieldHelp(key: string, text: string): FieldHelpShown {
    const { hints, values } = this.helpOf(key);
    const apply = (made: string) => {
      const input = this.place.fields.input(key);
      if (!input) return;
      this.place.fields.set({ [key]: made });
      // (The field's text drawn: its caret at its end, as typed)
      afterDrawn(() => {
        if (!input.isConnected) return;
        input.setSelectionRange(made.length, made.length);
        if (this.doc.activeElement !== input) input.focus({ preventScroll: true });
        this.typedIn(input);
      });
      this.held = key;
      if (key === this.lastField) this.place.ui.typing = { key, value: made, start: made.length, end: made.length };
      this.preview(key, made);
    };
    return { key, text, hints, values, apply };
  }

  /** What the tools show, read as they are drawn (the signals read their subscriptions) */
  shown(): ToolsShown {
    const { place } = this;
    const { filter, sort, texts } = this.listed.value;
    const by = sort[0];
    const problems = this.problems.value;
    const open = place.ui.filterOpen;
    const helped = open ? this.helped() : undefined;
    return {
      filter: { conditions: Object.keys(filter).map((key) => this.labelOf(key)), open, press: () => this.pressFilter() },
      sort: { by: by && { label: this.labelOf(by.key), direction: by.direction }, menu: this.sort },
      undo: { at: place.undoing.value, press: () => place.undo(this.host) },
      modules: this.moduleTools,
      more: this.more,
      fields: this.columns.map((column): FilterField => ({ key: column.key, label: column.label, problem: problems.get(column.key) })),
      help: helped === undefined ? undefined : this.fieldHelp(helped, texts.get(helped) ?? ""),
      panel: place.fields.panel,
      text: (key) => place.fields.text(key),
      fieldRef: (key) => place.fields.ref(key),
      field: this.field,
    };
  }

  private pressFilter(): void {
    const open = !this.place.ui.filterOpen;
    this.showPanel(open);
    const first = this.columns[0];
    if (!open || !first) return;
    // (Its first field focused once the panel shows, where the focus went nowhere else meanwhile)
    const from = this.doc.activeElement;
    afterDrawn(() => {
      if (this.doc.activeElement === from) this.place.fields.input(first.key)?.focus({ preventScroll: true });
    });
  }
}

/** Once what the state changed just before is drawn (shared/afterdrawn.ts) */
export function drawnNow(): Promise<void> {
  return new Promise((resolve) => afterDrawn(resolve));
}
