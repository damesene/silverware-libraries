// The table: a row per item, a column per property (the name first), each
// value as its type shows it. The basic table of a space without Silverware
// Table, which is to offer a table of its own over a database (its formulas,
// column types, widths): so this one stays small, and what every view needs
// (the filter, the sort, Undo) is the place's bar, not the table's. A click on
// a cell edits it (editors.tsx), a checkbox turns at once, a header sorts by its
// column (ascending, descending, none). Grouped (Group by in ⋯), it draws its
// groups itself: one table, a part of it per group (its head, its own header
// row, its rows, + New in it), so every group's columns are as wide as the
// others' (the browser lays them out together); a group folded keeps its rows
// in the layout, unseen, so folding moves no column.
//
// A component reading its host's signals (docs/archive/silverware-database-views-preact.md): a change draws what it changed,
// every other row and cell kept (`memo`). A cell being edited draws its editor (views/editors.tsx): the table draws
// from what it had as the edit started until it ends, what was told meanwhile drawn then; a row dragged by its grip alike
// (views/order.tsx).
import { useSignal } from "@preact/signals";
import { cloneElement, type JSX, type VNode } from "preact";
import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import type { ItemGroup, MoreItems, ViewDefinition, ViewHost, ViewProps } from "../../core/view.ts";
import type { Item, Property } from "../../model/database.ts";
import { type EditDone, NAME, toggle, ValueEditor } from "../editors.tsx";
import { createInGroup, foldedIn, GroupHead, setFolded } from "../groups.tsx";
import { ownIcon, typeIcon, VIEW_ICONS } from "../icons.tsx";
import { formulaOf, isFormula } from "../../domain/formulas/model.ts";
import { formulaProblemOf } from "../../domain/formulas/calculate.ts";
import { inOrder, RowGrip, type RowDrag, useRowDrag } from "../order.tsx";
import { memo } from "../drawn.ts";
import { isRefused } from "../refused.ts";
import { MoreParts } from "../more.tsx";
import { missing, problemOf, Value } from "../values.tsx";
import { takeFiles, uploadInto } from "../takefiles.ts";

const ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3" width="12" height="10" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M2 7h12M6 3v10" stroke="currentColor" stroke-width="1.3"/></svg>';

type Column = { readonly key: string; readonly label: string; readonly property?: Property };

/** A group as the table draws it: folded or open, its rows drawn (its limit), Load more under them */
type Part = { readonly group: ItemGroup; readonly open: boolean; readonly items: readonly Item[]; readonly more: MoreItems | undefined };

/** What the table draws, read from its host's signals as it is drawn */
type TableData = {
  readonly columns: readonly Column[];
  readonly sort: { readonly key: string; readonly direction: "asc" | "desc" } | undefined;
  readonly sorted: boolean;
  // Not grouped: its rows drawn and Load more's parts; grouped: by what, and a part per group shown
  readonly items: readonly Item[];
  readonly more: MoreItems | undefined;
  readonly grouping: { readonly property: Property; readonly parts: readonly Part[] } | undefined;
  // How many the filter lists of all (none where it lists all; how many of those are drawn is said by Load more)
  readonly count: string;
  // What a row is drawn from besides its item (the schema, the columns, the colors): rows drawn anew where it changed
  readonly look: string;
};

function tableData(host: ViewHost): TableData {
  const look = host.look.value;
  const listing = host.listing.value;
  const all = host.items.value;
  const total = host.total.value;
  const columns: Column[] = [{ key: NAME, label: "Name" }, ...look.shownProperties.map((property) => ({ key: property.key, label: property.label, property }))];
  const grouping = host.grouping.value;
  const folded = grouping ? foldedIn(host.meta.value) : new Set<string>();
  return {
    columns,
    sort: listing.sort[0],
    sorted: listing.sort.length > 0,
    items: grouping ? [] : host.limit.shown(all),
    more: grouping ? undefined : host.limit.more(all),
    // (A folded group's rows drawn too, hidden by the style page)
    grouping: grouping && { property: grouping.property, parts: grouping.groups.map((group) => ({ group, open: !folded.has(group.key), items: host.limit.shown(group.items, group.key), more: host.limit.more(group.items, group.key) })) },
    count: all.length === total ? "" : `${all.length} of ${total} listed`,
    look: JSON.stringify([host.database.value.properties, columns.map((one) => one.key), look.colorBy]),
  };
}

