// Silverware Core's formulas (docs/silverware-core.md, *Services* G): the engine of Silverware Table's and Database's
// formulas, one per window, so a function defined once is every plugin's and its values' classes (`FormulaError`,
// `TimeValue`, `Grid`) are told alike by each. Built into `silverware-core-formulas.js` beside the core's bundle, loaded
// only by a plugin importing it (`silverware-core/formulas`): a space with neither plugin loads none of it. Its
// definitions (the user's functions and sources) are the core's main file's; this file reads them. The second public
// module of the core, beside api.ts: every export carries `@since X.Y` (scripts/coreneeds.test.ts).
//
// Its names in nine groups, each a heading below: what a formula's values are, dates and times, a formula as text, its
// syntax, references written, references transformed, calculation, editing help, functions. What one plugin alone does
// with formulas (Silverware Table's page of tables and calculated columns) is that plugin's, built on these.

/**
 * Values: what a formula gives and reads (a value, a list, a grid; an error is a value), and a value as text
 * @since 1.0
 */
export { asGrid, type ErrorCode, FormulaError, Grid, isError, isRange, type Result, type Scalar, single, TimeValue, type Value } from "./formulas/values.ts";
/** @since 1.0 */
export { scalarText } from "./formulas/evaluate.ts";
/** @since 1.0 */
export { formatLuaNumber } from "./formulas/format.ts";

/**
 * Dates and times as formulas read and write them (ISO text, times of day)
 * @since 1.0
 */
export { addUnits, type DateTime, formatDate, now, parseDate, toUnit, type Unit } from "./formulas/dates.ts";
/** @since 1.0 */
export { DAY_SECONDS, formatClock, parseClock } from "./formulas/values.ts";

/**
 * A formula as text: in a cell (its result written, an error escaped), in a field (written without its "="), whether it
 * reads as one (`validateFormula`)
 * @since 1.0
 */
export { cellResult, errorCodeIn, isErrorText, isFormulaInput, resultContent, validateFormula, withEquals } from "./formulas/cell.ts";
/** @since 1.0 */
export { REF_ERROR } from "./formulas/tokens.ts";

/**
 * Syntax: a formula read (its tree, its tokens, its references) and what it reads besides its own table (`formulaReads`)
 * @since 1.0
 */
export { type Node as FormulaNode, parse as parseFormula } from "./formulas/parser.ts";
/** @since 1.0 */
export { type Token, tokenize } from "./formulas/tokens.ts";
/** @since 1.0 */
export { formulaReads, type Reference, references, type SourceRef, type TableRef } from "./formulas/references.ts";

/**
 * References written: A1 notation, columns by their keys, areas
 * @since 1.0
 */
export { type Area, areaText, cellName, columnIdText, columnLetters, columnRangeText, columnRefText, type Fixed, referencedColumn, withColumnKeys } from "./formulas/references.ts";
/** @since 1.0 */
export { withAreasWritten, type WrittenArea, writtenArea } from "./formulas/frame.ts";

/**
 * References transformed: followed through a table's edit, filled elsewhere (AutoFill), fixed with $ (F4), a formula's
 * text fixed and its names qualified as it is saved
 * @since 1.0
 */
export { filledFormula, followFormula, followOwnFormula, followOwnTable, followTable, type Following } from "./formulas/edits.ts";
/** @since 1.0 */
export { cycleFixed } from "./formulas/help.ts";
/** @since 1.0 */
export { autofixFormula, type FormulaFix, qualifyCellNames } from "./formulas/autofix.ts";

/**
 * Calculation: how a plugin's cells hold formulas and names (`FormulaCells`), what else a formula reads (`TableSource`),
 * a table's formulas calculated, a formula's result, what a table's formulas read besides it (`tableReads`)
 * @since 1.0
 */
export {
  type CalculatedBy,
  type CalculatedRead,
  cellsByName,
  type FormulaCells,
  formulaCount,
  type HeldFormulas,
  PLAIN_CELLS,
  rowsByName,
  type StoredFormula,
} from "./formulas/cell.ts";
/** @since 1.0 */
export {
  type Calculation,
  calculatedNow,
  cellWholeResult,
  evaluateFormula,
  formulaErrors,
  formulaResults,
  givesList,
  listResult,
  type NamedCell,
  type OwnReading,
  recalculate,
  rowValues,
  tableValue,
  type TableSource,
  totalRows,
  viewGrid,
  viewResult,
} from "./formulas/evaluate.ts";
/** @since 1.0 */
export { tableReads } from "./formulas/references.ts";

/**
 * Editing help: the names offered as one is typed (`fieldCompletion` for a field), the function the caret is in, where
 * a reference pointed at in a table goes
 * @since 1.0
 */
export {
  choiceText,
  type ColumnChoice,
  columnChoicesOf,
  fieldCompletion,
  type FormulaChoice,
  type FormulaChoices,
  formulaChoices,
  type FormulaHelp,
  formulaHelp,
  functionHelp,
  nameTyped,
  needsOperator,
  type PointedSpan,
  referenceSlot,
  sourceChoices,
} from "./formulas/help.ts";

/**
 * Functions: built in and the user's (defined from Space Lua, `silverware.formulas.defineFunctions`, read from the
 * core's main file as this file loads: told as they are, counted), found, their categories, what their arguments take
 * @since 1.0
 */
export { type AnyFunction, argumentKind, type ArgumentKind, FUNCTION_CATEGORIES, type FunctionCategory, takesGrids } from "./formulas/function.ts";
/** @since 1.0 */
export { findFunctions } from "./formulas/help.ts";
/** @since 1.0 */
export { functionNamed, isCustomFunction } from "./formulas/registry.ts";
/** @since 1.0 */
export { functionsVersion, onFunctionsDefined } from "./formulas/given.ts";

