// A table as data for what is outside Silverware Table: another plugin
// (`silverware.table.tables`, the table's service) or a definition of the user's (the context of
// custom menu entries). Read off the model: its cells' content (no hidden tag,
// no escape), its columns' headers and own names; its name is given, as who
// calls it reads it (the entry from the metadata, a module through its host).
import { columnKey, columnName } from "../../shared/table/columns.ts";
import { errorCodeIn } from "silverware-core/formulas";
import type { TableModel } from "../../shared/table/model.ts";
import { modelColumnName } from "../../shared/table/names.ts";
import type { TableOfText } from "../../shared/tables.ts";

/** A table as data: its name, its place in the text, its columns, its body's cells (what Silverware Table offers, shared/tables.ts) */
export type TableData = TableOfText;

/** `table` (at `from`…`to` of its text) as data; `name` its name */
export function tableData(table: TableModel, place: { readonly from: number; readonly to: number }, name: string | undefined): TableData {
  return {
    ...(name ? { name } : {}),
    from: place.from,
    to: place.to,
    columns: table.columns.map((column, i) => {
      const shown = columnName(column.header);
      return { name: modelColumnName(table, i) ?? shown, key: columnKey(shown) };
    }),
    // (An error as it shows, `#REF!`: a formula's result, whichever form it was written in, cellResult)
    rows: table.rows.map((row) => row.cells.map((cell) => {
      const text = cell.content.trim();
      return errorCodeIn(text) ?? text;
    })),
  };
}
