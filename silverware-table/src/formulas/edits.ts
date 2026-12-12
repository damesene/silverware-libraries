// Calculated columns through a table's edits, Silverware Table's rule on the formulas' API: a column whose every body
// cell holds the same formula (as a spreadsheet's calculated column) gives it to the rows an edit adds; then the
// references follow the edit (`followOwnTable`) and every formula cell shows its result for the table as edited
// (`recalculate`): the step every table edit goes through for formulas.
import { followOwnTable, type Following, FormulaError, type FormulaCells, parseFormula, recalculate, references, type TableSource } from "silverware-core/formulas";
import type { ModelCell, TableModel } from "../../../shared/table/model.ts";
import { withCellAt } from "../../../shared/table/ops.ts";

/**
 * The formula a column computes row by row, as a spreadsheet's calculated
 * column: every body cell of the column (but those of the rows `except`, of
 * the markdown: new ones) holds the same formula. Total rows (rows with a
 * formula that refers to a whole column) do not count. Undefined when the
 * column holds anything else.
 */
export function calculatedFormula(cells: FormulaCells, table: TableModel, column: number, except: ReadonlySet<number> = new Set()): string | undefined {
  let formula: string | undefined;
  for (let r = 1; r <= table.rows.length; r++) {
    const row = table.rows[r - 1]!.cells;
    if (except.has(r) || isTotalRow(cells, row)) continue;
    const cell = row[column];
    const stored = cell && cells.formulaOf(cell);
    if (!stored || (formula !== undefined && formula !== stored.formula)) return undefined;
    formula = stored.formula;
  }
  return formula;
}

/**
 * Whether a row holds a formula that reads, and refers to a whole column of its own table, such as =SUM([Qty]) (not
 * [@qty], another table's column, a named row's cell pear[price], a source's column)
 */
function isTotalRow(cells: FormulaCells, row: readonly ModelCell[]): boolean {
  return row.some((cell) => {
    const stored = cells.formulaOf(cell);
    if (!stored || parseFormula(stored.formula) instanceof FormulaError) return false;
    return references(stored.formula).some((ref) => ref.kind === "column" && !ref.thisRow && !ref.table && ref.row === undefined);
  });
}

/**
 * The table with the empty cells of row `row` (of the markdown) filled with
 * their columns' calculated formulas, as the rows but `added` (new ones, `row`
 * among them) have them
 */
export function withCalculatedCells(cells: FormulaCells, table: TableModel, row: number, added: ReadonlySet<number> = new Set([row])): TableModel {
  let result = table;
  table.rows[row - 1]?.cells.forEach((cell, column) => {
    if (cell.content.trim() !== "") return;
    const formula = calculatedFormula(cells, table, column, added);
    if (formula) result = withCellAt(result, row, column, cells.formulaCell("", formula, cell));
  });
  return result;
}

/**
 * The step every table edit goes through for formulas: rows the edit added
 * (those no row before maps to) get their calculated columns' formulas,
 * references follow the rows and columns the edit moved (followOwnTable), then
 * every formula cell shows its result for the table as edited
 */
export function formulasAfterEdit(before: TableModel, after: TableModel, edit: Following & { readonly tables?: TableSource }): TableModel {
  const { cells } = edit;
  let table = after;
  if (edit.rowMap) {
    const kept = new Set<number>();
    for (let r = 0; r <= before.rows.length; r++) {
      const moved = edit.rowMap(r);
      if (moved !== undefined) kept.add(moved);
    }
    const added = new Set<number>();
    for (let r = 1; r <= after.rows.length; r++) if (!kept.has(r)) added.add(r);
    for (const r of added) table = withCalculatedCells(cells, table, r, added);
  }
  return recalculate(followOwnTable(before, table, edit), { cells, tables: edit.tables, name: edit.names?.after });
}
