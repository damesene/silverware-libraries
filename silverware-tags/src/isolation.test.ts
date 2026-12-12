// The parts kept apart, by what they import (a guard against a slip, as the
// table's isolation test is): the domain imports nothing outside it; the core
// and the dialogs no module; the modules nothing of how SilverBullet is
// reached (the core's host, host/silverbullet/space.ts); only index.ts makes that Space;
// no part writes a page's text itself: the page writer (shared/pages/) does,
// given changes (custom.ts alone hands a user's script the text's edits).
import { readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { preactIn } from "../../scripts/preactlayers.ts";
import { ROOT, importsOf, sourceFiles } from "../../scripts/sourcecode.ts";

const SRC = import.meta.dirname;

/** The source files under a folder (tests and test helpers aside), as absolute paths */
const files = (dir: string): string[] => sourceFiles(dir).map((file) => join(ROOT, file));

/** What a file imports, as paths from src/ (outside src/: as written) */
function imports(file: string): string[] {
  const text = readFileSync(file, "utf8");
  return importsOf(text).map(({ spec }) => {
    // (A package's import, preact's: as written)
    if (!spec.startsWith(".")) return spec;
    const path = relative(SRC, join(file, "..", spec)).replace(/\\/g, "/");
    return path.startsWith("..") ? spec : path;
  });
}

const of = (folder: string) => files(join(SRC, folder)).map((file) => [relative(SRC, file).replace(/\\/g, "/"), imports(file)] as const);

describe("isolation", () => {
  it("keeps the domain to itself", () => {
    for (const [file, list] of of("tags")) expect(list.filter((path) => !path.startsWith("tags/")), file).toEqual([]);
  });
  it("keeps the core and the dialogs off the modules and SilverBullet", () => {
    for (const [file, list] of [...of("core"), ...of("ui")]) expect(list.filter((path) => path.startsWith("modules") || path === "config.ts" || path === "host.ts" || path.startsWith("host/")), file).toEqual([]);
  });
  it("keeps the modules off each other and SilverBullet", () => {
    for (const [file, list] of of("modules")) expect(list.filter((path) => path.startsWith("modules/") || path === "host.ts" || path.startsWith("host/") || path.startsWith("space/")), file).toEqual([]);
  });
  it("leaves writing a page's text to the page writer", () => {
    const writing = /\b(renameTags|removeTags|addPageTags|removePageTags|writeTags|writeKey|applyEdits|minimalEdit)\b/;
    for (const [file] of [...of("core"), ...of("ui"), ...of("modules"), ...of("space"), ...of("tags")]) {
      const imported = [...readFileSync(join(SRC, file), "utf8").matchAll(/^import\s*(?:type\s*)?\{([^}]*)\}/gm)].map(([, names]) => names!).join(",");
      expect(writing.test(imported), file).toBe(false);
    }
  });
});

// Preact only in the layers that draw (scripts/preactlayers.ts): none in those drawing nothing
describe("Preact", () => {
  it("is in no layer that draws nothing", () => {
    expect(preactIn(["silverware-tags/src/space", "silverware-tags/src/tags"])).toEqual([]);
  });
});
