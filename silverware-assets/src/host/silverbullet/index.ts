// Silverware Assets in SilverBullet: the files a page embeds and links decorated (decorate.ts) over SilverBullet's
// page (host/silverbullet/assets.ts), the types of file and actions registered (core/registry.ts: the built-in ones,
// Space Lua's through `defineTypes` and `defineActions`, core/defined.ts, our plugins' through `api`, shared/assets.ts).
// Silverware Layout, where it is installed, is used through its API alone (taken from Silverware Core's services): a
// medium's width by its handle (a provider registered, shared/layout.ts), what its grids draw outside the editor
// (shared/rendered.ts).
import { confirmed } from "../../../../shared/ask.ts";
import { LAYOUT, layoutOf } from "../../../../shared/layout.ts";
import { commandsOf, startPlugin } from "../../../../shared/entry.ts";
import { TOOLBAR } from "../../../../shared/toolbar.ts";
import { ICONS } from "../../../../shared/icons.tsx";
import { takeFileUrl, takeIcons } from "../../ui/definedicons.ts";
import { host as coreHost, type Dialogs, type Host, overlays, page, services } from "silverware-core";
import { type AddedFile, ASSETS, type Assets, type FilesPlace, type GivenFiles } from "../../../../shared/assets.ts";
import { pageWriter } from "../../../../shared/pages/writer.ts";
import { renderedOf } from "../../../../shared/rendered.ts";
import { type SyntaxModeWatcher, watchSyntaxMode } from "../../../../shared/syntaxmode.ts";
import type { AssetsHost, Own } from "../../host.ts";
import { registerBuiltins } from "../../builtin/index.ts";
import { LuaDefinitions } from "../../core/defined.ts";
import { AssetRegistry } from "../../core/registry.ts";
import { type ListedFile, movedPreviews, orphanedPreviews } from "../../core/stored.ts";
import { AssetDecorator, type AssetHost } from "../../decorate.ts";
import { bytesOf, factsOf, silverBulletAssetHost } from "./assets.ts";
import { documentUrl, namesOf } from "../../../../shared/silverbullet/space.ts";
import { listOf } from "../../../../shared/objects.ts";
import { ASSETS_PATH, type AssetSettings, readAssetSettings, readSyntaxModeSettings, storedAssetPaths, SYNTAX_PATHS, type SyntaxModeSettings, validatePreviewFolder } from "../../model/settings.ts";
import { SILVERBULLET_SYNTAX_PAGE } from "./syntaxmode.ts";
import { assetProvider } from "../../provider.ts";
import { mediaTabs } from "../../ui/mediatab.tsx";
import { markdownTab, SettingsWindow } from "../../ui/settingswindow.tsx";
import type { EditingSurface } from "../../../../shared/editor.ts";
import { folderOf, webNameOf, webUrlOf } from "../../core/insert.ts";
import { fieldAt, insertChosen, type InsertTarget, uploadBy, watchInserts, writeChosen } from "./insert.ts";
import { DIALOG_LOOK } from "../../ui/dialoglook.ts";
import { type InsertChoice, type InsertFile, openInsertDialog } from "../../ui/insertdialog.tsx";
import { showUploadProgress } from "../../ui/uploadprogress.tsx";
import { errorText } from "../../../../shared/errors.ts";

const SETTINGS = "Silverware Assets: Settings";
const CLEAN_UP = "Silverware Assets: Clean up previews";
// Silverware Assets' own block of Library/Config: its tables, which the Configuration Manager's block would lose (the core's binding: configpage.ts)
const OWN_MARKER = "-- managed-by: silverware-assets";

// The host started last (a problem told through it)
let current: AssetsHost | undefined;

/** A notification of the host started last (none before a start) */
function notify(message: string, type: "info" | "error"): void {
  current?.platform.ui.notify(message, { type });
}

/** A problem said to the user, the console's before a start */
function problem(message: string): void {
  if (current) notify(message, "error");
  else console.error(message);
}

