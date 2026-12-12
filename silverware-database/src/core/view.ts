// What a view is and what it gets: the API a view is written against, the
// built-in ones (views/builtin/) and the user's alike
// (docs/silverware-database.md, *The core*). Views import only types from
// here: no view leans on the core's insides, and a custom view outside the
// bundle uses the same.
import type { ComponentChild, ComponentType } from "preact";
import type { ReadonlySignal } from "@preact/signals";
import type { GroupArrangement, ItemGroup } from "../domain/grouping.ts";
import type { Filter, SortKey } from "../domain/listing.ts";
import type { PropertyType } from "../domain/types/type.ts";
import type { Database, Item, Property, Value } from "../model/database.ts";
import type { ItemDraft, Place, Result } from "./core.ts";

export type { GroupArrangement, ItemGroup } from "../domain/grouping.ts";
export type { Filter, SortKey } from "../domain/listing.ts";
export type { ItemDraft, Place, Result } from "./core.ts";

/** A setting of a view, the same everywhere it shows (`silverware.database.views.<view>.<key>`), shown in the settings dialog */
export type ViewSetting = {
  readonly key: string;
  readonly label: string;
  readonly hint?: string;
  readonly control: "switch" | "number" | "text" | "choice";
  // A choice's values, in their order
  readonly choices?: readonly string[];
  // A number's range and whether it is whole (none: any number); one outside them is not saved, said why
  readonly min?: number;
  readonly max?: number;
  readonly whole?: boolean;
  readonly default: unknown;
};

/** A view: a component the place draws in its body, given its host (docs/archive/silverware-database-views-preact.md) */
export type ViewDefinition = {
  /** Its name, as a place's state and its settings name it: lower case, no spaces */
  readonly name: string;
  readonly label: string;
  /** Its icon in the switcher: the plugin's own markup (an SVG) or a character, never text of a page */
  readonly icon: string;
  readonly settings?: readonly ViewSetting[];
  /**
   * How the view is grouped by a property (Group by in ⋯, which offers the properties of `types`, every type where none
   * are named, and None unless `required`). By default the place draws the view once per group, each a section of its
   * own, the view knowing nothing of it; `draws: true` where the view draws its groups itself (a board: its columns),
   * reading them as `host.grouping`; `required`: always grouped, where none is picked by the first property of a type it
   * `prefer`s (a board: a select), else the first; false where the view is never grouped
   */
  readonly groupBy?: false | { readonly types?: readonly string[]; readonly required?: boolean; readonly draws?: boolean; readonly prefer?: readonly string[] };
  /** False where the view draws no item's color (`host.itemProps`): no Color by in its ⋯ */
  readonly colors?: false;
  /**
   * False where the view shows no property beside the name (`host.look`): no Visible properties in its ⋯.
   * `hiddenByDefault`: every property hidden until the user shows it (`<view>.shownProperties`)
   */
  readonly properties?: false | { readonly hiddenByDefault?: boolean };
  /** Its own meta's keys whose value is a property's key (the calendar's `dateBy`): followed as the property's key changes */
  readonly propertyMeta?: readonly string[];
  /** The view's entries in its place's menu (⋯), asked as it opens; one that throws leaves them out, the user told */
  menu?(host: ViewHost, menu: ViewMenuBuilder): readonly ViewMenuGroup[];
  /** Draws the view; drawn again by Preact as the signals it read change, unmounted as the drawing ends */
  readonly component: ComponentType<ViewProps>;
};

/** `host` is the same object for the whole life of the mounted component (a new drawing mounts the component anew) */
export type ViewProps = { readonly host: ViewHost };

/** The view's filter, sort and grouping as kept (the filter with the conditions being typed over it) */
export type ViewListing = { readonly filter: Filter; readonly sort: readonly SortKey[]; readonly group: string | undefined; readonly groupArrangement: GroupArrangement };

/** How the view shows its items */
export type ViewLook = { readonly shownProperties: readonly Property[]; readonly hiddenProperties: readonly string[]; readonly colorBy: string | undefined };

/** Load more under a list of items (a group's), where some are not drawn; `more()` from an ended drawing does nothing */
export type MoreItems = { readonly shown: number; readonly total: number; readonly next: number; more(): void };

/** Attributes for the element drawing an item, to spread on it: what they are is Silverware Database's own and may change in any release */
export type ItemProps = Readonly<Record<string, unknown>>;

/**
 * What a view adds to an item's attributes: its own, `class` (and `className`, joined into it) and `style` joined to the
 * item's (not replacing them); `group`, where the view draws its groups itself: the group this element draws the item in
 * (Silverware Database marks the element with it, so it finds the item again in that group)
 */
export type OwnItemProps = Readonly<Record<string, unknown>> & {
  readonly class?: string;
  readonly className?: string;
  readonly style?: string | Readonly<Record<string, string | number>>;
  readonly group?: string;
};

