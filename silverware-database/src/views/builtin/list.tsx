// The list: an item a line, its name and the values of the properties it
// shows (Visible properties in ⋯: the view's own), those it has, each as its type
// shows it.
//
// A component reading its host's signals (docs/archive/silverware-database-views-preact.md): a change draws what it changed,
// every other line kept (`memo`); a line dragged by its grip draws none anew until it ends (views/order.tsx).
import { useRef } from "preact/hooks";
import type { MoreItems, ViewDefinition, ViewHost, ViewProps } from "../../core/view.ts";
import type { Item, Property } from "../../model/database.ts";
import { inOrder, RowGrip, type RowDrag, useRowDrag } from "../order.tsx";
import { memo } from "../drawn.ts";
import { MoreParts } from "../more.tsx";
import { Field, fieldShown, problemOf, type ValueOptions } from "../values.tsx";

const ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 4h9M5 8h9M5 12h9" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/><circle cx="2.5" cy="4" r="1" fill="currentColor"/><circle cx="2.5" cy="8" r="1" fill="currentColor"/><circle cx="2.5" cy="12" r="1" fill="currentColor"/></svg>';

// A line's files drawn small
const SMALL: ValueOptions = { files: "small" };

/** What the list draws, read from its host's signals as it is drawn */
type ListData = {
  readonly items: readonly Item[];
  // Load more under them, where it has more
  readonly more: MoreItems | undefined;
  readonly shown: readonly Property[];
  readonly sorted: boolean;
  // What a line is drawn from besides its item (the schema, the properties shown, the colors): lines drawn anew where it changed
  readonly look: string;
};

function listData(host: ViewHost): ListData {
  const look = host.look.value;
  const shown = look.shownProperties;
  const items = host.items.value;
  return {
    items: host.limit.shown(items),
    more: host.limit.more(items),
    shown,
    sorted: host.listing.value.sort.length > 0,
    look: JSON.stringify([host.database.value.properties, shown.map((one) => one.key), look.colorBy]),
  };
}

function List({ host }: ViewProps) {
  const data = listData(host);
  const list = useRef<HTMLUListElement>(null);
  const { shown: drawn, order, drag } = useRowDrag(data);
  const items = inOrder(drawn.items, order?.order);
  return (
    <>
      <ul ref={list} class="swd-list" data-testid="swd-list">
        {items.map((item) => (
          <Line key={item.key} host={host} item={item} shown={drawn.shown} sorted={drawn.sorted} look={drawn.look} list={list} drag={drag} />
        ))}
      </ul>
      {drawn.more ? (
        <div class="swd-load-more">
          <MoreParts more={drawn.more} />
        </div>
      ) : null}
      <div class="swd-table-foot" data-testid="swd-table-foot">
        <button
          type="button"
          class="swd-table-add" data-testid="swd-table-add"
          title="Add an item"
          onClick={(event) => {
            event.preventDefault();
            void host.create(undefined, undefined, { open: true });
          }}
        >
          + New
        </button>
      </div>
    </>
  );
}

type LineProps = {
  readonly host: ViewHost;
  readonly item: Item;
  readonly shown: readonly Property[];
  readonly sorted: boolean;
  readonly look: string;
  readonly list: { readonly current: HTMLUListElement | null };
  readonly drag: RowDrag;
};

/** A line, drawn anew only where its item or what it is drawn from changed */
const Line = memo(function Line({ host, item, shown, sorted, list, drag }: LineProps) {
  const li = useRef<HTMLLIElement>(null);
  return (
    <li ref={li} class="swd-list-item" data-testid="swd-list-item" {...host.itemProps(item)}>
      {/* Its grip first: dragged to its place by hand */}
      {RowGrip({ host, item, row: () => li.current, container: () => list.current, selector: ":scope > li", sorted, drag })}
      <button
        type="button"
        class="swd-list-name"
        data-testid="swd-list-name"
        title={`Open ${item.name}`}
        onClick={(event) => {
          event.preventDefault();
          void host.open(item);
        }}
      >
        {host.icon(item)}
        {item.name}
      </button>
      {/* Each property's value as it stands alone (a required one without a value said missing: those showing anything) */}
      {shown.map((property) => {
        if (!fieldShown(host, item, property, SMALL)) return null;
        const problem = problemOf(host, item, property);
        return (
          <span key={property.key} class={`swd-list-value${problem ? " swd-invalid" : ""}`} data-testid="swd-list-value" title={problem ?? property.label} data-key={property.key}>
            {Field({ host, item, property, files: "small" })}
          </span>
        );
      })}
    </li>
  );
}, (a, b) => a.look === b.look && a.sorted === b.sorted && a.item === b.item);

export const LIST_VIEW: ViewDefinition = {
  name: "list",
  label: "List",
  icon: ICON,
  component: List,
};
