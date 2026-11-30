// SilverBullet kept apart (docs/silverware-core.md, *SilverBullet kept apart*): what knows SilverBullet is a binding
// (each plugin's and the core's `src/host/silverbullet/`, shared/silverbullet/), never spread through the rest. Every
// plugin's and the core's src/ outside `host/`, entry files included, and shared/ outside shared/silverbullet/, are
// read for SilverBullet's markers in their code (comments aside): an import of shared/silverbullet/ or of a
// `host/silverbullet/` (but the entry's of its own binding's `index.ts`: the entry composes it with the rest); a string starting with `sb-` or holding `.sb-` or `#sb-` (its classes and ids); `Library/` (its
// pages' places); `importFromSpace`, `posAtDOM` (but a method's call, `view.posAtDOM(…)`, in a file importing
// `@codemirror/view`: CodeMirror's own, Silverware Editor's editor's); its events' names. Each hit fails unless the list below names it,
// today's leaks each with the step of docs/silverware-core-work.md that moves it into a binding; the list is empty at
// the end.
import { describe, expect, it } from "vitest";
import { allSources, codeOf, read } from "./sourcecode.ts";

/** Today's leaks, `<file>: <marker>` with the step that moves it */
const LEAKS: Readonly<Record<string, string>> = {
  // silverware-assets
  // silverware-assets-docx
  // silverware-assets-xlsx
  // silverware-chart
  // silverware-database
  // silverware-editor
  // silverware-layout
  // silverware-table
  // silverware-tags
  // silverware-toolbar
  // shared
};

const EVENTS = ["editor:pageLoaded", "editor:pageModified", "editor:pageSaved", "page:index", "page:deleted", "mq:emptyQueue", "system:ready", "editor:complete", "slash:complete"];

/** SilverBullet's markers in a file's code, each once */
export function hostMarkers(code: string): string[] {
  const found = new Set<string>();
  for (const [, spec] of code.matchAll(/(?:\bfrom\s+|\bimport\(\s*)["']([^"']+)["']/g)) if (/(^|\/)(shared|host)\/silverbullet\//.test(spec!)) found.add(`imports ${spec}`);
  for (const [literal] of code.matchAll(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g)) {
    const text = literal!.slice(1, -1);
    if (/^sb-/.test(text) || /[.#]sb-/.test(text)) found.add(`"${/[.#]?sb-[\w-]*/.exec(text)![0]}"`);
    if (text.includes("Library/")) found.add('"Library/"');
    for (const event of EVENTS) if (text.includes(event)) found.add(`"${event}"`);
  }
  // (A method's call where CodeMirror's view is imported: its own `posAtDOM`, not SilverBullet's `editor.posAtDOM`)
  const own = /\bfrom\s+["']@codemirror\/view["']/.test(code) ? code.replace(/\.\s*posAtDOM\s*\(/g, ".(") : code;
  for (const name of ["importFromSpace", "posAtDOM"]) if (new RegExp(`\\b${name}\\b`).test(own)) found.add(name);
  return [...found];
}

/** The files read: outside the bindings */
const inScope = (file: string) => !/\/host\//.test(file) && !file.startsWith("shared/silverbullet/");

/**
 * The entry's import of its own binding (`<plugin>/src/index.ts` of `./host/silverbullet/index.ts`), or the core's test
 * entry's of its test host (`silverware-core/src/testing.ts` of `./host/silverbullet/testing.ts`): what composes it, no leak
 */
const composing = (entry: string) =>
  /^silverware-[\w-]+\/src\/index\.ts: imports \.\/host\/silverbullet\/index\.ts$/.test(entry) || entry === "silverware-core/src/testing.ts: imports ./host/silverbullet/testing.ts";

describe("SilverBullet kept apart", () => {
  const found = allSources()
    .filter(inScope)
    .flatMap((file) => hostMarkers(codeOf(read(file))).map((marker) => `${file}: ${marker}`))
    .filter((entry) => !composing(entry));

  it("knows it only in a binding, or as a leak listed with the step that moves it", () => {
    expect(found.filter((entry) => !(entry in LEAKS))).toEqual([]);
  });

  it("lists each leak with its step", () => {
    for (const [entry, why] of Object.entries(LEAKS)) expect(why, entry).toMatch(/^until step \d+: /);
  });

  it("lists no leak that is gone (an entry leaves as its step moves it)", () => {
    expect(Object.keys(LEAKS).filter((entry) => !found.includes(entry))).toEqual([]);
  });
});

describe("reading code", () => {
  it("finds an import of a binding, its classes and ids, its places, its API and its events", () => {
    expect(hostMarkers('import { a } from "../shared/silverbullet/links.ts";\nconst b = ".sb-root";\nconst c = "sb-x";\nconst d = `#sb-main .x`;\nconst e = "Library/Config";\nposAtDOM(x);\nevents.on("page:index");\n')).toEqual([
      "imports ../shared/silverbullet/links.ts",
      '".sb-root"',
      '"sb-x"',
      '"#sb-main"',
      '"Library/"',
      '"page:index"',
      "posAtDOM",
    ]);
  });

  it("takes an entry's import of its own binding's index.ts for no leak, but no other file's nor another binding file", () => {
    expect(composing("silverware-x/src/index.ts: imports ./host/silverbullet/index.ts")).toBe(true);
    expect(composing("silverware-x/src/index.ts: imports ./host/silverbullet/grid.ts")).toBe(false);
    expect(composing("silverware-x/src/other.ts: imports ./host/silverbullet/index.ts")).toBe(false);
  });

  it("reads a regular expression's literal as one: a quote in it starts no string, the comments after it still comments", () => {
    expect(hostMarkers(codeOf('if (/[\\\\:*?"<>|]/.test(name)) return 1;\nconst a = x / 2 / 3;\n// Library/Config\nconst b = "sb-root";\n'))).toEqual(['"sb-root"']);
  });

  it("takes CodeMirror's own posAtDOM, a method's call in a file importing @codemirror/view, for none; a bare one, or one elsewhere, still a hit", () => {
    const cm = 'import type { EditorView } from "@codemirror/view";\n';
    expect(hostMarkers(`${cm}const at = view.posAtDOM(node);\nconst b = shown . posAtDOM (x);\n`)).toEqual([]);
    expect(hostMarkers(`${cm}const at = posAtDOM(node);\n`)).toEqual(["posAtDOM"]);
    expect(hostMarkers(`${cm}const f = editor.posAtDOM;\n`)).toEqual(["posAtDOM"]);
    expect(hostMarkers("const at = view.posAtDOM(node);\n")).toEqual(["posAtDOM"]);
  });

  it("leaves a class merely holding sb (swb-, a word), and comments", () => {
    expect(hostMarkers(codeOf('const a = "swb-bar";\nconst b = "usb-x";\n// .sb-root, Library/Config, posAtDOM\n/* "page:index" */\n'))).toEqual([]);
  });
});
