// The interaction tests find our elements by role, label, text or test id, never by our CSS classes: those are
// internal (docs/silverware-theming-api.md) and may change in any release, a test reading one breaking with a rename
// that changes nothing a user sees (root CLAUDE.md, *Interaction tests find elements by role and test id*). What is
// counted in a file of a `ui-tests/` folder and in scripts/ui-test-helpers.ts, which they all share: a class selector
// of ours (`.swt-…`, `.swk-…`, `.swa-pdf-…`: a dot and a plugin's prefix) and a line reading an element's classes
// (`toHaveClass`, `classList`, `className`) for one of ours. SilverBullet's own classes (`.cm-line`,
// `.sb-table-widget`) are not ours and stay. The baselines' capture code reads classes where it records what a part
// draws (scripts/ui-test-baselines.ts).
//
// None is allowed: the last were rewritten in maintainability review 2 (2026-12-11), the state a test reads given as ARIA
// or a `data-` attribute of the plugin's where none was.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "..");

// A class selector of ours: a dot, after a tag's name (`section.swa-docx-docx`) or nothing of a word, a path's `/`,
// another dot or `-`, and a plugin's prefix, `sw` and a letter or none
const SELECTOR = /(?<![\w/.@-])(?:[a-z][a-z0-9]*)?\.sw[a-z]?-[a-z0-9]/g;
// A line reading an element's classes for one of ours
const CLASS_READ = /\b(toHaveClass|classList|className)\b/;
const OURS = /(?<![\w.@-])sw[a-z]?-[a-z0-9]/;

/** The interaction tests' files: each folder's `ui-tests/` (a plugin's, cross-plugin/), its area folders too */
function uiTestFiles(): string[] {
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return walk(path);
      return /\.tsx?$/.test(entry.name) ? [path] : [];
    });
  return readdirSync(ROOT, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== "node_modules")
    .flatMap((entry) => {
      try {
        return walk(join(ROOT, entry.name, "ui-tests"));
      } catch {
        return [];
      }
    });
}

/** How many class selectors of ours and reads of our classes a file's text holds, its comments left out */
export function classUses(text: string): number {
  return text.split("\n").reduce((count, line) => {
    const code = line.replace(/^\s*(\/\/|\*|\/\*).*$/, "");
    const selectors = [...code.matchAll(SELECTOR)].length;
    const read = selectors === 0 && CLASS_READ.test(code) && OURS.test(code) ? 1 : 0;
    return count + selectors + read;
  }, 0);
}

describe("interaction tests finding our elements", () => {
  it("use no class of ours", () => {
    const found = Object.fromEntries(
      [...uiTestFiles(), join(ROOT, "scripts", "ui-test-helpers.ts")]
        .map((file) => [relative(ROOT, file).replace(/\\/g, "/"), classUses(readFileSync(file, "utf8"))] as const)
        .filter(([, count]) => count > 0),
    );
    expect(found).toEqual({});
  });

  it("counts a class selector of ours and a read of our classes, not SilverBullet's, a file's name or a comment", () => {
    expect(classUses(`page.locator(".swt-cell .swt-handle")`)).toBe(2);
    expect(classUses(`page.locator("#sb-main .swa-pdf-preview > img")`)).toBe(1);
    expect(classUses(`await expect(bar).toHaveClass(/swb-docked/);`)).toBe(1);
    expect(classUses(`el.classList.contains("swl-grid-shown")`)).toBe(1);
    expect(classUses(`page.locator(".cm-line .sb-table-widget")`)).toBe(0);
    expect(classUses(`page.locator("table.swa-xlsx-sheet tr")`)).toBe(1);
    expect(classUses(`await libraryFiles("swk-probe.js", () => PROBE); page.locator("Library/damesene/silverware-core.js")`)).toBe(0);
    expect(classUses(`page.getByTestId("swt-column-resize")`)).toBe(0);
    expect(classUses(`page.locator('[data-testid="swt-cell"]')`)).toBe(0);
    expect(classUses(`  // the cell's .swt-handle\n  /** .swd-peek */`)).toBe(0);
    expect(classUses(`await expect(page.locator(".cm-line")).toHaveClass(/cm-activeLine/);`)).toBe(0);
  });
});

// A test id is for tests alone: no style rule selects by it (a page's CSS, shared/'s templates), so tests may add and
// move one freely
describe("test ids", () => {
  it("are selected by no style", () => {
    const styles = [
      ...readdirSync(ROOT, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && entry.name.startsWith("silverware-"))
        .flatMap((entry) => readdirSync(join(ROOT, entry.name)).filter((name) => name.endsWith("-style.md")).map((name) => join(ROOT, entry.name, name))),
      ...readdirSync(join(ROOT, "shared")).filter((name) => name.endsWith(".css")).map((name) => join(ROOT, "shared", name)),
    ];
    expect(styles.length).toBeGreaterThan(10);
    expect(styles.filter((file) => readFileSync(file, "utf8").includes("data-testid")).map((file) => relative(ROOT, file))).toEqual([]);
  });
});
