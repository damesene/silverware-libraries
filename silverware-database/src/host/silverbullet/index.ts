// Silverware Database in SilverBullet: what the library's pages call. The init
// page starts it (`init`: SilverBullet's API is the core's host, the other
// plugins' APIs handed over), draws each `silverware-database` block through
// `render` and runs the commands; the API page defines the user's own views, types and
// converters (`defineViews`, `defineTypes`, `defineConverters`), before
// `init`, as Space Lua loads.
import { host as coreHost, type Host, ownWidget, services } from "silverware-core";
import { iconsOf } from "../../../../shared/icons.tsx";
import { editorsOf } from "../../../../shared/editor.ts";
import { ASSETS, assetsOf } from "../../../../shared/assets.ts";
import { commandsOf, followedOnce, startPlugin } from "../../../../shared/entry.ts";
import { ICONS } from "../../../../shared/icons.tsx";
import { EDITOR } from "../../../../shared/editor.ts";
import { withImages } from "../../../../shared/silverbullet/embedimage.ts";
import { followLink } from "../../../../shared/silverbullet/links.ts";
import { LAYOUT, layoutOf } from "../../../../shared/layout.ts";
import { linesOf, linesUnder } from "../../../../shared/markdown/lines.ts";
import { type ConflictHost, openConflict } from "../../core/conflictdialog.tsx";
import type { ItemConflict } from "../../core/core.ts";
import type { Item } from "../../model/database.ts";
import { type CodeBlock, codeBlocksAlike } from "../../../../shared/pages/blocks.ts";
import { blockAt } from "../../../../shared/placed.ts";
import { pageChanges } from "../../../../shared/pages/changes.ts";
import { pageWriter, type PageWriter } from "../../../../shared/pages/writer.ts";
import type { Platform } from "../../../../shared/platform.ts";
import { DatabaseCore } from "../../core/core.ts";
import { Modules } from "../../core/module.ts";
import { documentsHost, platformDocuments } from "../../core/documents.ts";
import { mediaHost, type MediaSource } from "../../core/media.ts";
import { mentionsHost } from "../../core/mentions.ts";
import { DatabasePlace, VIEW_KEY, viewSettingPath } from "../../core/place.ts";
import { PlaceUi } from "../../core/placeui.ts";
import { STATE_KEYS } from "../../core/statekeys.ts";
import { openDeleteDatabase } from "../../core/deletedatabase.tsx";
import { SettingsDialog } from "../../core/settings.tsx";
import type { ConvertedView } from "../../core/converter.ts";
import { converters, followDefinitions, types, views } from "./definitions.ts";
import { BLOCK_LANGUAGE, BlockState, readBlock, writeBlock as blockWithState } from "./block.ts";
import { Handovers } from "./handovers.ts";
import { pressBeside } from "./presses.ts";
import { type Shown, ShownPlaces } from "./shown.ts";
import { blockPlaces } from "./places.ts";
import { silverBulletMedia } from "./media.ts";
import { layoutEntries, withLayout } from "./layout.ts";
import { databasePlatform, type Own } from "./platform.ts";
import { calculatingStore, type CalculatingStore } from "../../core/calculating.ts";
import { DatabasesData } from "../../core/data.ts";
import { signal } from "@preact/signals";
import { onFunctionsDefined } from "silverware-core/formulas";
import { inRankOrder } from "../../domain/rank.ts";
import { PagesStore } from "../../store/pages/store.ts";
import { BUILT_IN_MODULES } from "../../modules/builtin.ts";
import { errorText } from "../../../../shared/errors.ts";

export type { Own } from "./platform.ts";
export { defineConverters, defineTypes, defineViews, definitionsDone, resetDefinitions } from "./definitions.ts";

// A change of the definitions draws the places again; a custom type's failure is told (once each)
followDefinitions({ redraw: () => redrawAll(), tell: (problem) => app?.platform.ui.notify(`Silverware Database: ${problem}`, { type: "error" }) });

// The blocks shown, by their element: their places, let go while out of the page and drawn anew as they come back
const places = new ShownPlaces(startPlace, "swd-place");
let stopOpened: (() => void) | undefined;

