// Formulas through table edits: references following inserted, deleted and
// moved rows and columns, renamed columns and tables (what a plugin's own
// rules over an edit build on: Silverware Table's calculated columns).
import { followColumn, modelHeads, sameColumnId } from "../../../shared/table/columns.ts";
import type { TableModel } from "../../../shared/table/model.ts";
import { type IndexMap, withCellAt } from "../../../shared/table/ops.ts";
import { type FormulaCells, hasFormulas } from "./cell.ts";
import { cellName, columnRangeText, columnRefText, type Reference, referencedColumnId, references } from "./references.ts";
import { REF_ERROR, tokenize } from "./tokens.ts";

/**
 * Where a span of rows (columns) a..b ends up. A map that keeps order (insert,
 * delete) maps its ends, so a row inserted inside widens the span; a span whose
 * rows are only reordered among themselves (sorting) keeps its extent; else
 * (a row moved out of it) it is the longest run of its rows still next to each
 * other, so it never stretches over rows in between. Undefined: all deleted.
 */
function mapSpan(a: number, b: number, map: IndexMap): [number, number] | undefined {
  const mapped: number[] = [];
  for (let i = a; i <= b; i++) {
    const m = map(i);
    if (m !== undefined) mapped.push(m);
  }
  if (mapped.length === 0) return undefined;
  const lo = Math.min(...mapped);
  const hi = Math.max(...mapped);
  const ordered = mapped.every((m, i) => i === 0 || m > mapped[i - 1]!);
  if (ordered || hi - lo + 1 === mapped.length) return [lo, hi];
  const sorted = [...mapped].sort((x, y) => x - y);
  let best: [number, number] = [sorted[0]!, sorted[0]!];
  let start = sorted[0]!;
  for (let i = 1; i <= sorted.length; i++) {
    if (i < sorted.length && sorted[i] === sorted[i - 1]! + 1) continue;
    const end = sorted[i - 1]!;
    if (end - start > best[1] - best[0]) best = [start, end];
    if (i < sorted.length) start = sorted[i]!;
  }
  return best;
}

/** How a table's rows and columns moved in an edit, for the references to it */
/**
 * What formulas follow through an edit of a table: where its rows (of the
 * markdown, header 0) and columns went (both default to "unchanged"), and its
 * name before and after the edit (the formulas module gives it), with the
 * cells as the formulas read them
 */
export type Following = {
  readonly cells: FormulaCells;
  readonly rowMap?: IndexMap;
  readonly columnMap?: IndexMap;
  readonly names?: { readonly before?: string; readonly after?: string };
};

type TableEdit = Following & { readonly before: TableModel; readonly after: TableModel };

/**
 * What a reference to an edited table is written as after the edit: undefined
 * when it stays as written. A1 references follow moved, inserted and deleted
 * rows and columns (to deleted cells: #REF!), [Name] references a renamed or
 * moved column.
 */
function followedReference(formula: string, ref: Reference, edit: TableEdit): string | undefined {
  const { rowMap, columnMap } = edit;
  if (ref.kind === "area") {
    if (!rowMap && !columnMap) return undefined;
    const bodyMap: IndexMap = (b) => {
      const r = rowMap ? rowMap(b + 1) : b + 1;
      return r === undefined || r < 1 ? undefined : r - 1;
    };
    const rows = mapSpan(ref.area.top, ref.area.bottom, bodyMap);
    const cols = mapSpan(ref.area.left, ref.area.right, columnMap ?? ((c) => c));
    const written = formula.slice(ref.from, ref.to);
    // Its $ kept: an edit moves fixed references with their cells too, as in a spreadsheet
    const start = rows && cols && cellName(rows[0], cols[0], ref.fixed && { column: ref.fixed.left, row: ref.fixed.top });
    const end = rows && cols && cellName(rows[1], cols[1], ref.fixed && { column: ref.fixed.right, row: ref.fixed.bottom });
    const text = start && end ? (written.includes(":") ? `${start}:${end}` : start) : REF_ERROR;
    return text === written.toUpperCase() ? undefined : text;
  }
  const headersBefore = modelHeads(edit.before);
  const follow = (written: string) => {
    const id = referencedColumnId(headersBefore, written);
    return { id, followed: followColumn(headersBefore, modelHeads(edit.after), id, columnMap ?? ((c) => c)) };
  };
  const first = follow(ref.name);
  if (ref.last !== undefined) {
    // [@[a]:[b]]: both ends follow their columns; one deleted, #REF!
    const last = follow(ref.last);
    if (first.followed === null || last.followed === null) return REF_ERROR;
    if (first.followed === undefined && last.followed === undefined) return undefined;
    const a = first.followed ?? first.id;
    const b = last.followed ?? last.id;
    return sameColumnId(a, first.id) && sameColumnId(b, last.id) ? undefined : columnRangeText(a, b);
  }
  const { id, followed } = first;
  if (followed === undefined) return undefined;
  if (followed === null) return REF_ERROR;
  return sameColumnId(followed, id) ? undefined : columnRefText(followed, ref.thisRow);
}

/**
 * The table with each formula rewritten by `rewrite`, which gives the
 * formula's new text (or the same text when it stays)
 */
function withFormulas(cells: FormulaCells, table: TableModel, rewrite: (formula: string) => string): TableModel {
  let result = table;
  table.rows.forEach((row, r) => {
    row.cells.forEach((cell, c) => {
      const stored = cells.formulaOf(cell);
      if (!stored) return;
      const formula = rewrite(stored.formula);
      if (formula !== stored.formula) result = withCellAt(result, r + 1, c, cells.formulaCell(stored.value, formula, cell));
    });
  });
  return result;
}

