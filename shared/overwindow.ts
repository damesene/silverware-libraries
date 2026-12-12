// Something a plugin shows over the whole window (a table or a database in
// full screen, a sheet): its element carries one attribute every plugin knows,
// so another plugin can stand back while it shows without knowing whose it is.
// The mark is on the element itself, so an element taken out of the page takes
// its mark along. Whether one shows is Silverware Core's signal
// (`overlays.overWindow`), its one watcher of the document.

/** The attribute on an element shown over the whole window */
export const OVER_WINDOW_ATTRIBUTE = "data-silverware-over-window";

const SELECTOR = `[${OVER_WINDOW_ATTRIBUTE}]`;

/** An element marked as shown over the whole window, or not */
export function markOverWindow(element: Element, on: boolean): void {
  element.toggleAttribute(OVER_WINDOW_ATTRIBUTE, on);
}

/**
 * What is shown over the window that a node is in (a table in full screen, a database's peek), if any: a plugin's
 * controls placed by where the pointer is stand back from another plugin's, as its widget may lie under it
 */
export function overWindowOf(node: EventTarget | null): Element | undefined {
  const element = node instanceof Element ? node : node instanceof Node ? node.parentElement : null;
  return element?.closest(SELECTOR) ?? undefined;
}

/**
 * The attribute on an element shown over the whole window that keeps clear of the room a bar docked at the window's
 * edge takes there (Silverware Core's `page.room`: a sheet's board): such a bar lies at the window's edge over it. One
 * that does not (a database's peek, a table in full screen) has the bar where it docks in the page
 */
export const KEEPS_ROOM_ATTRIBUTE = "data-silverware-keeps-room";

/** An element shown over the whole window marked as keeping clear of the room at the window's edges */
export function markKeepsRoom(element: Element): void {
  element.setAttribute(KEEPS_ROOM_ATTRIBUTE, "");
}

/** Whether what shows over the whole window keeps clear of the room at the window's edges */
export function roomKeptOverWindow(doc: Document): boolean {
  return !!doc.querySelector(`${SELECTOR}[${KEEPS_ROOM_ATTRIBUTE}]`);
}
