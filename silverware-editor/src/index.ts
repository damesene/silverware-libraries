// Silverware Editor (docs/silverware-editor.md): a markdown editor for the other plugins, through its API alone
// (shared/editor.ts `EDITOR`, offered through Silverware Core's services as the module is evaluated, once per window). CodeMirror is a file beside the bundle,
// loaded as Space Lua starts, once the browser is idle: an editor asked for before it is loaded is the stand-in's
// (a `<textarea>`), after it CodeMirror's. CodeMirror's editors are the editing surfaces, each registered with Silverware
// Core as made and ended as destroyed (`surfaces`: what Silverware Toolbar and Assets act on), their blur told as the core
// says the focus left them (its host's command palette keeping them focused too); the stand-in's none.
import { EDITOR, type EditingSurface, type Editors, ownHistory, textareaEditor, type TextEditor } from "../../shared/editor.ts";
import { type CodeMirror, codeMirrorEditor, highlightCode } from "./codemirror.ts";
import type { EditorView } from "@codemirror/view";
import { host as coreHost, type Host, services, surfaces } from "silverware-core";

const CODEMIRROR_FILE = "./silverware-editor-codemirror.js";
// How long CodeMirror not loaded is believed before it is asked again (ms)
const RETRY_MS = 30_000;

/** What the init page hands over */
export type Bridge = {
  readonly listPages?: () => Promise<unknown>;
  // The page takes undo and redo at the window before an editor gets them (shared/editor.ts `EditorHost`): its init page says so of SilverBullet
  readonly historyAtWindow?: boolean;
};

let codeMirror: CodeMirror | undefined;
let loading: Promise<CodeMirror> | undefined;

/** CodeMirror, loaded once from beside the bundle (or where `from` says); not loaded: asked again a while later */
export function loadCodeMirror(from: () => Promise<CodeMirror> = () => import(new URL(CODEMIRROR_FILE, import.meta.url).href)): Promise<CodeMirror> {
  loading ??= from().then(
    (module: CodeMirror) => (codeMirror = module),
    (error: unknown) => {
      setTimeout(() => (loading = undefined), RETRY_MS);
      throw error;
    },
  );
  return loading;
}

// The editors drawn by CodeMirror, live: their views, for their history at the window and `surfaceOf`; and what ends
// each one's registration with the core
const live = new Map<TextEditor, EditorView>();
const registered = new Map<TextEditor, () => void>();
let current: Bridge = {};

// How long the pages' names read are used again: each `[[` read them all across the bridge, slow in a large space
const PAGES_MS = 10_000;
let pagesRead: { readonly at: number; readonly names: Promise<readonly string[]> } | undefined;

/** The space's pages' names, as the bridge lists them (each a name, or a page object with its `name`; the core's host's), read again after `PAGES_MS` */
function pages(): Promise<readonly string[]> {
  if (pagesRead && Date.now() - pagesRead.at < PAGES_MS) return pagesRead.names;
  const names = (async () => {
    const list = await current.listPages?.();
    if (!Array.isArray(list)) return [];
    return list.flatMap((page) => (typeof page === "string" ? [page] : page && typeof page === "object" && typeof (page as { name?: unknown }).name === "string" ? [(page as { name: string }).name] : []));
  })();
  pagesRead = { at: Date.now(), names };
  // (A read that failed not kept)
  names.catch(() => (pagesRead = undefined));
  return names;
}

let historyTaken: (() => void) | undefined;

/** Undo and redo in our editors done by us, at the window, where the page takes them there first (`historyAtWindow`) */
function takeHistory(win: Window): void {
  historyTaken ??= ownHistory(
    win,
    // (A key in an editor's shadow root comes to the window from its element, its host)
    (target) => target instanceof Node && [...live.keys()].some((editor) => editor.element === target || editor.element.contains(target)),
    (redo) => {
      const view = [...live.values()].find((one) => one.hasFocus);
      if (view && codeMirror) (redo ? codeMirror.redo : codeMirror.undo)(view);
    },
  );
}

/** Silverware Editor's API, offered to the other plugins through Silverware Core's services (shared/editor.ts `EDITOR`) */
export const api: Editors = {
  create(doc, options) {
    const cm = codeMirror;
    if (!cm) return textareaEditor(doc, options, { historyAtWindow: !!current.historyAtWindow });
    if (doc.defaultView && current.historyAtWindow) takeHistory(doc.defaultView);
    return codeMirrorEditor(cm, doc, options, {
      pages,
      made: (editor, view) => {
        live.set(editor, view);
        registered.set(editor, surfaces.register(editor));
      },
      gone: (editor) => {
        live.delete(editor);
        registered.get(editor)?.();
        registered.delete(editor);
      },
      keeps: surfaces.keeps,
    });
  },
  // (For plugins of before, until step 11: Silverware Core's `surfaces.at` is the one asked now)
  surfaceOf(node): EditingSurface | undefined {
    // (A node in an editor's shadow root is in its element's: the root's host is the element)
    for (const editor of live.keys()) if (editor.element.contains(node) || editor.element.shadowRoot?.contains(node)) return editor;
    return undefined;
  },
  // (CodeMirror loaded first, where it is not yet: a code drawn before it is highlighted once it is)
  async highlightCode(code, language) {
    return highlightCode(await loadCodeMirror(), code, language);
  },
};

services.offer(EDITOR, api);

/** The bridge with the space's pages listed: its own, else the core's host's where there is one */
export function withPages(bridge: Bridge, given: Host | undefined): Bridge {
  return bridge.listPages || !given ? bridge : { ...bridge, listPages: async () => given.platform.space.list() };
}

/**
 * Started by the init page (again as Space Lua loads again), CodeMirror loaded when idle: the space's pages the core's
 * host's (`given`) where the bridge lists none (SilverBullet's API is the core's, handed over once by its API page)
 */
export function init(bridge: Bridge, given: Host | undefined = coreHost()): void {
  current = withPages(bridge, given);
  const win = globalThis as typeof globalThis & { requestIdleCallback?: (run: () => void) => void };
  const load = () => void loadCodeMirror().catch((error: unknown) => console.error("Silverware Editor: CodeMirror could not be loaded", error));
  if (win.requestIdleCallback) win.requestIdleCallback(load);
  else setTimeout(load, 0);
}
