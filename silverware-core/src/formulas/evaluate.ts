// Calculating formulas: a table's cells as a sheet, the other tables they
// refer to as a book, results and the reasons of errors.
import { columnName, type ColumnHead, modelHeads } from "../../../shared/table/columns.ts";
import { type ModelCell, NO_ATTRIBUTES, type TableModel } from "../../../shared/table/model.ts";
import { withCellAt } from "../../../shared/table/ops.ts";
import { asNumber } from "../../../shared/filter.ts";
import { type CalculatedBy, cellsByName, errorCodeIn, type FormulaCells, hasFormulas, PLAIN_CELLS, resultContent, rowsByName, withEquals } from "./cell.ts";
import { dateArithmetic } from "./dates.ts";
import { compareValues } from "./compare.ts";
import { type Node, parse, refersToOwnData, wholeColumnNames } from "./parser.ts";
import { type Area, areaText, cellName, formulaOutside, referencedColumn, type SourceRef, tablePrefix, type TableRef } from "./references.ts";
import { argumentKind, type ArgumentKind, takesGrids } from "./function.ts";
import { functionNamed, isCustomFunction } from "./registry.ts";
import {
  asGrid,
  asTime,
  asValue,
  cellValue,
  FormulaError,
  Grid,
  isError,
  isGrid,
  isRange,
  parseClock,
  type Result,
  type Scalar,
  single,
  timeArithmetic,
  TimeValue,
  toNumber,
  formatNumber,
  toText,
  type Value,
} from "./values.ts";

const DECIMAL_COMMA_RE = /\d,\d/;

/**
 * Where formulas find the other tables they refer to: the table with a name
 * (compared ignoring case) on the formula's page, or with `page` on another;
 * undefined when there is none
 */
export type TableSource = ((name: string, page?: string) => TableModel | undefined) & {
  /** The first cell named so (compared ignoring case) on the page or on `page`, its row of the markdown (header 0); a source without cellsNamed gives this one */
  readonly cell?: (name: string, page?: string) => NamedCell | undefined;
  /** Every cell named so on the page or on `page` (a name is unique in a table only), in the order of the tables */
  readonly cellsNamed?: (name: string, page?: string) => readonly NamedCell[];
  /** Whether formulas may not read `page` (links to other pages are off): those referring to it keep their results */
  readonly unread?: (page: string) => boolean;
  /**
   * A source of the space by its name (@tasks, compared ignoring case): null where there is none so, undefined
   * where it is not read yet; none (sources not offered): every source unread, formulas reading one keep their results
   */
  readonly spaceSource?: (name: string) => TableModel | null | undefined;
};

/** Where a named cell is: its table (and the table's name, if it has one), and its row (of the markdown, header 0) and column */
export type NamedCell = { readonly table: TableModel; readonly tableName?: string; readonly row: number; readonly column: number };

/**
 * A calculated table as the formulas reach it: by its page and name (whichever
 * object of its table a caller holds: as written, as an edit follows it), else
 * (one without a name, which only its own formula reaches) by its table
 */
function calculatedKey(table: TableModel, page: string | undefined, name: string | undefined): string | TableModel {
  const named = name?.trim().toLowerCase();
  return named ? `${page ?? ""}\u0000${named}` : table;
}

/** A formula as written where its "=" may be left out (a view's): with it */
const withEqualsOf = (formula: string) => withEquals(formula.trim()).formula;

/** " in prices" for a reference's prefix (tablePrefix: prices!, @tasks), nothing for the formula's own table */
const inTable = (prefix: string) => (prefix ? ` in ${prefix.replace(/!$/, "")}` : "");

/** Why a formula reading a source of the space is not calculated */
const sourceNotRead = (name: string) => `the source ${name} is not read yet (are sources of the space turned off?)`;

/** What a table is called in an error: its name, else what it is */
const called = (name: string | undefined) => (name ? `the table ${name}` : "the table");

/**
 * The sheets of the tables formulas refer to, each made once: their results
 * are computed once too. A table calculated from others (a view, a pivot:
 * `cells.calculated`) is read as calculated now, as its module would write it:
 * a table reading it follows its sources in the same calculation; one that
 * cannot be calculated is its error.
 */
class Book {
  private readonly sheets = new Map<string, Sheet | FormulaError>();
  // The sheets by table, whether reached by the table's name or a named cell's
  private readonly tableSheets = new Map<TableModel, Sheet | FormulaError>();
  // The calculated tables being calculated, by calculatedKey: one reached again depends on its own result
  private readonly calculating = new Set<string | TableModel>();
  // How many times a formula met its own result (#CYCLE!), in any sheet: a part of a formula calculated while one did
  // depends on what was being calculated then, so it is not kept for the other rows (Sheet.once)
  cycles = 0;
  constructor(
    readonly cells: FormulaCells,
    private readonly source: TableSource | undefined,
    // Plain cells read as written where a number would lose what they show (`2024 Roadmap`, `007`, `2,5`): a list's
    // values (a choice list's), which are matched with cells as written
    readonly asWritten = false,
  ) {}

  /** Why a formula keeps its stored result: it refers to a page formulas may not read, or reads a source not read; else undefined */
  notRead(formula: string): string | undefined {
    const { pages, sources } = formulaOutside(formula);
    const unread = this.source?.unread;
    if (unread && pages.some(unread)) return "the other page is not read (are links to other pages turned off?)";
    const name = sources.find((name) => this.spaceSource(name) === undefined);
    return name === undefined ? undefined : sourceNotRead(name);
  }

  /** A source of the space as a table; null: there is none so; undefined: not read (or no sources offered) */
  private spaceSource(name: string): TableModel | null | undefined {
    return this.source?.spaceSource?.(name);
  }

  /** The cells named so on `page` (undefined: the formulas' page), in every table: what a bare name not in its own table may have meant */
  cellsNamed(name: string, page: string | undefined): readonly NamedCell[] {
    const found = this.source?.cellsNamed?.(name, page);
    if (found) return found;
    const first = this.source?.cell?.(name, page);
    return first ? [first] : [];
  }

