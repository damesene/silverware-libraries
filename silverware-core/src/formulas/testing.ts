// The formulas' internals a test needs (`silverware-core/formulas/testing`), an entry beside `silverware-core/formulas`
// for unit tests alone: the built-in functions as a table of them (a test checks each one's row on Silverware Table's
// library page, its Excel name), the custom functions defined and cleared without Space Lua, and the conversions the
// functions use. No plugin's bundle imports it (scripts/coreexternal.mjs refuses it; scripts/coreneeds.test.ts lets
// tests alone name it), so nothing here is the formulas' API; its exports carry `@since` as the API's do.

/**
 * The built-in functions by their names
 * @since 1.0
 */
export { BUILT_IN_FUNCTIONS } from "./builtin/index.ts";

/**
 * Custom functions defined, read from what a script gives and cleared, as the core's API page does from Space Lua
 * @since 1.0
 */
export { clearCustomFunctions, customFunctionsAnew, customFunctionsDone, defineCustomFunctions, functionNames } from "./registry.ts";
/** @since 1.0 */
export { customFunctions, HELPERS } from "./custom.ts";

/**
 * A value converted as the functions convert their arguments
 * @since 1.0
 */
export { asValue, cellValue, toNumber, toText } from "./values.ts";
