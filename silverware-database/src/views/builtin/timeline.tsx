// The timeline: a row an item, in the order the view lists them, its bar from
// its start to its end (views/spans.ts: Start and End in ⋯, as the
// calendar's) on an axis of days, Days, Weeks or Months wide. A bar is moved by
// a drag of its body (a mouse's or a finger's: pointer events, so a phone too),
// its start or end by its ends' handles, a day at a time as it goes, written
// as it is let go (Esc puts it back), in one write; Alt+← → move it from the
// keys, Alt+Shift+← → its end. A press on a bar without moving opens it. An
// item without a start has its row empty: a press in it gives it that day.
// The axis spans the items and today, a margin either side; Today scrolls it
// there. The names stay in view as it scrolls sideways (sticky). Grouped (Group
// by in ⋯, as any view), it draws its groups itself on one axis: a group's
// head (views/groups.ts, folded as anywhere) over its items' rows.
//
// A component reading its host's signals (docs/archive/silverware-database-views-preact.md): a change draws what it changed,
// every other row and bar kept (`memo`). It measures itself (the names' width, where it is narrow, its scroll put
// back by the day) once it is laid out in the page (a layout effect, waiting for its box to have a size), so it may be
// drawn before it is in the page. A drag draws from what it started on until it ends: what is told meanwhile shows then.
import { DRAG_PX } from "../../../../shared/clickordrag.ts";
import { useSignal } from "@preact/signals";
import type { JSX } from "preact";
import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import type { MoreItems, ViewDefinition, ViewHost, ViewProps } from "../../core/view.ts";
import { addDays, type Day, daysBetween, monthOfDay, today, weekday } from "../../domain/calendar.ts";
import type { ItemGroup } from "../../domain/grouping.ts";
import type { Item, Property } from "../../model/database.ts";
import { foldedIn, GroupHead, setFolded } from "../groups.tsx";
import { edgeScroll } from "../edgescroll.ts";
import { svg } from "../icons.tsx";
import { MoreParts } from "../more.tsx";
import { memo } from "../drawn.ts";
import { type ItemSpan, SPAN_META, type SpanChange, type SpanSource, spanMenu, viewSpans } from "../spans.ts";
import { Field, fieldShown } from "../values.tsx";
import { graphemes } from "../../domain/look.ts";
import { dateTimeFormat } from "../../../../shared/intl.ts";

// The room between a bar and its values (the style page's `left: calc(100% + 8px)`), and the least room they are shown in
const VALUES_GAP = 8;
const VALUES_MIN = 24;

const CHEVRON_LEFT = svg('<path d="m10 4-4 4 4 4"/>');
const CHEVRON_RIGHT = svg('<path d="m6 4 4 4-4 4"/>');
const ICON = svg('<path d="M2.5 4h6M5 8h8M3.5 12h5"/><path d="M2.5 2v12" stroke-width="1"/>');

// How wide a day is at each scale, and the days the axis goes on past the items (and today) either side
const SCALES = {
  days: { width: 40, margin: 14, label: "Days" },
  weeks: { width: 14, margin: 35, label: "Weeks" },
  months: { width: 4, margin: 90, label: "Months" },
} as const;
type Scale = keyof typeof SCALES;

// The view's meta key of its scale (written: a choice kept, made seldom)
const SCALE_KEY = "scale";

// A finger held this long on a bar, still (moved less than HOLD_PX), takes it: before, a move of it scrolls the timeline,
// as a board's card is taken only once held
export const HOLD_MS = 400;
const HOLD_PX = 8;

// Dates as the rest of the plugin's words: English
const LOCALE = "en-US";

// How far the axis goes from today at most, in days (a date typed with a wrong year, 1026, would make it hundreds of
// thousands of days wide): a bar past it is drawn at its edge, marked
const REACH = 5 * 366;

// A bar narrower than this has no handles (they would cover it, nothing left to move it by): its end changed from the keys
const HANDLES_MIN = 30;

// The names' column folded to a strip or shown, kept per browser by database (how much room a screen has, not the
// database's: a laptop's open, a phone's folded, the page not written for it; two timelines of one database share it, the
// other following as it is drawn anew); none kept: folded where the place is narrow (the style page's 600px, as there)
const NAMES_KEY = "silverware.database.timelineNames.";
const NARROW = 600;

function namesKept(win: Window | null, id: string): "folded" | "shown" | undefined {
  try {
    const kept = win?.localStorage.getItem(NAMES_KEY + id);
    return kept === "folded" || kept === "shown" ? kept : undefined;
  } catch {
    return undefined;
  }
}

function keepNames(win: Window | null, id: string, how: "folded" | "shown"): void {
  try {
    win?.localStorage.setItem(NAMES_KEY + id, how);
  } catch {
    // (No storage: a private window; folded or shown for this drawing alone)
  }
}

// The day in the middle of each database's timeline as last scrolled (by the day, not the pixel: the axis' first day
// and a day's width change with the items and the scale), this session; none: today, a third in
const middles = new Map<string, number>();

