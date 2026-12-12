// What each plugin's entry writes alike as it starts (its binding's `start`, called by its init page's Space Lua each
// time Space Lua loads): the core's host it starts on, or why it cannot; what it follows of the host once per window,
// the module of before's stopped (a module evaluated again: an update); the services it takes (`startWith`); what it
// keeps for the window across evaluations of its module (its controller). Pure: the host, the services and the window's
// slots are handed in or are `globalThis`'s, each plugin's under keys of its own.
import { type Services, startWith, type Taken, type Wanted } from "./services.ts";

/** A value a plugin keeps for the window, found again by its module evaluated anew: a slot on `globalThis` by its key */
export type WindowSlot<T> = {
  get(): T | undefined;
  /** Kept (none: let go); given back */
  set<V extends T | undefined>(value: V): V;
};

const slots = globalThis as unknown as Record<string, unknown>;

/** The slot of `key` (a plugin's own: `__silverware<Name>…`) */
export function windowSlot<T>(key: string): WindowSlot<T> {
  return {
    get: () => slots[key] as T | undefined,
    set: (value) => ((slots[key] = value), value),
  };
}

/**
 * Something followed once per window (the host's events, the formulas' definitions): what the module evaluated before
 * followed by `key` stopped first, then `follow` made and its stop kept for the module evaluated next
 */
export function followedOnce(key: string, follow: () => () => void): void {
  const held = windowSlot<() => void>(key);
  held.get()?.();
  held.set(follow());
}

/** How a plugin starts on the core's host */
export type Start<H, W extends Wanted> = {
  /** Its title, for what the user is told (`Silverware Chart`) */
  readonly title: string;
  /** The core's host (none: Silverware Core's API page did not run) */
  readonly host: H | undefined;
  /** Silverware Core's services, and the other plugins' APIs it takes there by the names its code reads them by */
  readonly services: Services;
  readonly wants: W;
  /** The host's events it follows once per window, under its key */
  readonly events?: { readonly key: string; readonly follow: (host: H) => () => void };
  /** Started on the host with the APIs offered now, again with each offered later or anew (`startWith`) */
  readonly start: (host: H, taken: Taken<W>) => unknown;
};

/**
 * A plugin started on the core's host, its events followed once per window and the services it wants taken: the first
 * start's promise given back (to the init page's Lua, which waits for it); a later start's is given back to the core
 * (`startWith`), which catches it. No host: an error saying so, nothing started
 */
export function startPlugin<H, W extends Wanted>(plugin: Start<H, W>): Promise<void> {
  const { title, host, events } = plugin;
  if (!host) throw new Error(`${title}: Silverware Core gave no host (its API page did not run)`);
  if (events) followedOnce(events.key, () => events.follow(host));
  // (The first start's promise itself, the one start made as `startWith` is called: a later start's is the core's alone,
  // which catches it; nothing else holds one, so its failure is never told twice)
  let started: Promise<void> = Promise.resolve();
  let first = true;
  startWith(plugin.services, title, plugin.wants, (taken) => {
    const result = plugin.start(host, taken);
    if (first && result instanceof Promise) started = result as Promise<void>;
    return result;
  });
  first = false;
  return started;
}

/** A command as an entry runs it: its name, what it does */
export type EntryCommand = { readonly name: string; readonly run: () => unknown };

/**
 * A plugin's commands as its init page defines and calls them: their names (`commandNames`), one run by its name
 * (`runCommand`, none where no command has it), the list read anew each time (the modules on, the controller started)
 */
export function commandsOf(list: () => readonly EntryCommand[] | undefined): { commandNames(): string[]; runCommand(name: string): Promise<void> } {
  return {
    commandNames: () => list()?.map((command) => command.name) ?? [],
    runCommand: async (name) => {
      await list()
        ?.find((command) => command.name === name)
        ?.run();
    },
  };
}
