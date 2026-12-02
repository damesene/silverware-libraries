// A menu over the page (docs/silverware-core.md, *Services* C, from shared/popupmenu.ts, gone in step 7), laid in
// the overlays' stack: its entries data (`MenuEntry`), drawn by shared/menu.ts' markup with the caller's base
// (`<base>-menu-item`…), in a box of the plugin's own look (`<base>-popup <base>-menu`, its style page placing and
// drawing it). Opened at an anchor (an element: under it, its right edge by the element's; a point: there),
// flipped over it where it has no room under it and has above, else as low as it fits, scrolled where taller than the
// part of the window seen (an on-screen keyboard's room out); or, as the caller asks (a phone), a sheet along the seen
// window's bottom (`<base>-popup-sheet`). One menu open across plugins: one opening closes the one open where that is
// on top. Closed by a press beside it (not on what opened it), Esc wherever the focus is (but in the host's own
// elements or a `dialog` element), its ×, or an entry run (before it runs; not an item opening a submenu, nor a row's
// option that `keepsOpen`); a submenu takes the menu's place (`show`), its way back the caller's (`MenuBack`). The
// focus goes into it as it opens and back to what had it as it closes (the stack's rule; from a field, after a press
// beside too); opened by a finger, never to the page's editor (whose focus raises the on-screen keyboard).
import { focusMenu, type MenuBack, type MenuEntry, type MenuLook, type MenuNaming, namingThatCloses, onMenuClose, renderMenu, wrapRuns } from "../../../shared/menu.ts";
import { layerVariable } from "../../../shared/layers.ts";
import { overWindowOf } from "../../../shared/overwindow.ts";
import { COMPANION_ATTRIBUTE, inCompanion } from "../../../shared/editor.ts";
import { deepActiveElement } from "../../../shared/shadow.ts";
import { mount } from "./mount.tsx";
import { type Overlay, stack } from "./stack.ts";

// The room a menu keeps from the window's edges where it is held in it (px)
const MARGIN = 8;
// The gap between a menu and the element it opened under
const GAP = 4;

/** Where a menu opens: under an element, or at a point of the window (a context menu) */
export type MenuAnchor = HTMLElement | { readonly x: number; readonly y: number };

/** What a menu shows: its title and entries, a way back where it is a submenu, its title a name to set */
export type MenuContent = { readonly title: string; readonly entries: readonly MenuEntry[]; readonly back?: MenuBack; readonly naming?: MenuNaming };

export type MenuOptions = MenuContent & {
  readonly look: MenuLook;
  readonly at: MenuAnchor;
  /** A sheet along the bottom of the window seen, not by its anchor (a phone) */
  readonly sheet?: boolean;
  /** Whether an entry run closes it first (default); false: the caller shows it anew, or closes it */
  readonly closesOnRun?: boolean;
  /** Elements a press in is not beside it, beyond its anchor */
  readonly keeps?: readonly Node[];
  /** Told once it is closed, whichever way */
  readonly closed?: () => void;
};

/** A menu open */
export type Menu = {
  readonly element: HTMLElement;
  readonly isOpen: boolean;
  /** Its content replaced (a submenu in its place, or back), placed again and focused */
  show(content: MenuContent): void;
  close(): void;
};

// The one menu open across plugins
let openMenu: Menu | undefined;

const isElement = (at: MenuAnchor): at is HTMLElement => typeof (at as Partial<HTMLElement>).getBoundingClientRect === "function";

/** Whether a menu on this window would better be a sheet: a narrow window with a coarse pointer (a phone) */
export function prefersSheet(win: Window): boolean {
  return !!win.matchMedia?.("(max-width: 600px) and (pointer: coarse)").matches;
}

// The kind of pointer of each document's last press (`pointerType`: a finger, a pen, a mouse), read as it begins (a
// capture listener of the document, before any element's own)
const lastPress = new WeakMap<Document, string>();
function followPresses(doc: Document): void {
  if (lastPress.has(doc)) return;
  lastPress.set(doc, "");
  doc.addEventListener("pointerdown", (event) => void lastPress.set(doc, event.pointerType), { capture: true });
}
// (The window's own document followed as the core is evaluated: the press opening the first menu is seen)
if (typeof document !== "undefined") followPresses(document);

/**
 * Whether the menu was opened by a finger (where a text's focus raises an on-screen keyboard): the last press's
 * pointer, else the window's (`pointer: coarse`, where no press was seen yet)
 */
function byFinger(doc: Document): boolean {
  followPresses(doc);
  const press = lastPress.get(doc);
  if (press) return press === "touch" || press === "pen";
  return !!doc.defaultView?.matchMedia?.("(pointer: coarse)").matches;
}

