// What Silverware Table offers the other plugins (docs/silverware-core.md, *Services* F): a text's tables as data and
// its writes told, offered through Silverware Core's services by its key (`TABLE`). Silverware Chart takes it to read a
// table by its name and to write its charts' data in the table's own edit; Silverware Table knows nothing of what a
// taker does with it. The same as `silverware.table.tables` and `onWrite` give a script (the table's API page).
import type { ServiceKey } from "./services.ts";

/** A table of a text as data: its name (where Silverware Table named it), its place in the text, its columns, its body's cells */
export type TableOfText = {
  readonly name?: string;
  readonly from: number;
  readonly to: number;
  // Each column's name (its fixed one, else its header's) and the key SilverBullet's index gives it
  readonly columns: readonly { readonly name: string; readonly key: string }[];
  // The body's cells as they show (hidden tags left out), row by row; no metadata row
  readonly rows: readonly (readonly string[])[];
};

/** An edit of a page's text: its range replaced by `text` */
export type TextEdit = { readonly from: number; readonly to: number; readonly text: string };

/** A table a write wrote, as a listener asks about it */
export type WrittenTable = {
  /** Its name now (undefined: it has none) */
  readonly name: string | undefined;
  /** The name a column has now that had the name `before` before the write (any case; or its key); undefined where it was deleted or there was none */
  column(before: string): string | undefined;
};

/** What a write did, as a listener asks about it */
export type WriteContext = {
  /** Whether a table or a column was renamed in the write */
  renamed(): boolean;
  /** The table that had this name before the write, if the write wrote it (any case) */
  table(before: string): WrittenTable | undefined;
  /** The table written that is at `at` in the text the listener is given, if the write wrote one there */
  tableAt(at: number): WrittenTable | undefined;
};

/**
 * Told of each write of tables: the page's text as the write leaves it and what the write did; it gives edits of the
 * text outside the tables (offsets in that text), written in the same edit (one undo step). Fast, and writing nothing
 * itself; an edit touching a table, or another's, is left out
 */
export type WriteListener = (text: string, context: WriteContext) => readonly TextEdit[] | undefined | Promise<readonly TextEdit[] | undefined>;

/** What Silverware Table offers */
export type Tables = {
  /** The tables of a markdown text (a page's, as the caller has it) */
  tables(text: string): readonly TableOfText[];
  /** A listener told of each write of tables, until the function given back takes it off */
  onWrite(listener: WriteListener): () => void;
};

/** Silverware Table's API as Silverware Core's services offer it (its version: a member added is a minor, one changed a major) */
export const TABLE: ServiceKey<Tables> = { name: "table", version: "1.0", title: "Silverware Table" };
