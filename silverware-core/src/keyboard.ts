// The on-screen keyboard rising, told to whoever reveals a field above it: the core's reveal of a field of ours
// (src/reveal.ts) and Silverware Table's of its cell, by one rule, so neither undoes the user's own scroll.
//
// Measured, not known: the part of the window seen (the visual viewport, less what `navigator.virtualKeyboard` says it
// covers where the page lies under it), followed by its events (the visual viewport's and the window's resize, the
// virtual keyboard's geometry). A rise is told only as that part shrinks while its height lacks a keyboard's of the
// tallest it was (`KEYBOARD_INSET`, SilverBullet's own measure of a soft keyboard: client/lib/keyboard_viewport.ts), or
// as the virtual keyboard says one covers the page: a phone's address bar showing (some 56 px), a resize of nothing, is
// none; nothing is measured while pinch zoomed. The tallest is measured anew as the window's width changes (a phone
// turned). Each rise says the part seen before this step of it (`before`: through the first frames of its animation,
// under a keyboard's, the part as it was before the keyboard came) and now (`after`), and whether an element was seen
// before it (`seenBefore`: in `before`, or in the part seen before the whole rise began, until the user touches the
// page): only a field the keyboard newly covers is to be revealed, never one the user scrolled away, whatever the
// keyboard does after. Told again a frame later (WebKit settles the visual viewport then): what reveals does nothing
// where the field is seen.

import { onResize, onSeenChange } from "./viewevents.ts";

/** A band of the window, top to bottom, in px of the window */
export type Band = { readonly top: number; readonly bottom: number };

/** The on-screen keyboard rising over the window's part seen */
export type KeyboardRise = {
  /** The part seen before this step of the rise (before the keyboard came, for its first step) */
  readonly before: Band;
  /** The part seen now */
  readonly after: Band;
  /** The part seen before the whole rise began, none where the user touched the page since (a scroll of theirs) */
  readonly start: Band | undefined;
  /**
   * Whether an element was seen whole before (where it is now): in `before`, or in the part seen before the whole rise
   * began, unless the user touched the page since
   */
  seenBefore(element: Element): boolean;
};

/** What the part seen lacks of the tallest it was, at least, for a keyboard to cover it (px) */
export const KEYBOARD_INSET = 150;

type VirtualKeyboard = EventTarget & { readonly boundingRect?: DOMRect };

const virtualKeyboard = (win: Window): VirtualKeyboard | undefined => (win.navigator as { virtualKeyboard?: VirtualKeyboard }).virtualKeyboard;

/** The height the virtual keyboard covers of the page, 0 where none does (or there is no such API) */
function keyboardHeight(win: Window): number {
  const rect = virtualKeyboard(win)?.boundingRect;
  return rect && rect.height > 0 ? rect.height : 0;
}

/** The part of the window seen: the visual viewport (not where pinch zoomed: no keyboard), above the virtual keyboard */
export function seenBand(win: Window): Band {
  const view = win.visualViewport;
  const zoomed = !view || Math.abs(view.scale - 1) > 0.01;
  const top = zoomed ? 0 : view.offsetTop;
  let bottom = zoomed ? win.innerHeight : view.offsetTop + view.height;
  const keyboard = virtualKeyboard(win)?.boundingRect;
  if (keyboard && keyboard.height > 0) bottom = Math.min(bottom, keyboard.top);
  return { top, bottom };
}

/** Whether a box lies whole in a band (half a pixel spared: boxes are fractional) */
export const within = (box: Band, band: Band): boolean => box.top >= band.top - 0.5 && box.bottom <= band.bottom + 0.5;

/**
 * Every rise of the on-screen keyboard over a window told to `listener`, from now on; what it gives back stops it.
 * Each caller measures the rise itself (one per plugin at most: the core's reveal, Silverware Table's), the window's
 * events taken from the one listener of each (src/viewevents.ts)
 */
export function followKeyboard(win: Window, listener: (rise: KeyboardRise) => void): () => void {
  const height = (band: Band): number => band.bottom - band.top;
  const zoomed = (): boolean => !!win.visualViewport && Math.abs(win.visualViewport.scale - 1) > 0.01;
  let width = win.innerWidth;
  let tallest = height(seenBand(win));
  // The part seen before this step of a rise (or before the keyboard came, through its first frames under a keyboard's)
  let settled = seenBand(win);
  // The part seen before the whole rise began, until the user touches the page (a scroll of theirs) or the keyboard goes
  let riseStart: Band | undefined;
  let frame: number | undefined;
  const tell = (before: Band, after: Band): void => {
    const start = riseStart;
    listener({
      before,
      after,
      start,
      seenBefore: (element) => {
        const box = element.getBoundingClientRect();
        return within(box, before) || (!!start && within(box, start));
      },
    });
  };
  const changed = (): void => {
    // (Pinch zoomed: the visual viewport shrinks with no keyboard, and grows back after; nothing measured meanwhile)
    if (zoomed()) return;
    const after = seenBand(win);
    if (win.innerWidth !== width) {
      // (Turned: another window, nothing rose)
      width = win.innerWidth;
      tallest = height(after);
      settled = after;
      riseStart = undefined;
      return;
    }
    // (By height, not by bottom: WebKit pans the visual viewport down as its keyboard comes)
    tallest = Math.max(tallest, height(after));
    const keyboard = keyboardHeight(win) > 0 || tallest - height(after) >= KEYBOARD_INSET;
    const before = settled;
    // A shrink below a keyboard's (its first frames, an address bar) keeps the part seen before it as the reference
    if (keyboard || after.bottom >= settled.bottom) settled = after;
    if (!keyboard) riseStart = undefined;
    if (!keyboard || after.bottom >= before.bottom - 0.5) return;
    riseStart ??= before;
    tell(before, after);
    // Once more a frame later, the window as it settles then (one waiting at a time)
    if (win.requestAnimationFrame) {
      if (frame !== undefined) win.cancelAnimationFrame?.(frame);
      frame = win.requestAnimationFrame(() => {
        frame = undefined;
        const now = seenBand(win);
        if (now.bottom < before.bottom - 0.5) tell(before, now);
      });
    }
  };
  // The user's own scroll begins with a touch or a wheel: what the keyboard covers from then on was theirs to move
  const touched = (): void => {
    riseStart = undefined;
  };
  // (The window's resize, the visual viewport's and the virtual keyboard's rectangle; not the visual viewport moved: a
  // pan is no rise)
  const stopResize = onResize(win.document, changed);
  const stopSeen = onSeenChange(win.document, (change) => change !== "moved" && changed());
  win.addEventListener("pointerdown", touched, { capture: true, passive: true });
  win.addEventListener("wheel", touched, { capture: true, passive: true });
  return () => {
    if (frame !== undefined) win.cancelAnimationFrame?.(frame);
    stopResize();
    stopSeen();
    win.removeEventListener("pointerdown", touched, { capture: true });
    win.removeEventListener("wheel", touched, { capture: true });
  };
}

/** The window's on-screen keyboard, for a plugin revealing its own field above it (Silverware Table's cell) */
export const keyboard = {
  /** Every rise of the on-screen keyboard over the document's window told to `listener`; what it gives back stops it */
  onRising(doc: Document, listener: (rise: KeyboardRise) => void): () => void {
    const win = doc.defaultView;
    return win ? followKeyboard(win, listener) : () => {};
  },
};
