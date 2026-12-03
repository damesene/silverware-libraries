// A place's menu (⋯ in its bar): the shared menu (shared/menu.ts, drawn in
// Silverware Database's look, `swd-menu-…`) of entries put in by what they do
// (shared/menuslots.ts): the core's (Group by, Edit source), the modules'
// (Properties) and the view's own, each given this menu's builder as it opens
// and giving back groups, in its slots or in sections of their own. Where each
// shows is this menu's. Opened and closed as any tool's menu (`toolMenu`, the
// sort's too): Silverware Core's, in the database's look.
import { type Menu, overlays } from "silverware-core";
import { el } from "../../../shared/elements.ts";
import type { MenuBack, MenuEntry, MenuLook, MenuNaming } from "../../../shared/menu.ts";
import { customSections, type MenuBuilder, type MenuGroup, menuBuilder, slotEntries } from "../../../shared/menuslots.ts";
import { LIFTED_CLASS, PLACE_LOOK } from "../views/float.ts";
import { ICONS } from "./icons.ts";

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

export type PlaceMenu = {
  /** The tool's box: its button (the menu, Silverware Core's, lies in the body) */
  readonly box: HTMLElement;
  close(): void;
  /** Opened at a submenu, by the labels of the items leading to it (its value after a colon left out): the menu shown, undefined where one is missing */
  openAt(labels: readonly string[]): HTMLElement | undefined;
};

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
 * A tool of the place's bar opening a menu of the shared menu's (its entries
 * made as it opens: `entries`, given what shows other entries in the menu's
 * place), Silverware Core's menu under it (from its right edge, or its left:
 * `align`), following it as the page scrolls; Esc, its ×, a press beside or Tab
 * past its edges close it, as does an entry chosen, unless it showed others in
 * the menu's place (a submenu, a way back); the focus then back where it was.
 * The sort's and ⋯ alike.
 */
export function toolMenu(
  doc: Document,
  button: HTMLButtonElement,
  title: () => string,
  entries: (open: (heading: string, entries: readonly MenuEntry[]) => void) => readonly MenuEntry[],
  // What the menu is about named in its title (a pencil: the database's name), the menu closed once it is saved; not in a submenu
  naming?: () => MenuNaming | undefined,
  // Told as the user closes it (not as the place closes it, drawn anew)
  closed?: () => void,
  // Which of the tool's edges it lines up with: its right (the tools at the bar's end), its left (the view's picker, at its start)
  align: "end" | "start" = "end",
): PlaceMenu {
  button.setAttribute("aria-haspopup", "menu");
  button.setAttribute("aria-expanded", "false");
  const box = el(doc, "span", "swd-tool-box", button);
  let menu: Menu | undefined;
  // Whether it closes as the user closes it (told), not as the place does (drawn anew)
  let byUser = true;
  const close = (told = true) => {
    if (!menu?.isOpen) return;
    byUser = told;
    menu.close();
  };
  const show = (heading: string, made: readonly MenuEntry[], back?: MenuBack, named?: MenuNaming) => {
    // (Run, an entry closes the menu first, but one showing others in its place: a submenu's, marked so by the
    // builder; a name saved closes it too: Silverware Core's menu's rule)
    const content = { title: heading, entries: made, ...(back ? { back } : {}), ...(named ? { naming: named } : {}) };
    if (menu?.isOpen) return menu.show(content);
    byUser = true;
    // (Its classes the database's own, as when it lay in its tool's box; its values the place's, a space-style's too)
    menu = overlays.menu(doc, {
      ...content,
      look: LOOK,
      at: button,
      placement: { align },
      classes: `swd-menu ${LIFTED_CLASS}`,
      // (The place's values taken along into the body: a space-style may set them on it)
      takes: PLACE_LOOK,
      follows: true,
      closed: () => {
        button.setAttribute("aria-expanded", "false");
        // (Not told where its tool left the page: the place drawn anew, which hands what was open on)
        if (byUser && button.isConnected) closed?.();
      },
    });
    button.setAttribute("aria-expanded", "true");
  };
  const open = () => {
    // A submenu's way back goes to the level it was opened from (Group › Group by: back to Group)
    let level: () => void;
    const top = () => {
      level = top;
      show(title(), entries(opened), undefined, naming?.());
    };
    const opened = (heading: string, others: readonly MenuEntry[]) => {
      const parent = level;
      const self = () => {
        level = self;
        show(heading, others, { icon: ICONS.back, run: parent });
      };
      self();
    };
    top();
  };
  button.addEventListener("click", () => (menu?.isOpen ? close() : open()));
  return {
    box,
    close: () => close(false),
    openAt(labels) {
      if (!menu?.isOpen) open();
      for (const label of labels) {
        const item = [...(menu?.element.querySelectorAll<HTMLElement>(".swd-menu-item") ?? [])].find((one) => one.querySelector(".swd-label")?.textContent?.split(": ")[0] === label);
        if (!item) return undefined;
        item.click();
      }
      return menu?.isOpen ? menu.element : undefined;
    },
  };
}

/**
 * A place's ⋯ and its menu, titled `title` (named by `naming`: a pencil after
 * it), its entries asked of `groups` as it opens, in the slots' order
 */
export function placeMenu(doc: Document, title: () => string, groups: (menu: PlaceMenuBuilder) => readonly PlaceMenuGroup[], naming?: () => MenuNaming | undefined, closed?: () => void): PlaceMenu {
  const button = el(doc, "button", { class: "swd-tool swd-more", title: "More", attrs: { "aria-label": "More" } }, el(doc, "span", { class: "swd-tool-icon", html: ICONS.more }));
  return toolMenu(doc, button, title, (open) => assembled(groups(menuBuilder(PLACE_MENU_SLOTS, open))), naming, closed);
}
