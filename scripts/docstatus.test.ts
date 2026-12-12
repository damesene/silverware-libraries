// Every document in docs/ says right under its first heading what it is (the user's decision, 2026-12-11): a reference
// kept current, a plan not started, work going on, or a plan done. A plan done lies in docs/archive/ and only there, so
// what docs/ holds outside it reads as current.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "..");
const DOCS = join(ROOT, "docs");
const ARCHIVE = join(DOCS, "archive");

const STATUS = /^Status: (reference|planned|in progress|done \(\d{4}-\d{2}-\d{2}\))$/;

/** Every markdown file under docs/, the archive's too */
function documents(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return documents(path);
    return entry.name.endsWith(".md") ? [path] : [];
  });
}

/** The first line with text after a document's first heading, or undefined where it has no heading */
function statusLineOf(text: string): string | undefined {
  const lines = text.split(/\r?\n/);
  const heading = lines.findIndex((line) => line.startsWith("# "));
  if (heading < 0) return undefined;
  return lines.slice(heading + 1).find((line) => line.trim() !== "");
}

describe("docs' status lines", () => {
  const files = documents(DOCS);

  it("finds the documents", () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it("gives every document a status line right under its first heading", () => {
    const wrong = files
      .filter((file) => !STATUS.test(statusLineOf(readFileSync(file, "utf8")) ?? ""))
      .map((file) => relative(ROOT, file));
    expect(wrong).toEqual([]);
  });

  it("keeps a document done in docs/archive/ and only there", () => {
    const misplaced = files
      .filter((file) => {
        const done = (statusLineOf(readFileSync(file, "utf8")) ?? "").startsWith("Status: done");
        const archived = relative(ARCHIVE, file).split(/[\\/]/)[0] !== "..";
        return done !== archived;
      })
      .map((file) => relative(ROOT, file));
    expect(misplaced).toEqual([]);
  });

  it("reads the line under the heading, blank lines skipped", () => {
    expect(statusLineOf("# Title\n\nStatus: planned\n\nText")).toBe("Status: planned");
    expect(statusLineOf("No heading")).toBeUndefined();
  });
});
