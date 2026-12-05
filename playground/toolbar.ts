// The toolbar playground: Silverware Toolbar on a CodeMirror editor of
// markdown, as SilverBullet's (its sources, not the committed bundle). Its host
// is Silverware Core's test host (a SilverBullet in memory), SilverBullet's
// editor API in it over this editor; the style page's space-style block is
// applied as SilverBullet would, and the command's key bound as SilverBullet
// binds a command's (a keymap of the editor). The settings are the playground's
// own store, values by path (the UI tests set and read them there): written
// into the configuration page in memory as it starts, as the settings dialog
// writes them, and read back into the store after each save, as SilverBullet
// reads its configuration page back (an empty list an empty table, `{}`).
import { autocompletion, type CompletionContext, startCompletion } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { markdown } from "@codemirror/lang-markdown";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { silverBulletPage, testHost } from "silverware-core/testing";
import { MODULE_NAMES, PATHS, readShortcut } from "../silverware-toolbar/src/config.ts";
import { init, openSettings, saveSettings, showActions } from "../silverware-toolbar/src/index.ts";
import { SETTINGS_STORE } from "./toolbar-store.ts";
import stylePage from "../silverware-toolbar/silverware-toolbar-style.md";
// Silverware Icons beside it, as a space with both installed: its API handed over, its style applied
import iconsStylePage from "../silverware-icons/silverware-icons-style.md";
import { api as icons } from "../silverware-icons/src/index.ts";
import { flash, setUpTheme } from "./common.ts";
import sample from "./toolbar-sample.md";

setUpTheme();

const style = document.createElement("style");
style.textContent = [stylePage, iconsStylePage].map((page) => /```space-style\r?\n([\s\S]*?)```/.exec(page)?.[1] ?? "").join("\n");
document.head.append(style);

const STORE = "silverware.toolbar.playground.text";
const load = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const stored = load(STORE);

// The settings by path (what is not an object of them: none, the defaults then)
let settings: Record<string, unknown> = {};
try {
  const read: unknown = JSON.parse(load(SETTINGS_STORE) ?? "{}");
  if (read && typeof read === "object" && !Array.isArray(read)) settings = read as Record<string, unknown>;
} catch {
  settings = {};
}

// The editor (made below), for SilverBullet's editor API in the host
let view: EditorView;

// (Its page laid out as SilverBullet's: the overlays' stack knows its editor, an Esc there the top overlay's at once)
silverBulletPage(document);

/** The core's host over a SilverBullet in memory, its editor this one, its configuration page kept in the browser */
const made = testHost({
  overrides: {
    getText: async () => view.state.doc.toString(),
    getSelection: async () => view.state.selection.main,
    setSelection: async (from, to) => view.dispatch({ selection: { anchor: from, head: to } }),
    replaceRange: async (from, to, text) => view.dispatch({ changes: { from, to, insert: text } }),
    // As SilverBullet's editor.focus: CodeMirror's own, which shows its selection again
    focus: async () => view.focus(),
    flash: (message, type, options) => flash(message, type, options),
    // (The browser's: the UI tests answer it so here)
    confirm: async (message) => window.confirm(message),
    reloadUI: async () => location.reload(),
    // A few of SilverBullet's commands, as system.listCommands gives them (Text: Bold as its own wraps the selection)
    listCommands: async () => ({
      "Text: Bold": { name: "Text: Bold" },
      "Navigate: Home": { name: "Navigate: Home" },
      "Hidden command": { name: "Hidden command", hide: true },
    }),
    // No pages to open here: said so
    navigate: async (page) => flash(`Playground: would open ${page}`),
    invokeCommand: async (name) => {
      if (name !== "Text: Bold") {
        flash(`Playground: would run ${name}`);
        return;
      }
      const { from, to } = view.state.selection.main;
      view.dispatch({ changes: { from, to, insert: `**${view.state.sliceDoc(from, to)}**` }, selection: { anchor: from + 2, head: to + 2 } });
    },
  },
});
// The settings in the configuration page, as the dialog writes them; each save read back into the store, every
// setting of the toolbar's by path (one taken out of the page gone from it)
await saveSettings(made.host, settings);
const { saveConfigPage } = made.api;
const paths = new Set([PATHS.favorites, PATHS.shortcut, PATHS.wordAtCaret, PATHS.version, ...MODULE_NAMES.map(PATHS.module), ...Object.keys(settings)]);
made.hand({
  ...made.api,
  saveConfigPage: async (text, set) => {
    await saveConfigPage(text, set);
    const saved: Record<string, unknown> = {};
    for (const path of paths) {
      const value = await made.api.getConfig(path, undefined);
      if (value !== undefined) saved[path] = value;
    }
    settings = saved;
    try {
      localStorage.setItem(SETTINGS_STORE, JSON.stringify(settings));
    } catch {
      // A private window: they hold until the page is loaded again
    }
  },
});
const shortcut = await readShortcut(made.host.platform.settings);

/**
 * A few slash commands, completed after "/" as SilverBullet completes its own
 * (its slashCommandRegexp: "/" at a line's start or after no letter, digit,
 * "_" or ":"); one picked takes the "/" and what was typed after it, and writes
 * its text
 */
function slashCommands(context: CompletionContext) {
  const prefix = context.matchBefore(/([^\w:]|^)\/[\w#-]*/);
  if (!prefix) return null;
  const slash = prefix.from + prefix.text.indexOf("/");
  const command = (label: string, insert: string) => ({
    label,
    apply: (view: EditorView) => view.dispatch({ changes: { from: slash, to: view.state.selection.main.head, insert }, selection: { anchor: slash + insert.length } }),
  });
  return { from: slash + 1, options: [command("today", "2026-11-10"), command("hr", "---"), command("task", "* [ ] ")] };
}

view = new EditorView({
  parent: document.getElementById("sb-editor")!,
  state: EditorState.create({
    doc: stored ?? sample,
    extensions: [
      history(),
      keymap.of([
        {
          key: shortcut,
          run: () => {
            showActions();
            return true;
          },
        },
        ...defaultKeymap,
        ...historyKeymap,
      ]),
      markdown(),
      autocompletion({ override: [slashCommands] }),
      EditorView.lineWrapping,
      EditorView.updateListener.of((update) => {
        if (!update.docChanged) return;
        try {
          localStorage.setItem(STORE, update.state.doc.toString());
        } catch {
          // A private window: the page starts from the sample next time
        }
      }),
    ],
  }),
});
// For the interaction tests: the editor, to read and set its text and selection
(window as unknown as { playgroundView: EditorView }).playgroundView = view;

// Silverware Icons' API given, as the services give it in SilverBullet; the editor's completion its own here
void init(made.host, { startCompletion: () => startCompletion(view) }, icons);
document.getElementById("swb-settings")!.addEventListener("click", () => void openSettings());

// The sample and the toolbar's settings as they start (its settings are read once it starts: the page loaded anew)
document.getElementById("reset")!.addEventListener("click", () => {
  try {
    localStorage.removeItem(STORE);
    localStorage.removeItem(SETTINGS_STORE);
  } catch {
    // A private window: nothing kept to take back
  }
  location.reload();
});
