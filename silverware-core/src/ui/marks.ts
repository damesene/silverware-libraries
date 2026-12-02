// The marks every plugin knows, followed as signals (docs/silverware-core.md, *Services* C, "The marks stay; their
// watchers go"): whether something is shown over the whole window (`data-silverware-over-window`: a table or a database
// in full screen, a sheet) and whether a side panel is open (`data-silverware-side-panel`), whoever marked it: the
// stack's overlays, or a plugin's own element (a widget over the window, for good). One watcher of the document each (a
// mark seen at once, its end a moment after the last goes), started as this module is evaluated in a document and kept
// for the window's life, so a signal read bare, nothing subscribed, is right too. The plugins read the signals
// (`overlays.overWindow`, `overlays.sidePanel`), none watches the document itself.
import { type ReadonlySignal, signal } from "@preact/signals";
import { OVER_WINDOW_ATTRIBUTE } from "../../../shared/overwindow.ts";
import { SIDE_PANEL_ATTRIBUTE } from "../../../shared/sidepanel.ts";

// How long nothing is marked before the end is told
export const ENDED_MS = 100;

/** Whether a document holds an element with the attribute */
function marked(doc: Document, attribute: string): boolean {
  return !!doc.querySelector(`[${attribute}]`);
}

/**
 * Told when an element with the attribute is in the document (at once) or none is any more (once none has been for
 * ENDED_MS, so an element drawn anew, the new one marked a moment after the old went, does not end it): a mark set or
 * taken off, an element put in or taken out with its mark (the mark is on the element itself: one taken out of the page
 * takes its mark along). Gives the way to stop watching
 */
export function watchMark(doc: Document, attribute: string, changed: (shown: boolean) => void): () => void {
  const view = doc.defaultView;
  if (!view?.MutationObserver) return () => undefined;
  const selector = `[${attribute}]`;
  let shown = marked(doc, attribute);
  let ending: number | undefined;
  const tell = (now: boolean) => {
    if (now === shown) return;
    shown = now;
    changed(now);
  };
  // (Only changes that may concern a mark are looked at: the page's editor changes the document as it is typed in)
  const concerns = (node: Node) => node instanceof view.Element && (node.hasAttribute(attribute) || !!node.querySelector(selector));
  const observer = new view.MutationObserver((records) => {
    if (!records.some((r) => r.type === "attributes" || [...r.addedNodes, ...r.removedNodes].some(concerns))) return;
    view.clearTimeout(ending);
    ending = undefined;
    if (marked(doc, attribute)) tell(true);
    else if (shown) ending = view.setTimeout(() => tell(marked(doc, attribute)), ENDED_MS);
  });
  observer.observe(doc.documentElement, { attributes: true, attributeFilter: [attribute], childList: true, subtree: true });
  return () => {
    observer.disconnect();
    view.clearTimeout(ending);
  };
}

/** A signal of whether the document holds an element with the attribute, followed for the window's life */
function followed(attribute: string, name: string): ReadonlySignal<boolean> {
  const doc = typeof document === "undefined" ? undefined : document;
  const shown = signal(doc ? marked(doc, attribute) : false, { name });
  if (doc) watchMark(doc, attribute, (now) => void (shown.value = now));
  return shown;
}

/** The marks, followed */
export const marks = {
  /** Whether something is shown over the whole window (a mark set at once; its end some 100 ms after the last goes) */
  overWindow: followed(OVER_WINDOW_ATTRIBUTE, "overlays.overWindow"),
  /** Whether a side panel is open (alike) */
  sidePanel: followed(SIDE_PANEL_ATTRIBUTE, "overlays.sidePanel"),
};
