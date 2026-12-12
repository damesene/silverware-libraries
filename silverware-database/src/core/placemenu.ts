// A place's menu (⋯ in its bar): the shared menu (shared/menu.tsx, drawn in
// Silverware Database's look, `swd-menu-…`) of entries put in by what they do
// (shared/menuslots.ts): the core's (Group by, Edit source), the modules'
// (Properties) and the view's own, each given this menu's builder as it opens
// and giving back groups, in its slots or in sections of their own. Where each
// shows is this menu's. Opened and closed as any tool's menu (`toolMenu`, the
// sort's too): Silverware Core's, in the database's look.
import { type Menu, type MenuContent, overlays } from "silverware-core";
import type { MenuBack, MenuEntry, MenuLook, MenuNaming } from "../../../shared/menu.tsx";
import { customSections, type MenuBuilder, type MenuGroup, menuBuilder, slotEntries } from "../../../shared/menuslots.ts";
import { LIFTED_CLASS, PLACE_LOOK } from "../views/float.ts";
import { ICONS } from "./icons.ts";
import type { ViewMenuBuilder, ViewMenuEntry, ViewMenuGroup } from "./view.ts";
import { type ReadonlySignal, signal } from "@preact/signals";

/**
 * The slots of a place's menu, by what their entries do:
 * `view`, how the view shows its items (Group by; a view's own options);
 * `data`, the database's schema and data (Properties);
 * `source`, the place itself, its block (Edit source);
 * `remove`, what takes the database away (Delete database…), last.
 * Shown in this order, sections of their own (`custom`) primary first, secondary before the source
 */
export const PLACE_MENU_SLOTS = ["view", "data", "source", "remove"] as const;
export type PlaceMenuSlot = (typeof PLACE_MENU_SLOTS)[number];
/** Entries in a slot of a place's menu, or in a section of their own */
export type PlaceMenuGroup = MenuGroup<PlaceMenuSlot>;
/** What a place's menu gives those adding entries to it: its slots, entries as values, submenus */
export type PlaceMenuBuilder = MenuBuilder<PlaceMenuSlot>;

const LOOK: MenuLook = { base: "swd", closeIcon: ICONS.close, renameIcon: ICONS.rename };

/** The menu's entries from the groups given, in its order, a separator between the parts */
function assembled(groups: readonly PlaceMenuGroup[]): MenuEntry[] {
  const parts = [...customSections(groups, "primary"), slotEntries(groups, "view"), slotEntries(groups, "data"), ...customSections(groups, "secondary"), slotEntries(groups, "source"), slotEntries(groups, "remove")].filter((part) => part.length > 0);
  return parts.flatMap((part, at) => (at ? [{ kind: "separator" } as const, ...part] : part));
}

/**
 * What a definition of the user's gave as its groups, those that are groups
 * (a slot of this menu or a section of its own, a list of entries, an item
 * with something to run), or why none are
 */
export function checkedGroups(made: unknown): PlaceMenuGroup[] | string {
  if (!Array.isArray(made)) return "its menu gave no list of groups (menu.slot.view([…]))";
  const kinds = new Set(["item", "separator", "segmented", "actions", "tiles", "element"]);
  for (const group of made as unknown[]) {
    const one = group as { slot?: unknown; entries?: unknown; custom?: { name?: unknown } };
    const slot = typeof one?.slot === "string" && ((PLACE_MENU_SLOTS as readonly string[]).includes(one.slot) || (one.slot === "custom" && typeof one.custom?.name === "string"));
    if (!slot || !Array.isArray(one.entries)) return "its menu gave something that is no group (menu.slot.view([…]))";
    for (const entry of one.entries as unknown[]) {
      const kind = (entry as { kind?: unknown })?.kind;
      if (typeof kind !== "string" || !kinds.has(kind)) return "its menu gave something that is no entry (menu.item({ label, run }))";
      if (kind === "item" && (typeof (entry as { label?: unknown }).label !== "string" || typeof (entry as { run?: unknown }).run !== "function")) return "an item of its menu has no label or nothing to run";
    }
  }
  return made as PlaceMenuGroup[];
}

