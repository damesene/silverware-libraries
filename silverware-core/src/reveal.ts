// A field of ours revealed above the on-screen keyboard, for every plugin: as the keyboard rises over the window's part
// seen (src/keyboard.ts: a keyboard's shrink, never an address bar's, nor a resize of nothing), the field focused in a
// widget of ours (`ownWidget`: a grid's cell edited, a database's value) that was seen before it rose and that it now
// covers is scrolled into what is left, just enough (the nearest edge, a small margin). SilverBullet scrolled to its own
// cursor then, which the core's binding keeps it from doing for a field of ours (host/silverbullet/focuskept.ts); over
// plain http the browser resizes the page and reveals the focused field itself, so a field already seen is left as it
// is: never a second jump. A field the user scrolled away is never brought back.
//
// The part seen is cut by each box that scrolls round the field (SilverBullet's scroller, pinned above the keyboard by
// SilverBullet itself, under its top bar), whoever sized them; each scrolls by what it still lacks, innermost first.
//
// Not for a widget that reveals its own (`revealsOwnFields`: Silverware Table's cell, under the header it holds, on the
// same rule: `keyboard.onRising`), what lies over the page (an overlay of the stack, an element shown over the window:
// their own layout), nor SilverBullet's own text (no widget of ours).
import { OVER_WINDOW_ATTRIBUTE } from "../../shared/overwindow.ts";
import { composedClosest, deepActiveElement } from "../../shared/shadow.ts";
import { type Band, followKeyboard, type KeyboardRise, seenBand, within } from "./keyboard.ts";
import { stack } from "./ui/stack.ts";
import { OWN_WIDGET_ATTRIBUTE, revealsOwnFields } from "./widgets.ts";

/** The room kept between a field revealed and the keyboard (or the box's edge), in px */
export const REVEAL_MARGIN = 8;

/**
 * How far to scroll (down: more than 0) for a box to be seen in a band: 0 where it is seen whole; else its nearest edge
 * brought in, `margin` from the band's (its top where it is taller than the band)
 */
export function revealBy(box: Band, band: Band, margin = REVEAL_MARGIN): number {
  if (box.top >= band.top && box.bottom <= band.bottom) return 0;
  // (Over the whole band: as much of it seen as can be, nothing to bring nearer)
  if (box.top <= band.top && box.bottom >= band.bottom) return 0;
  const room = band.bottom - band.top - 2 * margin;
  if (box.bottom - box.top > room || box.top < band.top) return box.top - (band.top + margin);
  return box.bottom - (band.bottom - margin);
}

/** An element one types in: a text field, a text area, an editable element (a CodeMirror's content) */
function typesText(element: Element): element is HTMLElement {
  if (element.tagName === "TEXTAREA") return true;
  if (element.tagName === "INPUT") return !/^(button|checkbox|color|file|hidden|image|radio|range|reset|submit)$/i.test((element as HTMLInputElement).type);
  return (element as HTMLElement).isContentEditable === true;
}

/** The field focused in a widget of ours that the core reveals, none where it reveals none (see the file's head) */
export function fieldToReveal(doc: Document): HTMLElement | undefined {
  const field = deepActiveElement(doc);
  if (!field || !typesText(field)) return undefined;
  const widget = composedClosest(field, `[${OWN_WIDGET_ATTRIBUTE}]`);
  if (!widget || revealsOwnFields(widget)) return undefined;
  if (stack.at(field) || composedClosest(field, `[${OVER_WINDOW_ATTRIBUTE}]`)) return undefined;
  return field;
}

/** The element a node is laid in: its slot where it is slotted, else its parent, past a shadow root to its host */
function parentOf(element: Element): Element | undefined {
  const parent = element.assignedSlot ?? element.parentElement;
  if (parent) return parent;
  const root = element.getRootNode() as Partial<ShadowRoot>;
  return root.host;
}

/** Whether an element scrolls its content up and down */
function scrolls(element: Element): boolean {
  if (element.scrollHeight <= element.clientHeight) return false;
  const overflow = element.ownerDocument.defaultView?.getComputedStyle(element).overflowY;
  return overflow === "auto" || overflow === "scroll" || overflow === "overlay";
}

/**
 * What of a field is to be seen: the field, or its caret where it is taller than the band (a long text edited); none
 * where it is taller and its caret is not measured (an empty line's: a range at an element has no box)
 */
function shownPart(field: HTMLElement, band: Band): Band | undefined {
  const box = field.getBoundingClientRect();
  if (box.height <= band.bottom - band.top - 2 * REVEAL_MARGIN) return box;
  const root = field.getRootNode() as Document | (ShadowRoot & { getSelection?(): Selection | null });
  const selection = root.getSelection?.() ?? field.ownerDocument.getSelection();
  const range = selection && selection.rangeCount ? selection.getRangeAt(0) : undefined;
  if (!range || !field.contains(range.endContainer)) return undefined;
  const caret = range.getClientRects();
  const last = caret[caret.length - 1] ?? range.getBoundingClientRect();
  return last.height > 0 ? last : undefined;
}

/**
 * A field scrolled into the window's part seen where it is not seen there: each box scrolling round it, innermost
 * first, by what it still lacks (as `scrollIntoView` with `block: "nearest"`, but against what the keyboard leaves)
 */
export function revealField(field: HTMLElement): void {
  const win = field.ownerDocument.defaultView;
  if (!win) return;
  const seen = seenBand(win);
  for (let at = parentOf(field); at; at = parentOf(at)) {
    if (!scrolls(at)) continue;
    const box = at.getBoundingClientRect();
    const top = box.top + at.clientTop;
    const band = { top: Math.max(seen.top, top), bottom: Math.min(seen.bottom, top + at.clientHeight) };
    if (band.bottom <= band.top) continue;
    const part = shownPart(field, band);
    const by = part ? revealBy(part, band) : 0;
    if (by !== 0) at.scrollTop += by;
  }
}

/** Whether a field was seen before the keyboard rose (its caret, where it is taller than the part seen) */
function seenBefore(field: HTMLElement, rise: KeyboardRise): boolean {
  return [rise.before, rise.start].some((band) => {
    const part = band && shownPart(field, band);
    return !!part && within(part, band!);
  });
}

/**
 * The field focused in a widget of ours revealed as the on-screen keyboard rises over it, from now on (the binding's,
 * once a window); what it gives back stops it
 */
export function revealFieldsAboveKeyboard(doc: Document): () => void {
  const win = doc.defaultView;
  if (!win) return () => {};
  return followKeyboard(win, (rise) => {
    const field = fieldToReveal(doc);
    if (field && seenBefore(field, rise)) revealField(field);
  });
}
