// Silverware Core's test host (docs/silverware-core-work.md, *Own ways found*): the real host (silverbullet.ts'
// `silverBulletHost`) handed a SilverBullet API in memory, for the plugins' unit tests and the playground, which each
// built one by hand before. Its entry is src/testing.ts (`silverware-core/testing`): a plugin's bundle refuses it
// (scripts/coreexternal.mjs), only tests and the playground import it (scripts/coreneeds.test.ts).
//
// The memory answers as SilverBullet's API does where that is plain (pages, the open page's text and selection, the
// configuration page and the values its `config.set` lines set); SilverBullet's events are told by the test (`told`),
// never by a call, as SilverBullet tells them apart from what changed (a write is indexed a moment after).
import { CONFIG_PAGE } from "./configpage.ts";
import { type SilverBulletApi, type SilverBulletEvent, silverBulletHost, validatePageName } from "./silverbullet.ts";
import type { Host } from "../../host.ts";
import { provideOverlays } from "../../ui/stack.ts";
import { overlaysSideOf } from "./overlays.ts";
import { surfacesSideOf } from "./surfaces.ts";

// (What a test replaces a member of, or tells: its entry gives them from here, its one file of the binding)
export type { SilverBulletApi, SilverBulletEvent };

/**
 * A selection in the open page's text, as CodeMirror's main range has it: a cursor where `from` is `to`. An edit
 * replacing a text the range lies in leaves `from` past `to`, as CodeMirror does (SilverBullet's `getCursor` and
 * `getSelection` read them as they are)
 */
export type Selection = { readonly from: number; readonly to: number };

/** A notification shown (SilverBullet's `flash`), with its timeout and its buttons' names where given */
export type Notification = {
  readonly message: string;
  readonly type: "info" | "error";
  readonly timeout?: number;
  readonly actions?: readonly string[];
};

/** What the space in memory starts with, and how the user answers */
export type TestHostOptions = {
  /** The space's pages, by name */
  readonly pages?: Readonly<Record<string, string>>;
  /** The page open in the editor; none: no page is open (its name asked throws) */
  readonly open?: string;
  /** The open page's selection; the page's start by default */
  readonly selection?: Selection;
  /**
   * The configuration's values by path (`silverware.database.pageSize`), as Space Lua's own blocks set them; the
   * configuration page's `config.set` lines over them, as SilverBullet loads it
   */
  readonly config?: Readonly<Record<string, unknown>>;
  /** What the user answers: a confirmation (yes by default), a prompt (cancelled by default) */
  readonly answers?: {
    readonly confirm?: boolean | ((message: string) => boolean);
    readonly prompt?: string | ((message: string, value?: string) => string | undefined);
  };
  /** The index's objects of a tag: by tag, or read of the pages as they are when asked; none: no objects of any tag */
  readonly index?: Readonly<Record<string, readonly unknown[]>> | ((tag: string, pages: ReadonlyMap<string, string>) => readonly unknown[]);
  /** Members of the API in memory replaced, or SilverBullet's optional ones given (`renderMarkdown`, `filterBox`, `listCommands`, …) */
  readonly overrides?: Partial<SilverBulletApi>;
};

/** The core's host over a SilverBullet in memory, and that memory, which a test reads and changes */
export type TestHost = {
  /** The real host, as a plugin's binding takes it */
  readonly host: Host;
  /** The API in memory as it was handed over (`overrides` in it) */
  readonly api: SilverBulletApi;
  /** An API handed over anew, as a load of Space Lua hands it (`api` again where none is given) */
  hand(api?: SilverBulletApi): void;
  /** One of SilverBullet's events told, as the core's API page tells it, with the page it is of where it has one */
  told(event: SilverBulletEvent, page?: string): void;
  /** The space's pages, by name: read and changed by the test as by the host */
  readonly pages: Map<string, string>;
  /** The editor: the page open and its selection (`navigate` opens another, an edit maps the selection) */
  readonly editor: { open: string | undefined; selection: Selection };
  /** The notifications shown, in order */
  readonly notifications: Notification[];
  /** Where each element is in the open page's text, as SilverBullet's `editor.posAtDOM` says: filled by the test */
  readonly places: Map<Element, number>;
  /** The references navigated to, in order */
  readonly navigated: string[];
};

