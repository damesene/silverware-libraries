// The peek's panel: an item over the right of the editor's area, as Notion's
// side peek (docs/silverware-database.md, *peek*): its name, its properties
// edited as the views edit them (views/editors.tsx), its body as markdown text
// in a field of ours, *Open* (its page). Silverware Core's side panel (its
// frame, place, width and keys: `overlays.openSidePanel`), what it shows in a
// box of its own that scrolls; Esc and a press beside it closing it. It reads
// and writes through the module's host (the core), the database's schema read
// anew with the item.
//
// Drawn by Preact (docs/silverware-preact.md, *State in an island*): what it shows is the panel's state in signals (the
// item shown, `Showing`: the item and schema as drawn, what the view it was opened from hides, the order a row was
// dragged into, a body kept; the value being edited, the picker open, the name as typed), drawn by Preact as it changes
// in the core's side panel's tree (a `Part` in the box that scrolls), every element kept across drawings of one item and
// made anew for another. What follows a drawing (the focus on what moved, the field placed) is a layout effect of the
// part drawing it, or waits for it (`afterDrawn`); elements are known by refs. The content's field is a `TextEditor`
// (shared/editor.ts) Preact never touches: the box's last child, after what Preact draws, put there by the note's layout
// effect.
//
// Nothing lost: a value is written as its field is left (the core writes it
// only where the item is still as read); the body only where it is still as
// it was read (`was`). A body not written stays in its field with why, and
// the panel stays open over it (closed, switched, Esc, a press beside: none
// takes it away) until it is written or the user agrees to load the body as it
// is now. A change made elsewhere draws the panel anew once nothing in it is
// being edited.
import { overlays, type SidePanel } from "silverware-core";
import { type EditorLook, type LinkOpening, type TextEditor } from "../../../../shared/editor.ts";
import { type ComponentChildren, Fragment } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { type Signal, signal } from "@preact/signals";
import { afterDrawn } from "../../../../shared/afterdrawn.ts";
import { Part } from "../../../../shared/part.tsx";
import { composing } from "../../../../shared/keys.ts";
import { byTouch } from "../../views/pointer.ts";
import type { Result } from "../../core/core.ts";
import { isRefused } from "../../views/refused.ts";
import type { ItemOpening, ModuleHost, OpenedFrom } from "../../core/module.ts";
import { samePart } from "../../domain/itempart.ts";
import { textOf, typeOf } from "../../domain/listing.ts";
import type { Database, Item, ItemLook, Property, Value } from "../../model/database.ts";
import { type EditingHost, hasEditor, toggle } from "../../views/editors.tsx";
import { HOST_TOOLS, type WithTools } from "../../views/hosttools.ts";
import type { ReadonlySignal } from "@preact/signals";
import { VIEW_ICONS } from "../../views/icons.tsx";
import type { PropertiesOffer } from "../properties/index.ts";
import { type LookPicked, LookPicker, LookRow } from "./look.tsx";
import { keepFocus, PeekRow, run } from "./row.tsx";
import { errorText } from "../../../../shared/errors.ts";

// How long after a press beside the panel its click is waited for (a press moved away, a drag, has none); the core's wait
// for a press's end is kept alike (core/press.ts)
export const CLICK_WAIT_MS = 400;
// How far a press beside the panel moves before it is a drag (a card or a row dragged to its place), which leaves it open
const DRAG_MOVE = 6;

/** An item with a value set (undefined: taken off), as the panel shows it once it wrote it */
function withValue(item: Item, key: string, value: Value | undefined): Item {
  const { [key]: _gone, ...others } = item.values;
  return { ...item, values: value === undefined ? others : { ...others, [key]: value } };
}

type ValueEdit = { readonly key: string; readonly type: string; readonly item: Item };

/** What a row draws and edits its value with: the item shown's host, as a view's (the kit's part with it) */
export type EditorHost = EditingHost & WithTools;

/** One showing of an item: what it draws in signals (a change draws it), the rest plain */
export class Showing {
  // The item as drawn: what a value edited is written against (changed since, the write is refused, never applied over it)
  private readonly itemShown: Signal<Item>;
  private readonly schemaShown: Signal<Database>;
  // A body typed and not written (changed since read, or refused): kept in its field through every drawing, with why, until written or loaded anew
  private readonly keptShown = signal<{ readonly text: string; readonly why: string } | undefined>(undefined);
  // What the view it was opened from hid as the panel was last drawn anew (`anew`): the rows marked so
  private readonly viewShown = signal<{ readonly label: string; readonly hidden: ReadonlySet<string> } | undefined>(undefined);
  // The properties' order a row was dragged into, drawn until its move is written (none: the schema's)
  private readonly orderShown = signal<readonly string[] | undefined>(undefined);
  // The item as last read: what the body is written to (its own check is `was`)
  latest: Item;
  // The body as read as the panel opened or last wrote it, what a write is checked against; undefined until read
  body: { readonly was: string | undefined } | undefined = undefined;
  // A change made elsewhere while something in the panel was edited: drawn anew once nothing is
  stale = false;
  // A move written while the drawing was put off: the order it was let go in drawn until the schema written is (`anew`)
  orderHeld = false;
  // What the view it was opened from hides, as drawn with (`hiddenKey`)
  hiddenAt?: string;
  // The body's field: made once for the item shown and left in place as the rest is drawn anew, so a value written shows at
  // once while the body is typed in (drawn anew under it, the field lost its focus and what was typed)
  field?: { readonly body: TextEditor; readonly write: () => void };
  // Whether the field waits for the content read (`readBody` fills only such a field): read only, marked
  reading = true;

  constructor(
    // Which showing of an item it is: what Preact draws is made anew for another (an item's first drawing whole)
    readonly id: number,
    readonly database: string,
    item: Item,
    schema: Database,
    // Where the focus was as the panel opened: given back as it closes
    readonly opener: Element | null,
    // Just added (+ New): the focus goes back to it in its view as the panel closes, whatever opened it (a day's +)
    readonly added: boolean,
    // The view it was opened from, followed live: the properties it hides marked (none: nothing marked)
    readonly from: OpenedFrom | undefined,
    // The page's look of what its content field draws (a task's box, a hashtag), read as it was asked to be shown
    readonly look: EditorLook | undefined,
  ) {
    this.itemShown = signal(item);
    this.schemaShown = signal(schema);
    this.latest = item;
  }

  get item(): Item {
    return this.itemShown.value;
  }
  set item(item: Item) {
    this.itemShown.value = item;
  }
  get schema(): Database {
    return this.schemaShown.value;
  }
  set schema(schema: Database) {
    this.schemaShown.value = schema;
  }
  get kept(): { readonly text: string; readonly why: string } | undefined {
    return this.keptShown.value;
  }
  set kept(kept: { readonly text: string; readonly why: string } | undefined) {
    this.keptShown.value = kept;
  }
  get view(): { readonly label: string; readonly hidden: ReadonlySet<string> } | undefined {
    return this.viewShown.value;
  }
  set view(view: { readonly label: string; readonly hidden: ReadonlySet<string> } | undefined) {
    this.viewShown.value = view;
  }
  get order(): readonly string[] | undefined {
    return this.orderShown.value;
  }
  set order(order: readonly string[] | undefined) {
    this.orderShown.value = order;
  }
}

