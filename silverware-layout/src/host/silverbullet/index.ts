// Silverware Layout in SilverBullet: the API the widget plugins register their providers with (shared/layout.ts), and
// the app (app.ts) over SilverBullet's page (host/silverbullet/dom.ts), its store SilverBullet's: the settings in its
// configuration (saved into Library/Config), a page's own width in its frontmatter (through the page writer), this device's
// zoom in the browser. Its init page starts it (`start`: SilverBullet's API is the core's host, made its bridge by bridgeof.ts)
// and calls `pageLoaded` and `pageOpened`; the page edited is told by the core's host.
import { host as coreHost, type Host, ownWidget, services } from "silverware-core";
import { bridgeOf } from "./bridgeof.ts";
import { startWith } from "../../../../shared/services.ts";
import { EDITOR } from "../../../../shared/editor.ts";
import { TOOLBAR } from "../../../../shared/toolbar.ts";
import { type PageWriter, pageWriter } from "../../../../shared/pages/writer.ts";
import { LayoutApp, type LayoutStore } from "../../app.ts";
import { type Bridge, missingBridgeFunctions } from "../../bridge.ts";
import { Registry } from "../../core/registry.ts";
import { LAYOUT, type Layout } from "../../../../shared/layout.ts";
import { type FieldDrawer, type Rendered, type RenderedItem } from "../../../../shared/rendered.ts";
import { gridLinks } from "../../grid/core/links.ts";
import { GRID_MODES, isGridMode, isMoveMode, MOVE_MODES, moveIntoGrid, wrapInGrid } from "../../grid/build.ts";
import { gridTags } from "../../grid/core/tags.ts";
import { TWO_FINGER_TAP_COMMAND } from "./behaviour.ts";
import { gridRelations, gridTagObjects } from "./gridindex.ts";
import { gridRanges, Grids } from "../../grid/grids.ts";
import { gridProvider } from "../../grid/provider.ts";
import { watchEmbeddedGrids } from "./embeddedgrids.ts";
import { watchSyntaxMode, type SyntaxModeWatcher } from "../../../../shared/syntaxmode.ts";
import { isNarrow } from "../marks.ts";
import { holdShownLinkClicks } from "./links.ts";
import { SILVERBULLET_SYNTAX_PAGE, SYNTAX_OPTION } from "./syntaxmode.ts";
import { insertGridAtCursor, silverBulletGridHost, silverBulletPutHost } from "./grid.ts";
import { keepCursorOutOfGrids } from "./cursor.ts";
import { keepDeviceZoom, readDeviceZoom } from "../devicezoom.ts";
import { silverBulletPage } from "./dom.ts";
import { pageLayoutOf, writePageLayout } from "./page.ts";
import { silverBulletPlatform } from "../../../../shared/silverbullet/platform.ts";
import { DEFAULT_GUIDES, DEFAULT_MIN_PANE_WIDTH, keptGuides, PATHS, readSettings, readTextAlign, readSyntaxModeSettings, type Settings, type SyntaxModeSettings } from "../../model/settings.ts";
import { syntaxTab } from "../../ui/syntaxtab.ts";
import { cssWidth, readTextWidth } from "../../model/width.ts";

const LAYOUT_SETTINGS = "Silverware Layout: Settings";
const WRAP_IN_GRID = "Silverware Layout: Wrap in grid";
const MOVE_TO_GRID = "Silverware Layout: Move to grid";
// Silverware Layout's own block of Library/Config: the guides, a list, which the Configuration Manager's block would lose
// (the core's binding: configpage.ts)
const OWN_MARKER = "-- managed-by: silverware-layout";

// One registry per window: the module is imported once, so `api` is offered once, the same object as Space Lua loads
// again, and a provider registered again (its plugin started again) replaces its own. One app per window as well (its
// observers and listeners live as long), started again with each load of Space Lua
const registry = new Registry((message) => app.problem(message));
const app = new LayoutApp(document, silverBulletPage(document), registry);
// (The page's font shown at another size, a zoom: the grids read the page's look again, its headings' spacing)
app.fontSizeChanged = () => grids?.pageLookChanged();

/**
 * Silverware Layout's API, offered through Silverware Core's services (shared/layout.ts `LAYOUT`) as the module is
 * evaluated: the widgets' providers, and what its grids draw outside the editor (`rendered`, shared/rendered.ts)
 */
