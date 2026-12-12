// Which conditions and formats exist: the built-in ones (builtin/, made
// through the same checks as the user's) and the custom ones, which replace a
// built-in one of their name in its place. `version` changes with every
// definition, so what was evaluated with those before is not kept.
import type { ConditionDefinition, FormatDefinition } from "./api.ts";
import { BUILT_IN_CONDITIONS, BUILT_IN_FORMATS } from "./builtin/index.ts";
import { checkedConditions, checkedFormats } from "./custom.ts";
import { LoadDefinitions } from "../../../shared/definitions.ts";

type Known<T extends { readonly name: string }> = { readonly all: readonly T[]; readonly byName: ReadonlyMap<string, T> };

function knownOf<T extends { readonly name: string }>(builtIn: readonly T[], custom: readonly T[]): Known<T> {
  const lower = (t: T) => t.name.toLowerCase();
  const replacing = new Map(custom.map((t) => [lower(t), t]));
  const all = [...builtIn.map((t) => replacing.get(lower(t)) ?? t), ...custom.filter((t) => !builtIn.some((b) => lower(b) === lower(t)))];
  return { all, byName: new Map(all.map((t) => [lower(t), t])) };
}

// The built-in ones, made once: a built-in definition that fails its checks is a bug (a test makes them all)
const builtInConditions = checkedConditions(BUILT_IN_CONDITIONS);
const builtInFormats = checkedFormats(BUILT_IN_FORMATS);

/** What is wrong with the built-in definitions (none: a test says so) */
export const BUILT_IN_PROBLEMS: readonly string[] = [...builtInConditions.problems, ...builtInFormats.problems];

// The custom ones over the loads of Space Lua (shared/definitions.ts: those of the load before kept until it gives them
// again or ends, calls in one load adding up), by their names in lower case, and every one known with them
const customConditions = new LoadDefinitions<ConditionDefinition>({
  key: (t) => t.name.toLowerCase(),
  changed: () => {
    conditions = knownOf(builtInConditions.list, customConditions.values());
    changes++;
  },
});
const customFormats = new LoadDefinitions<FormatDefinition>({
  key: (t) => t.name.toLowerCase(),
  changed: () => {
    formats = knownOf(builtInFormats.list, customFormats.values());
    changes++;
  },
});
let conditions = knownOf(builtInConditions.list, []);
let formats = knownOf(builtInFormats.list, []);
let changes = 0;

/** Changes with every definition made: what was evaluated before may differ */
export function definitionsVersion(): number {
  return changes;
}

export const allConditions = (): readonly ConditionDefinition[] => conditions.all;
export const allFormats = (): readonly FormatDefinition[] => formats.all;
export const conditionNamed = (name: string): ConditionDefinition | undefined => conditions.byName.get(name.toLowerCase());
export const formatNamed = (name: string): FormatDefinition | undefined => formats.byName.get(name.toLowerCase());

/** Custom conditions, added to those this load defined (one of the same name replaced) */
export function defineCustomConditions(given: readonly ConditionDefinition[]): void {
  customConditions.define(given);
}

/** Custom formats, as `defineCustomConditions` */
export function defineCustomFormats(given: readonly FormatDefinition[]): void {
  customFormats.define(given);
}

/** Space Lua is loaded again: the scripts define them anew; those of before are kept until this load defines them again or ends */
export function customDefinitionsAnew(): void {
  customConditions.anew();
  customFormats.anew();
}

/** Space Lua has loaded: those of before it did not define again taken off; whether there were any */
export function customDefinitionsDone(): boolean {
  const conditionsGone = customConditions.done();
  return customFormats.done() || conditionsGone;
}

/** Forgets the custom definitions (tests) */
export function clearCustomDefinitions(): void {
  customConditions.clear();
  customFormats.clear();
  changes++;
}