/** A content's field waiting for the content read (`readBody` fills only such a field): read only, marked */
function toRead(shown: Showing, body: TextEditor): void {
  shown.reading = true;
  body.readOnly = true;
  body.element.dataset.reading = "";
  body.setPlaceholder("Reading…");
}

/**
 * The focus given back to what opened the panel; where its view drew it anew meanwhile (a write shown), to the item
 * shown (`item`, its key as followed) where the opener was one of it or it was just added (`added`, its opener the +
 * pressed): its element (`data-item`) in the nearest of what held the opener that is still there and has it (a view
 * keeping its elements: the opener's own holder, a calendar's day under its +, still there without the item's bar)
 */
function focusOpener(opener: Element | null | undefined, item: string | undefined, added: boolean): void {
  // (Not on a device worked by a finger: no keys go on from it, and the focus in the page's editor makes it scroll to its
  // cursor, the page's top where it has none)
  if (!(opener instanceof HTMLElement) || byTouch(opener.ownerDocument.defaultView)) return;
  if (opener.isConnected && !(added && !opener.closest("[data-item]"))) return opener.focus({ preventScroll: true });
  if (item === undefined || (!added && !opener.closest("[data-item]"))) return;
  const again = openerHolders
    .get(opener)
    ?.filter((one) => one.isConnected)
    .map((one) => one.querySelector<HTMLElement>(`[data-item="${CSS.escape(item)}"]`))
    .find((one) => one !== null);
  // (Not drawn, where its view does not list it: the opener still there has it)
  if (!again) return void (opener.isConnected && opener.focus({ preventScroll: true }));
  (again.matches("button, a, [tabindex]") ? again : (again.querySelector<HTMLElement>("button, a, [tabindex]") ?? again)).focus({ preventScroll: true });
}

// What held an opener as it opened the panel, nearest first: a removed element no longer knows it
const openerHolders = new WeakMap<Element, Element[]>();



export class PeekPanel {
  // The item shown (none: the panel closed): drawn as it changes
  private readonly current = signal<Showing | undefined>(undefined);
  // Silverware Core's side panel, while it is open
  private panel: SidePanel | undefined;
  // What it shows, in the panel: the box that scrolls
  private element: HTMLElement | undefined;
  private readonly stops: (() => void)[] = [];
  // The body's write going on (the field left): waited for before the panel closes or shows another item
  private writing: Promise<void> = Promise.resolve();
  // Writes of a value or the name going on (their editors left): waited for with the body's before the item is removed
  private readonly edits = new Set<Promise<unknown>>();
  // The panel's own writes of its item, one after another: each from the item as the one before it left the panel (`own`)
  private queue: Promise<unknown> = Promise.resolve();
  // Properties moved by the keyboard, one after another: each from the schema as the one before it wrote it (pressed
  // again before, a move read the schema the one before was changing, and was refused as changed elsewhere)
  private moves: Promise<unknown> = Promise.resolve();
  // Items asked to be shown, counted: a press beside the panel closes it only where it asked for none (`beside`)
  private asked = 0;
  // A press beside the panel being followed to its end (its listeners, its timers): ended as the panel goes or another comes
  private pressBeside: (() => void) | undefined;
  // Closing as a press beside it ended: the focus that press put elsewhere (the page's text, a cell's editor) is left there
  private closingByPress = false;
  // The item being removed (asked, written): a second press of the bin meanwhile asks nothing
  private removing = false;
  // A question asked of the user: presses meanwhile are theirs, not beside the panel
  private asking = false;
  // Writes of the body going on: a body read meanwhile is not put in its field (it would replace what is being written)
  private bodyWrites = 0;
  // When the user was last told a body kept stops the panel going (a press beside, then the press's own open: told once)
  private toldKept = 0;
  // The look's picker open over the item's name (closed as the panel is drawn anew)
  private readonly picker = signal<LookPicked | undefined>(undefined);
  // The value being edited in its row (the item it opened on): one at a time
  private readonly valueEdit = signal<ValueEdit | undefined>(undefined);
  // Showings of an item counted (`Showing.id`)
  private showings = 0;
  // The name's field as typed (its text drawn from it): set to the item's as the panel is drawn anew, back to the one last
  // written by Esc (`settledName`)
  private readonly name = signal("");
  // What the panel draws, known by refs: its name's field, its top, its properties' list, + Add a property, the look's
  // buttons, and each row's grip, label and value (`parts`, by `<part>:<key>`)
  private readonly nameField = { current: null as HTMLInputElement | null };
  private readonly top = { current: null as HTMLDivElement | null };
  private readonly list = { current: null as HTMLDivElement | null };
  private readonly addProperty = { current: null as HTMLButtonElement | null };
  private readonly lookButtons = { icon: { current: null as HTMLButtonElement | null }, color: { current: null as HTMLButtonElement | null } };
  private readonly parts = new Map<string, HTMLElement>();
  private readonly partOf = new WeakMap<Element, string>();
  private readonly partRefs = new Map<string, (element: HTMLElement | null) => void>();
  // The part of a row (or the name) that has the focus, by its key in `parts`: focused again where a drawing moved or made
  // it anew (a row moved by Alt+arrows), as told by the box's focus events
  private focused: string | undefined;

  constructor(private readonly host: ModuleHost) {}

  /** The item shown (its showing), read as drawn and as acted on */
  private get shown(): Showing | undefined {
    return this.current.value;
  }
  private set shown(shown: Showing | undefined) {
    this.current.value = shown;
  }

  get item(): Item | undefined {
    return this.shown?.item;
  }

  /** A part as drawn now (none: not in the page) */
  private partNow(part: string): HTMLElement | undefined {
    const element = this.parts.get(part);
    return element?.isConnected ? element : undefined;
  }

  /** The ref of a row's part (`grip`, `label`, `value`), the same function for the same part: what the panel focuses by */
  partRef(part: string): (element: HTMLElement | null) => void {
    let made = this.partRefs.get(part);
    if (!made)
      this.partRefs.set(
        part,
        // (Never taken off as a part goes: a row drawn anew may set its new element before its old one is let go, so a
        // part is looked up as one still in the page, `partNow`)
        (made = (element) => {
          if (!element) return;
          this.parts.set(part, element);
          this.partOf.set(element, part);
        }),
      );
    return made;
  }

