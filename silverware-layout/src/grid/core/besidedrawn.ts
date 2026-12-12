// Where a press on a cell's rendering puts the caret where what is drawn in place of its markdown would show it: a
// table pressed (in it or beside it) as the page's table is, the caret after it, its markdown not shown (Silverware Table
// puts the page's cursor so beside a table; a press in one is the table's, not the text's), and a file drawn on a line of
// its own pressed beside, the caret on the line after it, else the line before (never beside it, where the caret stood
// as tall as the picture: the user's decision, 2026-12-11). Pure, on the cell's markdown.
import { type MarkdownNode, parseBlocks } from "../../../../shared/markdown/parse.ts";

/** The tables of a cell's markdown, in lists and quotes too */
function tables(nodes: readonly MarkdownNode[]): MarkdownNode[] {
  return nodes.flatMap((node) => (node.kind === "table" ? [node] : "children" in node ? tables(node.children) : []));
}

/** A line holding embeds alone (`![[…]]`, `![…](…)`), blanks between them */
const EMBEDS_ALONE = /^\s*(?:(?:!\[\[[^\]\n]*\]\]|!\[[^\]\n]*\]\([^)\n]*\))\s*)+$/;

/**
 * The caret a press at `at` of a cell's markdown leaves: after the table it falls in; off a line of files alone, at the
 * next line's start, else the line before's end (none: where it is, the file kept drawn beside it); else where it is
 */
export function caretBesideDrawn(markdown: string, at: number): number {
  const table = tables(parseBlocks(markdown)).find((one) => at >= one.from && at <= one.to);
  if (!table) {
    const start = markdown.lastIndexOf("\n", at - 1) + 1;
    const end = markdown.indexOf("\n", at);
    const lineEnd = end < 0 ? markdown.length : end;
    if (!EMBEDS_ALONE.test(markdown.slice(start, lineEnd))) return at;
    if (end >= 0) return end + 1;
    return start > 0 ? start - 1 : at;
  }
  // (Its last row's end: the table's `to` may take what follows its last line)
  return table.from + markdown.slice(table.from, table.to).replace(/\s+$/, "").length;
}