  /** The table's sheet, made on its first use (by its name or by a named cell's); a calculated one's as calculated now, or its error */
  private sheetOf(table: TableModel, page: string | undefined, name: string): Sheet | FormulaError {
    let sheet = this.tableSheets.get(table);
    if (!sheet) {
      const by = this.cells.calculated?.(table);
      const made = by && this.calculated(table, page, name, by);
      // (Its own cycle said as it is: it is the table on the way to itself)
      const cycling = this.calculating.has(calculatedKey(table, page, name));
      sheet = isError(made)
        ? cycling
          ? made
          : new FormulaError(made.code, `${called(name)} cannot be calculated: ${made.detail}`)
        : new Sheet(made ?? table, this, page, name);
      // (A table on the way to itself is no sheet yet: its cycle is the calculation's, not kept)
      if (!cycling) this.tableSheets.set(table, sheet);
    }
    return sheet;
  }

  /**
   * A calculated table (on `page`, named `name`) as calculated now, written as
   * its module writes it, or why it cannot be. Undefined where it reads a page
   * formulas may not read: it keeps what it shows. One reached again while it
   * is calculated (it reads itself, two read each other) is #CYCLE!.
   */
  calculated(table: TableModel, page: string | undefined, name: string | undefined, by: CalculatedBy, before?: TableModel): TableModel | FormulaError | undefined {
    if (by.formulas.some((formula) => this.notRead(withEqualsOf(formula)))) return undefined;
    return this.asCalculated(table, page, name, (own) =>
      by.calculate(
        {
          evaluate: (formula) => own.whole(withEqualsOf(formula)),
          table: (other, at) => own.tableNow({ name: other, ...(at === undefined ? {} : { page: at }) }),
          source: (other) => own.tableNow({ source: other }),
        },
        before,
      ),
    );
  }

  /**
   * A formula calculated as a view of `table` (its own cells #CYCLE!): its result as a grid (one value a cell, a
   * list a column), or why it cannot be; undefined where it reads a page formulas may not read
   */
  viewResult(table: TableModel, page: string | undefined, name: string | undefined, formula: string): Grid | FormulaError | undefined {
    const written = withEqualsOf(formula);
    if (this.notRead(written)) return undefined;
    return this.asCalculated(table, page, name, (own) => viewGrid(own.whole(written)));
  }

  /** `calculate` with the table as being calculated: its own sheet reading its own cells as #CYCLE!, the table reached again #CYCLE! */
  private asCalculated<T>(table: TableModel, page: string | undefined, name: string | undefined, calculate: (own: Sheet) => T): T | FormulaError {
    const key = calculatedKey(table, page, name);
    if (this.calculating.has(key)) {
      this.cycles++;
      return new FormulaError("#CYCLE!", `${called(name)} depends on its own result`);
    }
    this.calculating.add(key);
    try {
      return calculate(new Sheet(table, this, page, name, new FormulaError("#CYCLE!", `${called(name)} cannot read itself: its cells are what is calculated`)));
    } finally {
      this.calculating.delete(key);
    }
  }

  /** The sheet a reference from `from` is to: the other table, or `from` itself when it is named so; a source's */
  sheet(ref: TableRef | SourceRef, from: Sheet): Sheet | FormulaError {
    if ("source" in ref) return this.sourceSheet(ref.source);
    const page = ref.page ?? from.page;
    if (page === from.page && from.name !== undefined && from.name.toLowerCase() === ref.name.toLowerCase()) return from;
    const key = `${page ?? ""}\u0000${ref.name.toLowerCase()}`;
    let sheet = this.sheets.get(key);
    if (!sheet) {
      const table = this.source?.(ref.name, page);
      if (!table) return new FormulaError("#REF!", `there is no table named ${ref.name}${page === undefined ? " on this page" : ` on ${page}`}`);
      sheet = this.sheetOf(table, page, ref.name);
      if (!this.calculating.has(calculatedKey(table, page, ref.name))) this.sheets.set(key, sheet);
    }
    return sheet;
  }

  /** A source's sheet (@tasks): a table of the space, with no formulas of its own; why there is none */
  private sourceSheet(name: string): Sheet | FormulaError {
    const key = `@\u0000${name.toLowerCase()}`;
    let sheet = this.sheets.get(key);
    if (!sheet) {
      const table = this.spaceSource(name);
      sheet = table ? new Sheet(table, this, undefined, `@${name}`, undefined, PLAIN_CELLS) : new FormulaError("#REF!", table === null ? `there is no source named ${name} in the space` : sourceNotRead(name));
      this.sheets.set(key, sheet);
    }
    return sheet;
  }
}

/**
 * A table's total rows (body rows from 0): those with a cell that refers to
 * its own whole column, as =SUM([qty]) under Qty, or to its whole body ([#Data]). A cell that refers to
 * another column ([@qty] / SUM([qty]) in a Share column) does not make its row
 * one. [qty] leaves them out.
 */
export function totalRows(cells: FormulaCells, table: TableModel): ReadonlySet<number> {
  const headers = modelHeads(table);
  const totals = new Set<number>();
  table.rows.forEach((row, r) => {
    row.cells.forEach((cell, column) => {
      const stored = cells.formulaOf(cell);
      const tree = stored && parse(stored.formula);
      if (!tree || isError(tree)) return;
      // (Its whole body, [#Data], as of every column: the row is a total row, as Excel's totals row is out of it)
      if (refersToOwnData(tree) || Array.from(wholeColumnNames(tree, new Set())).some((name) => referencedColumn(headers, name) === column)) totals.add(r);
    });
  });
  return totals;
}

/** A table's cells as a sheet: values of plain cells, results of formula cells */
class Sheet {
  private readonly headers: readonly ColumnHead[];
  private readonly body: readonly (readonly ModelCell[])[];
  private readonly results = new Map<string, Scalar>();
  private readonly evaluating = new Set<string>();
  // The parts of formulas reading nothing of the row they are calculated in (`SUM([hours])` in
  // `=[@hours]/SUM([hours])`), by their node of the parsed formula (one object for a formula's text), and their
  // results: calculated once in this sheet, not once a row (a column of 50000 rows summed 50000 times otherwise)
  private readonly rowFreeNodes = new Map<Node, boolean>();
  private readonly rowFreeResults = new Map<Node, Result>();
  // (As a grid, a column read by a function taking grids, kept apart from its value)
  private readonly rowFreeGrids = new Map<Node, Result>();
  // Numbers in the table are written with a decimal comma: results are too
  readonly decimalComma: boolean;
  // The table's name, by which formulas refer to it
  readonly name: string | undefined;
  private totals: ReadonlySet<number> | undefined;
  private cellNames: Map<string, { readonly row: number; readonly column: number }> | undefined;
  private rowNames: Map<string, number> | undefined;