/** The view's menu entries, made as values (only these members: the place's other builders are its own) */
export type ViewMenuBuilder = {
  readonly slot: {
    view(entries: readonly ViewMenuEntry[]): ViewMenuGroup;
    custom(section: { readonly name: string; readonly position?: "primary" | "secondary"; readonly priority?: number }, entries: readonly ViewMenuEntry[]): ViewMenuGroup;
  };
  item(item: { readonly label: string; readonly icon?: string; readonly run: () => void; readonly checked?: boolean; readonly disabled?: string; readonly hint?: string; readonly danger?: boolean }): ViewMenuEntry;
  /** `value`: what it is set to, shown after its label (Start: Due) */
  submenu(item: { readonly label: string; readonly icon?: string; readonly value?: string; readonly disabled?: string; readonly hint?: string }, entries: () => readonly ViewMenuEntry[]): ViewMenuEntry;
  separator(): ViewMenuEntry;
};
/** An entry and a group as the builder makes them: opaque to a view */
export type ViewMenuEntry = { readonly __viewMenuEntry: never };
export type ViewMenuGroup = { readonly __viewMenuGroup: never };

/** How a view is grouped where it draws its groups itself: the property and its groups as shown */
export type ViewGrouping = { readonly property: Property; readonly groups: readonly ItemGroup[] };

/**
 * What a view gets. Its data are signals: read `.value` while drawing (the component draws again as it changes),
 * `.peek()` where it must not (a drag's snapshot, a handler); those two members alone are the contract. Each reads the
 * drawing's own sources: frozen once the drawing ends; each takes a new value only where what it gives changed. The
 * functions may be taken off it (none reads `this`). Writes resolve once the host's signals show their result, or why
 * not (`isRefused`, nothing written, the user told); none rejects.
 */
export type ViewHost = {
  readonly database: ReadonlySignal<Database>;
  /** The items as the view shows them: filtered and sorted by its listing, else in the order by hand */
  readonly items: ReadonlySignal<readonly Item[]>;
  /** How many items the database has, the filtered out too (a group's host: its group's) */
  readonly total: ReadonlySignal<number>;
  /** Where the view draws its groups itself: the property and its groups as shown; undefined where it is not grouped */
  readonly grouping: ReadonlySignal<ViewGrouping | undefined>;
  readonly listing: ReadonlySignal<ViewListing>;
  readonly look: ReadonlySignal<ViewLook>;
  /** Its own meta (`<view>.<key>` in the block), the place's keys (filter, sort, …) left out */
  readonly meta: ReadonlySignal<Readonly<Record<string, unknown>>>;

  /** A property's type (the text type for one not defined now) */
  type(property: Property): PropertyType;
  /** An item's value as it shows: the name for `name` */
  text(item: Item, key: string): string;
  /** One of the view's settings (declared in its `settings`), its default where not set */
  setting(key: string): unknown;
  /** Why a condition does not read, undefined where it does */
  validateCondition(condition: string): string | undefined;
  /** An item's icon, among an element's children; null where it has none */
  icon(item: Item): ComponentChild;
  /** An icon of the user's (a property's own: an emoji, `lucide:house`), drawn as an item's is */
  ownIcon(value: string, own?: { readonly class?: string }): ComponentChild;
  /** The attributes of the element drawing an item: its color, and how the place finds it again to give it back the focus */
  itemProps(item: Item, own?: OwnItemProps): ItemProps;
  /** How much of its items (of a group's) a view draws: its first ones, Load more drawing more */
  readonly limit: { shown(items: readonly Item[], group?: string): readonly Item[]; more(items: readonly Item[], group?: string): MoreItems | undefined };

  update(item: Item, key: string, value: Value | undefined): Promise<Result>;
  /** `how.open`: the item, once added, opened as one the user adds (the item's panel, its name to type) */
  create(draft?: ItemDraft, place?: Place, how?: { readonly open?: boolean }): Promise<Result>;
  rename(item: Item, name: string): Promise<Result>;
  remove(items: readonly Item[]): Promise<Result>;
  move(item: Item, place: Place): Promise<Result>;
  /** The item opened: in a module's own way where one takes it (the peek), else where the store says it can be */
  open(item: Item): Promise<void>;
  /** Values of its own meta written together (undefined: the key goes); the place's keys refused (their own setters) */
  setMeta(values: Readonly<Record<string, unknown>>): Promise<Result>;
  /** A property's condition (empty or undefined: none) */
  setFilter(key: string, condition: string | undefined): Promise<Result>;
  setSort(sort: readonly SortKey[]): Promise<Result>;
  /** The property to group by (undefined: none); the groups' arrangement goes with the property it was for */
  setGroup(key: string | undefined): Promise<Result>;
  /** Part of the groups' arrangement changed, the rest kept */
  setGroupArrangement(change: Partial<GroupArrangement>): Promise<Result>;
  setHiddenProperties(keys: readonly string[]): Promise<Result>;
  setColorBy(key: string | undefined): Promise<Result>;
  /** An error notification to the user (a value typed that was not written, and why; a handler's failure) */
  notify(message: string): void;
};

/** How an item is drawn: its icon and its color, whoever draws it (a view's host, a module's: core/look.ts) */
export type ItemLooks = {
  /** An item's icon, among an element's children; null where it has none */
  icon(item: Item): ComponentChild;
  /** An icon of the user's (a property's own: an emoji, `lucide:house`), in a span of `own.class`, drawn as an item's is */
  ownIcon(value: string, own?: { readonly class?: string }): ComponentChild;
  /** The attributes of the element drawing an item: its color (its own; the module's draw no Color by) */
  itemProps(item: Item, own?: OwnItemProps): ItemProps;
};
