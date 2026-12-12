// What shared/ may import (docs/archive/silverware-formulas-shared.md, *Decided* 3): it is bundled into each plugin, so it
// imports no plugin's code; the table model imports nothing of the formulas (Silverware Core's since step 3 of
// docs/silverware-core-work.md: what they import, silverware-core/src/isolation.test.ts).
import { describe, expect, it } from "vitest";
import { preactIn } from "../scripts/preactlayers.ts";
import { importedPath, importsOfFile, sourceFiles } from "../scripts/sourcecode.ts";

/** shared/'s files (tests and test helpers aside), each with the files its imports name, as paths of the repository */
function importsIn(dir: string): { readonly file: string; readonly imports: readonly string[] }[] {
  return sourceFiles(dir).map((file) => ({
    file,
    // (Statements, and types written in place: `import("./x.ts").Name`; a file's own, not a package's)
    imports: importsOfFile(file)
      .filter(({ spec }) => spec.startsWith("."))
      .map(({ spec }) => importedPath(file, spec.replace(/\?raw$/, ""))),
  }));
}

const files = importsIn("shared");
const offending = (from: string, allowed: (target: string) => boolean) =>
  files.filter((f) => f.file.startsWith(from)).flatMap((f) => f.imports.filter((target) => !allowed(target)).map((target) => `${f.file} -> ${target}`));

describe("what shared/ imports", () => {
  it("no plugin's code: shared/ is bundled into each, a plugin uses another only through its public API", () => {
    expect(files.length).toBeGreaterThan(50);
    expect(offending("shared/", (target) => target.startsWith("shared/"))).toEqual([]);
  });

  it("the table model imports nothing of the formulas, nor of the rest of shared/", () => {
    expect(files.some((f) => f.file === "shared/table/model.ts")).toBe(true);
    expect(offending("shared/table/", (target) => target.startsWith("shared/table/"))).toEqual([]);
  });
});

// Preact only where something is drawn (scripts/preactlayers.ts): shared/'s pure folders none
describe("Preact", () => {
  it("is in none of shared/'s pure folders", () => {
    expect(preactIn(["shared/markdown", "shared/pages", "shared/table", "shared/yaml", "shared/store.ts", "shared/placed.ts", "shared/keys.ts", "shared/filter.ts", "shared/filterhelp.ts"])).toEqual([]);
  });
});
