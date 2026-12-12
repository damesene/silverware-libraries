// The layers, by what each folder imports (docs/silverware-database.md,
// *Layers*): each imports only from itself and the layers above it in LAYERS,
// so the model knows no store, the core no page, and nothing outside
// host/silverbullet/ names SilverBullet. Views, converters and modules sit
// above the core but are written against its API: they may import its types,
// never its code. Markdown (shared/markdown/) is read by the converters and the host.
// Checked from the first commit, folders not made yet included: what is added
// later falls under the rule as it comes.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { ROOT, importsOfFile, sourceFiles } from "../../scripts/sourcecode.ts";
import { preactIn } from "../../scripts/preactlayers.ts";

const SRC = import.meta.dirname;

// Top down: a layer imports from itself and the layers before it only; files at src/'s root (the entry) are the host's
const LAYERS = ["model", "domain", "views", "converters", "modules", "core", "store", "host"] as const;
type Layer = (typeof LAYERS)[number] | "root";

// Where an import goes: a package (npm), a file outside src/ (by its path from the repository's root), a file of src/
type Import = { readonly path: string; readonly typeOnly: boolean; readonly kind: "package" | "outside" | "src" };

/** The source files of a folder (tests and test helpers aside), absolute; its own alone where not `deep`; none where there is no such folder */
function files(dir: string, deep = true): string[] {
  if (!existsSync(dir)) return [];
  return sourceFiles(dir)
    .map((file) => join(ROOT, file))
    .filter((file) => deep || dirname(file) === dir);
}

/** What a file imports or re-exports (and loads by `import()`): a path from src/ (outside src/: from the repository's root), or a package as written */
function imports(file: string): Import[] {
  const found = importsOfFile(file);
  return found.map(({ spec, typeOnly }): Import => {
    if (!spec.startsWith(".")) return { path: spec, typeOnly, kind: "package" };
    const path = relative(SRC, join(file, "..", spec)).replace(/\\/g, "/");
    if (!path.startsWith("..")) return { path, typeOnly, kind: "src" };
    return { path: relative(join(SRC, "..", ".."), join(file, "..", spec)).replace(/\\/g, "/"), typeOnly, kind: "outside" };
  });
}

const layerIndex = (layer: Layer) => (layer === "root" ? LAYERS.length : LAYERS.indexOf(layer));

/** Why an import breaks the layering, undefined where it does not */
function wrong(given: Layer, file: string, one: Import): string | undefined {
  // (The binding composes the layers as the entry did: what the entry may import, it may; its definitions' registries,
  // the built-in views and converters with the kit's version, are of that composition)
  const layer: Layer = given === "host" && (file === "host/silverbullet/index.ts" || file === "host/silverbullet/definitions.ts") ? "root" : given;
  // (Formulas are calculated in the domain, pure; the core and the entry hand them over, nothing below calculates)
  if (one.path === "silverware-core/formulas") return ["domain", "core", "root"].includes(layer) ? undefined : `${one.path}: formulas are the domain's (the core and the entry hand them over)`;
  // A package (npm): the layer's own choice
  if (one.kind === "package") return undefined;
  if (one.kind === "outside" && !one.path.startsWith("shared/")) return `${one.path}: nothing outside src/ but shared/`;
  if (one.path.startsWith("shared/")) {
    // Pure data: a filter's and a comparison's rules, an icon's reference, a value read as an object, an error's text, YAML's forms
    if (/^shared\/(filter|filterhelp|compare|iconref|objects|errors)\.ts$/.test(one.path) || one.path.startsWith("shared/yaml/")) return undefined;
    // (The table model, what the formulas calculate on: the domain's alike)
    if (one.path.startsWith("shared/table/")) return ["domain", "core", "root"].includes(layer) ? undefined : `${one.path}: formulas are the domain's (the core and the entry hand them over)`;
    if (one.path.startsWith("shared/pages/")) return file.startsWith("store/pages/") || layer === "host" || layer === "root" ? undefined : `${one.path}: the page writer is the pages store's and the host's`;
    if (one.path.startsWith("shared/markdown/")) return ["converters", "host", "root"].includes(layer) ? undefined : `${one.path}: markdown is the converters' and the host's`;
    if (one.path === "shared/platform.ts") return ["core", "store", "host", "root"].includes(layer) ? undefined : `${one.path}: the platform is the core's, the stores' and the host's`;
    return ["views", "modules", "core", "host", "root"].includes(layer) ? undefined : `${one.path}: shared UI is for what draws`;
  }
  // (A file at src/'s root, the entry's: Silverware Database's version among them, read by the entry alone)
  if (!one.path.includes("/")) return layer === "root" ? undefined : `${one.path}: the entry's`;
  const other = one.path.split("/")[0] as Layer;
  const at = LAYERS.indexOf(other as (typeof LAYERS)[number]);
  if (at < 0) return `${one.path}: no layer`;
  // A converter reads text: nothing of what draws (views) is its
  if (layer === "converters" && other === "views") return `${one.path}: views are not the converters'`;
  if (at <= layerIndex(layer)) return undefined;
  // Only `import type { … }` counts as types: `import { type A }` reads as a value import, the stricter side
  if ((layer === "views" || layer === "converters" || layer === "modules") && other === "core" && one.typeOnly) return undefined;
  return `${one.path}: a layer below`;
}

