// The calendar: a month of days, each item on the days it lasts (from its
// start to its end: views/spans.ts, the properties picked under Start and End
// in ⋯, the first property of days and none by default), as Notion's calendar
// shows a database. A week is a row, each item in it a bar across its days, in
// the first lane free (domain/calendar.ts `weekSegments`), so an item keeps
// its lane across the days it lasts. The month stepped back and forth (‹ ›,
// Today); a day's + adds an item on it; an item pressed opens (the peek);
// dragged by its body onto another day, it moves there whole (its length and
// times kept); by its ends' handles, its start or its end is that day. The
// items without a start (or one that reads as none: never moved, its text
// would go) over the month, dragged onto a day to give them one. A week with
// many lanes shows a few and +N more under each day hiding some. A day pressed
// is the day picked: its items listed under the month, whole (where the place
// is narrow the bars are marks, their names too narrow to read; the list is
// how the items are reached and added there). The month shown and the day
// picked are the view's for the session, not written (each step would write
// the block); the properties are the view's meta.
//
// A component reading its host's signals (docs/archive/silverware-database-views-preact.md; docs/silverware-preact.md, its step 6): a change draws
// what it changed, every other day and item kept; it measures its element only as a day is pressed (whether the place
// is narrow), never as it draws, so it may be drawn before it is in the page. A drag draws from what it started on until
// it ends (an item drawn anew meanwhile would be another element, and an HTML drag ends with its source leaving the
// page): what is told meanwhile shows once it ends.
import { type Signal, signal, useSignal } from "@preact/signals";
import type { JSX } from "preact";
import { useMemo, useRef, useState } from "preact/hooks";
import type { ViewDefinition, ViewHost, ViewProps } from "../../core/view.ts";
import { addDays, type Day, daysBetween, inMonth, type Month, monthOfDay, monthWeeks, stepMonth, today, weekSegments } from "../../domain/calendar.ts";
import type { Item, Property } from "../../model/database.ts";
import { svg } from "../icons.tsx";
import { memo } from "../drawn.ts";
import { MoreParts } from "../more.tsx";
import { type ItemSpan, SPAN_META, type SpanChange, type SpanSource, spanMenu, viewSpans } from "../spans.ts";
import { Field, fieldShown } from "../values.tsx";
import { dateTimeFormat } from "../../../../shared/intl.ts";
import { afterDrawn } from "../../../../shared/afterdrawn.ts";

const ICON = svg('<rect x="2.5" y="3.5" width="11" height="10" rx="1.5"/><path d="M2.5 6.5h11M5.5 2v3M10.5 2v3M5 9h1.5M7.5 9H9M10 9h1.5M5 11.5h1.5M7.5 11.5H9"/>');
const BACK = svg('<path d="m10 4-4 4 4 4"/>');
const NEXT = svg('<path d="m6 4 4 4-4 4"/>');

// What an item dragged carries: its own type, so dropped on the page's text it inserts nothing there
const DRAG_TYPE = "application/x-silverware-database-item";

// The lanes a week shows before +N more (one more shown rather than +1 more)
const SHOWN_LANES = 3;

// The lanes +N more shows more each time it is pressed (a list, the day picked or those without a start, shows the place's
// first items, Load more drawing more: never all of them drawn at once)
const MORE_LANES = 50;