// (Formatters kept: shared/intl.ts)
const fmt = (options: Intl.DateTimeFormatOptions) => dateTimeFormat(LOCALE, { ...options, timeZone: "UTC" });
const utc = (day: Day) => new Date(`${day}T00:00:00Z`);

/** What the timeline draws, read from its host's signals as it is drawn; its spans none where no property is of days */
type TimelineData = {
  readonly spans: SpanSource | undefined;
  readonly scale: Scale;
  // Not grouped: its rows drawn and Load more; grouped: a group's head, folded or not, its rows and Load more
  readonly rows: readonly Item[];
  readonly more: MoreItems | undefined;
  readonly groups: readonly { readonly group: ItemGroup; readonly open: boolean; readonly rows: readonly Item[]; readonly more: MoreItems | undefined }[] | undefined;
  // The items on the axis (grouped: those of the groups shown, each once; a group folded still is, so folding moves nothing)
  readonly drawn: readonly Item[];
  readonly shown: readonly Property[];
  // What a row is drawn from besides its item (the schema, the properties shown, the colors, Start and End)
  readonly look: string;
};

function timelineData(host: ViewHost): TimelineData {
  const spans = viewSpans(host);
  const meta = host.meta.value;
  const named = meta[SCALE_KEY];
  const look = host.look.value;
  const shown = look.shownProperties;
  const grouping = host.grouping.value;
  const items = host.items.value;
  const folded = grouping ? foldedIn(meta) : new Set<string>();
  return {
    spans,
    scale: named === "weeks" || named === "months" ? named : "days",
    rows: grouping ? [] : host.limit.shown(items),
    more: grouping ? undefined : host.limit.more(items),
    groups: grouping?.groups.map((group) => {
      const open = !folded.has(group.key);
      return { group, open, rows: open ? host.limit.shown(group.items, group.key) : [], more: open ? host.limit.more(group.items, group.key) : undefined };
    }),
    // (By the item's key, as an item in several groups is drawn in each)
    drawn: grouping ? [...new Map(grouping.groups.flatMap((group) => group.items.map((item) => [item.key, item] as const))).values()] : items,
    shown,
    look: JSON.stringify([host.database.value.properties, shown.map((one) => one.key), look.colorBy, spans?.start.key, spans?.end?.key]),
  };
}

/** The axis as drawn: its first and last day, a day's width, a day's place on it */
type Axis = { readonly first: Day; readonly last: Day; readonly dayWidth: number; readonly trackWidth: number; readonly x: (day: Day) => number };

/** What a bar does through a drag and the keys: the timeline's, the same through every drawing */
type Live = {
  /** A bar taken: the timeline drawn from what it has until it is let go, and its write (`written`) drawn */
  dragging(on: boolean, written?: Promise<unknown>): void;
  readonly isDragging: () => boolean;
  /** A bar moved from the keys: focused again once drawn */
  refocus(item: string, group: string | undefined): void;
  /** The timeline's box that scrolls, and the names' column's width */
  readonly box: () => HTMLElement | null;
  readonly names: () => number;
};