  /**
   * `page`: the page the table is on, when it is not the formulas' own (its
   * unnamed references are to tables there); `name`: the table's, by which
   * its own formulas may refer to it too
   */
  constructor(
    private readonly table: TableModel,
    private readonly book: Book,
    readonly page?: string,
    name?: string,
    // A view being calculated: what its formula reads of its own table, its error (its cells are the result)
    private readonly ownError?: FormulaError,
    // How its cells are read: as the book's, or as data only (a source of the space's: PLAIN_CELLS)
    private readonly cells: FormulaCells = book.cells,
    // The calculated table's own reading, where its rows are not a markdown table's (OwnReading)
    private readonly own: OwnReading = {},
  ) {
    this.name = name?.trim() || undefined;
    this.headers = modelHeads(table);
    this.body = table.rows.map((r) => r.cells);
    if (own.decimalComma !== undefined) {
      this.decimalComma = own.decimalComma;
      return;
    }
    let comma = 0;
    let point = 0;
    for (const cells of this.body) {
      for (const cell of cells) {
        if (this.cells.formulaOf(cell)) continue;
        const text = cell.content.trim();
        if (asNumber(text) === undefined) continue;
        if (DECIMAL_COMMA_RE.test(text)) comma++;
        else if (/\d\.\d/.test(text)) point++;
      }
    }
    this.decimalComma = comma > point;
  }

  /**
   * [@a] and [@[a]:[b]] of this table: the cell of its row `row` (from 0) in
   * column a, or its cells from a to b, either way round (`prefix`: the
   * table's name as written, for the errors)
   */
  rowColumnsValue(row: number, name: string, last: string | undefined, prefix: string): Value {
    const at = inTable(prefix);
    if (row >= this.rows) return new FormulaError("#REF!", `${prefix}[@…]: the row ${row + 1} is outside the table`);
    const index = referencedColumn(this.headers, name);
    if (index === undefined) return new FormulaError("#REF!", `there is no column named "${name}"${at}`);
    if (last === undefined) return this.value(row, index);
    const end = referencedColumn(this.headers, last);
    if (end === undefined) return new FormulaError("#REF!", `there is no column named "${last}"${at}`);
    const values: Scalar[] = [];
    for (let c = Math.min(index, end); c <= Math.max(index, end); c++) values.push(this.value(row, c));
    return values;
  }

  get rows(): number {
    return this.body.length;
  }

  get columns(): number {
    return this.headers.length;
  }

  /** A cell's value: a plain cell's text (a number if it reads as one), a formula cell's result */
  value(row: number, column: number): Scalar {
    const cell = this.body[row]?.[column];
    if (cell === undefined || column >= this.columns) {
      return new FormulaError("#REF!", `${cellName(row, column)} is outside the table`);
    }
    const stored = this.cells.formulaOf(cell);
    if (!stored) {
      const given = this.cells.plainValue?.(cell);
      if (given !== undefined) return given;
      const text = cell.content.trim();
      if (text === "") return null;
      // A number, a time (14:30, 40:00), or text (an error's code as it shows, `\#REF!` written: a pivot's cell)
      const number = asNumber(text);
      if (number !== undefined && !(this.book.asWritten && formatNumber(number) !== text)) return number;
      return parseClock(text) ?? errorCodeIn(text) ?? text;
    }
    return this.result(row, column, stored.formula);
  }

  /** The result of the formula in a cell */
  result(row: number, column: number, formula: string): Scalar {
    const key = `${row},${column}`;
    const known = this.results.get(key);
    if (known !== undefined) return known;
    if (this.evaluating.has(key)) {
      this.book.cycles++;
      return new FormulaError("#CYCLE!", `${cellName(row, column)} depends on its own result`);
    }
    // Refers to a page formulas may not read: the result stored, which
    // the formulas using the cell use too
    const notRead = this.book.notRead(formula);
    if (notRead) {
      const cell = this.body[row]?.[column];
      const shown = ((cell && this.cells.formulaOf(cell)?.value) ?? "").trim();
      // None yet, or an error code written: an error, saying why it is not calculated
      const code = shown === "" ? "#REF!" : errorCodeIn(shown);
      const kept: Scalar = code ? new FormulaError(code, notRead) : (asNumber(shown) ?? parseClock(shown) ?? shown);
      this.results.set(key, kept);
      return kept;
    }
    this.evaluating.add(key);
    let result: Scalar;
    try {
      const tree = parse(formula);
      result = isError(tree) ? tree : cellValue(this.evaluate(tree, row, column));
      if ((typeof result === "number" && !Number.isFinite(result)) || (result instanceof TimeValue && !Number.isFinite(result.seconds))) {
        result = new FormulaError("#NUM!", "the result is not a finite number");
      }
    } finally {
      this.evaluating.delete(key);
    }
    this.results.set(key, result);
    return result;
  }

  /** A formula's value in no cell but with a body row as its own (`[@column]` that row's), one value; none of the cells' results kept by it */
  atRow(tree: Node, row: number): Scalar {
    return cellValue(this.evaluate(tree, row, -1));
  }

  /** A formula's value in none of the table's cells (evaluateFormula): a range stays one (a grid its cells, row by row), no cell's result being one value */
  standalone(formula: string): Value {
    const tree = parse(formula);
    return isError(tree) ? tree : asValue(this.evaluate(tree, 0, 0));
  }

  /** A formula's whole result in none of the table's cells, a grid as it is: a view's */
  whole(formula: string): Result {
    const tree = parse(formula);
    return isError(tree) ? tree : this.evaluate(tree, 0, 0);
  }

