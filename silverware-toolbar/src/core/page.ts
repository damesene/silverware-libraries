// What Silverware Toolbar reads of the page it is shown over that is the host's (in SilverBullet: its editor's box, its
// dialogs, its keyboard bar, its panels lying over the page): told by the host's binding as it loads
// (host/silverbullet/dom.ts), so nothing outside the binding names them (docs/silverware-core.md, *SilverBullet kept
// apart*).

export type PageDom = {
  /** The editor's editable area of a page (a selector) */
  readonly contentSelector: string;
  /** The page's editable area a node is in, if it is the page's text (not a widget's, not another editor's) */
  pageContentOf(node: Node | null): HTMLElement | undefined;
  /** The top of the host's keyboard bar over an on-screen keyboard, where it shows one */
  keyboardBarTop(doc: Document): number | undefined;
  /** The bottom of the part of the window the host pins its UI to, where it does (a phone) */
  pinnedViewBottom(doc: Document): number | undefined;
  /** The editor's box between the host's sidebars, where a docked toolbar goes */
  editorBox(doc: Document): DOMRect | undefined;
  /** Whether a node is in the host's editor */
  inEditor(node: Node | null): boolean;
  /** The top of the page's view around a node (the toolbar goes below it there), else the window's */
  viewTopOf(node: Node | null): number;
  /** Whether a panel of the host lies over the page now (the toolbar stands back) */
  navPanelOverPage(doc: Document): boolean;
  /** Told as such a panel comes, goes or moves; the function given back stops it */
  watchNavPanels(doc: Document, listener: () => void): () => void;
};

let dom: PageDom | undefined;

/** The host's page (its binding's, told as it loads) */
export function pageDom(): PageDom {
  if (!dom) throw new Error("Silverware Toolbar: no host told its page (its binding was not loaded)");
  return dom;
}

/** The host's page told (its binding, as it loads) */
export function setPageDom(given: PageDom): void {
  dom = given;
}