function Timeline({ host }: ViewProps) {
  const data = timelineData(host);
  // (The window it is drawn in: a view is drawn in the page's)
  const view = typeof window === "undefined" ? null : window;
  // What a drag started on, drawn until it is let go
  const frozen = useSignal<{ readonly data: TimelineData } | undefined>(undefined);
  const drawn = useRef(data);
  const still = frozen.value;
  const shown = still ? still.data : data;
  drawn.current = shown;
  const refocus = useRef<{ readonly item: string; readonly group: string | undefined }>(undefined);
  const scrollBox = useRef<HTMLDivElement>(null);
  const corner = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  // The names' column's width, measured once laid out (not on every scroll); the scroll being put back (its events not the user's)
  const names = useRef(0);
  const putting = useRef(true);
  const id = host.database.value.id;
  const kept = namesKept(view, id);
  const [folded, setFolded_] = useState(kept === "folded");
  // (Folded or shown by another timeline of the database meanwhile: followed as it is drawn anew)
  const lastKept = useRef(kept);
  if (kept !== lastKept.current) {
    lastKept.current = kept;
    if (kept && (kept === "folded") !== folded) setFolded_(kept === "folded");
  }
  // (Bars taken, and writes let go not drawn yet: the timeline drawn from what it had until none is left, a drag started
  // before another's write was drawn keeping it)
  const holding = useRef({ dragged: 0, writing: 0 });
  const live = useMemo<Live>(
    () => ({
      dragging(on, written) {
        const held = holding.current;
        const release = () => {
          if (held.dragged || held.writing || !frozen.peek()) return;
          // (Drawn anew from what it was told meanwhile)
          frozen.value = undefined;
        };
        if (on) {
          held.dragged += 1;
          if (!frozen.peek()) frozen.value = { data: drawn.current };
          return;
        }
        held.dragged = Math.max(0, held.dragged - 1);
        if (written) {
          held.writing += 1;
          const done = () => {
            held.writing -= 1;
            release();
          };
          void written.then(done, done);
        }
        release();
      },
      // (A bar taken now, not a write let go still to be drawn: a bar may be taken again meanwhile)
      isDragging: () => holding.current.dragged > 0,
      refocus: (item, group) => (refocus.current = { item, group }),
      box: () => scrollBox.current,
      names: () => names.current,
    }),
    [],
  );
  const { spans, scale } = shown;
  const axis = useMemo<Axis | undefined>(() => {
    if (!spans) return undefined;
    const { width: dayWidth, margin } = SCALES[scale];
    const now = today();
    // The axis: the items' days and today (within its reach), a margin either side, from a week's first day (a month's at Months)
    const days = [now, ...shown.drawn.flatMap((item) => ((span) => (span ? [span.start, span.end] : []))(spans.spanOf(item)))].sort();
    const within = (day: Day) => (day < addDays(now, -REACH) ? addDays(now, -REACH) : day > addDays(now, REACH) ? addDays(now, REACH) : day);
    let first = addDays(within(days[0]!), -margin);
    first = scale === "months" ? `${first.slice(0, 8)}01` : addDays(first, -((weekday(first) + 6) % 7));
    const last = addDays(within(days.at(-1)!), margin);
    return { first, last, dayWidth, trackWidth: (daysBetween(first, last) + 1) * dayWidth, x: (day: Day) => daysBetween(first, day) * dayWidth };
  }, [shown.drawn, spans, scale]);
  const now = today();
  const toToday = () => {
    const box = scrollBox.current;
    if (box && axis) box.scrollLeft = Math.max(0, axis.x(now) - (box.clientWidth - names.current) / 3);
  };
  const put = () => {
    const box = scrollBox.current;
    if (!box || !axis) return;
    const middle = middles.get(id);
    if (middle === undefined) return toToday();
    box.scrollLeft = Math.max(0, (middle - daysBetween(now, axis.first)) * axis.dayWidth - (box.clientWidth - names.current) / 2);
  };
  // (The day in the middle of the view, as the names leave it: kept as the user scrolls, and as the names are folded)
  const keepMiddle = () => {
    const box = scrollBox.current;
    if (box && axis) middles.set(id, daysBetween(now, axis.first) + (box.scrollLeft + (box.clientWidth - names.current) / 2) / axis.dayWidth);
  };
  // Scrolled where it was once laid out (a block put in the page after it is drawn, maybe frames later), and again as its
  // axis moves (its first day, a day's width); the scroll events of that before the next frame, the user's after it
  const placed = axis ? `${axis.first}\u0000${axis.dayWidth}` : "";
  useLayoutEffect(() => {
    const box = scrollBox.current;
    if (!box || !axis) return;
    let ended = false;
    putting.current = true;
    const settle = () => {
      // (None kept: folded where the place is narrow, as a phone's)
      const width = root.current?.parentElement?.clientWidth ?? 0;
      const narrow = !kept && width > 0 && width <= NARROW;
      if (narrow && !folded) setFolded_(true);
      names.current = corner.current?.offsetWidth ?? 0;
      put();
      view?.requestAnimationFrame(() => {
        if (ended) return;
        names.current = corner.current?.offsetWidth ?? 0;
        put();
        view.requestAnimationFrame(() => (putting.current = false));
      });
    };
    if (box.clientWidth > 0 || !view?.ResizeObserver) settle();
    else {
      const watch = new view.ResizeObserver(() => {
        if (box.clientWidth === 0) return;
        watch.disconnect();
        settle();
      });
      watch.observe(box);
      return () => {
        ended = true;
        watch.disconnect();
      };
    }
    return () => (ended = true);
  }, [placed]);
  // The names' width read as they are folded or shown (the days in view stay: those left of the view are where they were,
  // the names' width aside); folded by the user, the view's middle as it is now, so the next drawing does not move it
  const remember = useRef(false);
  useLayoutEffect(() => {
    names.current = corner.current?.offsetWidth ?? 0;
    if (remember.current && !putting.current) keepMiddle();
    remember.current = false;
  }, [folded]);
  // A bar moved from the keys: focused again, drawn anew (moved among the rows, it may have lost the focus)
  useLayoutEffect(() => {
    if (!refocus.current) return;
    const { item, group } = refocus.current;
    refocus.current = undefined;
    const within = group === undefined ? "" : `.swd-tl-row[data-in-group="${CSS.escape(group)}"] `;
    const bar = root.current?.querySelector<HTMLElement>(`${within}.swd-tl-bar[data-item="${CSS.escape(item)}"]`);
    if (bar && bar.ownerDocument.activeElement !== bar) bar.focus({ preventScroll: true });
  });
  if (!spans || !axis) return <p class="swd-place-note">No property of dates: add one (a date, a date and time) in Properties</p>;
  const { first, last, dayWidth, trackWidth, x } = axis;
  const foldNames = (on: boolean) => {
    keepNames(view, id, on ? "folded" : "shown");
    remember.current = true;
    setFolded_(on);
  };
  const shortDay = fmt({ day: "numeric", month: "short" });
  // Grouped: each group's head (folding it) over its items' rows, on the one axis
  const row = (item: Item, group?: string) => <Row key={group === undefined ? item.key : `${group}\u0000${item.key}`} host={host} spans={spans} item={item} group={group} axis={axis} shown={shown.shown} look={shown.look} live={live} />;
  const lines = shown.groups
    ? shown.groups.length
      ? shown.groups.flatMap(({ group, open, rows, more }) => [
          <GroupRow key={`\u0000group${group.key}`} host={host} group={group} open={open} trackWidth={trackWidth} root={root} />,
          ...(open ? [...rows.map((item) => row(item, group.key)), ...moreRow(more, trackWidth, group.key)] : []),
        ])
      : [<p key={"\u0000none"} class="swd-tl-none">Every group is hidden: show one under Group in ⋯</p>]
    : [...shown.rows.map((item) => row(item)), ...moreRow(shown.more, trackWidth)];
  const count = shown.drawn.length;
  return (
    <div ref={root} class={`swd-tl${folded ? " swd-tl-folded" : ""}`} data-testid="swd-tl">
      {/* The head: Today, the scale, what the bars are of */}
      <div class="swd-tl-head" data-testid="swd-tl-head">
        <button type="button" class="swd-tl-today" title="Scroll to today" onClick={pressed(toToday)}>
          Today
        </button>
        <div class="swd-tl-scales" role="group" aria-label="Scale">
          {(Object.keys(SCALES) as Scale[]).map((one) => (
            <button key={one} type="button" class="swd-tl-scale" aria-pressed={one === scale} onClick={pressed(() => void host.setMeta({ [SCALE_KEY]: one === "days" ? undefined : one }))}>
              {SCALES[one].label}
            </button>
          ))}
        </div>
        <span class="swd-tl-by" title="What the bars are of (Start and End in ⋯)">{`by ${spans.start.label}${spans.end ? ` → ${spans.end.label}` : ""}`}</span>
      </div>
      {/* (Its scroll its own, kept by the day: the place keeps none of it, `data-own-scroll`) */}
      <div
        ref={scrollBox}
        class="swd-tl-box" data-testid="swd-tl-box"
        data-own-scroll=""
        onScroll={() => {
          if (!putting.current) keepMiddle();
        }}
      >
        <div class="swd-tl-axis-row">
          {/* The names' column folded to a strip or shown by the corner's button (the bars name their items; the strip their icons) */}
          <div ref={corner} class="swd-tl-corner" data-testid="swd-tl-corner">
            <span class="swd-tl-count">{`${count} ${count === 1 ? "item" : "items"}`}</span>
            {/* (Its name for a screen reader the same either way, its state said by aria-expanded) */}
            <button type="button" class="swd-tl-fold" data-testid="swd-tl-fold" title={folded ? "Show the names" : "Fold the names to a strip"} aria-label="Names" aria-expanded={!folded} dangerouslySetInnerHTML={{ __html: folded ? CHEVRON_RIGHT : CHEVRON_LEFT }} onClick={pressed(() => foldNames(!folded))} />
          </div>
          <AxisHeads first={first} last={last} dayWidth={dayWidth} scale={scale} trackWidth={trackWidth} x={x} shortDay={shortDay} />
        </div>
        {/* Today's line, the weekends (Days) or the weeks' starts (Weeks) the rows' own background, under their bars: no layer
            over the rows (one laid over them was drawn over the bars by the browser, and into the names as it scrolled), a
            week a period from the axis' first day, a Monday; its scale by a class of its own (`swd-tl-months` is the axis' row
            of months) */}
        <div class={`swd-tl-rows swd-tl-by-${scale}`} data-testid="swd-tl-rows" style={{ "--swd-tl-day": `${dayWidth}px`, "--swd-tl-now": `${x(now) + dayWidth / 2}px` }}>
          {lines}
        </div>
      </div>
    </div>
  );
}

