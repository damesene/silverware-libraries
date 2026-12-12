// SilverBullet's API handed over once (docs/silverware-core.md, *Services* B): the core's API page hands it each load
// (`silverBulletApi`) and tells the events every plugin follows (`silverBulletEvent`), and the core makes one host of it
// (src/host.ts) for every plugin's binding. The one place that knows what SilverBullet's API is called and what it
// answers; each member calls what the last load handed over (each load of Space Lua starts from an empty configuration:
// its functions are made anew).
import { CONFIG_PAGE, saveConfigPage, withConfigSettings } from "./configpage.ts";
import type { Choice, IndexChange, IndexedObject, Platform, Settings } from "../../../../shared/platform.ts";
import { positionOf } from "./position.ts";
import { keepFocusFromHost } from "./focuskept.ts";
import { keepFromWidgetMenu } from "./widgetmenu.ts";
import { answeredKeepingFocus } from "./promptfocus.ts";
import { settledIndex } from "./settledindex.ts";
import { lookSideOf } from "./look.ts";
import { pageLook } from "../../look.ts";
import { listOf } from "../../../../shared/objects.ts";
import { namesOf } from "../../../../shared/silverbullet/space.ts";
import type { Host } from "../../host.ts";

type Actions = readonly { readonly name: string; readonly run: () => unknown }[];

/** What the core's API page hands over, each SilverBullet's own function or a few lines of Lua around it */
export type SilverBulletApi = {
  getCurrentPage(): Promise<string>;
  getText(): Promise<string>;
  replaceRange(from: number, to: number, text: string): Promise<void>;
  getCursor?(): Promise<number>;
  getSelection?(): Promise<{ readonly from: number; readonly to: number }>;
  setSelection?(from: number, to: number): Promise<void>;
  moveCursor?(at: number, center?: boolean): Promise<void>;
  // The keyboard's focus given to the editor
  focus?(): Promise<void>;
  // The editor's own undo and redo
  undo?(): Promise<void>;
  redo?(): Promise<void>;
  // SilverBullet's UI loaded anew (editor.reloadUI)
  reloadUI?(): Promise<void>;
  // One of its commands run by name (editor.invokeCommand), one of its UI options (editor.getUiOption)
  invokeCommand?(name: string): Promise<void>;
  getUiOption?(name: string): Promise<unknown>;
  // Where an element of the editor is in the page's text (editor.posAtDOM, public from 3.0)
  posAtDOM?(element: Element): Promise<unknown>;
  navigate(ref: string): Promise<void>;
  // SilverBullet's Mention Inbox opened on an identity (`@` and the name in lower case), the focus left in the editor
  // (editor.openNavigator); none where it has no such view
  openMentions?(identity: string): Promise<void>;
  readPage(name: string): Promise<string>;
  writePage(name: string, text: string): Promise<void>;
  deletePage(name: string): Promise<void>;
  // Every page's name, every file's path (not the pages')
  listPages(): Promise<unknown>;
  listDocuments?(): Promise<unknown>;
  deleteDocument?(path: string): Promise<void>;
  // A document's meta (space.getDocumentMeta: its size, lastModified), a file's (space.getFileMeta: its time of change, its
  // content not read), a document read and written (space.readDocument, space.writeDocument: a Uint8Array), every file
  // (space.listFiles: their meta, the folders listDocuments leaves out too)
  getDocumentMeta?(path: string): Promise<unknown>;
  getFileMeta?(path: string): Promise<unknown>;
  readDocument?(path: string): Promise<unknown>;
  writeDocument?(path: string, data: Uint8Array): Promise<void>;
  listFiles?(): Promise<unknown>;
  // A plug's function run (system.invokeFunction); the page open read again from the space (editor.reloadPage)
  invokeFunction?(name: string, ...args: unknown[]): Promise<unknown>;
  reloadPage?(): Promise<void>;
  // index.renamePageCommand (links followed), index.renamePrefixCommand without asking: the same answer whether renamed or not
  renamePage(from: string, to: string): Promise<unknown>;
  renamePrefix(from: string, to: string): Promise<unknown>;
  // The index's objects of a tag (`query[[from index.tag(tag)]]`)
  queryTag(tag: string): Promise<unknown>;
  // Whether no page is queued or being indexed (`mq.getQueueStats("indexQueue")`), one counted as being indexed taken
  // for none where `done` says so (its file's path, the time it was taken: its lease's)
  indexIdle?(done?: (path: string, taken: number) => boolean): Promise<boolean>;
  // Done once no page is queued or being indexed (mq.awaitEmptyQueue("indexQueue"))
  awaitIndex?(): Promise<void>;
  // `actions`: buttons on the notification (its Lua makes each a Lua function calling `run`)
  flash(message: string, type: "info" | "error", options?: { readonly timeout?: number; readonly actions?: Actions }): void;
  // `destructive`: its button says something is lost (SilverBullet's editor.confirm)
  confirm(message: string, options?: { readonly destructive?: boolean }): Promise<boolean>;
  prompt(message: string, value?: string): Promise<string | undefined>;
  // SilverBullet's filter box (editor.filterBox): the option picked, nothing where none was; `hint` under its field
  filterBox?(label: string, options: readonly { readonly name: string; readonly description?: string; readonly hint?: string; readonly index: number }[], hint?: string): Promise<unknown>;
  getConfig(path: string, fallback: unknown): Promise<unknown>;
  // SilverBullet's commands and their shortcuts (system.listCommands)
  listCommands?(): Promise<unknown>;
  // Markdown rendered as the page renders it (markdown.markdownToHtml; `expand`, `positions`: its options `expand`,
  // `annotationPositions`, each set only where true)
  renderMarkdown?(text: string, expand?: boolean, positions?: boolean): Promise<string>;
  // The configuration page written as the Configuration Manager writes it (synced, indexed, the configuration loaded
  // again); `set`: written and indexed, the configuration not loaded again, these values set in it as it is (config.set)
  saveConfigPage(text: string, set?: Readonly<Record<string, unknown>>): Promise<void>;
};

