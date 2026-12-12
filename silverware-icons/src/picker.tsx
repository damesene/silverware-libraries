// The picker of icons (docs/silverware-icons.md, *The picker*), for any plugin (the toolbar's own icons and its Emoji
// action, a database item's icon): a tab per set (the one used last open), the set's groups as a filter (a row of
// their icons, or a dropdown of their names where there are more than ROW_GROUPS), a search by label, keywords and
// groups, the set's icons (those used last first), the keys (↓ into the icons, arrows, Enter). It fills an element the caller
// gives and tells it the value picked, as it is written (an emoji's character, `lucide:house`); what is done with it
// is the caller's. Its markup and look are its own (`swi-`, its style page), the same wherever it opens. Drawn by Preact
// once, from its state (`PickerModel`, signals the view reads: a change drawn by itself). Its list is drawn in view alone
// (docs/archive/silverware-icons-picker-speed.md): the sections' titles and the icons' rows one list of rows of a fixed height
// each (a title's as the page draws it, measured; an icon's 36 px), as many icons a row as the list's width holds
// (followed by a ResizeObserver), only the rows in view and a few round them drawn, each keyed; the keys move by the
// index (the row and the column computed), the current icon scrolled into view by its row before it is named; an icon's
// markup made once and kept.
import { batch, computed, signal } from "@preact/signals";
import { Component, type ComponentChildren, h, render, type VNode } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import type { PickOptions } from "../../shared/icons.tsx";
import { findByWords } from "../../shared/search.ts";
import type { Drawing } from "./draw.ts";
import type { Registry, SetInfo } from "./registry.ts";
import type { SearchData, SearchIcon } from "./set.ts";
import { afterDrawn } from "../../shared/afterdrawn.ts";
import { arrowStep, composing } from "../../shared/keys.ts";

// Up to this many groups a row of their icons; more, a dropdown of their names (emoji: 9, Lucide: 43)
export const ROW_GROUPS = 10;
const RECENT_MAX = 24;
const RECENT_KEY = "silverware.icons.recent";
const SET_KEY = "silverware.icons.lastSet";
// old-form: icons-recent-emoji (docs/silverware-migrations.md)
// The emoji pickers' lists of before (the toolbar's and the database's), read once into RECENT_KEY
const OLD_RECENT_KEYS = ["silverware.toolbar.recentEmoji", "silverware.database.recentEmoji"];
// Each picker's own prefix of its items' ids (two open at once: `aria-activedescendant` names one)
let pickers = 0;

/** An icon shown: its value as written, its label, its place in the list and its id */
type Shown = { readonly value: string; readonly title: string; readonly index: number; readonly id: string };

/** A section of the list: its title, its icons */
type Section = { readonly title: string; readonly items: readonly Shown[] };

/** A row of the list: a section's title, or a row of its icons, at `top` (px) from the rows' top */
type Row = { readonly key: string; readonly top: number; readonly title?: string; readonly items?: readonly Shown[] };

// An icon's row's height (the style page's `.swi-item`), and an icon's least width there (its grid's columns)
const ROW_PX = 36;
const ICON_PX = 36;
// A title's height before one is measured (the style page's: 8 + 4 px round a line of 11 px)
const TITLE_PX = 26;
// Rows drawn beyond those in view, above and below
const AROUND = 4;
// Where the list is not laid out (no width: a picker filled before it is shown, a test's document): as the style
// page's list is at most (`max-height`), and as many icons a row as a panel of 360 px holds
const UNLAID = { width: 8 * ICON_PX, height: 280 };

/** What the list shows: its sections (a title, its icons) or a line saying why it shows none */
type Listed = { readonly sections: readonly Section[] } | { readonly none: string };

/** The caller's markup (an icon of its own: the search's) as Preact's nodes, its elements and attributes as written */
function nodesOf(markup: string): ComponentChildren {
  const holder = new DOMParser().parseFromString(`<body>${markup}`, "text/html").body;
  const of = (node: Node): ComponentChildren => {
    if (node.nodeType === 3) return node.textContent;
    if (node.nodeType !== 1) return null;
    const element = node as Element;
    const props: Record<string, string> = {};
    for (const attribute of element.attributes) props[attribute.name] = attribute.value;
    return h(element.localName, props, ...[...element.childNodes].map(of));
  };
  return [...holder.childNodes].map(of);
}

type ItemProps = { readonly item: Shown; readonly markup: string; readonly current: boolean; readonly picked: (value: string) => void; readonly entered: () => void };