/** A press of a button: its default prevented (as the place's el() buttons), then `run` */
const pressed = (run: () => void) => (event: MouseEvent) => {
  event.preventDefault();
  run();
};

type AxisProps = { readonly first: Day; readonly last: Day; readonly dayWidth: number; readonly scale: Scale; readonly trackWidth: number; readonly x: (day: Day) => number; readonly shortDay: Intl.DateTimeFormat };

/** The axis' heads: the months over the days (Days: each day's number; Weeks: each week's first day; Months: the months alone) */
function AxisHeads({ first, last, dayWidth, scale, trackWidth, x, shortDay }: AxisProps) {
  const now = today();
  const monthName = fmt({ month: scale === "months" ? "short" : "long", year: "numeric" });
  const dayName = fmt({ weekday: "long", day: "numeric", month: "long" });
  const months: JSX.Element[] = [];
  for (let at = first; at <= last; ) {
    const month = monthOfDay(at);
    const next = `${month.month === 11 ? month.year + 1 : month.year}-${String(month.month === 11 ? 1 : month.month + 2).padStart(2, "0")}-01`;
    const until = next <= last ? next : addDays(last, 1);
    months.push(
      <div key={at} class="swd-tl-month" style={{ left: `${x(at)}px`, width: `${daysBetween(at, until) * dayWidth}px` }}>
        <span>{monthName.format(utc(at))}</span>
      </div>,
    );
    at = until;
  }
  const units: JSX.Element[] = [];
  const count = daysBetween(first, last) + 1;
  if (scale !== "months")
    for (let at = 0; at < count; at++) {
      const day = addDays(first, at);
      const weekend = weekday(day) === 0 || weekday(day) === 6;
      if (scale === "days")
        units.push(
          <div key={day} class={`swd-tl-unit${weekend ? " swd-tl-weekend" : ""}${day === now ? " swd-tl-now" : ""}`} data-testid="swd-tl-unit" aria-current={day === now ? "date" : undefined} title={dayName.format(utc(day))} style={{ left: `${x(day)}px`, width: `${dayWidth}px` }}>
            {String(Number(day.slice(8)))}
          </div>,
        );
      else if (weekday(day) === 1)
        units.push(
          <div key={day} class="swd-tl-unit" data-testid="swd-tl-unit" style={{ left: `${x(day)}px`, width: `${7 * dayWidth}px` }}>
            {shortDay.format(utc(day))}
          </div>,
        );
    }
  return (
    <div class="swd-tl-axis" style={{ width: `${trackWidth}px` }}>
      <div class="swd-tl-months">{months}</div>
      {units.length ? <div class="swd-tl-units">{units}</div> : null}
    </div>
  );
}

