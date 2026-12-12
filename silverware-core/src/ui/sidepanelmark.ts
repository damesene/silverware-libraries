// A panel a plugin shows at the window's right, lying over the page (Silverware Assets' file panel, Silverware Database's
// peek: Silverware Core's side panels, which the stack marks as they ask): its element carries one attribute (beside
// `data-silverware-over-window`, shared/overwindow.ts), so another plugin can tell one is open without knowing whose
// (Silverware Layout's text at the left while one is: docs/archive/silverware-layout-text-align.md), by the core's
// signal (`overlays.sidePanel`, marks.ts), its one watcher of the document. The core alone writes and reads it: no plugin
// marks a side panel itself. Several may be open at once; the page is not narrowed by any.

/** The attribute on a side panel's element */
export const SIDE_PANEL_ATTRIBUTE = "data-silverware-side-panel";