// A place this narrow shows its bars as marks, the picked day's items listed under the month (the style page's container query)
const NARROW = 600;
// A day's date's keys: the days they go by (0: the day itself picked)
const DAY_KEYS: Readonly<Record<string, number>> = { Enter: 0, " ": 0, ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

// Dates as the rest of the plugin's words: English
const LOCALE = "en-US";

// The month each database's calendar shows, the day picked in it, the lanes each week opened shows, the items without a
// start folded, how many of a list are shown (by the database and the list: the day's by that day): the session's, not written
// (Signals of each database's own, made as its first calendar is drawn: a change draws every calendar of that database,
// none of another's)
type Kept = {
  readonly month: Signal<Month | undefined>;
  readonly picked: Signal<Day | undefined>;
  readonly opened: Signal<ReadonlyMap<Day, number>>;
  readonly undatedFolded: Signal<boolean>;
};
const kept = new Map<string, Kept>();
const keptOf = (key: string): Kept => {
  let one = kept.get(key);
  if (!one) kept.set(key, (one = { month: signal(undefined), picked: signal(undefined), opened: signal(new Map()), undatedFolded: signal(false) }));
  return one;
};

// (Formatters kept: shared/intl.ts)
const fmt = (options: Intl.DateTimeFormatOptions) => dateTimeFormat(LOCALE, { ...options, timeZone: "UTC" });
const utc = (day: Day) => new Date(`${day}T00:00:00Z`);
const longDay = () => fmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
const shortDay = () => fmt({ day: "numeric", month: "short" });

/** What a span says of itself: its days where it lasts more than one, its time, why its end was not taken */
const lasting = (span: ItemSpan) => [span.start !== span.end ? `${shortDay().format(utc(span.start))} – ${shortDay().format(utc(span.end))}` : "", span.time?.slice(0, 5) ?? "", span.problem ?? ""].filter(Boolean).join(", ");

/** What the calendar draws, taken from its host as it is drawn and told of a change; its spans none where no property is of days */
type CalendarData = {
  readonly spans: SpanSource | undefined;
  readonly items: readonly Item[];
  readonly weekStart: 0 | 1;
  readonly shown: readonly Property[];
  // What an item is drawn from besides itself (the schema, the properties shown, the colors, Start and End)
  readonly look: string;
};

function calendarData(host: ViewHost): CalendarData {
  const spans = viewSpans(host);
  const look = host.look.value;
  const shown = look.shownProperties;
  return {
    spans,
    items: host.items.value,
    weekStart: host.setting("weekStart") === "Sunday" ? 0 : 1,
    shown,
    look: JSON.stringify([host.database.value.properties, shown.map((one) => one.key), look.colorBy, spans?.start.key, spans?.end?.key]),
  };
}

// What a drag is, as its events read it: the item, what of it is dragged (it whole, by the day it was taken by; its
// start; its end)
type Drag = { item?: Item; what?: "move" | "start" | "end"; grab?: Day };
// What shows of a drag: the entry dragged (by its place: an item has one in each week it lasts) and where it would drop
// (a day, or the picked day's list)
type Marks = { readonly dragged?: string; readonly over?: Day | "agenda" };

/** What an entry does with a drag: the calendar's, the same through every drawing */
type Dragging = {
  start(item: Item, place: string, what: "move" | "start" | "end", grab: Day | undefined, event: DragEvent): void;
  end(): void;
};

function Calendar({ host }: ViewProps) {
  const data = calendarData(host);
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag>({});
  // What a drag started on, drawn until it ends (its dragend: drawn anew under it, the element dragged would be taken away)
  const frozen = useSignal<{ readonly data: CalendarData } | undefined>(undefined);
  const drawn = useRef(data);
  const [marks, setMarks] = useState<Marks>({});
  const held = frozen.value;
  const shown = held ? held.data : data;
  drawn.current = shown;
  const dragging = useMemo<Dragging>(
    () => ({
      start(item, place, what, grab, event) {
        frozen.value = { data: drawn.current };
        drag.current = { item, what, grab };
        event.dataTransfer?.setData(DRAG_TYPE, item.key);
        if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
        setMarks({ dragged: place });
        event.stopPropagation();
      },
      end() {
        drag.current = {};
        // (Drawn anew from what it was told meanwhile)
        frozen.value = undefined;
        setMarks({});
      },
    }),
    [],
  );
  const { spans } = shown;
  if (!spans) return <p class="swd-place-note">No property of dates: add one (a date, a date and time) in Properties</p>;
  const state = keptOf(host.database.value.id);
  const month = state.month.value ?? monthOfDay(today());
  // The day picked: the one pressed, else today where it is in the month shown, else the month's first
  const chosen = ((day: Day | undefined) => (day && inMonth(day, month) ? day : inMonth(today(), month) ? today() : `${month.year}-${String(month.month + 1).padStart(2, "0")}-01`))(state.picked.value);
  const open = state.opened.value;
  const openAt = (week: Day, lanes: number | undefined) => {
    const next = new Map(open);
    if (lanes === undefined) next.delete(week);
    else next.set(week, lanes);
    state.opened.value = next;
  };
  const now = today();
  // Each item's span read once; those without a start apart; the order the view lists them, an earlier time first
  const spanOf = new Map(shown.items.map((item) => [item, spans.spanOf(item)] as const));
  const dated = shown.items.filter((item) => spanOf.get(item)).sort((a, b) => (spanOf.get(a)!.time ?? "").localeCompare(spanOf.get(b)!.time ?? ""));
  const undated = shown.items.filter((item) => !spanOf.get(item));
  const go = (to: Month) => {
    state.month.value = to;
  };
  const pick = (day: Day) => {
    state.picked.value = day;
  };
  // A day pressed: picked, its items listed under the month (a day of another month: its month, where the picked day's
  // list shows, a narrow place; a wide one picks it only)
  const choose = (day: Day) => {
    const width = root.current?.parentElement?.clientWidth ?? 0;
    if (!inMonth(day, month) && width <= NARROW) go(monthOfDay(day));
    pick(day);
  };
  const change = (item: Item, made: SpanChange) => {
    if ("problem" in made) return host.notify(made.problem);
    // (Its values in one write: one step of Undo; its place by hand kept)
    void host.move(item, { values: made.values });
  };
  // A drop on a day: the item moved there (by as many days as from the day it was taken by), or its start or end that day
  const dropped = (day: Day) => {
    // (The item as it is now: its value may have changed while it was dragged)
    const item = drag.current.item && (host.items.peek().find((one) => one.key === drag.current.item!.key) ?? drag.current.item);
    const { what, grab } = drag.current;
    drag.current = { ...drag.current, item: undefined };
    if (!item) return;
    if (what === "start") return change(item, spans.withStart(item, day));
    if (what === "end") return change(item, spans.withEnd(item, day));
    // (One without a start: given that day; one moved by no day: nothing written)
    const span = spans.spanOf(item);
    if (!span || grab === undefined) return change(item, spans.withStart(item, day));
    const by = daysBetween(grab, day);
    if (by !== 0) change(item, spans.moved(item, by));
  };
  const carries = (event: DragEvent) => !!drag.current.item && (!event.dataTransfer || [...event.dataTransfer.types].includes(DRAG_TYPE));
  // A target of drops: its day where it is one (a day of a week, the picked day's list), else the day under the pointer in
  // a week; its handlers (none where nothing moves)
  const dropOn = (where: (day: Day) => Day | "agenda", dayAt: (event: DragEvent) => Day | undefined, before?: (event: DragEvent) => boolean) =>
    spans.movable
      ? {
          onDragOver: (event: DragEvent) => {
            const day = carries(event) ? dayAt(event) : undefined;
            if (!day) return;
            event.preventDefault();
            if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
            const over = where(day);
            setMarks((marks) => (marks.over === over ? marks : { ...marks, over }));
          },
          onDragLeave: (event: DragEvent) => {
            if ((event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) return;
            setMarks((marks) => (marks.over === undefined ? marks : { dragged: marks.dragged }));
          },
          onDrop: (event: DragEvent) => {
            setMarks((marks) => ({ dragged: marks.dragged }));
            if (before?.(event)) return;
            const day = carries(event) ? dayAt(event) : undefined;
            if (!day) return;
            event.preventDefault();
            dropped(day);
          },
        }
      : {};
  // A day's + : an item added on it
  const add = (day: Day) => {
    const made = spans.created(day);
    if ("problem" in made) return host.notify(made.problem);
    void host.create({ values: made.values }, undefined, { open: true });
  };
  const entry = (item: Item, place: string, extra: { readonly part?: Part; readonly days?: boolean; readonly style?: Readonly<Record<string, string>> } = {}) => (
    <Entry key={place} host={host} spans={spans} item={item} span={spanOf.get(item)} place={place} part={extra.part} days={extra.days} style={extra.style} shown={shown.shown} look={shown.look} dragged={marks.dragged === place} dragging={dragging} />
  );
  const title = fmt({ month: "long", year: "numeric" }).format(new Date(Date.UTC(month.year, month.month, 1)));
  const weeks = monthWeeks(month, shown.weekStart);
  const names = fmt({ weekday: "short" });
  const byKey = new Map(dated.map((item) => [item.key, item] as const));
  const segmentsOf = dated.map((item) => ({ key: item.key, start: spanOf.get(item)!.start, end: spanOf.get(item)!.end }));
  const long = longDay();
  // A list's first items (the place's limit, by the list's name), Load more after them
  const limited = (list: string, items: readonly Item[], entryOf: (item: Item) => JSX.Element) => {
    const more = host.limit.more(items, list);
    return [...host.limit.shown(items, list).map(entryOf), ...(more ? [
        <div key={"\u0000more"} class="swd-load-more">
          <MoreParts more={more} />
        </div>,
      ] : [])];
  };
  const folded = state.undatedFolded.value;
  const onChosen = dated.filter((item) => spanOf.get(item)!.start <= chosen && spanOf.get(item)!.end >= chosen);
  return (
    <div ref={root} class="swd-cal">
      <div class="swd-cal-head">
        <button type="button" class="swd-cal-step" title="Previous month" aria-label="Previous month" dangerouslySetInnerHTML={{ __html: BACK }} onClick={pressed(() => go(stepMonth(month, -1)))} />
        <h3 class="swd-cal-title" tabIndex={-1} aria-live="polite">
          {title}
        </h3>
        <button type="button" class="swd-cal-step" title="Next month" aria-label="Next month" dangerouslySetInnerHTML={{ __html: NEXT }} onClick={pressed(() => go(stepMonth(month, 1)))} />
        <button type="button" class="swd-cal-today" title="Show this month" onClick={pressed(() => go(monthOfDay(today())))}>
          Today
        </button>
        <span class="swd-cal-by" data-testid="swd-cal-by" title="What the days are of (Start and End in ⋯)">{`by ${spans.start.label}${spans.end ? ` → ${spans.end.label}` : ""}`}</span>
      </div>
      {/* The items without a start, over the month (folded by their label): dragged onto a day to give them one */}
      {undated.length ? (
        <div class={`swd-cal-undated${folded ? " swd-folded" : ""}`} data-testid="swd-cal-undated" role="group" aria-label={`Without ${spans.start.label}`}>
          <button
            type="button"
            class="swd-cal-undated-label"
            title={folded ? "Show them" : "Fold them"}
            aria-expanded={!folded}
            onClick={pressed(() => void (state.undatedFolded.value = !folded))}
          >
            {`No ${spans.start.label} · ${undated.length}`}
          </button>
          {folded ? null : (
            <div class="swd-cal-undated-items" data-group="undated">
              {limited("undated", undated, (item) => entry(item, `undated\u0000${item.key}`))}
            </div>
          )}
        </div>
      ) : null}
      <div class="swd-cal-box">
        <div class="swd-cal-weekdays" aria-hidden="true">
          {weeks[0]!.map((day) => (
            <span key={day}>{names.format(utc(day))}</span>
          ))}
        </div>
        <div class="swd-cal-grid" role="list" aria-label={title}>
          {weeks.map((week) => {
            const segments = weekSegments(week, segmentsOf);
            const lanes = segments.reduce((most, one) => Math.max(most, one.lane + 1), 0);
            // (Opened: as many more as +N more was pressed for, all of them where one more would be shown rather than +1 more)
            const asked = lanes <= SHOWN_LANES + 1 ? lanes : (open.get(week[0]!) ?? SHOWN_LANES);
            const shownLanes = asked >= lanes - 1 ? lanes : asked;
            // (A week of one lane more than shown shows it all, opened by nothing: no Show fewer)
            const opening = lanes > SHOWN_LANES + 1 && shownLanes > SHOWN_LANES;
            const hiding = shownLanes < lanes;
            // The rows: the days' heads, the lanes shown, +N more and Show fewer where some are hidden or shown more, the room left
            const tail = (hiding ? 1 : 0) + (opening ? 1 : 0);
            // (A drop on a day of the week: on its cell, or on a bar over it: the day under the pointer)
            const dayAt = (event: DragEvent) => {
              const cell = (event.target as Element).closest<HTMLElement>(".swd-cal-day");
              if (cell?.dataset.day) return cell.dataset.day;
              const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
              if (rect.width <= 0) return undefined;
              return week[Math.min(6, Math.max(0, Math.floor(((event.clientX - rect.left) / rect.width) * 7)))];
            };
            return (
              <div
                key={week[0]!}
                class="swd-cal-week" data-testid="swd-cal-week"
                data-week={week[0]!}
                // (No lane: the heads and the room alone; a repeat of none is no template at all)
                style={{ gridTemplateRows: `var(--swd-cal-head, 28px)${shownLanes + tail > 0 ? ` repeat(${shownLanes + tail}, auto)` : ""} 1fr` }}
                {...dropOn((day) => day, dayAt)}
              >
                {week.map((day, at) => {
                  const count = segments.filter((one) => one.from <= at && one.to >= at).length;
                  const weekend = [0, 6].includes(utc(day).getUTCDay());
                  return (
                    // biome-ignore lint/a11y/useKeyWithClickEvents: a press anywhere on the day picks it, as on its date, which the keys pick it by
                    <div
                      key={day}
                      class={`swd-cal-day${inMonth(day, month) ? "" : " swd-cal-other"}${day === now ? " swd-cal-now" : ""}${weekend ? " swd-cal-weekend" : ""}${day === chosen ? " swd-cal-picked" : ""}${marks.over === day ? " swd-drop" : ""}`} data-testid="swd-cal-day"
                      aria-current={day === now ? "date" : undefined}
                      role="listitem"
                      data-day={day}
                      aria-label={`${long.format(utc(day))}${count ? `, ${count} ${count === 1 ? "item" : "items"}` : ""}`}
                      style={{ gridColumn: String(at + 1) }}
                      // (Pressed beside its items and buttons: the day picked, its items listed under the month)
                      onClick={(event) => {
                        if ((event.target as Element).closest("button, [role='button']")) return;
                        choose(day);
                      }}
                    >
                      <div class="swd-cal-day-head">
                        {/* Its date picks it by the keys (one stop of Tab, the day picked): Enter or Space, the arrows another day (a
                            week up or down), in another month too */}
                        <span
                          class="swd-cal-date"
                          role="button"
                          tabIndex={day === chosen ? 0 : -1}
                          aria-pressed={day === chosen}
                          onClick={() => choose(day)}
                          onKeyDown={(event) => {
                            const by = event.ctrlKey || event.metaKey || event.altKey ? undefined : DAY_KEYS[event.key];
                            if (by === undefined) return;
                            event.preventDefault();
                            if (by === 0) return choose(day);
                            const to = addDays(day, by);
                            if (!inMonth(to, month)) go(monthOfDay(to));
                            pick(to);
                            afterDrawn(() => root.current?.querySelector<HTMLElement>(`[data-day="${to}"] .swd-cal-date`)?.focus());
                          }}
                        >
                          {String(Number(day.slice(8)))}
                        </span>
                        {spans.movable ? (
                          <button type="button" class="swd-cal-add" data-testid="swd-cal-add" title={`Add an item on ${long.format(utc(day))}`} aria-label={`Add an item on ${long.format(utc(day))}`} onClick={pressed(() => add(day))}>
                            +
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
                {segments
                  .filter((segment) => segment.lane < shownLanes)
                  .map((segment) =>
                    entry(byKey.get(segment.key)!, `${week[0]!}\u0000${segment.key}`, {
                      part: { starts: segment.starts, ends: segment.ends, from: week[segment.from]!, days: segment.to - segment.from + 1 },
                      style: { gridColumn: `${segment.from + 1} / ${segment.to + 2}`, gridRow: String(segment.lane + 2) },
                    }),
                  )}
                {/* Under each day hiding some: +N more (the week opened by as many lanes more); opened, Show fewer over the whole
                    week (not under a day: its own row, where a day of +N more may leave no room) */}
                {hiding
                  ? week.map((day, at) => {
                      const hidden = segments.filter((one) => one.lane >= shownLanes && one.from <= at && one.to >= at).length;
                      if (!hidden) return null;
                      return (
                        <button
                          key={`\u0000more${day}`}
                          type="button"
                          class="swd-cal-more"
                          title="Show more of this week's items"
                          style={{ gridColumn: String(at + 1), gridRow: String(shownLanes + 2) }}
                          onClick={pressed(() => {
                            openAt(week[0]!, shownLanes + (shownLanes === SHOWN_LANES ? MORE_LANES - SHOWN_LANES : MORE_LANES));
                          })}
                        >
                          {`+${hidden} more`}
                        </button>
                      );
                    })
                  : null}
                {opening ? (
                  <button
                    key={"\u0000fewer"}
                    type="button"
                    class="swd-cal-more swd-cal-fewer"
                    style={{ gridColumn: "1 / -1", gridRow: String(shownLanes + 2 + (hiding ? 1 : 0)) }}
                    onClick={pressed(() => {
                      openAt(week[0]!, undefined);
                    })}
                  >
                    Show fewer
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
      {/* The day picked: its items whole (those lasting over it too, their days said), its + (where the place is narrow, how
          they are reached); dropped on it, an item without a start given that day, one lasting over it already moved by nothing */}
      <div
        class={`swd-cal-agenda${marks.over === "agenda" ? " swd-drop" : ""}`} data-testid="swd-cal-agenda"
        role="group"
        aria-label={long.format(utc(chosen))}
        data-group={`day:${chosen}`}
        {...dropOn(
          () => "agenda",
          () => chosen,
          () => {
            const span = drag.current.item && spans.spanOf(drag.current.item);
            if (!span || span.start > chosen || span.end < chosen) return false;
            drag.current = { ...drag.current, item: undefined };
            return true;
          },
        )}
      >
        <div class="swd-cal-agenda-head">
          <span class="swd-cal-agenda-day">{long.format(utc(chosen))}</span>
          {spans.movable ? (
            <button type="button" class="swd-cal-agenda-add" title={`Add an item on ${long.format(utc(chosen))}`} onClick={pressed(() => add(chosen))}>
              + New
            </button>
          ) : null}
        </div>
        {onChosen.length ? limited(`day:${chosen}`, onChosen, (item) => entry(item, `day\u0000${item.key}`, { days: true })) : <p class="swd-cal-agenda-none">Nothing on this day</p>}
      </div>
    </div>
  );
}

/** A press of a button: its default prevented (as the place's el() buttons), then `run` */
const pressed = (run: () => void) => (event: MouseEvent) => {
  event.preventDefault();
  run();
};

/** Where an entry is a week's bar: whether it starts and ends in that week, its first day there, how many days there */
type Part = { readonly starts: boolean; readonly ends: boolean; readonly from: Day; readonly days: number };

type EntryProps = {
  readonly host: ViewHost;
  readonly spans: SpanSource;
  readonly item: Item;
  readonly span: ItemSpan | undefined;
  // Its place among the entries (a week's, the list without a start, the day picked's): its drag's mark
  readonly place: string;
  readonly part: Part | undefined;
  // Its days said after its name (the day picked's list: one lasting more than that day)
  readonly days: boolean | undefined;
  readonly style: Readonly<Record<string, string>> | undefined;
  readonly shown: readonly Property[];
  readonly look: string;
  readonly dragged: boolean;
  readonly dragging: Dragging;
};

/**
 * An item: its time (where its start is shown) and its name; pressed, opened; dragged by its body, moved; by its handles,
 * its ends. Drawn anew only where its item or what it is drawn from changed
 */
const Entry = memo(function Entry({ host, spans, item, span, place, part, days, style, shown, dragged, dragging }: EntryProps) {
  const box = useRef<HTMLDivElement>(null);
  const unread = spans.unread(item);
  const showsStart = !part || part.starts;
  const time = showsStart ? span?.time?.slice(0, 5) : undefined;
  const about = span ? lasting(span) : "";
  const title = unread
    ? `${item.name}: its ${spans.start.label} "${String(item.values[spans.start.key])}" reads as no day; open it to set one`
    : `${item.name}${about ? ` (${about})` : ""}: open${spans.movable ? ", or drag it to another day" : ""}`;
  const movable = spans.movable && !unread;
  // Its ends' handles: where it starts and ends in this week, its length changed by them
  const handled = !!part && !!span && spans.resizable && !unread && !spans.endUnread(item);
  const handle = (which: "start" | "end") => (
    <span
      class={`swd-cal-handle swd-cal-handle-${which}`}
      data-testid={`swd-cal-handle-${which}`}
      title={which === "start" ? `Drag to change its ${spans.start.label}` : `Drag to change its ${spans.end!.label}`}
      draggable={true}
      aria-hidden="true"
      onDragStart={(event) => dragging.start(item, place, which, undefined, event)}
      onClick={(event) => event.stopPropagation()}
    />
  );
  return (
    // (An element any browser drags: Firefox drags no button; a button still to the keys and to a screen reader)
    <div
      ref={box}
      class={`swd-cal-item${unread || span?.problem ? " swd-invalid" : ""}${part && !part.starts ? " swd-cal-before" : ""}${part && !part.ends ? " swd-cal-after" : ""}${dragged ? " swd-cal-dragged" : ""}`} data-testid="swd-cal-item"
      title={title}
      role="button"
      tabIndex={0}
      aria-label={`${item.name}, ${span ? lasting(span) || longDay().format(utc(span.start)) : `no ${spans.start.label}`}`}
      // (Its color's and its place's styles joined)
      {...host.itemProps(item, style ? { style } : undefined)}
      draggable={movable ? true : undefined}
      onClick={(event) => {
        event.preventDefault();
        void host.open(item);
      }}
      onKeyDown={(event) => {
        if (event.target !== box.current || (event.key !== "Enter" && event.key !== " ")) return;
        event.preventDefault();
        void host.open(item);
      }}
      onDragStart={
        movable
          ? (event) => {
              // (Its handles' own drags: theirs)
              if (event.target !== box.current) return;
              // (The day it is taken by: dropped on another, it moves by as many days; in a week's bar, the day under the pointer)
              let grab = span?.start;
              if (part && span && box.current) {
                const rect = box.current.getBoundingClientRect();
                const at = rect.width > 0 ? Math.min(part.days - 1, Math.max(0, Math.floor(((event.clientX - rect.left) / rect.width) * part.days))) : 0;
                grab = addDays(part.from, at);
              }
              dragging.start(item, place, "move", grab, event);
            }
          : undefined
      }
      onDragEnd={() => dragging.end()}
    >
      {handled && part.starts ? handle("start") : null}
      {/* (A space between its time and its name, not a margin: else the two are one word to the lines, broken inside) */}
      <span class="swd-cal-text">
        {host.icon(item)}
        {time ? (
          <>
            <span class="swd-cal-time">{time}</span>
            {" "}
          </>
        ) : null}
        <span class="swd-cal-name" data-testid="swd-cal-name">{item.name}</span>
        {days && span && span.start !== span.end ? <span class="swd-cal-days">{` ${shortDay().format(utc(span.start))} – ${shortDay().format(utc(span.end))}`}</span> : null}
      </span>
      {/* The properties it shows (Visible properties in ⋯, none by default), a line each under the name, those with a value */}
      {shown.map((property) =>
        fieldShown(host, item, property) ? (
          // (Read, not used: the item opens itself, a button; a link in it no control inside that button, `inert`)
          <span key={property.key} class="swd-cal-value" title={property.label} data-key={property.key} inert={true}>
            {Field({ host, item, property })}
          </span>
        ) : null,
      )}
      {handled && part.ends ? handle("end") : null}
    </div>
  );
}, (a, b) => a.look === b.look && a.dragged === b.dragged && JSON.stringify([a.part, a.span, a.style, a.days]) === JSON.stringify([b.part, b.span, b.style, b.days]) && a.item === b.item);

export const CALENDAR_VIEW: ViewDefinition = {
  name: "calendar",
  label: "Calendar",
  icon: ICON,
  settings: [{ key: "weekStart", label: "Week starts on", hint: "The first day of a calendar's weeks", control: "choice", choices: ["Monday", "Sunday"], default: "Monday" }],
  // (Its days are its layout: never grouped)
  groupBy: false,
  // (Its Start and End by a property's key: followed as the key changes)
  propertyMeta: SPAN_META,
  // (Its properties under the name, a line each: none until shown, the room small)
  properties: { hiddenByDefault: true },
  menu: (host, menu) => spanMenu(host, menu, ICON),
  component: Calendar,
};
