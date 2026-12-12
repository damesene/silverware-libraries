// The CLAUDE.md files name the repository's files in backticks (`shared/pages/`, `core/dialog.ts`): each such path must
// be a file or folder of the repository, so a file moved or removed is not left named where the next reader looks for
// it. A path is read from the repository's root, from the CLAUDE.md's folder, from its plugin's src/, or as the end of
// a file's path anywhere in the repository (a plugin's notes name its files from its own folders). A folder of one
// name alone (`src/`, `Library/`) says too little to check. What a CLAUDE.md names of SilverBullet's own source (its
// `client/`, `plugs/`, `ui/`) is no file of ours: EXTERNAL.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "..");
const SKIPPED = new Set(["node_modules", ".git", ".cache", "test-results", "playwright-report", "dist"]);

// SilverBullet's source and others' named in the notes (their folders' names as SilverBullet's repository has them)
const EXTERNAL = /^(client|plugs|lib|common|web|server|libraries|plug-api|cmd|website|ui|src\/codemirror|xychart|node_modules)\//;

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (SKIPPED.has(entry.name)) return [];
    const path = join(dir, entry.name);
    return entry.isDirectory() ? [`${path}/`, ...walk(path)] : [path];
  });
}

// (A folder's path with its `/`, as a CLAUDE.md names one)
const ALL = walk(ROOT).map((path) => relative(ROOT, path).replace(/\\/g, "/") + (path.endsWith("/") ? "/" : ""));

/** The paths a text names in backticks: a word with a `/` and a file's extension or a folder's `/` at its end, nothing of code in it */
export function namedPaths(text: string): string[] {
  const found = new Set<string>();
  for (const [, inner] of text.matchAll(/`([^`\s]+)`/g)) {
    const path = inner!.replace(/^\.\//, "").replace(/[),.:;]+$/, "");
    if (!path.includes("/") || /[<>*{}()[\]=$'"|]|\.\.\./.test(path) || /^(https?:|\/\/|@|\.)/.test(path)) continue;
    if (!/\.(ts|tsx|mjs|js|json|jsonc|md|css|yml|yaml)$|\/$/.test(path) || /^[^/]+\/$/.test(path)) continue;
    found.add(path);
  }
  return [...found];
}

/** Whether a path a CLAUDE.md names is a file or folder of the repository, as its reader would look for it */
function exists(path: string, from: string): boolean {
  const plugin = from.split("/")[0]!;
  const candidates = [path, join(dirname(from), path), join(plugin, "src", path), join(plugin, path)].map((one) => one.replace(/\\/g, "/"));
  if (candidates.some((one) => existsSync(join(ROOT, one)))) return true;
  return ALL.some((one) => one.endsWith(`/${path}`));
}

describe("the CLAUDE.md files", () => {
  it("name only files and folders the repository has", () => {
    const notes = ALL.filter((path) => path.endsWith("CLAUDE.md"));
    expect(notes.length).toBeGreaterThan(5);
    const missing = notes.flatMap((from) =>
      namedPaths(readFileSync(join(ROOT, from), "utf8"))
        .filter((path) => !EXTERNAL.test(path) && !exists(path, from))
        .map((path) => `${from}: ${path}`),
    );
    expect(missing).toEqual([]);
  });

  it("read a path in backticks, not code nor a URL", () => {
    expect(namedPaths("`shared/pages/` and `core/dialog.ts`, `a.b`, `x/y`, `${a}/b.ts`, `https://x.org/a.md`, `./scripts/x.mjs`, `src/`.")).toEqual(["shared/pages/", "core/dialog.ts", "scripts/x.mjs"]);
  });
});
