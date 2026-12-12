// What Space Lua defines with Silverware Assets (`silverware.assets.defineTypes` and `defineActions`, its API page):
// anyone's types of file and actions, the public way to extend it (docs/silverware-core-extensions.md), checked as the
// registry checks them and registered there. Made anew each load of Space Lua: a definition of the load before is kept
// while this load gives it again (the same object: kept as it is, no file drawn anew; another: it replaces the one
// before), and those not given again are taken off as the load ends (`done`), what they replaced coming back.
import type { AssetAction, AssetType } from "../../../shared/assets.ts";
import { type AssetRegistry, validateAssetAction, validateAssetType } from "./registry.ts";
import { definitionsOf, LoadDefinitions } from "../../../shared/definitions.ts";

/** One kind's definitions (types, or actions): those of this load, and of the load before until this one gives them again or ends */
class Defined<T extends { readonly name: string }> {
  private readonly kept: LoadDefinitions<T>;

  constructor(
    register: (one: T) => () => void,
    private readonly validate: (one: unknown) => string | undefined,
    private readonly what: string,
  ) {
    this.kept = new LoadDefinitions<T>({ key: (one) => one.name, register });
  }

  /** A load of Space Lua begins: this load's become the load before's (any left of an earlier load not ended taken off) */
  anew(): void {
    this.kept.anew();
  }

  /** The definitions given checked and registered; what is wrong with any, for a notification (the others are defined) */
  define(definitions: unknown): string | undefined {
    const problems: string[] = [];
    const valid: T[] = [];
    for (const one of definitionsOf(definitions, problems)) {
      const problem = this.validate(one);
      if (problem) problems.push(problem);
      else valid.push(one as T);
    }
    // (One given twice in this call is told; one another call defined is replaced quietly, the later counting, as a
    // user's script over a viewer's type of a name means to)
    const again = valid.filter((one, i) => valid.findIndex((other) => other.name === one.name && other !== one) !== -1 && valid.findIndex((other) => other.name === one.name) < i).map((one) => one.name);
    this.kept.define(valid);
    const lines = [
      ...(problems.length ? [`${this.what} not defined: ${problems.join("; ")}`] : []),
      ...(again.length ? [`${this.what} defined again (the last definition counts): ${[...new Set(again)].join(", ")}`] : []),
    ];
    return lines.length ? `Silverware Assets: ${lines.join(". ")}` : undefined;
  }

  /** The load has ended: those of the load before it did not give again taken off */
  done(): void {
    this.kept.done();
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