/**
 * A tool's menu open, handed on to the tool drawn after it for the same place (its place drawn anew by a change made
 * in it: an eye in Visible properties), so the menu stays, drawn anew in place, not closed and opened again: the tool
 * it is its own now (`owner`), how many places drawn anew it still waits for (`waiting`: a change each, two made
 * before the first is drawn waiting for two), the time each of those has left (`timers`, the oldest first: taken
 * off as a tool takes the menu, so the time of a change drawn already never acts on a later one)
 */
export type HeldMenu = { menu: Menu | undefined; owner: ToolMenu; waiting: number; timers: number[] };

/** No change waits any more: their times stopped */
function stopWaiting(held: HeldMenu, win: Window | null): void {
  held.waiting = 0;
  for (const timer of held.timers.splice(0)) win?.clearTimeout(timer);
}

// How long a menu handed on waits for the tool drawn after it (the place's write and its drawing anew, loaded): then
// placed by its own tool again where that is still in the page, else closed
const HELD_MS = 10_000;

/**
 * A tool of the place's bar opening a menu of the shared menu's (its entries
 * made as it opens: `entries`, given what shows other entries in the menu's
 * place), Silverware Core's menu under its button (from its right edge, or its
 * left: `align`), following it as the page scrolls; Esc, its ×, a press beside
 * or Tab past its edges close it, as does an entry chosen, unless it showed
 * others in the menu's place (a submenu, a way back); the focus then back where
 * it was. The sort's, the view picker's and ⋯ alike. Its button is drawn by the
 * place (core/placechrome.tsx), given here as it is drawn (`at`) and pressed
 * (`toggle`); whether it is open a signal (`expanded`: the button's `aria-expanded`)
 */
export class ToolMenu {
  private menu: Menu | undefined;
  // The menu open as one that may be handed on: its owner told as it closes
  private held: HeldMenu | undefined;
  // Whether it closes as the user closes it (told), not as the place does (drawn anew)
  private byUser = true;
  // Its button as last drawn (none while it is not)
  private button: HTMLElement | undefined;
  // Its levels walked without drawing them (a menu adopted): the content the last asked to show
  private later: { shown: MenuContent | undefined } | undefined;
  // Whether it is open, as its button shows it: set as it opens and as it closes
  private readonly open$ = signal(false);
  /** Whether it is open, followed (its button's `aria-expanded`) */
  readonly expanded: ReadonlySignal<boolean> = this.open$;

  constructor(
    private readonly doc: Document,
    private readonly title: () => string,
    private readonly entries: (open: (heading: string, entries: readonly MenuEntry[]) => void) => readonly MenuEntry[],
    private readonly options: {
      // What the menu is about named in its title (a pencil: the database's name), the menu closed once it is saved; not in a submenu
      readonly naming?: () => MenuNaming | undefined;
      // Told as the user closes it (not as the place closes it, drawn anew)
      readonly closed?: () => void;
      // Which of the tool's edges it lines up with: its right (the tools at the bar's end), its left (the view's picker, at its start)
      readonly align?: "end" | "start";
    } = {},
  ) {}

  /** Whether it is open */
  get isOpen(): boolean {
    return !!this.menu?.isOpen && this.owns;
  }

  // (Not where it was handed on to the tool drawn after it)
  private get owns(): boolean {
    return !this.held || this.held.owner === this;
  }

  /** Its button as drawn (a ref's): the menu lies under it */
  readonly at = (button: HTMLElement | null): void => {
    this.button = button ?? undefined;
  };

  /** Its button pressed: opened, or closed where it is open */
  toggle(button: HTMLElement): void {
    this.button = button;
    if (this.isOpen) this.close(true);
    else this.open();
  }