export const api: Layout = { ...registry.api(), rendered: renderedApi(), layOutAgain: () => app.layOutWidgets() };
services.offer(LAYOUT, api);

// The page's grids (docs/silverware-layout-grid.md), made as Silverware Layout starts
let grids: Grids | undefined;
// Who is told what the grids draw (shared/rendered.ts), the grids made or not yet
const renderedListeners = new Set<(items: readonly RenderedItem[]) => void>();
// What draws in a cell's field (embeds, links' icons), as the plugin drawing files registered it (none: images alone)
let fieldDrawer: FieldDrawer | undefined;

/** What the grids draw outside the editor and where it is in the page, for another plugin to decorate (shared/rendered.ts) */
function renderedApi(): Rendered {
  return {
    items: () => grids?.rendered.items() ?? [],
    ranges: (text) => gridRanges(text),
    onChange: (listener) => {
      renderedListeners.add(listener);
      return () => void renderedListeners.delete(listener);
    },
    drawInFields: (drawer) => {
      fieldDrawer = drawer;
      return () => {
        if (fieldDrawer === drawer) fieldDrawer = undefined;
      };
    },
  };
}

// The core's host's events followed once per window (a module evaluated again stops those of before)
const EVENTS_KEY = "__silverwareLayoutEvents";

/**
 * Started in SilverBullet as Space Lua loads: its API the core's host (`given`), Silverware Editor's taken from the
 * core's services (started again where it is offered later); the page edited followed from the host, once per window
 */
export function start(given: Host | undefined = coreHost()): Promise<void> {
  if (!given) throw new Error("Silverware Layout: Silverware Core gave no host (its API page did not run)");
  const held = globalThis as unknown as Record<string, (() => void) | undefined>;
  held[EVENTS_KEY]?.();
  held[EVENTS_KEY] = given.onModified(() => pageEdited());
  let started: Promise<void> = Promise.resolve();
  startWith(services, "Silverware Layout", { editor: EDITOR, toolbar: TOOLBAR }, ({ editor, toolbar }) => {
    // Wrap in grid and Move to grid as Silverware Toolbar's buttons, their mode a parameter, where it is there (defined
    // again, they replace Silverware Layout's own of before)
    const problem = toolbar?.defineActions("Silverware Layout", toolbarActions());
    if (problem) console.error(problem);
    // (Its promise given back to the core too, so a start again as a service comes later is caught there)
    return (started = init(bridgeOf(given, editor ? { editor } : {})));
  });
  return started;
}


/** Started on a bridge (SilverBullet's through `start`, a test's own) */
export async function init(bridge: Bridge): Promise<void> {
  const missing = missingBridgeFunctions(bridge);
  if (missing.length) {
    console.error(`Silverware Layout: its bridge lacks ${missing.join(", ")}`);
    return;
  }
  current = bridge;
  const writer = pageWriter(silverBulletPlatform(bridge));
  pages = writer;
  // One per window (its listeners live as long); its host the bridge handed over now, again with each start
  const host = silverBulletGridHost(bridge, writer, () => fieldDrawer);
  if (grids) grids.useHost(host);
  else {
    grids = new Grids(document, host);
    grids.rendered.onChange((items) => {
      for (const listener of renderedListeners) listener(items);
    });
    grids.start();
    // SilverBullet's cursor kept out of a grid's text by the arrows (its markdown would show in its place)
    keepCursorOutOfGrids(document, () => current ?? bridge);
    // A grid's width laid out as any widget's, registered as a widget plugin registers
    registry.register(gridProvider(grids));
    grids.onAttributes = () => app.layOutWidgets();
    grids.textEdges = () => app.textEdges();
    grids.view = () => app.view();
    grids.handleHidden = () => isNarrow(document);
    // The page's look changed (a theme switched, a style added: Silverware Core's look): what the grids take of it read again
    bridge.look?.onChanged(() => grids?.pageLookChanged());
    // A grid in a page embedded in this one, which SilverBullet shows as its text: drawn as the grid it is
    const drawing = grids;
    watchEmbeddedGrids(document, (text) => drawing.drawText(text));
    // The markdown shown as written (SilverBullet's mode): the grids hidden then, as the settings say (read as the
    // mode is asked, again as the tab saves them)
    syntaxWatcher = watchSyntaxMode<SyntaxModeSettings>(document, {
      page: SILVERBULLET_SYNTAX_PAGE,
      shown: () => current?.getUiOption?.(SYNTAX_OPTION),
      read: () => (current ? readSyntaxSettings(current) : MARKDOWN_DEFAULTS),
      same: (a, b) => a.hideGrids === b.hideGrids && a.clickPlacesCursor === b.clickPlacesCursor,
      marks: (settings) => ({ "data-swl-syntax-shown": settings.hideGrids, "data-swl-syntax-clicks": settings.clickPlacesCursor }),
      placesCursor: (settings) => settings.clickPlacesCursor,
      initial: MARKDOWN_DEFAULTS,
    });
    // A click on a link shown as its markdown (the caret in it) the cursor's, as the settings say (./host/silverbullet/links.ts)
    holdShownLinkClicks(document, () => markdownSettings.clickPlacesCursor);
    void readSyntaxSettings(bridge);
  }
  // The Markdown tab of the settings dialog, made as it opens
  app.dialogTabs = async () => [
    syntaxTab(document, await readSyntaxSettings(bridge), async (saved) => {
      await bridge.saveSettings!({ [PATHS.syntaxHides]: saved.hideGrids ? undefined : false, [PATHS.linkClicks]: saved.clickPlacesCursor ? undefined : false });
      markdownSettings = saved;
      savedUntil = Date.now() + 10_000;
      markLinkClicks(saved);
      syntaxWatcher?.settingsChanged(saved);
      return undefined;
    }),
  ];
  await app.start(silverBulletStore(bridge, writer));
}

