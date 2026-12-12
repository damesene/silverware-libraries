// A plugin's need of Silverware Core kept true by what it imports, not by memory (docs/silverware-core.md, *Loading and
// the version gate*): every export of the core's public module carries `@since X.Y`, the core's version that first had
// it, and a plugin importing an export newer than its need (its `needsCore`, scripts/plugins.mjs) fails here, as a core older
// than that export would pass its gate and break it. A need above every export it imports is allowed (a fix of the
// core's it relies on), never above the core's own version.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { PREACT_MODULES } from "./coreexternal.mjs";
import { NEEDS } from "./coregate.mjs";
import { importsOfFile } from "./sourcecode.ts";

const ROOT = join(import.meta.dirname, "..");
const API = readFileSync(join(ROOT, "silverware-core/src/api.ts"), "utf8");
// The core's second public module, its formulas (a file of their own, docs/silverware-core.md *Services* G)
const FORMULAS = readFileSync(join(ROOT, "silverware-core/src/formulas.ts"), "utf8");
// Its test host (`silverware-core/testing`), for tests and the playground alone: its exports carry `@since` as the
// others', though no plugin's need is checked against them (a test runs the core from its source, no bundle has it)
const TESTING = readFileSync(join(ROOT, "silverware-core/src/testing.ts"), "utf8");
// Its formulas' internals a test needs (`silverware-core/formulas/testing`), for tests alone, as its test host
const FORMULAS_TESTING = readFileSync(join(ROOT, "silverware-core/src/formulas/testing.ts"), "utf8");
/** The core's entries for tests alone: its test host, its formulas' internals */
const TEST_ENTRIES = ["silverware-core/testing", "silverware-core/formulas/testing"];

/**
 * A file that may import the core's test host: a test, a test's helper (a `testing.ts`, a file under a `testing/`
 * folder: scripts/sourcecode.ts' rule) or a page of the playground; a plugin's bundle refuses it (scripts/coreexternal.mjs)
 */
export const mayImportTesting = (path: string): boolean => {
  const file = path.replace(/\\/g, "/");
  return /\.test\.tsx?$/.test(file) || /(^|\/)testing(\.tsx?$|\/)/.test(file) || file.startsWith("playground/");
};

/** Each export of a module's text with its `@since` (undefined where its doc comment has none), a list `export { … }` each name with its comment's */
export function exportsOf(text: string): Map<string, string | undefined> {
  const found = new Map<string, string | undefined>();
  const sinceIn = (comment: string | undefined) => /@since (\d+\.\d+)\b/.exec(comment ?? "")?.[1];
  for (const m of text.matchAll(/(\/\*\*(?:(?!\*\/)[\s\S])*\*\/\s*)?^export (?:declare )?(?:const|let|function\*?|async function|class|type|interface|enum) (\w+)/gm)) found.set(m[2]!, sinceIn(m[1]));
  for (const m of text.matchAll(/(\/\*\*(?:(?!\*\/)[\s\S])*\*\/\s*)?^export (?:type )?\{([^}]*)\}/gm))
    for (const name of m[2]!.split(",").map((n) => n.trim().replace(/^type\s+/, "").split(/\s+as\s+/).at(-1)!).filter(Boolean)) found.set(name, sinceIn(m[1]));
  return found;
}

/** The modules a plugin imports that are the core's main file in its bundle: the core, and Preact's it re-exports */
const CORE_MODULES = ["silverware-core", ...PREACT_MODULES];
const fromModules = (modules: readonly string[]) => `["'](?:${modules.map((m) => m.replace(/[./]/g, "\\$&")).join("|")})["']`;

/**
 * What a text imports (or exports again) of the core, by name; `*` for the whole module (a default import, `* as`,
 * `import()`). Of Preact's modules, values alone (a type is erased from the bundle, the package's own); a `.tsx` file
 * (`tsx`) imports what JSX compiles to. `modules`: the core's main file's (the core and Preact), or its formulas'
 */
