// Silverware Tags entry point, loaded by the init page's Space Lua:
//   js.importFromSpace("Library/damesene/silverware-tags.js").start({ ... its own: the index's tags ... })
// (SilverBullet's API is the core's host's: host/silverbullet/index.ts)
// then its commands defined by `commandNames()`, each running `runCommand(name)`.
import { applyLayers } from "../../shared/layers.ts";
import { host as coreHost, type Host } from "silverware-core";
import { type Bridge, missingBridgeFunctions, readSettings, type Settings } from "./bridge.ts";
import { Controller } from "./core/controller.ts";
import { PANEL_OFFER, type PanelActionInfo, type PanelOffer, type PanelRow } from "./core/offers.ts";
import { createModules } from "./modules.ts";
import type { Notifier, Space, WritingPlatform } from "./space/space.ts";
import { bridgeOf, type OwnBridge, refocusNavigator, silverBulletNotifier, silverBulletPlatform, silverBulletSpace, watchNavigatorPresses } from "./host/silverbullet/index.ts";
import { SettingsDialog, type SettingsStore } from "./settings.ts";
import { customOperationsAnew, defineCustomOperations, operationsOf, setNewTagsForm } from "./custom.ts";

export const version = "0.1.0";

// One controller per window, even if the module is loaded again (e.g. after an update)
const GLOBAL_KEY = "__silverwareTags";
const slot = globalThis as unknown as Record<string, Controller | undefined>;

/** Started in SilverBullet as Space Lua loads: its API the core's host (`given`), the index's tags queried in Lua (`own`) */
export function start(own: OwnBridge, given: Host | undefined = coreHost()): Promise<void> {
  if (!given) throw new Error("Silverware Tags: Silverware Core gave no host (its API page did not run)");
  return init(bridgeOf(given, own));
}

/** Started on a bridge (SilverBullet's through `start`, a test's own) */
export async function init(bridge: Bridge): Promise<void> {
  const missing = missingBridgeFunctions(bridge);
  if (missing.length) {
    console.error(`Silverware Tags: its bridge lacks ${missing.join(", ")}`);
    return;
  }
  const space = silverBulletSpace(bridge);
  watchNavigatorPresses(document);
  const notifier = silverBulletNotifier(bridge);
  const store: SettingsStore = {
    read: () => readSettings(bridge),
    canSave: !!bridge.saveSettings,
    // Where the host keeps them (SilverBullet's Configuration Manager's block, Ctrl-,), as the other plugins save theirs
    save: async (values) => void (await bridge.saveSettings!(values)),
    reload: async () => {
      if (bridge.reloadUI) await bridge.reloadUI();
      else globalThis.location?.reload();
    },
    confirm: async (question) => (bridge.confirm ? !!(await bridge.confirm(question)) : globalThis.confirm(question)),
    flash: (message, type) => notifier.flash(message, type),
  };
  await startOn(space, silverBulletPlatform(bridge), notifier, await readSettings(bridge), store);
}

/**
 * The core and the modules on, over a space (SilverBullet's, or the playground's); the settings dialog where a store is
 * given
 */
export async function startOn(space: Space, platform: WritingPlatform, notifier: Notifier, settings: Settings, store?: SettingsStore): Promise<Controller> {
  // The layers its style page lays its elements in (shared/layers.ts)
  applyLayers(document);
  const dialog = store ? new SettingsDialog(document, store, space.hostPages?.where) : undefined;
  const controller = new Controller(document, space, platform, notifier, { protectMeta: settings.protectMeta, newTagsForm: settings.newTagsForm, settings: dialog ? () => dialog.open() : undefined });
  setNewTagsForm(settings.newTagsForm);
  controller.setModules(createModules(settings, (name) => controller.hostFor(name)));
  slot[GLOBAL_KEY] = controller;
  shown = settings;
  return controller;
}

// The settings Silverware Tags runs with
let shown: Settings | undefined;

/** Whether the panel shows the page open's tags first (the setting): the init page's view keeps folders among them then */
export function panelPageFirst(): boolean {
  return shown?.pageFirst ?? false;
}

/** Whether the panel shows SilverBullet's own tags apart (Meta), as they are not left out (the setting) */
export function panelMetaApart(): boolean {
  return !(shown?.protectMeta ?? true);
}

/** The commands' names, for the init page to define them (the core's and those of the modules on) */
export function commandNames(): string[] {
  return slot[GLOBAL_KEY]?.commands().map((command) => command.name) ?? [];
}

/** A command run (the init page's commands call it) */
export function runCommand(name: string): Promise<void> {
  return slot[GLOBAL_KEY]?.runCommand(name) ?? Promise.resolve();
}

// The tags' panel (the panel module's offer), for whatever draws it: the init page's Lua makes SilverBullet's
// navigator view of these; the JS knows nothing of how it is drawn
const panel = () => slot[GLOBAL_KEY]?.offered<PanelOffer>(PANEL_OFFER);

/** Whether the panel module is on (the init page defines the view only then) */
export function panelOn(): boolean {
  return !!panel();
}

/** The panel's rows: a tag each, its name the tree's path */
export async function panelRows(): Promise<PanelRow[]> {
  return [...((await panel()?.rows()) ?? [])];
}

/** The panel's row actions, every module's (the init page defines them as the navigator's, each running `panelRun`) */
export function panelActionList(): PanelActionInfo[] {
  return [...(panel()?.actions() ?? [])];
}

export function panelRun(id: string, tag: string): Promise<void> {
  return panel()?.run(id, tag) ?? Promise.resolve();
}

/** A row clicked (every click: two on a row soon after open the window at it) */
export async function panelClicked(tag: string): Promise<void> {
  await panel()?.clicked(tag);
  // (Nothing opened: the navigator's keys on the row picked again, F2 among them)
  refocusNavigator(document);
}

export function panelMove(tag: string, to: string): Promise<void> {
  return panel()?.move(tag, to) ?? Promise.resolve();
}

/**
 * `silverware.tags.defineOperations` (the API page's Space Lua): custom
 * operations, a definition, a list, or a function given the helpers that
 * returns them, usually a JS module of the space. The others defined; what is
 * wrong with any of them (or a name defined twice), which the API page
 * shows as a notification (an error there would stop the rest of the user's
 * script).
 */
export function defineOperations(definitions: unknown): string | undefined {
  const { operations, problems } = operationsOf(definitions);
  const again = defineCustomOperations(operations);
  const lines = [
    ...(problems.length ? [`custom operations not defined: ${problems.join("; ")}`] : []),
    ...(again.length ? [`custom operations defined again (the last definition counts): ${again.join(", ")}`] : []),
  ];
  return lines.length ? `Silverware Tags: ${lines.join(". ")}` : undefined;
}

/** Space Lua is loaded (again): the custom definitions are made anew, replacing those of before */
export function resetDefinitions(): void {
  customOperationsAnew();
}
