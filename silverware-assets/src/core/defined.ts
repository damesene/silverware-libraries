// What Space Lua defines with Silverware Assets (`silverware.assets.defineTypes` and `defineActions`, its API page):
// anyone's types of file and actions, the public way to extend it (docs/silverware-core-extensions.md), checked as the
// registry checks them and registered there. Made anew each load of Space Lua: a definition of the load before is kept
// while this load gives it again (the same object: kept as it is, no file drawn anew; another: it replaces the one
// before), and those not given again are taken off as the load ends (`done`), what they replaced coming back.
import type { AssetAction, AssetType } from "../../../shared/assets.ts";
import { type AssetRegistry, validateAssetAction, validateAssetType } from "./registry.ts";

type Kept<T> = { readonly one: T; readonly off: () => void };

/** The definitions given as a flat list: one, a list (a Lua table's items under 1, 2, … too), a module's `default`; what is wrong with them */
function definitionsOf(value: unknown, problems: string[]): unknown[] {
  if (value === undefined || value === null) {
    problems.push("nothing was given to define");
    return [];
  }
  if (Array.isArray(value)) return value.flatMap((item) => definitionsOf(item, problems));
  if (typeof value === "object" && "default" in value) return definitionsOf((value as { default: unknown }).default, problems);
  const entries = typeof value === "object" ? Object.entries(value) : [];
  if (entries.length && entries.every(([key], i) => key === String(i + 1))) return entries.flatMap(([, item]) => definitionsOf(item, problems));
  return [value];
}

/** One kind's definitions (types, or actions): those of this load, and of the load before until this one gives them again or ends */
class Defined<T extends { readonly name: string }> {
  private now = new Map<string, Kept<T>>();
  private before = new Map<string, Kept<T>>();

  constructor(
    private readonly register: (one: T) => () => void,
    private readonly validate: (one: unknown) => string | undefined,
    private readonly what: string,
  ) {}

  /** A load of Space Lua begins: this load's become the load before's (any left of an earlier load not ended taken off) */
  anew(): void {
    this.done();
    this.before = this.now;
    this.now = new Map();
  }

  /** The definitions given checked and registered; what is wrong with any, for a notification (the others are defined) */
  define(definitions: unknown): string | undefined {
    const problems: string[] = [];
    const again: string[] = [];
    // (The names this call defines: one given twice in it is told; one another call defined is replaced quietly, the
    // later counting, as a user's script over a viewer's type of a name means to)
    const given = new Set<string>();
    for (const one of definitionsOf(definitions, problems)) {
      const problem = this.validate(one);
      if (problem) {
        problems.push(problem);
        continue;
      }
      const definition = one as T;
      const mine = this.now.get(definition.name);
      if (given.has(definition.name) && mine?.one !== definition) again.push(definition.name);
      given.add(definition.name);
      if (mine?.one === definition) continue;
      // (Defined twice in one load by two definitions: the last counts; the first taken off before, so taking off the
      // last brings back what the first replaced, not the first)
      mine?.off();
      const earlier = this.before.get(definition.name);
      if (earlier) {
        this.before.delete(definition.name);
        if (earlier.one === definition) {
          this.now.set(definition.name, earlier);
          continue;
        }
        earlier.off();
      }
      this.now.set(definition.name, { one: definition, off: this.register(definition) });
    }
    const lines = [
      ...(problems.length ? [`${this.what} not defined: ${problems.join("; ")}`] : []),
      ...(again.length ? [`${this.what} defined again (the last definition counts): ${again.join(", ")}`] : []),
    ];
    return lines.length ? `Silverware Assets: ${lines.join(". ")}` : undefined;
  }

  /** The load has ended: those of the load before it did not give again taken off */
  done(): void {
    for (const kept of this.before.values()) kept.off();
    this.before = new Map();
  }
}

/** Space Lua's definitions of types of file and actions, registered in `registry` */
export class LuaDefinitions {
  readonly types: Defined<AssetType>;
  readonly actions: Defined<AssetAction>;

  constructor(registry: AssetRegistry) {
    this.types = new Defined<AssetType>((type) => registry.types.register(type), validateAssetType, "types of file");
    this.actions = new Defined<AssetAction>((action) => registry.actions.register(action), validateAssetAction, "actions on files");
  }

  /** A load of Space Lua begins (the API page, before any script defines) */
  anew(): void {
    this.types.anew();
    this.actions.anew();
  }

  /** The load has ended (the API page's last block, after the scripts) */
  done(): void {
    this.types.done();
    this.actions.done();
  }
}
