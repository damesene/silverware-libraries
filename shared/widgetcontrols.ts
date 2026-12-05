// A widget's own controls laid over it (a file's "…" at its top right): marked with one attribute every plugin knows,
// so what another plugin lays over the widget (Silverware Layout's handle inside it, in a grid's cell) keeps clear of
// them without knowing whose widget it is.

/** The attribute on a control a widget lays over itself */
export const WIDGET_CONTROL_ATTRIBUTE = "data-silverware-widget-control";

/** An element marked as a control laid over its widget, or not */
export function markWidgetControl(element: Element, on: boolean): void {
  element.toggleAttribute(WIDGET_CONTROL_ATTRIBUTE, on);
}

/**
 * The boxes of the controls marked within a widget's element (a control not laid out, of no size, none); those `owns`
 * says are the widget's own alone, where it is given (not a widget's inside it: a file in a table's cell)
 */
export function widgetControlBoxes(widget: Element, owns?: (control: Element) => boolean): DOMRect[] {
  return [...widget.querySelectorAll(`[${WIDGET_CONTROL_ATTRIBUTE}]`)]
    .filter((control) => !owns || owns(control))
    .map((control) => control.getBoundingClientRect())
    .filter((box) => box.width > 0 && box.height > 0);
}

/**
 * The longest part of a span (`from` to `to`) that none of the spans `taken` covers; the span itself where none is
 * left of it at least `least` long (taken whole, or too short), so what is placed in it stays where it was
 */
export function longestFree(from: number, to: number, taken: readonly { readonly from: number; readonly to: number }[], least = 0): { readonly from: number; readonly to: number } {
  let best: { from: number; to: number } | undefined;
  let at = from;
  for (const span of [...taken].sort((a, b) => a.from - b.from)) {
    if (span.to <= at) continue;
    if (span.from >= to) break;
    if (span.from > at && (!best || span.from - at > best.to - best.from)) best = { from: at, to: span.from };
    at = Math.max(at, span.to);
  }
  if (at < to && (!best || to - at > best.to - best.from)) best = { from: at, to };
  return best && best.to - best.from >= least ? best : { from, to };
}

/**
 * Where a bar `height` tall goes in a span (`from` to `to`) over which the spans `taken` lie: centred on the span where
 * it meets none of them there; else moved the least it must be within the longest part they leave (`longestFree`, at
 * least `least` long), no taller than that part; centred as if nothing were taken where no such part is left
 */
export function placedClear(from: number, to: number, height: number, taken: readonly { readonly from: number; readonly to: number }[], least = 0): { readonly at: number; readonly height: number } {
  const centred = from + (to - from - height) / 2;
  if (!taken.some((span) => span.from < centred + height && span.to > centred)) return { at: centred, height };
  const free = longestFree(from, to, taken, least);
  if (free.from === from && free.to === to) return { at: centred, height };
  const fits = Math.min(height, free.to - free.from);
  return { at: Math.min(Math.max(centred, free.from), free.to - fits), height: fits };
}