export function coreImportsOf(text: string, tsx = false, modules: readonly string[] = CORE_MODULES): string[] {
  const fromCore = fromModules(modules);
  const named = [...text.matchAll(new RegExp(`^(import|export)\\s+(type\\s+)?(?:\\w+\\s*,\\s*)?\\{([^}]*)\\}\\s+from\\s+(${fromCore})`, "gm"))].flatMap(([, , typeOnly, names, module]) => {
    const preact = !/silverware-core/.test(module!);
    if (preact && typeOnly) return [];
    return names!
      .split(",")
      .map((n) => n.trim())
      .filter((n) => n && !(preact && /^type\s/.test(n)))
      .map((n) => n.replace(/^type\s+/, "").split(/\s+as\s+/)[0]!);
  });
  const whole =
    new RegExp(`^(?:import|export)\\s+(?:type\\s+)?(?:\\*(?:\\s+as\\s+\\w+)?|\\w+(?:\\s*,\\s*(?:\\{[^}]*\\}|\\*\\s+as\\s+\\w+))?)\\s+from\\s+${fromCore}`, "m").test(text) ||
    new RegExp(`\\bimport\\(\\s*${fromCore}\\s*\\)`).test(text)
      ? ["*"]
      : [];
  return [...named, ...whole, ...(tsx && modules === CORE_MODULES ? ["jsx", "jsxs", "Fragment"] : [])];
}

