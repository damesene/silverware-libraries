// A side panel (docs/silverware-core.md, *Services* C: Silverware Assets' file panel, a database's peek, onto it in step
// 7), drawn by the core in Preact and laid in the overlays' stack as a sheet: at the right of the editor's area
// (`page.editor.rect()`, followed by `page.editor.changed`; the window's where the host gives none), the whole window
// seen on a phone (a window `PHONE_WIDTH` wide at most, its grip doing nothing there), its width dragged by its
// left edge, keyed (← →) or taken back to its style page's (a double click), and kept by its kind on this device
// (`widthKey`: the browser's storage, where it keeps anything; or where the caller keeps it, `widthKept`: a setting). Esc
// (wherever the focus is, the page's editor too) closes the top one alone, or does what it asks (`escape`: a database's
// peek asks first whether what is typed in it could be written), and a press beside it where it asks (`closesBeside`, or
// what it does then: a database's peek; Silverware Assets' panel leaves the page beside it to be used): a second panel lies
// on top of the first, which stays as it was. Its frame: `<aside class="<base>" role="dialog">`, its grip `<base>-resize` first, then the
// caller's content (its head with its own ×, its body); marked a side panel (`data-silverware-side-panel`), and shown
// over the window where it asks (`overWindow`). Its CSS the template shared/sidepanel.css.
import { effect, signal } from "@preact/signals";
import { page } from "../page.ts";
import { type Content, mount } from "./mount.tsx";
import { type Overlay, stack } from "./stack.ts";

// The narrowest a panel may be dragged to, and a step of the arrow keys (px)
const MIN_WIDTH = 320;
const KEY_STEP = 40;
// A window this wide at most is a phone's: the panel is the whole window seen
export const PHONE_WIDTH = 600;

/** Where a panel's width set is kept by its caller (a setting of its own): read as it opens, kept as it is set (none: its style page's) */
export type KeptWidth = {
  read(): number | undefined;
  keep(width: number | undefined): void;
};

export type SidePanelOptions = {
  /** The classes' base (`swa-side-panel`) */
  readonly base: string;
  /** What it shows, for assistive technology (a file's name); or `labelledBy` */
  readonly label?: string;
  /** The id of what names it, in its content (a database's peek: its item's name), in place of `label` */
  readonly labelledBy?: string;
  /** The key its width is kept by on this device, one for each kind of panel (`silverware.assets.peekWidth`); or `widthKept` */
  readonly widthKey?: string;
  /** Where its width is kept by the caller (a database's peek: its module's setting), in place of `widthKey` */
  readonly widthKept?: KeptWidth;
  /** What is in it after its grip: Preact's children */
  readonly content: Content;
  /** Marked as shown over the whole window too (a database's peek, Silverware Assets' panel) */
  readonly overWindow?: boolean;
  /**
   * Closed by a press beside it too, or what such a press does (a database's peek: closed once the press is over, where
   * it showed no other item), given its pointerdown; else the page beside it is the user's
   */
  readonly closesBeside?: boolean | ((event: Event) => void);
  /** Esc while it is on top, wherever the focus is (default: closed; a database's peek: closed where what is typed is written) */
  readonly escape?: () => void;
  /** Where the focus goes back as it closes (default: what had it as it opened; `null`: nowhere, the caller gives it back) */
  readonly returnFocus?: HTMLElement | null;
  /** The element focused as it opens (else none: the focus stays where it is) */
  readonly focus?: HTMLElement;
  /** Told once it is closed, whichever way */
  readonly closed?: () => void;
};

export type SidePanel = {
  readonly element: HTMLElement;
  readonly isOpen: boolean;
  close(): void;
};

/** A width kept on this device by a key (the browser's storage, where it keeps anything) */
function storedWidth(key: string): KeptWidth {
  return {
    read: () => {
      try {
        return Number(localStorage.getItem(key));
      } catch {
        return undefined;
      }
    },
    keep: (width) => {
      try {
        if (width === undefined) localStorage.removeItem(key);
        else localStorage.setItem(key, String(width));
      } catch {
        // (Not kept: the width holds for this panel alone)
      }
    },
  };
}

/** The width kept, the narrowest a panel may be where it is less; none where none is kept (0, not a number) */
function keptWidth(kept: KeptWidth | undefined): number | undefined {
  const width = kept?.read();
  return width !== undefined && Number.isFinite(width) && width > 0 ? Math.max(MIN_WIDTH, width) : undefined;
}

