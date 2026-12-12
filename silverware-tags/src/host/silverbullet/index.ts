// Silverware Tags entry point, loaded by the init page's Space Lua:
//   js.importFromSpace("Library/damesene/silverware-tags.js").start({})
// (SilverBullet's API is the core's host's: src/host.ts)
// then its commands defined by `commandNames()`, each running `runCommand(name)`.
import { host as coreHost, type Host, services } from "silverware-core";
import { definedReport } from "../../../../shared/definitions.ts";
import { commandsOf, startPlugin, windowSlot } from "../../../../shared/entry.ts";
import { readSettings, type Settings } from "../../config.ts";
import type { TagsHost } from "../../host.ts";
import { Controller } from "../../core/controller.ts";
import { PANEL_OFFER, type PanelActionInfo, type PanelOffer, type PanelRow } from "../../core/offers.ts";
import { createModules } from "../../modules.ts";
import type { Notifier, Space, WritingPlatform } from "../../space/space.ts";
import { refocusNavigator, silverBulletNotifier, silverBulletPlatform, silverBulletSpace, watchNavigatorPresses } from "./space.ts";
import { SettingsDialog, type SettingsStore } from "../../settings.tsx";
import { confirmed } from "../../../../shared/ask.ts";
import { customOperationsAnew, customOperationsDone, defineCustomOperations, operationsOf, setNewTagsForm } from "../../custom.ts";

export const version = "0.1.0";

// One controller per window, even if the module is loaded again (e.g. after an update)
const slot = windowSlot<Controller>("__silverwareTags");

/** Started in SilverBullet as Space Lua loads: its API the core's host (`given`), the index's tags too; nothing of its own handed over (`_own`, the init page's `{}`) */
export function start(_own: object = {}, given: Host | undefined = coreHost()): Promise<void> {
  return startPlugin({ title: "Silverware Tags", host: given, services, wants: {}, start: (host) => init(host) });
}

/** Started on the core's host (SilverBullet's through `start`, a test's the core's test host) */
export async function init(host: TagsHost): Promise<void> {
  const { settings, ui } = host.platform;
  const space = silverBulletSpace(host);
  watchNavigatorPresses(document);
  const notifier = silverBulletNotifier(host);
  const store: SettingsStore = {
    read: () => readSettings(settings),
    canSave: !!settings.save,
    // Where the host keeps them (SilverBullet's Configuration Manager's block, Ctrl-,), as the other plugins save theirs
    save: async (values) => void (await settings.save!(values)),
    reload: async () => {
      if (ui.reload) await ui.reload();
      else globalThis.location?.reload();
    },
    confirm: (question) => confirmed(ui, question),
    flash: (message, type) => notifier.flash(message, type),
  };
  await startOn(space, silverBulletPlatform(host), notifier, await readSettings(settings), store);
}

/**
 * The core and the modules on, over a space (SilverBullet's, or the playground's); the settings dialog where a store is
 * given
 */
export async function startOn(space: Space, platform: WritingPlatform, notifier: Notifier, settings: Settings, store?: SettingsStore): Promise<Controller> {
  const dialog = store ? new SettingsDialog(document, store, space.hostPages?.where) : undefined;
  const controller = new Controller(document, space, platform, notifier, { protectMeta: settings.protectMeta, newTagsForm: settings.newTagsForm, settings: dialog ? () => dialog.open() : undefined });
  setNewTagsForm(settings.newTagsForm);
  controller.setModules(createModules(settings, (name) => controller.hostFor(name)));
  slot.set(controller);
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
export const { commandNames } = commandsOf(() => slot.get()?.commands());

/** A command run (the init page's commands call it) */
export function runCommand(name: string): Promise<void> {
  return slot.get()?.runCommand(name) ?? Promise.resolve();
}

// The tags' panel (the panel module's offer), for whatever draws it: the init page's Lua makes SilverBullet's
// navigator view of these; the JS knows nothing of how it is drawn
const panel = () => slot.get()?.offered<PanelOffer>(PANEL_OFFER);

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
  return definedReport("Silverware Tags", "operations", problems, defineCustomOperations(operations));
}

/** Space Lua is loaded (again): the custom definitions made anew, those of before kept until this load gives them again or ends */
export function resetDefinitions(): void {
  customOperationsAnew();
}

/** Space Lua has loaded (the API page's block at -900): the definitions of before it did not give again taken off */
export function definitionsDone(): void {
  customOperationsDone();
}