const before = (a: string, b: string) => {
  const [am, an] = a.split(".").map(Number);
  const [bm, bn] = b.split(".").map(Number);
  return am! < bm! || (am === bm && an! < bn!);
};

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return files(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

/** Every source file under a folder, tests too */
function allFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return allFiles(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

describe("the core's exports", () => {
  const exported = exportsOf(API);
  const formulasExported = exportsOf(FORMULAS);
  const testingExported = exportsOf(TESTING);
  const formulasTestingExported = exportsOf(FORMULAS_TESTING);
  const core = /^export const VERSION = "(\d+\.\d+)\.\d+";$/m.exec(API)![1]!;

  it("each carries `@since`, none newer than the core, its formulas' and its test host's alike", () => {
    expect(exported.size).toBeGreaterThan(0);
    expect(formulasExported.size).toBeGreaterThan(100);
    expect(testingExported.has("testHost")).toBe(true);
    expect(formulasTestingExported.has("BUILT_IN_FUNCTIONS")).toBe(true);
    for (const [name, since] of [...exported, ...formulasExported, ...testingExported, ...formulasTestingExported]) {
      expect(since, `${name} has no @since X.Y`).toBeDefined();
      expect(before(core, since!), `${name} is @since ${since}, the core is ${core}`).toBe(false);
    }
  });

  it("each plugin's need is the core's or older", () => {
    for (const [library, need] of Object.entries(NEEDS)) expect(before(core, need), `${library} needs ${need}, the core is ${core}`).toBe(false);
  });

  it("the plugins and shared/ import the core as `silverware-core` (its src/api.ts) and `silverware-core/formulas` (its src/formulas.ts) alone, never a file of it", () => {
    for (const dir of [...Object.keys(NEEDS).map((library) => join(library, "src")), "shared"])
      for (const file of files(join(ROOT, dir)))
        expect(
          importsOfFile(file)
            .map(({ spec }) => spec)
            .filter((spec) => /silverware-core\//.test(spec) && spec !== "silverware-core/formulas" && !(TEST_ENTRIES.includes(spec) && mayImportTesting(relative(ROOT, file)))),
          relative(ROOT, file),
        ).toEqual([]);
  });

  it("no file of a plugin's src/, shared/ or the playground names a file of the core's formulas, its tests neither: their public module, or their internals for tests", () => {
    const byPath = /(?:\bfrom\s+|\bimport\(\s*|\bvi\.mock\(\s*|^\s*import\s+)["'][./]*silverware-core\/src\/formulas[/.]/m;
    const found = [...Object.keys(NEEDS).map((library) => join(library, "src")), "shared", "playground"].flatMap((dir) =>
      allFiles(join(ROOT, dir)).filter((file) => byPath.test(readFileSync(file, "utf8"))).map((file) => relative(ROOT, file).replace(/\\/g, "/")),
    );
    expect(found).toEqual([]);
  });

  it("the core's test host and its formulas' internals for tests are imported by tests, their helpers and the playground alone, never by a plugin's code or shared/'s", () => {
    const testing = /\bfrom\s+["']silverware-core\/(?:formulas\/)?testing["']|\bimport\(\s*["']silverware-core\/(?:formulas\/)?testing["']/;
    const found = [...Object.keys(NEEDS).map((library) => join(library, "src")), "shared", "playground"].flatMap((dir) =>
      allFiles(join(ROOT, dir)).filter((file) => testing.test(readFileSync(file, "utf8"))).map((file) => relative(ROOT, file).replace(/\\/g, "/")),
    );
    // (Silverware Database's tests are on it: the check reads them)
    expect(found).toContain("silverware-database/src/index.test.ts");
    expect(found.filter((file) => !mayImportTesting(file))).toEqual([]);
  });

  // (The whole module, `*`, as its newest export)
  const newestOf = (exports: Map<string, string | undefined>) => [...exports.values()].reduce<string>((a, b) => (b && before(a, b) ? b : a), "0.0");
  const modules = [
    { modules: CORE_MODULES, exports: exported, source: "silverware-core/src/api.ts" },
    { modules: ["silverware-core/formulas"], exports: formulasExported, source: "silverware-core/src/formulas.ts" },
  ];
  const check = (dir: string, need: string, needed: string) => {
    for (const file of files(join(ROOT, dir)))
      for (const { modules: names, exports, source } of modules)
        for (const name of coreImportsOf(readFileSync(file, "utf8"), file.endsWith(".tsx"), names)) {
          const where = relative(ROOT, file).replace(/\\/g, "/");
          const since = name === "*" ? newestOf(exports) : exports.get(name)!;
          expect(name === "*" || exports.has(name), `${where} imports ${name}, which ${source} does not export`).toBe(true);
          expect(before(need, since), `${where} imports ${name} (@since ${since}): ${needed} ${need}`).toBe(false);
        }
  };

  it("no plugin imports an export newer than its need", () => {
    for (const [library, need] of Object.entries(NEEDS)) check(join(library, "src"), need, `${library} needs`);
  });

  it("shared/ imports none newer than the oldest need (it is bundled into every plugin)", () => {
    const oldest = Object.values(NEEDS).reduce((a, b) => (before(b, a) ? b : a));
    check("shared", oldest, "the oldest need is");
  });
});

describe("Preact, re-exported", () => {
  const quoted = (module: string) => module.replace(/[./]/g, "\\$&");
  // (Each list of a module's names the core re-exports, with its `@since`)
  const listsOf = (module: string) =>
    [...API.matchAll(new RegExp(`(\\/\\*\\*(?:(?!\\*\\/)[\\s\\S])*\\*\\/\\s*)?^export \\{([^}]*)\\} from "${quoted(module)}";`, "gm"))].map(([, comment, names]) => ({
      since: /@since (\d+\.\d+)\b/.exec(comment ?? "")?.[1],
      names: names!.split(",").map((n) => n.trim()).filter(Boolean),
    }));
  const preactNames = new Set(PREACT_MODULES.flatMap((module) => listsOf(module).flatMap((list) => list.names)));

  it("is imported by its own modules' names, never of `silverware-core` (so the layers' check sees each use)", () => {
    expect(preactNames.size).toBeGreaterThan(30);
    for (const dir of [...Object.keys(NEEDS).map((library) => join(library, "src")), "shared"])
      for (const file of files(join(ROOT, dir))) {
        const text = readFileSync(file, "utf8");
        const named = [...text.matchAll(/^(?:import|export)\s+(?:type\s+)?(?:\w+\s*,\s*)?\{([^}]*)\}\s+from\s+["']silverware-core["']/gm)].flatMap(([, names]) => names!.split(",").map((n) => n.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0]!));
        expect(
          named.filter((name) => preactNames.has(name)),
          `${relative(ROOT, file)} imports Preact of silverware-core: write ${PREACT_MODULES.join(", ")}`,
        ).toEqual([]);
        // (The whole module, `core.useState`, would hide a use of Preact alike: each name is imported by name)
        expect(coreImportsOf(text.replace(new RegExp(`["'](?:${PREACT_MODULES.map(quoted).join("|")})["']`, "g"), '"x"')).includes("*"), `${relative(ROOT, file)} imports silverware-core whole: import its names`).toBe(false);
      }
  });

  // The names each module had as the core 1.0 was released: a name a later pin adds goes in a list of its own, of a
  // newer `@since`, so a plugin using it needs that core (a core 1.0 lacks it: its bundle would not link)
  const AT_1_0: Record<string, string[]> = {
    preact: ["Component", "Fragment", "cloneElement", "createContext", "createElement", "createPortal", "createRef", "h", "hydrate", "isValidElement", "options", "render", "toChildArray"],
    "preact/hooks": ["useCallback", "useContext", "useDebugValue", "useEffect", "useErrorBoundary", "useId", "useImperativeHandle", "useLayoutEffect", "useMemo", "useReducer", "useRef", "useState"],
    "preact/jsx-runtime": ["jsx", "jsxAttr", "jsxDEV", "jsxEscape", "jsxs", "jsxTemplate"],
    "@preact/signals": ["Signal", "action", "batch", "computed", "createModel", "effect", "signal", "untracked", "useComputed", "useModel", "useSignal", "useSignalEffect"],
  };

  it("each value of its modules the core re-exports, from that module, each list with its @since", async () => {
    for (const module of PREACT_MODULES) {
      const lists = listsOf(module);
      expect(lists.length, `src/api.ts re-exports ${module}`).toBeGreaterThan(0);
      for (const list of lists) expect(list.since, `${module}'s list ${list.names.join(", ")} has no @since`).toBeDefined();
      // (`preact/jsx-runtime`'s Fragment is preact's, re-exported once)
      const values = Object.keys(await import(module)).filter((name) => !(module === "preact/jsx-runtime" && name === "Fragment"));
      expect(lists.flatMap((list) => list.names).sort(), module).toEqual(values.sort());
      expect(lists.filter((list) => list.since === "1.0").flatMap((list) => list.names).sort(), `${module} @since 1.0: a name added later is @since its core`).toEqual([...AT_1_0[module]!].sort());
    }
  });
});

describe("reading", () => {
  it("who may import the core's test host", () => {
    expect(["a/src/x.test.ts", "a/src/testing.ts", "a/src/testing/page.ts", "playground/database.ts"].filter(mayImportTesting)).toHaveLength(4);
    expect(["a/src/index.ts", "a/src/attesting.ts", "shared/editor.ts", "a/src/testingx/y.ts"].filter(mayImportTesting)).toEqual([]);
  });

  it("an export's @since, from its doc comment alone", () => {
    const read = exportsOf('/**\n * A.\n * @since 1.2\n */\nexport const A = 1;\n\n/** B */\nexport function b() {}\n/** @since 2.0 */\nexport type C = 1;\n/** @since 1.1 */\nexport {\n  d,\n  e as f,\n} from "x";\nexport { g } from "y";\n');
    expect([...read]).toEqual([
      ["A", "1.2"],
      ["b", undefined],
      ["C", "2.0"],
      ["d", "1.1"],
      ["f", "1.1"],
      ["g", undefined],
    ]);
  });

  it("the names imported of the core", () => {
    expect(coreImportsOf('import { A, type B, c as d } from "silverware-core";\nimport type { E } from "silverware-core";\nimport { F } from "./x.ts";\nexport { G } from "silverware-core";\n')).toEqual(["A", "B", "c", "E", "G"]);
    expect(coreImportsOf('import * as core from "silverware-core";\n')).toEqual(["*"]);
    expect(coreImportsOf('import core, { A } from "silverware-core";\n')).toEqual(["A", "*"]);
    expect(coreImportsOf('const core = await import("silverware-core");\n')).toEqual(["*"]);
    // Preact's modules are the core's: values alone, JSX's in a .tsx file
    // The core's formulas alike, a module of their own: each read apart
    expect(coreImportsOf('import { FormulaError, type Grid } from "silverware-core/formulas";\nimport { VERSION } from "silverware-core";\n', false, ["silverware-core/formulas"])).toEqual(["FormulaError", "Grid"]);
    expect(coreImportsOf('import { FormulaError } from "silverware-core/formulas";\n')).toEqual([]);
    expect(coreImportsOf('import { useState, type Ref } from "preact/hooks";\nimport type { VNode } from "preact";\nimport { signal } from "@preact/signals";\n', true)).toEqual(["useState", "signal", "jsx", "jsxs", "Fragment"]);
  });
});
