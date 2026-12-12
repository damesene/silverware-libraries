// A page without SilverBullet: markdown in a textarea, tables rendered the way
// SilverBullet renders them, and Silverware Table on top of a platform of the page's own.
import type { TablePlatform } from "../silverware-table/src/core/platform.ts";
import type { DocumentWriter } from "../shared/platform.ts";
import { memorySources } from "../silverware-table/src/sources.ts";
import { init, openSettings } from "../silverware-table/src/index.ts";
import { findTables, parseTable } from "../silverware-table/src/markdown.ts";
import { metaTagPattern } from "../silverware-table/src/tags.ts";
import stylePage from "../silverware-table/silverware-table-style.md";
import { benchmarkPage, FORMULAS, type FormulaKind, ProfileLog, renderLog, TYPE_NAMES } from "./benchmark.ts";
import { measure, profileSilverwareTable, setProfileSink } from "./profile.ts";
import { flash, setUpTheme } from "./common.ts";
import sample from "./sample.md";

const TEXT_KEY = "silverwarePlayground.text";
const SETTINGS_KEY = "silverwarePlayground.settings";
const MARKDOWN_KEY = "silverwarePlayground.markdown";
const BENCH_SHOWN_KEY = "silverwarePlayground.benchShown";
const BENCH_OPTIONS_KEY = "silverwarePlayground.benchOptions";
// The page before the first benchmark was generated, for Restore page
const BEFORE_BENCH_KEY = "silverwarePlayground.beforeBenchmark";
// Other pages of the space, by name: what formulas and pivots read of other pages (none unless written there)
const PAGES_KEY = "silverwarePlayground.pages";
const otherPages = (): Record<string, string> => {
  try {
    return JSON.parse(load(PAGES_KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
};

const source = document.querySelector<HTMLTextAreaElement>("#source")!;
const page = document.querySelector<HTMLElement>("#page")!;

function load(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function save(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the playground still works, it just forgets
  }
}

// The style page's space-style block, as SilverBullet would apply it
const style = /```space-style\r?\n([\s\S]*?)```/.exec(stylePage)?.[1] ?? "";
document.head.append(Object.assign(document.createElement("style"), { textContent: style }));

// --- Rendering, as SilverBullet does it --------------------------------------

function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}

// <meta> tags (table metadata, formulas) render as HTML, which browsers do not show
function inline(text: string): string {
  return text
    .split(new RegExp(`(${metaTagPattern("i").source})`, "i"))
    .map((part, i) => (i % 2 === 1 ? part : markup(part)))
    .join("");
}

function markup(text: string): string {
  return escapeHtml(text.replaceAll("\\|", "|"))
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\[\[([^\]]+)\]\]/g, '<a data-ref="$1">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>")
    .replace(/(^|\s)_([^_]+)_/g, "$1<em>$2</em>")
    // Hashtags are links, as SilverBullet renders them
    .replace(/(^|\s)#([^\s#<&]+)/g, '$1<a class="hashtag sb-hashtag" data-tag-name="$2" data-ref="tag:$2">#$2</a>');
}

function renderTable(from: number, text: string): HTMLElement {
  const model = parseTable(text);
  const lineStarts: number[] = [];
  let offset = from;
  for (const line of text.split("\n")) {
    lineStarts.push(offset);
    offset += line.length + 1;
  }
  const widget = document.createElement("span");
  widget.className = "sb-table-widget";
  // A click shows the table's markdown
  widget.addEventListener("click", () => moveCursor(from));
  const table = document.createElement("table");
  // SilverBullet leaves the position out for a table at the very start of the page
  if (from > 0) table.dataset.pos = String(from);
  const thead = document.createElement("thead");
  const tbody = document.createElement("tbody");
  model.rows.forEach((row, r) => {
    const tr = document.createElement("tr");
    // Source lines: header, delimiter, then body rows
    tr.dataset.pos = String(lineStarts[r === 0 ? 0 : r + 1]);
    row.cells.forEach((cell, c) => {
      // SilverBullet leaves out empty header cells
      if (r === 0 && cell.trim() === "") return;
      const td = document.createElement("td");
      const align = model.align[c];
      if (align) td.style.textAlign = align;
      td.innerHTML = inline(cell.trim());
      tr.append(td);
    });
    (r === 0 ? thead : tbody).append(tr);
  });
  if (model.meta) {
    const tr = document.createElement("tr");
    tr.dataset.pos = String(lineStarts[lineStarts.length - 1]);
    const td = document.createElement("td");
    td.append(document.createElement("meta"));
    tr.append(td);
    tbody.append(tr);
  }
  table.append(thead, tbody);
  widget.append(table);
  return widget;
}

// As SilverBullet's CodeMirror does: one .cm-line per source line, an empty
// line as tall as one with text, a heading's line in its larger type; each
// with where it starts in the text (`from`: the first line's), for a press on it
function renderLines(lines: readonly string[], into: DocumentFragment, from: number): void {
  let start = from;
  for (const line of lines) {
    const element = document.createElement("div");
    element.className = "cm-line";
    element.dataset.from = String(start);
    start += line.length + 1;
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) element.classList.add(`sb-line-h${heading[1]!.length}`);
    if (line.trim() === "") element.append(document.createElement("br"));
    else element.innerHTML = inline(heading ? heading[2]! : line);
    into.append(element);
  }
}

function render(): void {
  measure("SilverBullet (mock) · render the page", renderNow);
}

function renderNow(): void {
  const fragment = document.createDocumentFragment();
  let at = 0;
  for (const range of findTables(text)) {
    // The lines between tables; a table's own lines are its widget, in one line
    const lines = text.slice(at, range.from).split("\n");
    if (at > 0) lines.shift();
    lines.pop();
    renderLines(lines, fragment, at > 0 ? at + 1 : 0);
    const line = document.createElement("div");
    line.className = "cm-line";
    line.append(renderTable(range.from, range.text));
    fragment.append(line);
    at = range.to;
  }
  const rest = text.slice(at).split("\n");
  if (at > 0) rest.shift();
  renderLines(rest, fragment, at > 0 ? at + 1 : 0);
  page.replaceChildren(fragment);
}

// --- Document and history -----------------------------------------------------

let text = load(TEXT_KEY) ?? sample;
let cursor = 0;
type Snapshot = { text: string; cursor: number };
const undoStack: Snapshot[] = [];
const redoStack: Snapshot[] = [];

function setText(next: string, nextCursor: number, record = true): void {
  if (record && next !== text) {
    undoStack.push({ text, cursor });
    redoStack.length = 0;
  }
  text = next;
  cursor = Math.max(0, Math.min(nextCursor, text.length));
  if (source.value !== text) source.value = text;
  save(TEXT_KEY, text);
  render();
}

function step(from: Snapshot[], to: Snapshot[]): void {
  const snapshot = from.pop();
  if (!snapshot) return;
  to.push({ text, cursor });
  setText(snapshot.text, snapshot.cursor, false);
}

function moveCursor(pos: number): void {
  cursor = pos;
  source.focus();
  source.setSelectionRange(pos, pos);
  // Scroll the textarea so the cursor's line is in view
  const line = text.slice(0, pos).split("\n").length;
  const lineHeight = parseFloat(getComputedStyle(source).lineHeight) || 20;
  source.scrollTop = Math.max(0, (line - 5) * lineHeight);
}

// Typing in the textarea: one undo step per pause
let typingSnapshot: Snapshot | undefined;
let typingTimer: number | undefined;
source.addEventListener("input", () => {
  typingSnapshot ??= { text, cursor };
  text = source.value;
  cursor = source.selectionStart;
  save(TEXT_KEY, text);
  window.clearTimeout(typingTimer);
  typingTimer = window.setTimeout(() => {
    if (typingSnapshot && typingSnapshot.text !== text) {
      undoStack.push(typingSnapshot);
      redoStack.length = 0;
    }
    typingSnapshot = undefined;
    render();
  }, 300);
});
source.addEventListener("keydown", (e) => {
  const mod = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  if (!mod || (key !== "z" && key !== "y")) return;
  e.preventDefault();
  step(...((key === "z" && !e.shiftKey ? [undoStack, redoStack] : [redoStack, undoStack]) as [Snapshot[], Snapshot[]]));
});
// A press on a line of the text puts the cursor there, as CodeMirror does (at the line's start: enough for a mock);
// a press Silverware Table takes (on a table, its controls) does not reach here
page.addEventListener("mousedown", (e) => {
  const line = e.target instanceof Element ? e.target.closest<HTMLElement>(".cm-line[data-from]") : null;
  if (!line || e.button !== 0) return;
  cursor = Math.min(Number(line.dataset.from), text.length);
  source.setSelectionRange(cursor, cursor);
});

// Undo on the page when Silverware Table left the key alone (e.g. no table edit to undo)
page.addEventListener("keydown", (e) => {
  const mod = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  if (e.defaultPrevented || !mod || (key !== "z" && key !== "y")) return;
  e.preventDefault();
  step(...((key === "z" && !e.shiftKey ? [undoStack, redoStack] : [redoStack, undoStack]) as [Snapshot[], Snapshot[]]));
});

// --- Settings -----------------------------------------------------------------

// The playground starts with metadata on, so formulas and pinning can be tried right away
let settings: Record<string, unknown> = { "silverware.table.metadata": true };
try {
  settings = JSON.parse(load(SETTINGS_KEY) ?? JSON.stringify(settings));
} catch {
  settings = { "silverware.table.metadata": true };
}

function settingsChanged(): void {
  save(SETTINGS_KEY, JSON.stringify(settings));
  // A fresh render lets Silverware Table pick the settings up
  render();
}

// --- Chrome -------------------------------------------------------------------

document.querySelector("#reset")!.addEventListener("click", () => setText(sample, 0));
document.querySelector("#swt-settings")!.addEventListener("click", () => openSettings());

// The markdown pane, shown or hidden by its button; hidden at first on a
// narrow screen (a phone), then as last chosen
function paneToggle(button: string, hiddenClass: string, key: string): void {
  const toggle = document.querySelector<HTMLButtonElement>(button)!;
  const show = (shown: boolean) => {
    document.body.classList.toggle(hiddenClass, !shown);
    toggle.setAttribute("aria-pressed", String(shown));
    save(key, shown ? "shown" : "hidden");
  };
  const saved = load(key);
  show(saved ? saved === "shown" : matchMedia("(min-width: 700px)").matches);
  toggle.addEventListener("click", () => show(document.body.classList.contains(hiddenClass)));
}
paneToggle("#markdown", "no-markdown", MARKDOWN_KEY);
// The benchmark panel: hidden until asked for
{
  const toggle = document.querySelector<HTMLButtonElement>("#bench-toggle")!;
  const show = (shown: boolean) => {
    document.body.classList.toggle("bench-shown", shown);
    toggle.setAttribute("aria-pressed", String(shown));
    save(BENCH_SHOWN_KEY, shown ? "shown" : "hidden");
  };
  show(load(BENCH_SHOWN_KEY) === "shown");
  toggle.addEventListener("click", () => show(!document.body.classList.contains("bench-shown")));
}

setUpTheme();

// --- Benchmark ----------------------------------------------------------------

const logBox = document.querySelector<HTMLElement>("#bench-log")!;
const profileLog = new ProfileLog(() => renderLog(logBox, profileLog));

function buildBenchmark(): void {
  type Options = { rows: number; columns: number; types: string[]; formulas: FormulaKind[] };
  let options: Options = { rows: 500, columns: 8, types: ["text", "number", "currency", "date", "check"], formulas: ["calculated", "totals"] };
  try {
    options = { ...options, ...JSON.parse(load(BENCH_OPTIONS_KEY) ?? "{}") };
  } catch {
    // The defaults
  }
  const rows = document.querySelector<HTMLInputElement>("#bench-rows")!;
  const columns = document.querySelector<HTMLInputElement>("#bench-columns")!;
  rows.value = String(options.rows);
  columns.value = String(options.columns);
  const check = (into: string, name: string, label: string, checked: boolean, title = "") => {
    const box = Object.assign(document.createElement("input"), { type: "checkbox", value: name, checked });
    const element = Object.assign(document.createElement("label"), { title });
    element.append(box, label);
    document.querySelector(into)!.append(element);
    return box;
  };
  const types = TYPE_NAMES.map((name) => check("#bench-types", name, name === "text" ? "text" : `#${name}`, options.types.includes(name)));
  const formulas = (Object.keys(FORMULAS) as FormulaKind[]).map((kind) =>
    check("#bench-formulas", kind, FORMULAS[kind].label, options.formulas.includes(kind), FORMULAS[kind].hint),
  );
  const note = document.querySelector<HTMLElement>("#bench-note")!;
  const restore = document.querySelector<HTMLButtonElement>("#bench-restore")!;
  const showRestore = () => (restore.hidden = load(BEFORE_BENCH_KEY) === null);
  showRestore();
  document.querySelector("#bench-form")!.addEventListener("submit", (e) => {
    e.preventDefault();
    options = {
      rows: Math.max(1, Number(rows.value) || 1),
      columns: Math.max(1, Number(columns.value) || 1),
      types: types.filter((b) => b.checked).map((b) => b.value),
      formulas: formulas.filter((b) => b.checked).map((b) => b.value as FormulaKind),
    };
    save(BENCH_OPTIONS_KEY, JSON.stringify(options));
    const started = performance.now();
    const page = benchmarkPage(options);
    const generated = performance.now() - started;
    if (load(BEFORE_BENCH_KEY) === null) save(BEFORE_BENCH_KEY, text);
    showRestore();
    profileLog.begin(`Generate ${options.rows} rows × ${options.columns} columns${options.formulas.length ? ` with ${options.formulas.map((f) => FORMULAS[f].label.toLowerCase()).join(", ")}` : ""}`);
    note.textContent = `Generated in ${generated.toFixed(0)} ms (the playground's work, not measured below).${
      options.formulas.length && settings["silverware.table.metadata"] === false ? " Formulas need Store table metadata on." : ""
    }`;
    setText(page, 0);
  });
  restore.addEventListener("click", () => {
    const before = load(BEFORE_BENCH_KEY);
    if (before === null) return;
    try {
      localStorage.removeItem(BEFORE_BENCH_KEY);
    } catch {
      // Kept: Restore page stays offered
    }
    showRestore();
    note.textContent = "";
    profileLog.begin("Restore page");
    setText(before, 0);
  });
  document.querySelector("#bench-clear")!.addEventListener("click", () => profileLog.clear());
  renderLog(logBox, profileLog);
}

// --- Silverware Table ---------------------------------------------------------------

// The page's platform, as SilverBullet's host gives it: its editor over the textarea, its other pages, its own settings
const platform: TablePlatform = {
  editor: {
    documentName: () => "Playground",
    text: () => text,
    moveCursor: async (pos) => moveCursor(pos),
    cursor: () => cursor,
    select: async (from) => {
      cursor = from;
    },
    undo: async () => step(undoStack, redoStack),
    redo: async () => step(redoStack, undoStack),
    // No pages to go to here: said so
    open: async (ref) => flash(`Playground: would open ${ref}`),
  },
  // The space's other pages, as SilverBullet reads them (a missing one throws, as space.readPage does)
  space: {
    read: (name) => {
      const text = otherPages()[name];
      if (text === undefined) throw new Error(`Not found: ${name}`);
      return text;
    },
    list: () => ["Playground", ...Object.keys(otherPages())],
    folderSeparator: "/",
    noun: { one: "page", many: "pages" },
  },
  ui: {
    notify: (message, options) => flash(message, options?.type ?? "info", options?.timeout === undefined ? {} : { timeout: options.timeout }),
    ask: async (message) => window.confirm(message),
    reload: async () => location.reload(),
  },
  settings: {
    get: (path, defaultValue) => (path in settings ? settings[path] : defaultValue),
    // Silverware Table's settings dialog (Settings in the header, or a table's ⋯ menu): no configuration page here, the playground's own store
    save: async (values) => {
      for (const [path, value] of Object.entries(values)) {
        if (value === undefined) delete settings[path];
        else settings[path] = value;
      }
      settingsChanged();
    },
  },
  renderer: {
    // As SilverBullet's markdown.markdownToHtml renders a table (its cells as the page's tables show them)
    markdownToHtml: async (markdown) => {
      const model = parseTable(markdown);
      const row = (cells: readonly string[]) => `<tr>${cells.map((cell) => `<td>${inline(cell.trim())}</td>`).join("")}</tr>`;
      const [header, ...body] = model.rows;
      return `<table><thead>${header ? row(header.cells) : ""}</thead><tbody>${body.map((r) => row(r.cells)).join("")}</tbody></table>`;
    },
  },
};

// What writes the page: the textarea's text edited (the page rendered again); no other page is written here
const documents: DocumentWriter = {
  replace: (from, to, insert) =>
    measure("editor · replaceRange (the page rendered again)", () => setText(text.slice(0, from) + insert + text.slice(to), from + insert.length)),
  write: (name) => {
    throw new Error(`pages are not written here: ${name}`);
  },
};

// The space's sources, fixed here as Space Lua would give them (silverware.formulas.defineSource): what @tasks and @projects read
// (silverware-table/ui-tests/sources.spec.ts defines the same in SilverBullet: kept in step with it)
const sources = memorySources({
  tasks: {
    columns: ["name", "page", "due", "done", "tags"],
    rows: [
      ["Write the plan", "Projects/Atlas", "2025-11-10", "TRUE", "planning"],
      ["Review the budget", "Projects/Atlas", "2025-11-14", "FALSE", "money, review"],
      ["Call the printer", "Projects/Beacon", "2025-11-12", "FALSE", ""],
      ["Order paper", "Projects/Beacon", "2025-11-20", "FALSE", "money"],
      ["Send the invoice", "Projects/Comet", "2025-11-08", "TRUE", "money"],
    ],
  },
  projects: { columns: ["value"], rows: [["Atlas"], ["Beacon"], ["Comet"]] },
});

source.value = text;
render();
init(platform, documents, sources);
// The benchmark's log: what each phase and module took, measured from outside (Silverware Table has no measuring in it)
setProfileSink(profileLog.add);
void profileSilverwareTable();
buildBenchmark();