/** An icon's button, drawn again only where it changed (a set's thousands, the current one moving among them) */
class Item extends Component<ItemProps> {
  override shouldComponentUpdate(next: ItemProps): boolean {
    const now = this.props;
    return next.current !== now.current || next.item !== now.item || next.markup !== now.markup;
  }

  override render({ item, markup, current, picked, entered }: ItemProps): VNode {
    return (
      <button
        class={current ? "swi-item swi-current" : "swi-item"} data-testid="swi-item"
        type="button"
        title={item.title}
        id={item.id}
        data-swi-value={item.value}
        role="option"
        aria-selected={current}
        aria-label={item.title}
        dangerouslySetInnerHTML={{ __html: markup }}
        onClick={() => picked(item.value)}
        onMouseEnter={entered}
      />
    );
  }
}

/** The list's box as last measured: its content's width, the height it shows, its padding above the rows */
type Box = { readonly width: number; readonly height: number; readonly top: number };

/** The rows of the sections listed, as many icons a row as `columns`, a title `title` px high; their height in all */
function layOut(listed: Listed, columns: number, title: number): { readonly rows: readonly Row[]; readonly height: number } {
  const rows: Row[] = [];
  let top = 0;
  if (!("none" in listed)) {
    listed.sections.forEach((one, s) => {
      rows.push({ key: `title-${s}`, top, title: one.title });
      top += title;
      for (let at = 0; at < one.items.length; at += columns) {
        rows.push({ key: `row-${s}-${at / columns}`, top, items: one.items.slice(at, at + columns) });
        top += ROW_PX;
      }
    });
  }
  return { rows, height: top };
}

/**
 * The picker's state and what changes it (docs/silverware-preact.md, *State in an island*): signals the view reads,
 * so what a key, a tab or a set loaded changes is drawn by itself; the layout of the list and the rows in view computed
 * from what is listed and the list's box as measured
 */
export class PickerModel {
  readonly prefix = `swi-${++pickers}-item`;
  readonly sets: readonly SetInfo[];
  readonly searchIcon: ComponentChildren;
  readonly set = signal<SetInfo | undefined>(undefined);
  readonly data = signal<SearchData | undefined>(undefined);
  readonly only = signal<string | undefined>(undefined);
  readonly query = signal("");
  /** What is listed, and its icons in their order (the keys move by their index) */
  readonly listing = signal<{ readonly listed: Listed; readonly shown: readonly Shown[] }>({ listed: { none: "" }, shown: [] });
  readonly current = signal(-1);
  /** The icon the field names as its own (none named yet: none) */
  readonly active = signal<string | undefined>(undefined);
  /** The groups' row hidden (as it was: kept from one set to the next until its groups say) */
  readonly groupsHidden = signal(false);
  readonly box = signal<Box>({ ...UNLAID, top: 0 });
  /** A title's height as the page draws it, measured once one is drawn (none yet: 0) */
  readonly titlePx = signal(0);
  /** The list's scroll */
  readonly scrollTop = signal(0);
  /** What the current icon's name says */
  readonly name = computed(() => this.listing.value.shown[this.current.value]?.title ?? "");
  /** The groups' filter: a dropdown of their names where they are many, else a row of their icons (All first) */
  readonly dropdown = computed(() => (this.data.value?.groups.length ?? 0) > ROW_GROUPS);
  readonly groupsRow = computed(() => {
    const data = this.data.value;
    if (!data || this.dropdown.value) return undefined;
    return [{ id: undefined, label: "All", markup: undefined }, ...data.groups.map((group) => ({ id: group.id as string | undefined, label: group.label, markup: this.drawing.markup(group.icon, "swi-group") as string | undefined }))];
  });
  readonly columns = computed(() => Math.max(1, Math.floor(this.box.value.width / ICON_PX)));
  readonly layout = computed(() => layOut(this.listing.value.listed, this.columns.value, this.titlePx.value || TITLE_PX));
  /** The rows in view at the list's scroll, and a few round them (the same object while they are the same rows) */
  readonly drawn = computed(() => {
    const { rows, height } = this.layout.value;
    const scrolled = this.scrollTop.value - this.box.value.top;
    const seen = this.box.value.height;
    let from = rows.findIndex((row, i) => (rows[i + 1]?.top ?? height) > scrolled);
    if (from < 0) from = rows.length;
    let to = from;
    while (to < rows.length && rows[to]!.top < scrolled + seen) to++;
    const now = { from: Math.max(0, from - AROUND), to: Math.min(rows.length, to + AROUND) };
    if (this.lastDrawn?.from === now.from && this.lastDrawn.to === now.to) return this.lastDrawn;
    return (this.lastDrawn = now);
  });
  private lastDrawn: { readonly from: number; readonly to: number } | undefined;
  // Left and right the field's (its text edited) until ↓ goes into the icons, and again once it is typed in
  private inGrid = false;
  private open = true;
  list: HTMLElement | undefined;
  input: HTMLInputElement | undefined;
  // Each icon's markup, made once (by its value: a set's name in it) and kept while the picker is open
  private readonly markups = new Map<string, string>();
  // The list's box followed as it changes (the panel narrowed or grown, the picker shown)
  private readonly resized: { observe(target: Element): void; disconnect(): void };