  /**
   * An item shown; another shown before is left first (its field written), unless its body typed could not be written:
   * then it stays. One just added (`how.added`) has its name selected, to be typed over
   */
  async show(item: Item, database: string, from?: OpenedFrom, how?: ItemOpening): Promise<void> {
    this.asked++;
    // (What opened it: the panel's first opener while it shows, but an item just added its own, its row in the view)
    const opener = (how?.added ? undefined : this.shown?.opener) ?? this.host.document.activeElement;
    if (opener) {
      const holders: Element[] = [];
      for (let one = opener.parentElement; one; one = one.parentElement) holders.push(one);
      openerHolders.set(opener, holders);
    }
    if (!(await this.leave())) return;
    // (The page's look of what its content field draws read with it: the field is made at once as it is drawn)
    const [read, look] = await Promise.all([this.host.database(database), this.host.fieldLook?.().catch(() => undefined)]);
    if (!read) return;
    // (The item before's field let go: its editor's own listeners with it, taken out at once, before what Preact draws is
    // made anew for this item)
    this.shown?.field?.body.destroy();
    this.shown?.field?.body.element.remove();
    this.valueEdit.value = undefined;
    this.focused = undefined;
    const shown = new Showing(++this.showings, database, item, read.value, opener, !!how?.added, from, look);
    if (this.host.itemBodies) shown.field = this.newField(shown);
    // (The view it was opened from followed: what it hides marked anew as it changes)
    this.stopFrom?.();
    this.stopFrom = from?.onChange(() => this.followFrom());
    this.shown = shown;
    this.anew(shown);
    if (!this.element) this.open();
    void this.readBody();
    await drawn();
    if (this.shown !== shown) return;
    // (The top's height known once the panel is in the page: on its first drawing it was not yet)
    this.topDrawn();
    // (The panel, not its name: on a phone a field focused brings the keyboard up; but an item just added is named first)
    const name = how?.added ? this.nameField.current : undefined;
    if (name) {
      name.focus({ preventScroll: true });
      name.select();
    } else this.element?.focus({ preventScroll: true });
  }

  /** Closed, once the field being edited is written; not where a body typed could not be written (said beside it): false then */
  async close(): Promise<boolean> {
    if (!this.element) return true;
    if (!(await this.leave())) return false;
    this.remove();
    return true;
  }

  /**
   * The module stopped: closed whatever is shown; a body typed and not left yet written as leaving it would (the core
   * outlives the module: it is kept as Space Lua loads again), said with its text only where that write fails, as a body
   * kept from before is, nothing else can keep it
   */
  stop(): void {
    const shown = this.shown;
    const field = this.element && shown?.field ? shown.field.body : undefined;
    // (A body typed and not left yet: not every browser blurs a field as it goes)
    const typed = shown && field && !shown.reading && shown.body && field.getText() !== (shown.body.was ?? "") ? field.getText() : undefined;
    const inField = shown && field && !shown.reading ? field.getText() : undefined;
    const lost = (text: string, why: string) => this.host.ui.notify(`Silverware Database: the content typed for "${shown!.item.name}" was not written (${why}). It was:\n${text}`, { type: "error" });
    if (shown?.kept) lost(inField ?? shown.kept.text, shown.kept.why);
    else if (shown && typed !== undefined) {
      const was = shown.body?.was;
      // (After a write going on; the body then as written, so the field's own write as it goes finds nothing to write)
      this.writing = this.writing
        .then(() => this.host.core.setBody(shown.database, shown.item, typed, was))
        .then(
          (result) => {
            if (isRefused(result)) {
              if (result.cause !== "unchanged") lost(typed, result.problem);
              return;
            }
            shown.body = { was: typed };
            // (The places showing it drawn anew, as a body written as it is left does)
            this.host.refreshPlaces(shown.database);
          },
          (error) => lost(typed, errorText(error)),
        )
        .catch(() => undefined);
    }
    this.remove();
  }

  // The view the item shown was opened from, listened to
  private stopFrom: (() => void) | undefined;

  /** The view the item was opened from changed (another shown, Visible properties): drawn anew where what it hides did, once nothing is edited */
  private followFrom(): void {
    const shown = this.shown;
    if (!shown || hiddenKey(shown) === shown.hiddenAt) return;
    if (this.drawingPutOff()) shown.stale = true;
    else this.anew(shown);
  }

  /** The database changed (here or elsewhere): the item and the schema read anew, drawn anew where nothing is edited now, else once it is not */
  async follow(): Promise<void> {
    const shown = this.shown;
    if (!shown) return;
    const [read, items] = await Promise.all([this.host.database(shown.database), this.host.items(shown.database)]);
    if (this.shown !== shown || !read) return;
    const now = items.find((one) => one.key === shown.item.key);
    if (!now) {
      // (Removed, here or elsewhere: nothing of it to show, unless a body typed is kept: shown until it is taken)
      if (!this.editing() && !shown.kept) return this.remove();
      shown.stale = true;
      return;
    }
    shown.latest = now;
    // (Its values compared too: a system property's change with no change of the item's own, its order as another moves past it)
    if (now.revision === shown.item.revision && JSON.stringify(now.values) === JSON.stringify(shown.item.values) && JSON.stringify(read.value) === JSON.stringify(shown.schema)) return;
    // A value or the name edited: drawn once it is not, the item kept as drawn meanwhile (a value written from it is checked
    // against it); the body typed in is no reason, as it is not drawn anew
    if (this.drawingPutOff()) {
      shown.stale = true;
      return;
    }
    shown.item = now;
    shown.schema = read.value;
    this.anew(shown);
    void this.readBody();
  }

  /** The field being edited left (written by its own handlers), the body's write waited for: whether the panel may go (no body typed kept) */
  private async leave(): Promise<boolean> {
    const active = this.host.document.activeElement;
    const shown = this.shown;
    const field = shown?.field;
    if (this.element && active instanceof HTMLElement && this.element.contains(active)) active.blur();
    // (Its content changed with its editor never focused, so never left: a file's look picked in its menu, the focus on the
    // menu's button; written now, after a write its blur began, if any: one in turn, nothing left to write then)
    if (this.element && shown && field && !shown.reading && field.body.getText() !== (shown.body?.was ?? "")) field.write();
    await this.writing;
    // (A value or the name being written too: done, with its following, before another item is shown)
    await Promise.all([...this.edits]).catch(() => undefined);
    const now = this.shown;
    if (!now?.kept) return true;
    // Not taken away: the field and its note shown, the user told (once for one press)
    this.anew(now);
    if (this.element && now.field) now.field.body.focus();
    if (Date.now() - this.toldKept > 1500) this.host.ui.notify("The content typed was not written: copy it, or load the content as it is now, before you leave it", { type: "error" });
    this.toldKept = Date.now();
    return false;
  }

  private remove(): void {
    if (!this.element) return;
    for (const stop of this.stops.splice(0)) stop();
    this.stopFrom?.();
    this.stopFrom = undefined;
    this.picker.value = undefined;
    this.valueEdit.value = undefined;
    this.focused = undefined;
    const opener = this.shown?.opener;
    // (The item as followed: a rename may have given it another key)
    const item = this.shown?.latest.key;
    const added = !!this.shown?.added;
    const panel = this.panel;
    // (Where a press beside it closed it and put the focus on something of its own: given back to the opener, that took
    // the focus from it, ended a cell's editor it opened and sent what is typed into a button)
    const active = this.host.document.activeElement;
    const focusedElsewhere = this.closingByPress && active !== null && active !== this.host.document.body && !panel?.element.contains(active);
    this.shown?.field?.body.destroy();
    this.panel = undefined;
    this.element = undefined;
    this.shown = undefined;
    // (What it drew unmounted with the panel's tree: nothing of it seen meanwhile)
    panel?.close();
    if (!focusedElsewhere) focusOpener(opener, item, added);
  }

