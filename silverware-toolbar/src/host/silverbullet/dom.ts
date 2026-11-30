// Everything Silverware Toolbar assumes about SilverBullet's DOM lives here, so
// a SilverBullet update that changes it has one place to fix.

// SilverBullet's panels over the page (its space tree on a phone): the toolbar stands back while one lies over it
import { navPanelOverPage, watchNavPanels } from "../../../../shared/silverbullet/navpanels.ts";
import { type PageDom, setPageDom } from "../../core/page.ts";

// CodeMirror's editable area of a page
export const CONTENT_SELECTOR = ".cm-content";

// What is not the page's text: a dialog (SilverBullet's are `<dialog
// class="sb-modal-box">`, client/components/basic_modals.tsx; their fields and
// the page name in the top bar are plain inputs, 2026-10-26; mini editors of
// older versions were CodeMirror), and widgets inside the page (a table, a
// query's result: CodeMirror marks them contenteditable=false)
const NOT_THE_PAGE = "dialog, .sb-modal-box, .sb-mini-editor, [contenteditable='false']";

/**
 * The node itself where it is in the document, else the element whose shadow root holds it (an editor drawn in a
 * shadow root of its own, Silverware Editor's): where it is in SilverBullet's page
 */
export function inDocument(node: Node | null): Node | null {
  let at = node;
  for (let root = at?.getRootNode(); root instanceof ShadowRoot; root = at?.getRootNode()) at = root.host;
  return at;
}

/** The page's editable area a node is in, if it is the page's text (not a widget's, not another editor's) */
export function pageContentOf(node: Node | null): HTMLElement | undefined {
  // (In a shadow root: another editor's, never the page's, even where its own `.cm-content` is found there)
  if (node && node.getRootNode() instanceof ShadowRoot) return undefined;
  const element = node instanceof Element ? node : node?.parentElement;
  const content = element?.closest<HTMLElement>(CONTENT_SELECTOR);
  if (!element || !content || element.closest(NOT_THE_PAGE)) return undefined;
  return content;
}

// CodeMirror's scroller: the page's view, below SilverBullet's top bar
const SCROLLER_SELECTOR = ".cm-scroller";

// SilverBullet's bar over the on-screen keyboard on a phone (client/components/keyboard_bar.tsx, its main
// since 2026-10, no release yet: shown while its UI option keyboardBar is on and the editor focused)
const KEYBOARD_BAR_SELECTOR = ".sb-keyboard-bar";

/** The top of SilverBullet's keyboard bar where it shows (the docked toolbar goes over it), else undefined */
export function keyboardBarTop(doc: Document): number | undefined {
  const bar = doc.querySelector<HTMLElement>(KEYBOARD_BAR_SELECTOR);
  const rect = bar?.getBoundingClientRect();
  return rect && rect.height > 0 ? rect.top : undefined;
}

/**
 * The bottom of what SilverBullet shows above the on-screen keyboard, where it
 * pins its UI there (a phone: `html.sb-viewport-tracked`, `#sb-root` fixed to
 * the part in view, sized by `--sb-viewport-top` / `--sb-viewport-height` on
 * `html`; client/lib/keyboard_viewport.ts of its main), else undefined: what it
 * measures of the keyboard, which the VirtualKeyboard API's rectangle did not
 * match on a phone (the toolbar too high in Chrome, off the screen in the app)
 */
export function pinnedViewBottom(doc: Document): number | undefined {
  if (!doc.documentElement.classList.contains("sb-viewport-tracked")) return undefined;
  const rect = doc.getElementById("sb-root")?.getBoundingClientRect();
  return rect && rect.height > 0 ? rect.bottom : undefined;
}

// SilverBullet's editor, between its sidebars (client/components: its main's `#sb-editor`): a docked toolbar
// stays within it, not over the sidebars
const EDITOR_SELECTOR = "#sb-editor";

/** Where SilverBullet's editor is on screen, if it shows (else undefined: the window is the toolbar's) */
export function editorBox(doc: Document): DOMRect | undefined {
  const rect = doc.querySelector(EDITOR_SELECTOR)?.getBoundingClientRect();
  return rect && rect.width > 0 && rect.height > 0 ? rect : undefined;
}

/** Whether a node is in SilverBullet's editor (its text, or a widget's field there: a table's cell editor) */
export function inEditor(node: Node | null): boolean {
  const at = inDocument(node);
  const element = at instanceof Element ? at : at?.parentElement;
  return !!element?.closest(EDITOR_SELECTOR);
}

/** The top of the page's view around a node (the toolbar goes below it there), else the window's */
export function viewTopOf(node: Node | null): number {
  // (SilverBullet's view around an editor in a shadow root, not that editor's own scroller)
  const at = inDocument(node);
  const element = at instanceof Element ? at : at?.parentElement;
  return element?.closest(SCROLLER_SELECTOR)?.getBoundingClientRect().top ?? 0;
}

/** SilverBullet's page as Silverware Toolbar reads it (core/page.ts) */
export const SILVERBULLET_PAGE: PageDom = {
  contentSelector: CONTENT_SELECTOR,
  pageContentOf,
  keyboardBarTop,
  pinnedViewBottom,
  editorBox,
  inEditor,
  viewTopOf,
  navPanelOverPage: (doc) => navPanelOverPage(doc),
  watchNavPanels: (doc, listener) => watchNavPanels(doc, listener),
};

setPageDom(SILVERBULLET_PAGE);