/** The next sort a header's click asks: ascending, then descending, then none (the order by hand) */
function nextSort(host: ViewHost, key: string) {
  const now = host.listing.peek().sort[0];
  if (now?.key !== key) return [{ key, direction: "asc" as const }];
  return now.direction === "asc" ? [{ key, direction: "desc" as const }] : [];
}

/** The cell being edited (its editor's while it edits): the table draws nothing anew until the edit ends */
type Editing = { cell: HTMLElement | undefined; start(cell: HTMLElement): void; end(cell: HTMLElement): void };

function Table({ host }: ViewProps) {
  const data = tableData(host);
  const { shown: given, order, drag } = useRowDrag(data);
  // What the table had as a cell's edit started, drawn until it ends (a cell drawn anew would take its editor away)
  const frozen = useSignal<{ readonly data: TableData } | undefined>(undefined);
  const latest = useRef(given);
  latest.current = given;
  const still = frozen.value;
  const shown = still ? still.data : given;
  const editing = useMemo<Editing>(
    () => ({
      cell: undefined,
      start(cell) {
        this.cell = cell;
        frozen.value = { data: latest.current };
      },
      end(cell) {
        if (this.cell !== cell) return;
        this.cell = undefined;
        // (Drawn from what was told meanwhile, after the cell's own drawing of what it saved)
        if (frozen.peek()) frozen.value = undefined;
      },
    }),
    [],
  );
  const body = useRef<HTMLTableSectionElement>(null);
  const span = shown.columns.length + 1;
  const count = shown.count ? <span class="swd-table-count">{shown.count}</span> : null;
  const rows = (items: readonly Item[], part: { readonly current: HTMLElement | null }, group?: string) =>
    inOrder(items, order && order.group === group ? order.order : undefined).map((item) => (
      <Row key={item.key} host={host} item={item} columns={shown.columns} sorted={shown.sorted} look={shown.look} part={part} drag={drag} editing={editing} />
    ));
  const grouping = shown.grouping;
  if (!grouping)
    return (
      <>
        <div class="swd-table-box" data-testid="swd-table-box">
          <table class="swd-table" data-testid="swd-table">
            <thead>
              <HeadRow host={host} columns={shown.columns} sort={shown.sort} look={shown.look} />
            </thead>
            <tbody ref={body}>
              {rows(shown.items, body)}
              <MoreRow more={shown.more} span={span} />
            </tbody>
          </table>
        </div>
        <div class="swd-table-foot" data-testid="swd-table-foot">
          <AddButton host={host} title="Add an item" add={() => host.create(undefined, undefined, { open: true })} />
          {count}
        </div>
      </>
    );
  // Grouped: a part per group (its head over the whole width, its header row, its rows, + New adding in it); no group
  // shown, all hidden or none there: + New under the table still, an item added with no group's value
  const add = grouping.parts.length ? null : <AddButton host={host} title="Add an item" add={() => host.create(undefined, undefined, { open: true })} />;
  return (
    <>
      <div class="swd-table-box" data-testid="swd-table-box">
        <table class="swd-table" data-testid="swd-table">
          {grouping.parts.map((part) => (
            <GroupPart key={part.group.key} host={host} data={shown} property={grouping.property} part={part} span={span} rows={rows} />
          ))}
        </table>
      </div>
      {count || add ? (
        <div class="swd-table-foot" data-testid="swd-table-foot">
          {add}
          {count}
        </div>
      ) : null}
    </>
  );
}

type GroupPartProps = {
  readonly host: ViewHost;
  readonly data: TableData;
  readonly property: Property;
  readonly part: Part;
  readonly span: number;
  readonly rows: (items: readonly Item[], part: { readonly current: HTMLElement | null }, group?: string) => JSX.Element[];
};

function GroupPart({ host, data, property, part: { group, open, items, more }, span, rows }: GroupPartProps) {
  const part = useRef<HTMLTableSectionElement>(null);
  // (A group's head pressed: the focus on it again, the table drawn anew)
  return (
    <tbody ref={part} class={`swd-table-group${open ? "" : " swd-folded"}`} data-testid="swd-table-group" data-group={group.key} aria-label={`${property.label}: ${group.label}`}>
      <tr class="swd-table-group-head">
        <th colSpan={span} scope="rowgroup">
          <GroupHead
            group={group}
            open={open}
            toggle={() => void setFolded(host, group.key, open).then(() => part.current?.closest(".swd-table")?.querySelector<HTMLElement>(`.swd-table-group[data-group="${CSS.escape(group.key)}"] .swd-group-head`)?.focus({ preventScroll: true }))}
          />
        </th>
      </tr>
      <HeadRow host={host} columns={data.columns} sort={data.sort} look={data.look} />
      {rows(items, part, group.key)}
      <MoreRow more={more} span={span} />
      <tr class="swd-table-group-add">
        <td colspan={span}>
          <AddButton host={host} title={`Add an item in ${group.label}`} add={() => createInGroup(host, property, group, {}, undefined, { open: true })} />
        </td>
      </tr>
    </tbody>
  );
}