/** A side panel open on top of the stack */
export function openSidePanel(doc: Document, options: SidePanelOptions): SidePanel {
  const win = doc.defaultView;
  const { base } = options;
  let root: HTMLElement | null = null;
  // The width set (none: its style page's), within the window
  let width: number | undefined;
  const widest = () => win?.innerWidth ?? Infinity;
  // The width shown and the widest it may be, as its grip tells them (a window splitter's value: WAI-ARIA's focusable
  // separator); measured once it is placed in the document
  const shownWidth = signal(MIN_WIDTH);
  const widestShown = signal(MIN_WIDTH);
  const setWidth = (wanted: number | undefined) => {
    width = wanted === undefined ? undefined : Math.round(Math.min(Math.max(MIN_WIDTH, wanted), Math.max(MIN_WIDTH, widest())));
    place();
  };
  // The width as its style sets it (its box's own, as `width` is written; its edge not counted): what a drag or a key
  // starts from, and what its grip tells
  // (Its box's laid out where no width is computed: a document laid out by nothing)
  const styled = () => {
    if (!root || !win) return 0;
    const computed = parseFloat(win.getComputedStyle(root).width);
    return Number.isFinite(computed) && computed > 0 ? computed : root.getBoundingClientRect().width;
  };
  const kept = options.widthKept ?? (options.widthKey === undefined ? undefined : storedWidth(options.widthKey));
  // (The width shown kept: one past the area's room, which holds the panel narrower, is not)
  const keep = () => {
    // (Its computed width, as the style's is set: its box's own, its edge not counted where the box is the content's;
    // nothing laid out, the width set)
    const shown = root && win ? Math.round(styled()) : NaN;
    if (width !== undefined && shown > 0 && shown < width) width = shown;
    kept?.keep(width);
  };
  // (On a phone the panel is the whole window: its grip moves nothing, and keeps no width for a wider one)
  const onPhone = () => !!win && win.innerWidth <= PHONE_WIDTH;
  const grip = {
    onPointerDown: (event: PointerEvent) => {
      if (event.button !== 0 || !root || onPhone()) return;
      event.preventDefault();
      const handle = event.currentTarget as HTMLElement;
      const start = { x: event.clientX, width: styled() };
      handle.setPointerCapture?.(event.pointerId);
      const move = (moved: PointerEvent) => setWidth(start.width + start.x - moved.clientX);
      const up = () => {
        handle.removeEventListener("pointermove", move);
        handle.removeEventListener("pointerup", up);
        handle.removeEventListener("pointercancel", up);
        keep();
      };
      handle.addEventListener("pointermove", move);
      handle.addEventListener("pointerup", up);
      handle.addEventListener("pointercancel", up);
    },
    onDblClick: () => {
      if (onPhone()) return;
      setWidth(undefined);
      keep();
    },
    onKeyDown: (event: KeyboardEvent) => {
      if ((event.key !== "ArrowLeft" && event.key !== "ArrowRight") || !root || onPhone()) return;
      event.preventDefault();
      setWidth(styled() + (event.key === "ArrowLeft" ? KEY_STEP : -KEY_STEP));
      keep();
    },
  };
  const mounted = mount(
    doc,
    // (`role` as Silverware Assets' panel has it: JSX's types allow an aside fewer roles than the browser does. Focusable
    // as a dialog's box is: a press on what in it takes no focus (a picture, its text) leaves the focus in it, not on the
    // page's body, where the stack keeps its keys from the host)
    <aside ref={(element) => void (root = element)} class={base} {...({ role: "dialog" } as object)} aria-label={options.label} aria-labelledby={options.labelledBy} tabIndex={-1} data-testid={base}>
      <div
        class={`${base}-resize`}
        data-testid={`${base}-resize`}
        title="Drag to set the panel's width (a double click: its default)"
        role="separator"
        aria-orientation="vertical"
        aria-label="The panel's width"
        aria-valuenow={shownWidth}
        aria-valuemin={MIN_WIDTH}
        aria-valuemax={widestShown}
        tabIndex={0}
        {...grip}
      />
      {options.content}
    </aside>,
  );
  const panel = mounted.element;

  /** Over the right of the editor's area (the window's where the host gives none), the whole window seen on a phone */
  function place(): void {
    if (!win) return;
    lay();
    told();
  }

  /** Its width as its grip tells it, read where it is in the document (laid out) */
  function told(): void {
    if (!panel.isConnected || !win) return;
    shownWidth.value = Math.round(styled());
    widestShown.value = Math.max(MIN_WIDTH, Math.round(parseFloat(panel.style.maxWidth) || win.innerWidth));
  }

  /** Its frame's place and size */
  function lay(): void {
    if (!win) return;
    const style = panel.style;
    const seenTop = win.visualViewport?.offsetTop ?? 0;
    const seenHeight = win.visualViewport?.height ?? win.innerHeight;
    if (onPhone()) {
      style.top = `${seenTop}px`;
      style.right = "0px";
      style.height = `${seenHeight}px`;
      style.bottom = "auto";
      style.width = `${win.innerWidth}px`;
      style.maxWidth = `${win.innerWidth}px`;
      return;
    }
    const area = page.editor.rect() ?? new DOMRect(0, 0, win.innerWidth, win.innerHeight);
    style.top = `${Math.max(0, area.top)}px`;
    style.right = `${Math.max(0, win.innerWidth - area.right)}px`;
    style.height = `${Math.max(0, Math.min(area.bottom, win.innerHeight) - Math.max(0, area.top))}px`;
    style.bottom = "auto";
    style.maxWidth = `${Math.max(0, Math.round(Math.min(area.width, win.innerWidth)))}px`;
    if (width === undefined) style.removeProperty("width");
    else style.width = `${width}px`;
  }

  // (Held within the window as it opens)
  setWidth(keptWidth(kept));
  // (Placed again as the editor's area may have moved, or the window changed)
  const stopArea = effect(() => {
    page.editor.changed.value;
    place();
  });
  const stopResize = page.onResize(doc, place);
  // (The visual viewport resized or moved; the virtual keyboard's rectangle changes neither)
  const stopSeen = page.onSeenChange(doc, (change) => change !== "keyboard" && place());
  let overlay: Overlay;
  overlay = stack.open(panel, {
    kind: "sheet",
    sidePanel: true,
    overWindow: !!options.overWindow,
    escapeAnywhere: true,
    ...(options.escape ? { escape: options.escape } : {}),
    beside: typeof options.closesBeside === "function" ? options.closesBeside : options.closesBeside ? undefined : "none",
    ...(options.returnFocus !== undefined ? { returnFocus: options.returnFocus } : {}),
    closed: () => {
      stopArea();
      stopResize();
      stopSeen();
      mounted.unmount();
      options.closed?.();
    },
  });
  told();
  options.focus?.focus({ preventScroll: true });
  return {
    element: panel,
    get isOpen() {
      return overlay.isOpen;
    },
    close: () => overlay.close(),
  };
}