const scanned = (): [Layer, string][] => [
  ...LAYERS.flatMap((layer) => files(join(SRC, layer)).map((file): [Layer, string] => [layer, file])),
  ...files(SRC, false).map((file): [Layer, string] => ["root", file]),
];

/**
 * Whether a module's code reads Silverware Core's page geometry: `page` imported and used but for the window's events
 * (`page.onScroll`, `onResize`, `onSeenChange`), or taken under another name or the whole module
 */
function readsGeometry(code: string): boolean {
  // (The whole module: its page reachable under any name)
  if (/^import\s+\*\s+as\s+\w+\s+from\s*["']silverware-core["']/m.test(code)) return true;
  const imports = [...code.matchAll(/^import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*["']silverware-core["']/gm)];
  const named = imports.flatMap(([, names]) => names!.split(",").map((one) => one.trim())).filter((one) => /^page\b/.test(one));
  if (!named.length) return false;
  // (Taken under another name: read as a geometry read)
  if (named.some((one) => one !== "page")) return true;
  // (Every other mention of it in the code, but its import, one of the window's events: not destructured, aliased,
  // indexed nor read)
  const rest = code
    .replace(/^import\s[^;]*from\s*["']silverware-core["'];?$/gm, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "");
  return [...rest.matchAll(/\bpage\b(\.\w+)?/g)].some(([, member]) => ![".onScroll", ".onResize", ".onSeenChange"].includes(member ?? ""));
}

describe("isolation", () => {
  it("reads the imports it checks (an empty check passes nothing)", () => {
    expect(imports(join(SRC, "store", "memory.ts")).map((one) => one.path)).toContain("core/store.ts");
    expect(scanned().length).toBeGreaterThan(5);
  });

  it("keeps each layer to itself and the layers above it", () => {
    for (const [layer, file] of scanned()) {
      const name = relative(SRC, file).replace(/\\/g, "/");
      expect(imports(file).flatMap((one) => wrong(layer, name, one) ?? []), name).toEqual([]);
    }
  });

  // Silverware Core's page geometry (the editor's area) read by the binding alone, where it reads it: the peek is the
  // core's side panel, which places itself, so no module asks for the editor's area. The window's scrolls, resizes and
  // part seen (`page.onScroll`, `onResize`, `onSeenChange`) are no geometry read: what a module lays out of the flow
  // follows them (the formula property's picker)
  it("reads Silverware Core's page geometry in its binding alone", () => {
    const geometry = (file: string) => readsGeometry(readFileSync(file, "utf8"));
    const reading = scanned().filter(([, file]) => geometry(file)).map(([, file]) => relative(SRC, file).replace(/\\/g, "/"));
    expect(reading.filter((file) => !file.startsWith("host/silverbullet/"))).toEqual([]);
  });

  it("tells a geometry read from the window's events in a module's code", () => {
    const of = (body: string) => readsGeometry(`import { page } from "silverware-core";\n${body}`);
    expect(of("// the page's scrolls\nconst stop = page.onScroll(doc, place);\npage.onResize(doc, place);")).toBe(false);
    expect(of("page.editor.rect();")).toBe(true);
    expect(of("const { editor } = page;")).toBe(true);
    expect(of('page["editor"];')).toBe(true);
    expect(of("const geometry = page;")).toBe(true);
    expect(readsGeometry(`import { page as geometry } from "silverware-core";\ngeometry.onScroll(doc, place);`)).toBe(true);
    expect(readsGeometry(`import * as core from "silverware-core";\ncore.page.editor.rect();`)).toBe(true);
    expect(readsGeometry(`import { overlays } from "silverware-core";\noverlays.open(element, {});`)).toBe(false);
  });

  it("leaves SilverBullet's names of its index and pages to its binding: the stores ask the platform", () => {
    for (const file of files(join(SRC, "store")).filter((one) => !/(\.test|testing)\.tsx?$/.test(one))) {
      const code = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      expect(code.match(/\b(lastModified|itags|displayName|pageDecoration|isValidName|PAGE_KEYS)\b|["']task["']/g) ?? [], relative(SRC, file)).toEqual([]);
    }
  });

  it("leaves pages, frontmatter and SilverBullet out of the model, the domain, the views, the converters, the modules and the core", () => {
    for (const layer of ["model", "domain", "views", "converters", "modules", "core"]) {
      for (const file of files(join(SRC, layer))) {
        const code = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
        expect(/shared\/pages\//.test(code), relative(SRC, file)).toBe(false);
        expect(/\b(frontmatter|silverbullet)\b/i.test(code), relative(SRC, file)).toBe(false);
      }
    }
  });
});

// Preact only in the layers that draw (scripts/preactlayers.ts): none in those drawing nothing
describe("Preact", () => {
  it("is in no layer that draws nothing", () => {
    expect(preactIn(["silverware-database/src/model", "silverware-database/src/domain", "silverware-database/src/converters", "silverware-database/src/store"])).toEqual([]);
  });
});
