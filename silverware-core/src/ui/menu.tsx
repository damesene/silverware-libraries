// A menu over the page (docs/silverware-core.md, *Services* C; once shared/popupmenu.ts, each plugin's), laid in
// the overlays' stack: its entries data (`MenuEntry`), drawn by `MenuView` (menuview.tsx) with the caller's base
// (`<base>-menu-item`…), in a box of the plugin's own look (`<base>-popup <base>-menu`, its style page placing and
// drawing it). Opened at an anchor (an element: under it, its right edge by the element's; a point: there),
// flipped over it where it has no room under it and has above, else as low as it fits, scrolled where taller than the
// part of the window seen (an on-screen keyboard's room out); or, as the caller asks (a phone), a sheet along the seen
// window's bottom (`<base>-popup-sheet`). One menu open across plugins: one opening closes the one open where that is
// on top. Closed by a press beside it (not on what opened it), Esc wherever the focus is (but in the host's own
// elements or a `dialog` element), Tab past its edges, the focus gone elsewhere, its ×, or an entry run (before it runs; not an item opening a submenu, nor a row's
// option that `keepsOpen`); a submenu takes the menu's place (`show`), its way back the caller's (`MenuBack`). The
// focus goes into it as it opens and back to what had it as it closes (the stack's rule; from a field, after a press
// beside too); opened by a finger, never to the page's editor (whose focus raises the on-screen keyboard).
import { batch, signal } from "@preact/signals";
import { useLayoutEffect } from "preact/hooks";
import { type MenuBack, type MenuEntry, type MenuLook, type MenuNaming, namingThatCloses, wrapRuns } from "../../../shared/menu.tsx";
import { focusMenu, MenuView } from "./menuview.tsx";
import { layerVariable } from "./layers.ts";
import { overWindowOf } from "../../../shared/overwindow.ts";
import { inCompanion } from "../../../shared/editor.ts";
import { composing } from "../../../shared/keys.ts";
import { deepActiveElement } from "../../../shared/shadow.ts";
import { page } from "../page.ts";
import { presses } from "../presses.ts";
import { mount } from "./mount.tsx";
import { type Overlay, stack } from "./stack.ts";

// The room a menu keeps from the window's edges where it is held in it (px)
const MARGIN = 8;
// The gap between a menu and the element it opened under
const GAP = 4;
// The least room under the host's bar a menu taller than it scrolls in; less (a window made short by a keyboard or a
// zoom): over the bar
const MIN_ROOM = 120;

/** A box of the window (px): what a menu opens by where its caller measures it (a grip's box, kept by its cell) */
export type MenuBox = { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number };

/** Where a menu opens: by an element or a box of the window (under it, or at its right), or at a point (a context menu) */
export type MenuAnchor = HTMLElement | MenuBox | { readonly x: number; readonly y: number };

/**
 * Where a menu lies by an element or a box: under it (`below`, the default), over it (`above`: a tab at a board's
 * bottom), each flipped where only the other side has room, or at its right (`right`, its top by the anchor's top);
 * under or over it, which of its edges it lines up with: its right (`end`, the default), its left (`start`: a picker
 * at a bar's start), or centred (`center`)
 */
export type MenuPlacement = { readonly side?: "below" | "above" | "right"; readonly align?: "end" | "start" | "center" };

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
  /** Where it lies by its anchor (an element or a box): under it, its right edges at one, by default */
  readonly placement?: MenuPlacement;
  /** Its box's classes where the plugin's own differ from `<base>-popup <base>-menu` (a theme may select them) */
  readonly classes?: string;
  /** Properties (a plugin's variables) whose computed values its box takes from its anchor (an element), where they are set */
  readonly takes?: readonly string[];
  /**
   * Its anchor followed: placed again as anything but itself scrolls or the window resizes (once a frame), closed as
   * its anchor (an element) leaves the page (the host drawing it anew, or taking it out of view)
   */
  readonly follows?: boolean;
  /** Told once it is closed, whichever way */
  readonly closed?: () => void;
};