// A place that wrote its block, by its page and the text it wrote: the place SilverBullet draws for that text takes over what
// it had open (a filter being typed, ⋯ at Group: core/placeui.ts), once, while it is recent (let go after, `tidy`)
const HANDOVER_MS = 10_000;
const handovers = new Handovers<DatabasePlace>(HANDOVER_MS);

type App = {
  readonly platform: Platform;
  readonly store: PagesStore;
  // The store's items with their formulas' values: what the places and the modules read (the core writes from the store)
  readonly calculated: CalculatingStore;
  // Each database's data, read once for every place showing it (core/data.ts), over the calculated store
  readonly data: DatabasesData;
  readonly core: DatabaseCore;
  readonly writer: PageWriter;
  readonly modules: Modules;
  // The files a value of files names, as SilverBullet and Silverware Assets give them (host/silverbullet/media.ts)
  readonly media: MediaSource;
  // The page a database made by a command goes beside (its root `<page>/db-<id>`)
  home: string;
};

let app: App | undefined;

// Custom functions defined from Space Lua (silverware.formulas.defineFunctions): the places shown read their items again,
// calculated by them, once for the definitions of one go (a script's calls one after another). Subscribed once per window:
// a module evaluated again (an update) stops the listener of before
let functionsQueued = false;
followedOnce("__silverwareDatabaseFunctions", () =>
  onFunctionsDefined(() => {
    if (functionsQueued) return;
    functionsQueued = true;
    setTimeout(() => {
      functionsQueued = false;
      for (const shown of places.all.values()) void shown.place?.refresh();
    });
  }),
);
let timer: ReturnType<typeof setInterval> | undefined;
// The page watched (elements back after writing, presses beside a block): stopped as Silverware Database starts again
let watching: (() => void) | undefined;
// A module evaluated again (an update) stops the watching of before (its timer, the page's observer, its presses
// beside a block, its page opened), as the functions' listener above: none of it left running beside the new one's
// (the places the module of before drew are its own, left as they were)
followedOnce("__silverwareDatabaseWatch", () => () => {
  if (timer !== undefined) clearInterval(timer);
  timer = undefined;
  watching?.();
  watching = undefined;
  stopOpened?.();
  stopOpened = undefined;
});
const COMMANDS: Readonly<Record<string, () => Promise<void>>> = {
  "Silverware Database: New database": newDatabase,
  // A database's block at the cursor: a database picked, or a new one (also the slash command /database)
  "Silverware Database: Insert database": insertDatabase,
  // The lines selected (or the cursor's line and those under it) made a new database, its block put under them
  "Silverware Database: Convert selection to database": convertSelection,
  // The last change of any database put back (a view's Undo puts back its own database's)
  "Silverware Database: Undo": async () => {
    await app!.core.undo();
    for (const shown of places.all.values()) void shown.place?.refresh();
  },
  // A database picked and deleted, asked first (as its ⋯ menu's Delete database…)
  "Silverware Database: Delete database": async () => {
    const { core, platform, store } = app!;
    const all = await store.databases();
    if (!all.length) return void platform.ui.notify("Silverware Database: there is no database to delete", { type: "error" });
    if (!platform.ui.pick) return void platform.ui.notify("Silverware Database: no picker here: delete a database from its menu (⋯)", { type: "error" });
    const picked = await platform.ui.pick("The database to delete", all.map((one) => ({ name: one.name, description: one.id, id: one.id })));
    if (picked) deleteDatabase(core, picked.id, picked.name);
  },
  "Silverware Database: Settings": async () => {
    const { platform } = app!;
    const { modules } = app!;
    await new SettingsDialog(document, { views, modules: modules.all, settings: platform.settings, ui: platform.ui, saved: () => void modules.start().then(redrawAll) }).open();
  },
};

/**
 * Started in SilverBullet as Space Lua loads: the other plugins' APIs taken from the core's services (started again
 * where one is offered later), SilverBullet's the core's host
 */
