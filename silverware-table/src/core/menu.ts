// Silverware Table's menus: Silverware Core's (`overlays.menu`), shared/menu.tsx in its look (classes swt-…, its
// icons), floating over the page. The core's: modules give their entries (src/menu.ts) and get one through
// TableHost.floatingMenu.
import { type Menu, type MenuAnchor, type MenuPlacement, overlays } from "silverware-core";
import { type MenuLook, startNaming as startShared } from "../../../shared/menu.tsx";
import { ICONS } from "../icons.ts";
import type { MenuBack, MenuEntry, MenuNaming } from "../menu.ts";

export type { Menu as FloatingMenu, MenuAnchor, MenuBox, MenuContent, MenuPlacement } from "silverware-core";

const LOOK: MenuLook = { base: "swt", renameIcon: ICONS.rename };

/** What a floating menu opens with: where, a way back where it is a submenu, its title a name to set, what closing it tells */
export type FloatingMenuOptions = {
  readonly back?: MenuBack;
  readonly naming?: MenuNaming;
  /** Where it opens: by an element or a box of the window, or at a point */
  readonly at: MenuAnchor;
  readonly placement?: MenuPlacement;
  /** Elements a press in is not beside it, beyond its anchor */
  readonly keeps?: readonly Node[];
  /** Told once it is closed, whichever way (Esc, its ×, a press beside, its owner) */
  readonly closed: () => void;
};

/** The menu's title as a field, its name to type (the pencil pressed) */
export function startNaming(menu: HTMLElement): void {
  startShared(menu, LOOK);
}

// A table's menu's classes, and what finds one by them
const MENU_CLASSES = "swt-floating swt-menu swt-visible";
const MENU_SELECTOR = ".swt-floating.swt-menu";

/**
 * Whether a node is in a menu of the table's (`floatingMenu`): told by its classes, so a menu taking the focus as it
 * opens, before its owner knows it (`TableHost.isFloating`), is one too
 */
export function inFloatingMenu(node: Node): boolean {
  const element = node instanceof Element ? node : node.parentElement;
  return !!element?.closest(MENU_SELECTOR);
}

/**
 * A menu floating over the page (Silverware Table's controls, not SilverBullet's content), on top of Silverware
 * Core's stack: placed, focused, closed by Esc, its × or a press beside; its entries closing it as their owner wraps
 * them (none closes it by itself). Its classes the table's (`swt-floating swt-menu swt-visible`: a theme may select
 * them), as before the core drew it
 */
export function floatingMenu(doc: Document, title: string, entries: readonly MenuEntry[], options: FloatingMenuOptions): Menu {
  return overlays.menu(doc, {
    look: LOOK,
    title,
    entries,
    ...(options.back ? { back: options.back } : {}),
    ...(options.naming ? { naming: options.naming } : {}),
    at: options.at,
    ...(options.placement ? { placement: options.placement } : {}),
    ...(options.keeps ? { keeps: options.keeps } : {}),
    classes: MENU_CLASSES,
    closesOnRun: false,
    closed: options.closed,
  });
}