  /** The table as the formulas have it now: its formula cells showing their results as calculated in this book */
  withResults(): TableModel {
    if (!hasFormulas(this.cells, this.table)) return this.table;
    // (In one pass: a source of thousands of rows is read so for each table reading a pivot of it)
    const { cells } = this.book;
    const rows = this.table.rows.map((row, r) => {
      const written = row.cells.map((cell, c) => {
        const stored = cells.formulaOf(cell);
        return stored ? cells.formulaCell(resultContent(this.text(r, c, stored.formula)), stored.formula, cell) : cell;
      });
      return written.every((cell, c) => cell === row.cells[c]) ? row : { ...row, cells: written };
    });
    return { ...this.table, rows };
  }

  /** Another table (by its name, on its page or this sheet's) as the formulas have it now, or why there is none: what a calculated table reads */
  tableNow(ref: TableRef | SourceRef): TableModel | FormulaError {
    const sheet = this.sheetOf(ref);
    return isError(sheet) ? sheet : sheet.withResults();
  }

  /** The result of a cell's formula as it is, a grid too: what a cell showing #SPILL! holds (Show result) */
  wholeResult(row: number, column: number, formula: string): Result {
    if (this.book.notRead(formula)) return this.result(row, column, formula);
    const tree = parse(formula);
    return isError(tree) ? tree : this.evaluate(tree, row, column);
  }

  /** The text a formula cell shows for its result */
  text(row: number, column: number, formula: string): string {
    const result = this.result(row, column, formula);
    if (isError(result)) return result.code;
    const text = toText(result) as string;
    return typeof result === "number" && this.decimalComma ? text.replace(".", ",") : text;
  }

  /** The cell of the row named `row` in the column `column` */
  rowCellValue(row: string, column: string, prefix = ""): Value {
    this.rowNames ??= rowsByName(this.cells, this.table);
    const r = this.rowNames.get(row.toLowerCase());
    if (r === undefined) return new FormulaError("#REF!", `there is no row named ${row}${inTable(prefix)}`);
    const c = referencedColumn(this.headers, column);
    if (c === undefined) return new FormulaError("#REF!", `there is no column named "${column}"${inTable(prefix)}`);
    // rowsByName counts the header as row 0, the body starts at 0 here
    return this.value(r - 1, c);
  }

  /** The values of an area: one cell's value, or a range's (`range`) */
  areaValue(area: Area, range: boolean, prefix = ""): Value {
    const { top, left, bottom, right } = area;
    if (bottom >= this.rows || right >= this.columns) {
      return new FormulaError("#REF!", `${prefix}${areaText(area)} is outside the table`);
    }
    const values: Scalar[] = [];
    for (let r = top; r <= bottom; r++) {
      for (let c = left; c <= right; c++) values.push(this.value(r, c));
    }
    return range ? values : values[0]!;
  }

  /** A column's display name (its header without tags, hashtags and emphasis), as a grid names its columns */
  private headerName(column: number): string | undefined {
    const header = this.headers[column];
    return header === undefined ? undefined : columnName(header.text) || undefined;
  }

  /** An area's values as a grid of its rows and columns, named by the table's headers */
  areaGrid(area: Area, prefix = ""): Result {
    const values = this.areaValue(area, true, prefix);
    if (!isRange(values)) return values;
    const names = Array.from({ length: area.right - area.left + 1 }, (_, c) => this.headerName(area.left + c));
    return new Grid(area.bottom - area.top + 1, area.right - area.left + 1, values, names);
  }

  /** A column's values (see columnValue) as a grid of one column, named by its header */
  columnGrid(name: string, prefix = ""): Result {
    const values = this.columnValue(name, prefix);
    if (!isRange(values)) return values;
    return new Grid(values.length, 1, values, [this.headerName(referencedColumn(this.headers, name)!)]);
  }

  /** [@[a]:[b]]: the row's cells from column a to b as a grid of one row */
  rowColumnsGrid(row: number, name: string, last: string, prefix: string): Result {
    const values = this.rowColumnsValue(row, name, last, prefix);
    if (!isRange(values)) return values;
    const from = Math.min(referencedColumn(this.headers, name)!, referencedColumn(this.headers, last)!);
    return new Grid(1, values.length, values, values.map((_, c) => this.headerName(from + c)));
  }

  /** [#Data]: the table's body as a grid, every column, its total rows left out as a column's are (see columnValue) */
  dataGrid(): Grid {
    const totals = this.totalRows();
    const rows: Scalar[][] = [];
    for (let r = 0; r < this.rows; r++) {
      if (!totals.has(r)) rows.push(Array.from({ length: this.columns }, (_, c) => this.value(r, c)));
    }
    return Grid.ofRows(
      rows,
      Array.from({ length: this.columns }, (_, c) => this.headerName(c)),
      this.columns,
    );
  }

  /**
   * A column's values, without the table's total rows (see totalRows), so the
   * columns of a table line up: XLOOKUP over one gives the value beside it in another
   */
  columnValue(name: string, prefix = ""): Value {
    const index = referencedColumn(this.headers, name);
    if (index === undefined) return new FormulaError("#REF!", `there is no column named "${name}"${inTable(prefix)}`);
    const totals = this.totalRows();
    const values: Scalar[] = [];
    for (let r = 0; r < this.rows; r++) {
      if (!totals.has(r)) values.push(this.value(r, index));
    }
    return values;
  }

  /** The total rows (see totalRows), once; none where the table has none (OwnReading) */
  private totalRows(): ReadonlySet<number> {
    this.totals ??= this.own.totalRows === false ? new Set() : totalRows(this.cells, this.table);
    return this.totals;
  }

