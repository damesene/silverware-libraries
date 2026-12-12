// A plugin's version stated in its code (Silverware Core's `VERSION`, Silverware Database's) is its library page's:
// what check-build reads (scripts/versions.mjs).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PLUGINS } from "./plugins.mjs";
import { validateCodeVersion } from "./versions.mjs";

const ROOT = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(join(ROOT, path), "utf8").replaceAll("\r\n", "\n");
const page = (version: string) => `---\nname: Library/x\nversion: ${version}\n---\n`;

describe("a plugin's VERSION in its code", () => {
  it("is its library page's, said where it is not or where none is exported", () => {
    expect(validateCodeVersion(page("3.0.0"), "x/src/version.ts", 'export const VERSION = "3.0.0";\n')).toBeUndefined();
    expect(validateCodeVersion(page("3.0.0"), "x/src/version.ts", 'export const VERSION = "2.0.0";\n')).toBe("x/src/version.ts: VERSION is 2.0.0, the library page says 3.0.0");
    expect(validateCodeVersion(page("3.0.0"), "x/src/version.ts", "export const VERSIONS = 1;\n")).toBe('x/src/version.ts exports no `VERSION = "X.Y.Z"`');
  });

  it("holds for each plugin stating it (its `versionFile`, scripts/plugins.mjs) as they are", () => {
    const stating = PLUGINS.filter((plugin) => plugin.versionFile);
    expect(stating.map((plugin) => plugin.folder)).toEqual(["silverware-core", "silverware-database"]);
    for (const { folder, versionFile } of stating) expect(validateCodeVersion(read(`${folder}/${folder}.md`), versionFile!, read(versionFile!))).toBeUndefined();
  });
});