/**
 * A place moved by one change, `from` to `to` replaced by `length` characters, as CodeMirror's `ChangeDesc.mapPos(pos,
 * assoc)` maps it (@codemirror/state, read 2026-11-30): a place in the text replaced goes to its start, or with `assoc`
 * 1 to the end of what replaced it (its start where it was the start of a text replaced); at a text inserted with
 * nothing replaced, before it, or after it with `assoc` 1
 */
export function mapPos(at: number, from: number, to: number, length: number, assoc: -1 | 1): number {
  if (at < from) return at;
  if (at < to || (at === to && assoc < 0 && from === to)) return at === from || assoc < 0 ? from : from + length;
  return at + length - (to - from);
}

/**
 * A selection moved by one change, as CodeMirror's `SelectionRange.map` moves the main one (@codemirror/state, read
 * 2026-11-30): a cursor as a place before what is inserted at it (`assoc` -1), a range's start with `assoc` 1 and its
 * end with -1, so a text inserted at either edge stays out of it. Where the change replaced a text the whole range lay
 * in, its start comes past its end (`SelectionRange(7, 4)`), kept so as CodeMirror keeps it
 */
export function mapSelection(selection: Selection, from: number, to: number, length: number): Selection {
  if (selection.from === selection.to) {
    const at = mapPos(selection.from, from, to, length, -1);
    return { from: at, to: at };
  }
  const start = mapPos(selection.from, from, to, length, 1);
  const end = mapPos(selection.to, from, to, length, -1);
  return { from: start, to: end };
}

/** A value of Lua as the configuration page writes it (configpage.ts `toLua`): a boolean, a number, a string, a table; none where it is not one */
export function readLuaValue(text: string): { value: unknown } | undefined {
  let at = 0;
  const space = () => {
    while (/\s/.test(text[at] ?? "")) at++;
  };
  const string = (): string => {
    const quote = text[at++];
    let out = "";
    while (at < text.length && text[at] !== quote) {
      if (text[at] === "\\") {
        const escaped = text[++at];
        out += escaped === "n" ? "\n" : escaped === "t" ? "\t" : (escaped ?? "");
      } else out += text[at];
      at++;
    }
    if (text[at++] !== quote) throw new Error("unclosed string");
    return out;
  };
  const value = (): unknown => {
    space();
    const rest = text.slice(at);
    const literal = /^(true|false|-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)/.exec(rest);
    if (literal) {
      at += literal[0].length;
      return literal[0] === "true" ? true : literal[0] === "false" ? false : Number(literal[0]);
    }
    if (rest[0] === '"' || rest[0] === "'") return string();
    if (rest[0] !== "{") throw new Error("not a value");
    at++;
    const list: unknown[] = [];
    const fields: Record<string, unknown> = {};
    let named = false;
    for (;;) {
      space();
      if (text[at] === "}") {
        at++;
        // (An empty table as SilverBullet hands it to JS: an object, not a list; silverbullet.ts' `listOf`)
        return named || !list.length ? fields : list;
      }
      let key: string | undefined;
      const name = /^([A-Za-z_][A-Za-z0-9_]*)\s*=(?!=)/.exec(text.slice(at));
      if (name) {
        key = name[1]!;
        at += name[0].length;
      } else if (text[at] === "[") {
        at++;
        space();
        key = string();
        space();
        if (text.slice(at, at + 1) !== "]") throw new Error("unclosed key");
        at++;
        space();
        if (text[at++] !== "=") throw new Error("no value");
      }
      const one = value();
      if (key === undefined) list.push(one);
      else {
        named = true;
        fields[key] = one;
      }
      space();
      if (text[at] === ",") at++;
      else if (text[at] !== "}") throw new Error("not a table");
    }
  };
  try {
    const read = value();
    space();
    return at === text.length ? { value: read } : undefined;
  } catch {
    return undefined;
  }
}

