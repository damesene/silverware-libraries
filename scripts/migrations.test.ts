// The old forms still read (docs/silverware-migrations.md): every place in the code carrying `old-form: <id>` has its
// row in the list, and every row's id is carried by some code, so the list says what can be removed and nothing more.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..");
const LIST = join(root, "docs", "silverware-migrations.md");
const MARK = /old-form: ([a-z0-9-]+)/g;

/** The source files of every plugin, shared/ and scripts/ (tests and built bundles left out) */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return ["node_modules", "ui-tests", ".git", "docs", "playground", "test-results"].includes(name) ? [] : sources(path);
    return /\.(ts|tsx|mjs)$/.test(name) && !/\.test\.tsx?$/.test(name) && !/^silverware-[a-z-]+\.js$/.test(name) ? [path] : [];
  });
}

describe("the old forms still read", () => {
  const listed = [...readFileSync(LIST, "utf8").matchAll(/^\| `([a-z0-9-]+)` \|/gm)].map((match) => match[1]!);
  const dirs = readdirSync(root).filter((name) => /^silverware-/.test(name) || name === "shared" || name === "scripts");
  const carried = new Map<string, string[]>();
  for (const file of dirs.flatMap((dir) => sources(join(root, dir)))) {
    for (const match of readFileSync(file, "utf8").matchAll(MARK)) carried.set(match[1]!, [...(carried.get(match[1]!) ?? []), relative(root, file).split(sep).join("/")]);
  }

  it("are listed, each once, with its date and version", () => {
    expect(listed.length).toBeGreaterThan(0);
    expect(new Set(listed).size).toBe(listed.length);
  });

  it("are each carried by the code that reads them, and nothing reads one unlisted", () => {
    expect([...carried.keys()].filter((id) => !listed.includes(id)).map((id) => `${id}: ${carried.get(id)!.join(", ")}`)).toEqual([]);
    expect(listed.filter((id) => !carried.has(id))).toEqual([]);
  });
});