// The types of file and the actions, one registry per window: the module is imported once, so `api` is the same object
// as Space Lua loads again, and a type registered again (its plugin's init page run again) replaces its own
const registry = new AssetRegistry(problem);
registerBuiltins(registry);

// The files drawn again as another plugin registers a type or an action (its init page may run after the page's files
// were drawn: a PDF's preview drawn as the browser's viewer before Silverware Assets PDF registered its own), once for a burst
// of them
const REDRAW_MS = 50;
let redraw: ReturnType<typeof setTimeout> | undefined;
registry.onChange(() => {
  clearTimeout(redraw);
  redraw = setTimeout(() => void decorator?.redecorateAll(), REDRAW_MS);
});


/** Silverware Assets' API, offered through Silverware Core's services (shared/assets.ts `ASSETS`) as the module is evaluated: types of file and actions */
export const api: Assets = {
  ...registry.api(),
  // (What is drawn in another plugin's field as the page draws it: a database's peek. Asked of the decorator as each is
  // drawn, none until the files are decorated: a field opened before draws them once they are)
  fieldDrawing: (page) => ({
    embed: (markdown) => decorator?.fieldDrawing(page).embed?.(markdown),
    linkIcon: (markdown) => decorator?.fieldDrawing(page).linkIcon?.(markdown),
    linkAfter: (markdown) => decorator?.fieldDrawing(page).linkAfter?.(markdown),
  }),
  // (Another plugin's files: a database's property of files. Each none's until the files are decorated: nothing drawn,
  // shown, uploaded nor deleted before)
  drawPreview: async (target, page, box, signal) => (decorator ? decorator.drawPreview(target, page, box, signal) : null),
  showFile: (target, page) => decorator?.showFile(target, page),
  insertFiles: (given, place) => uploadFiles(given, place),
  deleteFiles: async (paths) => (decorator ? decorator.deleteFiles(paths) : [...paths]),
};
services.offer(ASSETS, api);

// What Space Lua defines (`silverware.assets.defineTypes`, `defineActions`: the public way anyone extends Silverware
// Assets, our viewers too), registered in the same registry, made anew each load
const defined = new LuaDefinitions(registry);

/** Space Lua is loaded (again), the API page first: the definitions of before kept until this load gives them again or ends */
export function resetDefinitions(): void {
  defined.anew();
}

/** `silverware.assets.defineTypes`: types of file of a script's or another plugin's; what is wrong with any, which the API page shows as a notification */
export function defineTypes(definitions: unknown): string | undefined {
  return defined.types.define(definitions);
}

/** `silverware.assets.defineActions`: actions on files, as `defineTypes` takes types */
export function defineActions(definitions: unknown): string | undefined {
  return defined.actions.define(definitions);
}

/** Space Lua has loaded (the API page's last block): the definitions of before this load did not give again taken off */
export function definitionsDone(): void {
  defined.done();
  // (The settings may be others than the files were drawn by: SilverBullet after 3.0.1 starts a page on the Space Lua it
  // kept from before, the configuration page's too, and loads what was saved since a moment later. Those drawn with the
  // same are left as they are)
  void decorator?.redecorateAll().catch((error: unknown) => console.error("Silverware Assets: the files could not be drawn again", error));
}

// The files decorated, one per window (its observers live as long), its host made of the host started last
let decorator: AssetDecorator | undefined;
// What follows SilverBullet's markdown shown as written, one per window (its settings read as it checks the mode)
let syntaxWatcher: SyntaxModeWatcher<SyntaxModeSettings> | undefined;

/** The settings of the markdown shown as written, as SilverBullet's configuration has them */
async function readSyntaxSettings(host: AssetsHost): Promise<SyntaxModeSettings> {
  const hides = await host.platform.settings.get(SYNTAX_PATHS.hides, true);
  return readSyntaxModeSettings((path) => (path === SYNTAX_PATHS.hides ? hides : undefined));
}

