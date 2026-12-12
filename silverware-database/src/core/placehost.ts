// The host a place makes for each drawing of a view (core/place.ts): what the view reads of the database as listed by
// its state (filter, sort, groups, visible properties, Color by: `<view>.<key>` in the place's state, core/statekeys.ts),
// and what it writes through the core, shown at once. Its view's name and settings fixed in it, so a view gone still
// writes its own state, never another's. Its data are signals (docs/archive/silverware-database-views-preact.md, *Signals*):
// `computed`s over the drawing's own sources (its data, the block's state as it wrote it, the conditions being typed,
// Load more's presses), which the place sets while the drawing is its own and never after: an ended drawing is frozen.
// Each takes a new value only where what it gives changed, so what a view drew of it is drawn again only there.
import { batch, computed, type ReadonlySignal, type Signal, signal } from "@preact/signals";
import { NO_LIMIT, revealItem, viewLimit, type LimitKey } from "./limit.ts";
import type { Icons } from "../../../shared/icons.tsx";
import { type Filter, listItems, type SortKey, textOf, typeOf, validateCondition } from "../domain/listing.ts";
import type { GroupArrangement, ItemGroup } from "../domain/grouping.ts";
import type { Property } from "../model/database.ts";
import { documentsHost } from "./documents.ts";
import type { Media } from "./media.ts";
import { mentionsHost } from "./mentions.ts";
import { arrangedGroups, groupedBy } from "./groupmenu.tsx";
import { arrangementEntries, groupEntries, hidesByDefault, propertyEntries, STATE_KEYS } from "./statekeys.ts";
import { type ColorBy, colorable, itemIconChild, itemPropsOf, ownIconChild } from "./look.ts";
import type { PlaceOpener } from "./opener.ts";
import type { Data, DatabaseData } from "./data.ts";
import type { PlaceOptions } from "./place.ts";
import type { Result } from "./core.ts";
import { createInGroup } from "../views/groups.tsx";
import { HOST_TOOLS, type HostTools, type WithTools } from "../views/hosttools.ts";
import type { ViewDefinition, ViewGrouping, ViewHost, ViewListing, ViewLook } from "./view.ts";
import { errorText } from "../../../shared/errors.ts";

/** What the host reads of its place */
export type HostPlace = {
  readonly options: PlaceOptions;
  readonly icons: Icons;
  readonly media: Media | undefined;
  readonly data: DatabaseData;
  /** The data read anew and shown (where this drawing is still the one shown: the host asks only then) */
  refresh(): Promise<void>;
  /** The place drawn whole */
  render(): Promise<void>;
  /** Load more pressed in this drawing (the drawing told already): the focus given to the first item it draws */
  pressed(): void;
  /** Where its items are opened from */
  openerOf(): PlaceOpener;
};

/** What the host reads of a view's definition */
type ViewShape = Pick<ViewDefinition, "name" | "label" | "groupBy" | "properties">;

/**
 * A drawing of a view, as its host reads it: the view, its own sources (set by the place while the drawing is its own,
 * never after it ended), how many items of a group it draws at first
 */
export type DrawnView = {
  readonly view: ViewShape;
  /** Its data as last given it */
  readonly source: Signal<Data>;
  ended: boolean;
  // How many items it draws at first of each group, as the settings said as it was drawn
  readonly pageSize: number;
  // Where what it draws of each group is kept (its database, view and listing), once its host is made
  limit?: LimitKey;
  // Conditions of the filter being typed, by key ("" none), shown at once and kept only once the field is left: the view
  // filters by them meanwhile, nothing written (a write draws the block anew in SilverBullet, the field going with it, and
  // keys typed before the next one was focused were lost)
  readonly typed: Signal<Readonly<Record<string, string>>>;
  /** The block's state as this drawing wrote it: told after each of its writes */
  readonly kept: Signal<number>;
  /** Load more pressed in it: told after each press */
  readonly pressed: Signal<number>;
  /** Its sources together: a new value as any of them changes (what clears a failure of its view's frame) */
  readonly sources: ReadonlySignal<unknown>;
};

/** A drawing's sources, made for a drawing of `view` with `data` (the conditions being typed carried over where given) */
export function drawnView(view: ViewShape, data: Data, pageSize: number, typed: Readonly<Record<string, string>> = {}): DrawnView {
  const source = signal(data);
  const typing = signal(typed);
  const kept = signal(0);
  const pressed = signal(0);
  return { view, source, ended: false, pageSize, typed: typing, kept, pressed, sources: computed(() => [source.value, typing.value, kept.value, pressed.value]) };
}

