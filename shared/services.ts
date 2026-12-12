// What the plugins offer each other, and what an extension of anyone's offers or takes, through Silverware Core's
// registry (docs/silverware-core.md, *Services* F; the registry is the core's `services`, one per window): the key a
// service is offered and taken by, and what a plugin's binding starts with. Pure: the registry itself is the core's,
// handed in.
//
// A service's key is its contract: its name, its version (major.minor: a member added is a minor, one changed or taken
// away a major) and the title of what offers it, for what the user is told. Each contract file of shared/ that a
// plugin offers (shared/icons.tsx, editor.ts, assets.ts, layout.ts, tables.ts, toolbar.ts) holds its key beside its
// types: the offering plugin offers its API by it, a taker takes it by the same key as it was built, and the core
// compares the two versions.

/** A service's key: its name, the version of its contract and who offers it, the API's type carried along (`api`, never set) */
export type ServiceKey<Api> = {
  readonly name: string;
  readonly version: string;
  readonly title: string;
  readonly api?: Api;
};

/** The API a key is of */
export type ApiOf<Key> = Key extends ServiceKey<infer Api> ? Api : never;

/** Who takes a service, for what the user is told (a plugin's title), and whether it does nothing without it */
export type Need = { readonly by: string; readonly required?: boolean };

/** The registry as the core gives it (silverware-core/src/services.ts) */
export type Services = {
  /** An API offered by its key, replacing what was offered by that name before (a load of Space Lua again) */
  offer<Api>(key: ServiceKey<Api>, api: Api): void;
  /**
   * An API taken by its key, now where it is offered and of a version that fits, else as it comes; again as another
   * replaces it. One per taker and name: a taker taking it again (a load of Space Lua again) replaces its own. The
   * function given back stops it
   */
  whenOffered<Api>(key: ServiceKey<Api>, need: Need, taken: (api: Api) => void): () => void;
};

/** What a plugin takes: the keys by the names its code reads them by */
export type Wanted = Readonly<Record<string, ServiceKey<unknown>>>;

/** The APIs taken of what a plugin wants, each where it is offered */
export type Taken<W extends Wanted> = { -readonly [Name in keyof W]?: ApiOf<W[Name]> };

/**
 * A plugin's binding started with the services it takes: `start` called once with those offered now, and again with
 * each one offered later or offered anew (a plugin is started again as Space Lua loads again, so it takes what it was
 * given each time; what a start gives back, a promise, the core's to catch: a start failing is logged). `required`: the
 names it does nothing without, which the user is told of where none is offered
 */
export function startWith<W extends Wanted>(services: Services, by: string, wanted: W, start: (taken: Taken<W>) => unknown, required: readonly (keyof W)[] = []): void {
  const taken: Taken<W> = {};
  let starting = true;
  for (const name of Object.keys(wanted) as (keyof W & string)[]) {
    services.whenOffered(wanted[name]!, { by, required: required.includes(name) }, (api) => {
      taken[name] = api as Taken<W>[typeof name];
      if (!starting) return start({ ...taken });
      return undefined;
    });
  }
  starting = false;
  start({ ...taken });
}