/** A menu open */
export type Menu = {
  readonly element: HTMLElement;
  readonly isOpen: boolean;
  /** Its content replaced (a submenu in its place, or back), placed again and focused */
  show(content: MenuContent): void;
  /** Its content as it is now, drawn in place: the same level changed, not another (`show`), what it draws kept (its parts' state, the focus) */
  update(content: MenuContent): void;
  /**
   * Placed again by its anchor (moved: the page scrolled), or by another (its anchor drawn anew): an element its anchor
   * from then on, followed and kept as the first was; a box none, nothing followed leaving the page meanwhile (a menu
   * handed on, its anchor drawn anew a moment later)
   */
  place(at?: MenuAnchor): void;
  close(): void;
};

// The one menu open across plugins
let openMenu: Menu | undefined;

const isElement = (at: MenuAnchor): at is HTMLElement => typeof (at as Partial<HTMLElement>).getBoundingClientRect === "function";
const isPoint = (at: MenuAnchor): at is { readonly x: number; readonly y: number } => !isElement(at) && typeof (at as { x?: unknown }).x === "number";

/** Whether a menu on this window would better be a sheet: a narrow window with a coarse pointer (a phone) */
export function prefersSheet(win: Window): boolean {
  return !!win.matchMedia?.("(max-width: 600px) and (pointer: coarse)").matches;
}

/**
 * Whether the menu was opened by a finger (where a text's focus raises an on-screen keyboard): the last press's
 * pointer (none after a key typed), else the window's (`pointer: coarse`, where no press nor key was seen yet)
 */
function byFinger(doc: Document): boolean {
  const press = presses.last(doc);
  if (press) return press === "touch" || press === "pen";
  return !!doc.defaultView?.matchMedia?.("(pointer: coarse)").matches;
}

