// The parts kept apart, by what they import (a guard against a slip, as the
// table's isolation test is): the domain imports nothing outside it; the core
// and the dialogs no module; the modules nothing of how SilverBullet is
// reached (the bridge, space/silverbullet.ts); only index.ts makes that Space;
// no part writes a page's text itself: the page writer (shared/pages/) does,
// given changes (custom.ts alone hands a user's script the text's edits).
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

/** What a file imports, as paths from src/ (outside src/: as written) */
function imports(file: string): string[] {
  const text = readFileSync(file, "utf8");
  return [...text.matchAll(/^import[^"']*["']([^"']+)["']/gm)].map(([, spec]) => {
    const path = relative(SRC, join(file, "..", spec!)).replace(/\\/g, "/");
    return path.startsWith("..") ? spec! : path;
  });
}

const of = (folder: string) => files(join(SRC, folder)).map((file) => [relative(SRC, file).replace(/\\/g, "/"), imports(file)] as const);

describe("isolation", () => {
  it("keeps the domain to itself", () => {
    for (const [file, list] of of("tags")) expect(list.filter((path) => !path.startsWith("tags/")), file).toEqual([]);
  });
  it("keeps the core and the dialogs off the modules and SilverBullet", () => {
    for (const [file, list] of [...of("core"), ...of("ui")]) expect(list.filter((path) => path.startsWith("modules") || path === "bridge.ts" || path === "space/silverbullet.ts"), file).toEqual([]);
  });
  it("keeps the modules off each other and SilverBullet", () => {
    for (const [file, list] of of("modules")) expect(list.filter((path) => path.startsWith("modules/") || path === "bridge.ts" || path.startsWith("space/")), file).toEqual([]);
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