export function start(given: Host | undefined = coreHost()): void {
  void startPlugin({ title: "Silverware Database", host: given, services, wants: { icons: ICONS, editor: EDITOR, layout: LAYOUT, assets: ASSETS }, start: (host, taken) => init(taken, host) });
}

/** Started on the other plugins' APIs (`taken`: by `start`, a test's own) and SilverBullet's (`given`: the core's host; a test's own) */
export function init(taken: Own, given: Host | undefined = coreHost()): void {
  if (!given) throw new Error("Silverware Database: Silverware Core gave no host (its API page did not run)");
  // Space Lua loaded again: the places of before let go (their listeners with them), one tidying; the blocks shown are
  // taken over and drawn anew below (SilverBullet may keep their elements)
  const before = places.all;
  app?.modules.stop();
  for (const shown of before.values()) {
    shown.place?.destroy();
    shown.place = undefined;
    shown.ui = new PlaceUi();
  }
  if (timer !== undefined) clearInterval(timer);
  // (The page's changes not yet told taken first: an element forgotten given back meanwhile is drawn below with the others)
  places.takePending();
  watching?.();
  stopOpened?.();
  const pressed = ["mousedown", "mouseup", "click"] as const;
  for (const type of pressed) document.addEventListener(type, pressBeside, true);
  watching = () => {
    places.unwatch();
    for (const type of pressed) document.removeEventListener(type, pressBeside, true);
  };
  takenCalls = taken;
  hostCalls = given;
  registerLayout(taken);
  kept ??= keptParts(given);
  const { platform, store, calculated, data, writer, core, ui, own } = kept;
  // The files a value of files names: Silverware Assets' where it is installed, else SilverBullet's own
  const media = silverBulletMedia(
    { open: async (ref) => void (await platform.editor.open!(ref)), files: given.files },
    assetsOf(taken.assets),
    (url) => void window.open(url, "_blank", "noopener"),
  );
  const modulesMedia = mediaHost(media, store, platform.ui, document);
  const modules = new Modules(
    BUILT_IN_MODULES,
    {
      document,
      icons: iconsOf(platform.ui.icons),
      editors: editorsOf(platform.ui.editors),
      core,
      types,
      ui,
      database: (id) => calculated.database(id),
      schema: (id) => store.database(id),
      items: async (id) => (await calculated.items(id)).value,
      itemBodies: store.capabilities.itemBody,
      body: (id, item) => store.body(id, item.key),
      openDocument: async (item) => {
        const name = store.documentOf(item.key);
        if (!name || !platform.editor.open) return;
        try {
          await platform.editor.open(name);
        } catch (error) {
          platform.ui.notify(`"${item.name}" could not be opened: ${errorText(error)}`, { type: "error" });
        }
      },
      ...(platform.editor.href
        ? {
            documentHref: (item: Item) => {
              const name = store.documentOf(item.key);
              return name === undefined ? undefined : platform.editor.href!(name);
            },
          }
        : {}),
      // What an item's content draws in the peek's field: by Silverware Assets where it is installed (its files and their
      // links as the page draws them), else an embedded image alone
      fieldDrawing: (item) => {
        const name = store.documentOf(item.key);
        return name === undefined ? {} : withImages(assetsOf(taken.assets).fieldDrawing?.(name), name);
      },
      // A link pressed in an item's content followed as SilverBullet follows one in the page, from the item's document
      followLink: (markdown, item, how) => {
        const name = store.documentOf(item.key);
        if (name !== undefined) followLink(markdown, name, how, { navigate: (ref) => platform.editor.open!(ref), openTab: (url) => void window.open(url, "_blank", "noopener") });
      },
      showConflict: (conflict, done) =>
        openConflict(
          conflictHost(platform, () => {
            redrawAll();
            done();
          }),
          conflict,
        ),
      ...documentsHost(platformDocuments(platform), core.noun, platform.ui),
      ...mentionsHost(platform.editor, platform.ui),
      ...(modulesMedia ? { media: modulesMedia } : {}),
      // The page's look, Silverware Core's (read once, kept until it may have changed)
      editorLook: () => given.look.text(),
      onLookChanged: (listener) => given.look.onChanged(listener),
      // What an item's content field draws in the page's look, read as an item is shown: in a database's place in the page
      // (SilverBullet's rules for what a block renders reach it there: a table's cells, a task's box), else in its text
      fieldLook: () => given.look.at(document.querySelector<HTMLElement>(".cm-content .swd-place") ?? undefined),
      onChanged: (listener) => store.onChanged((change) => listener(change.database)),
      onDocumentOpened: (listener) => platform.editor.onOpened?.(listener) ?? (() => {}),
      refreshPlaces: (database) => {
        if (database === undefined) return redrawAll();
        for (const shown of places.all.values()) if (shown.place?.database === database) void shown.place.refresh();
      },
    },
    platform.settings,
  );
  app = Object.assign(own, { platform, store, calculated, data, core, writer, modules, media });
  // (One out of the page drawn anew as it is back, its still copy shown until then)
  for (const [element, shown] of before) {
    shown.away = !element.isConnected;
    // (Out now: its removal may have been among the changes dropped as the page's watching stopped above)
    if (shown.wrote && !element.isConnected) shown.wrote.out = true;
    if (element.isConnected) startPlace(element, shown);
  }
  places.watchWhereWaiting();
  stopOpened = platform.editor.onOpened?.((name) => places.pageOpened(name));
  // The modules on started (their settings read), the places drawn with what they add
  void modules.start().then(redrawAll);
  timer = setInterval(() => {
    handovers.prune();
    places.tidy();
  }, 5000);
}