/** Why a name cannot be a page's (SilverBullet's `isValidName`): undefined where it can */
export function validatePageName(name: string): string | undefined {
  if (/[@#|<>$]/.test(name) || name.includes("[[") || name.includes("]]")) return `"${name}" holds a character a page's name cannot: @ # | < > $ [[ ]]`;
  if (/^[.^]/.test(name)) return `"${name}" starts with . or ^, which a page's name cannot`;
  if (/\.[A-Za-z0-9]+$/.test(name)) return `"${name}" ends as a file's extension would, which makes it no page`;
  return undefined;
}

/**
 * A page SilverBullet keeps for itself by where it is: a library page, under `Library/` (its `isLibraryPage`,
 * plug-api/lib/library_pages.ts, from its 3.0). `Library` alone and `LibraryNotes/x` are not.
 */
export function isLibraryPage(name: string): boolean {
  return name.startsWith("Library/");
}

/** The events the core's API page tells: SilverBullet's names, each with the page it is of where it has one */
export type SilverBulletEvent = "editor:pageLoaded" | "editor:pageModified" | "page:index" | "page:indexed" | "page:deleted" | "mq:emptyQueue:indexQueue" | "system:ready";

/** Listeners of one kind, each told; the function given back stops one */
function listeners<T extends unknown[]>(): { add(listener: (...args: T) => void): () => void; tell(...args: T): void; readonly size: number } {
  const set = new Set<(...args: T) => void>();
  return {
    add: (listener) => {
      set.add(listener);
      return () => void set.delete(listener);
    },
    tell: (...args) => {
      for (const listener of [...set]) listener(...args);
    },
    get size() {
      return set.size;
    },
  };
}

/** The host over SilverBullet's API, and where the core's API page hands that API (each load) and tells its events */
export function silverBulletHost(): {
  readonly host: Host;
  readonly handed: (api: SilverBulletApi) => void;
  readonly told: (event: SilverBulletEvent, page?: string) => void;
} {
  let latest: SilverBulletApi | undefined;
  // (Each call to the last load's function; a promise refused where none was handed over. No `then`: not taken for a
  // promise where awaited)
  const api = new Proxy({} as SilverBulletApi, {
    get: (_, member) =>
      member === "then"
        ? undefined
        : async (...args: unknown[]) => {
            if (!latest) throw new Error("Silverware Core: SilverBullet's API was not handed over (its API page did not run)");
            return (latest[member as keyof SilverBulletApi] as (...args: unknown[]) => unknown)(...args);
          },
  });
  const opened = listeners<[string]>();
  const edited = listeners<[string]>();
  const modified = listeners<[]>();
  const changed = listeners<[IndexChange]>();
  // The index read only whole, its changes told early and again whole (settledindex.ts); with no queue handed over,
  // the index taken as whole. SilverBullet 3.0.0 counts a page as being indexed after it is (seen 2026-12-06: a change
  // never told whole, its write never shown): one taken by a worker of the page before, reloaded as it indexed it (kept
  // until requeued 10 s on, or dropped with no emptying told: `requeueTimeouts`), and one taken twice at once, by two
  // workers after its plugs were loaded again (`MQHook.reloadQueues`), indexed and acknowledged by one, the other's
  // entry left. So a page taken before this window's page was loaded (none of its workers' then), or before its last
  // indexing ended (`page:indexed`, after its indexers stored its objects), is not waited for.
  const started = globalThis.performance?.timeOrigin ?? 0;
  const indexed = new Map<string, number>();
  const done = (path: string, taken: number) => taken < started || (path.endsWith(".md") && (indexed.get(path.slice(0, -3)) ?? -Infinity) > taken);
  const index = settledIndex(
    async (tag) => (listOf(await api.queryTag(tag)) ?? []) as IndexedObject[],
    async () => (latest?.indexIdle ? Boolean(await latest.indexIdle(done)) : true),
    (change) => changed.tell(change),
  );
  const ready = listeners<[]>();
  const names = async () => namesOf(await api.listPages());
  // A rename checked by what the space has after it: SilverBullet answers the same whether it renamed or not
  const renamed = async (from: string, to: string) => {
    await api.renamePage(from, to);
    const now = new Set(await names());
    return now.has(to) && !now.has(from) ? {} : { problem: `"${from}" was not renamed to "${to}" (a name taken, or one a page cannot have)` };
  };
  // Settings saved into a block of the configuration page (configpage.ts); `reload` false: the values set in
  // SilverBullet's configuration as it is, not loaded again (which starts every plugin anew)
  const settingsIn = (marker?: string): Settings => ({
    get: (path, fallback) => api.getConfig(path, fallback),
    save: (values, options) =>
      saveConfigPage({ readPage: (name) => api.readPage(name), saveConfigPage: (text) => api.saveConfigPage(text, options?.reload === false ? values : undefined) }, (text) => withConfigSettings(text, values, marker)),
  });
  const platform: Platform = {
    editor: {
      documentName: () => api.getCurrentPage(),
      text: () => api.getText(),
      cursor: async () => {
        if (!latest?.getCursor) throw new Error("SilverBullet gives no cursor here");
        return latest.getCursor();
      },
      moveCursor: async (at, center) => void (await latest?.moveCursor?.(at, center)),
      selection: async () => (latest?.getSelection ? latest.getSelection() : { from: 0, to: 0 }),
      select: async (from, to) => void (await latest?.setSelection?.(from, to)),
      focus: async () => void (await latest?.focus?.()),
      undo: async () => void (await latest?.undo?.()),
      redo: async () => void (await latest?.redo?.()),
      open: (ref) => api.navigate(ref),
      openMention: async (name) => void (await latest?.openMentions?.(`@${name.replace(/^@/, "").toLowerCase()}`)),
      // (As SilverBullet's own links: relative to its <base>, so it is right under a prefix too; encodePageURI in its
      // plug-api/lib/ref.ts, the name's folders kept)
      href: (name) => encodeURIComponent(name).replace(/%2F/g, "/"),
      // (The text read only where someone listens: told on every change typed)
      onEdited: (listener) => edited.add(listener),
      onOpened: (listener) => opened.add(listener),
    },
    space: {
      read: (name) => api.readPage(name),
      list: names,
      remove: (name) => api.deletePage(name),
      validateName: validatePageName,
      noun: { one: "page", many: "pages" },
      folderSeparator: "/",
      rename: renamed,
      renamePrefix: async (from, to) => {
        await api.renamePrefix(from, to);
        // (Under it: in its folder, not a page whose name only starts so, `db-tasks2` beside `db-tasks`)
        return (await names()).some((name) => name.startsWith(`${from}/`)) ? { problem: `pages under "${from}" were not all renamed` } : {};
      },
    },
    index: {
      objects: (tag) => index.objects(tag),
      onChanged: (listener) => changed.add(listener),
    },
    ui: {
      // (Its timeout and buttons where given, nothing else: SilverBullet's defaults for what is not)
      notify: (message, options) => {
        const more = { ...(options?.timeout === undefined ? {} : { timeout: options.timeout }), ...(options?.actions?.length ? { actions: options.actions } : {}) };
        // (Not awaited: a notification refused, none handed over yet, is no error of the page's)
        void Promise.resolve(api.flash(message, options?.type ?? "info", Object.keys(more).length ? more : undefined)).catch(() => {});
      },
      ask: (message, options) => answeredKeepingFocus(() => api.confirm(message, options?.destructive ? { destructive: true } : undefined)),
      // (The window reloaded where SilverBullet's own is not handed over)
      reload: async () => void (latest?.reloadUI ? await latest.reloadUI() : globalThis.location?.reload()),
      // The filter box gives back the option picked, found by the index it was given
      pick: async <T extends Choice>(label: string, choices: readonly T[], options?: { readonly hint?: string }) => {
        if (!latest?.filterBox) return undefined;
        const listed = choices.map((choice, index) => ({ name: choice.name, ...(choice.description ? { description: choice.description } : {}), ...(choice.hint ? { hint: choice.hint } : {}), index }));
        const { filterBox } = latest;
        const picked = (await answeredKeepingFocus(() => filterBox(label, listed, options?.hint))) as { index?: unknown } | undefined;
        return typeof picked?.index === "number" ? choices[picked.index] : undefined;
      },
    },
    settings: settingsIn(),
  };
  // The page's look, read of SilverBullet's page where there is one (none where the bundle is evaluated without a window)
  const look = pageLook(typeof document === "undefined" ? undefined : lookSideOf(document), (text) => host.renderMarkdown(text));
  const host: Host = {
    platform,
    settingsIn: (marker) => settingsIn(marker),
    // (One write, each block changed in turn: the configuration loaded again once)
    saveSettingsIn: (parts) =>
      saveConfigPage({ readPage: (name) => api.readPage(name), saveConfigPage: (text) => api.saveConfigPage(text) }, (text) => parts.reduce((written, part) => withConfigSettings(written, part.values, part.marker), text)),
    // (Handed by the plugins' bindings to their page writer and editing tools alone: shared/platform.ts)
    writer: { replace: (from, to, insert) => api.replaceRange(from, to, insert), write: (name, text) => api.writePage(name, text) },
    settingsDocument: CONFIG_PAGE,
    ownDocuments: { is: isLibraryPage, where: "under Library/" },
    positionOf: async (element) => (latest?.posAtDOM ? positionOf(latest.posAtDOM)!(element) : undefined),
    commands: async () => (latest?.listCommands ? latest.listCommands() : []),
    renderMarkdown: async (text, options) => {
      try {
        return latest?.renderMarkdown ? String(await latest.renderMarkdown(text, options?.expand === true, options?.positions === true)) : undefined;
      } catch {
        return undefined;
      }
    },
    prompt: (message, value) => answeredKeepingFocus(() => api.prompt(message, value)),
    files: {
      list: async () => (latest?.listDocuments ? namesOf(await latest.listDocuments()) : []),
      remove: async (path) => {
        if (!latest?.deleteDocument) throw new Error("SilverBullet deletes no file here");
        await latest.deleteDocument(path);
      },
      meta: (path) => api.getDocumentMeta!(path),
      changed: (path) => api.getFileMeta!(path),
      read: (path) => api.readDocument!(path),
      write: async (path, data) => void (await api.writeDocument!(path, data)),
      all: () => api.listFiles!(),
    },
    invokeFunction: (name, ...args) => api.invokeFunction!(name, ...args),
    reloadDocument: async () => void (await api.reloadPage!()),
    look: look.look,
    // (None handed over: said, not taken for an index caught up)
    whenIndexed: async () => void (await api.awaitIndex!()),
    onReady: (listener) => ready.add(listener),
    runCommand: async (name) => {
      if (!latest?.invokeCommand) throw new Error("SilverBullet runs no command here");
      await latest.invokeCommand(name);
    },
    uiOption: async (name) => latest?.getUiOption?.(name),
    onModified: (listener) => modified.add(listener),
  };
  return {
    host,
    handed: (handed) => {
      latest = handed;
      // (A load of Space Lua: what renders markdown may render otherwise now)
      look.loading();
    },
    told: (event, page) => {
      // (Its name read as told: what listens needs to know that another page is open, its name where it can be read)
      if (event === "editor:pageLoaded") void api.getCurrentPage().then(String, () => "").then((name) => opened.tell(name));
      else if (event === "editor:pageModified") {
        modified.tell();
        if (edited.size) void api.getText().then((text) => edited.tell(String(text)), () => {});
      } else if (event === "page:indexed") {
        // (Its indexing ended: a page counted as being indexed since before is none, the changes told whole where none is)
        if (page) indexed.set(page, Date.now());
        void index.settled();
      } else if (event === "page:index" || event === "page:deleted") {
        if (page) index.changed({ document: page, deleted: event === "page:deleted" });
      } else if (event === "mq:emptyQueue:indexQueue") void index.settled();
      else if (event === "system:ready") ready.tell();
    },
  };
}

/**
 * A widget of ours kept from what SilverBullet does with its own: its widget menu (widgetmenu.ts: one watcher of the
 * document), and its editor taken for focused while the focus is in the widget (focuskept.ts)
 */
export const keepWidget = (widget: Element): void => {
  keepFromWidgetMenu(widget);
  keepFocusFromHost(widget);
};
