// The plugins' services to each other (docs/silverware-core.md, *Services* F), one registry per window: a plugin offers
// its API by its key (shared/services.ts `ServiceKey`: a name, a version, who offers it), another takes it now or as it
// comes: internal between the plugins, each importing it in its JS (docs/silverware-core-extensions.md: anyone's
// extension goes through each plugin's `define…` functions of Space Lua instead). An offer stays (a module is never
// unloaded; one by a name offered before replaces it). A taking lasts one load of Space Lua (`servicesLoading`: every
// plugin takes again as it starts again, so none of a load before is told of an offer), and a taker taking again within
// it replaces its own. A version that does not fit, or a service a taker needs that nobody offered, is told once Space Lua has
// loaded (`servicesLoaded`), as the gate tells a core that does not fit. Host-free: what tells the user is handed in.
import type { Need, ServiceKey, Services } from "../../shared/services.ts";

type Offer = { readonly key: ServiceKey<unknown>; readonly api: unknown };
type Taker = { readonly key: ServiceKey<unknown>; readonly need: Need; readonly taken: (api: unknown) => void; given?: unknown };

/** major.minor, as a key's version is written */
const VERSION = /^(\d+)\.(\d+)$/;

/** Why a key is none, as text; undefined where it is one */
export function validateServiceKey(key: unknown): string | undefined {
  if (!key || typeof key !== "object") return "a service's key is { name, version, title }";
  const { name, version, title } = key as Partial<ServiceKey<unknown>>;
  if (typeof name !== "string" || !name.trim()) return "a service's key has a name";
  if (typeof version !== "string" || !VERSION.test(version)) return `the service ${name}'s version is major.minor ("1.0"), not ${JSON.stringify(version)}`;
  if (typeof title !== "string" || !title.trim()) return `the service ${name}'s key has a title (who offers it, as the user is told)`;
  return undefined;
}

/**
 * Whether an offered version fits a taker's: the same major, its minor at least the taker's (within a major an API only
 * adds); else whether the offered one is older or of another major
 */
export function versionFits(offered: string, needed: string): "fits" | "older" | "other major" {
  const [, om, on] = VERSION.exec(offered) ?? [];
  const [, nm, nn] = VERSION.exec(needed) ?? [];
  if (om !== nm) return Number(om) < Number(nm) ? "older" : "other major";
  return Number(on) < Number(nn) ? "older" : "fits";
}

const HOW = "run Library: Update All, then reload the page";

/** What a taker is told of a service that does not fit it, or that it needs and nobody offered; none where all is well */
export function validateService(key: ServiceKey<unknown>, need: Need, offered: ServiceKey<unknown> | undefined): string | undefined {
  const { by } = need;
  if (!offered) return need.required ? `${by} needs ${key.title} (not installed, or not started): install it with Library: Install, then reload the page` : undefined;
  const fits = versionFits(offered.version, key.version);
  if (fits === "older") return `${by} needs ${offered.title} ${key.version} or later of its API (it offers ${offered.version}): ${HOW}`;
  if (fits === "other major") return `${by} works with ${offered.title}'s API ${key.version.split(".")[0]}.x only (it offers ${offered.version}): update ${by}: ${HOW}`;
  return undefined;
}

/** A registry of its own (the core's is one per window: `services`), and what it tells as Space Lua has loaded */
export function createServices(): Services & { problems(): string[]; loading(): void } {
  const offers = new Map<string, Offer>();
  const takers = new Map<string, Taker>();

  // The taker given what is offered now, where it fits and it has not been given that already
  const give = (taker: Taker) => {
    const offer = offers.get(taker.key.name);
    if (!offer || versionFits(offer.key.version, taker.key.version) !== "fits" || taker.given === offer.api) return;
    taker.given = offer.api;
    const failed = (error: unknown) => console.error(`Silverware Core: ${taker.need.by} failed to take ${offer.key.title}'s API`, error);
    try {
      // (A taker of Space Lua's answers a promise: its failure is caught there)
      const done = (taker.taken as (api: unknown) => unknown)(offer.api);
      if (done && typeof (done as PromiseLike<unknown>).then === "function") Promise.resolve(done).catch(failed);
    } catch (error) {
      failed(error);
    }
  };

  // (Functions of their own, no `this`: Space Lua calls them as `services.offer(…)`)
  return {
    offer: (key, api) => {
      const problem = validateServiceKey(key);
      if (problem) throw new Error(`Silverware Core: ${problem}`);
      offers.set(key.name, { key, api });
      for (const taker of takers.values()) if (taker.key.name === key.name) give(taker);
    },
    whenOffered: (key, need, taken) => {
      const problem = validateServiceKey(key) ?? (need && typeof need.by === "string" && need.by.trim() ? undefined : "a taker says who it is ({ by })");
      if (problem) throw new Error(`Silverware Core: ${problem}`);
      const id = `${need.by}\u0000${key.name}`;
      const taker: Taker = { key, need: { by: need.by, required: !!need.required }, taken: taken as (api: unknown) => void };
      takers.set(id, taker);
      give(taker);
      return () => {
        if (takers.get(id) === taker) takers.delete(id);
      };
    },
    loading: () => takers.clear(),
    problems: () => [...new Set([...takers.values()].flatMap((taker) => validateService(taker.key, taker.need, offers.get(taker.key.name)?.key) ?? []))],
  };
}

const registry = createServices();

/**
 * The registry, one per window: `offer(key, api)` and `whenOffered(key, { by, required }, taken)` (shared/services.ts)
 */
export const services: Services = { offer: registry.offer, whenOffered: registry.whenOffered };

/** Space Lua loads (again; the core's API page's first block): the takings of the load before end, each taken again */
export function servicesLoading(): void {
  registry.loading();
}

/** Space Lua has loaded (the core's API page's last block): what does not fit, or what is needed and missing, told */
export function servicesLoaded(tell: (message: string) => void): void {
  for (const problem of registry.problems()) tell(problem);
}