// What is kept as Space Lua loads again (a setting saved, a space-lua block edited): the platform, the store, the writer and
// the core, so a change stays undoable while the window is open, and what a deletion removed, which only the writer's
// reports hold, is not lost with them. The platform calls the host's API and the other plugins' APIs taken last.
type Kept = Pick<App, "platform" | "store" | "calculated" | "data" | "writer" | "core"> & { readonly ui: Ui; readonly own: { home: string } };
type Ui = { readonly notify: Platform["ui"]["notify"]; readonly ask: (message: string) => Promise<boolean> };
let kept: Kept | undefined;

function keptParts(given: Host): Kept {
  // (The other plugins' APIs as the last load handed them over)
  const platform = databasePlatform(given, () => takenCalls ?? {});
  const own = { home: "" };
  // The host's writer handed to the page writer alone: one for the store, a key changed followed into the places, a
  // block put in
  const writer = pageWriter({ ...platform, writer: given.writer });
  const store = new PagesStore(platform, writer, { rootPage: (id) => (own.home ? `${own.home}/db-${id}` : `db-${id}`) });
  const ui: Ui = { notify: platform.ui.notify, ask: async (message: string) => (await platform.ui.ask?.(message)) ?? false };
  // (A key changed is followed into the places of every page, their blocks, as the views say what of their state names one)
  // A write left as it rests on what changed since it was shown: said until closed, its Show conflict the dialog of it
  const conflict = (one: ItemConflict) =>
    platform.ui.notify(one.problem, {
      type: "error",
      timeout: 0,
      actions: [{ name: "Show conflict", run: () => openConflict(conflictHost(platform, redrawAll), one) }],
    });
  const core = new DatabaseCore(store, types, { ...ui, conflict }, platform.space.noun, { store: blockPlaces(platform.space, writer), propertyMeta: (view) => views.named(view)?.propertyMeta ?? [] });
  const calculated = calculatingStore(store, types);
  return { platform, store, calculated, data: new DatabasesData(calculated), writer, core, ui, own };
}

/**
 * The places registered with Silverware Layout, where its API was taken (else nothing): it lays a place out at the
 * width its block keeps (`layout.width`), read from the text the place was drawn for and written as the place writes
 * its block. Again as Space Lua loads again: a provider of the same name replaces it
 */
function registerLayout(taken: Own): void {
  layoutOf(taken.layout).register({
    name: "silverware-database",
    selector: ".swd-place",
    kinds: [{ id: "database", name: "Database", align: "center" }],
    read: (element) => {
      const shown = places.all.get(element as HTMLElement);
      return shown ? layoutEntries(shown.current) : {};
    },
    write: async (element, changes) => {
      const shown = places.all.get(element as HTMLElement);
      if (!shown) return "this block was drawn before Silverware Database started again: reload the page";
      const text = withLayout(shown.current, changes);
      if (text === shown.current) return undefined;
      return (await writeBlock(element as HTMLElement, shown, shown.current, text)) ? undefined : "the block could not be written";
    },
  });
}