  private open(): void {
    const doc = this.host.document;
    // Nothing edited any more: a change made meanwhile drawn
    const focusLeft = (event: FocusEvent) => {
      // (The part that had the focus no longer has it where the focus went to something else, in the panel or out of it)
      const to = event.relatedTarget;
      if (to instanceof Node && !(to instanceof Element && this.partOf.has(to))) this.focused = undefined;
      setTimeout(() => {
        const shown = this.shown;
        if (shown?.stale && !this.drawingPutOff()) {
          shown.stale = false;
          // (After the body's write, if one was just queued: what it wrote is read with the rest)
          void this.writing.then(() => this.follow()).then(() => {
            if (this.shown === shown && !this.drawingPutOff()) {
              this.anew(shown);
              void this.readBody();
            }
          });
        }
      });
    };
    // (The part focused, where it is one: focused again as a drawing moves or makes it anew)
    const focusCame = (event: FocusEvent) => {
      this.focused = event.target instanceof Element ? this.partOf.get(event.target) : undefined;
    };
    // (The box the core's panel draws, its part drawn from the panel's state)
    let element: HTMLDivElement | null = null;
    // A press beside it closes it (what is typed written first); not one in a question asked meanwhile. What is not beside
    // it is the core's stack's to say (in it, an overlay over it, a dialog element, SilverBullet's modal and notifications, a
    // companion of an editor, the toolbar's bar). Once the press is over, and only where it showed no other
    // item: a press on another item's name shows that one in the panel as it is, never closed and opened anew (the panel
    // blinked); nor a drag (a card or a row dragged to its place, its item's rank written: the panel stays as it is). Told
    // by the core's stack, as it begins, where the panel is on top
    const beside = (event: Event) => {
      if (!this.panel || this.asking) return;
      // What is being edited in it written at once, before the press does anything (as closing it would have)
      const active = doc.activeElement;
      if (active instanceof HTMLElement && this.panel.element.contains(active)) active.blur();
      this.pressBeside?.();
      const asked = this.asked;
      const from = { x: (event as MouseEvent).clientX, y: (event as MouseEvent).clientY };
      let late: ReturnType<typeof setTimeout> | undefined;
      let after: ReturnType<typeof setTimeout> | undefined;
      const listened = ["pointerup", "pointercancel", "click"] as const;
      const end = () => {
        for (const type of listened) doc.removeEventListener(type, step, true);
        clearTimeout(late);
        clearTimeout(after);
        this.pressBeside = undefined;
      };
      // (After the click's own handlers: an item it shows asked for meanwhile, the panel then shows it as it is)
      const settle = () => {
        clearTimeout(late);
        after = setTimeout(() => {
          end();
          if (this.asked !== asked) return;
          this.closingByPress = true;
          void this.close().finally(() => {
            this.closingByPress = false;
          });
        }, 0);
      };
      const step = (done: Event) => {
        if (done.type === "click") return settle();
        // A drag: let go away from where it was pressed, left open
        if (done instanceof MouseEvent && done.type === "pointerup" && Math.hypot(done.clientX - from.x, done.clientY - from.y) > DRAG_MOVE) return end();
        // (No click comes of a press moved away a little: closed all the same)
        late ??= setTimeout(settle, CLICK_WAIT_MS);
      };
      for (const type of listened) doc.addEventListener(type, step, true);
      this.pressBeside = end;
    };
    this.stops.push(() => this.pressBeside?.());
    // Over the right of the editor's area, the whole window on a phone; over the window as a full screen is (the other
    // plugins' controls placed by the pointer, a table's +, a chart's toolbar under it, stand back from it), a side panel
    // (Silverware Layout may move the page's text to the left while one is open). Its width is the module's setting, its
    // left edge dragged saving it for every database. The focus given back by the panel itself as it closes (`focusOpener`)
    const panel = overlays.openSidePanel(doc, {
      base: "swd-peek",
      labelledBy: "swd-peek-name",
      widthKept: {
        read: () => {
          const set = Number(this.host.setting("width"));
          return Number.isFinite(set) && set > 0 ? Math.round(set) : undefined;
        },
        keep: (width) => void this.host.saveSetting("width", width),
      },
      content: (
        <Part
          part={() => (
            // (The item it shows marked on the box, as it was drawn before)
            <div class="swd-peek-scroll" data-testid="swd-peek-scroll" data-item={this.shown?.item.key} tabIndex={-1} ref={(at) => void (element ??= at)} onFocusIn={focusCame} onFocusOut={focusLeft}>
              {this.content()}
            </div>
          )}
        />
      ),
      overWindow: true,
      closesBeside: beside,
      escape: () => void this.close(),
      returnFocus: null,
      closed: () => {
        if (this.panel === panel) this.remove();
      },
    });
    // The page's text's look (the panel hangs in the document's body, where none of the editor's rules reach), read again
    // as the page's look changes (a theme switched while it shows)
    let shownLook: readonly string[] = [];
    const showLook = () => {
      const now = this.host.editorLook?.() ?? {};
      // (What it has no more taken off: a column the page sets no longer)
      for (const name of shownLook) if (!(name in now)) panel.element.style.removeProperty(name);
      for (const [name, value] of Object.entries(now)) panel.element.style.setProperty(name, value);
      shownLook = Object.keys(now);
    };
    showLook();
    const stopLook = this.host.onLookChanged?.(showLook);
    if (stopLook) this.stops.push(stopLook);
    this.panel = panel;
    this.element = (element as HTMLDivElement | null) ?? undefined;
  }

  // A property's row being dragged by its grip: the list it is dragged in is the drag's, drawn anew only once it is let go
  private dragging = false;

  /**
   * Whether what is drawn anew is being edited (a value's editor open, the name changed) or a row of it dragged: the panel's
   * drawing put off until it is not (a change told meanwhile, the item's page indexed anew after a write, drew the list anew
   * under the drag, which then held a list gone: it stopped scrolling the box)
   */
  private drawingPutOff(): boolean {
    if (this.dragging) return true;
    return this.editing() && !this.shown?.field?.body.hasFocus();
  }

  /** Whether something of the panel is being edited (a value's editor open, the body, the name changed) */
  private editing(): boolean {
    const active = this.host.document.activeElement;
    const shown = this.shown;
    if (!this.element || !shown || !active || !this.element.contains(active)) return false;
    const edit = this.valueEdit.peek();
    if ((edit && this.partNow(`value:${edit.key}`)?.contains(active)) || shown.field?.body.hasFocus()) return true;
    // (The name focused as the panel opens is not edited until it differs)
    return active === this.nameField.current && this.name.peek() !== shown.item.name;
  }