/** Whether a field has the focus, typed in (text, a number, a select, an editor): what it types is the user's */
export function typingIn(doc: Document): boolean {
  const active = doc.activeElement;
  if (!(active instanceof HTMLElement) || !active.isConnected) return false;
  if (active.isContentEditable || active instanceof HTMLTextAreaElement || active instanceof HTMLSelectElement) return true;
  return active instanceof HTMLInputElement && !["button", "checkbox", "radio", "submit", "reset", "file", "color", "range"].includes(active.type);
}

/** What a place makes of a drawing: its host, and what the place reads of it besides (its colors, a group's host) */
export type PlaceHost = {
  readonly host: ViewHost & WithTools;
  /** What the view colors its items by now */
  colorBy(): ColorBy | undefined;
  /** A group's host (a view drawn once per group): made once per group key for the drawing's life */
  groupHost(key: string): ViewHost & WithTools;
};

// What each drawing's host was made with (its tests read a drawing's groups' hosts from the host its view was given)
const madeOf = new WeakMap<ViewHost, PlaceHost>();

/** What a drawing's host (the one its view was given) was made with */
export function placeHostOf(host: ViewHost): PlaceHost | undefined {
  return madeOf.get(host);
}

/** A `computed` giving its last value where the new one is `same` as it */
function keptComputed<T>(compute: () => T, same: (before: T, now: T) => boolean): ReadonlySignal<T> {
  let last: { readonly value: T } | undefined;
  return computed(() => {
    const now = compute();
    if (last && same(last.value, now)) return last.value;
    last = { value: now };
    return now;
  });
}

/** Two lists of the same elements, by identity */
const sameList = <T>(one: readonly T[], other: readonly T[]) => one === other || (one.length === other.length && one.every((value, at) => value === other[at]));
const sameJson = (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other);
const sameGroups = (one: readonly ItemGroup[], other: readonly ItemGroup[]) =>
  one.length === other.length && one.every((group, at) => group.key === other[at]!.key && group.label === other[at]!.label && group.value === other[at]!.value && group.known === other[at]!.known && sameList(group.items, other[at]!.items));
const sameGrouping = (one: ViewGrouping | undefined, other: ViewGrouping | undefined) => one === other || (!!one && !!other && one.property === other.property && sameGroups(one.groups, other.groups));
const sameLook = (one: ViewLook, other: ViewLook) => one.colorBy === other.colorBy && sameList(one.shownProperties, other.shownProperties) && sameList(one.hiddenProperties, other.hiddenProperties);

// The method a view writes each of the place's own keys with (`setMeta` refuses them)
const SETTERS: Readonly<Record<string, string>> = {
  [STATE_KEYS.filter]: "setFilter",
  [STATE_KEYS.sort]: "setSort",
  [STATE_KEYS.groupBy]: "setGroup",
  [STATE_KEYS.groupOrder]: "setGroupArrangement",
  [STATE_KEYS.groupHidden]: "setGroupArrangement",
  [STATE_KEYS.groupHideEmpty]: "setGroupArrangement",
  [STATE_KEYS.colorBy]: "setColorBy",
  [STATE_KEYS.hiddenProperties]: "setHiddenProperties",
  [STATE_KEYS.shownProperties]: "setHiddenProperties",
};
const PLACE_KEYS: ReadonlySet<string> = new Set(Object.values(STATE_KEYS));

/**
 * The host made for one view drawn: its name and settings fixed in it, so a view gone (a save it put off, a drag ending
 * after a switch) still writes its own meta, never another's; what it reads are the drawing's sources, frozen as it ends.
 * The core's writes go through whether it is shown or not: an edit is never lost.
 */
