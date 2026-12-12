// SilverBullet's side of the editing surfaces (src/surfaces.ts): its page's editor (CodeMirror's editable area in
// `#sb-main`, not a widget's in it, not a dialog's) and its own elements that take the focus for a while and give it
// back to its editor (its command palette, its filter box, its page picker: the modal navigator, `.sb-nav-root-modal`,
// seen in 3.0.0, 2026-12-01; and the hidden field it focuses as it runs a command where the pointer is not fine, so a
// phone's keyboard stays up until its palette takes the focus: its client's `runCommandByName` in 3.0.0, an `<input
// aria-hidden="true" tabindex="-1">` of the body's own, kept there and blurred 1.5 s after, seen 2026-12-01). The core's
// binding hands it as it loads (index.ts).
import type { SurfacesSide } from "../../surfaces.ts";

// CodeMirror's editable area of the page
const PAGE_SELECTOR = "#sb-main .cm-editor .cm-content";
// What in it is not the page's text: a dialog, a mini editor of older versions, a widget (CodeMirror marks them
// contenteditable=false)
const NOT_THE_PAGE = "dialog, .sb-modal-box, .sb-mini-editor, [contenteditable='false']";
// Its modal navigator: the command palette, a filter box (`editor.filterBox`), the page picker
const HOLDS_SELECTOR = ".sb-nav-root-modal";
// Its keyboard's keeper: a field of the body's own, hidden from assistive technology and from Tab (Silverware Table's
// keeper alike is focused only from its own cell's field, never from a surface's: taken as SilverBullet's, nothing changes)
const KEEPER_SELECTOR = "body > input[aria-hidden='true'][tabindex='-1']";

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
    holds: (node) => {
      const element = elementOf(node);
      return !!element && (!!element.closest(HOLDS_SELECTOR) || element.matches(KEEPER_SELECTOR));
    },
    // (The navigator while it is in the page; the keeper, kept in the page, while it has the focus)
    stillHolds: (node) => node.isConnected && (!elementOf(node)?.matches(KEEPER_SELECTOR) || doc.activeElement === node),
  };
}
