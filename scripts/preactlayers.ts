// Preact only where a plugin draws (docs/silverware-preact.md, *Rules for code in a Preact tree*): each plugin's
// isolation test names its layers that draw nothing (its model, domain, stores, converters, migrations), and none of
// their files imports Preact or is written in JSX. shared/imports.test.ts alike for shared/'s pure folders.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { PREACT_MODULES } from "./coreexternal.mjs";

const ROOT = join(import.meta.dirname, "..");

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) && !entry.name.endsWith(".d.ts") ? [path] : [];
  });
}

const MODULE = new RegExp(`(?:\\bfrom|\\bimport\\(?)\\s*["'](${PREACT_MODULES.map((m) => m.replace(/[./]/g, "\\$&")).join("|")}|preact/[^"']+|@preact/[^"']+)["']`);

/** How a file draws with Preact, by its name and text: JSX (a `.tsx` file), or the module of Preact it imports; undefined where it does not */
export function preactOf(name: string, text: string): string | undefined {
  if (name.endsWith(".tsx")) return "JSX";
  return MODULE.exec(text)?.[1];
}

/**
 * Each file of `dirs` (folders or files, from the repository's root) drawing with Preact, and how; a folder or file
 * missing, or a folder of no source, throws (a layer renamed would leave its check checking nothing)
 */
export function preactIn(dirs: readonly string[]): string[] {
  return dirs.flatMap((dir) => {
    const path = join(ROOT, dir);
    if (!existsSync(path)) throw new Error(`${dir} is not in the repository: its layer's list is out of date`);
    const files = statSync(path).isDirectory() ? sources(path) : [path];
    if (files.length === 0) throw new Error(`${dir} has no source: its layer's list is out of date`);
    return files.flatMap((file) => {
      const how = preactOf(file, readFileSync(file, "utf8"));
      return how ? [`${relative(ROOT, file).replace(/\\/g, "/")}: ${how}`] : [];
    });
  });
}
