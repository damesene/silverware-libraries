// Silverware Toolbar entry point, loaded by the init page's Space Lua:
//   js.importFromSpace("Library/damesene/silverware-toolbar.js").start({ ... what is its own ... })
// (SilverBullet's API is the core's host's: host/silverbullet/index.ts; Silverware Icons' API taken from the core's
// services; its own offered there, the other plugins' actions, shared/toolbar.ts `TOOLBAR`)
import { ICONS, type Icons, iconsOf } from "../../shared/icons.ts";
import { startWith } from "../../shared/services.ts";
import { TOOLBAR } from "../../shared/toolbar.ts";
import { host as coreHost, type Host, services } from "silverware-core";
import { hostCommands } from "./host/silverbullet/index.ts";
import type { Own, ToolbarHost } from "./host.ts";
import { actionsOf, customActionsAnew, defineCustomActions, defineOfferedActions } from "./actions.ts";
import { OWN_MARKER, PATHS, readSettings, type Settings } from "./config.ts";
import type { Action } from "./core/action.ts";
import type { ItemKind } from "./core/items.ts";
import { switchToolbarAction } from "./core/switch.ts";
import { type Toolbar, toolbarsSetting } from "./core/toolbars.ts";
import { Controller, MORE_ACTION, SETTINGS_ACTION } from "./core/controller.ts";
import { customFormatsAnew, defineCustomFormats, formatsOf } from "./formats/index.ts";
import { createModules } from "./modules.ts";
import { SettingsDialog } from "./settings/dialog.ts";

export const version = "0.1.0";

// One controller per window, even if the module is loaded again (e.g. after an update)
const GLOBAL_KEY = "__silverwareToolbar";

const slot = globalThis as unknown as Record<string, Controller | undefined>;

// The host, what the init page handed over last, Silverware Icons' API taken (none: its stand-in) and the actions of the
// toolbar started last, for the settings dialog
let current: { readonly host: ToolbarHost; readonly own: Own; readonly icons: Icons | undefined; readonly actions: () => readonly Action[]; readonly kinds: () => readonly ItemKind[] } | undefined;
let settingsDialog: SettingsDialog | undefined;
// The starts made (`init`): one that a later start overtook while it read the settings starts nothing
let inits = 0;

// The core's host's events followed once per window (a module evaluated again stops those of before)
const EVENTS_KEY = "__silverwareToolbarEvents";

/**
 * Started in SilverBullet as Space Lua loads: its API the core's host (`given`), the toolbar's own handed over (`own`),
 * Silverware Icons' taken from the core's services (started again where it is offered later); SilverBullet ready
 * followed from the host, once per window
 */
export function start(own: Own, given: Host | undefined = coreHost()): Promise<void> {
  if (!given) throw new Error("Silverware Toolbar: Silverware Core gave no host (its API page did not run)");
  const held = globalThis as unknown as Record<string, (() => void) | undefined>;
  held[EVENTS_KEY]?.();
  held[EVENTS_KEY] = given.onReady(() => scriptsLoaded());
  let started: Promise<void> = Promise.resolve();
  // (The start's promise given back to the core too, so a start again as a service comes later is caught there)
  startWith(services, "Silverware Toolbar", { icons: ICONS }, ({ icons }) => (started = init(given, own, icons)));
  return started;
}

/**
 * Started on a host (SilverBullet's, the core's, through `start`; the playground's the core's test host) with what is
 * its own and Silverware Icons' API (none: its stand-in)
 */
export async function init(host: ToolbarHost, own: Own = {}, icons?: Icons): Promise<void> {
  const call = ++inits;
  const read = await readSettings(host.platform.settings);
  // (Started again meanwhile, Silverware Icons offered as the settings were read: the later start counts)
  if (call !== inits) return;
  // (A switch being written: the configuration read may not have it yet, the switch's toolbars count)
  const settings = pendingSwitch ? { ...read, toolbars: pendingSwitch } : read;
  const running = slot[GLOBAL_KEY];
  // SilverBullet loads its configuration again (Library/Config saved) and the init page hands its own over anew: with the
  // same settings the toolbar as it is takes it, a popup open staying open
  if (running && current && current.icons === icons && sameSettings(running, settings)) {
    running.own = own;
    // (Space Lua loaded again: commands may be new)
    running.reloaded();
    current = { ...current, own };
    return;
  }
  // The one before stopped only now: init may be called again meanwhile (Space Lua loaded twice), each stops the last
  running?.stop();
  // What draws and picks the favourites' icons: Silverware Icons where it is installed, else its stand-in
  const drawn = iconsOf(icons);
  const { actions, kinds, refresh } = createModules(settings.modules, {
    icons: drawn,
    // (SilverBullet's list read by the binding: the commands by name, those it hides marked)
    listCommands: () => hostCommands(host.commands()),
    invokeCommand: (name: string) => host.runCommand(name),
    wordAtCaret: settings.wordAtCaret,
  });
  // The toolbar's: those for a touch screen only where this is one (the settings get every action)
  const touch = touchScreen();
  const offered = () => actions().filter((action) => touch || !action.touchOnly);
  const controller = new Controller(document, host, own, settings, offered, kinds, refresh, () => void openSettings(), (toolbars) => keepSwitched(host, toolbars), drawn);
  slot[GLOBAL_KEY] = controller;
  current = { host, own, icons, actions, kinds };
  controller.start();
  if (Object.keys(settings.migrated).length) void writeMigrated(host, settings.migrated);
}

