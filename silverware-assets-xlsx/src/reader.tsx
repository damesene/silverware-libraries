// A workbook's reader (docs/silverware-viewers.md): a sheet at a time drawn as a spreadsheet shows it (src/table.ts), its
// tabs in the bar of the shared reader's shell (shared/docreader.tsx: the embed's height in the page, or filling a side
// panel or the enlarged view; the zoom); a sheet larger than the most drawn cut, said under it. Where it cannot be
// read: said. The shell, the tabs and what is said drawn by Preact from the reader's state (signals it reads); the sheet's
// table src/table.ts', put first in the scroller once Preact has drawn the sheet's state (its own nodes after it).
import { signal } from "@preact/signals";
import { afterDrawn } from "../../shared/afterdrawn.ts";
import type { KeyKept } from "../../shared/docreader.tsx";
import { readerRoot, readerShell } from "../../shared/docreader.tsx";
import { workbook } from "./load.ts";
import type { Sheet } from "./model.ts";
import { drawSheet, holdFrozen } from "./table.ts";
import { errorText } from "../../shared/errors.ts";

/** What is said under a sheet drawn only in part */
export function cutNote(sheet: Sheet): string | undefined {
  if (!sheet.cut) return undefined;
  return `Shown: the first ${sheet.rows.length} of ${sheet.cut.rows} rows and ${sheet.columns.length} of ${sheet.cut.columns} columns. Open the file to see all of it.`;
}

/** A workbook's reader; `height` its height in the page, none where it fills a panel */
export function xlsxReader(doc: Document, url: string, name: string, height: number | undefined, abort: AbortSignal, keyKept?: KeyKept): HTMLElement {
  // Its state: the sheets read, the one shown, the bar's label, the state, the zoom, why it cannot be shown
  const sheets = signal<readonly Sheet[]>([]);
  const index = signal(0);
  const label = signal("…");
  const state = signal("opening");
  const zoom = signal(1);
  const failed = signal<string | undefined>(undefined);
  let scroller: HTMLDivElement | null = null;
  // The sheet's table shown (none: an empty sheet, none read yet)
  let shown: HTMLTableElement | undefined;

  /** What the scroller holds of Preact's: the sheet's note under its table, or why there is no table */
  const said = () => {
    if (failed.value !== undefined) return <p class="swa-xlsx-reader-failed" data-testid="swa-xlsx-reader-failed">{`This workbook cannot be shown here: ${failed.value}`}</p>;
    const sheet = sheets.value[index.value];
    if (!sheet) return null;
    if (!sheet.rows.length) return <p class="swa-xlsx-reader-empty">This sheet is empty.</p>;
    const note = cutNote(sheet);
    return note ? <p class="swa-xlsx-reader-cut">{note}</p> : null;
  };

  const root = readerRoot(doc, () =>
    readerShell({
      base: "swa-xlsx",
      name,
      height,
      keyKept,
      label: label.value,
      state: state.value,
      zoom: zoom.value,
      zoomTo: (to) => {
        zoom.value = to;
        if (shown) shown.style.zoom = String(to);
      },
      // Its sheets' tabs in the bar, where it has more than one (one alone: its name the bar's label)
      tools:
        sheets.value.length > 1
          ? sheets.value.map((sheet, at) => (
              <button key={at} class="swa-xlsx-reader-button swa-xlsx-reader-tab" data-testid="swa-xlsx-reader-tab" type="button" title={sheet.name} aria-pressed={at === index.value} onClick={() => show(at)}>
                {sheet.name}
              </button>
            ))
          : null,
      scroller: (element) => void (scroller = element),
      children: said(),
    }),
  );

  /** A sheet shown: its table first in the scroller, scrolled to its top left */
  const show = (at: number) => {
    const sheet = sheets.peek()[at]!;
    index.value = at;
    if (sheets.peek().length === 1) label.value = sheet.name;
    shown?.remove();
    shown = undefined;
    if (!sheet.rows.length) return;
    const table = drawSheet(doc, sheet, { headers: true });
    table.style.zoom = String(zoom.peek());
    shown = table;
    // (Once what Preact draws of the sheet is drawn: its table first, scrolled to its top left)
    afterDrawn(() => {
      if (shown !== table || !scroller) return;
      scroller.prepend(table);
      scroller.scrollTop = 0;
      scroller.scrollLeft = 0;
      // (Held once laid out: the frozen rows' heights read)
      (doc.defaultView?.requestAnimationFrame ?? ((run: () => void) => setTimeout(run, 0)))(() => table.isConnected && holdFrozen(table, sheet.frozen));
    });
  };

  workbook(doc, url)
    .then((read) => {
      if (abort.aborted) return;
      if (!read.sheets.length) throw new Error("the workbook has no sheet to show");
      sheets.value = read.sheets;
      if (read.sheets.length > 1) label.value = "";
      state.value = "sheet";
      show(0);
    })
    .catch((error: unknown) => {
      if (abort.aborted) return;
      failed.value = errorText(error);
      shown?.remove();
      shown = undefined;
      state.value = "failed";
    });
  return root;
}