  /**
   * The item removed, the user asked by the core (Undo brings it back): what is being edited written first (a body typed
   * goes with the item and comes back with it); a body typed and not written stops it, said beside its field. Removed,
   * the panel goes as it follows the database; declined or refused, it stays as it is
   */
  private async removeItem(shown: Showing): Promise<void> {
    if (this.removing) return;
    this.removing = true;
    // (Where the item was opened from: the view drawn anew without it, the focus goes to its place's view picker: the
    // place's own element, no part of the panel's)
    const place = shown.opener instanceof Element ? shown.opener.closest(".swd-place") : null;
    try {
      if (!(await this.leave())) return;
      // A value or the name being written as its editor was left: done first, so the item removed is the one they wrote
      await Promise.allSettled([...this.edits]);
      if (this.shown !== shown) return;
      // (The core's question: presses meanwhile are the user's answer, not beside the panel)
      this.asking = true;
      let done: Result;
      try {
        // As shown (its own writes taken on, `own`): removed only where what it loses is still so, as from a view
        done = await this.host.core.remove(shown.database, [shown.item], this.host.media?.remove ? { remove: this.host.media.remove } : undefined);
      } finally {
        this.asking = false;
      }
      // Declined: the panel as it is; refused (said by the core) or removed: the panel follows the database as it is now
      if (isRefused(done) && done.cause === "declined") return;
      this.host.refreshPlaces(shown.database);
      await this.follow();
      const doc = this.host.document;
      if (!this.shown && place?.isConnected && (!doc.activeElement || doc.activeElement === doc.body)) place.querySelector<HTMLElement>(".swd-view-picker")?.focus({ preventScroll: true });
    } finally {
      this.removing = false;
    }
  }

  // What an editor of a value needs, one for each showing of an item (the same object to every drawing of its rows)
  private readonly editorHosts = new WeakMap<Showing, EditorHost>();

  /** The module's host's looks of items and properties, for the rows */
  get looks(): ModuleHost["look"] {
    return this.host.look;
  }

  /** What an editor of a value needs, made of the module's host: the schema as last read, the core's writes, the panel and the places following them */
  private editorHost(shown: Showing): EditorHost {
    const made = this.editorHosts.get(shown);
    if (made) return made;
    const host = this.newEditorHost(shown);
    this.editorHosts.set(shown, host);
    return host;
  }

  private newEditorHost(shown: Showing): EditorHost {
    const { core, types, ui } = this.host;
    // (Its schema as the item shown has it, read where it is drawn: a signal's two members, as a view's host gives it)
    const database = {
      get value() {
        return shown.schema;
      },
      peek: () => shown.schema,
    } as unknown as ReadonlySignal<Database>;
    return {
      database,
      type: (property) => typeOf(types, property),
      text: (item, key) => textOf(item, key, shown.schema, types),
      // (Its editors edit the item shown: written from the item the panel writes against then, `own`)
      update: (_item: Item, key: string, value: Value | undefined) => this.own(shown, (one) => withValue(one, key, value), (base) => core.update(shown.database, base, key, value)),
      rename: (_item: Item, name: string) => this.own(shown, (one) => ({ ...one, name: name.trim() }), (base) => core.rename(shown.database, base, name)),
      notify: (text) => ui.notify(text, { type: "error" }),
      [HOST_TOOLS]: {
        // (The item it shows is kept as it is now: its writes are against it)
        current: async () => shown.item,
        undo: async () => undefined,
        documents: () => this.host.documents(),
        validateDocumentName: (name) => this.host.validateDocumentName(name),
        noun: this.host.noun,
        ...(this.host.folderSeparator ? { folderSeparator: this.host.folderSeparator } : {}),
        openByName: (name) => this.host.openByName(name),
        ...(this.host.openMention ? { openMention: this.host.openMention } : {}),
        ...(this.host.media ? { media: this.host.media } : {}),
      },
    };
  }

  /** The content's field of an item shown (Silverware Editor's editor where it is installed, else a `<textarea>`: shared/editor.ts), read only until its content is read */
  private newField(shown: Showing): { readonly body: TextEditor; readonly write: () => void } {
    const left = () => {
      this.bodyWrites++;
      this.writing = this.writing.then(async () => {
        try {
          await this.writeBody(shown, body);
        } catch (error) {
          // (Whatever failed: said, the chain of writes going on; a body typed and not written kept as one refused, never dropped)
          const why = errorText(error);
          this.host.ui.notify(`Silverware Database: ${why}`, { type: "error" });
          const text = body.getText();
          if (shown.body && text !== (shown.body.was ?? "") && shown.kept?.text !== text && (await this.host.body(shown.database, shown.latest).catch(() => undefined)) !== text) {
            shown.kept = { text, why };
            if (this.shown === shown && !this.drawingPutOff()) this.anew(shown);
            else shown.stale = true;
          }
        } finally {
          this.bodyWrites--;
          // (The content as written read again, once no write is going on: what was put off meanwhile, or changed since)
          if (!this.bodyWrites && this.shown === shown) {
            this.readAgain(shown);
            void this.readBody();
          }
        }
      });
    };
    // (Its files and their links drawn as the page draws them, by the item shown then: a field kept takes the next item's)
    const drawing = this.host.fieldDrawing?.bind(this.host);
    const follow = this.host.followLink?.bind(this.host);
    // (A task's box, a hashtag drawn as the page draws them where the host knows how)
    const look = shown.look;
    const body = this.host.editors.create(this.host.document, {
      ...(look ? { look } : {}),
      text: "",
      className: "swd-peek-body",
      label: `Content of ${shown.item.name}`,
      placeholder: "Reading…",
      readOnly: true,
      passKeys: true,
      onBlur: left,
      ...(drawing
        ? {
            drawing: {
              embed: (markdown: string) => drawing(shown.item).embed?.(markdown),
              linkIcon: (markdown: string) => drawing(shown.item).linkIcon?.(markdown),
              linkAfter: (markdown: string) => drawing(shown.item).linkAfter?.(markdown),
            },
          }
        : {}),
      // A link pressed followed as the page follows one: in place the panel closed first, as Open closes it (the
      // content written as it is left); in a new tab the panel left as it is
      ...(follow
        ? {
            openLink: (markdown: string, how: LinkOpening) =>
              void (async () => {
                if (how.newTab || (await this.close())) follow(markdown, shown.item, how);
              })(),
          }
        : {}),
    });
    body.element.dataset.reading = "";
    body.element.setAttribute("data-testid", "swd-peek-body");
    return { body, write: left };
  }

  /**
   * The panel drawn anew for the item shown (a change followed, a write, another item): what it hides read from the view
   * it was opened from, the picker open closed, a value's editor of a property gone or changed closed, the name as the
   * item has it (typed and not written: gone, as before), the content's field read again where nothing is typed in it.
   * Its state set, Preact draws it; the focus and the box's scroll stay where they were (its elements kept, a part moved
   * focused again by `focusKept`)
   */
  private anew(shown: Showing): void {
    const { item } = shown;
    // (A move's order held until the schema it wrote is drawn: drawn from the schema now)
    if (shown.orderHeld && !shown.stale) {
      shown.orderHeld = false;
      shown.order = undefined;
    }
    // (A picker open of the item as drawn before closed; a value's editor of a property gone, read only or of another type now, too)
    this.picker.value = undefined;
    const edit = this.valueEdit.peek();
    const edited = edit && shown.schema.properties.find((one) => one.key === edit.key);
    if (edit && (!edited || edited.readonly || typeOf(this.host.types, edited).name !== edit.type)) this.valueEdit.value = undefined;
    // (Those the view it was opened from hides marked, in their places: the list and its order the same whatever a view hides)
    const view = shown.from?.current();
    shown.hiddenAt = hiddenKey(shown);
    shown.view = view ? { label: view.label, hidden: new Set(view.hidden) } : undefined;
    // The name as the item has it
    this.settledName = this.name.value = item.name;
    const field = shown.field;
    if (field) {
      field.body.element.setAttribute("aria-label", `Content of ${item.name}`);
      // (Drawn anew, the item changed: its content read again where nothing is typed in it, as a field made anew would be;
      // read here, as not every drawing is followed by a reading)
      if (this.readAgain(shown)) void this.readBody();
    }
  }