  constructor(
    private readonly registry: Registry,
    private readonly drawing: Drawing,
    private readonly win: Window & typeof globalThis,
    private readonly options: PickOptions,
  ) {
    this.sets = registry.sets().filter((set) => !options.sets || options.sets.includes(set.name));
    this.searchIcon = options.searchIcon ? nodesOf(options.searchIcon) : null;
    this.resized = new (win.ResizeObserver ?? class {
      observe() {}
      disconnect() {}
    })(() => {
      if (this.open) this.measure();
    });
    const last = readSet(win);
    const first = this.sets.find((one) => one.name === last) ?? this.sets[0];
    if (first) this.show(first);
    else this.listing.value = { listed: { none: "No icons" }, shown: [] };
  }

  /** Its list drawn: followed as its box changes (one function, its ref: not told again at each drawing) */
  readonly listed = (list: HTMLElement | null): void => {
    if (list === (this.list ?? null)) return;
    this.list = list ?? undefined;
    if (list && this.open) this.resized.observe(list);
  };

  /** Ended: nothing loaded late shown, the box no more followed */
  end(): void {
    this.open = false;
    this.resized.disconnect();
  }

  markupOf(value: string): string {
    let markup = this.markups.get(value);
    if (markup === undefined) this.markups.set(value, (markup = this.drawing.markup(value, "swi-item")));
    return markup;
  }

  readonly pick = (value: string) => {
    keepRecent(this.win, value);
    this.options.picked(value);
  };

  /** The list's box as laid out now (where it is not laid out, as it would be): the rows laid out by it, those in view drawn */
  measure(): void {
    const list = this.list;
    const now = this.box.peek();
    let next: Box;
    if (!list?.clientWidth) next = { ...UNLAID, top: now.top };
    else {
      const style = list.ownerDocument.defaultView?.getComputedStyle(list);
      const sides = (parseFloat(style?.paddingLeft ?? "") || 0) + (parseFloat(style?.paddingRight ?? "") || 0);
      next = { width: list.clientWidth - sides, height: list.clientHeight, top: parseFloat(style?.paddingTop ?? "") || 0 };
    }
    if (next.width !== now.width || next.height !== now.height || next.top !== now.top) this.box.value = next;
  }

  /** The list scrolled (by the user, or by this) */
  scrolled(): void {
    if (this.list) this.scrollTop.value = this.list.scrollTop;
  }

  private scrollTo(top: number): void {
    if (!this.list) return;
    this.list.scrollTop = top;
    this.scrolled();
  }

  /** An icon's row scrolled into the list's view where it is out of it, as the nearest edge has it */
  reveal(i: number): void {
    const row = this.layout.peek().rows.find((one) => one.items?.some((item) => item.index === i));
    const list = this.list;
    if (!row || !list) return;
    const top = this.box.peek().top + row.top;
    const seen = this.box.peek().height;
    if (top < list.scrollTop) this.scrollTo(top);
    else if (top + ROW_PX > list.scrollTop + seen) this.scrollTo(top + ROW_PX - seen);
  }

  readonly setCurrent = (i: number, scroll = true) => {
    const shown = this.listing.peek().shown;
    const current = Math.max(0, Math.min(i, shown.length - 1));
    this.current.value = current;
    const item = shown[current];
    if (!item) return;
    // (Its row in view first, so the field names an icon drawn; not as the pointer goes over it: the list would move under it)
    if (scroll) this.reveal(current);
    this.active.value = item.id;
  };