  /**
   * A named cell's value, or a named row's cells as a range: of this table
   * (vat, pear), or of the table named before it (prices!vat). A cell's name
   * goes first. A row's range is all of its cells: from a cell of that row,
   * the formula is in it, #CYCLE! (a total of a row goes in another row). A
   * bare name is this table's only, as a name is unique in its table only:
   * one of another table is an error saying how to write it.
   */
  private named(node: Extract<Node, { kind: "named" }>): Value {
    if (node.table) {
      const sheet = this.sheetOf(node.table);
      if (isError(sheet)) return sheet;
      return sheet.ownNamed(node.name, node.table.name);
    }
    if (node.page === undefined || node.page === this.page) {
      const own = this.cellNamed(node.name);
      const named = own ? undefined : this.rowNamed(node.name);
      // A view's own cell or row, while it is calculated: its cells are the result
      if (this.ownError && (own || named !== undefined)) return this.ownError;
      if (own) return this.value(own.row, own.column);
      if (named !== undefined) return this.rowValues(named);
    }
    return new FormulaError("#NAME?", this.namedElsewhere(node.name, node.page));
  }

  /** This table's cell named so, or its row's cells, for a reference by the table's name (`table`: as written there) */
  ownNamed(name: string, table: string): Value {
    const own = this.cellNamed(name);
    if (own) return this.value(own.row, own.column);
    const named = this.rowNamed(name);
    return named !== undefined ? this.rowValues(named) : new FormulaError("#NAME?", `there is no cell or row named ${name} in ${table}`);
  }

  /** A body row's (from 0) values as a range */
  private rowValues(row: number): Value {
    const values: Scalar[] = [];
    for (let c = 0; c < this.columns; c++) values.push(this.value(row, c));
    return values;
  }

  /** The body row (from 0) of this table named so (ignoring case), if any */
  private rowNamed(name: string): number | undefined {
    this.rowNames ??= rowsByName(this.cells, this.table);
    const found = this.rowNames.get(name.toLowerCase());
    // rowsByName counts the header as row 0, the body starts at 0 here
    return found === undefined ? undefined : found - 1;
  }

  /** Why a bare name is not found: no such cell, or how to write the one of another table */
  private namedElsewhere(name: string, page: string | undefined): string {
    const at = page === undefined ? "" : `[[${page}]]`;
    // Another table's (by the table, or its name: the page's copy of this one may be as it was before the edit)
    const own = this.name?.toLowerCase();
    const others = this.book
      .cellsNamed(name, page ?? this.page)
      .filter((cell) => cell.row > 0 && cell.table !== this.table && !(page === undefined && own && cell.tableName?.trim().toLowerCase() === own));
    if (others.length === 0) return `there is no cell or row named ${name} ${page === undefined ? "in this table" : `on ${page}`}`;
    const names = others.map((cell) => cell.tableName?.trim() || undefined);
    if (others.length > 1) {
      const named = names.filter((n): n is string => !!n);
      return `${name} is a cell of several tables${named.length ? ` (${named.join(", ")})` : ""}: write which, as ${named[0] ?? "table"}!${name}`;
    }
    const table = names[0];
    return table
      ? `${name} is a cell of the table ${table}: write ${at}${table}!${name}`
      : `${name} is a cell of another table, which has no name: name that table (the pencil in its ⋯ menu's title), then write its name!${name}`;
  }

  /** The body cell of this table named so (ignoring case), if any */
  private cellNamed(name: string): { row: number; column: number } | undefined {
    this.cellNames ??= cellsByName(this.cells, this.table);
    const found = this.cellNames.get(name.toLowerCase());
    // cellsByName counts the header as row 0, the body starts at 0 here
    return found && { row: found.row - 1, column: found.column };
  }

  /** The sheet a reference's table is: this one, or another the book has */
  private sheetOf(table: TableRef | SourceRef | undefined): Sheet | FormulaError {
    const sheet = table ? this.book.sheet(table, this) : this;
    // A view's formula reading its own table: its cells are what is being calculated
    return sheet === this && this.ownError ? this.ownError : sheet;
  }

  /**
   * An argument of a function taking grids: a reference keeps its shape (A1:C5
   * three columns, [@[a]:[b]] a row, a column named by its header), anything
   * else as it evaluates
   */
  private shaped(node: Node, row: number, column: number): Result {
    if (node.kind === "literal" || !this.rowFree(node)) return this.shapedInRow(node, row, column);
    return this.once(node, "grid", () => this.shapedInRow(node, row, column));
  }

  private shapedInRow(node: Node, row: number, column: number): Result {
    if (node.kind === "area" && node.range) {
      const sheet = this.sheetOf(node.table);
      return isError(sheet) ? sheet : sheet.areaGrid(node.area, tablePrefix(node.table));
    }
    if (node.kind === "column" && (!node.thisRow || node.last !== undefined)) {
      const sheet = this.sheetOf(node.table);
      if (isError(sheet)) return sheet;
      const prefix = tablePrefix(node.table);
      return node.thisRow ? sheet.rowColumnsGrid(row, node.name, node.last!, prefix) : sheet.columnGrid(node.name, prefix);
    }
    return this.evaluate(node, row, column);
  }

  private evaluate(node: Node, row: number, column: number): Result {
    if (node.kind === "literal" || !this.rowFree(node)) return this.evaluateInRow(node, row, column);
    return this.once(node, "value", () => this.evaluateInRow(node, row, column));
  }

  /** A row-free part's result, calculated once; not kept where a cycle was met meanwhile (it depends on what was being calculated) */
  private once(node: Node, as: "value" | "grid", calculate: () => Result): Result {
    const kept = as === "value" ? this.rowFreeResults : this.rowFreeGrids;
    const known = kept.get(node);
    if (known !== undefined) return known;
    const cycles = this.book.cycles;
    const result = calculate();
    if (this.book.cycles === cycles) kept.set(node, result);
    return result;
  }

  /**
   * Whether a part of a formula reads nothing of the row it is calculated in: no `[@column]` of its own row, no
   * function reading the cell it is in (ROW()), no custom function (one of the user's may give another value at each
   * call); other tables, whole columns, areas, names and constants are the same in every row
   */
  private rowFree(node: Node): boolean {
    let known = this.rowFreeNodes.get(node);
    if (known !== undefined) return known;
    switch (node.kind) {
      case "literal":
      case "area":
      case "named":
      case "data":
      case "rowCell":
        known = true;
        break;
      case "column":
        known = !node.thisRow;
        break;
      case "call": {
        const f = functionNamed(node.name);
        known = !!f && !isCustomFunction(node.name) && !f.readsPlace && node.args.every((arg) => this.rowFree(arg));
        break;
      }
      case "unary":
        known = this.rowFree(node.arg);
        break;
      case "binary":
        known = this.rowFree(node.left) && this.rowFree(node.right);
        break;
    }
    this.rowFreeNodes.set(node, known);
    return known;
  }