/**
 * A grid drawn, as SilverBullet's custom syntax (the init page's `syntax.define`) asks with its body; before Silverware
 * Layout is started (no API handed over yet), its cells' markdown shown as text
 */
export function renderGrid(body: unknown): Promise<HTMLElement> | HTMLElement {
  // (SilverBullet's ⋮ beside a widget offers nothing that fits a grid: the core's `ownWidget`, silverware-core/src/host/silverbullet/widgetmenu.ts)
  if (grids) {
    const drawn = grids.render(String(body));
    if (drawn instanceof Promise) return drawn.then((element) => (ownWidget(element), element));
    ownWidget(drawn);
    return drawn;
  }
  const plain = document.createElement("pre");
  plain.className = "swl-grid-plain";
  plain.textContent = String(body);
  return plain;
}

/**
 * A page opened (editor:pageLoaded): its name and its frontmatter's `_layout.width` and `_layout.align` as the page's
 * meta has them, read by the init page's Lua and given here, so they are set at once, before the page is painted (each call of the
 * bridge from here is a promise answered later: reading the text took frames)
 */
export function pageLoaded(page: unknown, width: unknown, align?: unknown): void {
  app.pageLoaded(String(page), readTextWidth(width), readTextAlign(align));
  grids?.pageShown(String(page));
}

/** The page open read again from its text (as Silverware Layout starts, after an edit) */
export function pageOpened(): Promise<void> {
  return app.pageOpened();
}

/** The page edited (the core's host: editor:pageModified): its width read again once it is still a moment */
function pageEdited(): void {
  app.pageEdited();
  // A grid's `<grid>` line edited changes no body SilverBullet draws a grid anew for: its columns set again
  grids?.refreshSoon();
}

// The bridge handed over last, and its page writer (for the slash commands)
let current: Bridge | undefined;
let pages: PageWriter | undefined;
// What follows SilverBullet's markdown shown as written (its settings read as it checks the mode)
let syntaxWatcher: SyntaxModeWatcher<SyntaxModeSettings> | undefined;

/** The settings of the markdown shown as written, as SilverBullet's configuration has them */
async function readSyntaxSettings(bridge: Bridge): Promise<SyntaxModeSettings> {
  const read = await readSyntaxSettingsOnce(bridge);
  // (Just saved: held a while, SilverBullet loading its configuration again a moment after a save)
  if (Date.now() < savedUntil) return markdownSettings;
  markdownSettings = read;
  markLinkClicks(read);
  return read;
}
let savedUntil = 0;

// The page's markdown settings by default, and as last read (a click on a shown link asks them at once)
const MARKDOWN_DEFAULTS: SyntaxModeSettings = { hideGrids: true, clickPlacesCursor: true };
let markdownSettings: SyntaxModeSettings = MARKDOWN_DEFAULTS;

