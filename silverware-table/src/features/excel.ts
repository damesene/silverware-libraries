// The excel module: Export to Excel… in the toolbar's menu opens a dialog
// with the two ways, what each keeps and loses, and the outcome:
//
// Copy for Excel: the header and rows as shown (sorted, filtered) onto the
// clipboard, values as Excel keeps them (excel/clipboard.ts), so a paste in
// Excel has numbers, dates and times whatever its language. Formulas paste as
// their results.
//
// Download .xlsx: the whole table, its rows in the order of the markdown
// (where formulas refer to them), as a file of one sheet with the formulas as
// Excel writes them (excel/formulas.ts). A formula Excel cannot have (another
// table or page, a function without an Excel form) is written as its value:
// the dialog lists them, with why, before the file is made. Functions of the
// user's are written by the templates of silverware.table.modules.excel.functions
// ({1}, {2}… their arguments; false: as their values).
import { writeClipboard } from "../../../shared/clipboard.ts";
import type { Feature, ModelHost, ToolbarButton, TableInfo } from "../core/feature.ts";
import type { ConditionsOffer } from "../conditions/index.ts";
import { excelHtml, excelText } from "../excel/clipboard.ts";
import { excelConditional, type SkippedRule } from "../excel/conditions.ts";
import { excelCell, excelFormula } from "../excel/formulas.ts";
import type { ExcelTemplates } from "../excel/functions.ts";
import { excelValue } from "../excel/values.ts";
import { columnWidth, excelColumnNames, excelTableName, xlsxFile, type XlsxCell } from "../excel/xlsx.ts";
import { currentTable, type ExportedTable, exportedTable } from "../export/table.ts";
import { type FormulasOffer } from "../formulas/offers.ts";
import { totalRows } from "silverware-core/formulas";
import { ICONS } from "../icons.ts";
import { openExcelDialog } from "./exceldialog.tsx";

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export const FUNCTIONS_PATH = "silverware.table.modules.excel.functions";

/** The templates as configured: names to Excel formulas (or false), anything else left out */
export function excelTemplates(value: unknown): ExcelTemplates {
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).filter((entry): entry is [string, string | false] => typeof entry[1] === "string" || entry[1] === false),
  );
}

/** A name for a file: without the characters file systems refuse */
export function fileName(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, "_").trim() || "Table";
}

/** The .xlsx file of a name typed (with its extension or not) */
export function xlsxName(typed: string): string {
  return `${fileName(typed.trim().replace(/\.xlsx$/i, ""))}.xlsx`;
}

// A formula written as its value (its body cell, rows from 0), and why
type Skipped = { readonly row: number; readonly column: number; readonly formula: string; readonly reason: string };

// Formulas written as values alike (a calculated column's): their cells as Excel names them, the formula, why, how many
export type SkippedGroup = { readonly cells: string; readonly formula: string; readonly reason: string; readonly count: number };

/**
 * The formulas written as values, one entry per formula and reason (a column
 * of them is one), in the order of their first cells; the cells as ranges of
 * a column where they follow each other (C2:C501), the first `parts` of them
 * and how many more
 */