/** A group's row: its head (folding it) over its items' rows */
function GroupRow({ host, group, open, trackWidth, root }: { readonly host: ViewHost; readonly group: ItemGroup; readonly open: boolean; readonly trackWidth: number; readonly root: { readonly current: HTMLElement | null } }) {
  return (
    // (Its head the button reads: its value, how many, folded or not)
    <div class={`swd-tl-row swd-tl-group${open ? "" : " swd-folded"}`} data-testid="swd-tl-group" data-group={group.key}>
      <div class="swd-tl-group-cell">
        <GroupHead
          group={group}
          open={open}
          toggle={() => void setFolded(host, group.key, open).then(() => root.current?.querySelector<HTMLElement>(`.swd-tl-group[data-group="${CSS.escape(group.key)}"] .swd-group-head`)?.focus({ preventScroll: true }))}
        />
      </div>
      <div class="swd-tl-track swd-tl-group-track" style={{ width: `${trackWidth}px` }} />
    </div>
  );
}

/** Under a group's rows (or the timeline's): Load more where it has more, a row of its own over the axis (the axis of every item still, what is not drawn too) */
function moreRow(more: MoreItems | undefined, trackWidth: number, group?: string): JSX.Element[] {
  if (!more) return [];
  return [
    <div key={`\u0000more${group ?? ""}`} class="swd-tl-row swd-tl-more" data-testid="swd-tl-row" data-in-group={group}>
      <div class="swd-tl-more-cell">
        <div class="swd-load-more">
          <MoreParts more={more} />
        </div>
      </div>
      <div class="swd-tl-track" style={{ width: `${trackWidth}px` }} />
    </div>,
  ];
}

type RowProps = {
  readonly host: ViewHost;
  readonly spans: SpanSource;
  readonly item: Item;
  readonly group: string | undefined;
  readonly axis: Axis;
  readonly shown: readonly Property[];
  readonly look: string;
  readonly live: Live;
};

/** An item's color alone (no mark of the item: the element drawing it is another), for a part showing it */
function colorOf(host: ViewHost, item: Item): Readonly<Record<string, unknown>> {
  const { "data-item": _item, ...color } = host.itemProps(item);
  return color;
}

/**
 * An item's name on its row, a text of its own: the names' column folded to a strip shows the icon alone, the name its
 * title; folded, an item without an icon shows its name's first three letters, a strip of nothing being no button to find
 */
function RowName({ host, item }: { readonly host: ViewHost; readonly item: Item }) {
  const icon = host.icon(item);
  return (
    <>
      {icon ? (
        icon
      ) : (
        <span class="swd-tl-name-initial" data-testid="swd-tl-name-initial" aria-hidden="true">
          {graphemes(item.name.trim()).slice(0, 3).join("")}
        </span>
      )}
      <span class="swd-tl-name-text" data-testid="swd-tl-name-text">{item.name}</span>
    </>
  );
}

/** An item's row: its name (opening it), its track with its bar, or, without a start, a press there giving it that day; drawn anew only where its item or what it is drawn from changed */
const Row = memo(function Row({ host, spans, item, group, axis, shown, look, live }: RowProps) {
  const span = spans.spanOf(item);
  const unread = spans.unread(item);
  const line = useRef<HTMLDivElement>(null);
  return (
    <div ref={line} class="swd-tl-row" data-testid="swd-tl-row" data-item={item.key} data-in-group={group}>
      <button
        type="button"
        class={`swd-tl-name${unread ? " swd-invalid" : ""}`} data-testid="swd-tl-name"
        // (Its color by its name too, as a table's stripe: the strip folded shows it where its bar is out of view; the row
        // is the item's element)
        {...colorOf(host, item)}
        title={`Open ${item.name}`}
        onClick={(event) => {
          event.preventDefault();
          void host.open(item);
        }}
      >
        <RowName host={host} item={item} />
      </button>
      {span ? (
        <div class="swd-tl-track" style={{ width: `${axis.trackWidth}px` }}>
          <Bar host={host} spans={spans} item={item} span={span} group={group} axis={axis} shown={shown} look={look} live={live} />
        </div>
      ) : (
        <EmptyTrack host={host} spans={spans} item={item} unread={unread} axis={axis} />
      )}
    </div>
  );
}, (a, b) => a.look === b.look && a.group === b.group && a.axis.first === b.axis.first && a.axis.last === b.axis.last && a.axis.dayWidth === b.axis.dayWidth && a.item === b.item);

