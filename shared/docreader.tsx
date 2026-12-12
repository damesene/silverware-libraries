// A document's reader as Silverware Assets DOCX and XLSX draw one (docs/silverware-viewers.md): its shell (a bar on top,
// a label at its left and the zoom at its right; the document scrolled under it), how high it is (the embed's height in
// the page, or filling a panel: shared/assets.ts, `RenderContext.fills`), as wide as its line (ASSET_WIDE_ATTRIBUTE),
// its presses and keys its own; and the turns its reads take. What is drawn in it is each library's. Drawn by Preact
// (`readerShell`, the root's element as its owner's state says), its root the element a type's `full` view gives
// Silverware Assets (`readerRoot`), drawn once and again as a signal of its owner's state it read changes, for as long
// as it is shown (a panel's reader lives with its panel, not with the drawing of the embed it was opened from).
// Its CSS is the template shared/docreader.css (__base__ the library's prefix), in each library's style page.
import { type ComponentChildren, render, type VNode } from "preact";
import { ASSET_WIDE_ATTRIBUTE } from "./assets.ts";
import { scaledPx } from "./contentscale.ts";

/** The library's base of classes (`swa-docx`) */
export type ReaderLook = { readonly base: string };

/** The zoom's steps (1: the reader's width, or the document's own fitted to it) */
export const ZOOMS: readonly number[] = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];

/** The zoom a step from another goes to (out: the next smaller, in: the next larger), held to the steps */
export function nextZoom(zoom: number, step: -1 | 1): number {
  if (step > 0) return ZOOMS.find((one) => one > zoom + 1e-6) ?? ZOOMS.at(-1)!;
  return [...ZOOMS].reverse().find((one) => one < zoom - 1e-6) ?? ZOOMS[0]!;
}

/** Told each key a reader keeps from the page (its binding says a host's shortcut that does nothing there) */
export type KeyKept = (event: KeyboardEvent) => void;

export type ReaderShell = ReaderLook & {
  /** What it reads, for assistive technology (the file's name) */
  readonly name: string;
  /** Its height in the page; none where it fills a panel */
  readonly height: number | undefined;
  /** False: no zoom in its bar */
  readonly zoomable?: boolean;
  /** Told each key it keeps from the page (shared/silverbullet/keptkeys.ts: a shortcut that does nothing here said so) */
  readonly keyKept?: KeyKept | undefined;
  /** The bar's text at its left (the page in view, a sheet's name) */
  readonly label: string;
  /** Its state, as `data-<base>-state` (opening, shown, failed) */
  readonly state: string;
  /** The zoom now (1 at first), and another asked by its buttons */
  readonly zoom: number;
  readonly zoomTo: (zoom: number) => void;
  /** The bar's own controls besides the zoom (a sheet's tabs), put before it */
  readonly tools?: ComponentChildren;
  /** What scrolls (the document drawn in it), its element and its scroll told */
  readonly scroller?: (element: HTMLDivElement | null) => void;
  readonly scrolled?: () => void;
  /** What the scroller holds of Preact's (a library's document put in it by its owner: none) */
  readonly children?: ComponentChildren;
};

// (Presses and keys in the reader its own: the editor around it moves no cursor, shows no markdown. Esc goes on: the
// overlay it lies in closes by it, Silverware Core's side panel or a file enlarged, as their element hears it)
const own = (event: Event) => event.stopPropagation();

/**
 * A reader's shell as its owner's state is now: a plain element at its top (the root drawn once, patched in place by
 * each painting), marked as wide as its line, its height set (or filling its panel). Its root's `class` stays as it is
 * first drawn (by its height alone): Silverware Assets adds classes of its own to it (`swa-own`), which a change of the
 * prop would take away
 */
export function readerShell(shell: ReaderShell): VNode {
  const p = `${shell.base}-reader`;
  const { keyKept, zoom, zoomTo } = shell;
  return (
    <div
      class={shell.height === undefined ? `${p} ${p}-fills` : p}
      {...{ [ASSET_WIDE_ATTRIBUTE]: "", [`data-${shell.base}-state`]: shell.state }}
      role="document"
      aria-label={shell.name}
      data-testid={p}
      // (Its height as the content's scale makes it: shared/contentscale.ts)
      style={shell.height === undefined ? undefined : { height: scaledPx(Math.round(shell.height)) }}
      onMouseDown={own}
      onPointerDown={own}
      onKeyDown={(event) => {
        if (event.key !== "Escape") event.stopPropagation();
        keyKept?.(event);
      }}
    >
      <div class={`${p}-bar`}>
        <span class={`${p}-label`} data-testid={`${p}-label`}>
          {shell.label}
        </span>
        <span class={`${p}-tools`}>{shell.tools}</span>
        {shell.zoomable === false ? null : (
          <span class={`${p}-zoom`}>
            <button class={`${p}-button`} type="button" title="Zoom out" aria-label="Zoom out" onClick={() => zoomTo(nextZoom(zoom, -1))}>
              −
            </button>
            <button class={`${p}-button ${p}-fit`} type="button" title="Fit the width" aria-label="Fit the width" onClick={() => zoomTo(1)}>
              {`${Math.round(zoom * 100)}%`}
            </button>
            <button class={`${p}-button`} type="button" title="Zoom in" aria-label="Zoom in" onClick={() => zoomTo(nextZoom(zoom, 1))}>
              +
            </button>
          </span>
        )}
      </div>
      <div class={`${p}-scroll`} data-testid={`${p}-scroll`} ref={shell.scroller} onScroll={shell.scrolled}>
        {shell.children}
      </div>
    </div>
  );
}

/**
 * A reader's root drawn by `view` (its shell, `readerShell`), once: again as a signal of its owner's state `view` read
 * changes (docs/silverware-preact.md, *State in an island*). Never unmounted by the end of its drawing's signal: what is
 * drawn stays as it is where it is still shown. What its owner started ends with the signal (a load, a size watched: a
 * panel's reader's as its panel closes, or another file is shown in it); its root and tree go with the element.
 */
export function readerRoot(doc: Document, view: () => VNode): HTMLElement {
  // (Drawn in a holder of its own, its element taken out into the view's place: patched in place there)
  const holder = doc.createDocumentFragment();
  render(<Reader view={view} />, holder);
  return holder.firstElementChild as HTMLElement;
}

/** A reader's shell as its owner's view draws it, again as a signal that view read changes */
function Reader({ view }: { readonly view: () => VNode }) {
  return view();
}
