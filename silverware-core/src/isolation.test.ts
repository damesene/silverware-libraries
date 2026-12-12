// Silverware Core's layers, by what each file imports (docs/silverware-core.md, *SilverBullet kept apart*): src/ is
// host-free, its binding of SilverBullet in src/host/silverbullet/ alone, imported by the entry (index.ts) only; no
// plugin's code; shared/silverbullet/ by the binding only. The formulas (src/formulas/, their public module formulas.ts)
// are a bundle of their own (silverware-core-formulas.js, docs/silverware-core.md *Services* G): nothing of the main
// file imports them, and they take the main file as a plugin does (`silverware-core`), never by its path. The test host
// (testing.ts, `silverware-core/testing`) is an entry too, for tests and the playground: it may import the binding, and
// nothing of the core's files imports it nor the binding's memory (host/silverbullet/testing.ts).
import { readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { ROOT, importsOf, sourceFiles } from "../../scripts/sourcecode.ts";
import { preactIn } from "../../scripts/preactlayers.ts";

const SRC = import.meta.dirname;

/** The source files under a folder (tests and test helpers aside), as absolute paths */
const files = (dir: string): string[] => sourceFiles(dir).map((file) => join(ROOT, file));

/** Each file's imports, as paths from src/ (outside src/: from the repository's root; a package as written) */
const imports = files(SRC).map((file) => {
  const text = readFileSync(file, "utf8");
  const specs = importsOf(text).map(({ spec }) => spec);
  return { file: relative(SRC, file).replace(/\\/g, "/"), specs: specs.map((spec) => (spec.startsWith(".") ? relative(SRC, join(file, "..", spec)).replace(/\\/g, "/") : spec)) };
});

describe("isolation", () => {
  it("has its files read", () => {
    expect(imports.map((i) => i.file)).toContain("api.ts");
  });

  it("keeps src/ off the binding of SilverBullet, but the entries (index.ts, the test host's testing.ts)", () => {
    for (const { file, specs } of imports.filter((i) => !i.file.startsWith("host/") && i.file !== "index.ts" && i.file !== "testing.ts")) expect(specs.filter((spec) => spec.startsWith("host/")), file).toEqual([]);
  });

  it("keeps the test host apart: no file of the core imports it, its memory imported by its entry alone", () => {
    expect(imports.some((i) => i.file === "testing.ts")).toBe(true);
    const testing = (spec: string) => spec === "testing.ts" || spec === "silverware-core/testing" || spec === "host/silverbullet/testing.ts";
    for (const { file, specs } of imports.filter((i) => i.file !== "testing.ts")) expect(specs.filter(testing), file).toEqual([]);
  });

  it("imports no plugin's code, and shared/silverbullet/ in the binding only", () => {
    for (const { file, specs } of imports) {
      expect(specs.filter((spec) => /^\.\.\/\.\.\/silverware-/.test(spec)), file).toEqual([]);
      if (!file.startsWith("host/silverbullet/")) expect(specs.filter((spec) => spec.includes("shared/silverbullet/")), file).toEqual([]);
    }
  });
});

describe("the formulas, a file of their own", () => {
  // (A file of them by its path, or the public module by its name, which tsconfig's `paths` would bundle into the main file)
  const formulas = (file: string) => file === "formulas.ts" || file.startsWith("formulas/") || file === "silverware-core/formulas";

  it("are imported by nothing of the main file: a space without Silverware Table and Database loads none of them", () => {
    expect(imports.some((i) => i.file === "formulas/evaluate.ts")).toBe(true);
    for (const { file, specs } of imports.filter((i) => !formulas(i.file))) expect(specs.filter(formulas), file).toEqual([]);
  });

  it("import their own files, the table model, the filter's number reading, `isObject`, an error's text, definitions over the loads of Space Lua, and the main file only as `silverware-core`", () => {
    for (const { file, specs } of imports.filter((i) => formulas(i.file)))
      expect(
        specs.filter((spec) => !formulas(spec) && !spec.startsWith("../../shared/table/") && spec !== "../../shared/filter.ts" && spec !== "../../shared/objects.ts" && spec !== "../../shared/errors.ts" && spec !== "../../shared/definitions.ts" && spec !== "silverware-core"),
        file,
      ).toEqual([]);
  });

  it("draw nothing: no Preact", () => {
    expect(preactIn(["silverware-core/src/formulas", "silverware-core/src/formulas.ts"])).toEqual([]);
  });
});

