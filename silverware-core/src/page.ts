// The page's geometry (docs/silverware-core.md, *Services* D), one per window for every plugin: the host's panels lying
// over the page, the editor's area, the room a bar docked at an edge takes, the content's zoom and the host's markdown
// shown as written; the window's scrolls, resizes and the part of it seen (src/viewevents.ts). One watcher of the
// document each: the panels', the editor's area's and the markdown mode's started by the first subscriber of their signal and stopped after
// the last (the signals' `watched` and `unwatched`), the root's `style` followed for the window's life; what is
// measured is measured when asked, a `changed` signal only telling that it may have changed.
// Host-free: the core's binding hands what knows the host's DOM (`providePage`, as it loads); without one (a unit test,
// the playground) there are no panels and no editor's area. The room and the zoom are ours, CSS variables on the root
// (room.ts, shared/contentscale.ts name them), written here and followed whoever writes them.
import { batch, effect, type ReadonlySignal, signal, untracked } from "@preact/signals";
import { CONTENT_SCALE } from "../../shared/contentscale.ts";
import { roomVariable } from "./room.ts";
import type { SheetArea } from "../../shared/sheetarea.ts";
import { onResize, onScroll, onSeenChange } from "./viewevents.ts";

export type { SeenChange } from "./viewevents.ts";

/** A rectangle of the screen, as the plugins' geometry has it */
export type ScreenRect = { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number };

/** An edge of the window a bar may be docked at */
export type RoomEdge = "top" | "bottom";

/** The host's panels over the page, as its binding measures and watches them */
export type PanelsSide = {
  /** `view` less the panels lying over it */
  beside(view: ScreenRect): ScreenRect;
  /** Whether one lies over part of the page's editor now, not beside it */
  overPage(): boolean;
  /** `listener` told as a panel may have come, gone or moved; its end given back */
  watch(listener: () => void): () => void;
};

/** The host's editor's area, as its binding measures and watches it */
export type EditorAreaSide = {
  /** The editor's content box on screen; none where there is no editor */
  rect(): DOMRect | undefined;
  /** `listener` told as it may have changed (at most once a frame); its end given back */
  watch(listener: () => void): () => void;
};

/** The host's mode showing the page's markdown as written, as its binding asks and watches it */
export type SyntaxModeSide = {
  /** Whether the markdown is shown as written now (anything but true: not; a failure: not) */
  shown(): unknown;
  /** `listener` told as the mode may have changed (the host drew its widgets anew, a press in the text); its end given back */
  watch(listener: () => void): () => void;
};

/** What the host's binding hands the page's geometry: each part it knows */
export type PageSides = { readonly panels?: PanelsSide; readonly editorArea?: EditorAreaSide; readonly syntaxMode?: SyntaxModeSide };

let sides: PageSides = {};

/** A watcher of the document, running while its signal has a subscriber */
type Watcher = { restart(): void };
const watchers: Watcher[] = [];

/**
 * A signal counting the changes a watcher tells, the watcher (`start`, given what ticks it, giving its end) running
 * from its first subscriber to its last
 */
function ticking(name: string, start: (tick: () => void) => () => void): ReadonlySignal<number> {
  let stop: (() => void) | undefined;
  const changed = signal(0, {
    name,
    watched: () => void (stop = start(() => (changed.value = changed.peek() + 1))),
    unwatched: () => {
      stop?.();
      stop = undefined;
    },
  });
  watchers.push({
    restart: () => {
      if (!stop) return;
      stop();
      stop = start(() => (changed.value = changed.peek() + 1));
    },
  });
  return changed;
}

/**
 * The host's parts handed by its binding (once, as it loads; a test anew, `{}` for none): a watcher running meanwhile
 * watches the new ones
 */
export function providePage(given: PageSides): void {
  sides = given;
  for (const watcher of watchers) watcher.restart();
}

const panelsChanged = ticking("page.panels.changed", (tick) => sides.panels?.watch(tick) ?? (() => {}));
const editorChanged = ticking("page.editor.changed", (tick) => sides.editorArea?.watch(tick) ?? (() => {}));

/**
 * Whether the host shows the page's markdown as written: asked of its binding as it may have changed, from the signal's
 * first subscriber to its last (one watcher of the document for every plugin following it; shared/syntaxmode.ts)
 */
function syntaxModeSignal(): ReadonlySignal<boolean> {
  let stop: (() => void) | undefined;
  // (Asks in turn: the last one's answer counts)
  let asks = 0;
  const ask = async () => {
    const turn = ++asks;
    const [shown] = await Promise.allSettled([sides.syntaxMode?.shown()]);
    if (turn === asks) mode.value = shown.status === "fulfilled" && shown.value === true;
  };
  const start = () => {
    void ask();
    return sides.syntaxMode?.watch(() => void ask()) ?? (() => {});
  };
  const mode = signal(false, {
    name: "page.syntaxMode",
    watched: () => void (stop = start()),
    unwatched: () => {
      stop?.();
      stop = undefined;
    },
  });
  watchers.push({
    restart: () => {
      if (!stop) return;
      stop();
      stop = start();
    },
  });
  return mode;
}

