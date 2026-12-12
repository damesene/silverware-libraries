// What Silverware Assets DOCX imports: Silverware Assets only through the contract (shared/assets.ts), its types
// handed to Silverware Assets' Space Lua API by its init page; shared/'s reader shell and elements; no other plugin's code. docx-preview only in vendor.ts, which nothing imports
// (it is a file of its own, loaded when a document is drawn).
import { readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { ROOT, importsOf, sourceFiles } from "../../scripts/sourcecode.ts";

const SRC = import.meta.dirname;

/** The source files under a folder (tests and test helpers aside), as absolute paths */
const files = (dir: string): string[] => sourceFiles(dir).map((file) => join(ROOT, file));

/** What a file imports, as written (a package) or as a path from the repository's root where outside src/ */
function imports(file: string): string[] {
  const text = readFileSync(file, "utf8");
  return importsOf(text).map(({ spec }) => {
    if (!spec.startsWith(".")) return spec;
    const path = relative(SRC, join(file, "..", spec)).replace(/\\/g, "/");
    return path.startsWith("../../") ? path.slice("../../".length) : path;
  });
}

describe("isolation", () => {
  it("imports of shared/ the assets' contract, the reader's shell, the elements and an error's text alone, no other plugin's code", () => {
    const allowed = ["shared/assets.ts", "shared/docreader.tsx", "shared/silverbullet/keptkeys.ts", "shared/reads.ts", "shared/elements.ts", "shared/safehtml.ts", "shared/contentscale.ts", "shared/errors.ts"];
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

  it("has docx-preview in vendor.ts alone, which nothing imports", () => {
    for (const file of files(SRC).filter((one) => !one.endsWith("vendor.ts"))) {
      const list = imports(file);
      expect(list.filter((path) => path === "docx-preview" || path === "jszip" || path === "vendor.ts"), relative(SRC, file)).toEqual([]);
    }
  });
  it("names its classes, attributes and variables under its own prefix, swa-docx- (Silverware Assets' swa- before it: none of Assets' names nor another type's)", () => {
    const style = readFileSync(join(SRC, "..", "silverware-assets-docx-style.md"), "utf8");
    // (Silverware Assets' six variables are its readers' fallbacks, `--swa-docx-color, --swa-color, --sw-color`:
    // scripts/stylevariables.mjs; a shared reader's block, shared/docreader.css, written in its style page is its own: under its base, swa-docx)
    for (const [name, text] of [...files(SRC).map((file) => [relative(SRC, file), readFileSync(file, "utf8")] as const), ["style page", style] as const]) {
      const names = [...text.replace(/^\s*\/\/.*$/gm, "").replace(/--swa-(accent|background|color|line|danger|font)(?![\w-])/g, "").matchAll(/(?<![A-Za-z0-9-])-{0,2}(?:data-)?swa-[a-z]+/g)].map(([found]) => found.replace(/^-+|^data-/g, ""));
      expect(names.filter((found) => found !== "swa-docx"), name).toEqual([]);
    }
  });
});
