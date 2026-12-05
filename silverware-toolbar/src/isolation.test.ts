// What Silverware Toolbar may import of the other plugins: nothing (a guard against a slip, as the other plugins'
// isolation tests are). Silverware Icons is reached through its API, taken from Silverware Core's services,
// which shared/icons.ts reads (its stand-in without it), never through its code.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { preactIn } from "../../scripts/preactlayers.ts";

const SRC = import.meta.dirname;

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return files(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

/** What a file imports, as written */
function imports(file: string): string[] {
  return [...readFileSync(file, "utf8").matchAll(/^import[^"']*["']([^"']+)["']/gm)].map(([, spec]) => spec!);
}

describe("isolation", () => {
  it("imports no other plugin's code: Silverware Icons' API only through shared/icons.ts (Silverware Core's public module is every plugin's)", () => {
    for (const file of files(SRC)) {
      expect(imports(file).filter((spec) => /silverware-(?!toolbar\/|core$)[a-z]+/.test(spec)), relative(SRC, file)).toEqual([]);
    }
  });

  // Silverware Core (its page geometry, its host) read where the page is shown over and bound: the core, the binding,
  // index.ts. The formats and the migrations are pure: they read no page and no host
  it("reads Silverware Core nowhere in the formats and the migrations", () => {
    for (const file of [...files(join(SRC, "formats")), ...files(join(SRC, "migrations"))]) {
      expect(imports(file).filter((spec) => /^silverware-core/.test(spec)), relative(SRC, file)).toEqual([]);
    }
  });
});

// Preact only in the layers that draw (scripts/preactlayers.ts): none in those drawing nothing
describe("Preact", () => {
  it("is in no layer that draws nothing", () => {
    expect(preactIn(["silverware-toolbar/src/formats", "silverware-toolbar/src/migrations"])).toEqual([]);
  });
});
