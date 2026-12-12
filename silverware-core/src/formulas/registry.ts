// Which functions formulas can call: the built-in ones (builtin/) and the
// custom ones the user defines (custom.ts), which replace a built-in one of
// their name.
import { BUILT_IN_FUNCTIONS } from "./builtin/index.ts";
import type { AnyFunction, FormulaFunction } from "./function.ts";
import { LoadDefinitions } from "../../../shared/definitions.ts";

// The custom functions by name over the loads of Space Lua (shared/definitions.ts: those of the load before kept until
// it gives them again or ends, calls in one load adding up)
const custom = new LoadDefinitions<FormulaFunction>({ key: (f) => f.name });

/** The function formulas call by this name (upper case): the custom one, else the built-in one */
export function functionNamed(name: string): AnyFunction | undefined {
  return custom.get(name) ?? BUILT_IN_FUNCTIONS[name];
}

/** Every function's name, built-in and custom */
export function functionNames(): string[] {
  return Array.from(new Set([...Object.keys(BUILT_IN_FUNCTIONS), ...custom.values().map((f) => f.name)]));
}

/** Whether formulas calling this function (upper case) call a custom one */
export function isCustomFunction(name: string): boolean {
  return custom.get(name) !== undefined;
}

/** Whether this function (upper case) is a built-in one */
export function isBuiltInFunction(name: string): boolean {
  return name in BUILT_IN_FUNCTIONS;
}

/** Custom functions, added to those this load defined (one of the same name replaced) */
export function defineCustomFunctions(functions: readonly FormulaFunction[]): void {
  custom.define(functions);
}

/**
 * Space Lua is loaded again: the scripts define the functions anew. Those of
 * before are kept until this load defines them again or ends, so formulas
 * calculated meanwhile (a write) still have them.
 */
export function customFunctionsAnew(): void {
  custom.anew();
}

/** Space Lua has loaded: the functions of before it did not define again taken off; whether there were any */
export function customFunctionsDone(): boolean {
  return custom.done();
}

/** Forgets the custom functions */
export function clearCustomFunctions(): void {
  custom.clear();
}