function AddButton({ title, add }: { readonly host: ViewHost; readonly title: string; readonly add: () => unknown }) {
  return (
    <button
      type="button"
      class="swd-table-add" data-testid="swd-table-add"
      title={title}
      onClick={(event) => {
        event.preventDefault();
        void add();
      }}
    >
      + New
    </button>
  );
}

/** Under a group's (or the table's) rows drawn: Load more where it has more, a row across the table (no item's: a row dragged by hand moves among the items' rows alone) */
function MoreRow({ more, span }: { readonly more: MoreItems | undefined; readonly span: number }) {
  if (!more) return null;
  return (
    <tr class="swd-table-more">
      <td colspan={span}>
        <div class="swd-load-more">
          <MoreParts more={more} />
        </div>
      </td>
    </tr>
  );
}

/** The header row: the table's, or each group's own */
function HeadRow({ host, columns, sort, look }: { readonly host: ViewHost; readonly columns: readonly Column[]; readonly sort: TableData["sort"]; readonly look: string }) {
  return (
    <tr class="swd-table-headrow" data-testid="swd-table-headrow">
      {columns.map((column) => {
        const arrow = sort?.key === column.key ? (sort.direction === "asc" ? "↑" : "↓") : undefined;
        return <HeadCell key={column.key} host={host} column={column} arrow={arrow} look={look} />;
      })}
      <th class="swd-table-actions" scope="col" aria-label="Actions" />
    </tr>
  );
}

function HeadCell({ host, column, arrow, look }: { readonly host: ViewHost; readonly column: Column; readonly arrow: string | undefined; readonly look: string }) {
  // (A property's own icon before its name; its type's left out here, a header of every column's would be busy, but a
  // formula's ƒ: its values are calculated, its formula over it)
  const own = column.property && ownIcon(column.property);
  return (
    <th scope="col" aria-sort={arrow === "↑" ? "ascending" : arrow === "↓" ? "descending" : undefined}>
      <button
        type="button"
        class="swd-table-sort" data-testid="swd-table-sort"
        title={headTitle(column)}
        onClick={(event) => {
          event.preventDefault();
          void host.setSort(nextSort(host, column.key));
        }}
      >
        {own ? cloneElement(host.ownIcon(own, { class: "swd-table-head-icon" }) as VNode, { "data-testid": "swd-table-head-icon" }) : column.property && isFormula(column.property) ? <span class="swd-table-head-icon swd-table-head-formula" data-testid="swd-table-head-formula" dangerouslySetInnerHTML={{ __html: typeIcon("formula") }} /> : null}
        <HeadLabel label={column.label} arrow={arrow} />
      </button>
    </th>
  );
}

/** A column's header's title: what a press does; a formula's formula first */
function headTitle(column: Column): string {
  const formula = column.property && isFormula(column.property) ? formulaOf(column.property.params) : undefined;
  return formula === undefined ? `Sort by ${column.label}` : `${column.label} = ${formula.replace(/^\s*=\s*/, "")}\nSort by ${column.label}`;
}

type RowProps = {
  readonly host: ViewHost;
  readonly item: Item;
  readonly columns: readonly Column[];
  readonly sorted: boolean;
  readonly look: string;
  // The rows' part it is among (the table's body, its group's): where its grip drags it
  readonly part: { readonly current: HTMLElement | null };
  readonly drag: RowDrag;
  readonly editing: Editing;
};

/**
 * An item's row, drawn anew only where its item or what it is drawn from changed: its grip, dragged to its place by hand
 * among the rows of its part, at the left edge of its name's cell, as Silverware Table's grip lies at a table's edge (no
 * column of its own)
 */
