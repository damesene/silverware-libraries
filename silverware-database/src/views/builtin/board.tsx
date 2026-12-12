// The board: a column per group of its items by a property (Group in ⋯: any
// property; none picked, the database's first select, else its first
// property), as the place groups them (`host.grouping`): a select's options in
// their order, then values that are none of them, a column of none first where
// an item has none, those hidden left out, in the order given them. A card is
// dragged to another column (its value set to that column's; a multi-select's
// one value of the column it left replaced, the rest kept) or within one (its
// place: `move`, the item's rank alone written); a card's column changes too
// through its value (the table, the peek). + adds an item in its column.
// Sorted (the bar's sort), cards change column only: an order by hand would
// not show. Grouped by a property not changed by hand, a card keeps its column.
//
// A component reading its host's signals (docs/archive/silverware-database-views-preact.md): a change draws what it changed,
// every other column and card kept (`memo`). A drag draws from what it started on until it ends (a card drawn into another column's box meanwhile would be
// another element, and an HTML drag ends with its source leaving the page): what is told meanwhile shows once it ends.
import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import type { ItemGroup, MoreItems, ViewDefinition, ViewHost, ViewProps } from "../../core/view.ts";
import { movedValue } from "../../domain/grouping.ts";
import type { Item, Property } from "../../model/database.ts";
import { edgeScroll, type EdgeScroll } from "../edgescroll.ts";
import { memo } from "../drawn.ts";
import { hostTools } from "../hosttools.ts";
import { MoreParts } from "../more.tsx";
import { Field, fieldShown, OptionPill, type ValueOptions } from "../values.tsx";
import { takeFiles, uploadInto } from "../takefiles.ts";

// A card's files drawn small, in a line
const SMALL: ValueOptions = { files: "small" };

// What a card dragged carries: its own type, so dropped on the page's text it inserts nothing there
const DRAG_TYPE = "application/x-silverware-database-item";

const ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="2.5" width="3.5" height="11" rx="1" fill="none" stroke="currentColor" stroke-width="1.2"/><rect x="6.25" y="2.5" width="3.5" height="7" rx="1" fill="none" stroke="currentColor" stroke-width="1.2"/><rect x="11" y="2.5" width="3.5" height="9" rx="1" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>';

// A drag's last word older than this (a browser tells a drag's place again at least every 350 ms or so, moved or not;
// the drag ended without telling): the scroll stops
const EDGE_QUIET_MS = 500;

/** A column: its group, the cards it draws of it (its limit), Load more under them where it has more */
type Column = { readonly group: ItemGroup; readonly cards: readonly Item[]; readonly more: MoreItems | undefined };

/** What the board draws, read from its host's signals as it is drawn; none where nothing can group */
type BoardData =
  | {
      readonly by: Property;
      readonly sorted: boolean;
      readonly columns: readonly Column[];
      // The properties a card shows, and those of files it takes files dropped on it into (none: it takes none)
      readonly shown: readonly Property[];
      readonly files: readonly Property[];
      // What a card is drawn from besides its item (the schema, the properties shown, the colors): cards drawn anew where it changed
      readonly look: string;
    }
  | undefined;

function boardData(host: ViewHost): BoardData {
  const grouping = host.grouping.value;
  if (!grouping) return undefined;
  const look = host.look.value;
  const shown = look.shownProperties;
  const { properties } = host.database.value;
  return {
    by: grouping.property,
    sorted: host.listing.value.sort.length > 0,
    columns: grouping.groups.map((group) => ({ group, cards: host.limit.shown(group.items, group.key), more: host.limit.more(group.items, group.key) })),
    shown,
    files: properties.filter((one) => !one.readonly && host.type(one).look === "media"),
    look: JSON.stringify([properties, shown.map((one) => one.key), grouping.property.key, look.colorBy]),
  };
}

// A drag going on, as its events read it (nothing drawn of it here): the card's item and the column it left, and where
// it goes among the cards (before the card `before`, null: at the column's end; none while sorted)
type Drag = { item?: Item; from?: ItemGroup; before?: string | null };
// What shows of a drag: the card dragged faded (by its item), the column it is over and its line there (before the
// card `line`, null: at the end; none: no line, sorted)
type Marks = { readonly faded?: string; readonly over?: string; readonly line?: string | null };

