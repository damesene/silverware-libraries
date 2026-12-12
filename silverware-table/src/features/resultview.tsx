// The formulas module's Show result: a cell's result of several values (a
// cell showing #SPILL!) as a table over the window, read only, until views
// make tables of such results. The table is the core's preview table (the
// page's tables' look) in the core's dialog, made as wide and high as the
// window: no table of the page, so nothing is written, sorted or selected.
// Copy (and the cell menu's Copy result) copies the whole result.
//
// Drawn by Preact in the core's dialog, once (nothing in it changes): its bar (the size, Copy) and its box, the preview
// table the core's element, held in a box Preact gives no children.
import type { Dialog, ModelHost } from "../core/feature.ts";
import { writeClipboard } from "../../../shared/clipboard.ts";
import { clipboardHtml, clipboardText } from "../clipboard.ts";
import { columnLetters, type Grid, scalarText } from "silverware-core/formulas";
import { ICONS } from "../icons.ts";

/** At most so many rows drawn: the copy has every one */
export const SHOWN_ROWS = 2000;

/** A result's header: its columns' names where it came from a table's, else their letters (A, B, C) */
export function resultHeader(grid: Grid): string[] {
  return Array.from({ length: grid.width }, (_, c) => grid.names[c] ?? columnLetters(c));
}

/** A result's rows as text, as cells show their values (an error by its code) */
export function resultRows(grid: Grid, limit = grid.height): string[][] {
  return grid.rows().slice(0, limit).map((row) => row.map((value) => scalarText(value)));
}

/** Its size as said above it: 1,284 × 3 */
export function resultSize(grid: Grid): string {
  return `${grid.height.toLocaleString("en")} × ${grid.width.toLocaleString("en")}`;
}

export class ResultView {
  private dialog: Dialog | undefined;

  constructor(private readonly host: ModelHost) {}

  /** The whole result copied: its header and every row, as text and as an HTML table (for a spreadsheet) */
  async copy(grid: Grid): Promise<void> {
    const values = [resultHeader(grid), ...resultRows(grid)];
    try {
      await writeClipboard(this.host.doc, clipboardText(values), clipboardHtml(values));
      this.host.notify(`Silverware Table: result copied (${resultSize(grid)})`, "info");
    } catch {
      this.host.notify("Silverware Table: the result could not be copied", "error");
    }
  }

  /** Shows `grid`, the result of `formula`, over the window */
  show(formula: string, grid: Grid): void {
    this.close();
    const shown = Math.min(grid.height, SHOWN_ROWS);
    const preview = this.host.previewTable(resultHeader(grid), resultRows(grid, shown), {});
    // Read by a screen reader as any table (the preview of a theme is hidden from it)
    preview.element.removeAttribute("aria-hidden");
    preview.element.classList.add("swt-result-table");
    let copy: HTMLButtonElement | null = null;
    const size = shown < grid.height ? `${resultSize(grid)} · ${shown.toLocaleString("en")} of ${grid.height.toLocaleString("en")} rows shown` : resultSize(grid);
    const dialog = this.host.openDialog({
      title: "Result",
      subtitle: formula,
      // (The formula cut with an ellipsis above the table: whole on hover)
      subtitleTitle: formula,
      className: "swt-result-dialog",
      bar: (
        <div class="swt-result-bar">
          <span class="swt-result-size" data-testid="swt-result-size">{size}</span>
          <button
            ref={(button) => void (copy = button)}
            class="swt-result-copy"
            type="button"
            title="Copy the whole result (for a spreadsheet, or to paste as a table)"
            aria-label="Copy result"
            dangerouslySetInnerHTML={{ __html: ICONS.copy }}
            onClick={(event) => {
              event.preventDefault();
              void this.copy(grid);
            }}
          />
        </div>
      ),
      // (The core's table held: a box with no children of Preact's)
      content: <div class="swt-result-box" ref={(box) => void (box && preview.element.parentNode !== box ? box.append(preview.element) : undefined)} />,
      closed: () => {
        this.dialog = undefined;
      },
    });
    this.dialog = dialog;
    (copy as HTMLButtonElement | null)?.focus({ preventScroll: true });
  }

  close(): void {
    this.dialog?.close();
    this.dialog = undefined;
  }
}