const Row = memo(function Row({ host, item, columns, sorted, part, drag, editing }: RowProps) {
  const tr = useRef<HTMLTableRowElement>(null);
  return (
    <tr ref={tr} {...host.itemProps(item)}>
      {columns.map((column) => {
        const type = column.property ? host.type(column.property).name : "";
        const grip = column.key === NAME ? RowGrip({ host, item, row: () => tr.current, container: () => part.current, selector: ":scope > tr[data-item]", sorted, drag }) : undefined;
        // (Keyed by its type too: a cell taking files dropped on it is made so, never unmade)
        return <Cell key={`${column.key}\u0000${type}`} host={host} item={item} column={column} grip={grip} editing={editing} />;
      })}
      <td class="swd-table-actions">
        <button
          type="button"
          class="swd-remove" data-testid="swd-remove"
          title={`Remove ${item.name}`}
          aria-label={`Remove ${item.name}`}
          onClick={(event) => {
            event.preventDefault();
            void host.remove([item]);
          }}
        >
          ✕
        </button>
      </td>
    </tr>
  );
}, (a, b) => a.look === b.look && a.sorted === b.sorted && a.part === b.part && a.item === b.item);

type CellProps = { readonly host: ViewHost; readonly item: Item; readonly column: Column; readonly grip: JSX.Element | undefined; readonly editing: Editing };

/**
 * A value's cell: as its type shows it (invalid: marked, its reason the title), edited by a click (a checkbox turned);
 * its grip (the name's cell) first. Being edited, its editor (views/editors.tsx) and, under it, hidden, what it showed,
 * holding the row's height and the column's width whatever the table's layout (one scrolled sideways sizes columns by
 * their content); the editor is laid over it (style page)
 */
function Cell({ host, item, column, grip, editing }: CellProps) {
  const td = useRef<HTMLTableCellElement>(null);
  const { property } = column;
  // The edit going on: the item it opened on, and how it tells its end
  const [edited, setEdited] = useState<{ readonly item: Item; readonly done: (ended: EditDone) => void }>();
  // The item with the value just saved, shown so until the row is drawn with another item
  const [saved, setSaved] = useState<{ readonly of: Item; readonly item: Item }>();
  const written = saved && saved.of === item ? saved : undefined;
  const problem = property ? problemOf(host, item, property) : undefined;
  const classes = [
    edited ? "swd-editing" : "",
    problem ? "swd-invalid" : "",
    // (A formula's error: its code shown, muted)
    problem && formulaProblemOf(item, column.key) ? "swd-formula-error" : "",
    // A required value missing: its cell says so (the style page's word in it)
    property && missing(host, item, property) ? "swd-missing" : "",
    property?.readonly ? "swd-readonly" : "",
  ].filter(Boolean);
  const editable = !property?.readonly && !(property && host.type(property).editor === "toggle");
  const media = editable && !!property && host.type(property).look === "media";
  // A value of files: files dropped on it, or pasted while it has the focus, uploaded and added to it
  const latest = useRef(item);
  latest.current = item;
  useLayoutEffect(() => {
    if (!media || !td.current || !property) return;
    takeFiles(td.current, (given) => uploadInto(host, latest.current, property.key, property.label, given), { paste: true });
  }, []);
  // (Each edit of the cell counted: an editor's late word, its write refused after another edit began, left alone)
  const edits = useRef(0);
  // An edit ended by its own keys (Enter, Esc, a pick: its field still had the focus): the focus back on the cell once the
  // editor is gone, which took it to nothing, so Tab and Enter go on from the cell (not from the page's start)
  const refocus = useRef(false);
  useLayoutEffect(() => {
    if (!refocus.current || edited) return;
    refocus.current = false;
    const cell = td.current;
    const active = cell?.ownerDocument.activeElement;
    if (cell?.isConnected && (!active || active === cell.ownerDocument.body)) cell.focus({ preventScroll: true });
  });
  const edit = () => {
    const cell = td.current;
    // (Its editor still open, kept by its panel while another cell was edited: no edit begun anew)
    if (!cell || edited || editing.cell === cell) return;
    const turn = ++edits.current;
    // (The editor ended: what it saved shown at once; the table drawn from what was told meanwhile. Its write refused: the
    // item as the row has it now, where this edit is still the cell's last)
    const done = ({ written, result }: EditDone) => {
      if (edits.current !== turn) return;
      // (Left by a press elsewhere, the focus is on nothing as its blur tells the end: left where that press puts it)
      const active = cell.ownerDocument.activeElement;
      refocus.current = !!active && active !== cell.ownerDocument.body;
      setSaved(written ? { of: latest.current, item: written } : undefined);
      setEdited(undefined);
      editing.end(cell);
      void result?.then((told) => {
        if (isRefused(told) && edits.current === turn) setSaved(undefined);
      });
    };
    editing.start(cell);
    setEdited({ item, done });
  };
  const shown = CellValue({ host, item: written?.item ?? item, column });
  return (
    <td
      ref={td}
      class={classes.length ? classes.join(" ") : undefined}
      title={problem}
      // (Its state as said, the classes internal: a value that does not hold, a formula's error, a required one missing)
      aria-invalid={problem ? "true" : undefined}
      data-swd-formula-error={problem && formulaProblemOf(item, column.key) ? "" : undefined}
      data-swd-missing={property && missing(host, item, property) ? "" : undefined}
      data-key={column.key}
      // (Its type named on it: the style page keeps a date or a number on one line)
      data-type={property ? host.type(property).name : undefined}
      // Reached by Tab, edited by Enter or F2, as a click edits it
      tabIndex={editable ? 0 : undefined}
      onClick={
        editable
          ? (event) => {
              // (A link in it is followed, not edited)
              if (!(event.target as Element).closest("a, button")) edit();
            }
          : undefined
      }
      onKeyDown={
        editable
          ? (event) => {
              if (event.target !== td.current || (event.key !== "Enter" && event.key !== "F2")) return;
              event.preventDefault();
              edit();
            }
          : undefined
      }
    >
      {edited ? (
        <>
          <ValueEditor host={host} item={edited.item} property={column.property ?? column.key} anchor={td} onDone={edited.done} />
          <span class="swd-editing-held" aria-hidden="true">
            {grip}
            {shown}
          </span>
        </>
      ) : (
        <>
          {grip}
          {shown}
        </>
      )}
    </td>
  );
}