/** The root marked while a link shown as its markdown places the cursor */
function markLinkClicks(settings: SyntaxModeSettings): void {
  document.documentElement.toggleAttribute("data-swl-link-clicks", settings.clickPlacesCursor);
}

async function readSyntaxSettingsOnce(bridge: Bridge): Promise<SyntaxModeSettings> {
  if (!bridge.getConfig) return MARKDOWN_DEFAULTS;
  const [hides, clicks] = await Promise.all([bridge.getConfig(PATHS.syntaxHides, true), bridge.getConfig(PATHS.linkClicks, true)]);
  return readSyntaxModeSettings((path) => (path === PATHS.syntaxHides ? hides : path === PATHS.linkClicks ? clicks : undefined));
}

/**
 * A page being indexed (the init page's page:index listener): the relations of the links in its grids, its hashtags
 * there and their paragraphs, for the index (SilverBullet's own sees nothing in a grid); none where it has no grid
 */
export function gridIndexObjects(page: unknown, text: unknown, lastModified?: unknown): Record<string, unknown>[] | undefined {
  const source = String(text ?? "");
  if (!source.includes("<grid")) return undefined;
  const { tags, paragraphs } = gridTags(source);
  const objects = [...gridRelations(String(page), gridLinks(String(page), source), lastModified), ...gridTagObjects(String(page), tags, paragraphs)];
  return objects.length ? objects : undefined;
}

/** The slash commands, as the init page defines them */
export function slashCommands(): { name: string; description: string }[] {
  return [{ name: "grid", description: "Columns: a grid of two cells side by side" }];
}

/**
 * A slash command run: `/grid` puts a new grid at the cursor through the page writer (the page as read: one changed
 * meanwhile is left alone, said), the cursor in its first cell
 */
export async function runSlashCommand(name: string): Promise<void> {
  if (name === "grid" && current && pages) await insertGridAtCursor(current, pages);
}

/** The commands, as the init page defines them */
export function commandNames(): string[] {
  return [LAYOUT_SETTINGS, WRAP_IN_GRID, MOVE_TO_GRID];
}

export async function runCommand(name: string): Promise<void> {
  if (name === LAYOUT_SETTINGS) await app.openDialog();
  if (name === WRAP_IN_GRID) await wrapIn();
  if (name === MOVE_TO_GRID) await moveTo();
}

/** Move to grid: the selection's blocks, the mode given (a toolbar's button) or asked, the place picked in a grid */
function moveTo(given?: Parameters<typeof moveIntoGrid>[2]): Promise<void> {
  if (!current || !grids || !pages) return Promise.resolve();
  return moveIntoGrid(silverBulletPutHost(current, pages), grids, given);
}

/** Wrap in grid: the selection's blocks, the mode given (a toolbar's button) or asked */
function wrapIn(given?: Parameters<typeof wrapInGrid>[1]): Promise<void> {
  if (!current || !pages) return Promise.resolve();
  return wrapInGrid(silverBulletPutHost(current, pages), given);
}

/** Silverware Toolbar's actions (shared/toolbar.ts: defined as a user's are): Wrap in grid and Move to grid, their mode a parameter */
export function toolbarActions(): unknown[] {
  return [
    {
      name: "layoutWrapInGrid",
      label: "Wrap in grid",
      icon: "lucide:layout-grid",
      group: "Layout",
      keywords: ["grid", "new grid", "wrap", "put", "columns", "gallery", "side by side", "split"],
      // (Off in another plugin's field: a grid's cell holds no grid, a database's peek is another page's)
      enabled: (context: { readonly inField?: boolean }) => !context.inField,
      params: [{ key: "mode", label: "Mode", choices: [{ value: "", label: "Ask" }, ...GRID_MODES.map(({ mode, name }) => ({ value: mode, label: name }))] }],
      describe: (args: { readonly mode?: unknown }) => {
        const mode = GRID_MODES.find((one) => one.mode === args.mode);
        return mode ? `Wrap in grid: ${mode.name.toLowerCase()}` : undefined;
      },
      perform: (context: { readonly from: number; readonly to: number }, _editor: unknown, args: { readonly mode?: unknown } = {}) =>
        wrapIn({ ...(isGridMode(args.mode) ? { mode: args.mode } : {}), from: context.from, to: context.to }),
    },
    {
      name: "layoutMoveToGrid",
      label: "Move to grid",
      icon: "lucide:between-vertical-start",
      group: "Layout",
      keywords: ["grid", "existing grid", "move", "into", "columns", "cell", "cells"],
      enabled: (context: { readonly inField?: boolean }) => !context.inField,
      params: [{ key: "mode", label: "Mode", choices: [{ value: "", label: "Ask" }, ...MOVE_MODES.map(({ mode, name }) => ({ value: mode, label: name }))] }],
      describe: (args: { readonly mode?: unknown }) => {
        const mode = MOVE_MODES.find((one) => one.mode === args.mode);
        return mode ? `Move to grid: ${mode.name.toLowerCase()}` : undefined;
      },
      perform: (context: { readonly from: number; readonly to: number }, _editor: unknown, args: { readonly mode?: unknown } = {}) =>
        moveTo({ ...(isMoveMode(args.mode) ? { mode: args.mode } : {}), from: context.from, to: context.to }),
    },
  ];
}

