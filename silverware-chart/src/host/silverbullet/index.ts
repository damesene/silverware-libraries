// Silverware Chart entry point, loaded by the init page's Space Lua:
//   js.importFromSpace("Library/damesene/silverware-chart.js").start()
// then a code widget defined for each of `languages()`, rendering `render(…)`; SilverBullet's API and the page's edits
// are the core's host's (src/host.ts), Silverware Table's and Layout's APIs taken from the core's services.
import { host as coreHost, type Host, ownWidget, services } from "silverware-core";
import { LAYOUT, layoutOf } from "../../../../shared/layout.ts";
import { definedReport } from "../../../../shared/definitions.ts";
import { commandsOf, startPlugin, windowSlot } from "../../../../shared/entry.ts";
import { TABLE, type Tables } from "../../../../shared/tables.ts";
import { confirmed } from "../../../../shared/ask.ts";
import { MODULE_NAMES, type ModuleName, PATHS, readSettings, type Settings } from "../../config.ts";
import { ChartSettingsDialog } from "../../settings.tsx";
import { Controller, type ControllerOwn } from "../../core/controller.ts";
import type { ChartHost, Own } from "../../host.ts";
import type { ChartConstructor } from "../../core/drawn.ts";
import type { TableApi } from "../../core/module.ts";
import { customFormatsAnew, customFormatsDone, defineCustomFormats, formatsOf } from "../../custom.ts";
import { createModules } from "../../modules.ts";

export const version = "0.1.0";

// One controller per window, even if the module is loaded again (e.g. after an update)
const slot = windowSlot<Controller>("__silverwareChart");

// Chart.js, a file beside the bundle (the library page's files: install it there), loaded the first time a chart is drawn
const loadChart = (): Promise<ChartConstructor> => import(new URL("./silverware-chart-chartjs.js", import.meta.url).href).then((m: { Chart: ChartConstructor }) => m.Chart);

/**
 * Started in SilverBullet as Space Lua loads: its API the core's host (`given`), Silverware Table's and Layout's taken
 * from the core's services (started again where one is offered later); the page's edits followed from the host, once
 * per window
 */
export function start(given: Host | undefined = coreHost()): Promise<void> {
  return startPlugin({
    title: "Silverware Chart",
    host: given,
    services,
    wants: { table: TABLE, layout: LAYOUT },
    events: {
      key: "__silverwareChartEvents",
      // (The text and the page's name asked together, as the init page's Lua read them one after the other)
      follow: (host) => host.onModified(() => void Promise.all([host.platform.editor.text(), host.platform.editor.documentName()]).then(([text, page]) => pageModified(String(text), String(page)), () => {})),
    },
    start: (host, { table, layout }) => init(host, { ...(table ? { table } : {}), ...(layout ? { layout } : {}) }),
  });
}

/** Started on the core's host (SilverBullet's through `start`, a test's the core's test host) and what is its own */
export async function init(host: ChartHost, own: Own = {}): Promise<void> {
  const settings = await readSettings(host.platform.settings);
  settingsSlot.set(settingsDialog(document, host));
  // (The listeners the controller of before gave Silverware Table taken off: this one's modules give theirs)
  for (const stop of writeListeners.splice(0)) stop();
  startOn(document, settings, host, { loadChart, table: tableApi(own.table), layout: layoutOf(own.layout) });
}

// The settings dialog of the last start, for the command "Silverware Chart: Settings"
const settingsSlot = windowSlot<ChartSettingsDialog>("__silverwareChartSettings");

/** The settings dialog over the host's settings: read as it opens, saved where the host keeps them, the page reloaded */
export function settingsDialog(doc: Document, host: ChartHost): ChartSettingsDialog {
  const { settings, ui } = host.platform;
  return new ChartSettingsDialog(doc, {
    read: async () => {
      const read = await readSettings(settings);
      const height = await Promise.resolve(settings.get(PATHS.height, undefined)).catch(() => undefined);
      return { height: typeof height === "string" || typeof height === "number" ? String(height) : "", modules: Object.fromEntries(MODULE_NAMES.map((name) => [name, read.modules.has(name)])) as Record<ModuleName, boolean> };
    },
    canSave: !!settings.save,
    // Where the host keeps them (SilverBullet's Configuration Manager's block), as the other plugins save theirs
    save: async (values) => void (await settings.save!(values)),
    reload: async () => {
      if (ui.reload) await ui.reload();
      else globalThis.location?.reload();
    },
    confirm: (question) => confirmed(ui, question, { win: doc.defaultView }),
    notify: (message) => ui.notify(message, { type: "error" }),
  });
}

