// What a plugin's `define…` of its Space Lua API (docs/silverware-core-extensions.md) reads alike of what it is
// given, and how it says what it did not define. Pure. Each plugin's reader checks its own kind of definition.
import { isRecord, listOf } from "./objects.ts";
import { errorText } from "./errors.ts";

/**
 * The definitions given as a flat list, the one shape every `define…` takes: a definition, a list of them (a Lua table's
 * items under 1, 2, … too), a JS module of the space (its `default`), or a function given the plugin's `helpers` that
 * returns them; what is wrong with what was given told in `problems` (each plugin then checks each definition itself)
 */
export function definitionsOf<H>(value: unknown, problems: string[], helpers?: H): unknown[] {
  if (value === undefined || value === null) {
    problems.push("nothing was given to define");
    return [];
  }
  if (isRecord(value) && "default" in value) return definitionsOf(value.default, problems, helpers);
  if (typeof value === "function") {
    try {
      return definitionsOf((value as (helpers: H | undefined) => unknown)(helpers), problems, helpers);
    } catch (e) {
      problems.push(`the definitions failed: ${errorText(e)}`);
      return [];
    }
  }
  const list = listOf(value);
  // (An empty object is one definition, its check saying what it lacks, not an empty list defining nothing quietly)
  if (list && (Array.isArray(value) || list.length)) return list.flatMap((item) => definitionsOf(item, problems, helpers));
  return [value];
}

/**
 * What a `define…` gives its API page to show as a notification (an error there would stop the rest of the user's
 * script): the custom `what` not defined and why, those defined again; none where all is well
 */
export function definedReport(title: string, what: string, problems: readonly string[], again: readonly string[]): string | undefined {
  const lines = [
    ...(problems.length ? [`custom ${what} not defined: ${problems.join("; ")}`] : []),
    ...(again.length ? [`custom ${what} defined again (the last definition counts): ${again.join(", ")}`] : []),
  ];
  return lines.length ? `${title}: ${lines.join(". ")}` : undefined;
}

/**
 * One kind of a plugin's definitions over the loads of Space Lua, the rule every `define…` keeps (Silverware Assets'
 * first; each plugin had a rule of its own before): a load begins (`anew`, the API page) with those of the load before
 * kept, so nothing defined goes while the scripts run; one given again in this load replaces it (the same object: kept
 * as it is), calls in one load add up, and as the load ends (`done`, the API page's block at -900) those it did not give
 * again are taken off. `register` puts one where it is used and gives what takes it off (none: `values` read alone);
 * `changed` is told once a call or the load's end changed what there is.
 */
export class LoadDefinitions<T> {
  private now = new Map<string, { readonly one: T; readonly off: () => void }>();
  private before = new Map<string, { readonly one: T; readonly off: () => void }>();

  constructor(
    private readonly options: {
      readonly key: (one: T) => string;
      readonly register?: (one: T) => () => void;
      readonly changed?: () => void;
    },
  ) {}

  /** A load of Space Lua begins: this load's become the load before's (any left of an earlier load not ended taken off) */
  anew(): void {
    this.done();
    this.before = this.now;
    this.now = new Map();
  }

  /** Definitions given (checked already), in order: each of a name given before replacing it; the names this load had given already, as another */
  define(given: readonly T[]): string[] {
    const again: string[] = [];
    let changed = false;
    for (const one of given) {
      const key = this.options.key(one);
      const mine = this.now.get(key);
      if (mine?.one === one) continue;
      if (mine) again.push(key);
      // (Given twice in one load by two definitions: the last counts, the first taken off first, so taking off the last
      // brings back what the first replaced, not the first)
      mine?.off();
      changed = true;
      const earlier = this.before.get(key);
      if (earlier) {
        this.before.delete(key);
        if (earlier.one === one) {
          this.now.set(key, earlier);
          continue;
        }
        earlier.off();
      }
      this.now.set(key, { one, off: this.options.register?.(one) ?? (() => undefined) });
    }
    if (changed) this.options.changed?.();
    return again;
  }

  /** The load has ended: those of the load before it did not give again taken off; whether there were any */
  done(): boolean {
    if (!this.before.size) return false;
    for (const kept of this.before.values()) kept.off();
    this.before = new Map();
    this.options.changed?.();
    return true;
  }

  /** Every one there is (the load before's not given again yet among them), the load before's first, each in its order */
  values(): T[] {
    return [...this.before.values(), ...this.now.values()].map((kept) => kept.one);
  }

  /** The one of a key there is */
  get(key: string): T | undefined {
    return (this.now.get(key) ?? this.before.get(key))?.one;
  }

  /** Every one taken off at once (a test's start) */
  clear(): void {
    for (const kept of [...this.before.values(), ...this.now.values()]) kept.off();
    this.before = new Map();
    this.now = new Map();
    this.options.changed?.();
  }
}