  private evaluateInRow(node: Node, row: number, column: number): Result {
    switch (node.kind) {
      case "literal":
        return node.value;
      case "area": {
        const sheet = this.sheetOf(node.table);
        if (isError(sheet)) return sheet;
        return sheet.areaValue(node.area, node.range, tablePrefix(node.table));
      }
      case "column": {
        const sheet = this.sheetOf(node.table);
        if (isError(sheet)) return sheet;
        if (node.thisRow) return sheet.rowColumnsValue(row, node.name, node.last, tablePrefix(node.table));
        return sheet.columnValue(node.name, tablePrefix(node.table));
      }
      case "named":
        return this.named(node);
      case "data": {
        const sheet = this.sheetOf(node.table);
        return isError(sheet) ? sheet : sheet.dataGrid();
      }
      case "rowCell": {
        const sheet = this.sheetOf(node.table);
        if (isError(sheet)) return sheet;
        return sheet.rowCellValue(node.row, node.column, tablePrefix(node.table));
      }
      case "call": {
        const f = functionNamed(node.name);
        if (!f) return new FormulaError("#NAME?", `there is no function ${node.name}`);
        if (node.args.length < f.minArgs || (f.maxArgs !== undefined && node.args.length > f.maxArgs)) {
          return new FormulaError("#VALUE!", `wrong number of arguments: ${f.syntax}`);
        }
        // Where it is calculated, as A1 counts (row: the body's, from 1)
        const context = { row: row + 1, column: column + 1 };
        // A function taking grids gets them as they are, its references with their shape
        if (takesGrids(f)) return f.call(node.args.map((arg) => this.shaped(arg, row, column)), context);
        // Any other a grid's cells as a list where it reads a range; where it reads one value a list (lifted below), a
        // grid of several rows and columns refused whole, as an operator refuses one. A reference to one cell as a list of
        // one, wherever it is: number functions skip a text cell as in a range, and an empty cell is told from an
        // argument left out (a null literal). (A function of the user's gets its lists as copies: a part reading no row
        // is calculated once for every row (rowFree), so one changing a list it is given would change it for the next
        // rows; the built-in ones change none)
        const custom = isCustomFunction(node.name);
        const count = node.args.length;
        const kindAt = (at: number): ArgumentKind => argumentKind(f, at, count);
        const args: Value[] = [];
        for (const [at, arg] of node.args.entries()) {
          const result = this.evaluate(arg, row, column);
          const value = kindAt(at) === "range" ? asValue(result) : oneValueArgument(result);
          if (value instanceof GridRefused) return value.error;
          const reference = arg.kind === "area" || (arg.kind === "column" && arg.thisRow);
          args.push(reference && !isRange(value) && !isError(value) ? [value] : custom && Array.isArray(value) ? [...value] : value);
        }
        // A range at a place of one value: called for each of its values (lifted, as an operator works cell by cell)
        return lifted(args, kindAt, (given) => f.call(given, context));
      }
      case "unary":
        return cellByCell([operand(this.evaluate(node.arg, row, column))], ([arg]) => this.unary(node.op, arg!));
      case "binary": {
        const operands = [operand(this.evaluate(node.left, row, column)), operand(this.evaluate(node.right, row, column))];
        return cellByCell(operands, ([left, right]) => this.binary(node.op, left!, right!));
      }
    }
  }

  private unary(op: string, arg: Scalar): Scalar {
    const time = asTime(arg);
    if (time && op !== "%") return op === "-" ? new TimeValue(-time.seconds) : time;
    const n = toNumber(arg);
    if (isError(n)) return n;
    return op === "-" ? -n : op === "%" ? n / 100 : n;
  }

  private binary(op: string, left: Scalar, right: Scalar): Scalar {
    if (isError(left)) return left;
    if (isError(right)) return right;
    if (op === "&") return (toText(left) as string) + (toText(right) as string);
    const comparison = COMPARISONS[op];
    if (comparison) return comparison(compareValues(left, right));
    // A date and days (or two dates) add and subtract as dates
    const dated = op === "+" || op === "-" ? dateArithmetic(op, left, right) : undefined;
    if (dated !== undefined) return dated;
    // A time and a time or a number: a time where one makes sense (17:30 - 9:00 is 08:30)
    const timed = timeArithmetic(op, left, right);
    if (timed !== undefined) return timed;
    const a = toNumber(left);
    const b = toNumber(right);
    if (isError(a)) return a;
    if (isError(b)) return b;
    switch (op) {
      case "+":
        return a + b;
      case "-":
        return a - b;
      case "*":
        return a * b;
      case "/":
        return b === 0 ? new FormulaError("#DIV/0!", "division by zero") : a / b;
      default:
        return a ** b;
    }
  }
}

/**
 * What an operator works on: a grid of one column or one row as the list of
 * its cells; one of several rows and columns not yet (an error saying so),
 * as an operator on it would need to keep its shape
 */
function operand(value: Result): Value {
  if (!isGrid(value)) return value;
  if (value.width === 1 || value.height <= 1) return value.cells;
  return new FormulaError("#VALUE!", `an operator on ${value.height} rows and ${value.width} columns: pick a column first (CHOOSECOLS), or compare a column`);
}

/** A grid of several rows and columns given where one value is expected: its error, the call's whole result */
class GridRefused {
  constructor(readonly error: FormulaError) {}
}

/**
 * What a function's argument of one value (or a branch) is given, as an operator takes its operand: a grid of one
 * column or one row as the list of its cells; one of several rows and columns refused (decided with the user,
 * 2026-11-22: its columns would be mixed), so the call's result is that error, not a list of it. An area of several
 * columns (`A1:B2`) comes as its cells row by row, as an operator reads it.
 */
