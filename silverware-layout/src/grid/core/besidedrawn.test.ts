import { describe, expect, it } from "vitest";
import { caretBesideDrawn } from "./besidedrawn.ts";

describe("the caret a press on a cell's rendering leaves", () => {
  const cell = "Text before\n\n| H | I |\n| --- | --- |\n| 1 | 2 |\n\nText after";
  const tableEnd = cell.indexOf("| 1 | 2 |") + "| 1 | 2 |".length;

  it("is after a table it falls in (its header, a row, its end), its markdown not shown", () => {
    expect(caretBesideDrawn(cell, cell.indexOf("| H") + 7)).toBe(tableEnd);
    expect(caretBesideDrawn(cell, cell.indexOf("| 1") + 2)).toBe(tableEnd);
    expect(caretBesideDrawn(cell, tableEnd)).toBe(tableEnd);
  });

  it("is where it is in text", () => {
    expect(caretBesideDrawn(cell, 4)).toBe(4);
    expect(caretBesideDrawn(cell, cell.length)).toBe(cell.length);
    expect(caretBesideDrawn("See ![[a.png]] here", 6)).toBe(6);
  });

  it("is off a line of files alone, never beside them: the next line's start, else the line before's end", () => {
    const after = "Cell text\n\n![[a.png|A|80]] ![](b.png)\n\nAfter";
    const line = after.indexOf("![[");
    const lineEnd = after.indexOf("\n\nAfter");
    expect(caretBesideDrawn(after, lineEnd)).toBe(lineEnd + 1);
    expect(caretBesideDrawn(after, line)).toBe(lineEnd + 1);
    const last = "Cell text\n\n![[a.png|A|80]]";
    expect(caretBesideDrawn(last, last.length)).toBe("Cell text\n".length);
    // (Its line alone in the cell: where it is, the file kept drawn beside it)
    expect(caretBesideDrawn("![[a.png]]", 10)).toBe(10);
  });

  it("is after a table in a list's item, at the cell's end too", () => {
    const listed = "- item\n\n  | A |\n  | --- |\n  | 1 |";
    expect(caretBesideDrawn(listed, listed.indexOf("| A") + 2)).toBe(listed.length);
  });
});