/** The command "Silverware Chart: Settings": the settings dialog opened */
export function openSettings(): Promise<void> {
  return settingsSlot.get()?.open() ?? Promise.resolve();
}

// What the controller running gave Silverware Table's writes, each taken off as another controller starts; kept for the
// window, as the controller is (a module evaluated again finds those of before)
const listenersSlot = windowSlot<(() => void)[]>("__silverwareChartWriteListeners");
const writeListeners = listenersSlot.get() ?? listenersSlot.set([]);

/** Silverware Table's API as the modules take it, where it is installed: its listeners kept, to take them off */
function tableApi(table: Tables | undefined): TableApi | undefined {
  if (!table) return undefined;
  return {
    tables: async (text) => table.tables(text),
    onWrite: (listener) => void writeListeners.push(table.onWrite(listener)),
  };
}

/** The core and the modules on, over the core's host (SilverBullet's, or a test's) and what is its own */
export function startOn(doc: Document, settings: Settings, host: ChartHost, own: Omit<ControllerOwn, "height">): Controller {
  const before = slot.get();
  const controller = new Controller(doc, host, { ...own, height: settings.height });
  controller.setModules(createModules(settings, (name) => controller.hostFor(name)));
  slot.set(controller);
  // The one of a load of Space Lua before let go: the charts it drew drawn anew by this one, in their place (SilverBullet
  // may keep showing a widget's element, not rendering it anew: its layout, toolbar and following were the old one's)
  before?.stop((element, block) =>
    void render(block.language, block.body, block.page, true).then((shown) => {
      if (shown && element.parentElement) element.replaceWith(shown);
    }),
  );
  return controller;
}

/** The code blocks' languages charts are written in (the init page defines a code widget for each) */
export function languages(): string[] {
  return slot.get()?.languages() ?? [];
}

/** A code block's element: its chart (or why it cannot be drawn); undefined where it is no chart (handed on) */
export function render(language: string, text: string, page: string, still = false): Promise<HTMLElement | undefined> {
  const controller = slot.get();
  return (controller?.render(String(language), String(text), String(page), undefined, still) ?? Promise.resolve(undefined)).then((element) => {
    // (Space Lua loaded again while it was drawn: drawn by the controller started since, the one the page's charts are)
    if (slot.get() !== controller) return render(language, text, page, still);
    // (SilverBullet's ⋮ beside a widget offers nothing that fits a chart: the core's `ownWidget`, silverware-core/src/host/silverbullet/widgetmenu.ts)
    if (element) ownWidget(element);
    return element;
  });
}

/** The commands' names, for the init page to define them (the modules' on), and one run (the init page's commands call it) */
export const { commandNames, runCommand } = commandsOf(() => slot.get()?.commands());

/** The slash commands' words, for the init page to define them */
export function slashCommandNames(): { name: string; description: string }[] {
  return slot.get()?.slashCommands().map((command) => ({ name: command.name, description: command.description ?? "" })) ?? [];
}

/** A slash command run (the init page's slash commands call it) */
export const { runCommand: runSlashCommand } = commandsOf(() => slot.get()?.slashCommands());

/** A block shown as code, where it is no chart and nothing drew its language before */
export function codeBlock(language: string, text: string): HTMLElement {
  const pre = document.createElement("pre");
  pre.className = "swc-code";
  pre.dataset.testid = "swc-code";
  const code = pre.appendChild(document.createElement("code"));
  code.textContent = String(text);
  code.dataset.language = String(language);
  return pre;
}

/** The page open was edited (the core's host: editor:pageModified): the charts on it follow their sources */
function pageModified(text: string, page: string): void {
  slot.get()?.pageModified(String(text), String(page));
}

/**
 * `silverware.chart.defineFormats` (the API page's Space Lua): custom
 * formats, a definition, a list, or a function given the helpers that returns
 * them, usually a JS module of the space. The others defined; what is wrong
 * with any of them, which the API page shows as a notification.
 */
export function defineFormats(definitions: unknown): string | undefined {
  const { formats, problems } = formatsOf(definitions);
  return definedReport("Silverware Chart", "formats", problems, defineCustomFormats(formats));
}

/** Space Lua is loaded (again): the custom definitions made anew, those of before kept until this load gives them again or ends */
export function resetDefinitions(): void {
  customFormatsAnew();
}

/** Space Lua has loaded (the API page's block at -900): the definitions of before it did not give again taken off */
export function definitionsDone(): void {
  customFormatsDone();
}