/** What Silverware Layout reads and saves, SilverBullet's way */
function silverBulletStore(bridge: Bridge, writer: PageWriter): LayoutStore {
  // A setting saved into Library/Config as SilverBullet's Configuration Manager saves it (indexed, the configuration loaded again)
  const saveConfig = async (values: Readonly<Record<string, unknown>>, marker?: string) => void (await bridge.saveSettings!(values, marker));
  return {
    canSaveSettings: !!bridge.saveSettings,
    readSettings: () => settingsOf(bridge),
    readPage: async () => {
      const [page, text] = await Promise.all([bridge.getCurrentPage(), bridge.getText()]);
      const { width, align } = pageLayoutOf(String(text));
      return { page: String(page), width, align };
    },
    savePageLayout: async (page, layout) => writePageLayout(writer, page, String(await bridge.getText()), layout),
    // In the Configuration Manager's block of Library/Config (it shows it, Ctrl-,), as the other plugins save theirs
    saveTextWidth: (width) => saveConfig({ [PATHS.textWidth]: width ? cssWidth(width) : undefined }),
    // (Centred, the default, written as none)
    saveTextAlign: (align) => saveConfig({ [PATHS.textAlign]: align && align !== "center" ? align : undefined }),
    // In Silverware Layout's own block: a list, which the Configuration Manager would lose
    saveGuides: (guides) => saveConfig({ [PATHS.guides]: keptGuides(guides) }, OWN_MARKER),
    // (A table: in Silverware Layout's own block; none set, taken out)
    saveAlignments: (alignments) => saveConfig({ [PATHS.alignments]: Object.keys(alignments).length ? alignments : undefined }, OWN_MARKER),
    saveFont: (font) =>
      saveConfig({
        [PATHS.fontSize]: font.fontSize === undefined ? undefined : `${font.fontSize}px`,
        [PATHS.fontZoom]: font.fontZoom ? undefined : false,
        [PATHS.fontPinch]: font.fontPinch ? undefined : false,
        [PATHS.fontScaleFiles]: font.fontScaleFiles ? undefined : false,
      }),
    // (SilverBullet's own tap with two fingers, as its command does it: src/host/silverbullet/behaviour.ts)
    twoFingerTap: () => void Promise.resolve(bridge.invokeCommand?.(TWO_FINGER_TAP_COMMAND)).catch(() => undefined),
    readZoom: () => readDeviceZoom(window),
    keepZoom: (size) => keepDeviceZoom(window, size),
    confirm: async (question) => (bridge.confirm ? !!(await bridge.confirm(question)) : globalThis.confirm(question)),
    flash: (message, type) => void bridge.flash(message, type),
  };
}

/** The settings as configured (none read: the defaults) */
async function settingsOf(bridge: Bridge): Promise<Settings> {
  if (!bridge.getConfig) return { textWidth: undefined, textAlign: undefined, minPaneWidth: DEFAULT_MIN_PANE_WIDTH, guides: DEFAULT_GUIDES, fontSize: undefined, fontZoom: true, fontPinch: true, fontScaleFiles: true, alignments: {} };
  const values = new Map<string, unknown>();
  for (const path of Object.values(PATHS)) values.set(path, await bridge.getConfig(path, undefined));
  return readSettings((path) => values.get(path));
}
