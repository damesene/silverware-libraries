// SilverBullet's side of the editing surfaces (src/surfaces.ts): its page's editor (CodeMirror's editable area in
// `#sb-main`, not a widget's in it, not a dialog's) and its own elements that take the focus for a while and give it
// back to its editor (its command palette, its filter box, its page picker: the modal navigator, `.sb-nav-root-modal`,
// seen in 3.0.0, 2026-12-01). The core's binding hands it as it loads (index.ts).
import type { SurfacesSide } from "../../surfaces.ts";

// CodeMirror's editable area of the page
const PAGE_SELECTOR = "#sb-main .cm-editor .cm-content";
// What in it is not the page's text: a dialog, a mini editor of older versions, a widget (CodeMirror marks them
// contenteditable=false)
const NOT_THE_PAGE = "dialog, .sb-modal-box, .sb-mini-editor, [contenteditable='false']";
// Its modal navigator: the command palette, a filter box (`editor.filterBox`), the page picker
const HOLDS_SELECTOR = ".sb-nav-root-modal";

const elementOf = (node: Node): Element | undefined => (node.nodeType === 1 ? (node as Element) : (node.parentElement ?? undefined));

/** SilverBullet's page's editor and its palette in a document */
export function surfacesSideOf(doc: Document): SurfacesSide {
  const pageElement = () => doc.querySelector<HTMLElement>(PAGE_SELECTOR) ?? undefined;
  return {
    pageOf: (node) => {
      // (In a shadow root: another editor's, never the page's)
      if (node.getRootNode() !== doc) return undefined;
      const element = elementOf(node);
      const content = element?.closest<HTMLElement>(PAGE_SELECTOR);
      return content && !element!.closest(NOT_THE_PAGE) ? content : undefined;
    },
    pageElement,
    focusPage: () => pageElement()?.focus({ preventScroll: true }),
    holds: (node) => !!elementOf(node)?.closest(HOLDS_SELECTOR),
  };
}