/** A menu at an anchor, over the page, on top of the stack; closing the menu open (any plugin's) first */
export function showMenu(doc: Document, options: MenuOptions): Menu {
  // (The one open closed where it is on top: one under what it opened, a dialog, stays with it, the one open again as
  // this one closes)
  if (openMenu?.isOpen && stack.top.value?.element === openMenu.element) openMenu.close();
  // (Read after that one closed: it may have given the one under its dialog back)
  const previous = openMenu?.isOpen ? openMenu : undefined;
  const { look, at } = options;
  const base = look.base;
  let holder: HTMLElement | null = null;
  const mounted = mount(doc, <div ref={(element) => void (holder = element)} class={`${base}-popup ${base}-menu${options.sheet ? ` ${base}-popup-sheet` : ""}`} />);
  const box = holder!;
  // Opened from a field's shadow root (an editor's), or from an element acting on one (a companion): the focus there
  // keeps the field's surface (marked until rule (d) takes it, by its anchor, the opener)
  const anchorElement = isElement(at) ? at : undefined;
  const inShadow = !!anchorElement && anchorElement.getRootNode() instanceof (doc.defaultView?.ShadowRoot ?? ShadowRoot);
  const fromField = !!anchorElement && (inShadow || inCompanion(anchorElement));
  if (fromField) box.setAttribute(COMPANION_ATTRIBUTE, "");
  // On a finger, the focus given back to nothing where the page's editor had it: it kept it as the anchor was pressed
  // (an opener holds the press), and its focus would raise the on-screen keyboard after every choice. Anything else
  // that had it gets it back: the anchor (pressed by a key), a field (an editor's shadow root, a companion: a grid's
  // cell edited keeps its editing), what is in an overlay (a dialog's input). A fine pointer gives it back to the
  // editor too (its cursor kept, step 6's decision 16)
  const active = deepActiveElement(doc);
  const anchorHeld = !!anchorElement && !!active && anchorElement.contains(active);
  const inField = !!active && (active.getRootNode() instanceof (doc.defaultView?.ShadowRoot ?? ShadowRoot) || inCompanion(active));
  const pageEditor = !!active && active !== doc.body && !inField && !stack.at(active);
  const giveBackNothing = !fromField && !anchorHeld && pageEditor && byFinger(doc);
  // Opened from what one plugin shows over the window outside the stack (a database's peek, until step 7): over it,
  // as its own panels are
  const host = anchorElement && inShadow ? (anchorElement.getRootNode() as ShadowRoot).host : anchorElement;
  if (host && overWindowOf(host) && !stack.at(host)) box.style.zIndex = `calc(var(${layerVariable("sheetPanel")}) + 1)`;
  let overlay: Overlay;
  const close = () => overlay.close();
  const draw = (content: MenuContent) => {
    const entries = options.closesOnRun === false ? content.entries : closingRuns(content.entries, close);
    const naming = options.closesOnRun === false ? content.naming : namingThatCloses(content.naming, close);
    const rendered = renderMenu(doc, look, content.title, entries, content.back, naming);
    onMenuClose(rendered, look, close);
    // (Esc on the menu itself: its markup keeps every key it hears from what holds it, the stack's listener too)
    rendered.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      event.preventDefault();
      close();
    });
    box.replaceChildren(rendered);
    return rendered;
  };
  const rendered = draw(options);
  overlay = stack.open(box, {
    kind: "menu",
    escapeAnywhere: true,
    // (From a field: the focus back there however it closes, the field not left under what was chosen)
    focusBackOnPress: fromField,
    ...(giveBackNothing ? { returnFocus: null } : {}),
    keeps: [...(anchorElement ? [anchorElement] : []), ...(options.keeps ?? [])],
    // (Its anchor its logical parent; at a point, what had the focus)
    ...(anchorElement ? { opener: anchorElement } : {}),
    closed: () => {
      mounted.unmount();
      if (openMenu === menu) openMenu = previous?.isOpen ? previous : undefined;
      options.closed?.();
    },
  });
  place(doc, box, at, !!options.sheet);
  focusMenu(rendered, look);
  const menu: Menu = {
    element: box,
    get isOpen() {
      return overlay.isOpen;
    },
    show: (content) => {
      if (!overlay.isOpen) return;
      const shown = draw(content);
      place(doc, box, at, !!options.sheet);
      focusMenu(shown, look);
    },
    close,
  };
  openMenu = menu;
  return menu;
}

/**
 * The entries with each run closing the menu first, but an item opening a submenu (shown in its place) and a row's
 * option that keeps it open
 */
