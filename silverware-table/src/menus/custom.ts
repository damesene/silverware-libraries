// Custom menu entries (`silverware.table.defineMenuEntries`): the user's or
// another plugin's, each a name and its `lineMenu(context, menu)` giving
// groups of entries for a row's or a column's menu, as a module's lineMenu
// does (Feature.lineMenu; `menu` the same builder, its slots and entries).
// Checked as they are defined (a list, or a module whose default export is
// one); what a lineMenu gives is checked as it is called (the customMenus
// module). The calls of one load of Space Lua add up (a plugin's and the
// user's alike), a name given again replacing its definition; a load of
// Space Lua anew starts them over, those of before kept until its first call.
import type { LineMenuBuilder, LineMenuGroup } from "../core/feature.ts";
import type { TableData } from "../tabledata.ts";
import { isObject } from "../../../shared/objects.ts";
import { definitionsOf, LoadDefinitions } from "../../../shared/definitions.ts";

/** What a definition's entries are for: the menu's line and its table, as data */
export type MenuEntriesContext = {
  readonly axis: "row" | "column";
  // The line of the menu: a row's place in the markdown (the header 0, so table.rows[at - 1]), or a column's (0 first)
  readonly at: number;
  // The lines its actions act on: the lines selected whole that hold it, else it alone
  readonly lines: readonly number[];
  // The page shown, the table's
  readonly page: string;
  readonly table: TableData;
};

export type MenuEntriesDefinition = {
  readonly name: string;
  readonly lineMenu: (context: MenuEntriesContext, menu: LineMenuBuilder) => readonly LineMenuGroup[];
};

const NAME_RE = /^[a-z][a-z0-9_-]*$/i;

/** Why a definition is none; undefined: it is one */
function validateDefinition(d: unknown): string | undefined {
  if (!isObject(d)) return "is no definition (an object with a name and a lineMenu)";
  if (typeof d.name !== "string" || !NAME_RE.test(d.name)) return "has no name (letters, digits, - and _, starting with a letter)";
  if (typeof d.lineMenu !== "function") return `${d.name}: has no lineMenu(context, menu)`;
  return undefined;
}

/** The definitions given (shared/definitions.ts: one, a list, a module, a function), checked: those that are ones, and what is wrong with the others */
export function customMenuEntries(definitions: unknown): { readonly list: MenuEntriesDefinition[]; readonly problems: string[] } {
  const out: MenuEntriesDefinition[] = [];
  const problems: string[] = [];
  for (const d of definitionsOf(definitions, problems)) {
    const problem = validateDefinition(d);
    if (problem) problems.push(problem);
    else out.push(d as MenuEntriesDefinition);
  }
  return { list: out, problems };
}

// The definitions over the loads of Space Lua (shared/definitions.ts: those of the load before kept until it gives them
// again or ends, calls in one load adding up)
const custom = new LoadDefinitions<MenuEntriesDefinition>({ key: (d) => d.name });

/** The definitions added (a name given again replaces its definition) */
export function defineCustomMenuEntries(list: readonly MenuEntriesDefinition[]): void {
  custom.define(list);
}

/** Space Lua is loaded again: the definitions of before kept until this load gives them again or ends */
export function customMenuEntriesAnew(): void {
  custom.anew();
}

/** Space Lua has loaded: the definitions of before it did not give again taken off; whether there were any */
export function customMenuEntriesDone(): boolean {
  return custom.done();
}

/** Forgets every definition (tests) */
export function clearCustomMenuEntries(): void {
  custom.clear();
}

/** The definitions, as they were added */
export function menuEntriesDefinitions(): readonly MenuEntriesDefinition[] {
  return custom.values();
}