export function skippedGroups(skipped: readonly Skipped[], parts = 4): SkippedGroup[] {
  const groups = new Map<string, Skipped[]>();
  for (const s of skipped) {
    const key = `${s.reason}\u0000${s.formula}`;
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  return Array.from(groups.values(), (cells) => {
    const sorted = [...cells].sort((a, b) => a.column - b.column || a.row - b.row);
    const runs: string[] = [];
    for (let i = 0; i < sorted.length; ) {
      let j = i;
      while (j + 1 < sorted.length && sorted[j + 1]!.column === sorted[i]!.column && sorted[j + 1]!.row === sorted[j]!.row + 1) j++;
      const first = sorted[i]!;
      const last = sorted[j]!;
      runs.push(i === j ? excelCell(first.row, first.column) : `${excelCell(first.row, first.column)}:${excelCell(last.row, last.column)}`);
      i = j + 1;
    }
    const more = runs.length - parts;
    return {
      cells: more > 0 ? `${runs.slice(0, parts).join(", ")} and ${more} more` : runs.join(", "),
      formula: cells[0]!.formula,
      reason: cells[0]!.reason,
      count: cells.length,
    };
  });
}

// The file as it will be made: its cells, the formulas in it and those written as values
type Workbook = {
  // The table's name, else its page's: the sheet's, and the file's unless another is typed
  readonly name: string;
  readonly make: () => Uint8Array;
  readonly formulas: number;
  readonly skipped: readonly Skipped[];
  // Rules of conditional formatting: how many, and those Excel cannot have, with why
  readonly rules: number;
  readonly skippedRules: readonly SkippedRule[];
  // Rules written that need a newer Excel (a regular expression), with what that means
  readonly ruleNotes: readonly SkippedRule[];
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export class Excel implements Feature {
  private opening = false;

  constructor(private readonly host: ModelHost) {}

  /** Export to Excel… in the toolbar's menu */
  toolbarButtons(info: TableInfo): ToolbarButton[] {
    return [
      {
        label: "Export to Excel…",
        title: "Copy the table for Excel, or download it as an Excel file with its formulas",
        icon: ICONS.download,
        run: () => void this.open(info),
      },
    ];
  }

  /** The dialog: both ways, with what they keep, and the outcome of the one taken */
  private async open(shownInfo: TableInfo): Promise<void> {
    // Pressed again while the file is prepared: one dialog
    if (this.opening) return;
    this.opening = true;
    const info = currentTable(this.host, shownInfo);
    const shown = exportedTable(this.host, info, "shown");
    let workbook: Workbook;
    try {
      workbook = await this.workbook(info);
    } catch (e) {
      console.error("Silverware Table: the table could not be prepared for Excel", e);
      this.host.notify(`Silverware Table: could not prepare the table for Excel (${String(e)})`, "error");
      return;
    } finally {
      this.opening = false;
    }
    openExcelDialog(this.host, {
      name: workbook.name,
      file: fileName(workbook.name),
      rows: shown.rows.length,
      formulas: workbook.formulas,
      skipped: workbook.skipped.length,
      skippedGroups: skippedGroups(workbook.skipped),
      rules: workbook.rules,
      skippedRules: workbook.skippedRules,
      ruleNotes: workbook.ruleNotes,
      copy: () => this.copy(shown),
      download: (typed) => this.download(workbook, xlsxName(typed)),
    });
  }

  /** The rows as shown onto the clipboard, for Excel */
  private async copy(table: ExportedTable): Promise<{ text: string; ok: boolean }> {
    const rows = table.rows.map((r) => r.values);
    try {
      await writeClipboard(this.host.doc, excelText(table.header, rows), excelHtml(table.header, rows));
      return { text: `Copied ${plural(rows.length, "row", "rows")}: paste them into Excel.`, ok: true };
    } catch (e) {
      return { text: `Could not copy: ${String(e)}`, ok: false };
    }
  }

  /** The file: every row of the markdown in its place, formulas as Excel writes them, those it cannot as values */
  private async workbook(info: TableInfo): Promise<Workbook> {
    const exported = exportedTable(this.host, info, "all");
    // The markdown, edits held (lazy saving) included: the formulas
    const model = this.host.tableOf(info);
    const templates = excelTemplates(await this.host.configured(FUNCTIONS_PATH, {}));
    const skipped: Skipped[] = [];
    let formulas = 0;
    const cells = this.host.offered<FormulasOffer>("formulas")?.cells;
    // An Excel table: its name, its columns named as its header shows them (unique), its last row its totals row
    // where that is the table's only total row (a total of its own column: what [qty] leaves out)
    const columns = excelColumnNames(exported.header);
    const bodyRows = model.rows.length;
    const totals = cells ? totalRows(cells, model) : new Set<number>();
    const totalsRow = bodyRows >= 2 && totals.size === 1 && totals.has(bodyRows - 1);
    const tableName = excelTableName(this.host.tableName(model));
    const own = cells && { table: model, name: this.host.tableName(model), cells, totals, structured: { name: tableName, columns, totalsRow } };
    // Each markdown row in its place: Excel's row 2 is the first under the header, as formulas count them
    const rows: XlsxCell[][] = Array.from({ length: bodyRows }, () => []);
    for (const { row, values } of exported.rows) {
      rows[row - 1] = values.map((text, column) => {
        const value = excelValue(text);
        // (Without the formulas module, no formulas: the cells' values)
        const cell = model.rows[row - 1]?.cells[column];
        const stored = cell && cells?.formulaOf(cell);
        if (!stored) return { value };
        formulas++;
        const formula = excelFormula(stored.formula, own!, row - 1, column, templates);
        if ("reason" in formula) {
          skipped.push({ row: row - 1, column, formula: stored.formula, reason: formula.reason });
          return { value };
        }
        return { value, formula };
      });
    }
    const page = await this.host.documentNameNow();
    const name = this.host.tableName(model) ?? page.split("/").pop() ?? "Table";
    const widths = columns.map((h, c) => columnWidth([h, ...exported.rows.map((r) => r.values[c] ?? "")]));
    // A calculated column: the same formula in every row but the totals row, in Excel's form too
    const dataRows = rows.slice(0, totalsRow ? -1 : undefined);
    const calculated = columns.map((_, c) => {
      const first = dataRows[0]?.[c]?.formula;
      return first && dataRows.every((r) => r[c]?.formula?.text === first.text && r[c]?.formula?.array === first.array) ? first : undefined;
    });
    // (An Excel table needs a row under its header)
    const table = bodyRows > 0 ? { table: { name: tableName, totalsRow, calculated } } : {};
    // Conditional formatting as Excel's, where the conditions module is on
    const ranges = this.host.offered<ConditionsOffer>("conditions")?.ranges(model) ?? [];
    const { conditional, skipped: skippedRules, notes: ruleNotes } = excelConditional(ranges);
    const formatted = conditional.xml ? { conditional } : {};
    return { name, make: () => xlsxFile({ name, header: columns, rows, widths, ...table, ...formatted }), formulas, skipped, rules: new Set(ranges.map((r) => r.rule)).size, skippedRules, ruleNotes };
  }

  /** The file made and given to the browser to download */
  private download(workbook: Workbook, file: string): { text: string; ok: boolean } {
    let bytes: Uint8Array;
    try {
      bytes = workbook.make();
    } catch (e) {
      console.error("Silverware Table: the Excel file could not be made", e);
      return { text: `Could not make the file: ${String(e)}`, ok: false };
    }
    this.host.download(file, bytes, XLSX_TYPE);
    const values = workbook.skipped.length;
    const rules = workbook.skippedRules.length;
    // What the file lacks, said again once it is made (the list above stays)
    const lacks = [
      ...(values ? [`${plural(values, "formula", "formulas")} as values`] : []),
      ...(rules ? [`${plural(rules, "rule", "rules")} of conditional formatting not in it (listed above)`] : []),
    ];
    return { text: `Downloaded ${file}${lacks.length ? `, ${lacks.join("; ")}` : ""}.`, ok: true };
  }
}