// What files inserted decide in the event (host/silverbullet/insert.ts): the settings and the page as last read (each
// time the files are decorated, as a page opens, as the settings are saved)
let lastSettings: AssetSettings | undefined;
let lastPage: string | undefined;
// Files pasted, dropped and uploaded taken, one watch per window
let inserting: AbortController | undefined;
let insertDialogs: Dialogs | undefined;
// The largest file SilverBullet's space takes by default (MiB: its `maximumDocumentSize`, `plug-api/constants.ts`)
const MAX_DOCUMENT_MIB = 10;
/** The files chosen written, their upload told meanwhile in a panel at the window's bottom right: those written */
async function writeWithProgress(host: AssetsHost, drawing: AssetDecorator, settings: AssetSettings, chosen: readonly InsertChoice[]): Promise<readonly InsertChoice[]> {
  // (Those of the web linked are not uploaded: no row of theirs, no panel where all are)
  const uploaded = chosen.flatMap((one, index) => (one.url ? [] : [index]));
  const progress = uploaded.length
    ? showUploadProgress(
        document,
        uploaded.map((index) => {
          const one = chosen[index]!;
          return { name: one.path.slice(one.path.lastIndexOf("/") + 1), icon: drawing.insertTypeOf(one.file, one.path, settings).icon };
        }),
      )
    : undefined;
  try {
    return await writeChosen(host, chosen, (index, state) => progress?.state(uploaded.indexOf(index), state));
  } finally {
    progress?.finish();
  }
}

/** The files chosen written and put in */
function uploadChosen(host: AssetsHost, drawing: AssetDecorator, settings: AssetSettings, target: InsertTarget, chosen: readonly InsertChoice[]): void {
  void insertChosen(host, target, chosen, (some) => writeWithProgress(host, drawing, settings, some)).catch((error: unknown) => host.platform.ui.notify(`Silverware Assets: not inserted: ${errorText(error)}`, { type: "error" }));
}

/**
 * The insert dialog opened for these files (none: an upload, picked in it) in a folder; `done` given the files chosen
 * as Insert is pressed (none: cancelled), with what the dialog was opened by
 */
async function openDialog(
  files: readonly InsertFile[],
  folder: string,
  options: { readonly opener?: Node; readonly nameOnly?: boolean },
  done: (chosen: readonly InsertChoice[] | undefined, by: { readonly host: AssetsHost; readonly drawing: AssetDecorator; readonly settings: AssetSettings }) => void,
): Promise<boolean> {
  const host = current;
  const drawing = decorator;
  if (!host || !drawing) return false;
  const settings = heldOr(readAssetSettings(await host.platform.settings.get(ASSETS_PATH, undefined)).settings);
  const mib = Number(await host.platform.settings.get("maximumDocumentSize", MAX_DOCUMENT_MIB)) || MAX_DOCUMENT_MIB;
  insertDialogs ??= overlays.dialogs(document, DIALOG_LOOK);
  openInsertDialog(
    document,
    insertDialogs,
    files,
    {
      folder,
      maxBytes: mib * 1024 * 1024,
      now: () => new Date(),
      existing: async () => new Set(namesOf(await host.files.all()).map((path) => path.toLowerCase())),
      typeOf: (file, path) => drawing.insertTypeOf(file, path, settings),
      drawSample: (container, file, path, view, signal) => drawing.drawSample(container, file, path, view, signal),
      ...(options.opener ? { opener: options.opener } : {}),
      ...(options.nameOnly ? { nameOnly: true } : {}),
      // (Space: the space's files, pages and the previews kept left out; drawn from SilverBullet's files)
      spaceFiles: async () => namesOf(await host.files.all()).filter((path) => !path.endsWith(".md") && !path.startsWith("_")),
      urlOf: (path: string) => documentUrl(path),
    },
    (chosen) => done(chosen, { host, drawing, settings }),
  );
  return true;
}

