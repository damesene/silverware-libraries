// The formats domain's API for the rest of Silverware Toolbar: which formats
// exist (built-in and custom), and the engines applying them.
export { blockFormatOf, canTurn, turnInto } from "./block.ts";
export { canCodeBlock, inCodeBlock, toggleCodeBlock } from "./codeblock.ts";
export { formatsOf } from "./custom.ts";
export type { Format } from "./format.ts";
export { HELPERS } from "./helpers.ts";
export { canClear, canFormat, clear, isOn, plainText, toggle } from "./inline.ts";
export { asWord, keptCaret } from "./word.ts";
export { BUILT_IN_PROBLEMS, customFormatsAnew, customFormatsDone, defineCustomFormats, formatById, formatsIn, resetCustomFormats } from "./registry.ts";
