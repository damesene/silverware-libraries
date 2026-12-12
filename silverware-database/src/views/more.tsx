// The row under a group's (or a view's) items drawn when more are listed (docs/archive/silverware-database-load-more.md): Load
// N more and how many of them are shown, the same in every view, each putting them in a row of its own (a table's cell
// across its columns, a board's column's foot).
import type { MoreItems, ViewHost } from "../core/view.ts";
import type { Item } from "../model/database.ts";

const number = (n: number) => n.toLocaleString("en-US");

/** Load N more (N those a press draws: the page's size, or those left), and how many of all are shown (`50 of 1,240`) */
export function MoreParts({ more }: { readonly more: MoreItems }) {
  return (
    <>
      <button
        type="button"
        class="swd-load-more-button"
        data-testid="swd-load-more-button"
        title={`Show the next ${number(more.next)} of the ${number(more.total - more.shown)} not shown`}
        onClick={(event) => {
          event.preventDefault();
          more.more();
        }}
      >
        {`Load ${number(more.next)} more`}
      </button>
      <span class="swd-load-more-count" data-testid="swd-load-more-count">{`${number(more.shown)} of ${number(more.total)}`}</span>
    </>
  );
}

/**
 * Load more under a view's items (a group's, `group` its key): the row of Load N more and how many are shown, nothing
 * where all are; pressed, the focus goes to the first item it draws (marked by `host.itemProps`)
 */
export function LoadMore({ host, items, group }: { readonly host: Pick<ViewHost, "limit">; readonly items: readonly Item[]; readonly group?: string | undefined }) {
  const more = host.limit.more(items, group);
  if (!more) return null;
  return (
    <div class="swd-load-more" data-group={group}>
      <MoreParts more={more} />
    </div>
  );
}