/** A block drawn: its element, its place made where it names a database */
export function render(body: string, page: string): HTMLElement {
  const element = document.createElement("div");
  element.className = "swd-place";
  element.dataset.testid = "swd-place";
  // (SilverBullet's ⋮ beside a widget offers nothing that fits a place: the core's `ownWidget`, silverware-core/src/host/silverbullet/widgetmenu.ts)
  ownWidget(element);
  if (!app) {
    element.append(note("Silverware Database is not started (its init page did not run)"));
    return element;
  }
  const shown: Shown = { page, body, current: body, place: undefined, outSince: undefined, ui: new PlaceUi() };
  places.all.set(element, shown);
  startPlace(element, shown);
  return element;
}

/** The commands, as the init page defines and runs them */
export const { commandNames, runCommand } = commandsOf(() => Object.entries(COMMANDS).map(([name, run]) => ({ name, run })));

/** The slash commands, each running a command: the init page defines them (`slashCommand.define`) */
export function slashCommands(): { name: string; description: string; command: string }[] {
  return [{ name: "database", description: "Show a database here, or make a new one", command: "Silverware Database: Insert database" }];
}

/**
 * A database's items for Space Lua (`silverware.database.items`), in their order by hand: each its values by key, a
 * formula's calculated (an error's its code) and the system's (Created, Modified) among them, its `name` and its page
 * (`ref`); none where there is no such database, Silverware Database has not started, or the index has it not yet
 */
export async function items(id: unknown): Promise<readonly Record<string, unknown>[] | undefined> {
  if (!app || typeof id !== "string") return undefined;
  const { calculated } = app;
  if (!(await calculated.database(id))) return undefined;
  return inRankOrder((await calculated.items(id)).value).map((item) => {
    const ref = calculated.documentOf(item.key);
    return { ...item.values, name: item.name, ...(ref === undefined ? {} : { ref }) };
  });
}

/** A block's place made and drawn (none where the block names no database) */
function startPlace(element: HTMLElement, shown: Shown): void {
  // (The place reads the items with their formulas' values; it writes through the core)
  const { calculated: store, data, core, platform } = app!;
  const id = readBlock(shown.current).get("id");
  if (typeof id !== "string" || !id) {
    element.replaceChildren(note("Name the database this block shows: id: <its id> (the command Silverware Database: New database makes one)"));
    return;
  }
  const state = new BlockState(shown.current, (body, text) => writeBlock(element, shown, body, text));
  // The place that wrote the text this one is drawn for: what it had open handed over, once
  const takeOver = () => {
    const key = JSON.stringify([shown.page, shown.current]);
    const handover = handovers.take(key);
    const ui = handover && handover.from !== shown.place ? handover.from.handOver() : undefined;
    if (ui) shown.ui = ui;
    return ui;
  };
  // (The place before it for this block over the window: this one so from its first drawing, no frame in the page
  // between. In the page, its first drawing is before the next frame, no blink as a sort is written: its database's data
  // held by the place before it, the settings as last read, core/place.ts)
  const before = handovers.get(JSON.stringify([shown.page, shown.current]));
  const overWindow = !!before && before.until > Date.now() && before.from !== shown.place && before.from.isOverWindow;
  shown.place = new DatabasePlace({ element, database: id, state, placeUi: shown.ui, store, data, definitions, core, types, views, converters: () => converters.all(), overWindow, settings: platform.settings, ui: platform.ui, editor: platform.editor, documents: platformDocuments(app!.platform), media: app!.media, moduleMenu: (place, menu) => app!.modules.placeMenu(place, menu), moduleTools: (place) => app!.modules.placeTools(place), placeDrawn: (place) => app!.modules.placeDrawn(place), openItem: (item, database, from, how) => app!.modules.openItem(item, database, from, how), editSource: () => void editSource(element, shown), deleteDatabase: (one, name) => deleteDatabase(core, one, name), takeOver });
  // (As tall as the place before it until it has drawn: SilverBullet after 3.0.1 lays the page out with its element put in,
  // empty still, so a page scrolled near its end was scrolled up)
  if (before && before.until > Date.now() && before.height > 0) {
    element.style.boxSizing = "border-box";
    element.style.minHeight = `${before.height}px`;
  }
  void shown.place.render().finally(() => {
    element.style.removeProperty("box-sizing");
    element.style.removeProperty("min-height");
    if (!element.getAttribute("style")) element.removeAttribute("style");
  });
}

