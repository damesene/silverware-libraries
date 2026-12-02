// The marks every plugin knows, followed as signals (docs/silverware-core.md, *Services* C, "The marks stay; their
// watchers go"): whether something is shown over the whole window (`data-silverware-over-window`: a table or a database
// in full screen, a sheet) and whether a side panel is open (`data-silverware-side-panel`), whoever marked it: the
// stack's overlays, or a plugin's own element until step 7 (and a widget over the window for good). One watcher of the
// document each (shared/watchmark.ts, as the plugins' own until step 7: a mark seen at once, its end a moment after the
// last goes), started as this module is evaluated in a document and kept for the window's life, so a signal read bare,
// nothing subscribed, is right too.
import { type ReadonlySignal, signal } from "@preact/signals";
import { OVER_WINDOW_ATTRIBUTE } from "../../../shared/overwindow.ts";
import { SIDE_PANEL_ATTRIBUTE } from "../../../shared/sidepanel.ts";
import { marked, watchMark } from "../../../shared/watchmark.ts";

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