  // The name as last written or drawn: what Esc sets a name typed and not yet written back to, as a value's editor gives its
  // Esc (views/editors.tsx); unchanged, Esc closes the peek as before (the user's decision, 2026-12-04)
  private settledName = "";

  /**
   * The part that had the focus focused again where a drawing moved it out of the page or made it anew (a row moved by
   * Alt+arrows, a row of a type changed), and brought into view only where it is out of it (past the box's edge): a layout
   * effect of what the panel draws
   */
  focusKept(): void {
    const part = this.focused === undefined ? undefined : this.partNow(this.focused);
    if (!part || !this.element) return;
    const doc = this.host.document;
    const active = doc.activeElement;
    // (Focused elsewhere meanwhile: left there)
    if (active !== part && active && active !== doc.body) return;
    if (active !== part) part.focus({ preventScroll: true });
    part.scrollIntoView?.({ block: "nearest" });
  }

  /** The content's field put after the note (once, as the box's last child, after what Preact draws): a layout effect of the note */
  placeField(note: HTMLElement | null): void {
    const body = this.shown?.field?.body.element;
    if (body && note && note.nextSibling !== body) note.after(body);
  }

  /** What the browser scrolls into view with the keys not put under the top held there: a layout effect of the top */
  topDrawn(): void {
    if (this.element) this.element.style.scrollPaddingTop = `${(this.top.current?.offsetHeight ?? 0) + 8}px`;
  }