function oneValueArgument(value: Result): Value | GridRefused {
  if (!isGrid(value)) return value;
  if (value.width === 1 || value.height <= 1) return value.cells;
  return new GridRefused(new FormulaError("#VALUE!", `${value.height} rows and ${value.width} columns where one value is expected: pick a column first (CHOOSECOLS)`));
}

/**
 * A function given a range at a place of one value, as Excel 365 calls it (docs/archive/silverware-formulas-lifting.md): for
 * each of its values, its results the list (`UPPER([name])`). Several such ranges must be of one size, as an
 * operator's; a branch (IF's `value_if_true`…) a range of that size taken place by place, anything else as it is. A
 * range of one cell is that cell's value: nothing lifted. An error at a place is that place's result.
 */
function lifted(args: readonly Value[], kindAt: (at: number) => ArgumentKind, call: (args: readonly Value[]) => Scalar): Value {
  const lifts = args.map((value, at) => kindAt(at) === "value" && isRange(value) && value.length !== 1);
  const first = lifts.indexOf(true);
  if (first < 0) return call(args);
  const size = (args[first] as readonly Scalar[]).length;
  const other = args.find((value, at) => lifts[at] && (value as readonly Scalar[]).length !== size) as readonly Scalar[] | undefined;
  if (other) return new FormulaError("#VALUE!", `the ranges are not the same size (${size} and ${other.length} cells)`);
  const placed = args.map((value, at) => lifts[at] || (kindAt(at) === "branch" && isRange(value) && value.length === size && size !== 1));
  return Array.from({ length: size }, (_, place) => call(args.map((value, at) => (placed[at] ? (value as readonly Scalar[])[place]! : value))));
}

/**
 * An operator on ranges works cell by cell, as in spreadsheets: a range and a
 * value give a range ("**" & [name]), two ranges of the same size the range of
 * their pairs ([qty] * [price]). A function takes it on (TEXTJOIN, SUM); a
 * cell's result is one value, so a range left there is #VALUE!. A range of one
 * cell (A1) is that cell's value.
 */
function cellByCell(operands: readonly Value[], f: (values: Scalar[]) => Scalar): Value {
  const ranges = operands.filter((v): v is readonly Scalar[] => isRange(v) && v.length !== 1);
  if (ranges.length === 0) return f(operands.map(single));
  const size = ranges[0]!.length;
  const other = ranges.find((r) => r.length !== size);
  if (other) return new FormulaError("#VALUE!", `the ranges are not the same size (${size} and ${other.length} cells)`);
  return Array.from({ length: size }, (_, at) => f(operands.map((v) => (isRange(v) && v.length !== 1 ? v[at]! : single(v)))));
}

const COMPARISONS: Readonly<Record<string, (order: number) => boolean>> = {
  "=": (o) => o === 0,
  "<>": (o) => o !== 0,
  "<": (o) => o < 0,
  ">": (o) => o > 0,
  "<=": (o) => o <= 0,
  ">=": (o) => o >= 0,
};

/**
 * The table with every formula cell showing its current result. Returns the
 * same table when all results are up to date. Formulas in the header row are
 * left alone: a header is a column's name.
 */
/**
 * How the calculated table itself is read, where its rows are not a markdown table's (another plugin's rows: a
 * database's items): whether the numbers its formulas write as text (a list's values, a written result) take a decimal
 * comma, said rather than guessed from its cells (a text holding `1,5` would tip a guess); `totalRows: false` where it
 * has no total rows (a row reading its own column whole, `[#Data]`, is then no total row).
 */
export type OwnReading = { readonly decimalComma?: boolean; readonly totalRows?: false };

/** What a table's formulas are calculated with: its cells as the formulas read them, the other tables, its own name and reading */
export type Calculation = { readonly cells: FormulaCells; readonly tables?: TableSource; readonly name?: string; readonly own?: OwnReading };

/** The calculated table's own sheet in a book */
const ownSheet = (table: TableModel, book: Book, { name, own }: Calculation) => new Sheet(table, book, undefined, name, undefined, undefined, own);

export function recalculate(table: TableModel, calculation: Calculation): TableModel {
  const { cells, tables } = calculation;
  if (!hasFormulas(cells, table)) return table;
  const book = new Book(cells, tables);
  const sheet = ownSheet(table, book, calculation);
  let result = table;
  table.rows.forEach((row, r) => {
    row.cells.forEach((cell, c) => {
      const stored = cells.formulaOf(cell);
      // A result kept as it is written (a link to a page not read)
      if (!stored || (book.notRead(stored.formula) && stored.value.trim() !== "")) return;
      // Up to date when the result written is the one calculated: the cell stays as it is
      // (An error written so that it is no hashtag: one written before as `#REF!` is out of date)
      const text = resultContent(sheet.text(r, c, stored.formula));
      if (text === stored.value) return;
      result = withCellAt(result, r + 1, c, cells.formulaCell(text, stored.formula, cell));
    });
  });
  return result;
}

// The table a formula calculated in none is in: no rows, no columns
const NO_TABLE: TableModel = { columns: [], rows: [], attributes: NO_ATTRIBUTES };

/**
 * A formula calculated in no table (the Space Lua API's): its value, a range
 * as its values. What it refers to by a table's name (`prices!B2`,
 * `prices![qty]`, `prices!vat`, `[[Page]]prices!B2`) is found as from a cell;
 * a table of its own it has none, so A1, [qty] or [@qty] alone are #REF!
 */
export function evaluateFormula(formula: string, { cells, tables }: Calculation): Value {
  return new Sheet(NO_TABLE, new Book(cells, tables)).standalone(formula);
}

/**
 * Whether a formula's result is a list however many values it holds: a range
 * written as one (`B1:B1`, `[qty]`, `[@[a]:[b]]`) or an operator over one. A
 * cell is a one-cell list too, and a column of one row as well: only the
 * formula tells them apart. A name is a cell's or a row's: not told here.
 */
export function givesList(formula: string): boolean {
  const tree = parse(formula);
  return !isError(tree) && listNode(tree);
}