/**
 * A block's text written anew through the page writer, where it is still as
 * read: the one of its page whose element this is, among the blocks alike (a
 * database shown twice the same) by its place in the text (`blockOf`)
 */
async function writeBlock(element: HTMLElement, shown: Shown, body: string, text: string): Promise<boolean> {
  const { writer, platform } = app!;
  const found = await blockOf(element, body);
  if (!found) return false;
  const { occurrence, of: inText } = found;
  // (The place drawn as the write starts: drawn anew meanwhile, from the text its element was rendered for, it is no longer the one that wrote)
  const place = shown.place;
  // The place drawn anew for the text written takes over from this one: told before the write, as SilverBullet may draw the
  // block anew before the write is done (a place over the window drawn so from its start); taken back where nothing was written
  const key = JSON.stringify([shown.page, text]);
  if (place) handovers.tell(key, place, element.offsetHeight);
  const report = await writer.write(pageChanges().page(shown.page, (p) => p.codeBlocks.replace(BLOCK_LANGUAGE, body, text, { occurrence, of: inText })).build());
  for (const left of report.skipped) platform.ui.notify(`Silverware Database: ${left.reason}`, { type: "error" });
  // Written: the block is its new text (SilverBullet draws it anew from it; the blocks alike are counted by it meanwhile)
  const written = report.written.length > 0 && shown.place === place;
  if (!written && place) handovers.forget(key, place);
  if (written) {
    shown.current = text;
    shown.wrote = { out: false };
    places.watch();
  }
  return report.written.length > 0;
}

/**
 * Which of the page's blocks an element is: the one alone of its text, else of those written alike the one its place
 * in the text falls in (SilverBullet's editor says it, `editor.posAtDOM`); else nothing guessed and said why
 */
async function blockOf(element: HTMLElement, body: string): Promise<{ readonly occurrence: number; readonly of: number; readonly block: CodeBlock } | undefined> {
  const { platform } = app!;
  if (!places.all.has(element)) {
    platform.ui.notify("Silverware Database: this block was drawn before Silverware Database started again: reload the page", { type: "error" });
    return undefined;
  }
  // (Its place asked as the text is read: an edit between would set one against the other)
  const [text, at] = await Promise.all([platform.editor.text(), hostCalls!.positionOf(element)]);
  const inText = codeBlocksAlike(String(text), BLOCK_LANGUAGE, body);
  const block = blockAt(inText, at);
  if (!block) {
    platform.ui.notify(inText.length ? "Silverware Database: this block is written the same as another of the page, and which of them it is cannot be told: tell them apart (a line of your own in one)" : "Silverware Database: this block is not in the page any more", { type: "error" });
    return undefined;
  }
  return { occurrence: inText.indexOf(block), of: inText.length, block };
}

/** The block's markdown shown to edit: the cursor put at the start of its text (SilverBullet shows a block with the cursor in it as text) */
async function editSource(element: HTMLElement, shown: Shown): Promise<void> {
  const found = await blockOf(element, shown.current);
  if (!found) return;
  await app!.platform.editor.moveCursor!(found.block.bodyFrom);
}

/** What a conflict's dialog is given: the page's document, a document opened and its address where the platform has them, `written` told once it is done */
function conflictHost(platform: Platform, written: () => void): ConflictHost {
  return {
    document,
    ...(platform.editor.open ? { open: (name: string) => void platform.editor.open!(name) } : {}),
    ...(platform.editor.href ? { href: platform.editor.href } : {}),
    written,
  };
}

