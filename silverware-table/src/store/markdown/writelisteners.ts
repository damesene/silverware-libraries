// What others write with Silverware Table's writes (a script's silverware.table.onWrite
// on the API page, a plugin's through the table's service, shared/tables.ts): functions given the page's text as a write leaves it and
// a context to ask what the write did, each giving edits of the text outside
// the tables, written in the same edit (one undo step). Silverware Table knows
// nothing of what they are for (a chart's data, Silverware Chart's). An edit
// that would touch a table, reach past the text or overlap another is left
// out and logged: it never fails the table's write.
//
// The context is functions, not data: what a listener may ask (a table's name
// now, a column's name now) is the contract, how the write keeps it is not,
// so it can change without breaking a listener.
import { listOf } from "../../../../shared/objects.ts";
import { columnKey, columnName } from "../../../../shared/table/columns.ts";
import { markdownHeaderText } from "../../columns.ts";
import { findTables, type Table } from "../../markdown.ts";
import { metaName } from "../../meta.ts";
import { nameOf } from "../../names.ts";
import type { TextEdit, WriteContext, WrittenTable, WriteListener as OfferedListener } from "../../../../shared/tables.ts";

export type { TextEdit, WriteContext } from "../../../../shared/tables.ts";

export type WriteListener = (text: string, context: WriteContext) => unknown;

/** A table a write changed: as it was and as it is written (its markdown), and where each column went (undefined: deleted) */
export type TableWritten = {
  readonly before: Table;
  readonly after: Table;
  readonly markdown: string;
  readonly columnMap?: (column: number) => number | undefined;
};

/** A column's name as names are compared: its fixed name, else its header's */
function nameOfColumn(table: Table, column: number): string {
  const header = table.rows[0]?.cells[column] ?? "";
  return nameOf(header) ?? columnName(markdownHeaderText(header));
}

const same = (a: string | undefined, b: string | undefined) => (a ?? "").toLowerCase() === (b ?? "").toLowerCase();

/** The context of a write of these tables, for listeners each given `text` */
export function writeContext(written: readonly TableWritten[], text: () => string): WriteContext {
  const tables = written.map(({ before, after, markdown, columnMap }) => {
    const width = before.rows[0]?.cells.length ?? 0;
    // Where each column went: as the write says, else (a cell or a header written) each where it was
    const went = (column: number) => (columnMap ? columnMap(column) : column < (after.rows[0]?.cells.length ?? 0) ? column : undefined);
    const columns = Array.from({ length: width }, (_, i) => {
      const now = went(i);
      return { before: nameOfColumn(before, i), key: columnKey(markdownHeaderText(before.rows[0]?.cells[i] ?? "")), after: now === undefined ? undefined : nameOfColumn(after, now) };
    });
    const nameBefore = metaName(before);
    const nameAfter = metaName(after);
    const view: WrittenTable = {
      name: nameAfter,
      column: (name) => (columns.find((c) => same(c.before, name)) ?? columns.find((c) => c.key === name))?.after,
    };
    return { markdown: markdown.trimEnd(), nameBefore, view, renamed: !same(nameBefore, nameAfter) || columns.some((c) => c.after !== undefined && c.after !== c.before) };
  });
  return {
    renamed: () => tables.some((t) => t.renamed),
    table: (name) => tables.find((t) => t.nameBefore !== undefined && same(t.nameBefore, name))?.view,
    tableAt: (at) => {
      const found = findTables(text()).find((range) => at >= range.from && at <= range.to);
      return found ? tables.find((t) => t.markdown === found.text.trimEnd())?.view : undefined;
    },
  };
}

let listeners: WriteListener[] = [];
let fresh = true;
// Those of the plugins taking Silverware Table's service (shared/tables.ts), each until it takes itself off: not made
// anew with Space Lua's load, a plugin's own start taking its own off
const offered = new Set<OfferedListener>();

/** A plugin's listener (through the service), told of every write until the function given back takes it off */
export function addOfferedWriteListener(listener: OfferedListener): () => void {
  // (Each its own: one given twice is told twice, as a script's)
  const own: OfferedListener = (text, context) => listener(text, context);
  offered.add(own);
  return () => void offered.delete(own);
}

/** A function told of every write (replacing those of before on the first after Space Lua loaded again) */
export function addWriteListener(listener: WriteListener): void {
  if (fresh) {
    listeners = [];
    fresh = false;
  }
  listeners.push(listener);
}

/** Space Lua loads (again): the listeners given anew, those of before kept until the first of them */
export function writeListenersAnew(): void {
  fresh = true;
}

function editOf(value: unknown): TextEdit | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { from, to, text } = value as Record<string, unknown>;
  if (!Number.isInteger(from) || !Number.isInteger(to) || typeof text !== "string") return undefined;
  return { from: from as number, to: to as number, text };
}

/**
 * Where a place of a text is once edits are made, edits after edits (each
 * batch in the coordinates of the text the ones before it left): before an
 * edit it stays, past it it moves by what it changed, in it it goes to its
 * start, or with `after` past what it inserted
 */
export function mapPosition(pos: number, after: boolean, batches: readonly (readonly TextEdit[])[]): number {
  let at = pos;
  for (const batch of batches) {
    let shift = 0;
    for (const edit of [...batch].sort((a, b) => a.from - b.from)) {
      if (at < edit.from || (at === edit.from && !after && edit.to > edit.from)) break;
      if (at > edit.to || (at === edit.to && after)) shift += edit.text.length - (edit.to - edit.from);
      else {
        shift += (after ? edit.from + edit.text.length : edit.from) - at;
        break;
      }
    }
    at += shift;
  }
  return at;
}

/**
 * The text a write leaves with the listeners' edits in it: each told the
 * text as the tables were written (in turn, each seeing the edits of those
 * before it) and what the write did to them, its edits checked against that
 * text and its tables; the edits made, a batch per listener, so places can be
 * followed through them (`mapPosition`)
 */
export async function withWriteListeners(written: string, tablesWritten: readonly TableWritten[] = []): Promise<{ text: string; edits: TextEdit[][] }> {
  let text = written;
  const made: TextEdit[][] = [];
  const context = writeContext(tablesWritten, () => text);
  for (const listener of [...listeners, ...offered]) {
    let given: unknown;
    try {
      given = await listener(text, context);
    } catch (e) {
      console.error("Silverware Table: a write listener failed", e);
      continue;
    }
    const tables = findTables(text);
    const edits: TextEdit[] = [];
    for (const item of listOf(given) ?? []) {
      const edit = editOf(item);
      const problem = !edit
        ? "not { from, to, text }"
        : edit.from < 0 || edit.to > text.length || edit.to < edit.from
          ? "outside the text"
          : tables.some((t) => edit.from < t.to && edit.to > t.from)
            ? "in a table"
            : edits.some((e) => edit.from < e.to && edit.to > e.from)
              ? "over another edit"
              : undefined;
      if (problem) console.error(`Silverware Table: a write listener's edit left out (${problem})`, item);
      else edits.push(edit!);
    }
    for (const edit of [...edits].sort((a, b) => b.from - a.from)) text = text.slice(0, edit.from) + edit.text + text.slice(edit.to);
    if (edits.length) made.push(edits);
  }
  return { text, edits: made };
}
