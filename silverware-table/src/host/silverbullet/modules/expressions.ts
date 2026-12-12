// `${…}` cells re-evaluated once the page index is up to date.
//
// SilverBullet renders a table right after Silverware Table writes it, before the
// page is re-indexed, so a `${…}` cell that reads the index (e.g. a formula
// from a spreadsheet library) shows a stale result until the table renders
// again. Once the page is indexed, Silverware Table has SilverBullet re-evaluate such
// cells (lua.evalExpression) and shows the new values in place, as soon as
// Silverware Core's host tells the page's index is whole (its settled index).
import type { AdapterFeature, TableHost } from "../../../core/feature.ts";
import { cellText, renderedTable, UI_CLASS } from "../../../dom.ts";
import { WIDGET_SELECTOR } from "../dom.ts";
import { formatLuaNumber } from "silverware-core/formulas";
import { encodeOver } from "../../../store/markdown/codec.ts";

export class Expressions implements AdapterFeature {
  private stopped = false;
  // One refresh after another: an older one's values never written over a newer one's
  private refreshing: Promise<void> = Promise.resolve();

  constructor(private readonly host: TableHost) {}

  stop(): void {
    this.stopped = true;
  }

  /** A page indexed, told once the index is whole (the core's host) */
  async pageIndexed(name: string): Promise<void> {
    if (this.stopped || !this.host.platform.renderer.evaluate) return;
    if (name !== (await this.host.documentNameNow())) return;
    // (An earlier one's failure was its own caller's: the next one runs anyway)
    this.refreshing = this.refreshing.catch(() => undefined).then(() => this.refresh());
    await this.refreshing;
  }

  private async refresh(): Promise<void> {
    const { platform, doc } = this.host;
    for (const widget of Array.from(doc.querySelectorAll<HTMLElement>(`${WIDGET_SELECTOR}.swt-table`))) {
      const info = this.host.infoOf(widget);
      if (this.stopped || !info) continue;
      // Its cells as the page has them (the markdown its model was read from)
      const rows = encodeOver(info.model, info.model).rows;
      if (!rows.some((row) => row.cells.some((cell) => cell.includes("${")))) continue;
      let changed = false;
      for (let row = 0; row < rows.length; row++) {
        const cells = rows[row]!.cells;
        for (let column = 0; column < cells.length; column++) {
          // Only cells that are one expression: their shown text is its value
          const expression = /^\$\{([\s\S]+)\}$/.exec(cells[column]!.trim())?.[1];
          if (!expression) continue;
          let value: unknown;
          try {
            value = await platform.renderer.evaluate!(expression.replaceAll("\\|", "|"));
          } catch {
            continue;
          }
          const text =
            value === null || value === undefined
              ? ""
              : typeof value === "number"
                ? formatLuaNumber(value)
                : typeof value === "string" || typeof value === "boolean"
                  ? String(value)
                  : undefined;
          const cell = this.host.cellAt(info, { row, column }, true);
          if (text === undefined || !cell || cell === this.host.editing?.cell || renderedTable(widget) !== info.table) continue;
          if (cellText(cell) === text) continue;
          for (const node of Array.from(cell.childNodes)) {
            if (!(node instanceof Element && node.classList.contains(UI_CLASS))) node.remove();
          }
          cell.prepend(doc.createTextNode(text));
          changed = true;
        }
      }
      // Sorting and filters see the new values
      if (changed && renderedTable(widget) === info.table) this.host.applyView(widget, info);
    }
  }
}