  /** What is listed anew, from the set's data, the group picked and the search; the first icon current */
  private relist(): void {
    const data = this.data.peek();
    const set = this.set.peek();
    const query = this.query.peek();
    const shown: Shown[] = [];
    const valueOf = (icon: SearchIcon) => (set?.kind === "svg" ? `${set.name}:${icon[0]}` : icon[0]);
    const section = (title: string, icons: readonly SearchIcon[]): Section => ({
      title,
      items: icons.map((icon) => {
        const item = { value: valueOf(icon), title: icon[1], index: shown.length, id: `${this.prefix}-${shown.length}` };
        shown.push(item);
        return item;
      }),
    });
    if (!data) {
      this.current.value = -1;
      return;
    }
    let listed: Listed;
    const group = data.groups.find((one) => one.id === this.only.peek());
    const icons = group ? data.icons.filter((icon) => icon[3].includes(group.id)) : data.icons;
    if (query.trim()) {
      const groupLabels = new Map(data.groups.map((one) => [one.id, one.label]));
      const found = findByWords(icons, query, (icon) => `${icon[1]} ${icon[2]} ${icon[3].map((id) => groupLabels.get(id) ?? "").join(" ")}`, (icon) => icon[1]);
      listed = found.length ? { sections: [section(group ? `Found in ${group.label}` : "Found", found)] } : { none: "Nothing found" };
    } else if (group) listed = { sections: [section(group.label, icons)] };
    else {
      const byValue = new Map(data.icons.map((icon) => [valueOf(icon), icon]));
      const recent = readRecent(this.win)
        .map((value) => byValue.get(value))
        .filter((icon): icon is SearchIcon => !!icon);
      const sections = recent.length ? [section("Used last", recent)] : [];
      // A set of characters by its groups, as its data orders them (an emoji in one), those in none after them; an SVG
      // set's in one grid by name (an icon in several groups shown once)
      const ids = new Set(data.groups.map((one) => one.id));
      const loose = data.icons.filter((icon) => !ids.has(icon[3][0] ?? ""));
      if (set?.kind === "text") {
        for (const one of data.groups) sections.push(section(one.label, data.icons.filter((icon) => icon[3][0] === one.id)));
        if (loose.length) sections.push(section(data.groups.length ? "Other" : set.label, loose));
      } else sections.push(section(set?.label ?? "", data.icons));
      listed = { sections };
    }
    batch(() => {
      this.listing.value = { listed, shown };
      this.current.value = -1;
      this.scrollTo(0);
      this.setCurrent(0);
    });
  }

  readonly pickGroup = (id: string | undefined) => {
    this.only.value = id;
    this.inGrid = false;
    this.relist();
  };

  readonly typed = (query: string) => {
    this.query.value = query;
    this.inGrid = false;
    this.relist();
  };

  /** A set shown: its tab marked, its data loaded (its drawing too, for an SVG set), its filter and icons */
  readonly show = (next: SetInfo) => {
    batch(() => {
      this.set.value = next;
      this.data.value = undefined;
      keepSet(this.win, next.name);
      this.query.value = "";
      this.listing.value = { listed: { none: "Loading…" }, shown: [] };
    });
    void Promise.all([this.registry.searchLoaded(next.name), this.registry.drawLoaded(next.name)]).then(([loaded]) => {
      if (!this.open || this.set.peek() !== next) return;
      if (!loaded) {
        this.listing.value = { listed: { none: `${next.label} could not be loaded` }, shown: [] };
        return;
      }
      batch(() => {
        this.data.value = loaded;
        this.only.value = undefined;
        this.groupsHidden.value = loaded.groups.length > ROW_GROUPS || !loaded.groups.length;
        this.relist();
      });
      // (Told once its icons are drawn: what it lies in is placed by its height)
      afterDrawn(() => {
        if (this.open && this.set.peek() === next) this.options.shown?.();
      });
    });
  };

  /** How many icons a row has, of the section the current one is in (fewer than a row: as many as it has) */
  private across(): number {
    const listed = this.listing.peek().listed;
    if ("none" in listed) return 1;
    const current = this.current.peek();
    const columns = this.columns.peek();
    const one = listed.sections.find((section) => section.items.some((item) => item.index === current));
    return Math.max(1, Math.min(columns, one?.items.length ?? columns));
  }

