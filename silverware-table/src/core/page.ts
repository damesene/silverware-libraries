// What Silverware Table reads of the page its tables are drawn in that is the host's (in SilverBullet: its table
// widget's class, the elements of its own a press is left to, its panels lying over the page): told by the host's
// binding as it loads (host/silverbullet/dom.ts), so nothing outside the binding names them (docs/silverware-core.md,
// *SilverBullet kept apart*).
import type { Rect } from "./geometry.ts";

export type PageMarks = {
  /** The element a table is drawn in by the host (a widget) */
  readonly widgetSelector: string;
  /** Elements in a table with the host's own action on a press (links, mentions, buttons): their presses left alone */
  readonly nativeActionSelector: string;
  /** The page's view less the host's panels lying over it */
  besidePanels(view: Rect, doc: Document): Rect;
  /** Told as one of those panels comes, goes or moves; the function given back stops it */
  watchPanels(doc: Document, listener: () => void): () => void;
};

let marks: PageMarks | undefined;

/** The host's marks (its binding's, told as it loads) */
export function pageMarks(): PageMarks {
  if (!marks) throw new Error("Silverware Table: no host told the page's marks (its binding was not loaded)");
  return marks;
}

/** The host's marks told (its binding, as it loads) */
export function setPageMarks(given: PageMarks): void {
  marks = given;
}

/** The selector of the element a table is drawn in */
export const widgetSelector = (): string => pageMarks().widgetSelector;
