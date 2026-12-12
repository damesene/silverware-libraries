// What formulas refer to and how references are written: cells (A1),
// ranges, [columns], [@columns] of the row, named cells and rows, other
// tables and pages; what a table's formulas refer to.
import { type ColumnId, columnIdOf, columnKey, findColumn, type ColumnHead } from "../../../shared/table/columns.ts";
import type { TableModel } from "../../../shared/table/model.ts";
import { type FormulaCells, forFormulas } from "./cell.ts";
import { isBuiltInFunction, isCustomFunction } from "./registry.ts";
import { type Token, tokenize } from "./tokens.ts";

export function columnLetters(column: number): string {
  let s = "";
  for (let n = column + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  }
  return s;
}

function columnIndex(letters: string): number {
  let n = 0;
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** A cell's A1 name: body row 0 is row 1; with `fixed`, its column or row written with $ ($A$1, A$1, $A1) */
export function cellName(row: number, column: number, fixed?: { readonly column: boolean; readonly row: boolean }): string {
  return `${fixed?.column ? "$" : ""}${columnLetters(column)}${fixed?.row ? "$" : ""}${row + 1}`;
}

export type Area = { readonly top: number; readonly left: number; readonly bottom: number; readonly right: number };

/**
 * Which edges of a reference are written with $ ($A$1:B$3): kept where they
 * are when a formula is filled into other cells, as in a spreadsheet. Edits of
 * the table (rows and columns inserted, deleted, moved) move them all the same.
 */
export type Fixed = { readonly left: boolean; readonly top: boolean; readonly right: boolean; readonly bottom: boolean };

/** An area and its fixed edges from the cells written at its two ends (the same cell for one) */
export function areaOf(start: CellAddress, end: CellAddress = start): { area: Area; fixed?: Fixed } {
  const area = {
    top: Math.min(start.row, end.row),
    left: Math.min(start.column, end.column),
    bottom: Math.max(start.row, end.row),
    right: Math.max(start.column, end.column),
  };
  // Each edge fixed as the end that gives it is written (B3:$A$1 is $A$1:B3)
  const fixed = {
    left: (start.column <= end.column ? start : end).fixedColumn,
    top: (start.row <= end.row ? start : end).fixedRow,
    right: (start.column <= end.column ? end : start).fixedColumn,
    bottom: (start.row <= end.row ? end : start).fixedRow,
  };
  return Object.values(fixed).some(Boolean) ? { area, fixed } : { area };
}

/** The table a reference is to, when it is not the formula's own: by its name, on a page (none: this one) */
export type TableRef = { readonly name: string; readonly page?: string };

/** A source of the space a reference is to (@tasks): a table no page has, by its name */
export type SourceRef = { readonly source: string };

/** How a reference's table is written before what it refers to of it, in errors: prices!, @tasks; none for the formula's own */
export function tablePrefix(table: TableRef | SourceRef | undefined): string {
  return !table ? "" : "source" in table ? `@${table.source}` : `${table.name}!`;
}

/** A1 or A1:B3 for an area of body rows and columns, its fixed edges with $ */
export function areaText(area: Area, fixed?: Fixed): string {
  const start = cellName(area.top, area.left, fixed && { column: fixed.left, row: fixed.top });
  const end = cellName(area.bottom, area.right, fixed && { column: fixed.right, row: fixed.bottom });
  return start === end ? start : `${start}:${end}`;
}

/**
 * [name], [name:2] or [@name] for a column, by its key as SilverBullet's index
 * writes it (columns.ts). Undefined for a column without a name.
 */
export function columnRefText(id: ColumnId | undefined, thisRow: boolean): string | undefined {
  const name = id && columnIdText(id);
  return name && `[${thisRow ? "@" : ""}${name}]`;
}

/** The formula's row from one column to another, as written: [@[a]:[b]] */
export function columnRangeText(first: ColumnId | undefined, last: ColumnId | undefined): string | undefined {
  const a = first && columnIdText(first);
  const b = last && columnIdText(last);
  return a && b ? `[@[${a}]:[${b}]]` : undefined;
}

/** A column as a reference names it: its key, its occurrence where several share it */
export function columnIdText(id: ColumnId): string | undefined {
  const name = columnKey(id.name);
  return name ? `${name}${id.nth > 1 ? `:${id.nth}` : ""}` : undefined;
}

/**
 * The formula with its column references written by the columns' keys, as a
 * formula is saved ([Unit price] becomes [unit_price]); references to
 * columns the table does not have stay as written
 */
export function withColumnKeys(formula: string, headers: readonly ColumnHead[]): string {
  let result = formula;
  for (const ref of references(formula).reverse()) {
    // Another table's columns are not among these headers
    if (ref.kind !== "column" || ref.table) continue;
    const column = referencedColumn(headers, ref.name);
    const last = ref.last === undefined ? undefined : referencedColumn(headers, ref.last);
    const text =
      column === undefined
        ? undefined
        : ref.last === undefined
          ? columnRefText(columnIdOf(headers, column), ref.thisRow)
          : last === undefined
            ? undefined
            : columnRangeText(columnIdOf(headers, column), columnIdOf(headers, last));
    if (text) result = result.slice(0, ref.from) + text + result.slice(ref.to);
  }
  return result;
}

/** The column a [Name] or [Name:2] reference names; a column named exactly "Name:2" comes first */
export function referencedColumnId(headers: readonly ColumnHead[], written: string): ColumnId {
  const exact = { name: written, nth: 1 };
  if (findColumn(headers, exact) !== undefined) return exact;
  const match = /^(.*\S)\s*:\s*([1-9]\d*)$/.exec(written);
  return match ? { name: match[1]!, nth: Number(match[2]) } : exact;
}

/** The index of the column a [Name] reference names, or undefined */
export function referencedColumn(headers: readonly ColumnHead[], written: string): number | undefined {
  return findColumn(headers, referencedColumnId(headers, written));
}

/** A cell as a reference writes it: where it is, and whether its column or row is fixed with $ */
export type CellAddress = { readonly row: number; readonly column: number; readonly fixedColumn: boolean; readonly fixedRow: boolean };

// A1, $A$1, A$1 or $A1 (names.ts' CELL_RE without the $, which names cannot have)
const CELL_REFERENCE_RE = /^(\$?)([A-Za-z]{1,3})(\$?)([1-9]\d*)$/;

export function parseCellName(text: string): CellAddress | undefined {
  const m = CELL_REFERENCE_RE.exec(text);
  return m ? { row: Number(m[4]) - 1, column: columnIndex(m[2]!), fixedColumn: m[1] === "$", fixedRow: m[3] === "$" } : undefined;
}

export type Reference = {
  // Where the reference is written in the formula, after its table's name if it has one
  readonly from: number;
  readonly to: number;
  // Another table's: prices!B2 (from..to is B2)
  readonly table?: TableRef;
} & (
  | { readonly kind: "area"; readonly area: Area; readonly fixed?: Fixed }
  // With `row`, the named row's cell in that column: pear[price]
  | { readonly kind: "column"; readonly name: string; readonly thisRow: boolean; readonly row?: string; readonly last?: string }
);

/** The cell, range and column references written in a formula, in order */
export function references(formula: string): Reference[] {
  const { tokens } = tokenize(formula);
  const result: Reference[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    const previous = tokens[i - 1];
    const table = previous?.kind === "table" ? { table: tableRefOf(previous) } : {};
    // A source's column (@tasks[due]) is no cell of the page's tables
    if (token.kind === "column" && previous?.kind === "source") continue;
    if (token.kind === "column") {
      // pear[price]: the row named pear (of prices! before it, if written)
      const row = previous?.kind === "name" && isRowName(tokens, i - 1) ? previous.text : undefined;
      const rowTable = row && tokens[i - 2]?.kind === "table" ? { table: tableRefOf(tokens[i - 2] as { name: string; page?: string }) } : {};
      const last = token.last !== undefined ? { last: token.last } : {};
      result.push({ kind: "column", name: token.name, thisRow: token.thisRow, ...last, from: token.from, to: token.to, ...(row ? { row, ...rowTable } : table) });
      continue;
    }
    if (token.kind !== "name") continue;
    const next = tokens[i + 1];
    if (next?.kind === "op" && next.text === "(") continue;
    const start = parseCellName(token.text);
    if (!start) continue;
    const colon = tokens[i + 1];
    const endToken = tokens[i + 2];
    const end = colon?.kind === "op" && colon.text === ":" && endToken?.kind === "name" ? parseCellName(endToken.text) : undefined;
    result.push({ kind: "area", ...areaOf(start, end), from: token.from, to: end ? endToken!.to : token.to, ...table });
    if (end) i += 2;
  }
  return result;
}

/** Whether the name token at `i` is a row's name: followed by a [column], and not a cell or a function's */
export function isRowName(tokens: readonly Token[], i: number): boolean {
  const token = tokens[i];
  return token?.kind === "name" && tokens[i + 1]?.kind === "column" && !parseCellName(token.text) && !/^(true|false)$/i.test(token.text);
}

export function tableRefOf(token: { readonly name: string; readonly page?: string }): TableRef {
  return token.page === undefined ? { name: token.name } : { name: token.name, page: token.page };
}

/** A named cell a formula refers to, where it is written (from..to: the name, with its table or page before it) */
export type NamedReference = { readonly name: string; readonly page?: string; readonly table?: TableRef; readonly from: number; readonly to: number };

/**
 * The named cells a formula refers to: vat (its own table's), prices!vat,
 * [[Page]]prices!vat, or [[Page]]vat (as written before names were the
 * table's). A bare name that is a function's (before "("), a cell's (A1), a
 * row's (before [column]), TRUE or FALSE is not one.
 */
export function namedReferences(formula: string): NamedReference[] {
  const { tokens } = tokenize(formula);
  const result: NamedReference[] = [];
  tokens.forEach((token, i) => {
    if (token.kind === "named") {
      result.push({ name: token.name, page: token.page, from: token.from, to: token.to });
      return;
    }
    if (token.kind !== "name" || parseCellName(token.text) || /^(true|false)$/i.test(token.text)) return;
    const next = tokens[i + 1];
    if ((next?.kind === "op" && next.text === "(") || next?.kind === "column") return;
    const previous = tokens[i - 1];
    // The end of a range (A1:B2) is a cell
    if (previous?.kind === "op" && previous.text === ":") return;
    if (previous?.kind === "table") {
      result.push({ name: token.text, table: tableRefOf(previous), from: previous.from, to: token.to });
      return;
    }
    result.push({ name: token.text, from: token.from, to: token.to });
  });
  return result;
}

/** What a formula reads outside its page, in one pass over its tokens: other pages, and sources of the space by their names (what calculating it checks is read) */
export function formulaOutside(formula: string): { readonly pages: string[]; readonly sources: string[] } {
  const pages: string[] = [];
  const sources: string[] = [];
  for (const token of tokenize(formula).tokens) readOutside(token, pages, sources);
  return { pages, sources };
}

/** A token's page (a table's token, [[Page]]prices!, before a cell, a column, a name or [#Data]; a name of the page alone, [[Page]]vat) or source (@tasks), as written, added to those read */
function readOutside(token: Token, pages: string[], sources: string[]): void {
  if ((token.kind === "table" || token.kind === "named") && token.page !== undefined) pages.push(token.page);
  else if (token.kind === "source") sources.push(token.name);
}

/**
 * What a formula reads besides its own table, in one pass over its tokens: the tables of its page by their names
 * (lowercase; table tokens, not references: prices!#REF! is to prices too), the other pages and the sources of the
 * space (@tasks) as written, whether it calls a custom function or one not built in (`customFunctions`: it may be
 * defined later, its result changing as the functions are defined anew), and whether its result is of what it reads
 * alone (`pure`: every function it calls built in, none of the time or chance, TODAY(); what may be kept by what it
 * read, a pivot's, a database's)
 */
export function formulaReads(formula: string): {
  readonly tables: string[];
  readonly pages: string[];
  readonly sources: string[];
  readonly customFunctions: boolean;
  readonly pure: boolean;
} {
  const tables: string[] = [];
  const pages: string[] = [];
  const sources: string[] = [];
  let customFunctions = false;
  let pure = true;
  const { tokens } = tokenize(formula);
  tokens.forEach((token, i) => {
    if (token.kind === "table" && token.page === undefined) tables.push(token.name.toLowerCase());
    readOutside(token, pages, sources);
    const next = tokens[i + 1];
    if (token.kind !== "name" || next?.kind !== "op" || next.text !== "(") return;
    const name = token.text.toUpperCase();
    const custom = isCustomFunction(name) || !isBuiltInFunction(name);
    if (custom) customFunctions = true;
    if (custom || VOLATILE.has(name)) pure = false;
  });
  return { tables, pages, sources, customFunctions, pure };
}

// Functions whose result is not of their arguments alone: of the time, of chance
const VOLATILE: ReadonlySet<string> = new Set(["TODAY", "NOW", "RAND", "RANDBETWEEN"]);

/**
 * What a table's formulas read besides the table (its cells', a calculated table's and those it holds, as
 * `formulaReads` reads each): the tables of its page by their names (lowercase), so it changes as they do; the other
 * pages; the sources of the space (lowercase); whether any calls a custom function or one not built in, so its results
 * change as the custom functions are defined anew
 */
export function tableReads(
  cells: FormulaCells,
  table: TableModel,
): { readonly tables: Set<string>; readonly pages: Set<string>; readonly sources: Set<string>; readonly customFunctions: boolean } {
  const tables = new Set<string>();
  const pages = new Set<string>();
  const sources = new Set<string>();
  let customFunctions = false;
  forFormulas(cells, table, (formula) => {
    const reads = formulaReads(formula);
    for (const name of reads.tables) tables.add(name);
    for (const page of reads.pages) pages.add(page);
    for (const name of reads.sources) sources.add(name.toLowerCase());
    if (reads.customFunctions) customFunctions = true;
  });
  return { tables, pages, sources, customFunctions };
}