function closingRuns(entries: readonly MenuEntry[], close: () => void): MenuEntry[] {
  const closing = (run: () => void) => () => (close(), run());
  return entries.map((entry): MenuEntry => {
    if (entry.kind === "item") return entry.submenu ? entry : { ...entry, run: closing(entry.run) };
    if (entry.kind === "segmented") return { ...entry, options: entry.options.map((option) => (option.keepsOpen ? option : { ...option, run: closing(option.run) })) };
    return wrapRuns([entry], closing)[0]!;
  });
}

/** A menu's box placed in the window: by its anchor (flipped, held in, scrolled), or as a sheet along the bottom */
function place(doc: Document, box: HTMLElement, at: MenuAnchor, sheet: boolean): void {
  const win = doc.defaultView;
  const windowWidth = win?.innerWidth ?? Infinity;
  const seenTop = win?.visualViewport?.offsetTop ?? 0;
  const seenHeight = win?.visualViewport?.height ?? win?.innerHeight ?? Infinity;
  const room = seenHeight - 2 * MARGIN;
  box.style.maxHeight = "";
  box.style.overflowY = "";
  if (sheet) {
    box.style.left = `${MARGIN}px`;
    if (Number.isFinite(windowWidth)) box.style.width = `${windowWidth - 2 * MARGIN}px`;
    if (box.getBoundingClientRect().height > room) {
      box.style.maxHeight = `${room}px`;
      box.style.overflowY = "auto";
    }
    box.style.top = `${seenTop + seenHeight - MARGIN - box.getBoundingClientRect().height}px`;
    return;
  }
  const anchor = isElement(at) ? at.getBoundingClientRect() : { top: at.y, bottom: at.y, left: at.x, right: at.x };
  box.style.top = `${anchor.bottom + (isElement(at) ? GAP : 0)}px`;
  // (Its right edge by what opened it, a point its left; all of it in the window: as wide as it is drawn)
  if (Number.isFinite(windowWidth)) box.style.maxWidth = `${windowWidth - 2 * MARGIN}px`;
  box.style.left = `${MARGIN}px`;
  const width = box.getBoundingClientRect().width || 220;
  const wanted = isElement(at) ? anchor.right - width : anchor.left;
  box.style.left = `${Math.max(MARGIN, Math.min(wanted, windowWidth - width - MARGIN))}px`;
  if (box.getBoundingClientRect().height > room) {
    box.style.maxHeight = `${room}px`;
    box.style.overflowY = "auto";
  }
  const height = box.getBoundingClientRect().height;
  const bottom = seenTop + seenHeight;
  const gap = isElement(at) ? GAP : 0;
  if (anchor.bottom + gap + height > bottom) {
    const above = anchor.top - gap - height;
    box.style.top = `${above >= seenTop ? above : Math.max(seenTop + MARGIN, bottom - height - MARGIN)}px`;
  }
}

/**
 * An element opening a menu as it is pressed, the menu made then; closed by a press beside it, Esc, or a second press;
 * all of it gone as `signal` aborts. What the element is in (a link SilverBullet follows, an editor moving its cursor)
 * does not get the press
 */
export function opensMenu(doc: Document, trigger: HTMLElement, menu: () => Omit<MenuOptions, "at" | "closed">, signal?: AbortSignal): void {
  trigger.setAttribute("aria-haspopup", "menu");
  trigger.setAttribute("aria-expanded", "false");
  let open: Menu | undefined;
  const hold = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  const toggle = () => {
    if (open?.isOpen) return open.close();
    open = showMenu(doc, {
      ...menu(),
      at: trigger,
      closed: () => {
        open = undefined;
        trigger.setAttribute("aria-expanded", "false");
      },
    });
    trigger.setAttribute("aria-expanded", "true");
  };
  const pressed = (event: Event) => {
    hold(event);
    toggle();
  };
  trigger.addEventListener("mousedown", hold, { signal });
  trigger.addEventListener("pointerdown", (event) => event.stopPropagation(), { signal });
  trigger.addEventListener("click", pressed, { signal });
  // A finger: SilverBullet follows a link as a touch on it ends (its LinkWidget's touchend), before any click: the touch
  // ending on the trigger is the trigger's; one that moved is a scroll, left to what it is in
  let moved = false;
  trigger.addEventListener("touchstart", () => void (moved = false), { signal, passive: true });
  trigger.addEventListener("touchmove", () => void (moved = true), { signal, passive: true });
  trigger.addEventListener("touchend", (event) => void (moved || pressed(event)), { signal });
  signal?.addEventListener("abort", () => open?.close());
}
