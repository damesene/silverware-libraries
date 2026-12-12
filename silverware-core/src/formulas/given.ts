// The custom functions Space Lua defines, read by the engine from the core's main file (src/definitions.ts) as this file
// loads and as they come: `silverware.formulas.defineFunctions`, Silverware Table's alias too. Loaded once per window (the
// formulas' file), so a function defined once is every plugin's.
import { readFunctions } from "silverware-core";
import { customFunctions } from "./custom.ts";
import { customFunctionsAnew, customFunctionsDone, defineCustomFunctions } from "./registry.ts";

const listeners = new Set<() => void>();
// (Counted, so what keeps calculated values tells those of functions defined before)
let version = 0;

/** How many times custom functions were defined: what was calculated at another count may give other values now */
export const functionsVersion = (): number => version;

/** Told each time custom functions are defined (a table checked again, its results out of date); gives a way to stop */
export function onFunctionsDefined(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function defined(): void {
  version++;
  for (const listener of listeners) listener();
}

readFunctions({
  define(definitions) {
    const { functions, problems } = customFunctions(definitions);
    defineCustomFunctions(functions);
    defined();
    return problems.length ? `Silverware Core: custom functions not defined: ${problems.join("; ")}.` : undefined;
  },
  anew: customFunctionsAnew,
  // (Those of before not defined again taken off: what was calculated with them is out of date)
  done: () => {
    if (customFunctionsDone()) defined();
  },
});