/** What a column and a card do with a drag: the board's, the same through every drawing */
type Dragging = {
  /** Whether a drag over the board is one of its cards: one started on it carrying its own type (a text or a file dragged is none) */
  carries(event: DragEvent): boolean;
  start(item: Item, column: string, event: DragEvent): void;
  /** Over a column, its line before the card `line` (null: at its end; none: no line) */
  over(column: string, line: string | null | undefined): void;
  left(column: string): void;
  /** The drag dropped or put aside: what it was, its marks gone (but the card's fading: its own end's) */
  take(): Drag;
  end(): void;
  readonly drag: Drag;
};

function Board({ host }: ViewProps) {
  const data = boardData(host);
  const drag = useRef<Drag>({});
  // What a drag started on, drawn until it ends (its dragend: a drop drawn anew under it would take the card dragged
  // away before it tells its end)
  const frozen = useRef<{ readonly data: BoardData }>(undefined);
  const drawn = useRef<BoardData>(data);
  const [marks, setMarks] = useState<Marks>({});
  const shown = frozen.current ? frozen.current.data : data;
  drawn.current = shown;
  const dragging = useMemo<Dragging>(
    () => ({
      get drag() {
        return drag.current;
      },
      carries(event) {
        if (!drag.current.item) return false;
        const transfer = event.dataTransfer;
        return !transfer || [...transfer.types].includes(DRAG_TYPE);
      },
      start(item, column, event) {
        frozen.current = { data: drawn.current };
        drag.current = { item, from: drawn.current?.columns.find((one) => one.group.key === column)?.group };
        event.dataTransfer?.setData(DRAG_TYPE, item.key);
        if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
        // (Faded once the browser has taken its picture of the card: the picture is the card as it is)
        requestAnimationFrame(() => {
          if (drag.current.item === item) setMarks((now) => ({ ...now, faded: item.key }));
        });
      },
      over(column, line) {
        if (line !== undefined) drag.current.before = line;
        setMarks((now) => (now.over === column && now.line === line ? now : { ...now, over: column, line }));
      },
      left(column) {
        setMarks((now) => (now.over === column ? { faded: now.faded } : now));
      },
      take() {
        const was = drag.current;
        drag.current = {};
        setMarks((now) => ({ faded: now.faded }));
        return was;
      },
      end() {
        drag.current = {};
        // (Drawn anew from what it was told meanwhile)
        frozen.current = undefined;
        setMarks({});
      },
    }),
    [],
  );
  const board = useRef<HTMLDivElement>(null);
  const scroll = useRef<EdgeScroll>(undefined);
  // A card dragged near the board's left or right edge scrolls the board that way (views/edgescroll.ts), as long as it is
  // held there; out of the board, or the drag over, it stops
  useLayoutEffect(() => {
    if (!board.current) return;
    scroll.current = edgeScroll(board.current, { quietMs: EDGE_QUIET_MS });
    return () => scroll.current?.stop();
  }, [!!shown]);
  if (!shown) return <p class="swd-place-note">A board groups its items by a property: this database has none yet.</p>;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: its edges scroll it while an item is dragged over it, nothing of its own to do
    <div
      ref={board}
      class="swd-board" data-testid="swd-board"
      onDragOver={(event) => {
        if (dragging.carries(event)) scroll.current?.at(event.clientX);
      }}
      // (Out of the board: no more scrolling, at once)
      onDragLeave={(event) => {
        if (!board.current?.contains(event.relatedTarget as Node | null)) scroll.current?.stop();
      }}
      onDrop={() => scroll.current?.stop()}
      onDragEnd={() => scroll.current?.stop()}
    >
      {shown.columns.map((column) => (
        <BoardColumn key={column.group.key} host={host} data={shown} column={column} marks={marks} dragging={dragging} />
      ))}
    </div>
  );
}

