// Conditional formatting's domain, its API for the rest of Silverware Table:
// rules (rule.ts), the definitions there are (registry.ts, custom.ts), their
// evaluation (evaluate.ts), styles as the core's looks (style.ts). Pure.
export type { Color, ExcelLook, ExcelTest, ParamSpec, ParamSpecs, Params, Style } from "./api.ts";
export { evaluateRules, type Placed, type RuleCells } from "./evaluate.ts";
export { isPaletteName, PALETTE_NAMES } from "./helpers.ts";
export { readParams, storedParams } from "./params.ts";
export {
  allConditions,
  allFormats,
  BUILT_IN_PROBLEMS,
  clearCustomDefinitions,
  conditionNamed,
  customDefinitionsAnew,
  customDefinitionsDone,
  defineCustomConditions,
  defineCustomFormats,
  definitionsVersion,
  formatNamed,
} from "./registry.ts";
export { checkedConditions, checkedFormats } from "./custom.ts";
export { inOrder, isUnread, numbered, type Ref, type Rule, type RuleScope, rulesOf, rulesText, type StoredRule } from "./rule.ts";
export { cellOf, scopeOf } from "./scope.ts";
export { sampleOf } from "./sample.ts";
export { styleLook } from "./style.ts";

/**
 * What the conditional formatting module offers other modules (ModelHost.offered("conditions")): a table's rules
 * in their order, each with the cells it applies to (the markdown's body rows, first to last, and columns), pinned
 * rows and columns left out; rules that do not read, and those whose row is gone, left out
 */
export type ConditionsOffer = {
  readonly ranges: (table: import("../../../shared/table/model.ts").TableModel) => readonly { readonly rule: import("./rule.ts").Rule; readonly rows: readonly [number, number]; readonly columns: readonly [number, number] }[];
};