// The definitions every place draws by: the views, types and modules defined again, the settings saved, a conflict
// written; each place drawn whole as it changes (docs/silverware-preact.md, *Three layers of state*, 1)
const definitions = signal(0);

function redrawAll(): void {
  definitions.value++;
}

/** The database's deletion opened (core/deletedatabase.tsx): asked, written, the places shown following it once written */
function deleteDatabase(core: DatabaseCore, id: string, name: string): void {
  const { platform } = app!;
  const { files, remove } = app!.media;
  openDeleteDatabase(
    {
      document,
      core,
      noun: core.noun,
      notify: (message) => platform.ui.notify(message),
      written: () => places.all.forEach((shown) => void shown.place?.refresh()),
      // (Its files offered with it where the space's files are listed and deleted)
      ...(files && remove ? { files: { list: async () => files(), remove } } : {}),
    },
    id,
    name,
  );
}

/** A database made by the command: its name asked, its root beside the page open, its block at the cursor */
async function newDatabase(): Promise<void> {
  const { core, platform } = app!;
  const name = await hostPrompt("The new database's name");
  if (!name?.trim()) return;
  app!.home = String(await platform.editor.documentName());
  const result = await core.createDatabase(name, [{ label: "Status", type: "select", params: { options: ["Todo", "Doing", "Done"] } }]);
  if ("problem" in result) return;
  await insertAtTheCursor(blockText(result.id));
}

/** A database's block as put in (the page writer sets it apart from what is around it by a blank line) */
const blockText = (id: string) => `\`\`\`${BLOCK_LANGUAGE}\nid: ${id}\n\`\`\``;

/**
 * The lines selected, whole (a cursor: its line with those under it), read by the converters; what one of them read
 * (picked where several read anything) made a new database beside the page, its block put under the lines, and the
 * lines selected again, so Delete takes them away where they are not wanted (docs/archive/silverware-database-converters.md)
 */
async function convertSelection(): Promise<void> {
  const { core, platform } = app!;
  const { editor, ui } = platform;
  if (!editor.selection || !editor.select) return void ui.notify("Silverware Database: this editor tells no selection", { type: "error" });
  const text = await editor.text();
  const selected = await editor.selection();
  const range = selected.from === selected.to ? linesUnder(text, selected.from) : wholeLines(text, selected.from, selected.to);
  const lines = text.slice(range.from, range.to);
  const read = converters.all().flatMap((converter) => {
    try {
      const converted = converter.read(lines);
      if (converted instanceof Promise) throw new Error("its read gives a promise: it is to give what it read at once");
      return converted?.items.length ? [{ converter, converted }] : [];
    } catch (error) {
      ui.notify(`Silverware Database: the converter "${converter.name}" failed: ${errorText(error)}`, { type: "error" });
      return [];
    }
  });
  if (!read.length) return void ui.notify("Silverware Database: nothing here to convert (select a list of tasks)", { type: "error" });
  let chosen = read[0]!;
  if (read.length > 1 && ui.pick) {
    const picked = await ui.pick("Convert the lines as", read.map((one, at) => ({ name: one.converter.label, description: one.converter.description ?? "", at })));
    if (!picked) return;
    chosen = read[picked.at]!;
  }
  const name = await hostPrompt("The new database's name");
  if (!name?.trim()) return;
  app!.home = String(await editor.documentName());
  const result = await core.createDatabaseOf(name, chosen.converted);
  if ("problem" in result) return;
  // Under the lines as they are now (changed meanwhile: at the cursor, nothing selected), a blank line between: a selection
  // touching the block shows its markdown, not the database
  const body = await convertedBlock(result.id, chosen.converted.view, result.keys);
  const block = `\`\`\`${BLOCK_LANGUAGE}\n${body}\n\`\`\``;
  const [page, now] = await Promise.all([editor.documentName(), editor.text()]);
  if (now.slice(range.from, range.to) !== lines) return insertAtTheCursor(block);
  // (Through the page writer, the page as now read: put after the lines' end, a blank line between, the lines' own
  // line break before it then)
  const problem = await insertBlock(String(page), range.to, block, now);
  if (problem) return void ui.notify(`Silverware Database: ${problem}: the database was made, its block not put in`, { type: "error" });
  await editor.select(range.from, range.to + 1);
}