  readonly keyDown = (e: KeyboardEvent) => {
    // (An input method composing: its keys)
    if (composing(e)) return;
    const shown = this.listing.peek().shown;
    const sideways = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    const down = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!shown.length || (sideways && !this.inGrid && this.query.peek())) {
      if (e.key !== "Enter") return;
    }
    const current = this.current.peek();
    if (down || sideways) {
      e.preventDefault();
      if (down > 0) this.inGrid = true;
      this.setCurrent(current + (down ? down * this.across() : sideways));
    } else if (e.key === "Enter") {
      e.preventDefault();
      // (Its button where it is drawn, as a click; scrolled out of view by the wheel meanwhile, or not drawn yet, picked all the same)
      const item = shown[current];
      const button = item ? this.list?.querySelector<HTMLElement>(`[id="${item.id}"]`) : undefined;
      if (button) button.click();
      else if (item) this.pick(item.value);
    }
  };
}

// A press on a tab, a group or an icon keeps the search's focus (the keyboard stays on a phone)
const keepFocus = (e: MouseEvent) => e.preventDefault();

/** The picker as its state is now; its list's box measured after each drawing that may have changed it */
export function PickerView({ model }: { readonly model: PickerModel }) {
  const set = model.set.value;
  const data = model.data.value;
  const { listed } = model.listing.value;
  const { rows, height } = model.layout.value;
  const drawn = model.drawn.value;
  const current = model.current.value;
  const groupsRow = model.groupsRow.value;
  const only = model.only.value;
  const label = set?.label.toLowerCase();
  const total = "none" in listed ? -1 : height;
  // (A title's height and the layout as last drawn: a change of either brings the current icon back into view)
  const laid = useRef<{ columns: number; title: number } | undefined>(undefined);
  // The input focused as the picker is first drawn
  useLayoutEffect(() => model.input?.focus({ preventScroll: true }), []);
  // The list is as tall as its rows, up to its max-height: where their height changed, its box is read again now (no
  // observer tells of a box back at its size of before by the next frame: a set's data already loaded is drawn in the
  // same task as its tab is pressed); a title's height measured once one is drawn in a list laid out
  useLayoutEffect(() => model.measure(), [total]);
  useLayoutEffect(() => {
    const list = model.list;
    if (!list?.clientWidth) return;
    if (!model.titlePx.peek()) {
      // (Its height unrounded: rounded, each section further down would stand a little further off)
      const measured = list.querySelector<HTMLElement>(".swi-section")?.getBoundingClientRect().height;
      if (measured) model.titlePx.value = measured;
    }
    // Laid out again (another width, a title measured): the current icon brought into view once the rows' new height is
    // drawn (a scroll past the old end would be cut short)
    const now = { columns: model.columns.peek(), title: model.titlePx.peek() || TITLE_PX };
    const before = laid.current;
    laid.current = now;
    if (before && (before.columns !== now.columns || before.title !== now.title)) model.reveal(model.current.peek());
  });
  return (
    <div class="swi-picker" data-testid="swi-picker">
      {model.sets.length > 1 ? (
        <div class="swi-sets" role="tablist" onMouseDown={keepFocus}>
          {model.sets.map((one) => (
            <button
              key={one.name}
              class="swi-set"
              type="button"
              data-swi-set={one.name}
              role="tab"
              aria-selected={set ? set === one : undefined}
              onClick={() => {
                if (model.set.peek() !== one) model.show(one);
                model.input?.focus({ preventScroll: true });
              }}
            >
              {one.label}
            </button>
          ))}
        </div>
      ) : null}
      <div class="swi-groups" role="radiogroup" aria-label="Groups" hidden={model.groupsHidden.value} onMouseDown={keepFocus}>
        {groupsRow
          ? groupsRow.map((tab, i) => (
              <button
                key={tab.id ?? ""}
                class="swi-group"
                type="button"
                title={tab.label}
                role="radio"
                aria-label={tab.label}
                aria-checked={tab.id === only}
                // (One stop of Tab, the group checked (the first where none is); the arrows another, as a radio group's)
                tabIndex={tab.id === only || (i === 0 && !groupsRow.some((one) => one.id === only)) ? 0 : -1}
                dangerouslySetInnerHTML={tab.markup ? { __html: tab.markup } : undefined}
                onClick={() => model.pickGroup(tab.id)}
                onKeyDown={(event) => {
                  const step = arrowStep(event.key);
                  if (!step) return;
                  event.preventDefault();
                  const at = (i + step + groupsRow.length) % groupsRow.length;
                  (event.currentTarget.parentElement?.children[at] as HTMLElement | undefined)?.focus();
                  model.pickGroup(groupsRow[at]!.id);
                }}
              >
                {tab.markup ? undefined : tab.label}
              </button>
            ))
          : null}
      </div>
      {/* The search row: the field (with the caller's icon) and, beside it, a dropdown of the groups where they are many */}
      <div class="swi-search">
        <label class="swi-search-label">
          {model.searchIcon}
          <input
            ref={(element) => void (model.input = element ?? undefined)}
            class="swi-field"
            data-testid="swi-field"
            type="text"
            autocomplete="off"
            spellcheck={false}
            placeholder={label === undefined ? undefined : `Search ${label}`}
            aria-label={label === undefined ? undefined : `Search ${label}`}
            aria-activedescendant={model.active.value}
            value={model.query.value}
            onInput={(event) => model.typed(event.currentTarget.value)}
            onKeyDown={model.keyDown}
          />
        </label>
        {model.dropdown.value && data ? (
          <select class="swi-group-select" aria-label="Group" value={only ?? ""} onChange={(event) => model.pickGroup(event.currentTarget.value || undefined)}>
            <option value="">All</option>
            {data.groups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.label}
              </option>
            ))}
          </select>
        ) : null}
      </div>
      <div ref={model.listed} class="swi-list" role="listbox" onMouseDown={keepFocus} onScroll={() => model.scrolled()}>
        {"none" in listed ? (
          listed.none ? (
            <div class="swi-none" data-testid="swi-none">
              {listed.none}
            </div>
          ) : null
        ) : (
          <div class="swi-rows" data-testid="swi-rows" style={`height: ${height}px`}>
            {rows.slice(drawn.from, drawn.to).map((row) =>
              row.items ? (
                <div key={row.key} class="swi-grid" data-testid="swi-grid" style={`top: ${row.top}px`}>
                  {row.items.map((item) => (
                    <Item key={item.value} item={item} markup={model.markupOf(item.value)} current={item.index === current} picked={model.pick} entered={() => model.setCurrent(item.index, false)} />
                  ))}
                </div>
              ) : (
                <div key={row.key} class="swi-section" data-testid="swi-section" style={`top: ${row.top}px`}>
                  {row.title}
                </div>
              ),
            )}
          </div>
        )}
      </div>
      <div class="swi-name" data-testid="swi-name">
        {model.name.value}
      </div>
    </div>
  );
}