  /** What the panel shows: its top (its controls, its look, its name), its properties, the note over its content */
  private content() {
    const shown = this.shown;
    if (!shown) return null;
    const { item } = shown;
    const editor = this.editorHost(shown);
    const properties = this.host.offered<PropertiesOffer>("properties");
    const openLabel = `Open its ${this.host.noun.one}`;
    // Its page in the editor, the panel closed first (the body is not edited in two places); a link where the page has an
    // address, so a middle click, Ctrl or Shift opens it in a tab of the browser's, the panel left as it is
    const openHere = async () => {
      if (await this.close()) await this.host.openDocument(shown.item);
    };
    const href = this.host.documentHref?.(shown.item);
    const lookProps = {
      host: this.host,
      item,
      open: this.picker.value,
      buttons: this.lookButtons,
      toggle: (picker: LookPicked | undefined, refocus = false) => {
        const was = this.picker.peek();
        this.picker.value = picker;
        if (refocus && was) afterDrawn(() => this.lookButtons[was].current?.focus({ preventScroll: true }));
      },
      write: (look: ItemLook, refocus: LookPicked) => void this.writeLook(shown, look, refocus),
    };
    const order = shown.order;
    const rows = order ? [...shown.schema.properties].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key)) : shown.schema.properties;
    const keys = rows.map((one) => one.key);
    const hidden = shown.view;
    return (
      <Fragment key={shown.id}>
        {/* Its controls and its name held at its top however it scrolls (a low window: the properties and the content not fitting) */}
        <Top panel={this} at={this.top}>
          <div class="swd-peek-head" data-testid="swd-peek-head">
            {/* Closed by × beside the page, by ← where it is the whole page (a phone): the style page shows the one that fits */}
            <button type="button" class="swd-peek-button swd-peek-close" data-testid="swd-peek-close" aria-label="Close (Esc)" title="Close (Esc)" onClick={run(() => void this.close())}>
              <span class="swd-peek-close-x" data-testid="swd-peek-close-x" dangerouslySetInnerHTML={{ __html: VIEW_ICONS.close }} />
              <span class="swd-peek-close-back" data-testid="swd-peek-close-back" dangerouslySetInnerHTML={{ __html: VIEW_ICONS.back }} />
            </button>
            <span class="swd-peek-gap" />
            {/* (A value or the name being edited stays so until the bin's press is taken: its write is then waited for, the bin not drawn anew under the pointer) */}
            <button type="button" class="swd-peek-button swd-peek-remove" data-testid="swd-peek-remove" title={`Remove ${item.name}`} aria-label={`Remove ${item.name}`} onMouseDown={keepFocus} onClick={run(() => void this.removeItem(shown))} dangerouslySetInnerHTML={{ __html: VIEW_ICONS.remove }} />
            {href ? (
              <a
                class="swd-peek-button swd-peek-open" data-testid="swd-peek-open"
                title={openLabel}
                href={href}
                aria-label={openLabel}
                onClick={(event) => {
                  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  void openHere();
                }}
                dangerouslySetInnerHTML={{ __html: VIEW_ICONS.open }}
              />
            ) : (
              <button type="button" class="swd-peek-button swd-peek-open" data-testid="swd-peek-open" title={openLabel} aria-label={openLabel} onClick={run(() => void openHere())} dangerouslySetInnerHTML={{ __html: VIEW_ICONS.open }} />
            )}
          </div>
          <LookRow {...lookProps} />
          <NameField panel={this} shown={shown} name={this.name} at={this.nameField} />
          <LookPicker {...lookProps} />
        </Top>
        {/* The properties, every one whatever a view hides (an item's every value is shown and edited in its peek), dragged to
            their order by their grips; in a box of their own, scrolled past a height (the style page's), so the content
            under them stays in view however many a database has */}
        {/* (Another item's from its top: the box made anew for it; the same item's drawn anew kept where it was scrolled) */}
        <div key={item.key} class="swd-peek-props-box" data-testid="swd-peek-props-box">
          <div class="swd-peek-properties" ref={this.list}>
            {rows.map((property) => (
              <PeekRow key={`${property.key}\u0000${editor.type(property).name}\u0000${property.readonly ? "readonly" : ""}`} panel={this} shown={shown} property={property} keys={keys} editor={editor} properties={properties} hiddenIn={hidden?.hidden.has(property.key) ? hidden.label : undefined} />
            ))}
          </div>
          {/* A property added, in Properties (the peek's own way to the schema: the properties module's where it is on) */}
          {properties ? (
            <button
              ref={this.addProperty}
              type="button"
              class="swd-peek-add-property"
              data-testid="swd-peek-add-property"
              onMouseDown={keepFocus}
              onClick={run(() => void properties.open(shown.database, { add: true }).then(() => this.refocus(this.addProperty.current)))}
            >
              + Add a property
            </button>
          ) : null}
        </div>
        <Note panel={this}>
          {shown.kept ? (
            <>
              <p role="alert">{`Not written: ${shown.kept.why}. Your text is still here: copy it, or load the content as it is now.`}</p>
              {/* (Pressed, the field keeps the focus: leaving it would write the text the user is asked to give up) */}
              <button type="button" class="swd-tool swd-peek-reload" data-testid="swd-tool" onMouseDown={keepFocus} onClick={run(() => void this.reload(shown))}>
                Load the content as it is now
              </button>
            </>
          ) : null}
        </Note>
        <KeepFocus panel={this} />
      </Fragment>
    );
  }

  /** The name's field changed (left): written, the name as written (or as it is, refused) shown */
  nameChanged(shown: Showing, field: HTMLInputElement): void {
    const typed = field.value;
    this.settledName = typed;
    this.name.value = typed;
    const settle = (value: string) => {
      this.settledName = value;
      this.name.value = value;
    };
    // (Not written, by an error rather than a refusal: the name as it is, the error still told as before)
    void this.rename(shown, typed, settle).catch((error: unknown) => {
      settle(shown.latest.name);
      throw error;
    });
  }

  /** A key in the name's field: Enter leaves it for the panel's box, Esc sets a name typed and not written back */
  nameKey(event: KeyboardEvent, field: HTMLInputElement): void {
    // (Left for the panel's box, not for the page: the focus stays in the panel, its keys and Tab going on there)
    if (event.key === "Enter") (this.element ?? field).focus({ preventScroll: true });
    else if (event.key === "Escape" && !event.defaultPrevented && !composing(event) && field.value !== this.settledName) {
      // (Its default prevented, the stack leaves it: the peek kept. Drawn from the state, the value fires no change as the
      // field is left, so nothing is renamed; the text as it is taken first, so the one set back is a change drawn)
      event.preventDefault();
      this.name.value = field.value;
      this.name.value = this.settledName;
    }
  }

  /** A value of the item shown edited in its row (not where it is already), as the views edit it; a box ticked by its press */
  editValue(shown: Showing, editor: EditorHost, property: Property): void {
    if (this.shown !== shown || this.valueEdit.peek()?.key === property.key) return;
    if (editor.type(property).editor === "toggle") return void toggle(editor, shown.item, property.key);
    if (!hasEditor(editor, shown.item, property)) return;
    this.valueEdit.value = { key: property.key, type: editor.type(property).name, item: shown.item };
  }

  /** An edit's end told by its editor: the value drawn as the item shown has it */
  valueEnded(shown: Showing, edit: ValueEdit): void {
    const doc = this.host.document;
    // Ended by its own keys (Enter, Esc, a pick: its field still had the focus): the focus back on the value once the editor
    // is gone, which took it to nothing (left by a press elsewhere, the focus is on nothing as its blur tells the end)
    const active = doc.activeElement;
    const refocus = this.valueEdit.peek() === edit && !!active && active !== doc.body;
    if (this.valueEdit.peek() === edit) this.valueEdit.value = undefined;
    if (this.shown !== shown || !refocus) return;
    afterDrawn(() => {
      const now = doc.activeElement;
      if (this.shown === shown && (!now || now === doc.body)) this.partNow(`value:${edit.key}`)?.focus({ preventScroll: true });
    });
  }

  /** The value being edited in a row, if it is that row's */
  editedIn(key: string): ValueEdit | undefined {
    const edit = this.valueEdit.value;
    return edit?.key === key ? edit : undefined;
  }

  /**
   * A property moved next to the one `target` names in the schema as it is then: moves one after another, each read once
   * the one before wrote (a move read with one still writing was refused as changed elsewhere); none once another item
   * shows. The order a row was dragged into drawn until then
   */
  moveProperty(shown: Showing, key: string, target: (schema: readonly string[]) => string | undefined): void {
    const order = shown.order;
    const done = () => {
      if (shown.order !== order || !order) return false;
      // (The drawing put off meanwhile, a field edited or a row dragged: the order kept until the schema is drawn, never the
      // old schema's order shown between)
      if (shown.stale || this.dragging) shown.orderHeld = true;
      else shown.order = undefined;
      return true;
    };
    this.moves = this.moves
      .then(async () => {
        if (this.shown !== shown) return;
        const schema = (await this.host.database(shown.database))?.value.properties.map((one) => one.key) ?? [];
        const to = schema.indexOf(target(schema) ?? "\u0000");
        // (Nowhere to go: the list as it was, unless a row is being dragged meanwhile, which draws it as it ends)
        if (to < 0 || to === schema.indexOf(key)) {
          done();
          return void (this.dragging || this.anew(shown));
        }
        await this.host.core.moveProperty(shown.database, key, to);
        this.host.refreshPlaces();
        await this.follow();
        // (Drawn in the schema's order from now on: the same, the move written)
        done();
      })
      .catch((error: unknown) => {
        done();
        this.host.ui.notify(`Silverware Database: ${errorText(error)}`, { type: "error" });
      });
  }

  /** A row's drag by its grip begun: the panel's drawing put off until it ends */
  dragBegan(): void {
    this.dragging = true;
  }

  /**
   * A row's drag ended (put back where the drawing has it): moved, the order it was let go in (`keys`) drawn and written,
   * then followed; not, the list as it was, and a change told meanwhile read and drawn now
   */
  dragEnded(shown: Showing, key: string, keys: readonly string[] | undefined, target: string | undefined): void {
    this.dragging = false;
    if (keys && target !== undefined) {
      shown.stale = false;
      shown.orderHeld = false;
      shown.order = keys;
      return this.moveProperty(shown, key, () => target);
    }
    if (this.shown === shown) this.anew(shown);
    if (shown.stale && this.shown === shown && !this.drawingPutOff()) {
      shown.stale = false;
      void this.follow();
    }
  }

  /** A property opened in Properties from its row's name, the focus back on that name once it closes */
  openProperty(shown: Showing, properties: PropertiesOffer, key: string): void {
    void properties.open(shown.database, { property: key, item: shown.item.key }).then(() => this.refocus(this.partNow(`label:${key}`)));
  }

  /** The box the rows are dragged over (the panel's, scrolled), and the list they are in */
  get layer(): HTMLElement | undefined {
    return this.element;
  }
  get rowsList(): HTMLElement | null {
    return this.list.current;
  }

  private async rename(shown: Showing, typed: string, settle: (name: string) => void): Promise<void> {
    const name = typed.trim();
    // (Empty: the name as shown again. Any other written, the core telling the same name as it is now: one typed back while
    // a rename is written is never dropped)
    if (!name) {
      settle(shown.latest.name);
      return;
    }
    // (Against the item as drawn: the core writes the name on the item as it is now where its name is still as drawn)
    const result = await this.own(shown, (one) => ({ ...one, name }), (base) => this.host.core.rename(shown.database, base, name));
    // Refused (said to the user): the name as it is
    if (isRefused(result) && this.shown === shown) settle(shown.latest.name);
  }

  /**
   * One of the panel's own writes of its item, after the one before it, `write` given the item the panel writes against
   * (the core writes it on the item as it is now where the part written is still as given: core.ts `onItems`); the places
   * and the panel follow it, and it is kept while it goes on (the item's removal waits for it). Written while the panel's
   * drawing is put off (another field being edited), the panel shows what it wrote (`shows`: the item with it): where the
   * item as it is now is just that, it is what the panel writes against next, so a second change of the same field and a
   * name typed back go on what the panel shows; anything else of it changed meanwhile, the item as drawn stays, checked
   */
  private own(shown: Showing, shows: (item: Item) => Item, write: (base: Item) => Promise<Result>): Promise<Result> {
    const result = this.queue.then(async () => {
      const base = shown.item;
      const done = await write(base);
      this.host.refreshPlaces(shown.database);
      await this.follow();
      const all = { allValues: true, name: true, look: true };
      if (!isRefused(done) && this.shown === shown && shown.item === base && shown.item !== shown.latest && samePart(shown.latest, shows(base), all, shown.schema)) shown.item = shown.latest;
      return done;
    });
    this.queue = result.catch(() => undefined);
    const going = result.finally(() => this.edits.delete(going));
    this.edits.add(going);
    return result;
  }

  /** The item's look written (its icon, its color), against the item as drawn; the button focused again */
  private async writeLook(shown: Showing, look: ItemLook, refocus: LookPicked): Promise<void> {
    try {
      // (Against the item as drawn: the core writes the look on the item as it is now where its look is still as drawn)
      await this.own(shown, (one) => ({ ...one, look }), (base) => this.host.core.setLook(shown.database, base, look));
      if (this.shown === shown) await drawn();
      if (this.shown === shown) this.refocus(this.lookButtons[refocus].current);
    } catch (error) {
      this.host.ui.notify(`Silverware Database: ${errorText(error)}`, { type: "error" });
    }
  }

  /** The focus back on something of the panel (what opened the dialog); the panel where it is gone */
  private refocus(element: HTMLElement | null | undefined): void {
    if (!this.element) return;
    (element?.isConnected ? element : this.element).focus({ preventScroll: true });
  }

  /**
   * The content's field put back to be read (`readBody`) where nothing is typed
   * in it: not focused, no text kept, its text the content as last read. A
   * field made anew starts so; one kept across drawings is put back so as the
   * item changes or its write is done
   */
  private readAgain(shown: Showing): boolean {
    const body = shown.field?.body;
    if (!body || shown.kept || shown.reading || body.hasFocus() || body.getText() !== (shown.body?.was ?? "")) return false;
    toRead(shown, body);
    return true;
  }

  /** The body read as it is now, into its field (unless something was typed there: a kept text, or the field taken meanwhile) */
  private async readBody(): Promise<void> {
    const shown = this.shown;
    if (!shown || !this.host.itemBodies || shown.kept) return;
    const was = await this.host.body(shown.database, shown.item);
    const field = this.element ? shown.field?.body : undefined;
    // (Not over a body kept, nor while one is written: what was read may be older than what is written, or than what was typed)
    if (this.shown !== shown || !field || !shown.reading || shown.kept || this.bodyWrites > 0) return;
    shown.body = { was };
    field.setText(was ?? "");
    field.readOnly = false;
    shown.reading = false;
    delete field.element.dataset.reading;
    field.setPlaceholder("Add content…");
  }

  /** The body written as its field is left, where it differs from what was read and is still so in the store; else kept in the field, said so */
  private async writeBody(shown: Showing, field: TextEditor): Promise<void> {
    if (!shown.body || shown.reading || field.getText() === (shown.body.was ?? "")) return;
    const typed = field.getText();
    const was = shown.body.was;
    const write = async (item: Item): Promise<Result> => {
      try {
        return await this.host.core.setBody(shown.database, item, typed, was);
      } catch (error) {
        // (A write that failed: kept as one refused, never dropped, the panel and later writes going on)
        return { problem: errorText(error), cause: "invalid" };
      }
    };
    // (The core writes it on the item as it is now: a value changed elsewhere since is no reason to leave the body, its own
    // check, `was`, still leaving a body changed elsewhere)
    const result = await write(shown.item);
    if (isRefused(result)) {
      if (result.cause === "unchanged") return;
      // Not written (changed since it was read, or refused): what was typed stays in its field, never replaced unasked
      shown.kept = { text: typed, why: result.problem };
      return;
    }
    shown.body = { was: typed };
    shown.kept = undefined;
    this.host.refreshPlaces(shown.database);
    await this.follow();
  }

  /** The body as it is now loaded over a text kept (asked first: the text typed goes) */
  private async reload(shown: Showing): Promise<void> {
    this.asking = true;
    let agreed: boolean;
    try {
      agreed = !!(await this.host.ui.ask?.("Replace the text typed with the content as it is now? The text typed is lost.", { destructive: true }));
    } finally {
      this.asking = false;
    }
    if (!agreed || this.shown !== shown) return;
    // (A write of the text going on, the field left before: done first, so nothing of the text given up comes after)
    await this.writing;
    if (this.shown !== shown) return;
    shown.kept = undefined;
    if (shown.field) {
      shown.field.body.setText("");
      toRead(shown, shown.field.body);
    }
    this.anew(shown);
    await this.readBody();
  }
}

