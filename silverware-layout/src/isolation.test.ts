// The layers kept apart, by what they import (a guard against a slip, as the other plugins' isolation tests are):
// `model/` (widths, settings) imports nothing outside it; `core/` (the providers' registry, which width applies) the
// model and the contract (shared/layout.ts) alone; `ui/` (the dialog, the handle, the zoom) the model, shared UI and
// Silverware Core's overlays alone (as `grid/ui/`), never the host nor the bridge; `host/` (the page as any host has it: page.ts, marks.ts, widgets.ts) and the app
// (app.ts, widgetlayout.ts) know no SilverBullet; `host/silverbullet/` alone knows SilverBullet's page, and only
// its index.ts, SilverBullet's binding composing the rest, uses it and the bridge. No plugin's code but its own (another plugin only through
// its API, handed over by the init page). And no name of SilverBullet's page (its elements, its theme's variable) in
// the code or the style page's rules but host/silverbullet/'s: Silverware Layout could be carried to another host.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { preactIn } from "../../scripts/preactlayers.ts";

const SRC = import.meta.dirname;

function files(dir: string): string[] {
  // (A folder not made yet, an area planned: no files)
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return files(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

/**
 * What a file imports, as paths from src/ (outside src/: from the repository's root, `shared/…`, or as written; a
 * module by its name, `silverware-core`, as written)
 */
function imports(file: string): string[] {
  const text = readFileSync(file, "utf8");
  return [...text.matchAll(/^import[^"']*["']([^"']+)["']/gm)].map(([, spec]) => {
    if (!spec!.startsWith(".")) return spec!;
    const path = relative(SRC, join(file, "..", spec!)).replace(/\\/g, "/");
    return path.startsWith("../../") ? path.slice("../../".length) : path.startsWith("..") ? spec! : path;
  });
}

const of = (folder: string) => files(join(SRC, folder)).map((file) => [relative(SRC, file).replace(/\\/g, "/"), imports(file)] as const);

describe("isolation", () => {
  it("keeps the model to itself", () => {
    for (const [file, list] of of("model")) expect(list.filter((path) => !path.startsWith("model/")), file).toEqual([]);
  });
  it("keeps the core to the model and the contract", () => {
    for (const [file, list] of of("core")) expect(list.filter((path) => !path.startsWith("model/") && !path.startsWith("core/") && path !== "shared/layout.ts"), file).toEqual([]);
  });
  it("keeps the dialog off the host and the bridge", () => {
    for (const [file, list] of of("ui")) expect(list.filter((path) => path.startsWith("host/") || path === "bridge.ts" || path.startsWith("shared/pages/") || path.startsWith("shared/silverbullet/")), file).toEqual([]);
  });
  it("leaves SilverBullet to the host and the root, a page's text to the page writer", () => {
    for (const [file, list] of [...of("model"), ...of("core"), ...of("ui")]) expect(list.filter((path) => path === "bridge.ts" || path.startsWith("shared/pages/") || path.startsWith("shared/silverbullet/") || path === "shared/platform.ts"), file).toEqual([]);
  });
  it("keeps SilverBullet to its host and its binding: the host's other parts, the app and the widgets' layout know none", () => {
    const generic = [...of("host").filter(([file]) => !file.startsWith("host/silverbullet/")), ...of(".").filter(([file]) => file === "app.ts" || file === "widgetlayout.ts")];
    expect(generic.length).toBeGreaterThan(3);
    for (const [file, list] of generic) expect(list.filter((path) => path.startsWith("host/silverbullet/") || path === "bridge.ts" || path.startsWith("shared/pages/") || path.startsWith("shared/silverbullet/") || path === "shared/platform.ts"), file).toEqual([]);
    // (SilverBullet's host used by its binding alone)
    for (const [file, list] of of(".").filter(([file]) => !file.startsWith("host/silverbullet/") && file !== "index.ts")) expect(list.filter((path) => path.startsWith("host/silverbullet/")), file).toEqual([]);
  });

  it("names SilverBullet's page (its elements, its theme's variables) only in its host", () => {
    // Code less its comments; the style page's rules less theirs (its colors are the themes' variables every plugin reads)
    const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    // (Its editor's editable area too: the page's editor focused again is the host's, host/silverbullet/behaviour.ts)
    const sbNames = /\.cm-[a-z]|#sb-|\.sb-[a-z]|--editor-(width|font-size)|\[contenteditable/;
    for (const [file] of of(".").filter(([file]) => !file.startsWith("host/silverbullet/"))) expect(code(readFileSync(join(SRC, file), "utf8")).match(sbNames)?.[0], file).toBeUndefined();
    const style = readFileSync(join(SRC, "..", "silverware-layout-style.md"), "utf8");
    const rules = /```space-style\r?\n([\s\S]*?)```/.exec(style)?.[1] ?? "";
    expect(code(rules).match(sbNames)?.[0], "silverware-layout-style.md").toBeUndefined();
  });

  // Areas (docs/silverware-layout-grid.md): a part of Silverware Layout with Layout's layers inside, under the same
  // rules; Layout's own layers know no area, and no area knows another
  const AREAS = ["grid"];
  it("keeps an area's model to itself, and Layout's layers off every area", () => {
    for (const area of AREAS) {
      for (const [file, list] of of(`${area}/model`)) expect(list.filter((path) => !path.startsWith(`${area}/model/`)), file).toEqual([]);
    }
    // (But the binding's index.ts, which composes the areas with the rest as the entry did)
    for (const [file, list] of [...of("model"), ...of("core"), ...of("ui"), ...of("host").filter(([file]) => file !== "host/silverbullet/index.ts")]) {
      expect(list.filter((path) => AREAS.some((area) => path.startsWith(`${area}/`))), file).toEqual([]);
    }
  });

  it("keeps the areas apart", () => {
    for (const area of AREAS) {
      for (const [file, list] of of(area)) expect(list.filter((path) => AREAS.some((other) => other !== area && path.startsWith(`${other}/`))), file).toEqual([]);
    }
  });

  // Silverware Core's page geometry (its panels over the page, the content's scale) read where the page is laid out:
  // the app, the widgets' layout and SilverBullet's host. The model and the core are pure; the dialog, the handle and
  // the zoom ask their host (`HandleHost.view`, `watchView`), which another host gives its own way. Its overlays (a
  // dialog, a menu: host-free, one stack per window) are the UI's to draw by, nothing else of it
  it("reads Silverware Core in the app, the widgets' layout and the host alone, the UI its overlays", () => {
    for (const [file, list] of [...of("model"), ...of("core"), ...of("grid/model"), ...of("grid/core")]) expect(list.filter((path) => path === "silverware-core"), file).toEqual([]);
    // (The names the core's public module gives of its overlays, src/overlays.ts)
    const api = readFileSync(join(SRC, "..", "..", "silverware-core", "src", "api.ts"), "utf8");
    const overlays = new Set([...api.matchAll(/^export (?:type )?\{([^}]*)\} from "\.\/overlays\.ts"/gm)].flatMap(([, names]) => names!.split(",").map((name) => name.trim().replace(/^type\s+/, "")).filter(Boolean)));
    expect(overlays).toContain("overlays");
    for (const [file, list] of [...of("ui"), ...of("grid/ui")]) {
      if (!list.includes("silverware-core")) continue;
      const text = readFileSync(join(SRC, file), "utf8");
      const named = [...text.matchAll(/^import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*["']silverware-core["']/gm)].flatMap(([, names]) => names!.split(",").map((name) => name.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0]!).filter(Boolean));
      // (Every import of the core by name: a whole module or a default one is none of its overlays)
      expect(named.length, file).toBeGreaterThan(0);
      expect(text.match(/^import[^"']*["']silverware-core["']/gm)?.length, file).toBe(text.match(/^import\s+(?:type\s+)?\{[^}]*\}\s*from\s*["']silverware-core["']/gm)?.length);
      expect(named.filter((name) => !overlays.has(name)), file).toEqual([]);
    }
  });

  it("imports no other plugin's code (Silverware Core's public module is every plugin's)", () => {
    for (const [file, list] of of(".")) expect(list.filter((path) => /^silverware-(?!layout\/|core$)/.test(path)), file).toEqual([]);
  });
});

// Preact only in the layers that draw (scripts/preactlayers.ts): none in those drawing nothing
describe("Preact", () => {
  it("is in no layer that draws nothing", () => {
    expect(preactIn(["silverware-layout/src/model", "silverware-layout/src/core", "silverware-layout/src/grid/model", "silverware-layout/src/grid/core"])).toEqual([]);
  });
});
