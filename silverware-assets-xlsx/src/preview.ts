// A workbook's preview: its first sheet's first cells, drawn small (docs/silverware-viewers.md), cut to the preview's
// room. A box of the preview's room at once, the type's icon and the file's name in it until the workbook is read,
// and where it cannot be (ExcelJS not loaded, a file it cannot read: said in its title). Where Silverware Assets keeps
// previews in the space (`stored`, docs/archive/silverware-assets-stored-previews.md), the cells drawn are kept as HTML, read
// back and made safe after: the workbook not read again.
import type { StoredPreview } from "../../shared/assets.ts";
import { el } from "../../shared/elements.ts";
import { fileVersion, keptReads } from "../../shared/reads.ts";
import { safeHtml } from "../../shared/safehtml.ts";
import { workbook } from "./load.ts";
import { drawSheet } from "./table.ts";
import { scaledNumber, scaledPx } from "../../shared/contentscale.ts";
import { errorText } from "../../shared/errors.ts";

// The cells a preview draws at most, and how small (CSS zoom)
const ROWS = 12;
const COLUMNS = 8;
export const PREVIEW_ZOOM = 0.6;
// The form of the cells kept in the space: kept ones of another form are drawn anew (1: their looks inline, before the
// sheet's rules read them as variables; 2: a cell's own font falling back on `--swa-xlsx-font`, named
// `--swa-xlsx-sheet-font` from 2026-12-11)
const KEPT_FORM = "3";
// The tables kept in memory (by file and version: a preview drawn anew shows at once), the oldest let go past this many
const kept = keptReads<string>(20);

/** The room a preview has, in CSS pixels */
export type PreviewBox = { readonly width: number; readonly height: number };

/** A workbook's first cells drawn, as HTML */
async function drawnCells(doc: Document, url: string, again = false): Promise<string> {
  const { sheets } = await workbook(doc, url, again);
  const first = sheets[0];
  if (!first || !first.rows.length) throw new Error("the workbook has no cells");
  const table = drawSheet(doc, first, { rows: ROWS, columns: COLUMNS, headers: false });
  table.dataset.swaXlsxForm = KEPT_FORM;
  return table.outerHTML;
}

/** A workbook's first cells as kept in the space: read back where kept for this version, else drawn and kept (`anew`: drawn) */
async function storedCells(doc: Document, url: string, stored: StoredPreview): Promise<string> {
  const key = `${await fileVersion(new URL(url, doc.baseURI).href, doc.baseURI)} ${url}`;
  return kept(key, stored.anew, async () => {
    const own = await (await stored.read("text/html"))?.text();
    if (own?.includes(`data-swa-xlsx-form="${KEPT_FORM}"`)) return own;
    const html = await drawnCells(doc, url, stored.anew);
    // (Not kept where the space cannot be written: drawn again next time, as without)
    void stored.write(new Blob([html], { type: "text/html" })).catch(() => undefined);
    return html;
  });
}

/** A workbook's preview: a box at once (its icon and name), its first sheet's first cells in it once read */
export function xlsxPreview(doc: Document, url: string, name: string, icon: string, box: PreviewBox, signal: AbortSignal, stored?: StoredPreview): HTMLElement {
  const preview = el(doc, "div", { class: "swa-xlsx-preview", attrs: { "data-swa-xlsx-state": "reading", title: name, "data-testid": "swa-xlsx-preview" } }, el(doc, "span", { class: "swa-xlsx-preview-icon", html: icon }), el(doc, "span", { class: "swa-xlsx-preview-name", text: name, attrs: { "data-testid": "swa-xlsx-preview-name" } }));
  // (Its sizes as the content's scale makes them, at once as it changes: shared/contentscale.ts)
  preview.style.setProperty("--swa-xlsx-box-width", scaledPx(Math.round(box.width)));
  preview.style.setProperty("--swa-xlsx-box-height", scaledPx(Math.round(box.height)));
  (stored ? storedCells(doc, url, stored) : drawnCells(doc, url))
    .then((html) => {
      if (signal.aborted) return;
      // (What was kept made safe as it is read: anyone who can write the space can write it)
      const table = safeHtml(doc, html, { styleSheets: false }).querySelector<HTMLElement>("table");
      if (!table) throw new Error("the workbook has no cells");
      table.style.zoom = scaledNumber(PREVIEW_ZOOM);
      preview.replaceChildren(el(doc, "div", { class: "swa-xlsx-preview-sheet" }, table));
      preview.dataset.swaXlsxState = "sheet";
    })
    .catch((error: unknown) => {
      if (signal.aborted) return;
      preview.dataset.swaXlsxState = "failed";
      preview.title = `${name}: ${errorText(error)}`;
    });
  return preview;
}
