// What Silverware Assets PDF imports: Silverware Assets only through the contract (shared/assets.ts), its type handed to
// Silverware Assets' Space Lua API by its init page; shared/'s elements and the content's scale (its sizes following it),
// Silverware Core's page (the content's scale as a page is drawn) by its name alone; no other plugin's code.
import { readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { ROOT, importsOf, sourceFiles } from "../../scripts/sourcecode.ts";

const SRC = import.meta.dirname;

/** The source files under a folder (tests and test helpers aside), as absolute paths */
const files = (dir: string): string[] => sourceFiles(dir).map((file) => join(ROOT, file));

/** What a file imports, as paths from the repository's root where outside src/ (a module by its name, `silverware-core`, as written) */
function imports(file: string): string[] {
  const text = readFileSync(file, "utf8");
  return importsOf(text).map(({ spec }) => {
    if (!spec.startsWith(".")) return spec;
    const path = relative(SRC, join(file, "..", spec)).replace(/\\/g, "/");
    return path.startsWith("../../") ? path.slice("../../".length) : path;
  });
}

describe("isolation", () => {
  it("imports of shared/ the assets' contract, the reads, the elements and the content's scale alone, of plugins the core alone", () => {
    const allowed = ["shared/assets.ts", "shared/reads.ts", "shared/elements.ts", "shared/contentscale.ts", "silverware-core"];
    for (const file of files(SRC)) {
      const outside = imports(file).filter((path) => path.startsWith("shared/") || path.startsWith("silverware-") || path.startsWith(".."));
      expect(outside.filter((path) => !allowed.includes(path)), relative(SRC, file)).toEqual([]);
    }
  });
  it("reads the core in the preview alone (its page): pdf.js' loader, the type and the entry need none", () => {
    for (const file of files(SRC).filter((one) => relative(SRC, one).replace(/\\/g, "/") !== "preview.ts")) {
      expect(imports(file).filter((path) => path === "silverware-core"), relative(SRC, file)).toEqual([]);
    }
  });
  it("names its classes, attributes and variables under its own prefix, swa-pdf- (Silverware Assets' swa- before it: none of Assets' names nor another type's)", () => {
    const style = readFileSync(join(SRC, "..", "silverware-assets-pdf-style.md"), "utf8");
    // (Silverware Assets' six variables are its readers' fallbacks, `--swa-pdf-color, --swa-color, --sw-color`:
    // scripts/stylevariables.mjs; a shared reader's block, shared/docreader.css, written in its style page is its own: under its base, swa-pdf)
    for (const [name, text] of [...files(SRC).map((file) => [relative(SRC, file), readFileSync(file, "utf8")] as const), ["style page", style] as const]) {
      const names = [...text.replace(/^\s*\/\/.*$/gm, "").replace(/--swa-(accent|background|color|line|danger|font)(?![\w-])/g, "").matchAll(/(?<![A-Za-z0-9-])-{0,2}(?:data-)?swa-[a-z]+/g)].map(([found]) => found.replace(/^-+|^data-/g, ""));
      expect(names.filter((found) => found !== "swa-pdf"), name).toEqual([]);
    }
  });
});