/** A column's title: a select's value as its pill, else the group's label (a value that is none of the options said so) */
function Title({ host, by, column }: { readonly host: ViewHost; readonly by: Property; readonly column: ItemGroup }) {
  if (column.value === undefined)
    return (
      <span class={`swd-board-none${by.required ? " swd-board-missing" : ""}`} title={by.required ? `${by.label} is required: these items have none yet` : undefined}>
        {column.label}
      </span>
    );
  const one = Array.isArray(column.value) ? column.value[0] : column.value;
  if (host.type(by).look === "options" && typeof one === "string") return <OptionPill property={by} value={one} type={host.type(by)} openMention={hostTools(host)?.openMention} />;
  return <span class={`swd-board-label${column.known ? "" : " swd-invalid"}`}>{column.label}</span>;
}

/** The column's value as text on its element (`data-value`): a list's one value; empty for none */
function valueText(column: ItemGroup): string {
  const one = Array.isArray(column.value) ? column.value[0] : column.value;
  return one === undefined ? "" : String(one);
}

type ColumnProps = { readonly host: ViewHost; readonly data: NonNullable<BoardData>; readonly column: Column; readonly marks: Marks; readonly dragging: Dragging };

function BoardColumn({ host, data, column, marks, dragging }: ColumnProps) {
  const { by, sorted } = data;
  const { group } = column;
  const cards = useRef<HTMLDivElement>(null);
  const over = marks.over === group.key;
  // An item added here gets the column's value, where the property is changed by hand
  const values = group.value === undefined || by.readonly ? {} : { [by.key]: group.value };
  const line = <div key={"\u0000line"} class="swd-board-drop-line" aria-hidden="true" />;
  const drawn = column.cards.flatMap((item) => {
    const card = <Card key={data.files.length ? item.key : `${item.key}\u0000`} host={host} by={by.key} item={item} column={group.key} shown={data.shown} files={data.files} look={data.look} faded={marks.faded === item.key} dragging={dragging} />;
    return over && marks.line === item.key ? [line, card] : [card];
  });
  if (over && marks.line === null) drawn.push(line);
  return (
    <section
      class={`swd-board-column${over ? " swd-drop" : ""}`} data-testid="swd-board-column"
      data-value={valueText(group)}
      data-group={group.key}
      aria-label={group.label}
      onDragOver={(event) => {
        if (!dragging.carries(event)) return;
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
        // Sorted, a card goes to a column only (no order by hand shows): no line among the cards
        if (sorted || !cards.current) return dragging.over(group.key, undefined);
        // The line before the first card whose middle is under the pointer, else at the column's end
        const others = [...cards.current.querySelectorAll<HTMLElement>(".swd-board-card")].filter((one) => one.dataset.item !== dragging.drag.item?.key);
        const next = others.find((one) => {
          const rect = one.getBoundingClientRect();
          return event.clientY < rect.top + rect.height / 2;
        });
        dragging.over(group.key, next?.dataset.item ?? null);
      }}
      onDragLeave={(event) => {
        // (Left for a card or a line within it: still over it)
        if ((event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) return;
        dragging.left(group.key);
      }}
      onDrop={(event) => {
        // (Not a card of this board's drag: a text, a file, a drag left over: nothing written)
        const carried = dragging.carries(event) && (!event.dataTransfer || event.dataTransfer.getData(DRAG_TYPE) === dragging.drag.item?.key);
        const { item, from, before } = dragging.take();
        if (!carried || !item) return;
        event.preventDefault();
        // Dropped in the column it came from; a multi-select's item in another of its columns already: nothing to move there
        const same = from?.key === group.key;
        if (!same && group.items.some((one) => one.key === item.key)) return;
        // A property not changed by hand: the card keeps its column
        if (!same && by.readonly) return void host.notify(`${by.label} is not changed by hand: the card stays in its column`);
        const moved = { [by.key]: movedValue(item.values[by.key], from, group, host.type(by), by.params) };
        // (Among the cards drawn: the column's end drawn so far is its end for a drop, those past it not shown)
        const rest = column.cards.filter((one) => one.key !== item.key);
        // Sorted (no order by hand shown): its column alone; in its own column nothing moves
        if (sorted) return same ? undefined : void host.move(item, { values: moved });
        const target = before ? rest.find((one) => one.key === before) : undefined;
        // Where it is already (before the card after it, or at the end as the last): nothing moves
        if (same) {
          const at = column.cards.findIndex((one) => one.key === item.key);
          if ((target && column.cards[at + 1]?.key === target.key) || (!target && at === column.cards.length - 1)) return;
        }
        const last = rest.at(-1);
        const place = target ? { before: target } : last ? { after: last } : {};
        // In its own column only its place changes: its value (a list, a number) is never written as the column's text
        void host.move(item, same ? place : { ...place, values: moved });
      }}
    >
      <h3 class="swd-board-title" data-testid="swd-board-title">
        <Title host={host} by={by} column={group} />
        <span class="swd-board-count" data-testid="swd-board-count">{String(group.items.length)}</span>
      </h3>
      <div ref={cards} class="swd-board-cards" data-testid="swd-board-cards">
        {drawn}
      </div>
      {column.more ? (
        <div class="swd-load-more">
          <MoreParts more={column.more} />
        </div>
      ) : null}
      <button
        type="button"
        class="swd-board-add" data-testid="swd-board-add"
        title={`Add an item to ${group.label}`}
        onClick={(event) => {
          event.preventDefault();
          void host.create({ values }, undefined, { open: true });
        }}
      >
        + New
      </button>
    </section>
  );
}

type CardProps = {
  readonly host: ViewHost;
  // The key of the property the board groups by: not among its lines
  readonly by: string;
  readonly item: Item;
  readonly column: string;
  readonly shown: readonly Property[];
  readonly files: readonly Property[];
  readonly look: string;
  readonly faded: boolean;
  readonly dragging: Dragging;
};

/** A card, drawn anew only where its item or what it is drawn from changed (or its fading, a drag's) */
const Card = memo(function Card({ host, by, item, column, shown, files, faded, dragging }: CardProps) {
  const box = useRef<HTMLElement>(null);
  // Files dropped on it (it takes no focus: no paste) added to a value of files: the one whose line they fell on, else the
  // first the view shows, else the database's first (a card of a database with none is drawn without: its key says)
  const latest = useRef({ item, shown, files });
  latest.current = { item, shown, files };
  useLayoutEffect(() => {
    if (!box.current || !files.length) return;
    takeFiles(box.current, (given, at) => {
      const now = latest.current;
      const line = at.closest<HTMLElement>(".swd-board-value")?.dataset.key;
      const seen = now.shown.map((one) => one.key);
      const property = now.files.find((one) => one.key === line) ?? now.files.find((one) => seen.includes(one.key)) ?? now.files[0];
      if (property) uploadInto(host, now.item, property.key, property.label, given);
    });
  }, []);
  return (
    <article
      ref={box}
      class={`swd-board-card${faded ? " swd-dragging" : ""}`} data-testid="swd-board-card"
      data-swd-dragging={faded ? "" : undefined}
      draggable={true}
      {...host.itemProps(item)}
      onDragStart={(event) => dragging.start(item, column, event)}
      onDragEnd={() => dragging.end()}
    >
      <button
        type="button"
        class="swd-board-name" data-testid="swd-board-name"
        title={`Open ${item.name}`}
        onClick={(event) => {
          event.preventDefault();
          void host.open(item);
        }}
      >
        {host.icon(item)}
        {item.name}
      </button>
      {/* A line per property shown (but the board's), as it stands alone: a required one without a value said missing,
          nothing where empty */}
      {shown.map((property) =>
        property.key !== by && fieldShown(host, item, property, SMALL) ? (
          <span key={property.key} class="swd-board-value" data-testid="swd-board-value" title={property.label} data-key={property.key}>
            {Field({ host, item, property, files: "small" })}
          </span>
        ) : null,
      )}
    </article>
  );
}, (a, b) => a.look === b.look && a.faded === b.faded && a.column === b.column && a.by === b.by && a.item === b.item);

export const BOARD_VIEW: ViewDefinition = {
  name: "board",
  label: "Board",
  icon: ICON,
  // A column per group: always grouped, by any property, the first select where none is picked
  groupBy: { required: true, draws: true, prefer: ["select"] },
  component: Board,
};
