// Silverware Chart entry point, loaded by the init page's Space Lua:
//   js.importFromSpace("Library/damesene/silverware-chart.js").start()
// then a code widget defined for each of `languages()`, rendering `render(…)`; SilverBullet's API and the page's edits
// are the core's host's (host/silverbullet/index.ts), Silverware Table's and Layout's APIs taken from the core's services.
import { host as coreHost, type Host, ownWidget, services } from "silverware-core";
import { bridgeOf } from "./host/silverbullet/index.ts";
import { LAYOUT, layoutOf } from "../../shared/layout.ts";
import { startWith } from "../../shared/services.ts";
import { TABLE, type Tables } from "../../shared/tables.ts";
import { type Bridge, missingBridgeFunctions, readSettings, type Settings } from "./bridge.ts";
import { Controller } from "./core/controller.ts";
import type { ChartConstructor } from "./core/drawn.ts";
import type { TableApi } from "./core/module.ts";
import { customFormatsAnew, defineCustomFormats, formatsOf } from "./custom.ts";
import { createModules } from "./modules.ts";

export const version = "0.1.0";

// One controller per window, even if the module is loaded again (e.g. after an update)
const GLOBAL_KEY = "__silverwareChart";
const slot = globalThis as unknown as Record<string, Controller | undefined>;

// Chart.js, a file beside the bundle (the library page's files: install it there), loaded the first time a chart is drawn
const loadChart = (): Promise<ChartConstructor> => import(new URL("./silverware-chart-chartjs.js", import.meta.url).href).then((m: { Chart: ChartConstructor }) => m.Chart);

// The core's host's events followed once per window (a module evaluated again stops those of before)
const EVENTS_KEY = "__silverwareChartEvents";

/**
 * Started in SilverBullet as Space Lua loads: its API the core's host (`given`), Silverware Table's and Layout's taken
 * from the core's services (started again where one is offered later); the page's edits followed from the host, once
 * per window
 */
export function start(given: Host | undefined = coreHost()): Promise<void> {
  if (!given) throw new Error("Silverware Chart: Silverware Core gave no host (its API page did not run)");
  const held = globalThis as unknown as Record<string, (() => void) | undefined>;
  held[EVENTS_KEY]?.();
  // (The text and the page's name asked together, as the init page's Lua read them one after the other)
  const { editor } = given.platform;
  held[EVENTS_KEY] = given.onModified(() => void Promise.all([editor.text(), editor.documentName()]).then(([text, page]) => pageModified(String(text), String(page)), () => {}));
  let started: Promise<void> = Promise.resolve();
  // (The start's promise given back to the core too, so a start again as a service comes later is caught there)
  startWith(services, "Silverware Chart", { table: TABLE, layout: LAYOUT }, ({ table, layout }) => (started = init(bridgeOf(given, { ...(table ? { table } : {}), ...(layout ? { layout } : {}) }))));
  return started;
}

/** Started on a bridge (SilverBullet's through `start`, a test's own) */
export async function init(bridge: Bridge): Promise<void> {
  const missing = missingBridgeFunctions(bridge);
  if (missing.length) {
    console.error(`Silverware Chart: its bridge lacks ${missing.join(", ")}`);
    for (const stop of writeListeners.splice(0)) stop();
    return;
  }
  const { replaceRange, getCursor, moveCursor, flash, filterBox } = bridge;
  const settings = await readSettings(bridge);
  // (The listeners the controller of before gave Silverware Table taken off: this one's modules give theirs)
  for (const stop of writeListeners.splice(0)) stop();
  startOn(document, settings, {
    getText: async () => String(await bridge.getText()),
    getCurrentPage: async () => String(await bridge.getCurrentPage()),
    readPage: async (name) => String(await bridge.readPage(name)),
    // The page open written by one edit; another page is not Silverware Chart's to write (its page writer's writes are of the page open)
    writer: replaceRange
      ? {
          replace: async (from, to, text) => void (await replaceRange(from, to, text)),
          write: (name) => Promise.reject(new Error(`${name} is not the page open`)),
        }
      : undefined,
    getCursor: getCursor ? async () => Number(await getCursor()) : undefined,
    moveCursor: moveCursor ? async (at) => void (await moveCursor(at)) : undefined,
    flash: flash ? (message, type) => void flash(message, type) : undefined,
    // SilverBullet's filter box gives back the option picked: found by the index it was given
    pick: filterBox
      ? async (label, options) => {
          const picked = (await filterBox(label, options.map((option, i) => ({ name: option.label, ...(option.hint ? { hint: option.hint } : {}), index: i })))) as { index?: unknown } | undefined;
          return typeof picked?.index === "number" ? picked.index : undefined;
        }
      : undefined,
    loadChart,
    table: tableApi(bridge.table),
    layout: layoutOf(bridge.layout),
    positionOf: bridge.positionOf,
    ...(bridge.onLookChanged ? { onLookChanged: bridge.onLookChanged } : {}),
  });
}

