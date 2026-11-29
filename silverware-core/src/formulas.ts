// Silverware Core's formulas (docs/silverware-core.md, *Services* G): the engine of Silverware Table's and Database's
// formulas, one per window, so a function defined once is every plugin's and its values' classes (`FormulaError`,
// `TimeValue`, `Grid`) are told alike by each. Built into `silverware-core-formulas.js` beside the core's bundle, loaded
// only by a plugin importing it (`silverware-core/formulas`): a space with neither plugin loads none of it. Its
// definitions (the user's functions and sources) are the core's main file's; this file reads them. The second public
// module of the core, beside api.ts: every export carries `@since X.Y` (scripts/coreneeds.test.ts).

/**
 * The formulas' API (formulas/index.ts)
 * @since 1.0
 */
export {
  type AnyFunction,
  type Area,
  areaText,
  argumentKind,
  type ArgumentKind,
  argumentSpan,
  asGrid,
  autofixFormula,
  type CalculatedBy,
  calculatedFormula,
  calculatedNow,
  type CalculatedRead,
  type Calculation,
  callsCustomFunctions,
  callsPureFunctionsOnly,
  cellName,
  type CellNameAt,
  cellNamesOf,
  cellResult,
  cellsByName,
  cellWholeResult,
  choiceText,
  type ColumnChoice,
  columnChoicesOf,
  columnIdText,
  columnLetters,
  columnRangeText,
  columnRefText,
  cycleFixed,
  ERROR_CODES,
  type ErrorCode,
  errorCodeIn,
  evaluateFormula,
  filledFormula,
  findFunctions,
  type Fixed,
  followFormula,
  type Following,
  followOwnFormula,
  followTable,
  forFormulas,
  type FormulaCells,
  type FormulaChoice,
  formulaChoices,
  type FormulaChoices,
  formulaCount,
  FormulaError,
  formulaErrors,
  type FormulaFix,
  type FormulaFunction,
  formulaHelp,
  type FormulaHelp,
  type FormulaNode,
  formulaPages,
  formulaResults,
  formulasAfterEdit,
  formulaSources,
  formulaTableNames,
  FUNCTION_CATEGORIES,
  type FunctionCategory,
  functionHelp,
  functionNamed,
  givesList,
  Grid,
  hasFormulas,
  type IndexMap,
  type HeldFormulas,
  isCustomFunction,
  isErrorText,
  isFormulaInput,
  listResult,
  type NamedCell,
  type NamedReference,
  namedReferences,
  nameTyped,
  needsOperator,
  type OwnReading,
  parseClock,
  parseDate,
  parseFormula,
  PLAIN_CELLS,
  type PointedSpan,
  qualifyCellNames,
  recalculate,
  REF_ERROR,
  type Reference,
  REFERENCE_HELP,
  referencedColumn,
  referencedColumnId,
  references,
  referenceSlot,
  referredPages,
  referredSources,
  referredTableNames,
  type Result,
  resultContent,
  type RowName,
  rowsByName,
  rowValues,
  type Scalar,
  scalarText,
  shiftReferences,
  sourceChoices,
  type SourceRef,
  type StoredFormula,
  type TableRef,
  type TableSource,
  tablesWritten,
  tableValue,
  takesGrids,
  type Token,
  tokenize,
  totalRows,
  toUnit,
  type Unit,
  type Value,
  viewGrid,
  viewResult,
  withAreasWritten,
  withCalculatedCells,
  withColumnKeys,
  withEquals,
  withoutFormulas,
  type WrittenArea,
  writtenArea,
} from "./formulas/index.ts";

/**
 * Dates and times as formulas read and write them
 * @since 1.0
 */
export { addUnits, type DateTime, formatDate, now } from "./formulas/dates.ts";

/**
 * A time of day, and what a value is
 * @since 1.0
 */
export { DAY_SECONDS, formatClock, isError, isRange, single, TimeValue } from "./formulas/values.ts";

/**
 * A number as Space Lua writes it
 * @since 1.0
 */
export { formatLuaNumber } from "./formulas/format.ts";

/**
 * The formulas of a page and their tables
 * @since 1.0
 */
export { addAffected, affectedBy, type Elsewhere, isAffected, type NamedPageTable, ownNameChoices, pageNameChoices, pageTables, referredBy } from "./formulas/page.ts";

/**
 * Custom functions defined from Space Lua (`silverware.formulas.defineFunctions`, read from the core's main file as this
 * file loads): told as they are, counted
 * @since 1.0
 */
export { functionsVersion, onFunctionsDefined } from "./formulas/given.ts";
