// For the views' tests: a host's members given flat, as a test writes them (its files, pages and mentions among them),
// made a host the kit's parts read, and `ValueEditor` drawn into a cell as a view draws it while it edits.
import { type EditDone, type EditingHost, ValueEditor } from "./editors.tsx";
import { HOST_TOOLS } from "./hosttools.ts";
import { render } from "preact";
import type { Database, Item, Property } from "../model/database.ts";

/** A host made of members given flat: its database a signal's value, the kit's part its own members */
export function flatHost<H extends { readonly database: Database }>(own: H): EditingHost & { readonly [HOST_TOOLS]: H } {
  const database = own.database;
  return { ...own, database: { value: database, peek: () => database }, [HOST_TOOLS]: own } as unknown as EditingHost & { readonly [HOST_TOOLS]: H };
}

/**
 * A cell's value edited in place: `cell`'s content the editor, unmounted before `show` is told the edit ended (with the
 * item as written); told again with none where the write was refused
 */
export function editIn(host: EditingHost, cell: HTMLElement, item: Item, key: string | Property, show: (written?: Item) => void): void {
  const done = ({ written, result }: EditDone) => {
    render(null, cell);
    show(written);
    void result?.then((told) => {
      if ("problem" in told) show();
    });
  };
  render(null, cell);
  cell.replaceChildren();
  render(<ValueEditor host={host} item={item} property={key} anchor={cell} onDone={done} />, cell);
}