// The toolbars of the last switch not written yet (a reload meanwhile reads them in place of the configuration's)
let pendingSwitch: readonly Toolbar[] | undefined;
// The switch's write queued already (a later switch only changes what it writes)
let switchQueued = false;

/**
 * The toolbars after a switch (`actions.switchToolbar`) kept: written as the
 * settings dialog writes them, after any write before it (`queued`), only the
 * last of switches made meanwhile; SilverBullet then loads its configuration
 * again and the toolbar started for it finds the settings it runs
 * (`sameSettings`, a switch not written yet counting), so it goes on as it is.
 * The toolbars alone: what else a migration changed is the migration's to
 * write. A failed write is said; the switch holds for this visit
 */
function keepSwitched(host: ToolbarHost, toolbars: readonly Toolbar[]): void {
  pendingSwitch = toolbars;
  if (switchQueued) return;
  switchQueued = true;
  void queued(async () => {
    switchQueued = false;
    const write = pendingSwitch;
    if (!write) return;
    try {
      await saveSettings(host, { [PATHS.favorites]: toolbarsSetting(write) });
    } catch (e) {
      host.platform.ui.notify(`Silverware Toolbar: the toolbar switched to could not be kept (${String(e)})`, { type: "error" });
    } finally {
      // (A later switch meanwhile: its own write is queued, it stays pending)
      if (pendingSwitch === write) pendingSwitch = undefined;
    }
  });
}

// Writes of the configuration one after another (a switch, the settings dialog's Save, a migration): each reads the
// page the one before wrote, none overwriting another's
let writes: Promise<unknown> = Promise.resolve();
function queued<T>(write: () => Promise<T>): Promise<T> {
  const done = writes.then(write, write);
  writes = done.catch(() => undefined);
  return done;
}

// The migrated settings being written (init may be called again meanwhile: Space Lua loaded twice, the configuration page saved)
let migrating = false;

/**
 * Settings of an older model, migrated as they were read, written back with
 * the model's version, so they are migrated once (migrations/index.ts); where
 * they could not be written, they are migrated again as they are read
 */
async function writeMigrated(host: ToolbarHost, values: Readonly<Record<string, unknown>>): Promise<void> {
  if (migrating) return;
  migrating = true;
  try {
    await queued(() => saveSettings(host, values));
    host.platform.ui.notify(`Silverware Toolbar: your settings were updated to its version ${String(values[PATHS.version])}${host.settingsDocument ? ` (${host.settingsDocument})` : ""}`, { type: "info" });
  } catch (e) {
    console.error("Silverware Toolbar: the settings migrated could not be written", e);
  } finally {
    migrating = false;
  }
}

/** Whether this is a touch screen (an on-screen keyboard to hide), as the toolbar starts */
function touchScreen(): boolean {
  return !!globalThis.matchMedia?.("(pointer: coarse)").matches || (globalThis.navigator?.maxTouchPoints ?? 0) > 0;
}

/** Whether the toolbar running has the settings read */
function sameSettings(running: Controller, settings: Settings): boolean {
  const modules = [...running.settings.modules].sort().join();
  return (
    modules === [...settings.modules].sort().join() &&
    running.settings.wordAtCaret === settings.wordAtCaret &&
    // (As written: rows left empty count for nothing)
    JSON.stringify(toolbarsSetting(running.settings.toolbars)) === JSON.stringify(toolbarsSetting(settings.toolbars))
  );
}

/** SilverBullet ready, its Space Lua loaded (the core's host: `system:ready`): the actions read anew, a script's commands among them */
function scriptsLoaded(): void {
  slot[GLOBAL_KEY]?.refreshActions();
}