// What the controller running gave Silverware Table's writes, each taken off as another controller starts; kept for the
// window, as the controller is (a module evaluated again finds those of before)
const LISTENERS_KEY = "__silverwareChartWriteListeners";
const writeListeners = ((globalThis as unknown as Record<string, (() => void)[] | undefined>)[LISTENERS_KEY] ??= []);

/** Silverware Table's API as the modules take it, where it is installed: its listeners kept, to take them off */
function tableApi(table: Tables | undefined): TableApi | undefined {
  if (!table) return undefined;
  return {
    tables: async (text) => table.tables(text),
    onWrite: (listener) => void writeListeners.push(table.onWrite(listener)),
  };
}

/** The core and the modules on, over a host's API (SilverBullet's, or the playground's) */
export function startOn(doc: Document, settings: Settings, env: Omit<ConstructorParameters<typeof Controller>[1], "height">): Controller {
  const before = slot[GLOBAL_KEY];
  const controller = new Controller(doc, { ...env, height: settings.height });
  controller.setModules(createModules(settings, (name) => controller.hostFor(name)));
  slot[GLOBAL_KEY] = controller;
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
  return slot[GLOBAL_KEY]?.languages() ?? [];
}

/** A code block's element: its chart (or why it cannot be drawn); undefined where it is no chart (handed on) */
export function render(language: string, text: string, page: string, still = false): Promise<HTMLElement | undefined> {
  const controller = slot[GLOBAL_KEY];
  return (controller?.render(String(language), String(text), String(page), undefined, still) ?? Promise.resolve(undefined)).then((element) => {
    // (Space Lua loaded again while it was drawn: drawn by the controller started since, the one the page's charts are)
    if (slot[GLOBAL_KEY] !== controller) return render(language, text, page, still);
    // (SilverBullet's ⋮ beside a widget offers nothing that fits a chart: the core's `ownWidget`, silverware-core/src/host/silverbullet/widgetmenu.ts)
    if (element) ownWidget(element);
    return element;
  });
}

/** The commands' names, for the init page to define them (the modules' on) */
export function commandNames(): string[] {
  return slot[GLOBAL_KEY]?.commands().map((command) => command.name) ?? [];
}

/** A command run (the init page's commands call it) */
export async function runCommand(name: string): Promise<void> {
  await slot[GLOBAL_KEY]?.commands().find((command) => command.name === name)?.run();
}

/** The slash commands' words, for the init page to define them */
export function slashCommandNames(): { name: string; description: string }[] {
  return slot[GLOBAL_KEY]?.slashCommands().map((command) => ({ name: command.name, description: command.description ?? "" })) ?? [];
}

/** A slash command run (the init page's slash commands call it) */
export async function runSlashCommand(name: string): Promise<void> {
  await slot[GLOBAL_KEY]?.slashCommands().find((command) => command.name === name)?.run();
}

/** A block shown as code, where it is no chart and nothing drew its language before */
export function codeBlock(language: string, text: string): HTMLElement {
  const pre = document.createElement("pre");
  pre.className = "swc-code";
  const code = pre.appendChild(document.createElement("code"));
  code.textContent = String(text);
  code.dataset.language = String(language);
  return pre;
}

/** The page open was edited (the core's host: editor:pageModified): the charts on it follow their sources */
function pageModified(text: string, page: string): void {
  slot[GLOBAL_KEY]?.pageModified(String(text), String(page));
}

/**
 * `silverware.chart.defineFormats` (the API page's Space Lua): custom
 * formats, a definition, a list, or a function given the helpers that returns
 * them, usually a JS module of the space. The others defined; what is wrong
 * with any of them, which the API page shows as a notification.
 */
export function defineFormats(definitions: unknown): string | undefined {
  const { formats, problems } = formatsOf(definitions);
  const again = defineCustomFormats(formats);
  const lines = [
    ...(problems.length ? [`custom formats not defined: ${problems.join("; ")}`] : []),
    ...(again.length ? [`custom formats defined again (the last definition counts): ${again.join(", ")}`] : []),
  ];
  return lines.length ? `Silverware Chart: ${lines.join(". ")}` : undefined;
}

/** Space Lua is loaded (again): the custom definitions are made anew, replacing those of before */
export function resetDefinitions(): void {
  customFormatsAnew();
}
