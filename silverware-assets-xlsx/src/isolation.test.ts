// What Silverware Assets XLSX imports: Silverware Assets only through the contract (shared/assets.ts), its types
// handed to Silverware Assets' Space Lua API by its init page; shared/'s reader shell and elements; no other plugin's code. ExcelJS only in vendor.ts, which nothing imports
// (it is a file of its own, loaded when a workbook is drawn).
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { preactIn } from "../../scripts/preactlayers.ts";

const SRC = import.meta.dirname;

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return files(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) && !entry.name.endsWith(".d.ts") ? [path] : [];
  });
}

/** What a file imports, as written (a package) or as a path from the repository's root where outside src/ */
function imports(file: string): string[] {
  const text = readFileSync(file, "utf8");
  return [...text.matchAll(/^(?:import|export)[^"']*from ["']([^"']+)["']/gm)].map(([, spec]) => {
    if (!spec!.startsWith(".")) return spec!;
    const path = relative(SRC, join(file, "..", spec!)).replace(/\\/g, "/");
    return path.startsWith("../../") ? path.slice("../../".length) : path;
  });
}

describe("isolation", () => {
  it("imports of shared/ the assets' contract, the reader's shell and the elements alone, no other plugin's code", () => {
    const allowed = ["shared/assets.ts", "shared/docreader.ts", "shared/silverbullet/keptkeys.ts", "shared/reads.ts", "shared/intl.ts", "shared/elements.ts", "shared/safehtml.ts", "shared/contentscale.ts"];
    for (const file of files(SRC)) {
      // (Silverware Core's public module is every plugin's)
      const outside = imports(file).filter((path) => path.startsWith("shared/") || (path.startsWith("silverware-") && path !== "silverware-core") || path.startsWith(".."));
      expect(outside.filter((path) => !allowed.includes(path)), relative(SRC, file)).toEqual([]);
    }
  });

  it("brings nothing more of shared/ through what it may import than what they need of it: SilverBullet's shortcuts the reader keeps, its commands and keys", () => {
    const through = ["shared/silverbullet/commands.ts", "shared/keys.ts"];
    for (const file of ["shared/silverbullet/keptkeys.ts", ...through]) {
      const outside = imports(join(SRC, "..", "..", file)).filter((path) => path.startsWith("shared/"));
      expect(outside.filter((path) => !through.includes(path)), file).toEqual([]);
    }
  });

  it("has ExcelJS in vendor.ts alone, which nothing imports", () => {
    for (const file of files(SRC).filter((one) => !one.endsWith("vendor.ts"))) {
      expect(imports(file).filter((path) => path.startsWith("exceljs") || path === "vendor.ts"), relative(SRC, file)).toEqual([]);
    }
  });
  it("names its classes, attributes and variables under its own prefix, swa-xlsx- (Silverware Assets' swa- before it: none of Assets' names nor another type's)", () => {
    const style = readFileSync(join(SRC, "..", "silverware-assets-xlsx-style.md"), "utf8");
    // (A shared reader's block, shared/docreader.css, written in its style page is its own: under its base, swa-xlsx)
    for (const [name, text] of [...files(SRC).map((file) => [relative(SRC, file), readFileSync(file, "utf8")] as const), ["style page", style] as const]) {
      const names = [...text.replace(/^\s*\/\/.*$/gm, "").matchAll(/(?<![A-Za-z0-9-])-{0,2}(?:data-)?swa-[a-z]+/g)].map(([found]) => found.replace(/^-+|^data-/g, ""));
      expect(names.filter((found) => found !== "swa-xlsx"), name).toEqual([]);
    }
  });
});

// Preact only in the layers that draw (scripts/preactlayers.ts): none in those drawing nothing
describe("Preact", () => {
  it("is in no layer that draws nothing", () => {
    expect(preactIn(["silverware-assets-xlsx/src/model.ts", "silverware-assets-xlsx/src/format.ts", "silverware-assets-xlsx/src/workbook.ts", "silverware-assets-xlsx/src/load.ts"])).toEqual([]);
  });
});