/** Once what a change of the panel's state asked is drawn (shared/afterdrawn.ts) */
function drawn(): Promise<void> {
  return new Promise((resolve) => afterDrawn(resolve));
}

/** The panel's top, held at its top however it scrolls: what scrolls into view kept clear of it once drawn */
function Top({ panel, at, children }: { readonly panel: PeekPanel; readonly at: { current: HTMLDivElement | null }; readonly children: ComponentChildren }) {
  useLayoutEffect(() => panel.topDrawn());
  return (
    <div class="swd-peek-top" data-testid="swd-peek-top" ref={at}>
      {children}
    </div>
  );
}

/** The item's name: its text the panel's (`name`, as typed), written as it is left */
function NameField({ panel, shown, name, at }: { readonly panel: PeekPanel; readonly shown: Showing; readonly name: Signal<string>; readonly at: { current: HTMLInputElement | null } }) {
  return (
    <input
      ref={(element) => {
        at.current = element;
        panel.partRef("name")(element);
      }}
      class="swd-peek-name"
      data-testid="swd-peek-name"
      id="swd-peek-name"
      aria-label="Name"
      value={name.value}
      onInput={(event) => void (name.value = event.currentTarget.value)}
      onChange={(event) => panel.nameChanged(shown, event.currentTarget)}
      onKeyDown={(event) => panel.nameKey(event, event.currentTarget)}
    />
  );
}

/** The note over the content's field (why a body typed is kept), the field put after it as it is drawn */
function Note({ panel, children }: { readonly panel: PeekPanel; readonly children: ComponentChildren }) {
  const note = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => panel.placeField(note.current));
  return (
    <div class="swd-peek-note" ref={note}>
      {children}
    </div>
  );
}

/** Nothing drawn: the focus kept on the part that had it, once the rest is drawn */
function KeepFocus({ panel }: { readonly panel: PeekPanel }) {
  useLayoutEffect(() => panel.focusKept());
  return null;
}

/** What the view an item was opened from hides, as it was drawn with (none: no view, or none now) */
function hiddenKey(shown: Showing): string {
  const view = shown.from?.current();
  return view ? JSON.stringify([view.label, view.hidden]) : "";
}