/** The `config.set(path, value)` lines of a configuration page's `space-lua` blocks, in order (a line that is not one whole left out) */
function configSetsOf(text: string): [string, unknown][] {
  const sets: [string, unknown][] = [];
  for (const [, body] of text.matchAll(/^```space-lua[ \t]*\r?\n([\s\S]*?)^```/gm))
    for (const line of body!.split(/\r?\n/)) {
      const call = /^\s*config\.set\(\s*(.*)\)\s*$/.exec(line);
      if (!call) continue;
      const path = /^(["'])((?:(?!\1)[^\\]|\\.)*)\1\s*,/.exec(call[1]!);
      const value = path && readLuaValue(call[1]!.slice(path[0].length).trim());
      if (path && value) sets.push([path[2]!.replace(/\\(.)/g, "$1"), value.value]);
    }
  return sets;
}

/** The real host over a SilverBullet in memory (TestHostOptions), its API handed over */
export function testHost(options: TestHostOptions = {}): TestHost {
  const pages = new Map(Object.entries(options.pages ?? {}));
  const editor: TestHost["editor"] = { open: options.open, selection: options.selection ?? { from: 0, to: 0 } };
  const notifications: Notification[] = [];
  const places = new Map<Element, number>();
  const navigated: string[] = [];
  // The configuration as SilverBullet keeps it: a dotted path's parts nested (its client/config.ts)
  let config: Record<string, unknown> = {};
  const set = (path: string, value: unknown) => {
    const parts = path.split(".");
    let into = config;
    for (const part of parts.slice(0, -1)) {
      const next = into[part];
      into = (into[part] = next !== null && typeof next === "object" && !Array.isArray(next) ? next : {}) as Record<string, unknown>;
    }
    into[parts.at(-1)!] = value;
  };
  const get = (path: string): unknown => path.split(".").reduce<unknown>((at, part) => (at !== null && typeof at === "object" ? (at as Record<string, unknown>)[part] : undefined), config);
  // (Loaded as Space Lua loads: from nothing, the values given, then the configuration page's lines)
  const loadConfig = () => {
    config = {};
    for (const [path, value] of Object.entries(options.config ?? {})) set(path, value);
    for (const [path, value] of configSetsOf(pages.get(CONFIG_PAGE) ?? "")) set(path, value);
  };
  loadConfig();
  const opened = () => {
    if (editor.open === undefined) throw new Error("no page is open");
    return editor.open;
  };
  const read = (name: string) => {
    const text = pages.get(name);
    if (text === undefined) throw new Error(`Page not found: ${name}`);
    return text;
  };
  // A rename refused, said as SilverBullet says it
  const refused = (message: string) => void notifications.push({ message, type: "error" });
  // Pages renamed together, as SilverBullet 3.0.0's index plug renames them for both its renamePageCommand and its
  // renamePrefixCommand (its refactor.ts' batch rename, read in the 3.0.0 image's bundle, 2026-11-30): a name unchanged
  // left out; then every new name checked first, the batch refused whole (its notification, its words) where one
  // is no page's name or any other page's name already, in any casing (a page renamed in its own casing goes); a page
  // that is not there left out; the open page renamed opened by its new name (`navigate(to, true)`), then "Renamed A to
  // B" said, or "Moved N files" for more than one. Its links are not followed here.
  const renameAll = async (pairs: readonly (readonly [string, string])[]) => {
    const changed = pairs.filter(([from, to]) => from.trim() !== to.trim());
    const names = [...pages.keys()];
    for (const [from, to] of changed) {
      const other = names.find((one) => one !== from && one.toLowerCase() === to.toLowerCase());
      const problem =
        validatePageName(to) !== undefined
          ? `Name invalid: ${to}`
          : other === to
            ? `${to} already exists, cannot rename to existing file.`
            : other !== undefined
              ? `${to} differs only in casing from ${other}, cannot rename.`
              : undefined;
      if (problem !== undefined) return refused(problem);
    }
    const moved = changed.filter(([from]) => pages.has(from)).map(([from, to]) => [from, to, pages.get(from)!] as const);
    for (const [from] of moved) pages.delete(from);
    for (const [, to, text] of moved) pages.set(to, text);
    const open = moved.find(([from]) => from === editor.open);
    if (open) await memory.navigate(open[1]);
    if (moved.length === 1) notifications.push({ message: `Renamed ${moved[0]![0]} to ${moved[0]![1]}`, type: "info" });
    else if (moved.length) notifications.push({ message: `Moved ${moved.length} files`, type: "info" });
  };
  const answers = options.answers ?? {};
  const memory: SilverBulletApi = {
    getCurrentPage: async () => opened(),
    getText: async () => pages.get(opened()) ?? "",
    replaceRange: async (from, to, text) => {
      const page = opened();
      const before = pages.get(page) ?? "";
      if (from < 0 || to < from || to > before.length) throw new Error(`no range ${from} to ${to} in ${page}`);
      pages.set(page, before.slice(0, from) + text + before.slice(to));
      editor.selection = mapSelection(editor.selection, from, to, text.length);
    },
    // (SilverBullet 3.0.0's editor syscalls, read in its image's bundle, 2026-11-30: `getCursor` is the main selection's
    // `from`, `getSelection` its `from` and `to`, `setSelection` its anchor and head, in either order)
    getCursor: async () => editor.selection.from,
    getSelection: async () => editor.selection,
    setSelection: async (from, to) => void (editor.selection = { from: Math.min(from, to), to: Math.max(from, to) }),
    moveCursor: async (at) => void (editor.selection = { from: at, to: at }),
    focus: async () => {},
    undo: async () => {},
    redo: async () => {},
    posAtDOM: async (element) => places.get(element),
    // (A reference's page: its position or header after `@` or `#` left out)
    navigate: async (ref) => {
      navigated.push(ref);
      editor.open = ref.replace(/[@#].*$/, "");
      editor.selection = { from: 0, to: 0 };
    },
    readPage: async (name) => read(name),
    writePage: async (name, text) => void pages.set(name, text),
    deletePage: async (name) => {
      read(name);
      pages.delete(name);
    },
    listPages: async () => [...pages.keys()],
    // (SilverBullet's answer the same whether renamed or not: renameAll above. As its renamePageCommand: an empty old
    // name the open page's, an empty new one asked, the new one trimmed, refused where nothing is left)
    renamePage: async (from, to) => {
      const old = from || opened();
      const asked = to || (await memory.prompt(`Rename ${old} to:`, old));
      if (asked === undefined) return;
      if (asked.trim() === "") return refused("Must provide a non-empty page title.");
      await renameAll([[old, asked.trim()]]);
    },
    // (Every page whose name starts with `from`, by `startsWith` as SilverBullet's renamePrefixCommand, in one batch; an
    // empty prefix refused)
    renamePrefix: async (from, to) => {
      if (from === "") return refused("Must provide a non-empty prefix.");
      await renameAll([...pages.keys()].filter((name) => name.startsWith(from)).map((name) => [name, to + name.slice(from.length)] as const));
    },
    queryTag: async (tag) => {
      const index = options.index;
      if (!index) return [];
      return [...(typeof index === "function" ? index(tag, pages) : (index[tag] ?? []))];
    },
    indexIdle: async () => true,
    awaitIndex: async () => {},
    flash: (message, type, more) =>
      void notifications.push({
        message,
        type,
        ...(more?.timeout === undefined ? {} : { timeout: more.timeout }),
        ...(more?.actions ? { actions: more.actions.map((action) => action.name) } : {}),
      }),
    confirm: async (message) => (typeof answers.confirm === "function" ? answers.confirm(message) : (answers.confirm ?? true)),
    prompt: async (message, value) => (typeof answers.prompt === "function" ? answers.prompt(message, value) : answers.prompt),
    getConfig: async (path, fallback) => get(path) ?? fallback,
    listCommands: async () => [],
    // (Written; the values set in the configuration as it is, or the configuration loaded again from the page)
    saveConfigPage: async (text, values) => {
      pages.set(CONFIG_PAGE, text);
      if (!values) loadConfig();
      else for (const [path, value] of Object.entries(values)) set(path, value);
    },
    ...options.overrides,
  };
  const made = silverBulletHost();
  made.handed(memory);
  return {
    host: made.host,
    api: memory,
    hand: (api = memory) => made.handed(api),
    told: made.told,
    pages,
    editor,
    notifications,
    places,
    navigated,
  };
}

/**
 * A playground's page laid out as SilverBullet's (CodeMirror's editor in `#sb-main`): the overlays' stack handed the side
 * the core's binding hands it in SilverBullet (its page's editor, its own elements over the page), no keys told
 */
export function silverBulletPage(doc: Document): void {
  provideOverlays(overlaysSideOf(surfacesSideOf(doc)));
}