/** The "Silverware Toolbar: Switch toolbar" command: the popup open at the toolbars to switch to (as *Toolbar*'s choices) */
export function switchToolbar(): void {
  const controller = slot[GLOBAL_KEY];
  if (controller) void controller.showActions(controller.switchAction());
}

/** The "Silverware Toolbar: Show actions" command (its key too): the popup of every action, under the toolbar by the selection or the caret */
export function showActions(): void {
  void slot[GLOBAL_KEY]?.showActions();
}

/** The "Silverware Toolbar: Settings" command (the popup's last item too): the settings dialog */
export async function openSettings(): Promise<void> {
  if (!current || settingsDialog?.isOpen) return;
  const { host, own, icons, actions, kinds } = current;
  settingsDialog = new SettingsDialog({
    doc: document,
    host,
    own,
    icons: iconsOf(icons),
    // The modules' and the core's own (the switch over the toolbars the dialog edits, … and the settings: favourites too)
    actions: (toolbars) => [...actions(), switchToolbarAction(toolbars, undefined, () => undefined), MORE_ACTION, SETTINGS_ACTION],
    kinds,
    canSave: true,
    save: (values) => queued(() => saveSettings(host, values)),
    // The toolbar started anew with them (favourites need no reload), with what the init page handed over last (the host
    // may run it again as the settings are saved)
    saved: () => void init(host, current?.own ?? own, current ? current.icons : icons),
  });
  await settingsDialog.open();
}

/**
 * Settings saved where SilverBullet keeps them, in one write: the configuration page, values in the
 * Configuration Manager's block (it shows them, Ctrl-,), the favourites in the
 * toolbar's own (the core's host's; the playground's test host keeps the page in memory)
 */
export async function saveSettings(host: Pick<ToolbarHost, "saveSettingsIn">, values: Readonly<Record<string, unknown>>): Promise<void> {
  // Tables (the toolbars) in the toolbar's own block, the rest in the Configuration Manager's; a setting taken out
  // (undefined: a key of before, migrated) out of either, wherever it was written
  const { [PATHS.favorites]: favorites, ...scalars } = values;
  const gone = Object.fromEntries(Object.entries(values).filter(([, value]) => value === undefined));
  const tables = { ...gone, ...(PATHS.favorites in values ? { [PATHS.favorites]: favorites } : {}) };
  await host.saveSettingsIn([{ values: scalars }, { values: tables, marker: OWN_MARKER }]);
}

/**
 * `silverware.toolbar.defineFormats` (the API page's Space Lua): custom
 * formats, a definition, a list, or a function given the helpers that returns
 * them, usually a JS module of the space. The others defined; what is wrong
 * with any of them (or a name defined twice), which the API page shows as
 * a notification (an error there would stop the rest of the user's script).
 */
export function defineFormats(definitions: unknown): string | undefined {
  const { formats, problems } = formatsOf(definitions);
  const again = defineCustomFormats(formats);
  return report("formats", problems, again);
}

/** `silverware.toolbar.defineActions`: custom actions with code of their own, as `defineFormats` takes formats */
export function defineActions(definitions: unknown): string | undefined {
  const { actions, problems } = actionsOf(definitions);
  const again = defineCustomActions(actions);
  return report("actions", problems, again);
}

/**
 * What Silverware Toolbar offers the other plugins through Silverware Core's services (shared/toolbar.ts): actions of
 * their own, checked as the user's, kept by who defined them (not made anew as Space Lua loads again)
 */
services.offer(TOOLBAR, {
  defineActions: (by, definitions) => {
    const { actions, problems } = actionsOf(definitions);
    const again = defineOfferedActions(by, actions);
    const lines = [
      ...(problems.length ? [`${by}'s actions not defined: ${problems.join("; ")}`] : []),
      ...(again.length ? [`${by}'s actions defined by another too (a custom action of yours counts, else the one defined last): ${again.join(", ")}`] : []),
    ];
    return lines.length ? `Silverware Toolbar: ${lines.join(". ")}` : undefined;
  },
});

/** Space Lua is loaded (again): the custom definitions are made anew, replacing those of before */
export function resetDefinitions(): void {
  customFormatsAnew();
  customActionsAnew();
}

function report(what: string, problems: readonly string[], again: readonly string[]): string | undefined {
  const lines = [
    ...(problems.length ? [`custom ${what} not defined: ${problems.join("; ")}`] : []),
    ...(again.length ? [`custom ${what} defined again (the last definition counts): ${again.join(", ")}`] : []),
  ];
  return lines.length ? `Silverware Toolbar: ${lines.join(". ")}` : undefined;
}
