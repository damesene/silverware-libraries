// What the repository's guard tests read (scripts/hostisolation.test.ts, pagewrites.test.ts, uiislands.test.ts, each
// plugin's isolation test, shared/imports.test.ts): the plugins' and shared/'s source files, their code without comments
// (a comment saying what SilverBullet does is no use of it) and what a file imports, read one way for every guard.
import { readdirSync, readFileSync } from "node:fs";
import { isAbsolute, join, relative } from "node:path";

export const ROOT = join(import.meta.dirname, "..");

/**
 * The source files (tests, declarations and test helpers aside) under a folder of the repository (from its root, or a
 * path of its own: a test's `import.meta.dirname`), as paths from the repository's root
 */
export function sourceFiles(folder: string): string[] {
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return entry.name === "testing" ? [] : walk(path);
      return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) && !entry.name.endsWith(".d.ts") ? [path] : [];
    });
  return walk(isAbsolute(folder) ? folder : join(ROOT, folder)).map((path) => relative(ROOT, path).replace(/\\/g, "/"));
}

/** Every plugin's src/ and shared/, each file as a path from the repository's root */
export function allSources(): string[] {
  const plugins = readdirSync(ROOT, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.startsWith("silverware-"))
    .map((entry) => `${entry.name}/src`);
  return [...plugins, "shared"].flatMap((folder) => {
    try {
      return sourceFiles(folder);
    } catch {
      return [];
    }
  });
}

/**
 * A file's code without its comments, strings and templates kept (each comment's text blanked, its lines kept, so a
 * place still has its line). A regular expression's literal is kept whole, so a quote or a `//` in it starts nothing: a
 * `/` is one where what comes before it cannot end a value (an operator, an opening bracket, a keyword, the start).
 */
export function codeOf(text: string): string {
  let out = "";
  let i = 0;
  while (i < text.length) {
    const c = text[i]!;
    const next = text[i + 1];
    if (c === "/" && next === "/") {
      while (i < text.length && text[i] !== "\n") i++;
    } else if (c === "/" && next === "*") {
      const end = text.indexOf("*/", i + 2);
      const stop = end < 0 ? text.length : end + 2;
      out += text.slice(i, stop).replace(/[^\n]/g, "");
      i = stop;
    } else if (c === "/" && startsRegex(out)) {
      // (To its closing `/`, not one in a character class nor escaped, on its line)
      let j = i + 1;
      let inClass = false;
      while (j < text.length && text[j] !== "\n" && (inClass || text[j] !== "/")) {
        if (text[j] === "\\") j++;
        else if (text[j] === "[") inClass = true;
        else if (text[j] === "]") inClass = false;
        j++;
      }
      out += text.slice(i, j + 1);
      i = j + 1;
    } else if (c === '"' || c === "'" || c === "`") {
      let j = i + 1;
      while (j < text.length && text[j] !== c) {
        if (text[j] === "\\") j++;
        else if (c !== "`" && text[j] === "\n") break;
        j++;
      }
      out += text.slice(i, j + 1);
      i = j + 1;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

/** Whether a `/` after the code read so far starts a regular expression's literal (no value ends just before it) */
function startsRegex(before: string): boolean {
  const trimmed = before.replace(/\s+$/, "");
  if (!trimmed) return true;
  if (/[(,=:[!&|?{};+\-*%<>~^]$/.test(trimmed)) return true;
  return /\b(return|typeof|case|do|else|in|of|new|delete|void|throw|yield|await)$/.test(trimmed);
}

export const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

/** An import of a file: its specifier as written, whether only types come of it (erased), whether it is an `import()` */
export type Imported = { readonly spec: string; readonly typeOnly: boolean; readonly dynamic: boolean };

/**
 * What a file's code imports, read one way for every guard: `import … from`, `export … from` (a re-export imports too),
 * `import "…"` and `import("…")`, comments left out; `import type`, `export type` and `typeof import("…")` marked `typeOnly`
 */
export function importsOf(text: string): Imported[] {
  const code = codeOf(text);
  const found: { at: number; one: Imported }[] = [];
  for (const m of code.matchAll(/(?:^|[\n;])\s*(?:import|export)\s+(type\s+)?(?:[\w$*{}\s,]*?\s)?from\s*["']([^"']+)["']/g)) found.push({ at: m.index!, one: { spec: m[2]!, typeOnly: !!m[1], dynamic: false } });
  for (const m of code.matchAll(/(?:^|[\n;])\s*import\s*["']([^"']+)["']/g)) found.push({ at: m.index!, one: { spec: m[1]!, typeOnly: false, dynamic: false } });
  // (`typeof import("…")` is a type's, erased)
  for (const m of code.matchAll(/(\btypeof\s+)?\bimport\(\s*["']([^"']+)["']\s*\)/g)) found.push({ at: m.index!, one: { spec: m[2]!, typeOnly: !!m[1], dynamic: true } });
  return found.sort((a, b) => a.at - b.at).map(({ one }) => one);
}

/** What a file imports (its path from the repository's root, or absolute) */
export function importsOfFile(path: string): Imported[] {
  return importsOf(readFileSync(isAbsolute(path) ? path : join(ROOT, path), "utf8"));
}

/** A specifier of a file's import as a path from the repository's root (a package's as written) */
export function importedPath(file: string, spec: string): string {
  if (!spec.startsWith(".")) return spec;
  return relative(ROOT, join(isAbsolute(file) ? file : join(ROOT, file), "..", spec)).replace(/\\/g, "/");
}
