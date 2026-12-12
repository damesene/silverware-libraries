// What Silverware Assets imports (a guard against a slip, as the other plugins' isolation tests are): its layers kept
// apart. `model/` (the settings) imports nothing outside it; `core/` (the registry, which type, view and action apply,
// an embed found in the text) the model and shared/'s pure parts; `builtin/` (the types and actions of its own)
// registers through the contract alone (shared/assets.ts, how an element is made, Preact, which draws its panels, and of
// Silverware Core, every plugin's, its overlays alone: its side panel, its stack), as anyone's; `ui/` (the card, the menus, the Media tab)
// never the host, the core's host as taken (host.ts) or the page writer, of Silverware Core its overlays alone; `host/silverbullet/` alone knows SilverBullet, used by its own index.ts, its
// binding. No other plugin's code: Silverware Layout only through its API, taken from Silverware Core's services, by the
// contracts in shared/ (shared/layout.ts, shared/rendered.ts). And no name of SilverBullet's page in the code but
// host/silverbullet/'s.
import { existsSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { beyondOverlays, overlayNames } from "../../scripts/coreoverlays.ts";
import { preactIn } from "../../scripts/preactlayers.ts";
import { ROOT, importsOf, sourceFiles } from "../../scripts/sourcecode.ts";

const SRC = import.meta.dirname;

/** The source files under a folder (tests and test helpers aside), as absolute paths; none in a folder not made yet (an area planned) */
const files = (dir: string): string[] => (existsSync(dir) ? sourceFiles(dir).map((file) => join(ROOT, file)) : []);

/**
 * What a file imports, as paths from src/ (outside src/: from the repository's root, `shared/…`, or as written; a
 * module by its name, `silverware-core`, as written)
 */
function imports(file: string): string[] {
  const text = readFileSync(file, "utf8");
  return importsOf(text).map(({ spec }) => {
    if (!spec.startsWith(".")) return spec;
    const path = relative(SRC, join(file, "..", spec)).replace(/\\/g, "/");
    return path.startsWith("../../") ? path.slice("../../".length) : path.startsWith("..") ? spec : path;
  });
}

const of = (folder: string) => files(join(SRC, folder)).map((file) => [relative(SRC, file).replace(/\\/g, "/"), imports(file)] as const);
const SILVERBULLET = (path: string) => path === "host.ts" || path.startsWith("host/") || path.startsWith("shared/pages/") || path.startsWith("shared/silverbullet/") || path === "shared/platform.ts";

describe("isolation", () => {
  it("keeps the model to itself", () => {
    expect(of("model").length).toBeGreaterThan(0);
    for (const [file, list] of of("model")) expect(list.filter((path) => !path.startsWith("model/")), file).toEqual([]);
  });

  it("keeps the core to the model and shared/'s pure parts", () => {
    for (const [file, list] of of("core")) expect(list.filter((path) => !path.startsWith("model/") && !path.startsWith("core/") && path !== "shared/assets.ts" && path !== "shared/definitions.ts" && path !== "shared/errors.ts" && !path.startsWith("shared/markdown/")), file).toEqual([]);
  });

  it("registers the built-in types and actions through the contract alone, as anyone's", () => {
    for (const [file, list] of of("builtin")) expect(list.filter((path) => !path.startsWith("builtin/") && path !== "shared/assets.ts" && path !== "shared/elements.ts" && path !== "silverware-core" && path !== "preact" && path !== "preact/hooks"), file).toEqual([]);
  });

  it("keeps SilverBullet to its host and its binding", () => {
    for (const [file, list] of [...of("model"), ...of("core"), ...of("builtin"), ...of("ui")]) expect(list.filter(SILVERBULLET), file).toEqual([]);
    for (const [file, list] of of(".").filter(([file]) => !file.startsWith("host/silverbullet/") && file !== "index.ts")) expect(list.filter((path) => path.startsWith("host/silverbullet/") || path === "host.ts"), file).toEqual([]);
  });

  it("names SilverBullet's page only in its host", () => {
    const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    const sbNames = /\.cm-[a-z]|#sb-|\.sb-[a-z]|--editor-(width|font-size)|editorView/;
    for (const [file] of of(".").filter(([file]) => !file.startsWith("host/silverbullet/"))) expect(code(readFileSync(join(SRC, file), "utf8")).match(sbNames)?.[0], file).toBeUndefined();
    const style = readFileSync(join(SRC, "..", "silverware-assets-style.md"), "utf8");
    const rules = /```space-style\r?\n([\s\S]*?)```/.exec(style)?.[1] ?? "";
    expect(code(rules).match(sbNames)?.[0], "silverware-assets-style.md").toBeUndefined();
  });

  it("reads of Silverware Layout's marks only the width it lays a frame out at (shared/layout.ts), none of its classes", () => {
    const style = readFileSync(join(SRC, "..", "silverware-assets-style.md"), "utf8");
    const rules = (/```space-style\r?\n([\s\S]*?)```/.exec(style)?.[1] ?? "").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(rules.match(/\.swl-[a-z-]+|data-swl-(?!width\b)[a-z-]+|--swl-[a-z-]+/g) ?? []).toEqual([]);
    for (const [file] of of(".")) expect(readFileSync(join(SRC, file), "utf8").replace(/^\s*\/\/.*$/gm, "").match(/swl-(?!embed\b)[a-z-]+/g) ?? [], file).toEqual([]);
  });

  it("reaches into SilverBullet past its API in one file alone (SILVERBULLET-INTERNAL: host/silverbullet/editorposition.ts, a drop's point; an element's place is its public editor.posAtDOM)", () => {
    const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    for (const [file] of of(".").filter(([file]) => file !== "host/silverbullet/editorposition.ts")) {
      expect(code(readFileSync(join(SRC, file), "utf8")).match(/\bclient\b\s*\?*\.|editorView|posAtCoords/)?.[0], file).toBeUndefined();
    }
  });

  it("names nothing under a type plugin's prefix (swa-pdf-, swa-docx-, swa-xlsx-: Silverware Assets PDF's, DOCX's, XLSX's, after its own swa-)", () => {
    const style = readFileSync(join(SRC, "..", "silverware-assets-style.md"), "utf8");
    const theirs = /swa-(pdf|docx|xlsx)-[a-z]/;
    expect(style.match(theirs)?.[0], "style page").toBeUndefined();
    for (const [file] of of(".")) expect(readFileSync(join(SRC, file), "utf8").match(theirs)?.[0], file).toBeUndefined();
  });

  // Silverware Core read by the host, the entry and what the binding takes of the core's host (host.ts: its type
  // alone; the side panel's area from its page geometry): the model
  // and the core are pure; the built-in actions, the UI and the decorator draw by its overlays (a side panel, a dialog:
  // host-free, one stack per window), nothing else of it, asking the host for the rest
  it("reads Silverware Core in its host and its entry, the built-in actions, the UI and the decorator its overlays alone", () => {
    expect(of("host").flatMap(([, list]) => list)).toContain("silverware-core");
    const rootLayers = of(".").filter(([file]) => !file.includes("/") && file !== "index.ts" && file !== "host.ts");
    expect(rootLayers.map(([file]) => file)).toContain("decorate.ts");
    for (const [file, list] of [...of("model"), ...of("core")]) expect(list.filter((path) => path.startsWith("silverware-core")), file).toEqual([]);
    const overlays = overlayNames();
    for (const [file, list] of [...of("builtin"), ...of("ui"), ...rootLayers]) {
      expect(list.filter((path) => path.startsWith("silverware-core") && path !== "silverware-core"), file).toEqual([]);
      expect(beyondOverlays(readFileSync(join(SRC, file), "utf8"), overlays), file).toEqual([]);
    }
  });

  it("imports no other plugin's code (Silverware Core's public module is every plugin's)", () => {
    for (const [file, list] of of(".")) expect(list.filter((path) => /^silverware-(?!assets\/|core$)/.test(path)), file).toEqual([]);
  });
});

// Preact only in the layers that draw (scripts/preactlayers.ts): none in those drawing nothing
describe("Preact", () => {
  it("is in no layer that draws nothing", () => {
    expect(preactIn(["silverware-assets/src/model", "silverware-assets/src/core"])).toEqual([]);
  });
});
