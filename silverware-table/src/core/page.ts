// What Silverware Table reads of the page its tables are drawn in that is the host's (in SilverBullet: its table
// widget's class, the elements of its own a press is left to): told by the host's binding as it loads
// (host/silverbullet/dom.ts), so nothing outside the binding names them (docs/silverware-core.md, *SilverBullet kept
// apart*). The host's panels lying over the page are Silverware Core's page geometry (`page.panels`, one watcher for
// every plugin), read by core/geometry.ts and the controller.

export type PageMarks = {
  /** The element a table is drawn in by the host (a widget) */
  readonly widgetSelector: string;
  /** Elements in a table with the host's own action on a press (links, mentions, buttons): their presses left alone */
  readonly nativeActionSelector: string;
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
