// A Word document's reader (docs/silverware-viewers.md): the whole document as docx-preview draws it, its pages one under
// another, in the shared reader's shell (shared/docreader.tsx: the embed's height in the page, or filling a side panel
// or the enlarged view; its bar: the page in view of how many, the zoom). The pages fitted to the reader's width times
// the zoom (CSS zoom on docx-preview's wrapper), again as the reader's width changes. Where it cannot be read: said.
// The shell drawn by Preact from the reader's state (signals it reads); the document docx-preview's, in a box Preact gives
// no children.
import { signal } from "@preact/signals";
import type { KeyKept } from "../../shared/docreader.tsx";
import { readerRoot, readerShell } from "../../shared/docreader.tsx";
import { drawn, showDocument } from "./documents.ts";
import { DOCX_CLASS, pageSize } from "./load.ts";
import { errorText } from "../../shared/errors.ts";

// The room round the pages (px), and a change of width under which nothing is fitted again (a share)
const GAP = 12;
const REFIT_SHARE = 0.02;

/** The zoom docx-preview's pages are drawn at to fill a reader of a width (less its gaps), at a zoom of the reader's */
export const fittedZoom = (readerWidth: number, pageWidth: number, zoom: number): number => Math.max(0.05, ((readerWidth - 2 * GAP) / pageWidth) * zoom);

/** A document's reader; `height` its height in the page, none where it fills a panel */
export function docxReader(doc: Document, url: string, name: string, height: number | undefined, abort: AbortSignal, keyKept?: KeyKept): HTMLElement {
  const win = doc.defaultView;
  // Its state: the bar's label, the state, the zoom, why it cannot be shown
  const label = signal("…");
  const state = signal("opening");
  const zoom = signal(1);
  const failed = signal<string | undefined>(undefined);
  let scroller: HTMLDivElement | null = null;
  let content: HTMLDivElement | null = null;
  let pages: HTMLElement[] = [];
  let wrapper: HTMLElement | undefined;
  let pageWidth = 0;
  let fittedFor = 0;

  /** The pages fitted to the reader's width times the zoom */
  const fit = (force = false) => {
    const width = scroller?.clientWidth;
    if (!scroller || !wrapper || !pageWidth || !width) return;
    if (!force && fittedFor && Math.abs(width - fittedFor) / width < REFIT_SHARE) return;
    fittedFor = width;
    const share = scroller.scrollHeight ? scroller.scrollTop / scroller.scrollHeight : 0;
    wrapper.style.zoom = String(fittedZoom(width, pageWidth, zoom.peek()));
    scroller.scrollTop = share * scroller.scrollHeight;
  };

  /** The page in view: the one crossing the view's upper third, said in the bar */
  const showPageNumber = () => {
    if (!pages.length || !scroller) return;
    const line = scroller.getBoundingClientRect().top + scroller.clientHeight / 3;
    const current = pages.findIndex((page) => page.getBoundingClientRect().bottom >= line);
    const now = `${current < 0 ? pages.length : current + 1} / ${pages.length}`;
    label.value = now;
  };

  const root = readerRoot(doc, () =>
    readerShell({
      base: "swa-docx",
      name,
      height,
      keyKept,
      label: label.value,
      state: state.value,
      zoom: zoom.value,
      zoomTo: (to) => {
        zoom.value = to;
        fit(true);
      },
      scroller: (element) => void (scroller = element),
      scrolled: showPageNumber,
      // (The document's box, docx-preview's pages drawn in its shadow root; where it cannot be read, said in its place)
      children: failed.value === undefined ? <div class="swa-docx-reader-document" ref={(element) => void (content = element)} /> : <p class="swa-docx-reader-failed" data-testid="swa-docx-reader-failed">{`This document cannot be shown here: ${failed.value}`}</p>,
    }),
  );
  const resized = win?.ResizeObserver ? new win.ResizeObserver(() => fit()) : undefined;
  abort.addEventListener("abort", () => resized?.disconnect());

  drawn(doc, url)
    .then(({ styles, body }) => {
      if (abort.aborted || !content) return;
      const root = showDocument(content, styles, [...body.children].map((node) => node.cloneNode(true)), "reading");
      wrapper = root.querySelector<HTMLElement>(`.${DOCX_CLASS}-wrapper`) ?? undefined;
      pages = [...root.querySelectorAll<HTMLElement>(`section.${DOCX_CLASS}`)];
      wrapper?.setAttribute("data-testid", "swa-docx-wrapper");
      for (const page of pages) page.setAttribute("data-testid", "swa-docx-page");
      pageWidth = Math.max(0, ...pages.map((page) => pageSize(page)?.width ?? 0));
      state.value = "pages";
      fit(true);
      showPageNumber();
      if (scroller) resized?.observe(scroller);
    })
    .catch((error: unknown) => {
      if (abort.aborted) return;
      failed.value = errorText(error);
      state.value = "failed";
    });
  return root;
}