/** A header's name and its sort's arrow: the arrow held to the name's last word (never on a line of its own where the name wraps) */
function HeadLabel({ label, arrow }: { readonly label: string; readonly arrow: string | undefined }) {
  if (!arrow) return <>{label}</>;
  const cut = label.search(/\S+\s*$/);
  const head = cut > 0 ? label.slice(0, cut) : "";
  return (
    <>
      {head}
      <span class="swd-table-sort-end" data-testid="swd-table-sort-end">{`${label.slice(head.length)} ${arrow}`}</span>
    </>
  );
}

/** What a cell shows: the name with a button opening its page, a checkbox turned by a click, else the value as its type shows it */
function CellValue({ host, item, column }: { readonly host: ViewHost; readonly item: Item; readonly column: Column }) {
  // The name and its Open in one line of text: Open right after the name's last word, held to it (never on a line of its own,
  // never off at the cell's edge where the name wraps), as a touch screen shows it; a mouse's laid over the cell's right end
  if (column.key === NAME) {
    const cut = item.name.search(/\S+\s*$/);
    const head = cut > 0 ? item.name.slice(0, cut) : "";
    const last = item.name.slice(head.length);
    // (In a box of its own, which a mouse's style page lays over the whole cell: the button at its right end, its label as
    // the cell's width allows. Its icon, a page's; its word "Open" the style page's, where the cell has room: the name's
    // text is the name alone)
    return (
      <span class="swd-table-name" data-testid="swd-table-name">
        {host.icon(item)}
        {head}
        <span class="swd-table-name-end">
          {last}
          <span class="swd-open-room">
            <button
              type="button"
              class="swd-open" data-testid="swd-open"
              title={`Open ${item.name}`}
              aria-label={`Open ${item.name}`}
              dangerouslySetInnerHTML={{ __html: VIEW_ICONS.item }}
              onClick={(event) => {
                event.preventDefault();
                void host.open(item);
              }}
            />
          </span>
        </span>
      </span>
    );
  }
  const { property } = column;
  if (property && host.type(property).look === "check")
    return <input type="checkbox" aria-label={`${property.label} of ${item.name}`} checked={item.values[property.key] === true} disabled={property.readonly} onChange={() => void toggle(host, item, property.key)} />;
  if (!property) return <>{host.text(item, column.key)}</>;
  return Value({ host, item, property, files: "small" });
}

export const TABLE_VIEW: ViewDefinition = {
  name: "table",
  label: "Table",
  icon: ICON,
  // (Its groups drawn by itself: one table, its columns as wide in every group)
  groupBy: { draws: true },
  component: Table,
};
