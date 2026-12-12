// How much the content of a page is zoomed beyond its default: this device's font zoom, where its user asked the files
// to follow it (Silverware Layout's setting `fontZoom.scaleFiles`, docs/archive/silverware-layout-font-size.md *Files zoomed*).
// A CSS variable on the document's root, set by Silverware Layout alone (none: 1) through Silverware Core's
// `page.setContentScale`, read by its `page.contentScale`; what draws content of a size of its own (Silverware Assets'
// previews and files shown full, a width laid out by Layout's handle) multiplies its sizes by it, so it grows and shrinks
// with the text, as the browser's zoom would make it. Controls (a "…", a handle, a menu) do not: they are no content.
// Its name and the CSS following it alone are here, pure.

/** The variable, on the root: a number, 1 the default */
export const CONTENT_SCALE = "--sw-content-scale";

/**
 * A size in px as CSS that follows the content's scale (`calc(160px * var(--sw-content-scale, 1))`): the browser sizes
 * it anew as the scale changes, at once, nothing drawn again
 */
export const scaledPx = (px: number): string => `calc(${px}px * var(${CONTENT_SCALE}, 1))`;

/** A number as CSS that follows the content's scale (a `zoom` drawing something smaller: `calc(0.3 * var(…, 1))`) */
export const scaledNumber = (value: number): string => `calc(${value} * var(${CONTENT_SCALE}, 1))`;