/** The picker in `into` (its children replaced), its search focused; the function given back ends it */
export function picker(registry: Registry, drawing: Drawing, into: HTMLElement, options: PickOptions): () => void {
  const model = new PickerModel(registry, drawing, into.ownerDocument.defaultView!, options);
  // (A picker drawn there before, by Preact or not: gone, so Preact draws this one anew rather than as a change of it)
  render(null, into);
  into.replaceChildren();
  // (Drawn once: what changes is drawn by the state the view reads)
  render(<PickerView model={model} />, into);
  return () => model.end();
}

/** Those used last, of every set (the emoji pickers' lists of before read in once, then removed) */
function readRecent(win: Window): string[] {
  try {
    const storage = win.localStorage;
    if (storage.getItem(RECENT_KEY) === null) {
      const old = OLD_RECENT_KEYS.flatMap((key) => listOf(storage.getItem(key)));
      storage.setItem(RECENT_KEY, JSON.stringify([...new Set(old)].slice(0, RECENT_MAX)));
      for (const key of OLD_RECENT_KEYS) storage.removeItem(key);
    }
    return listOf(storage.getItem(RECENT_KEY));
  } catch {
    // (No storage: a private window)
    return [];
  }
}

function keepRecent(win: Window, value: string): void {
  try {
    win.localStorage.setItem(RECENT_KEY, JSON.stringify([value, ...readRecent(win).filter((one) => one !== value)].slice(0, RECENT_MAX)));
  } catch {
    // (No storage)
  }
}

function readSet(win: Window): string | undefined {
  try {
    return win.localStorage.getItem(SET_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

function keepSet(win: Window, name: string): void {
  try {
    win.localStorage.setItem(SET_KEY, name);
  } catch {
    // (No storage)
  }
}

function listOf(text: string | null): string[] {
  try {
    const value: unknown = JSON.parse(text ?? "[]");
    return Array.isArray(value) ? value.filter((one): one is string => typeof one === "string") : [];
  } catch {
    return [];
  }
}