  /** Closed by the place (drawn anew): not told as the user's; not where it is being handed on, to the tool drawn after it */
  close(told = false): void {
    if (!this.isOpen) return;
    if (!told && this.held?.waiting) return;
    this.byUser = told;
    this.menu!.close();
  }

  /**
   * The menu open handed on, as a change made in it is about to draw its place anew: placed by where its tool is now
   * (a box: the tool may leave the page), waiting for the tool drawn after it (`adopt`); where none takes it a while,
   * placed by its own tool again, or closed where that is gone
   */
  handOn(): HeldMenu | undefined {
    const menu = this.menu;
    const held = this.held;
    if (!menu || !this.isOpen || held?.menu !== menu) return undefined;
    held.waiting++;
    const button = this.button;
    if (button?.isConnected) menu.place(button.getBoundingClientRect());
    const win = this.doc.defaultView;
    if (!win) return held;
    const timer: number = win.setTimeout(() => {
      // (Its change drawn already, the menu taken: a later change's time is its own)
      if (!held.timers.includes(timer)) return;
      stopWaiting(held, win);
      const own = held.owner.button;
      if (own?.isConnected) menu.place(own);
      else menu.close();
    }, HELD_MS);
    held.timers.push(timer);
    return held;
  }

  /**
   * A menu handed on by the tool drawn before it, taken as its own: placed by this tool, drawn anew in place at the
   * submenu its labels lead to, by this tool's entries (`openAt`'s labels); the menu shown, undefined where it is
   * closed or a label is missing (closed then)
   */
  adopt(held: HeldMenu, labels: readonly string[]): HTMLElement | undefined {
    const { menu } = held;
    const button = this.button;
    if (!menu?.isOpen || !button) return undefined;
    held.waiting = Math.max(0, held.waiting - 1);
    const taken = held.timers.shift();
    if (taken !== undefined) this.doc.defaultView?.clearTimeout(taken);
    const before = held.owner;
    held.owner = this;
    before.told();
    this.held = held;
    this.menu = menu;
    this.byUser = true;
    menu.place(button);
    // (Its levels walked by this tool's entries, nothing drawn until the last)
    this.later = { shown: undefined };
    try {
      this.open();
      for (const label of labels) {
        const item = this.later.shown?.entries.find((one) => one.kind === "item" && one.label === label);
        this.later.shown = undefined;
        // (A submenu's item alone: it shows its entries, runs nothing)
        if (item?.kind !== "item" || !item.submenu || item.disabled) break;
        item.run();
      }
    } finally {
      const content = this.later.shown;
      this.later = undefined;
      if (content) menu.update(content);
      else menu.close();
    }
    this.told();
    return menu.isOpen ? menu.element : undefined;
  }

  /**
   * Opened at a submenu, by the labels of the items leading to it (its levels walked by its entries, the last alone
   * shown): the menu's element (its content drawn a moment after: what reads it waits, shared/afterdrawn.ts),
   * undefined where one is missing (the level reached shown then)
   */
  openAt(labels: readonly string[]): HTMLElement | undefined {
    this.later = { shown: undefined };
    let reached = true;
    try {
      // (Open: walked from its top, as a press on its tool would show it)
      this.open();
      for (const label of labels) {
        const item = this.later.shown?.entries.find((one) => one.kind === "item" && one.label === label);
        if (item?.kind !== "item" || !item.submenu || item.disabled) {
          reached = false;
          break;
        }
        this.later.shown = undefined;
        item.run();
      }
    } finally {
      const content = this.later.shown;
      this.later = undefined;
      if (content) this.shown(content);
    }
    return reached && this.menu?.isOpen ? this.menu.element : undefined;
  }

  private show(heading: string, made: readonly MenuEntry[], back?: MenuBack, named?: MenuNaming): void {
    // (Run, an entry closes the menu first, but one showing others in its place: a submenu's, marked so by the
    // builder; a name saved closes it too: Silverware Core's menu's rule)
    const content = { title: heading, entries: made, ...(back ? { back } : {}), ...(named ? { naming: named } : {}) };
    if (this.later) return void (this.later.shown = content);
    this.shown(content);
  }