/** A row's track without a bar: a press there gives the item that day (its start alone written: an end not changed by hand is no matter here) */
function EmptyTrack({ host, spans, item, unread, axis }: { readonly host: ViewHost; readonly spans: SpanSource; readonly item: Item; readonly unread: boolean; readonly axis: Axis }) {
  const track = useRef<HTMLDivElement>(null);
  const [ghost, setGhost] = useState<number>();
  const { dayWidth, trackWidth, first } = axis;
  // (What a row without a bar says names it too where the names are folded)
  const whose = <span class="swd-tl-hint-name" data-testid="swd-tl-hint-name">{`${item.name} · `}</span>;
  if (unread)
    return (
      <div class="swd-tl-track" title={`Its ${spans.start.label} "${String(item.values[spans.start.key])}" reads as no day; open it to set one`} style={{ width: `${trackWidth}px` }}>
        <span class="swd-tl-hint swd-invalid" data-testid="swd-tl-hint">
          {whose}
          {`${spans.start.label} "${String(item.values[spans.start.key])}" is no day`}
        </span>
      </div>
    );
  if (spans.start.readonly) return <div class="swd-tl-track" style={{ width: `${trackWidth}px` }} />;
  const dayAt = (event: MouseEvent) => Math.max(0, Math.floor((event.clientX - (track.current?.getBoundingClientRect().left ?? 0)) / dayWidth));
  // Said in the row, in view however it scrolls (an empty row read as a bar not drawn); the day a press gives shown under
  // the pointer, a bar of one day, dashed
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: a day pressed gives the item its start, as its peek's field does by the keys
    <div
      ref={track}
      class="swd-tl-track swd-tl-empty"
      title={`Press a day to give ${item.name} its ${spans.start.label}`}
      style={{ width: `${trackWidth}px` }}
      onPointerMove={(event) => {
        if (event.pointerType === "mouse" || event.pointerType === "pen") setGhost(dayAt(event) * dayWidth);
      }}
      onPointerLeave={() => setGhost(undefined)}
      onClick={(event) => {
        // (As it is now: given a start meanwhile, or one that reads as no day, nothing written)
        const one = host.items.peek().find((other) => other.key === item.key);
        if (!one || spans.spanOf(one) || spans.unread(one)) return;
        const made = spans.withStart(one, addDays(first, dayAt(event)));
        if ("problem" in made) return host.notify(made.problem);
        void host.move(one, { values: made.values });
      }}
    >
      <span class="swd-tl-hint" data-testid="swd-tl-hint">
        {whose}
        {`No ${spans.start.label}: press a day`}
      </span>
      <span class="swd-tl-ghost" aria-hidden="true" hidden={ghost === undefined} style={{ width: `${dayWidth}px`, ...(ghost === undefined ? {} : { left: `${ghost}px` }) }} />
    </div>
  );
}

type BarProps = {
  readonly host: ViewHost;
  readonly spans: SpanSource;
  readonly item: Item;
  readonly span: ItemSpan;
  readonly group: string | undefined;
  readonly axis: Axis;
  readonly shown: readonly Property[];
  readonly look: string;
  readonly live: Live;
};

/** What of a bar is dragged, and by how many days so far */
type Shift = { readonly what: "move" | "start" | "end"; readonly by: number };

/**
 * A bar: from its start to its end (past the axis' reach at its edge, marked); dragged (its body: moved; its ends'
 * handles: its start, its end), a day at a time
 */