/** The formula with the references `follows` picks pointing where they point after `edit` (followedReference) */
function rewriteReferences(formula: string, follows: (ref: Reference) => boolean, edit: TableEdit): string {
  let result = formula;
  for (const ref of references(formula).reverse()) {
    if (!follows(ref)) continue;
    const text = followedReference(formula, ref, edit);
    if (text !== undefined) result = result.slice(0, ref.from) + text + result.slice(ref.to);
  }
  return result;
}

/** The table's name after an edit, if the edit renamed it (not when it removed the name) */
function newName(edit: TableEdit): string | undefined {
  const from = edit.names?.before?.trim();
  const to = edit.names?.after?.trim();
  return from && to && from.toLowerCase() !== to.toLowerCase() ? to : undefined;
}

/** Whether a reference is to the table named `name` on the formula's page */
function isTo(ref: Reference, name: string | undefined): boolean {
  return !!ref.table && ref.table.page === undefined && !!name && ref.table.name.toLowerCase() === name.toLowerCase();
}

/**
 * The edited table with the references of its formulas following the edit
 * (see followedReference), also those that name the table itself
 * (mine!B2 in the table named mine), whose name follows a rename too.
 * `rowMap` maps the rows of the markdown (header 0), `columnMap` the columns;
 * both default to "unchanged". References to other tables stay as they are.
 */
export function followOwnTable(before: TableModel, after: TableModel, following: Following): TableModel {
  if (!hasFormulas(following.cells, after)) return after;
  const edit: TableEdit = { ...following, before, after };
  const own = following.names?.before?.trim();
  const renamed = newName(edit);
  return withFormulas(following.cells, after, (formula) => renameIn(rewriteReferences(formula, (ref) => !ref.table || isTo(ref, own), edit), own, renamed));
}

/**
 * The formula with the table `own` (on the formula's page) named `renamed`
 * instead, also in references to its deleted cells (own!#REF!)
 */
function renameIn(formula: string, own: string | undefined, renamed: string | undefined): string {
  if (!renamed || !own) return formula;
  let result = formula;
  for (const token of tokenize(formula).tokens.reverse()) {
    if (token.kind === "table" && token.page === undefined && token.name.toLowerCase() === own.toLowerCase()) {
      result = `${result.slice(0, token.from)}${renamed}!${result.slice(token.to)}`;
    }
  }
  return result;
}

/**
 * Another table of the page with its references to the edited table (named
 * so before the edit) following the edit: where they point, and the table's
 * new name if it was renamed. Other references stay as they are.
 */
export function followTable(table: TableModel, before: TableModel, after: TableModel, following: Following): TableModel {
  const name = following.names?.before?.trim();
  if (!name || !hasFormulas(following.cells, table)) return table;
  return withFormulas(following.cells, table, (formula) => followFormula(formula, before, after, following));
}

/**
 * A formula with its references to the edited table (named so before the
 * edit) following the edit, as followTable's: a formula of another table, or
 * one written in the page's text outside its tables
 */
export function followFormula(formula: string, before: TableModel, after: TableModel, following: Following): string {
  const name = following.names?.before?.trim();
  if (!name) return formula;
  const edit: TableEdit = { ...following, before, after };
  return renameIn(rewriteReferences(formula, (ref) => isTo(ref, name), edit), name, newName(edit));
}

/**
 * A formula read against the edited table as its own, outside it (its
 * references named by no table: a pivot's definition over its source), its
 * references following the edit as followOwnTable' do
 */
export function followOwnFormula(formula: string, before: TableModel, after: TableModel, following: Following): string {
  const edit: TableEdit = { ...following, before, after };
  const own = following.names?.before?.trim();
  return renameIn(rewriteReferences(formula, (ref) => !ref.table || isTo(ref, own), edit), own, newName(edit));
}

/**
 * A formula copied `rows` rows and `columns` columns away (AutoFill), as a
 * spreadsheet copies it: each cell reference's edges move with it but those
 * fixed with $ ($A$1, A$1, $A1); one moved off the table (`size`: its body
 * rows and columns) becomes #REF!. References to another table move as well,
 * not checked against it. [column], [@column] and names stay: they need no
 * moving.
 */
export function filledFormula(formula: string, rows: number, columns: number, size: { readonly rows: number; readonly columns: number }): string {
  let result = formula;
  for (const ref of references(formula).reverse()) {
    if (ref.kind !== "area") continue;
    const { area, fixed } = ref;
    const moved = {
      top: fixed?.top ? area.top : area.top + rows,
      left: fixed?.left ? area.left : area.left + columns,
      bottom: fixed?.bottom ? area.bottom : area.bottom + rows,
      right: fixed?.right ? area.right : area.right + columns,
    };
    const off = Math.min(moved.top, moved.left) < 0 || (!ref.table && (moved.bottom >= size.rows || moved.right >= size.columns));
    const written = formula.slice(ref.from, ref.to);
    const start = cellName(moved.top, moved.left, fixed && { column: fixed.left, row: fixed.top });
    const end = cellName(moved.bottom, moved.right, fixed && { column: fixed.right, row: fixed.bottom });
    const text = off ? REF_ERROR : written.includes(":") ? `${start}:${end}` : start;
    result = result.slice(0, ref.from) + text + result.slice(ref.to);
  }
  return result;
}