const syntaxMode = syntaxModeSignal();

/** The editor's area as a panel beside the page asks for it: its listener told as `changed` ticks, not as it starts */
function editorSheetArea(): SheetArea {
  return {
    rect: () => sides.editorArea?.rect(),
    watch: (listener) => {
      let first = true;
      return effect(() => {
        void editorChanged.value;
        if (first) first = false;
        else untracked(listener);
      });
    },
  };
}

// The root's variables, followed by one observer of its `style` for as long as the window lives, started as this module
// is evaluated in a document: cheap (the root's `style` alone), and a signal read bare or derived (`computed`) is then
// never one of before. A write of ours (`setRoom`, `setContentScale`) is in its signal at once; one of another script (a
// UI test) within a microtask, as the observer is told.

const root = (): HTMLElement | undefined => (typeof document === "undefined" ? undefined : document.documentElement);

const styleOf = (name: string): string => root()?.style.getPropertyValue(name) ?? "";

function readRoom(edge: RoomEdge): number | undefined {
  const px = parseFloat(styleOf(roomVariable(edge)));
  return Number.isFinite(px) ? px : undefined;
}

function readContentScale(): number {
  const scale = parseFloat(styleOf(CONTENT_SCALE));
  return Number.isFinite(scale) && scale > 0 ? scale : 1;
}

const roomTop = signal(readRoom("top"), { name: "page.room.top" });
const roomBottom = signal(readRoom("bottom"), { name: "page.room.bottom" });
const contentScale = signal(readContentScale(), { name: "page.contentScale" });

/** The three signals taken from the root anew (each tells only where its value changed) */
function refreshVariables(): void {
  batch(() => {
    roomTop.value = readRoom("top");
    roomBottom.value = readRoom("bottom");
    contentScale.value = readContentScale();
  });
}

{
  const element = root();
  const Observer = element?.ownerDocument.defaultView?.MutationObserver;
  if (element && Observer) new Observer(refreshVariables).observe(element, { attributes: true, attributeFilter: ["style"] });
}

/** The room taken at an edge set (px), or given back (undefined): `--sw-room-<edge>` on the root */
function setRoom(edge: RoomEdge, px: number | undefined): void {
  const style = root()?.style;
  if (style) {
    if (px === undefined) style.removeProperty(roomVariable(edge));
    else style.setProperty(roomVariable(edge), `${px}px`);
  }
  refreshVariables();
}

/** The content's scale set (1, or not a number above 0: taken off): `--sw-content-scale` on the root */
function setContentScale(scale: number): void {
  const style = root()?.style;
  if (style) {
    if (!Number.isFinite(scale) || scale <= 0 || Math.abs(scale - 1) < 0.001) {
      if (style.getPropertyValue(CONTENT_SCALE)) style.removeProperty(CONTENT_SCALE);
    } else {
      const value = String(Math.round(scale * 10000) / 10000);
      if (style.getPropertyValue(CONTENT_SCALE) !== value) style.setProperty(CONTENT_SCALE, value);
    }
  }
  refreshVariables();
}

/** The page's geometry, one per window */
export const page = {
  /** The host's panels lying over the page (SilverBullet's navigator: its space tree, on a phone over most of the page) */
  panels: {
    /** `view` (the page's part in view) less the panels lying over it; the view itself where there are none */
    beside: (view: ScreenRect): ScreenRect => sides.panels?.beside(view) ?? view,
    /** Whether a panel lies over part of the page's editor now, not docked beside it */
    overPage: (): boolean => sides.panels?.overPage() ?? false,
    /** Ticks as a panel may have come, gone or moved (measure then) */
    changed: panelsChanged,
  },
  /** The host's editor's area, where a panel beside the page goes */
  editor: {
    /** Its content box on screen, inside its padding; none where there is no editor */
    rect: (): DOMRect | undefined => sides.editorArea?.rect(),
    /** Ticks as it may have changed, at most once a frame */
    changed: editorChanged,
    /** It as a sheet's area (shared/sheetarea.ts) */
    sheetArea: editorSheetArea,
  },
  /** The room a bar docked at an edge of the window takes there (px), none where none is taken */
  room: { top: roomTop as ReadonlySignal<number | undefined>, bottom: roomBottom as ReadonlySignal<number | undefined> },
  setRoom,
  /** Whether the host shows the page's markdown as written (SilverBullet's Editor: Toggle Markdown Syntax Rendering) */
  syntaxMode,
  /** How much the page's content is zoomed beyond its default, 1 the default */
  contentScale: contentScale as ReadonlySignal<number>,
  setContentScale,
  /**
   * `listener` told as anything in the document's window scrolls (the page, a box of it), its target given, from now
   * on (src/viewevents.ts: one listener of the window for every plugin); its end given back
   */
  onScroll,
  /** `listener` told as the document's window is resized, from now on; its end given back */
  onResize,
  /**
   * `listener` told as the part of the document's window seen changes, what changed given (the visual viewport
   * `resized` or `moved`, the virtual `keyboard`'s rectangle): each takes the changes it needs; its end given back
   */
  onSeenChange,
};