  /** Content shown: in the menu open in its place, else in a menu opened under its tool */
  private shown(content: MenuContent): void {
    if (this.isOpen) return this.menu!.show(content);
    const button = this.button;
    if (!button) return;
    this.byUser = true;
    // (What it is handed on as, its owner told as it closes: made before the menu, filled after)
    const held: HeldMenu = { menu: undefined, owner: this, waiting: 0, timers: [] };
    // (Its classes the database's own, as when it lay in its tool's box; its values the place's, a space-style's too)
    this.menu = overlays.menu(this.doc, {
      ...content,
      look: LOOK,
      at: button,
      placement: { align: this.options.align ?? "end" },
      classes: `swd-menu ${LIFTED_CLASS}`,
      // (The place's values taken along into the body: a space-style may set them on it)
      takes: PLACE_LOOK,
      follows: true,
      closed: () => {
        // (Its owner's: the tool drawn after this one where it was handed on)
        const owner = held.owner;
        stopWaiting(held, this.doc.defaultView);
        owner.told();
        // (Not told where its tool left the page: the place drawn anew, which hands what was open on)
        if (owner.byUser && owner.button?.isConnected) owner.options.closed?.();
      },
    });
    held.menu = this.menu;
    this.held = held;
    this.told();
  }

  /** Whether it is open now set where its button shows it */
  private told(): void {
    this.open$.value = this.isOpen;
  }

  private open(): void {
    // A submenu's way back goes to the level it was opened from (Group › Group by: back to Group)
    let level: () => void;
    const top = () => {
      level = top;
      this.show(this.title(), this.entries(opened), undefined, this.options.naming?.());
    };
    const opened = (heading: string, others: readonly MenuEntry[]) => {
      const parent = level;
      const self = () => {
        level = self;
        this.show(heading, others, { icon: ICONS.back, run: parent });
      };
      self();
    };
    top();
  }
}

/**
 * A place's ⋯ menu, titled `title` (named by `naming`: a pencil after it), its
 * entries asked of `groups` as it opens, in the slots' order
 */
export function placeMenu(doc: Document, title: () => string, groups: (menu: PlaceMenuBuilder) => readonly PlaceMenuGroup[], options: { readonly naming?: () => MenuNaming | undefined; readonly closed?: () => void } = {}): ToolMenu {
  return new ToolMenu(doc, title, (open) => assembled(groups(menuBuilder(PLACE_MENU_SLOTS, open))), options);
}

/**
 * The builder a view's `menu` is given: the place's, its documented members alone (an item's other fields dropped), so
 * the place's own builders can change without a change of the views' contract
 */
export function viewMenuBuilder(menu: PlaceMenuBuilder): ViewMenuBuilder {
  type Item = Parameters<ViewMenuBuilder["item"]>[0];
  // (Those given alone: an entry left out is not one given as undefined)
  const defined = <T extends object>(given: T) => Object.fromEntries(Object.entries(given).filter(([, value]) => value !== undefined)) as T;
  const picked = ({ label, icon, run, checked, disabled, hint, danger }: Item) => defined({ label, icon, run, checked, disabled, hint, danger });
  const entry = (made: MenuEntry) => made as unknown as ViewMenuEntry;
  const group = (made: PlaceMenuGroup) => made as unknown as ViewMenuGroup;
  const entries = (given: readonly ViewMenuEntry[]) => given as unknown as readonly MenuEntry[];
  return {
    slot: {
      view: (given) => group(menu.slot.view(entries(given))),
      custom: (section, given) => group(menu.slot.custom(section, entries(given))),
    },
    item: (item) => entry(menu.item(picked(item))),
    submenu: ({ label, icon, value, disabled, hint }, given) => entry(menu.submenu(defined({ label, icon, value: value === undefined ? undefined : { text: value }, disabled, hint }), () => entries(given()))),
    separator: () => entry(menu.separator()),
  };
}
