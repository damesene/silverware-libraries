// What the repository's guard tests read (scripts/hostisolation.test.ts, pagewrites.test.ts, uiislands.test.ts): the
// plugins' and shared/'s source files, and their code without comments (a comment saying what SilverBullet does is no
// use of it).
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

export const ROOT = join(import.meta.dirname, "..");

/** The source files (tests, declarations and test helpers aside) under a folder of the repository, as paths from its root */
export function sourceFiles(folder: string): string[] {
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return entry.name === "testing" ? [] : walk(path);
      return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) && !entry.name.endsWith(".d.ts") ? [path] : [];
    });
  return walk(join(ROOT, folder)).map((path) => relative(ROOT, path).replace(/\\/g, "/"));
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