/** A block put in at a place of a page as read (`read`), through the page writer's codeBlocks part: why it was not */
async function insertBlock(page: string, at: number, block: string, read: string): Promise<string | undefined> {
  try {
    return (await app!.writer.write(pageChanges().page(page, (p) => p.codeBlocks.insert(at, block, read)).build())).skipped[0]?.reason;
  } catch (error) {
    return errorText(error);
  }
}

/**
 * A database's block put in at the cursor through the page writer (a page changed meanwhile left alone, said), the cursor
 * put past its closing fence's line (on the fence, its markdown would show)
 */
async function insertAtTheCursor(block: string): Promise<void> {
  const { editor, ui } = app!.platform;
  const said = (problem: string) => ui.notify(`Silverware Database: ${problem}: the database's block was not put in`, { type: "error" });
  const cursor = editor.cursor;
  // (The cursor read with the text: an offset of that text)
  const [page, text, at] = await Promise.all([editor.documentName(), editor.text(), cursor ? Promise.resolve(cursor()).catch(() => undefined) : undefined]);
  if (at === undefined) return void said("the editor told no cursor");
  const problem = await insertBlock(String(page), at, block, String(text));
  if (problem) return void said(problem);
  const now = String(await editor.text());
  const start = now.indexOf(block, at);
  if (start < 0) return;
  const end = start + block.length;
  await editor.moveCursor?.(end + (now.startsWith("\r\n", end) ? 2 : now.startsWith("\n", end) ? 1 : 0));
}

/**
 * A converted database's block: its id, the view the converter asks for first where that view is there and on (else
 * none: the place shows the first on), grouped by the property it names under the key that property got (`keys`)
 */
async function convertedBlock(id: string, view: ConvertedView | undefined, keys: Readonly<Record<string, string>>): Promise<string> {
  const on = view !== undefined && views.named(view.name) !== undefined && (await app!.platform.settings.get(viewSettingPath(view.name, "enabled"), true)) !== false;
  const shown = on ? view : undefined;
  const groupBy = shown?.groupBy === undefined ? undefined : (keys[shown.groupBy] ?? shown.groupBy);
  return blockWithState(`id: ${id}`, {
    ...(shown ? { [VIEW_KEY]: shown.name } : {}),
    ...(shown && groupBy ? { [`${shown.name}.${STATE_KEYS.groupBy}`]: groupBy } : {}),
  }).replace(/\n+$/, "");
}

/** The lines `from`..`to` touches, whole: where the first starts and the last ends */
function wholeLines(text: string, from: number, to: number): { readonly from: number; readonly to: number } {
  const lines = linesOf(text, Math.min(from, to), Math.max(from, to));
  return { from: lines[0]!.from, to: lines.at(-1)!.to };
}

/** A database's block at the cursor: one of the space's picked, or New database… first (made as by its command) */
async function insertDatabase(): Promise<void> {
  const { platform, store } = app!;
  if (!platform.ui.pick) return newDatabase();
  const all = await store.databases();
  const picked = await platform.ui.pick("Show a database here", [
    { name: "New database…", description: "Made beside this page, shown here", id: undefined },
    ...all.map((one) => ({ name: one.name, description: one.id, id: one.id })),
  ]);
  if (!picked) return;
  if (picked.id === undefined) return newDatabase();
  await insertAtTheCursor(blockText(picked.id));
}

// The other plugins' APIs it started with last (each start takes them anew), and the host it started with:
// what is no part of the platform (a prompt, text typed at the cursor, a widget's place)
let takenCalls: Own | undefined;
let hostCalls: Host | undefined;
const hostPrompt = (message: string) => hostCalls?.prompt(message) ?? Promise.resolve(undefined);

function note(text: string): HTMLElement {
  const p = document.createElement("p");
  p.className = "swd-place-note";
  p.textContent = text;
  return p;
}