/** A menu at an anchor, over the page, on top of the stack; closing the menu open (any plugin's) first */
export function showMenu(doc: Document, options: MenuOptions): Menu {
  // (The one open closed where it is on top, any plugin's, a popup of its own laid as one of them too, but where this one
  // opens from inside it: one under what it opened, a dialog, stays with it, the one open again as this one closes)
  stack.closeOneOpen(isElement(options.at) ? options.at : undefined);
  // (Read after that one closed: it may have given the one under its dialog back)
  const previous = openMenu?.isOpen ? openMenu : undefined;
  const { look } = options;
  let at = options.at;
  const base = look.base;
  // What it shows, and a key each content (a submenu is a menu anew), drawn by the root as they change
  const content = signal<MenuContent>(options);
  const shownKey = signal(0);
  // (Placed and focused by its opening first, below; after, by what is drawn: placed, and focused where it is another)
  let opened = false;
  let placedKey = 0;
  const drawn = () => {
    if (!opened || !overlay.isOpen) return;
    if (shownKey.peek() !== placedKey) {
      placedKey = shownKey.peek();
      // (Other content: from its top)
      box.scrollTop = 0;
      placeNow();
      focusMenu(box.firstElementChild as HTMLElement, look);
    } else placeNow();
  };
  let holder: HTMLElement | null = null;
  const mounted = mount(
    doc,
    <div ref={(element) => void (holder = element)} class={`${options.classes ?? `${base}-popup ${base}-menu`}${options.sheet ? ` ${base}-popup-sheet` : ""}`} data-testid={`${base}-popup`}>
      <MenuRoot />
    </div>,
  );
  const box = holder!;
  // Opened from a field's shadow root (an editor's), or from an element acting on one (a companion): the focus in it
  // keeps the field's surface by its anchor, its opener (rule (d): src/surfaces.ts), no mark of its own
  const anchorElement = isElement(at) ? at : undefined;
  // (The anchor followed now: another where it is placed by another, none where by a box)
  let anchored = anchorElement;
  // (The last element it was placed by, followed or not: the one it is opened from)
  let lastAnchor = anchorElement;
  const inShadow = !!anchorElement && anchorElement.getRootNode() instanceof (doc.defaultView?.ShadowRoot ?? ShadowRoot);
  const fromField = !!anchorElement && (inShadow || inCompanion(anchorElement));
  // On a finger, the focus given back to nothing where the page's editor had it: it kept it as the anchor was pressed
  // (an opener holds the press), and its focus would raise the on-screen keyboard after every choice. Anything else
  // that had it gets it back: the anchor (pressed by a key), a field (an editor's shadow root, a companion: a grid's
  // cell edited keeps its editing), what is in an overlay (a dialog's input). A fine pointer gives it back to the
  // editor too: its cursor kept, the user typing on where they were
  const active = deepActiveElement(doc);
  const anchorHeld = !!anchorElement && !!active && anchorElement.contains(active);
  const inField = !!active && (active.getRootNode() instanceof (doc.defaultView?.ShadowRoot ?? ShadowRoot) || inCompanion(active));
  const pageEditor = !!active && active !== doc.body && !inField && !stack.at(active);
  const giveBackNothing = !fromField && !anchorHeld && pageEditor && byFinger(doc);
  // Nothing had it (a button pressed in a browser that focuses none on a click, Safari's): back to its anchor where Tab
  // reaches it (not one kept out of Tab's way, `tabindex="-1"`: a toolbar keeping the focus in the page), a keyboard's
  // way on from there, never lost at nothing
  const toAnchor = !!anchorElement && (!active || active === doc.body) && anchorElement.matches('button, input, select, textarea, a[href], [tabindex]') && anchorElement.getAttribute("tabindex") !== "-1";
  // Opened from what a plugin shows over the window outside the stack (a table or a database in full screen, a table's
  // sheet): over it, as its own panels are
  const host = anchorElement && inShadow ? (anchorElement.getRootNode() as ShadowRoot).host : anchorElement;
  if (host && overWindowOf(host) && !stack.at(host)) box.style.zIndex = `calc(var(${layerVariable("sheetPanel")}) + 1)`;
  // (The plugin's values where it opened from: a space-style's, set on its place, not on the body the menu lies in)
  const view = doc.defaultView;
  if (anchorElement && options.takes?.length && view) {
    const style = view.getComputedStyle(anchorElement);
    for (const property of options.takes) box.style.setProperty(property, style.getPropertyValue(property));
  }
  const placeNow = () => place(doc, box, at, !!options.sheet, options.placement ?? {});
  // Followed as the page scrolls or the window resizes (once a frame; not as the menu itself scrolls)
  const following = new AbortController();
  if (options.follows && view) {
    let queued = false;
    const follow = (target: EventTarget | null) => {
      if (queued || (target instanceof Node && box.contains(target))) return;
      queued = true;
      view.requestAnimationFrame(() => {
        queued = false;
        if (overlay.isOpen) placeNow();
      });
    };
    const stopScroll = page.onScroll(doc, follow);
    const stopResize = page.onResize(doc, () => follow(null));
    following.signal.addEventListener("abort", () => {
      stopScroll();
      stopResize();
    });
    // (Its anchor gone, on any change of the document while it is open: one check a change, an observer of the body's
    // whole tree for each menu that follows, while it is open)
    if (anchorElement && view.MutationObserver) {
      const watched = new view.MutationObserver(() => {
        if (anchored && !anchored.isConnected) close();
      });
      watched.observe(doc.body, { childList: true, subtree: true });
      following.signal.addEventListener("abort", () => watched.disconnect());
    }
  }
  // What a press in is not beside it: its anchor first (the one placed by from then on), then the caller's
  const keeps: Node[] = [...(anchorElement ? [anchorElement] : []), ...(options.keeps ?? [])];
  let anchorKept = !!anchorElement;
  let overlay: Overlay;
  // (Declared as functions: the root drawn as it is mounted, above, takes them)
  function close(): void {
    overlay.close();
  }
  // (Esc on the menu itself: its markup keeps every key it hears from what holds it, the stack's listener too)
  function escape(event: KeyboardEvent): void {
    if (event.key !== "Escape" || event.defaultPrevented || composing(event)) return;
    event.preventDefault();
    close();
  }
  // Tab past its first or last control closes it, the focus back where it was (in the body the next control would
  // be none, or anything of the host's, the menu left open); on its way down, as its markup keeps its keys
  function tab(event: KeyboardEvent): void {
    if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey) return;
    const menu = event.currentTarget as HTMLElement;
    const controls = [...menu.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])')].filter((one) => !one.matches(":disabled") && !one.closest("[hidden]"));
    const at = deepActiveElement(doc);
    const edge = event.shiftKey ? controls[0] : controls[controls.length - 1];
    // (Shift+Tab on the menu itself, as it opened focused, or on none of its controls: past its first edge too)
    const past = !edge || at === edge || (event.shiftKey && !controls.some((control) => control === at));
    if (!past) return;
    event.preventDefault();
    close();
  }
  // The menu's content as its signals say, placed (and focused, where it is another) once it is drawn
  function MenuRoot() {
    const shown = content.value;
    const key = shownKey.value;
    useLayoutEffect(drawn, [shown, key]);
    const entries = options.closesOnRun === false ? shown.entries : closingRuns(shown.entries, close);
    const naming = options.closesOnRun === false ? shown.naming : namingThatCloses(shown.naming, close);
    return <MenuView key={key} look={look} title={shown.title} entries={entries} back={shown.back} naming={naming} close={close} keyDown={escape} keyDownCapture={tab} />;
  }
  overlay = stack.open(box, {
    kind: "menu",
    oneOpen: true,
    escapeAnywhere: true,
    // (From a field: the focus back there however it closes, the field not left under what was chosen)
    focusBackOnPress: fromField,
    ...(giveBackNothing ? { returnFocus: null } : toAnchor ? { returnFocus: anchorElement } : {}),
    keeps,
    // (Its anchor its logical parent; at a point, what had the focus)
    ...(anchorElement ? { opener: anchorElement } : {}),
    closed: () => {
      following.abort();
      mounted.unmount();
      if (openMenu === menu) openMenu = previous?.isOpen ? previous : undefined;
      options.closed?.();
    },
  });
  // The focus gone elsewhere (another plugin's popup outside the stack taking it): closed, one menu open across plugins.
  // Not into what opened it or it keeps, an overlay (one an entry opened over it), nor, for a field's, a companion
  box.addEventListener("focusout", (event) => {
    const to = event.relatedTarget;
    if (!overlay.isOpen || !(to instanceof Node) || box.contains(to)) return;
    if (anchored?.contains(to) || anchorElement?.contains(to) || options.keeps?.some((kept) => kept.contains(to)) || stack.at(to)) return;
    if (fromField && inCompanion(to)) return;
    close();
  });
  placeNow();
  focusMenu(box.firstElementChild as HTMLElement, look);
  opened = true;
  const menu: Menu = {
    element: box,
    get isOpen() {
      return overlay.isOpen;
    },
    show: (next) => {
      if (!overlay.isOpen) return;
      batch(() => {
        content.value = next;
        shownKey.value++;
      });
    },
    update: (next) => {
      if (!overlay.isOpen) return;
      content.value = next;
    },
    place: (to) => {
      if (!overlay.isOpen) return;
      if (to) {
        at = to;
        const element = isElement(to) ? to : undefined;
        if (element && element !== anchored) {
          if (anchorKept) keeps[0] = element;
          else keeps.unshift(element);
          anchorKept = true;
          // (Opened from it now: the focus back there as it closes, where it was to go back to the one before)
          if (lastAnchor && lastAnchor !== element) overlay.reopened(lastAnchor, element);
          lastAnchor = element;
        }
        anchored = element;
      }
      placeNow();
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

/**
 * A menu's box placed in the window: by its anchor (flipped, held in, scrolled), or as a sheet along the bottom; where
 * it was scrolled kept (placed again as the page scrolls or its anchor moves, it does not jump back to its top)
 */
function place(doc: Document, box: HTMLElement, at: MenuAnchor, sheet: boolean, placement: MenuPlacement): void {
  const scrolled = box.scrollTop;
  placeBox(doc, box, at, sheet, placement);
  if (scrolled) box.scrollTop = scrolled;
}

function placeBox(doc: Document, box: HTMLElement, at: MenuAnchor, sheet: boolean, placement: MenuPlacement): void {
  const win = doc.defaultView;
  const windowWidth = win?.innerWidth ?? Infinity;
  const seenTop = win?.visualViewport?.offsetTop ?? 0;
  const seenHeight = win?.visualViewport?.height ?? win?.innerHeight ?? Infinity;
  const bottom = seenTop + seenHeight;
  box.style.maxHeight = "";
  box.style.overflowY = "";
  if (sheet) {
    const room = seenHeight - 2 * MARGIN;
    box.style.left = `${MARGIN}px`;
    if (Number.isFinite(windowWidth)) box.style.width = `${windowWidth - 2 * MARGIN}px`;
    if (box.getBoundingClientRect().height > room) {
      box.style.maxHeight = `${room}px`;
      box.style.overflowY = "auto";
    }
    box.style.top = `${seenTop + seenHeight - MARGIN - box.getBoundingClientRect().height}px`;
    return;
  }
  const point = isPoint(at);
  const anchor: MenuBox = isElement(at) ? at.getBoundingClientRect() : point ? { top: at.y, bottom: at.y, left: at.x, right: at.x } : at;
  const right = !point && placement.side === "right";
  const gap = point ? 0 : GAP;
  // (Never over the host's bar above its editor's area, where any of the anchor is in that area, one partly scrolled
  // under the bar too, a point at the area's top edge too: SilverBullet's top bar)
  const editorTop = page.editor.rect()?.top;
  const inArea = editorTop !== undefined && (anchor.bottom > editorTop || (anchor.top === anchor.bottom && anchor.top >= editorTop));
  const underBar = inArea ? Math.max(seenTop, editorTop) : seenTop;
  // (All of it in the window: as wide as it is drawn, at most its own most, its style page's)
  box.style.maxWidth = "";
  if (Number.isFinite(windowWidth)) {
    const own = win?.getComputedStyle(box).maxWidth;
    const most = `${windowWidth - 2 * MARGIN}px`;
    box.style.maxWidth = own && own !== "none" ? `min(${own}, ${most})` : most;
  }
  box.style.left = `${MARGIN}px`;
  const width = box.getBoundingClientRect().width || 220;
  // (By an anchor: its right edge by the anchor's, its left, or centred, or at its right; a point: from it, leftwards
  // where it has no room at its right, as a context menu)
  const align = placement.align ?? "end";
  const wanted = point
    ? anchor.left + width > windowWidth - MARGIN && anchor.left - width >= MARGIN
      ? anchor.left - width
      : anchor.left
    : right
      ? anchor.right + gap
      : align === "start"
        ? anchor.left
        : align === "center"
          ? (anchor.left + anchor.right) / 2 - width / 2
          : anchor.right - width;
  box.style.left = `${Math.max(MARGIN, Math.min(wanted, windowWidth - width - MARGIN))}px`;
  // Under the bar where it fits there whole, or the room there is enough to scroll it in; else (a window made short by
  // a keyboard or a zoom) over the bar, rather than a menu too short to use
  const natural = box.getBoundingClientRect().height;
  const roomUnderBar = bottom - underBar - 2 * MARGIN;
  const top = roomUnderBar >= MIN_ROOM || natural <= roomUnderBar ? underBar : seenTop;
  // (The room it may take: from there to the window's bottom, so a tall menu scrolls rather than spill past either)
  const room = Math.max(0, bottom - top - 2 * MARGIN);
  box.style.top = `${right ? Math.max(anchor.top, top + MARGIN) : anchor.bottom + gap}px`;
  if (natural > room) {
    box.style.maxHeight = `${room}px`;
    box.style.overflowY = "auto";
  }
  const height = box.getBoundingClientRect().height;
  if (right) {
    // (At its right: moved up as far as it must to be whole in the window)
    if (Math.max(anchor.top, top + MARGIN) + height > bottom - MARGIN) box.style.top = `${Math.max(top + MARGIN, bottom - height - MARGIN)}px`;
    return;
  }
  const above = anchor.top - gap - height;
  const under = anchor.bottom + gap;
  // (Over it where asked and there is room, or under it where there is none there and is under it)
  // (Each side held MARGIN from the window's edges and the bar, as where it fits neither)
  const fitsAbove = above >= top + MARGIN;
  const fitsUnder = under + height <= bottom - MARGIN;
  if (!point && placement.side === "above" && (fitsAbove || !fitsUnder)) {
    box.style.top = `${fitsAbove ? above : Math.max(top + MARGIN, bottom - height - MARGIN)}px`;
    return;
  }
  if (!point && placement.side === "above") {
    box.style.top = `${under}px`;
    return;
  }
  if (!fitsUnder) box.style.top = `${fitsAbove ? above : Math.max(top + MARGIN, bottom - height - MARGIN)}px`;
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
