// What Space Lua defines with Silverware Database (its API page: `defineViews`, `defineTypes`, `defineConverters`,
// before `init`, as Space Lua loads): the registries the places draw by, built-in and the user's. Read as every
// plugin's `define…` reads (shared/definitions.ts: one, a list, a module, a function given the helpers), each checked
// here; the binding (index.ts) says what follows a change: the places drawn again, a type's failure told.
import { definitionsOf, LoadDefinitions } from "../../../../shared/definitions.ts";
import { isRecord } from "../../../../shared/objects.ts";
import { type ConverterDefinition, ConverterRegistry, validateConverter } from "../../core/converter.ts";
import type { Named } from "../../core/registry.ts";
import type { ViewDefinition } from "../../core/view.ts";
import { validateView, ViewRegistry } from "../../core/views.ts";
import { guardedType, TYPE_HELPERS, validateType } from "../../domain/types/custom.ts";
import { TypeRegistry } from "../../domain/types/registry.ts";
import type { PropertyType } from "../../domain/types/type.ts";
import { viewKit } from "../../views/kit.ts";
import { VERSION } from "../../version.ts";
import { BUILT_IN_VIEWS } from "../../views/builtin/index.ts";
import { BUILT_IN_CONVERTERS } from "../../converters/builtin/index.ts";
import { CONVERTER_HELPERS } from "../../converters/helpers.ts";

// What follows a change of the definitions, the binding's (`followDefinitions`): the places drawn again, a custom type's
// failure told
const follows = { redraw: (): void => undefined, tell: (_problem: string): void => undefined };

/** What follows a change of the definitions: `redraw` the places, `tell` a custom type's failure (once each) */
export function followDefinitions(given: typeof follows): void {
  Object.assign(follows, given);
}

// The registries, defined into as Space Lua loads (before `init`: the API page has priority 50)
export const views = new ViewRegistry(BUILT_IN_VIEWS);
export const types = new TypeRegistry();
export const converters = new ConverterRegistry(BUILT_IN_CONVERTERS);
// The user's views, types and converters by name over the loads of Space Lua (shared/definitions.ts: those of the load
// before kept until it gives them again or ends, calls in one load adding up, one defined again the last), each kind put
// into its registry as it changes, the places drawn again for views and types
const customViews = new LoadDefinitions<ViewDefinition>({
  key: (view) => view.name,
  changed: () => {
    views.define(customViews.values());
    follows.redraw();
  },
});
const customTypes = new LoadDefinitions<PropertyType>({
  key: (type) => type.name,
  changed: () => {
    types.define(customTypes.values());
    follows.redraw();
  },
});
const customConverters = new LoadDefinitions<ConverterDefinition>({ key: (converter) => converter.name, changed: () => converters.define(customConverters.values()) });
// A failure of a custom type told once per page load (a view asks a type for every value it shows)
const typeFailures = new Set<string>();

/** Space Lua loads (again): the definitions of before kept until this load gives them again or ends (none goes while the scripts run) */
export function resetDefinitions(): void {
  customViews.anew();
  customTypes.anew();
  customConverters.anew();
  typeFailures.clear();
}

/** Space Lua has loaded (the API page's block at -900): the definitions of before it did not give again taken off */
export function definitionsDone(): void {
  customViews.done();
  customTypes.done();
  customConverters.done();
}

// What a view's module is given: Preact and the built-in views' parts (views/kit.ts)
const VIEW_KIT = viewKit(VERSION);

/**
 * The user's views (a JS module's function giving a list, given the kit); what cannot be a view said, the others
 * defined. A list given as it is defines none: without the kit a view has no Preact to draw with
 */
export function defineViews(definitions: unknown): string | undefined {
  const given = isRecord(definitions) && "default" in definitions ? definitions.default : definitions;
  if (typeof given !== "function") return `Silverware Database: views are given by a function, export default (HELPERS) => [ … ]: see "Your own views" in Silverware Database's page`;
  const problems: string[] = [];
  const list = definitionsOf(given, problems, VIEW_KIT);
  problems.push(...keepDefined(list as ViewDefinition[], customViews, validateView, "view"));
  return problems.length ? `Silverware Database: ${problems.join("; ")}` : undefined;
}

/** The user's converters (a JS module's: a list, or a function giving one); what cannot be a converter said, the others defined */
export function defineConverters(definitions: unknown): string | undefined {
  const problems: string[] = [];
  const list = definitionsOf(definitions, problems, CONVERTER_HELPERS);
  problems.push(...keepDefined(list as ConverterDefinition[], customConverters, validateConverter, "converter"));
  return problems.length ? `Silverware Database: ${problems.join("; ")}` : undefined;
}

/**
 * A call's definitions kept by name (one defined again, in this call or an earlier one: the last); what cannot be one,
 * and one defined twice in this call, said once
 */
function keepDefined<T extends Named>(list: readonly T[], kept: LoadDefinitions<T>, validate: (one: T) => string | undefined, kind: string): string[] {
  const problems: string[] = [];
  const named = new Set<string>();
  const valid: T[] = [];
  for (const one of list) {
    const problem = validate(one);
    if (problem) {
      problems.push(problem);
      continue;
    }
    if (named.has(one.name)) problems.push(`the ${kind} "${one.name}" is defined twice: the last kept`);
    named.add(one.name);
    valid.push(one);
  }
  kept.define(valid);
  return problems;
}

/** The user's property types (a JS module's: a list, or a function giving one) */
export function defineTypes(definitions: unknown): string | undefined {
  const problems: string[] = [];
  const list = definitionsOf(definitions, problems, TYPE_HELPERS);
  const named = new Set<string>();
  const valid: PropertyType[] = [];
  for (const one of list as PropertyType[]) {
    const wrong = validateType(one);
    if (wrong) {
      problems.push(wrong);
      continue;
    }
    if (named.has(one.name)) problems.push(`the type "${one.name}" is defined twice: the last kept`);
    named.add(one.name);
    // (Guarded: a method that throws or answers wrong breaks nothing, told once per method)
    valid.push(guardedType(one, tellTypeFailure));
  }
  customTypes.define(valid);
  return problems.length ? `Silverware Database: ${problems.join("; ")}` : undefined;
}

function tellTypeFailure(problem: string): void {
  if (typeFailures.has(problem)) return;
  typeFailures.add(problem);
  follows.tell(problem);
}