/** The insert dialog opened for these files (none: an upload, picked in it), the files chosen written and put in */
async function openInsert(files: readonly InsertFile[], target: InsertTarget): Promise<void> {
  const page = target.kind === "page" ? target.page : (lastPage ?? "");
  // (A field of another plugin's: the dialog opened from it, so the focus there is not the field left)
  await openDialog(files, folderOf(page), target.kind === "surface" ? { opener: target.surface.element } : {}, (chosen, { host, drawing, settings }) => {
    // (A field of another plugin's given its focus back at once, as the dialog closes: else it is taken for left, a
    // grid's cell written and closed before the files are put in)
    if (target.kind === "surface") target.surface.focus();
    if (chosen?.length) uploadChosen(host, drawing, settings, target, chosen);
  });
}

/**
 * Files uploaded for another plugin (the API's `insertFiles`): the dialog of their names alone, opened from what has the
 * focus (a database's popup, which stays open under it: Silverware Core's `overlays.openedFrom`), the files given by an event its rows (an image's address on the
 * web found in what came with them); resolved once written with the targets a link names, undefined where cancelled.
 * Not ruled by the setting of SilverBullet's own pasting (`insert.enabled`): asked for by the plugin
 */
function uploadFiles(given: GivenFiles | undefined, place: FilesPlace): Promise<readonly AddedFile[] | undefined> {
  const url = given ? webUrlOf({ files: given.files.length, html: given.html ?? "", ...(given.uriList ? { uriList: given.uriList } : {}) }) : undefined;
  // (A link alone, no file: a row of it, its data fetched where it is kept in the space)
  const link = given && !given.files.length ? given.uriList?.split(/\r?\n/).find((one) => /^https?:\/\//i.test(one.trim()))?.trim() : undefined;
  const files: InsertFile[] = link ? [{ file: new File([], webNameOf(link)), source: "link", url: link, remote: true }] : (given?.files ?? []).map((file) => ({ file, source: given!.source, ...(url ? { url } : {}) }));
  return new Promise((resolve, reject) => {
    openDialog(files, place.folder, { nameOnly: true }, (chosen, { host, drawing, settings }) => {
      if (!chosen) return resolve(undefined);
      writeWithProgress(host, drawing, settings, chosen).then((written) => resolve(written.map((one) => ({ target: one.url ?? one.path, ...(one.title ? { title: one.title } : {}) }))), reject);
    })
      .then((opened) => opened || resolve(undefined))
      .catch(reject);
  });
}

/**
 * *File: Upload*, as the init page replaces it: Silverware Assets' (the insert dialog opened empty, its files picked
 * in it), SilverBullet's own where it is turned off (its plug's function), nothing on a page read-only (SilverBullet
 * lists no upload there; a command of Space Lua it lists still)
 */
export async function upload(): Promise<void> {
  const by = uploadBy(document, lastSettings?.insert.enabled ?? true);
  if (by === "silverbullet") return void (await current?.invokeFunction("editor.uploadFileCommand", {}));
  if (by === "assets" && lastPage !== undefined) await openInsert([], { kind: "page", page: lastPage });
}

/**
 * Silverware Toolbar's actions (shared/toolbar.ts: defined as a user's are): Upload file, into the field
 * it is run in (a grid's cell, a database's peek: the toolbar says which), else the page
 */
export function toolbarActions(): unknown[] {
  return [
    {
      name: "assetsUploadFile",
      label: "Upload file",
      icon: "lucide:paperclip",
      group: "Files",
      keywords: ["upload", "file", "image", "photo", "camera", "attach", "insert"],
      perform: async (_context: unknown, editor: { readonly field?: EditingSurface } | undefined) => {
        const field = editor?.field;
        if (field) return void (await openInsert([], { kind: "surface", surface: field }));
        await upload();
      },
    },
  ];
}

/**
 * Started in SilverBullet as Space Lua loads: its API the core's host (`given`), Silverware Layout's and Toolbar's taken
 * from the core's services (started again where one is offered later); the page opened followed from the host, once
 * per window, and read now (where files inserted go)
 */
export function start(given: Host | undefined = coreHost()): void {
  // (The page read now taken only where no page opened was told meanwhile: that one is newer)
  let told = false;
  void startPlugin({
    title: "Silverware Assets",
    host: given,
    services,
    wants: { layout: LAYOUT, toolbar: TOOLBAR, icons: ICONS },
    events: {
      key: "__silverwareAssetsEvents",
      follow: (host) => {
        const stop = host.platform.editor.onOpened!((name) => {
          told = true;
          pageLoaded(name);
        });
        void Promise.resolve(host.platform.editor.documentName()).then((name) => told || pageLoaded(name), () => {});
        return stop;
      },
    },
    start: (host, { layout, toolbar, icons }) => {
      takeIcons(icons);
      // (A type's icon file:<path>: the space's file as SilverBullet serves it, from the space's root whatever the page)
      takeFileUrl(documentUrl);
      // Upload file as Silverware Toolbar's button, where it is there (defined again, it replaces Silverware Assets' own)
      const problem = toolbar?.defineActions("Silverware Assets", toolbarActions());
      if (problem) console.error(problem);
      init(host, layout ? { layout } : {});
    },
  });
}

// The page told opened last (by `pageLoaded` alone: `lastPage` is read anew elsewhere too, which may come first)
let openedPage: string | undefined;

/**
 * The page opened (the core's host: `editor:pageLoaded`, and as Silverware Assets starts): where files inserted go.
 * Another than the one before: what acts on a file of the page left closed, the insert dialog too (the same page told
 * again leaves it)
 */
function pageLoaded(page: unknown): void {
  if (typeof page !== "string" || !page) return;
  if (openedPage !== undefined && page !== openedPage) {
    decorator?.pageLeft();
    // The insert dialog too, cancelled: its files never go into a page it was not opened for (the user's decision,
    // 2026-12-10); a file's side panel stays, it writes nothing into the page
    insertDialogs?.close();
  }
  openedPage = page;
  lastPage = page;
}

/** Started on the core's host (SilverBullet's through `start`, a test's the core's test host) and what is its own, again as Space Lua loads again */
export function init(given: AssetsHost, own: Own = {}): void {
  current = given;
  const layout = layoutOf(own.layout);
  const rendered = renderedOf(own.layout?.rendered);
  const writer = pageWriter({ editor: given.platform.editor, space: given.platform.space, writer: given.writer });
  const raw = silverBulletAssetHost(given, writer, document, rendered);
  const host: AssetHost = {
    ...raw,
    settings: async () => (lastSettings = heldOr(readAssetSettings(await raw.settings()).settings)),
    pageName: async () => (lastPage = await raw.pageName()),
    // (Read whenever the settings are: what files inserted decide in the event by)
  };
  const fresh = !decorator;
  if (decorator) decorator.useHost(host);
  else decorator = new AssetDecorator(document, host, registry);
  // A medium's width laid out by Silverware Layout's handle, as a widget's (registered again: the one of its name
  // replaced), laid out again as a frame is decorated
  layout.register(assetProvider(decorator));
  decorator.onDecorated = () => layout.layOutAgain?.();
  if (fresh) decorator.start();
  // Files and links to them drawn in the fields of Silverware Layout's grids as in the page (shared/rendered.ts `drawInFields`)
  const drawing = decorator;
  rendered.drawInFields?.((page) => drawing.fieldDrawing(page));
  // Files pasted, dropped and uploaded: Silverware Assets' dialog (docs/archive/silverware-assets-insert.md), as the settings say
  if (!inserting) {
    inserting = new AbortController();
    void Promise.resolve(given.platform.editor.documentName()).then((page) => (lastPage = String(page))).catch(() => undefined);
    void host.settings().catch(() => undefined);
    watchInserts(
      document,
      {
        enabled: () => lastSettings?.insert.enabled ?? true,
        surfaceOf: fieldAt,
        page: () => lastPage,
        open: (files, target) => void openInsert(files, target).catch((error: unknown) => problem(`Silverware Assets: ${errorText(error)}`)),
      },
      inserting.signal,
    );
  }
  // The markdown shown as written (Silverware Core's `page.syntaxMode`): the files hidden then, as the settings say (read
  // as the mode changes, again as Silverware Assets starts again and as the settings window saves them); made once per window
  if (syntaxWatcher) syntaxWatcher.readAgain();
  else
    syntaxWatcher = watchSyntaxMode<SyntaxModeSettings>(document, {
      page: SILVERBULLET_SYNTAX_PAGE,
      mode: page.syntaxMode,
      read: () => (current ? readSyntaxSettings(current) : { hideAssets: true }),
      same: (a, b) => a.hideAssets === b.hideAssets,
      marks: (settings) => ({ "data-swa-syntax-shown": settings.hideAssets }),
      initial: { hideAssets: true },
    });
}

// The settings just saved, held until SilverBullet's configuration gives them (it loads it again a moment after a
// save: read before, it is the one before), a while at most: the files drawn meanwhile by them (a preview into the new
// folder, not the old)
const SAVED_HELD_MS = 10_000;
let held: { readonly settings: AssetSettings; readonly until: number } | undefined;
function heldOr(read: AssetSettings): AssetSettings {
  if (held && (Date.now() > held.until || JSON.stringify(read) === JSON.stringify(held.settings))) held = undefined;
  return held ? held.settings : read;
}

/** The commands, as the init page defines and runs them */
export const { commandNames, runCommand } = commandsOf(() => [
  { name: SETTINGS, run: openSettings },
  { name: CLEAN_UP, run: () => cleanUpPreviews().catch((error: unknown) => notify(`Silverware Assets: previews not cleaned up: ${errorText(error)}`, "error")) },
]);

/** Files moved one by one (each read, written where it goes, taken out of where it was); those moved, and how many not */
async function moveFiles(host: AssetsHost, moves: readonly { readonly from: string; readonly to: string }[]): Promise<{ readonly moved: { readonly from: string; readonly to: string }[]; readonly failed: number }> {
  const moved: { readonly from: string; readonly to: string }[] = [];
  let failed = 0;
  for (const move of moves) {
    try {
      // (Nothing read as bytes: not written as an empty file, the original kept)
      const data = bytesOf(await host.files.read(move.from));
      if (!data) throw new Error(`${move.from} could not be read`);
      await host.files.write(move.to, data);
      try {
        await host.files.remove(move.from);
      } catch (error) {
        // (The original not taken away: its copy is, so the file is in one place, the old)
        await host.files.remove(move.to).catch(() => undefined);
        throw error;
      }
      moved.push(move);
    } catch {
      failed++;
    }
  }
  return { moved, failed };
}

/**
 * The previews' folder renamed (the settings saved): its previews (only theirs: the folder may hold the user's files
 * too) moved under the new folder, then the setting saved by `save`. One that cannot be moved, or the setting not
 * saved: those moved put back, the folder not changed, why said (as text: the settings window says it). Nothing kept,
 * or no way to list the space's files: the setting saved alone
 */
async function movePreviewFolder(host: AssetsHost, from: string, to: string, save: () => Promise<void>): Promise<string | undefined> {
  const moves = movedPreviews(namesOf(await host.files.all()), from, to);
  const { moved, failed } = await moveFiles(host, moves);
  const putBack = () => moveFiles(host, moved.map((one) => ({ from: one.to, to: one.from })));
  // (Those that could not be put back said: left in the new folder, which nothing reads then)
  const leftIn = async () => {
    const back = await putBack();
    return back.failed ? ` (${back.failed} left in ${to})` : "";
  };
  if (failed) return `${failed} preview${failed === 1 ? "" : "s"} could not be moved to ${to}: the folder is not changed${await leftIn()}`;
  try {
    await save();
  } catch (error) {
    const left = await leftIn();
    throw new Error(`${errorText(error)}${left}`);
  }
  // (Previews made meanwhile, into the old folder as they were drawn: moved after them)
  await moveFiles(host, movedPreviews(namesOf(await host.files.all()), from, to));
  if (moved.length) host.platform.ui.notify(`Silverware Assets: ${moved.length} preview${moved.length === 1 ? "" : "s"} moved to ${to}`, { type: "info" });
  return undefined;
}

/** The previews kept of files gone (deleted, renamed) or of their versions gone (replaced) taken away, said how many (core/stored.ts) */
async function cleanUpPreviews(): Promise<void> {
  const host = current;
  if (!host) return;
  const listed = await host.files.all();
  const metas = listOf(listed) ?? [];
  const files = metas.flatMap((meta: unknown): ListedFile[] => {
    const name = (meta as { name?: unknown } | null)?.name;
    if (typeof name !== "string") return [];
    const facts = factsOf(meta);
    return [{ name, ...(facts ? { facts } : {}) }];
  });
  const folder = heldOr(readAssetSettings(await host.platform.settings.get(ASSETS_PATH, undefined)).settings).previewFolder;
  const gone = orphanedPreviews(files, folder);
  let failed = 0;
  // (Each on its own: one that fails, the rest still taken away)
  for (const path of gone) {
    try {
      await host.files.remove(path);
    } catch {
      failed++;
    }
  }
  const done = gone.length - failed;
  host.platform.ui.notify(
    done ? `Silverware Assets: ${done} preview${done === 1 ? "" : "s"} of files gone or changed taken away${failed ? `, ${failed} not` : ""}` : failed ? `Silverware Assets: ${failed} previews could not be taken away` : "Silverware Assets: no preview of a file gone or changed",
    { type: failed ? "error" : "info" },
  );
}

// The settings window, made as it is first opened
let settingsWindow: SettingsWindow | undefined;

/** The settings window: the settings as configured, the types and actions registered; saved into Library/Config */
async function openSettings(): Promise<void> {
  const host = current;
  const shown = decorator;
  if (!host || !shown) return;
  const { settings: configured, ui } = host.platform;
  // Saved as SilverBullet's Configuration Manager saves (the configuration page, loaded again), or into Silverware
  // Assets' own block by its `marker`
  const save = async (values: Readonly<Record<string, unknown>>, marker?: string) => void (await (marker ? host.settingsIn(marker) : configured).save!(values));
  const [settings, syntax] = await Promise.all([readAssetSettings(await configured.get(ASSETS_PATH, undefined)).settings, readSyntaxSettings(host)]);
  const input = {
    settings,
    types: registry.types.all.map(({ name, label, icon, document, storesPreview }) => ({ name, label: label ?? name, icon, document: !!document, storesPreview: !!storesPreview })),
    // (Those of a gesture: a menu's own, a copy, no click's)
    actions: registry.actions.all.filter((action) => action.gesture !== false).map(({ name, label }) => ({ name, ...(label ? { label } : {}) })),
    // (The command's own clean-up, from the Files tab's Saved previews)
    cleanUp: async (): Promise<void> => void (await cleanUpPreviews().catch((error: unknown) => notify(`Silverware Assets: previews not cleaned up: ${errorText(error)}`, "error"))),
  };
  settingsWindow ??= new SettingsWindow(document);
  settingsWindow.open(
    [
      ...mediaTabs(input, async (saved) => {
        // The previews' folder changed: checked, what it holds moved there first (the setting saved after, so the
        // previews are found where it says)
        const problem = validatePreviewFolder(saved.previewFolder);
        if (problem) return problem;
        const write = async () => {
          await save(storedAssetPaths(saved), OWN_MARKER);
          held = { settings: saved, until: Date.now() + SAVED_HELD_MS };
          // (Files inserted decide by them at once: a page with no file asks the settings of no one)
          lastSettings = saved;
        };
        if (saved.previewFolder === settings.previewFolder) await write();
        else {
          const notMoved = await movePreviewFolder(host, settings.previewFolder, saved.previewFolder, write);
          if (notMoved) return notMoved;
        }
        await shown.redecorateAll();
        return undefined;
      }),
      markdownTab(syntax, async (saved) => {
        await save({ [SYNTAX_PATHS.hides]: saved.hideAssets ? undefined : false });
        syntaxWatcher?.settingsChanged(saved);
        return undefined;
      }),
    ],
    { canSave: !!configured.save, confirm: (question) => confirmed(ui, question) },
  );
}