export function placeHost(place: HostPlace, drawn: DrawnView, settings: ReadonlyMap<string, unknown>): PlaceHost {
  const { core, types, database: id, state, store, editor, ui } = place.options;
  const prefixed = (key: string) => `${drawn.view.name}.${key}`;
  // The block's state as this drawing knows it: read again as it writes (never after it ended)
  const kept = <T>(read: () => T) => {
    void drawn.kept.value;
    return read();
  };
  const keys = (value: unknown) => (Array.isArray(value) ? value.filter((one): one is string => typeof one === "string") : []);
  // The filter kept, and as shown: with the conditions being typed over it
  const keptFilter = () => filterOf(state.get(prefixed(STATE_KEYS.filter)));
  const keptSort = () => sortOf(state.get(prefixed(STATE_KEYS.sort)));
  const keptGroup = () => {
    const value = state.get(prefixed(STATE_KEYS.groupBy));
    return typeof value === "string" && value ? value : undefined;
  };
  const keptArrangement = (): GroupArrangement => ({ order: keys(state.get(prefixed(STATE_KEYS.groupOrder))), hidden: keys(state.get(prefixed(STATE_KEYS.groupHidden))), hideEmpty: state.get(prefixed(STATE_KEYS.groupHideEmpty)) === true });
  const colorKey = () => {
    const value = state.get(prefixed(STATE_KEYS.colorBy));
    return typeof value === "string" && value ? value : undefined;
  };
  const listing = keptComputed((): ViewListing => {
    const typed = drawn.typed.value;
    return kept(() => {
      const filter: Record<string, string> = { ...keptFilter() };
      for (const [key, condition] of Object.entries(typed)) {
        if (condition.trim()) filter[key] = condition;
        else delete filter[key];
      }
      return { filter, sort: keptSort(), group: keptGroup(), groupArrangement: keptArrangement() };
    });
  }, sameJson);
  const database = computed(() => drawn.source.value.database);
  const total = computed(() => drawn.source.value.items.length);
  const items = keptComputed(() => {
    const { filter, sort } = listing.value;
    const data = drawn.source.value;
    return listItems(data.items, data.database, types, { filter, sort });
  }, sameList);
  // What the view colors its items by (Color by in ⋯): the property kept, where it is still one of options
  const colorBy = keptComputed(
    (): ColorBy | undefined => {
      const key = kept(colorKey);
      const property = key === undefined ? undefined : colorable(database.value.properties, (one) => typeOf(types, one)).find((one) => one.key === key);
      return property && { property, type: typeOf(types, property) };
    },
    (one, other) => one === other || (!!one && !!other && one.property === other.property),
  );
  // The properties the view hides (Properties in ⋯), as kept: keys only (a view hiding its properties by default keeps
  // those it shows: a property added stays hidden there)
  const byDefault = hidesByDefault(drawn.view);
  const keptKey = prefixed(byDefault ? STATE_KEYS.shownProperties : STATE_KEYS.hiddenProperties);
  const look = keptComputed((): ViewLook => {
    const { properties } = database.value;
    const listed = new Set(keys(kept(() => state.get(keptKey))));
    const hidden = byDefault ? properties.filter((one) => !listed.has(one.key)).map((one) => one.key) : [...listed];
    const off = new Set(hidden);
    return { shownProperties: properties.filter((one) => !off.has(one.key)), hiddenProperties: hidden, colorBy: colorBy.value?.property.key };
  }, sameLook);
  // Its own meta: the keys under its name but the place's
  const meta = keptComputed(
    () =>
      kept(() => {
        const own: Record<string, unknown> = {};
        const prefix = prefixed("");
        for (const key of state.keys()) {
          const name = key.startsWith(prefix) ? key.slice(prefix.length) : undefined;
          if (name !== undefined && !PLACE_KEYS.has(name)) own[name] = state.get(key);
        }
        return own;
      }),
    sameJson,
  );
  const type = (property: Property) => {
    // (Read so the component is drawn again as the schema changes: a property's type may read it)
    void database.value;
    return typeOf(types, property);
  };
  const grouping = keptComputed((): ViewGrouping | undefined => {
    const source = { database: database.value, items: items.value, listing: listing.value, type };
    const property = groupedBy(drawn.view, source);
    return property && { property, groups: arrangedGroups(source, property).shown };
  }, sameGrouping);
  // Shown anew where this view is still the one shown
  const shownAgain = () => (drawn.ended ? Promise.resolve() : place.refresh());
  // A write through the core shows at once, whether the store tells it or not
  const refreshed = async <T>(result: Promise<T>): Promise<T> => {
    const done = await result;
    await shownAgain();
    return done;
  };
  const wrote = (): Result => ({ report: { database: id, written: [], skipped: [], created: new Map() } });
  // The block's state written (its own view's keys), then its signals told where the drawing is still its own (`wrote`:
  // awaited in each setter itself, as the place's queue counts on the turns it takes)
  const writeMeta = (values: Readonly<Record<string, unknown>>) => state.set(Object.fromEntries(Object.entries(values).map(([key, value]) => [prefixed(key), value])));
  const told = (): Result => {
    if (!drawn.ended) drawn.kept.value++;
    return wrote();
  };
  // How much of each group it draws: kept by database, view and listing it was pressed in
  const limitKey: LimitKey = (drawn.limit = { key: `${id}\u0000${drawn.view.name}`, signature: () => JSON.stringify([keptFilter(), keptSort(), keptGroup() ?? ""]) });
  const limit = viewLimit({
    ...limitKey,
    size: drawn.pageSize,
    ended: () => drawn.ended,
    pressed: () => {
      drawn.pressed.value++;
      place.pressed();
    },
  });
  const tools: HostTools = {
    ...documentsHost(place.options.documents, core.noun, ui),
    ...mentionsHost(editor, ui),
    ...(place.media ? { media: place.media } : {}),
    undo: (progress) => refreshed(core.undo(id, progress)),
    current: async (item) => (await place.data.read())?.items.find((one) => one.key === item.key),
  };
  const host: ViewHost & WithTools = {
    database,
    items,
    total,
    grouping,
    listing,
    look,
    meta,
    type,
    text: (item, key) => textOf(item, key, database.value, types),
    setting: (key) => settings.get(key),
    validateCondition,
    icon: (item) => itemIconChild(item, place.icons),
    ownIcon: (value, own) => ownIconChild(value, place.icons, own),
    itemProps: (item, own) => itemPropsOf(item, colorBy.value, own),
    limit: {
      shown: (list, group) => {
        void drawn.pressed.value;
        return limit.shown(list, group);
      },
      more: (list, group) => {
        void drawn.pressed.value;
        return limit.more(list, group);
      },
    },
    // (An item changed, or renamed, shown wherever it lands, past what the view draws too: a sort's or a group's)
    update: (item, key, value) => {
      revealItem(limitKey, item.key);
      return refreshed(core.update(id, item, key, value));
    },
    // An item added, or moved, shown wherever it lands, past what the view draws too; one added as the user's (`open`)
    // opened by a module's own way (the peek), its name to give (the module gives the focus back to it as it closes):
    // not where something is typed in meanwhile (another item's name, a field), which it would take the keys of
    create: async (draft, where, how) => {
      const result = await refreshed(
        core.create(id, draft, where).then((result) => {
          if (!("problem" in result) && result.key !== undefined) revealItem(limitKey, result.key);
          return result;
        }),
      );
      if (!how?.open || "problem" in result || result.key === undefined || drawn.ended || !place.options.openItem) return result;
      const added = (await place.data.read())?.items.find((one) => one.key === result.key);
      if (!added || drawn.ended || typingIn(place.options.element.ownerDocument)) return result;
      place.options.openItem(added, id, place.openerOf(), { added: true });
      return result;
    },
    rename: (item, name) => {
      revealItem(limitKey, item.key);
      return refreshed(core.rename(id, item, name));
    },
    // (The files the items alone named offered for deletion with them, where the host deletes files)
    remove: (list) => refreshed(core.remove(id, list, place.media?.remove ? { remove: place.media.remove } : undefined)),
    move: (item, where) => {
      revealItem(limitKey, item.key);
      return refreshed(core.move(id, item, where));
    },
    open: async (item) => {
      if (place.options.openItem?.(item, id, place.openerOf())) return;
      const document = store.documentOf(item.key);
      if (!document || !editor?.open) return;
      try {
        await editor.open(document);
      } catch (error) {
        ui.notify(`"${item.name}" could not be opened: ${errorText(error)}`, { type: "error" });
      }
    },
    // (The place's own keys refused, each its own setter: a call with one writes nothing)
    setMeta: async (values) => {
      const refused = Object.keys(values).find((key) => PLACE_KEYS.has(key));
      if (refused === undefined) {
        await writeMeta(values);
        return told();
      }
      const problem = `the view "${drawn.view.name}" cannot write "${refused}" with setMeta: use ${SETTERS[refused]}`;
      ui.notify(problem, { type: "error" });
      return { problem, cause: "invalid" };
    },
    async setFilter(key, condition) {
      // (Kept, so no longer typed: what was shown of it is what is written; let go once written, not at the key that
      // wrote it, which draws nothing itself)
      const typed = key in drawn.typed.peek();
      const untyped = () => {
        if (!typed || drawn.ended) return;
        const { [key]: _gone, ...rest } = drawn.typed.peek();
        drawn.typed.value = rest;
      };
      const filter: Record<string, string> = { ...keptFilter() };
      if (condition?.trim()) filter[key] = condition;
      else delete filter[key];
      // The same filter again writes nothing and draws nothing (a view setting it as it draws would draw itself forever)
      if (JSON.stringify(filter) === JSON.stringify(keptFilter())) {
        // (Typed back to what is kept: nothing written, the view as kept)
        if (typed) {
          await Promise.resolve();
          untyped();
          await shownAgain();
        }
        return wrote();
      }
      await writeMeta({ [STATE_KEYS.filter]: Object.keys(filter).length ? filter : undefined });
      const result = batch(() => {
        untyped();
        return told();
      });
      await shownAgain();
      return result;
    },
    async setSort(sort) {
      if (JSON.stringify(sort) === JSON.stringify(keptSort())) return wrote();
      await writeMeta({ [STATE_KEYS.sort]: sort.length ? sort : undefined });
      const result = told();
      await shownAgain();
      return result;
    },
    async setGroup(key) {
      if (key === keptGroup()) return wrote();
      // (The order and the hiding were of the groups of the property before: its values)
      await writeMeta(groupEntries(key));
      const result = told();
      await shownAgain();
      return result;
    },
    async setGroupArrangement(change) {
      const next = { ...keptArrangement(), ...change };
      if (JSON.stringify(next) === JSON.stringify(keptArrangement())) return wrote();
      await writeMeta(arrangementEntries(next));
      const result = told();
      await shownAgain();
      return result;
    },
    async setHiddenProperties(hidden) {
      // (Of keys only, each once, in the order given)
      const next = [...new Set(hidden.filter((one) => typeof one === "string"))];
      if (JSON.stringify(next) === JSON.stringify(look.peek().hiddenProperties)) return wrote();
      // (As the schema has them now, kept as the view keeps them: a key kept of a property gone from it is let go)
      const off = new Set(next);
      const { properties } = database.peek();
      await writeMeta(propertyEntries(drawn.view, properties.filter((one) => !off.has(one.key)).map((one) => one.key), properties));
      const result = told();
      await shownAgain();
      return result;
    },
    async setColorBy(key) {
      if (key === colorKey()) return wrote();
      await writeMeta({ [STATE_KEYS.colorBy]: key });
      const result = told();
      // (Drawn whole: its head says what the colors are of)
      if (!drawn.ended) await place.render();
      return result;
    },
    notify: (text) => ui.notify(text, { type: "error" }),
    [HOST_TOOLS]: tools,
  };
  // Each group's host, made once per group key for the drawing's life
  const groupHosts = new Map<string, ViewHost & WithTools>();
  const groupHost = (key: string): ViewHost & WithTools => {
    const made = groupHosts.get(key);
    if (made) return made;
    const group = computed(() => grouping.value?.groups.find((one) => one.key === key));
    const all = keptComputed(() => group.value?.items ?? [], sameList);
    const grouped: ViewHost & WithTools = {
      ...host,
      items: keptComputed(() => {
        void drawn.pressed.value;
        return limit.shown(all.value, key);
      }, sameList),
      total: computed(() => all.value.length),
      // (Its items are one group's: grouped no further)
      grouping: signal(undefined),
      // (Cut here already: the view draws them all)
      limit: NO_LIMIT,
      create: (draft = {}, where, how) => {
        const now = grouping.peek();
        return now ? createInGroup(host, now.property, group.peek(), draft, where, how) : host.create(draft, where, how);
      },
    };
    groupHosts.set(key, grouped);
    return grouped;
  };
  const made: PlaceHost = { host, colorBy: () => colorBy.peek(), groupHost };
  madeOf.set(host, made);
  return made;
}

/** A view's filter as kept: conditions by key (anything else none) */
function filterOf(value: unknown): Filter {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}

/** A view's sort as kept: keys and directions (anything else none) */
function sortOf(value: unknown): readonly SortKey[] {
  if (!Array.isArray(value)) return [];
  return value.filter((one): one is SortKey => !!one && typeof one.key === "string" && (one.direction === "asc" || one.direction === "desc"));
}
