import type { Result, Scalar, Value } from "./values.ts";

/**
 * What a function's argument takes (docs/archive/silverware-formulas-lifting.md): `value` one value (a range given there: the
 * function called for each of its values, its result a list), `range` a range read whole (SUM's), `branch` one a
 * choosing function chooses among (IF's `value_if_true`: read as it is where what decides is one value, taken place by
 * place where it is a list)
 */
export type ArgumentKind = "value" | "range" | "branch";

/**
 * A function formulas can call: a built-in one (builtin/, where a test
 * requires its syntax and description in the Functions table of
 * silverware-core.md, the library page) or a custom one (custom.ts). `syntax` and `description` are
 * shown while typing a formula, with `category` and `example` in the
 * Functions dialog.
 */
export type FormulaFunction = {
  // The name as written in formulas, in upper case (formulas may use any case)
  readonly name: string;
  readonly syntax: string;
  readonly description: string;
  // Its group in the Functions dialog; none: Custom (a custom function's own group)
  readonly category?: FunctionCategory;
  // A formula using it, as one would write it (=ROUND([@price] * 1.21, 2))
  readonly example?: string;
  // How many arguments it takes; no maxArgs: any number
  readonly minArgs: number;
  readonly maxArgs?: number;
  // True where its result depends on the cell it is calculated in (`context`: ROW()), not on its arguments alone: a
  // part of a formula calling it is calculated in every row, never once for all (evaluate.ts, rowFree)
  readonly readsPlace?: true;
  /**
   * What its arguments take: one kind for every argument (`"range"`: SUM's), or the kind of the argument at `at` (from
   * 0) of `count` given where they differ (`(at) => (at === 0 ? "range" : "value")`); none: one value each. A function
   * of the user's declares it as a built-in one does. Read through `argumentKind`
   */
  readonly argument?: ArgumentKind | ((at: number, count: number) => ArgumentKind);
  /**
   * Gets the evaluated arguments: a range or a cell reference (A1:B3, [Qty], A1)
   * is the list of its cells' values, an empty cell is null, an error is a
   * FormulaError value. Returns one value. The helpers in values.ts convert
   * arguments the way spreadsheets do and pass errors on.
   *
   * `context` is where the formula is calculated (ROW() needs it); most
   * functions leave it out. A result depends on the arguments and the context
   * only, nothing else.
   */
  readonly call: (args: readonly Value[], context: FunctionContext) => Scalar;
};

/**
 * A built-in function that takes grids and may give one (FILTER, SORT…): its
 * arguments as they are, a reference to several rows and columns (A1:C5,
 * prices![#Data]) a Grid, a column (prices![due]) a list, which `asGrid`
 * takes as a grid of one column. Any other function (a custom one too) gets a
 * grid's cells as a list. A grid it gives is a cell's result only where it is
 * one value (`cellValue`), else #SPILL!.
 */
export type GridFunction = Omit<FormulaFunction, "call"> & {
  readonly grids: true;
  readonly call: (args: readonly Result[], context: FunctionContext) => Result;
};

/** Any function formulas can call */
export type AnyFunction = FormulaFunction | GridFunction;

/** What a function's argument at `at`, of `count` given, takes (one value where it says nothing) */
export function argumentKind(f: AnyFunction, at: number, count: number): ArgumentKind {
  const { argument } = f;
  return argument === undefined ? "value" : typeof argument === "string" ? argument : argument(at, count);
}

export function takesGrids(f: AnyFunction): f is GridFunction {
  return "grids" in f && f.grids === true;
}

/** Where a formula is calculated */
export type FunctionContext = {
  // Its cell's row as A1 counts rows: 1 is the first row under the header
  readonly row: number;
  // Its cell's column: 1 is the first (A)
  readonly column: number;
};

/** The groups of functions, in the order the Functions dialog shows them, with their names */
export const FUNCTION_CATEGORIES = {
  math: "Math",
  logic: "Logic",
  text: "Text",
  date: "Date & time",
  lookup: "Lookup & table",
} as const;

export type FunctionCategory = keyof typeof FUNCTION_CATEGORIES;
