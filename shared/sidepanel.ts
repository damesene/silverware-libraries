// A panel a plugin shows at the window's right, lying over the page (Silverware Assets' file panel, Silverware Database's
// peek): its element carries one attribute every plugin knows (beside `data-silverware-over-window`, shared/overwindow.ts),
// so another plugin can tell one is open without knowing whose (Silverware Layout's text at the left while one is:
// docs/silverware-layout-text-align.md), by Silverware Core's signal (`overlays.sidePanel`), its one watcher of the
// document. Several may be open at once; the page is not narrowed by any.

/** The attribute on a side panel's element */
export const SIDE_PANEL_ATTRIBUTE = "data-silverware-side-panel";

/** An element marked as a side panel, or not */
export function markSidePanel(element: Element, on: boolean): void {
  element.toggleAttribute(SIDE_PANEL_ATTRIBUTE, on);
}