function Bar({ host, spans, item, span, group, axis, shown, look, live }: BarProps) {
  const { first, last, dayWidth, trackWidth, x } = axis;
  const box = useRef<HTMLDivElement>(null);
  // A drag going on: what of it and by how many days (drawn so), and whether it is shown taken
  const [shift, setShift] = useState<Shift>();
  const [taken, setTaken] = useState(false);
  // A finger held on it: its moves the drag's, not a scroll of the timeline or the page
  const held = useRef(false);
  // (A long press's own menu, the system's, never over a bar under a finger; a mouse's right click keeps the browser's)
  const touched = useRef(false);
  const movable = spans.movable;
  const resizable = spans.resizable && !spans.endUnread(item);
  const from = span.start < first ? first : span.start > last ? last : span.start;
  const to = span.end > last ? last : span.end < first ? first : span.end;
  const beyond = from !== span.start || to !== span.end;
  const left = x(from);
  const width = (daysBetween(from, to) + 1) * dayWidth;
  const handled = resizable && width >= HANDLES_MIN;
  const lasting = [span.start === span.end ? fmt({ day: "numeric", month: "short" }).format(utc(span.start)) : `${fmt({ day: "numeric", month: "short" }).format(utc(span.start))} – ${fmt({ day: "numeric", month: "short" }).format(utc(span.end))}`, span.time?.slice(0, 5) ?? "", span.problem ?? ""].filter(Boolean).join(", ");
  // Where it is drawn as it is dragged
  const drawnAt = (() => {
    const by = (shift?.by ?? 0) * dayWidth;
    if (!shift || shift.what === "move") return { left: left + by, width };
    if (shift.what === "start") return { left: Math.min(left + by, left + width - dayWidth), width: Math.max(dayWidth, width - by) };
    return { left, width: Math.max(dayWidth, width + by) };
  })();
  // The properties it shows (Visible properties in ⋯, none by default) after it on its row: a part of the bar laid past
  // its end by the style page, so it goes with the bar as it is dragged; the bar's presses its own
  const values = shown.filter((property) => fieldShown(host, item, property));
  // (As wide as the axis leaves after the bar, so they widen no box past its days; none where there is no room)
  const room = trackWidth - (left + width) - VALUES_GAP;
  // A change written, or why not said; its write, where it was written
  const change = (one: Item, made: SpanChange): Promise<unknown> | undefined => {
    if ("problem" in made) {
      host.notify(made.problem);
      return undefined;
    }
    return host.move(one, { values: made.values });
  };
  // The item as it is now (drawn anew meanwhile, its values may have changed), with its span so; none where it is gone or has none
  const current = () => {
    const one = host.items.peek().find((other) => other.key === item.key);
    const now = one && spans.spanOf(one);
    return one && now ? { item: one, span: now } : undefined;
  };
  // The drag itself, from `event` (a finger's once held: the page kept from scrolling under it meanwhile): what of it (it
  // whole, its start, its end), from where, by how many days so far; drawn as it goes, written as it ends, from the item
  // as it is then; the pointer captured by the bar (a release outside the window still ends it)
  const take = (event: PointerEvent, what: Shift["what"], byFinger = false) => {
    const bar = box.current;
    const scrollBox = live.box();
    if (!bar || !scrollBox) return;
    const doc = bar.ownerDocument;
    const start = event.clientX;
    let by = 0;
    let moved = false;
    let ended = false;
    live.dragging(true);
    // Near the timeline's left or right edge (right of the names) it scrolls as a board's card dragged does, the days the
    // drag went those it scrolled too
    const startScroll = scrollBox.scrollLeft;
    let at = start;
    const follow = () => {
      by = Math.round((at - start + scrollBox.scrollLeft - startScroll) / dayWidth);
      setShift({ what, by });
    };
    const scroll = edgeScroll(scrollBox, { inset: () => ({ left: live.names(), right: 0 }), scrolled: () => moved && !ended && follow() });
    const move = (m: PointerEvent) => {
      if (m.pointerId !== event.pointerId) return;
      if (!moved && Math.abs(m.clientX - start) <= DRAG_PX) return;
      moved = true;
      setTaken(true);
      at = m.clientX;
      follow();
      scroll.at(at);
    };
    const end = (cancel: boolean) => {
      if (ended) return;
      ended = true;
      scroll.stop();
      held.current = false;
      bar.removeEventListener("pointermove", move);
      bar.removeEventListener("pointerup", up);
      bar.removeEventListener("pointercancel", cancelled);
      bar.removeEventListener("lostpointercapture", lost);
      doc.removeEventListener("keydown", escape, true);
      if (bar.hasPointerCapture?.(event.pointerId)) bar.releasePointerCapture(event.pointerId);
      setTaken(false);
      let written: Promise<unknown> | undefined;
      if (cancel || !moved || by === 0) {
        // (A press opens it; a finger held and let go without moving puts it back)
        if (!cancel && !moved && !byFinger) void host.open(item);
      } else {
        const one = current();
        if (one) {
          if (what === "move") written = change(one.item, spans.moved(one.item, by));
          else if (what === "start") written = change(one.item, spans.withStart(one.item, addDays(one.span.start, by)));
          else written = change(one.item, spans.withEnd(one.item, addDays(one.span.end, by)));
        }
      }
      // (Shown where it was let go until its write is drawn, then drawn anew from what was told meanwhile)
      if (!written) setShift(undefined);
      else {
        const done = () => setShift(undefined);
        void written.then(done, done);
      }
      live.dragging(false, written);
    };
    const up = (u: PointerEvent) => u.pointerId === event.pointerId && end(false);
    const cancelled = (c: PointerEvent) => c.pointerId === event.pointerId && end(true);
    const lost = () => end(true);
    const escape = (k: KeyboardEvent) => {
      if (k.key !== "Escape") return;
      k.preventDefault();
      k.stopPropagation();
      end(true);
    };
    // (A finger held: shown taken, its moves kept from scrolling)
    if (byFinger) {
      held.current = true;
      setTaken(true);
    }
    // (A pointer that cannot be captured any more, let go meanwhile: the drag over as it began)
    try {
      bar.setPointerCapture?.(event.pointerId);
    } catch {
      return end(true);
    }
    bar.addEventListener("pointermove", move);
    bar.addEventListener("pointerup", up);
    bar.addEventListener("pointercancel", cancelled);
    bar.addEventListener("lostpointercapture", lost);
    doc.addEventListener("keydown", escape, true);
  };
  // A finger: the bar taken once held still a moment, a tap opening it; moved before, it is the timeline's scroll
  const hold = (event: PointerEvent, what: Shift["what"]) => {
    const bar = box.current;
    const view = bar?.ownerDocument.defaultView;
    if (!bar) return;
    const stop = () => {
      view?.clearTimeout(timer);
      bar.removeEventListener("pointermove", moved);
      bar.removeEventListener("pointerup", up);
      bar.removeEventListener("pointercancel", stop);
    };
    const moved = (m: PointerEvent) => {
      if (m.pointerId === event.pointerId && Math.hypot(m.clientX - event.clientX, m.clientY - event.clientY) > HOLD_PX) stop();
    };
    const up = (u: PointerEvent) => {
      if (u.pointerId !== event.pointerId) return;
      stop();
      void host.open(item);
    };
    const timer = view?.setTimeout(() => {
      stop();
      // (Gone meanwhile: nothing to take)
      if (!bar.isConnected) return;
      take(event, what, true);
    }, HOLD_MS);
    bar.addEventListener("pointermove", moved);
    bar.addEventListener("pointerup", up);
    bar.addEventListener("pointercancel", stop);
  };
  return (
    <div
      ref={box}
      class={`swd-tl-bar${span.problem ? " swd-invalid" : ""}${beyond ? " swd-tl-beyond" : ""}${movable ? " swd-tl-movable" : ""}${taken ? " swd-tl-dragging" : ""}`} data-testid="swd-tl-bar"
      title={`${item.name} (${lasting}): open${movable ? ", drag to move it (Alt+← →)" : ""}${handled ? ", or its ends" : ""}${resizable ? " (Alt+Shift+← → its end)" : ""}`}
      role="button"
      tabIndex={0}
      aria-label={`${item.name}, ${lasting}`}
      {...host.itemProps(item, { style: { left: `${drawnAt.left}px`, width: `${drawnAt.width}px` } })}
      onPointerDown={(event) => {
        if (event.button !== 0 || live.isDragging()) return;
        const what = ((event.target as Element).closest<HTMLElement>("[data-handle]")?.dataset.handle ?? "move") as Shift["what"];
        if (what === "move" && !movable) return;
        touched.current = event.pointerType === "touch";
        if (touched.current) return hold(event, what);
        event.preventDefault();
        take(event, what);
      }}
      onContextMenu={(event) => touched.current && event.preventDefault()}
      // (Listened for as the bar is drawn, not once held: the browser tells at a touch's start whether its moves may be kept
      // from scrolling)
      onTouchMove={(event) => held.current && event.cancelable && event.preventDefault()}
      // From the keys: Enter opens; Alt+← → move it a day; Alt+Shift+← → its end a day (from the item as it is now: keys
      // pressed faster than it is drawn anew each count)
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          return void host.open(item);
        }
        if (!event.altKey || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
        event.preventDefault();
        const step = event.key === "ArrowLeft" ? -1 : 1;
        const one = current();
        if (!one) return;
        const written = event.shiftKey ? resizable && change(one.item, spans.withEnd(one.item, addDays(one.span.end, step))) : movable && change(one.item, spans.moved(one.item, step));
        if (written) live.refocus(item.key, group);
      }}
    >
      <span class="swd-tl-bar-text">
        {host.icon(item)}
        {`${span.time ? `${span.time.slice(0, 5)} ` : ""}${item.name}`}
      </span>
      {/* (Read, not used: the bar opens the item; a link among them out of Tab's reach as of the pointer's, `inert`) */}
      {values.length && room >= VALUES_MIN ? (
        <span class="swd-tl-values" aria-hidden="true" inert={true} style={{ maxWidth: `${room}px` }}>
          {values.map((property) => (
            <span key={property.key} class="swd-tl-value" title={property.label} data-key={property.key}>
              {Field({ host, item, property })}
            </span>
          ))}
        </span>
      ) : null}
      {handled ? (["start", "end"] as const).map((which) => <span key={which} class={`swd-tl-handle swd-tl-handle-${which}`} data-testid={`swd-tl-handle-${which}`} aria-hidden="true" data-handle={which} />) : null}
    </div>
  );
}

export const TIMELINE_VIEW: ViewDefinition = {
  name: "timeline",
  label: "Timeline",
  icon: ICON,
  // (Its groups drawn by itself, on one axis: a head over each group's rows)
  groupBy: { draws: true },
  // (Its Start and End by a property's key: followed as the key changes)
  propertyMeta: SPAN_META,
  // (Its properties after its bar, on its row: none until shown, the bars' room small)
  properties: { hiddenByDefault: true },
  menu: (host, menu) => spanMenu(host, menu, ICON),
  component: Timeline,
};