function listNode(node: Node): boolean {
  switch (node.kind) {
    case "area":
      return node.range;
    case "column":
      return !node.thisRow || node.last !== undefined;
    case "data":
      return true;
    case "call": {
      // A function taking grids gives one (FILTER, SORT…), one of one value given a list there gives a list (lifted)
      const f = functionNamed(node.name);
      if (!f) return false;
      return takesGrids(f) || node.args.some((arg, at) => argumentKind(f, at, node.args.length) === "value" && listNode(arg));
    }
    case "unary":
      return listNode(node.arg);
    case "binary":
      return listNode(node.left) || listNode(node.right);
    default:
      return false;
  }
}

/**
 * A formula of one row calculated for each body row of a table, as if in
 * none of its cells (`[@column]` that row's): a pivot's groups and its
 * condition, read row by row
 */
export function rowValues(table: TableModel, formula: string, calculation: Calculation): Scalar[] {
  const tree = parse(formula);
  const sheet = ownSheet(table, new Book(calculation.cells, calculation.tables), calculation);
  return table.rows.map((_, row) => (isError(tree) ? tree : sheet.atRow(tree, row)));
}

/** A formula calculated over a table as a whole, one value (`[qty]` all its rows): a pivot's value of a group's rows */
export function tableValue(table: TableModel, formula: string, calculation: Calculation): Scalar {
  const tree = parse(formula);
  return isError(tree) ? tree : ownSheet(table, new Book(calculation.cells, calculation.tables), calculation).atRow(tree, 0);
}

/**
 * The whole result of a body cell's formula (row of the markdown, header 0),
 * a grid as it is: what a cell showing #SPILL! holds (Show result); a cell
 * without a formula is undefined
 */
export function cellWholeResult(table: TableModel, row: number, column: number, calculation: Calculation): Result | undefined {
  const cell = row > 0 ? table.rows[row - 1]?.cells[column] : undefined;
  const stored = cell && calculation.cells.formulaOf(cell);
  if (!stored) return undefined;
  return ownSheet(table, new Book(calculation.cells, calculation.tables), calculation).wholeResult(row - 1, column, stored.formula);
}

/**
 * A formula calculated as a view of `table` (a view's dialog, its preview, its
 * Out of date): a grid (one value a cell, a list a column), or why it cannot
 * be (its own cells read: #CYCLE!). Undefined where it reads a page formulas
 * may not read.
 */
export function viewResult(table: TableModel, { cells, tables, name }: Calculation, formula: string): Grid | FormulaError | undefined {
  return new Book(cells, tables).viewResult(table, undefined, name, formula);
}

/**
 * A formula calculated in none of a table's cells but with the table as its
 * own (`[status]` its column, its own name its own: a choice list's formula,
 * which no cell holds, so reading its table is no cycle): its values as cells
 * show them, in the result's order (one value one, a list or a grid of one
 * column its values): a plain cell's text as written, a number calculated as
 * the table writes numbers (its decimal comma); an error among them left out
 * (it is no value to pick). Or why there are none (a grid of several columns
 * too). Undefined where it reads a page or a source not read: no values to
 * give yet.
 */
export function listResult(table: TableModel, calculation: Calculation, formula: string): readonly string[] | FormulaError | undefined {
  const written = withEqualsOf(formula);
  const book = new Book(calculation.cells, calculation.tables, true);
  if (book.notRead(written)) return undefined;
  const own = ownSheet(table, book, calculation);
  const result = own.whole(written);
  if (isError(result)) return result;
  const grid = asGrid(result);
  if (grid.width > 1) return new FormulaError("#VALUE!", `the result has ${grid.width} columns: pick one (@users[name], CHOOSECOLS(…, 1))`);
  return grid.cells.flatMap((value) => {
    // (An error, calculated or written in a cell as one: `\#REF!`)
    if (isError(value) || (typeof value === "string" && errorCodeIn(value))) return [];
    const text = scalarText(value);
    return [typeof value === "number" && own.decimalComma ? text.replace(".", ",") : text];
  });
}

/** A view's result as its table's body: a grid (one value a cell, a list a column), an error as it is, none of no columns #CALC! */
export function viewGrid(result: Result): Grid | FormulaError {
  if (isError(result)) return result;
  const grid = asGrid(result);
  return grid.width === 0 ? new FormulaError("#CALC!", "the result has no columns") : grid;
}

/**
 * A table calculated from others (`cells.calculated`: a view, a pivot) as
 * calculated now and written as its module writes it, or why it cannot be (an
 * error: written as it was); `before` the table before an edit of it.
 * Undefined where it is no calculated table, or reads a page formulas may not
 * read (it keeps what it shows).
 */
export function calculatedNow(table: TableModel, { cells, tables, name }: Calculation, before?: TableModel): TableModel | FormulaError | undefined {
  const by = cells.calculated?.(table);
  return by && new Book(cells, tables).calculated(table, undefined, name, by, before);
}

/** A value as a cell shows it: an error by its code */
export function scalarText(value: Scalar): string {
  if (isError(value)) return value.code;
  return toText(value) as string;
}

/**
 * Every formula cell's result as a value, not as the text a cell writes: "row,column" (rows of the markdown, header
 * 0) → its value (an error with its code and why). What another plugin keeping its rows its own way shows, of a type
 * of its own (a number as a number, a logical value as one), where `recalculate` writes a markdown table's cells.
 */
export function formulaResults(table: TableModel, calculation: Calculation): Map<string, Scalar> {
  const results = new Map<string, Scalar>();
  const { cells } = calculation;
  if (!hasFormulas(cells, table)) return results;
  const sheet = ownSheet(table, new Book(cells, calculation.tables), calculation);
  table.rows.forEach((row, r) => {
    row.cells.forEach((cell, c) => {
      const stored = cells.formulaOf(cell);
      if (stored) results.set(`${r + 1},${c}`, sheet.result(r, c, stored.formula));
    });
  });
  return results;
}

/** The errors formula cells show: "row,column" (rows of the markdown, header 0) → the error, its code and why */
export function formulaErrors(table: TableModel, calculation: Calculation): Map<string, FormulaError> {
  const errors = new Map<string, FormulaError>();
  for (const [at, result] of formulaResults(table, calculation)) if (isError(result)) errors.set(at, result);
  return errors;
}
