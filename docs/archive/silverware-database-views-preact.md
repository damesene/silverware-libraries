# Silverware Database: views as Preact components (plan, step V, 2026-12-10)

Status: done (2026-12-11)

The overview of step 10, item 11, answered (b) as a step of its own with a plan (2026-12-10), and the user's decisions of the same day:

- A view of the user's (`silverware.database.defineViews`) is a Preact component, nothing else. The classic contract goes whole: `render(host, element)`, `update()`, `destroy()`, the element helpers (`editValue`, `valueNodes`, `fieldNodes`, `look.icon` as an element, `limit.more` as elements, `media.draw` to a view). No wrapper. A major release of Silverware Database (3.0.0), a `**Breaking:**` changelog line, a migration guide in the library page.
- Public components the built-in views use too (`Value`, `Pill`, `ValueEditor` and what else they share), so a view of the user's looks and behaves as a built-in one.
- The data a view gets are signals (`@preact/signals`, the core's), so a view draws itself again as its items change.
- Preact is Silverware Core's (one copy per window, the plugins' version), the one a user's view draws with.
- The migration guide holds the "own DOM inside a component" example: the shortest way to port an element view unchanged.
- A view that throws while drawing shows a note in its block; the rest of the block (and the page) keeps working.
- The built-in views become plain components rendered by the place's body; the place puts scroll and focus back in a layout effect after the drawing; `views/preactview.tsx`' last manual render goes, and `scripts/manualpaint.test.ts` then allows none there.

And the user's standing rules this plan is held to: Silverware Core's JS is internal, a plugin is extended only through its `define…` functions (*Extensible from outside*, 2026-12-05); public API gives only what is needed now, adding is a minor, removing or changing a major (root CLAUDE.md, *One user keeps it, two share it*).

Item 21 of the same overview (the first drawing's cost, answered "(a) now, (b) together with item 11") is part V6. V ships in the joint release, Silverware Database as 3.0.0 (decided, see the end).

Revised after an independent review (/home/svc-dev/sw-runs/notes/plan-v-review.md, 2026-12-10): every blocking and "should change" finding is resolved below; nits taken or declined at the end. Revised a second time after a second review (/home/svc-dev/sw-runs/notes/plan-v-review-2.md, 2026-12-10): its blocking NB1 and NB2, its S1 to S9, the first review's B4, S3, S5, S6, S8 it found partly resolved, and its nits, each checked against the code it names (views/builtin/table.tsx `Cell`, views/editors.tsx `useEnding`, views/groups.tsx `setFolded`, core/statekeys.ts, core/data.ts `readNow`, core/placehost.ts `typed`, shared/menuslots.ts, host/silverbullet/index.ts `listOf`, modules/peek/row.tsx); what changed is listed at the end (*Second review*). Revised a third time after a third review (/home/svc-dev/sw-runs/notes/plan-v-review-3.md, 2026-12-10, "ready after small fixes"): its B1, B2, S1 to S3 and its note on `refresh()`, each checked against the code it names (views/preactview.tsx `drawnAnewWhen`, views/fileseditor.tsx `FileRow`, core/calculating.ts, views/values.tsx `Pill`, @preact/signals 2.11.4 and preact/hooks' `shouldComponentUpdate`); listed at the end (*Third review*).

## Where things are today (before V)

*Since (2026-12-11):* this section is the code as it was before V, which V1 to V6 replaced (the new contract below, as built: core/view.ts, views/kit.ts, core/viewframe.tsx; `views/preactview.tsx`, `VIEW_HELPERS`, `update()` and `drawnAnewWhen` are gone).

- `core/view.ts`: `ViewDefinition` (`render(host, element)` giving `ViewInstance { update, destroy }`), `ViewHost` (plain getters, `look` and `limit` giving DOM, `getMeta`, `refresh`, and the mixins `DocumentsHost`, `MentionsHost`, `MediaHost`).
- `views/preactview.tsx`: `preactView(data, View)` draws a built-in view over that contract, `render` again on each `update` (the one manual render left in the database, `ALLOWED` in scripts/manualpaint.test.ts), a still copy on `destroy`; `Given` and `AsGiven` hold the DOM the host gives (Load more's parts, icons); `drawnAnewWhen` and `sameItem` (an item compared by key, revision, name, values and look).
- `drawnAnewWhen` (views/preactview.tsx 95) is a class whose `shouldComponentUpdate` is `!same(this.props, now)` and whose `render` calls `Inner(this.props)` itself, so `Inner`'s hooks and signal reads are the class's. @preact/signals redraws a component a signal changed by `setState({})` with a pending flag let through only by its own `Component.prototype.shouldComponentUpdate` (node_modules/@preact/signals/src/index.ts 428 to 470, 2.11.4), which the override shadows: a signal read inside `Inner` never draws it again while its props are the same (hook state still does: preact/hooks wraps the override for `useState`). Checked in today's code: none of its users reads a signal (views/builtin/table.tsx `Row`, timeline.tsx `Row`, list.tsx `Line`, board.tsx `Card`, calendar.tsx `Entry`, views/fileseditor.tsx `FileRow`, nor the functions they call as plain functions: `Cell`, `CellValue`, `Edited`, `RowGrip`, `Bar`, `EmptyTrack`, `DrawnField`, `AsGiven`); the signals read today are read in components it does not wrap (`Table`, `List`, `Timeline`, `Calendar`, `useRowDrag`). So no bug today, a latent one: V's host gives signals, and a line under `drawnAnewWhen` reading one would stay as it was (review 3 B1).
- `core/data.ts`: one data signal per database, shared by every place showing it; a read giving the same revisions keeps the same object (the whole data), but a read where one item changed gives every item, and the database (its schema), as new objects (`readNow`: one `revisions` string for both, `{ database: database.value, items: items.value }` made anew).
- `core/calculating.ts` (the store core/data.ts reads, host/silverbullet/index.ts 403): gives the database as `{ value: shown.database, revision: database.revision }`, `shown` being `withFormulaOptions(database.value, values)`: a property whose options are a formula over the items gets them anew as the items change, while the revision stays the stored schema's. Nothing writes against that revision: the core's writes read the store itself (core/core.ts `expectDatabase(read.database.revision)`), the properties dialog reads `schema`, the store itself (host/silverbullet/index.ts 305), and the peek compares the schema by its JSON (modules/peek/panel.tsx 380).
- `refresh()` after a write of the view's meta or a drag cut by a drawing: views/groups.tsx 27 (`setFolded`), views/spans.ts 158, views/builtin/timeline.tsx 326 (the scale), views/order.tsx 93 (a drag whose row was drawn away).
- `core/placehost.ts`: the filter being typed (`drawn.typed`, a plain record) is read lazily as the host's `listing` and items are read, the place told by `shownAgain()` after each key; no signal.
- `views/groups.tsx`: the groups folded are the view's own meta key `folded` (`setFolded` writes it with `host.setMeta`, then `refresh()`), written by the place's `Grouped` and by the table, the board and the timeline drawing their own groups; `folded` is not one of core/statekeys.ts' `STATE_KEYS`.
- `views/builtin/table.tsx` `Cell`: shows a value saved at once (`setSaved`, until the row is drawn with another item) and takes it back where `show()` is told a second time, the write refused (views/editors.tsx `useEnding.save`).
- modules/peek/row.tsx draws `DrawnValue` and `ValueEditor` with an `EditorHost` of its own (the peek's), not a view's host.
- `menu(host, menu)` is given shared/menuslots.ts' `MenuBuilder` (as `PlaceMenuBuilder`): besides the documented `item`, `submenu`, `separator` and `slot`, it carries `segmented`, `actions` and `open`.
- host/silverbullet/index.ts `listOf`: a module's function called with the helpers, a throw caught and told (`the definitions' function failed: <message>`); a plain array taken as it is.
- `core/place.ts`: `present` makes a drawing (`placeHost`, `PlaceTools`) and calls `view.render` (or `drawGrouped`) into the body `core/placechrome.tsx` `Body` draws; `updateWith` calls `update()` synchronously, awaits `drawnNow`, then `putScroll`, `focusLoaded`, `focusAgain`; `endView` calls `destroy()` and makes the body inert. The place finds an item's element by `data-item` (and its group by `data-group` / `data-in-group`) and leaves a box marked `data-own-scroll` to the view: a DOM contract no view is told of today but the built-in ones.
- `core/placehost.ts`: the host reads `drawn.data`, which stops at `endView`, so a view gone (a save it put off, a drag ending after a switch) reads the data it had and writes its own meta only.
- `core/groups.tsx` `Grouped`: a section per group, each with a host of its own (`groupHost`), `view.render` per section body.
- `views/helpers.ts` `VIEW_HELPERS` (what a module's function is given): `NAME`, `editValue`, `shownValue`, `toggle`, `valueNodes`, `fieldNodes`.
- `views/editors.tsx` `ValueEditor` (`{ host, item, of, anchor: HTMLElement, show(written?) }`): `show` is told twice where a write is refused; it returns `null` and tells nothing where the property has no editor (a checkbox, a read-only one).
- el() by design, because of the contract (scripts/uiislands.test.ts): `core/look.ts` (icons as DOM), `core/media.ts` (`Media.draw`), `views/more.ts` (Load more).

## The new contract

In `core/view.ts` (types only; views import them as today). A view's data are signals (`ReadonlySignal`); what it may do are functions of its host.

```ts
import type { ComponentChild, ComponentType, RefObject } from "preact";
import type { ReadonlySignal } from "@preact/signals";

/** A view: a component the place draws in its body, given its host */
export type ViewDefinition = {
  readonly name: string;
  readonly label: string;
  readonly icon: string;
  readonly settings?: readonly ViewSetting[];
  readonly groupBy?: false | { readonly types?: readonly string[]; readonly required?: boolean; readonly draws?: boolean; readonly prefer?: readonly string[] };
  readonly colors?: false;
  readonly properties?: false | { readonly hiddenByDefault?: boolean };
  readonly propertyMeta?: readonly string[];
  /** The view's entries in its place's menu (⋯); one that throws leaves them out, the user told */
  menu?(host: ViewHost, menu: ViewMenuBuilder): readonly ViewMenuGroup[];
  /** Draws the view; drawn again by Preact as the signals it read change, unmounted as the drawing ends */
  readonly component: ComponentType<ViewProps>;
};

/** `host` is the same object for the whole life of the mounted component (a new drawing mounts the component anew) */
export type ViewProps = { readonly host: ViewHost };

/** The view's filter, sort and grouping as kept */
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
  readonly slot: { view(entries: readonly ViewMenuEntry[]): ViewMenuGroup; custom(section: { readonly name: string; readonly position?: "primary" | "secondary"; readonly priority?: number }, entries: readonly ViewMenuEntry[]): ViewMenuGroup };
  item(item: { readonly label: string; readonly icon?: string; readonly run: () => void; readonly checked?: boolean; readonly disabled?: string; readonly hint?: string; readonly danger?: boolean }): ViewMenuEntry;
  submenu(item: { readonly label: string; readonly icon?: string; readonly disabled?: string; readonly hint?: string }, entries: () => readonly ViewMenuEntry[]): ViewMenuEntry;
  separator(): ViewMenuEntry;
};
/** An entry and a group as the builder makes them: opaque to a view */
export type ViewMenuEntry = { readonly __viewMenuEntry: never };
export type ViewMenuGroup = { readonly __viewMenuGroup: never };

export type ViewHost = {
  // Its data: read `.value` while drawing (the component draws again as it changes), `.peek()` where it must not
  // (a drag's snapshot, a handler); those two members alone are the contract (`.subscribe()` is not: see *Signals*).
  // Each reads the drawing's own sources: frozen once the drawing ends; each takes a new value only where what it
  // gives changed (see *Signals*).
  readonly database: ReadonlySignal<Database>;
  readonly items: ReadonlySignal<readonly Item[]>;
  readonly total: ReadonlySignal<number>;
  readonly grouping: ReadonlySignal<{ readonly property: Property; readonly groups: readonly ItemGroup[] } | undefined>;
  readonly listing: ReadonlySignal<ViewListing>;
  readonly look: ReadonlySignal<ViewLook>;
  /** Its own meta (`<view>.<key>` in the block) */
  readonly meta: ReadonlySignal<Readonly<Record<string, unknown>>>;

  // Reading (each reads signals: called while drawing, it subscribes the component)
  type(property: Property): PropertyType;
  text(item: Item, key: string): string;
  setting(key: string): unknown;
  validateCondition(condition: string): string | undefined;
  /** An item's icon, among an element's children; null where it has none */
  icon(item: Item): ComponentChild;
  /** An icon of the user's (a property's own: an emoji, `lucide:house`), drawn as an item's is */
  ownIcon(value: string, own?: { readonly class?: string }): ComponentChild;
  /** The attributes of the element drawing an item (the one taking the focus or holding what does): its color, and how the place finds it again to give it back the focus (after a drawing, after Load more) */
  itemProps(item: Item, own?: OwnItemProps): ItemProps;
  readonly limit: { shown(items: readonly Item[], group?: string): readonly Item[]; more(items: readonly Item[], group?: string): MoreItems | undefined };

  // Writes: each resolves once the host's signals show its result, or why not (a `Result`; refused: `isRefused(result)`,
  // nothing written, the user told); none rejects
  update(item: Item, key: string, value: Value | undefined): Promise<Result>;
  create(draft?: ItemDraft, place?: Place, how?: { readonly open?: boolean }): Promise<Result>;
  rename(item: Item, name: string): Promise<Result>;
  remove(items: readonly Item[]): Promise<Result>;
  move(item: Item, place: Place): Promise<Result>;
  open(item: Item): Promise<void>;
  // The block's writes: each resolves once written, or why not (a `Result` as above: `setMeta` refusing a key of the
  // place's, a block changed meanwhile); the block is then drawn anew (see *What a view keeps*)
  setMeta(values: Readonly<Record<string, unknown>>): Promise<Result>;
  setFilter(key: string, condition: string | undefined): Promise<Result>;
  setSort(sort: readonly SortKey[]): Promise<Result>;
  setGroup(key: string | undefined): Promise<Result>;
  setGroupArrangement(change: Partial<GroupArrangement>): Promise<Result>;
  setHiddenProperties(keys: readonly string[]): Promise<Result>;
  setColorBy(key: string | undefined): Promise<Result>;
  /** An error notification to the user (a value typed that was not written, and why; a handler's failure) */
  notify(message: string): void;
};
```

The host's functions may be taken off it (`const { update } = host`): none reads `this`.

**Pass the host you were given, or a spread of it.** The kit's components (`Value`, `Field`, `ValueEditor`, `LoadMore`) and functions read what the host does not show a view (files, pages, mentions: *the trim* below) from a part of the host under a `Symbol` key of the kit's: enumerable, so `{ ...host, items: someGroup }` carries it, not in the type, not documented as a member. A host without it (one built by hand, a `Proxy`, a class wrapping it): `Value` and `Field` draw the value as text (`shownValue`), `ValueEditor` ends at once (`onDone({})`), and a console warning says once per place (*Since (2026-12-11):* once per window and component, *Decided during V* 6) `Silverware Database: a host not given by Silverware Database was passed to Value: pass the host your view was given, or a spread of it`. The page says so beside the contract, and that a spread made in a view's render is a new object on each drawing: lines given it as a prop (memoized, *Items*) are then drawn again every time, so spread it once (`useMemo`) or pass the host itself.

What goes from 2.x: `document` (a component has its own), `refresh()` (a signal changing draws), `getMeta(key)` (`host.meta.value[key]`), `look.icon` / `look.ownIcon` / `look.item` as DOM (now `icon`, `ownIcon` as Preact children, `itemProps` as attributes), `limit.more` as elements (now data, drawn by `LoadMore`), `media` (files drawn and opened by `Value` and `ValueEditor`), `current`, `undo`, and the mixins' `documents`, `validateDocumentName`, `openByName`, `openMention`, `noun`, `folderSeparator`. A group's host (a view drawn once per group) keeps its meaning: `items`, `total`, `limit` its group's, `grouping` undefined, `create` putting the item in the group.

A group's host is made once per group key per drawing (a map of the drawing's, kept for its life, a group gone and back given the same object), its signals `computed`s over the drawing's sources narrowed to the group, so it is the same object across data changes, as a view's host is. Its signals follow the rule of *Signals* as the view's host's do (a new value only where what it gives changed, narrowed to its group): an item's write in one group leaves another group's `items.value` and `total.value` as they were, so a view drawn per group draws again only the group that changed. A view drawn per group does not know which group it draws (as today); a member saying so (`host.group`) is added in a minor once a view asks.

Kept as is: the writes' checks and results (the block's writes now resolving with a `Result` too), `menu(host, menu)` (its builder now `ViewMenuBuilder`: the documented members alone), `settings`, `groupBy`, `properties`, `colors`, `propertyMeta`, the rule "write only from what the user does, never while drawing".

### Who needs each member of the host (the trim)

The one moment a member can go without another major is this one, so the host keeps what a view needs now and nothing else. Members the kit's components need and a view does not are read by the kit through an internal part of the host (`hostTools(host)`, reading the host's `Symbol`-keyed part: carried by a spread, not a member of the type, not documented; see *Pass the host you were given* above), added back to the host in a minor where a view asks. Every host the kit is drawn with carries it: a view's, a group's (made once per group, above), the peek's `EditorHost` (modules/peek/row.tsx, its `Value` and `ValueEditor`) and a module's `ModuleHost` where it draws values.

| Member | Needed now by | Public |
| --- | --- | --- |
| `database`, `items`, `total`, `grouping`, `listing`, `look`, `meta` | every view | yes |
| `type`, `text`, `setting` | built-in views, the page's examples | yes |
| `validateCondition` | a view writing filters (the table's filter bubble) | yes |
| `icon`, `ownIcon`, `itemProps`, `limit` | every view drawing items | yes |
| `update`, `create`, `rename`, `remove`, `move`, `open` | built-in views, the page's examples | yes |
| `setMeta`, `setFilter`, `setSort`, `setGroup`, `setGroupArrangement` (a board's columns by hand), `setHiddenProperties`, `setColorBy` | built-in views and their menus | yes |
| `notify` | built-in views, a view's handlers (*Errors*) | yes |
| `menu`'s builder: `slot.view`, `slot.custom`, `item`, `submenu`, `separator` (the item's `label`, `icon`, `run`, `checked`, `disabled`, `hint`, `danger`) | built-in views' menus, the page's documented `menu` | yes, as `ViewMenuBuilder` (Silverware Database's own type, not shared/menuslots.ts') |
| the builder's `segmented`, `actions`, `open`, the other slots, an item's `detail`, `value`, `highlight` | the place's own menus | no: the object handed to a view's `menu` has the documented members alone; an item's other fields dropped |
| `media` (open, url, upload, remove, files) | `Value`, `ValueEditor` (files) | no: kit internal (upload and remove write and delete files) |
| `current` | `ValueEditor` (files added to the value as it is now) | no: kit internal |
| `undo` | the place's own Undo | no: the place's |
| `documents`, `validateDocumentName`, `openByName`, `openMention`, `noun`, `folderSeparator` | `Value` (links, mentions), `ValueEditor` (a reference's editor) | no: kit internal |

### Signals: one source per drawing, frozen when it ends

- Each drawing gets its own source signals, set by the place while the drawing is its own and never after `endView`: its data (`drawn.source`, from the shared data signal of core/data.ts), its meta, its listing as kept, **the filter's conditions being typed** (`drawn.typed`, a signal now in place of today's plain record and `shownAgain()` after a key: a condition typed changes `items` and `listing` at once, nothing written), its look and its limit (how many items each list draws, Load more). Every signal of the host is a `computed` over these, never over the shared data signal: an ended drawing is frozen, its signals keep their last values, nothing it drew or computed runs again, and the shared signal holds nothing of it (no leak per drawing).
- **Each signal takes a new value only where what it gives changed**, so a line reading `host.type(…)`, `host.text(…)`, `host.icon(…)` or `host.itemProps(…)` draws again only where its own item or what it reads changed: `database` is the same object while what it shows is the same: core/calculating.ts gives the database a revision that moves with what it shows (the stored schema's revision where `withFormulaOptions` gave the schema as stored; else `${database.revision}:${optionsRevision}`, `optionsRevision` the JSON of each formula-options property's `options` and `optionsProblem`), and keeps its last `shown.database` object where that revision is the same; core/data.ts keeps the database's and the items' revisions apart, the database object of the last read kept where that revision is unchanged. So an item's write that changes a property's options by formula gives a new `database.value` with the new options, and one that does not keeps the same object. Nothing writes against the calculating store's database revision (*Where things are today*), so the composite revision changes no write; `items` a new array where the items changed, its unchanged items the same objects (*Items*); `total`, `listing`, `look`, `grouping`, `meta` each a `computed` giving its last value where the new one is equal (a comparison of their own: `listing` and `look` by their fields, `meta` by its JSON, `grouping` where its property and each group's key and items are the same); `itemProps(item)` reads the item, `look.value.colorBy` and the color-by property alone.
- An ended drawing's writes still go through, as today (a save it put off, a drag ending after a switch): its `update` and the others write, and its `setMeta` writes its own view's meta only. Their promises resolve once written; its frozen signals do not show them.
- What a view uses of a signal: `.value` (read while drawing, the component subscribed) and `.peek()` (read without subscribing); those two are the contract. `.subscribe()` is there (Preact's signal has it) but not supported: a subscription is the view's to end, and one left holds its drawing after it ended (a frozen signal never calls it again). A view's effects use `useSignalEffect` (cleaned up with the component); `effect` is not given (*Preact for a view*), so no effect of the kit's outlives the view.

### Items: the same object while unchanged

An item unchanged since the last read (the same key, revision, name, values and look: today's `sameItem`) is the same object in `host.items.value` across reads. `core/data.ts` keeps it so as a read lands: each item compared to the last read's of its key, the old object kept where alike (one pass, O(n)). The built-in views' `sameItem` then becomes identity (V6). `sameItem` stays internal.

How a view uses it: a line drawn as a component of its own, wrapped in the kit's `memo` (`const Line = memo(LineOf)`), is drawn again only where its props changed, each prop compared by identity (an item unchanged is the same object, so an edit of one item draws that item's line alone). `memo(Component, same?)` (views/drawn.ts) draws `Component` as a child, `h(Component, this.props)`, under a class whose `shouldComponentUpdate` is `!same(this.props, now)` (as preact/compat's `memo` does), `same(before, now)` defaulting to the props compared one by one by identity. It is not today's `drawnAnewWhen` unchanged: that one calls `Inner(this.props)` in its own render, so a signal read inside is the class's and its `shouldComponentUpdate` shadows @preact/signals' own, and the line is never drawn again by the signal (*Where things are today*). Under `memo`, the signals and hooks a line reads attach to the inner component, which draws again on its own: a memoized line draws again where a signal it read changed (`host.meta`, `host.listing`, `host.look`, the database read through `host.type`, `host.text`, `host.itemProps`; a `useSignal` or `useComputed` of its own), its props the same; the guarantee of *Signals* above is what keeps those from changing on an unrelated edit. The cost is one component more per line, measured in V6. `drawnAnewWhen` goes; views/fileseditor.tsx's `FileRow` moves onto `memo` in V3 with the built-in views' lines. `useMemo` is for one value of a component, never one per item in a loop (hooks are not called in a loop of varying length): the page says so.

### What a view keeps (its components' state)

- The promise, a floor only: a component's state (`useState`, `useRef`) lasts at least through any change of the items, a write of an item (here or anywhere), the filter typed, a read failing, Load more. After a write of the block (`setMeta`, `setFilter`, `setSort`, `setGroup`, `setGroupArrangement`, `setHiddenProperties`, `setColorBy`), another view picked and back, or SilverBullet drawing the widget or the page again, it may be lost: keep what must survive with `setMeta`. The page says it in these words and promises no loss, so a later release keeping state across a redraw (a place handed over across the widget's redraw, as `handovers` does for its UI) is no change of the contract.
- How it is today, internal (not documented as behaviour): a new drawing mounts the view anew, its state gone; the frame is keyed by the drawing. A write of the block is one, SilverBullet drawing the widget again (or `setColorBy` calling `place.render()`).
- What must survive a write of the block goes into the block with `setMeta` (kept with the page). A state kept in the window but not written (`host.kept`, promised in docs/silverware-core.md P2 for the classic contract) is not given now (decided, see the end): no built-in view needs it, and it comes in a minor once a view asks.
- The boundary around the view (*Loading, failure and errors*) is not keyed: a change of the data, of the filter being typed or of Load more never mounts the view anew.
- A module's top-level state (a variable in the module's function) is shared by every place showing the view, two databases on a page or two blocks of one; a component's is its place's own.

### Loading, failure and errors

- A view is drawn only with data: until the first read the place shows its own loading, and a database that is not there is the place's message; no view sees an empty or missing database.
- A later read that fails leaves the drawing's signals as they were; the note is the place's (as today), the view keeps what it drew.
- The place draws a view inside an error boundary (`ViewFrame`, core/viewframe.tsx): a component that throws while drawing (its first drawing too, and a kit component inside it, named as the view's) shows `The view "Names" failed: <message>` in the place's body, logged to the console; the place's bar, tools and menu, the other places on the page and the rest of the page keep working.
- One boundary per frame: where the place draws the view once per group, each group's section has its own frame, so one group's failure leaves the others drawn (as today's `Grouped`). A view drawing its groups itself (`groupBy.draws`) has one.
- The boundary is not keyed (a changed key would mount the view anew on every change, against *What a view keeps*). It holds its error in its state and, while it shows one, follows the drawing's sources (data, meta, listing, the conditions being typed, look, limit: a `computed` of them, read by the boundary): the first new value of any of them clears the error and draws its children again. A transient error recovers (a filter typed otherwise too, not only new data); the same sources never draw again (no loop). While it shows no error, the boundary draws its children as given and redraws nothing of its own as the sources change.
- `menu(host, menu)` throwing: the menu opens without the view's entries, and a notification says `The view "Names"'s menu failed: <message>`.
- A kit component drawn with a host it cannot read (*Pass the host you were given*) does not throw: it draws text, warns once in the console.
- Effects and handlers are not caught by a boundary (Preact's rule). The page gives the pattern: `try { … } catch (error) { console.error(error); host.notify(\`Could not move "${item.name}": ${error.message}\`); }`, so a handler's failure is told as the place tells its own.

### How the contract evolves

Written into the library page as the contract's rules:

- Members may be added to `host`, `HELPERS`, `ViewMenuBuilder` and a component's props in a minor release; a view written for a later minor checks a member before it uses it (`if (HELPERS.Something)`). `HELPERS.VERSION` gives Silverware Database's version (`"3.0.0"`). The one exception: the 2.x helpers gone (`editValue`, `valueNodes`, `fieldNodes`) throw the guide's message as they are read (below), so a check of one throws too; they are not members to test for.
- Pass a component only its documented props: what an undocumented prop does is not part of the contract and may change in any release. A definition's fields Silverware Database does not know are ignored (as today), so a view written for 3.2 loads on 3.1 and leaves out what it does not have there.
- Changing or removing a member, a prop or a behaviour stated here is a major release.
- **The kit's Preact is Preact 11.x and `@preact/signals` 2.x; a Preact or signals major is a major of Silverware Database.** Written into silverware-database/CLAUDE.md, and into silverware-core/CLAUDE.md as the rule for the core: a Preact or signals major in the core is a major of every plugin whose public API takes components (Silverware Database today).

### A minimal view

The example users copy: accessible (the value beside its button, never inside it: a value may draw a link or a mention), the item's props spread, lines keyed and memoized, the limit drawn, a checkbox turned with `toggle`.

```js
// Library/me/views.js: the items' names, their status edited in place
export default ({ h, useRef, useState, memo, Value, ValueEditor, LoadMore, hasEditor, toggle }) => {
  // A line drawn again only where its item (or another prop) changed
  const Line = memo(function Line({ host, item, status }) {
    const value = useRef(null);
    const [editing, setEditing] = useState(false);
    const turned = status && host.type(status).editor === "toggle";
    return h("li", host.itemProps(item),
      host.icon(item), " ", item.name, " ",
      status && h("span", { ref: value }, h(Value, { host, item, property: status })),
      status && turned && h("button", { type: "button", onClick: () => toggle(host, item, status.key) }, "Turn"),
      status && !turned && hasEditor(host, item, status) && h("button", { type: "button", onClick: () => setEditing(true) }, "Edit"),
      editing && h(ValueEditor, { host, item, property: status, anchor: value, onDone: () => setEditing(false) }));
  });
  function Names({ host }) {
    const items = host.items.value;
    const status = host.database.value.properties.find((property) => property.key === "status");
    // Its first items and Load more under them: a view not reading the limit draws every item
    return h("div", null,
      h("ul", null, host.limit.shown(items).map((item) => h(Line, { key: item.key, host, item, status }))),
      h(LoadMore, { host, items }));
  }
  return [{ name: "names", label: "Names", icon: "•", component: Names }];
};
```

## Preact for a view

Given in the kit, the one way: a module's function gets Preact with the view's parts (`export default ({ h, useState, Value }) => [ … ]`). The core's JS stays internal (docs/silverware-core-extensions.md unchanged on that point); no path to `silverware-core.js` appears in any page, so no module can load a second Preact by a path written wrong.

- From `preact`: `h`, `Fragment`, `createContext`.
- From `preact/hooks`: `useState`, `useReducer`, `useRef`, `useEffect`, `useLayoutEffect`, `useMemo`, `useCallback`, `useId`, `useContext`.
- From `@preact/signals`: `signal`, `computed`, `batch`, `untracked`, `useSignal`, `useComputed`, `useSignalEffect`.
- Not given (each a promise kept for a major if given): `render`, `hydrate`, `options`, `createPortal`, `Component`, the JSX runtime, `effect`, `createModel` / `useModel`, `Signal` as a class, preact/compat's `memo` (the kit's own `memo` is given instead, *the kit* below: the same use, Silverware Database's semver). Added in a minor where a view needs one.
- No JSX in a space (no build): `h(tag, props, ...children)`. A tip in the page: a module may bring `htm` of its own bound to the kit's `h` (`htm.bind(h)`); a copy of Preact or React of its own never (its hooks fail in our tree, its signals are not ours).
- A module giving views is written as a function (`export default (HELPERS) => [ … ]`) to get them. For views a plain array is refused (without the kit a component has no `h`, and a Preact of the module's own is never right): `defineViews` given an array tells `Silverware Database: views are given by a function, export default (HELPERS) => [ … ]: see "Your own views" in Silverware Database's page` and defines none of it. Types and converters still take a plain array (`listOf` keeps it for them; `defineViews` checks before it).

## Public components and functions (the kit)

What a module's function is given (`HELPERS`, the name kept as for types and converters), `views/kit.ts` (today's `views/helpers.ts`). The kit's components are the built-in views' own, under their public names and props: the internals are renamed to the public shape (`DrawnValue` becomes `Value` with `files` a prop of its own, `DrawnField` becomes `Field`, `ValueEditor`'s `of` and `show` become `property` and `onDone`), and the built-in views use that shape. All take `host` as a prop (no context: the built-in views call `Value`, `Field` and `Pill` as plain functions in loops, `Value({ … })`, for their cost, item 21, where a context's hook would be counted per call). Hence a rule for the internals: **`Value`, `Field` and `Pill` have no hooks** (a hook would attach to the caller); `ValueEditor` and `LoadMore` have hooks and are drawn as components (`h(ValueEditor, …)`), by the built-in views too.

Where a view of the user's does not yet look and behave as a built-in one: it draws values, pills, editors and Load more as they do, but it cannot take files dropped or pasted on an element of its own (the built-in table's cell does, by internals not given), nor draw a group's head or order rows by hand with the built-ins' parts; each comes in a minor once a view asks (the list under *The rule on public API*).

| Name | Props | What it draws | From |
| --- | --- | --- | --- |
| `Value` | `host, item, property, files?: "small" \| "large"` | A value as a table's cell draws it (options as pills, a share's bar, links, labels, files where `files` says how large) | views/values.tsx (`DrawnValue` renamed) |
| `Field` | as `Value` | A value standing alone (a card's line): its property's name before it where **Name in views** is on, a required one missing said so | views/values.tsx (`DrawnField` renamed) |
| `Pill` | `text, color?: 0-7 \| "#rrggbb", title?` | A pill as an option's | views/values.tsx: the public `Pill` picks the documented props alone and calls the internal one (today's `Pill`, renamed `PillDrawn`, with `mention` and the press props `role`, `tabIndex`, `onClick`, `onKeyDown` spread on its `span`, `color` required), which the built-in views keep using where they press a pill (a person's) |
| `ValueEditor` | `host, item, property: Property \| NAME, anchor: RefObject<Element> \| Element, onDone(ended: { written?: Item; result?: Promise<Result> })` | The editor of a value's type in a panel over `anchor` (a date field, the options, files…), written as it is left, nothing written that was not changed; `property: HELPERS.NAME` renames | views/editors.tsx |
| `LoadMore` | `host, items, group?` | The row of **Load N more** and how many are shown, nothing where all are; pressed (by pointer or key), the focus goes to the first item drawn | views/more.tsx (new, Preact; today's el() `moreParts`) |

Each public component reads its documented props alone (checked for each in V3 and V4): `Value` and `Field` take `host`, `item`, `property` and `files` (today's `DrawnValue` and `DrawnField` destructure theirs and spread nothing; `files` replaces their `options`), `Pill` as above, `ValueEditor` and `LoadMore` (new shapes) pick theirs and spread nothing.

`ValueEditor` in detail:

- `anchor` is read in a layout effect, after the element is mounted: a ref (`anchor: cell`) or an element. Opening it on a view's first drawing (a new item's name) works.
- `onDone` is called exactly once, as the edit ends (the editor's panel gone), never later: saved (Enter, the field left, a choice picked), `{ written, result }`: `written` the item with the value as saved, to show at once, `result` the write's promise (resolving once the host's signals show it, or refused: `isRefused(await result)`, the user told, and the item then shown as the data have it). Put aside (Esc) or left unchanged, `{}`. A view showing `written` until its data catch up (the built-in table's cell does) takes it back where `result` is refused; a view showing the data alone ignores both and is never wrong, only a round trip later. The built-in table's `Cell` keeps its value shown at once this way (`setSaved` at `onDone`, cleared where `isRefused(await result)` and the edit is still its last), so no visible change from today. This replaces today's `show()` told a second time.
- Where the property has no editor (a checkbox: `toggle`; a read-only or formula property), it draws nothing and calls `onDone({})` at once (in its layout effect). `hasEditor` says so beforehand.
- Uncontrolled: opened on `item` and `property` as given, its own until done; props changed later are not followed. To open another, key it by item and property (`key: item.key + ":" + property.key`).

Functions:

| Name | What it is |
| --- | --- |
| `NAME` | The built-in property every item has, its name (`ValueEditor` with it renames) |
| `shownValue(host, item, property)` | A value as text |
| `toggle(host, item, key)` | A checkbox turned, written at once |
| `fieldShown(host, item, property, { files })` | Whether `Field` draws anything (a card's line left out) |
| `hasEditor(host, item, property)` | Whether `ValueEditor` opens an editor for it |
| `isRefused(result)` | Whether a write's `Result` was refused |
| `memo(Component, same?)` | A component drawn again where its props changed (`same(before, now)`, by default each prop compared by identity) or a signal or hook state it read changed: a line per item (*Items*). `Component` drawn as a child of the memo's class, in place of today's `drawnAnewWhen` |
| `OWN_SCROLL` | Props for a box whose scroll the view keeps itself (`h("div", { ...OWN_SCROLL, class: "lanes" })`); every other scrolled box is kept by the place, by its place among the view's elements |
| `applyItemProps(element, props)` | `itemProps`' attributes put on an element a view draws itself (the own-DOM port of the migration guide), those of before taken off |
| `VERSION` | Silverware Database's version: `export const VERSION = "3.0.0"` in silverware-database/src/version.ts (*Since (2026-12-11):* `"2.0.0"` until the release, the version the library page has), as Silverware Core's in its src/api.ts, check-build (scripts/versions.mjs) failing where it is not the library page's `version:` |

Plus Preact's members (above). Gone, as stubs through 3.x: `editValue`, `valueNodes`, `fieldNodes` are getters of `HELPERS`, not enumerable, that throw `HELPERS.editValue is gone in Silverware Database 3.0: see "Moving a view to 3.0" in its library page` as they are read. A 2.x module naming one (`({ h, editValue }) => …`) then fails as its function runs, and `listOf` tells it (`the definitions' function failed: HELPERS.editValue is gone…`) before any view is drawn, the clearest place; a module spreading `HELPERS` does not read them (not enumerable). Removed in 4.0.

The rule on public API: the kit gives only what a view needs now, each member under Silverware Database's semver (added a minor, changed or taken a major). Not given now, internal until a view asks: `GroupHead`, `RowGrip` / `useRowDrag` (order by hand), `Popover`, `PropertyIcon`, `OptionPill`, `sameItem`, an item's color as data (`itemColor`), files taken on a view's own element (`takeFiles` / `uploadInto`: the built-in table's cell takes files dropped or pasted on it, a user's view cannot on its own elements; files are added through `ValueEditor` of a files property). The kit is reached only through `defineViews` (the one public way, *Extensible from outside*), never as an export of `silverware-database.js`.

## Validation

`validateView` (core/views.ts) as today, a mistake shown in a notification and the definition left out, the others defined:

- `component` must be a function: `the view "names" has no component`.
- A definition with `render` and no `component`: `the view "names" is written for Silverware Database 2 (render(host, element)): give it a component, see "Moving a view to 3.0" in Silverware Database's page`.
- A definition with both: `component` is used, `render` ignored without a notification.
- Views given as a plain array, not a function: none defined, the message of *Preact for a view*.
- `setMeta` refuses the place's own keys, core/statekeys.ts' `STATE_KEYS` as the code names them (`filter`, `sort`, `groupBy`, `groupOrder`, `groupHidden`, `groupHideEmpty`, `colorBy`, `hiddenProperties`, `shownProperties`): nothing written, its promise resolving with a refused `Result` (`isRefused`), the user told `the view "names" cannot write "filter" with setMeta: use setFilter` (the method named per key; `groupOrder`, `groupHidden`, `groupHideEmpty`: `setGroupArrangement`; `hiddenProperties`, `shownProperties`: `setHiddenProperties`). A call with refused and allowed keys writes none of them.
- `folded` is not refused: the groups folded stay the view's own meta (`<view>.folded`, as today), written by views/groups.tsx `setFolded` through `setMeta` wherever groups are drawn (the place's `Grouped` for a view drawn per group, the table, board and timeline drawing their own). The page says: where Silverware Database draws a view's groups, it keeps those folded under `folded` in the view's meta; a view drawing its groups itself may keep its own there or under a key of its own. `setFolded` reads `host.meta.peek()` in place of `getMeta`, and its `refresh()` goes (the block's write draws anew).
- At run time: *Loading, failure and errors* above.

## Built-in views and the place

- `Body` (core/placechrome.tsx) renders the drawing's `ViewFrame` (core/viewframe.tsx), keyed by the drawing (a new drawing alone mounts anew): the error boundary (not keyed: its error cleared by the first new value of the drawing's sources, *Loading, failure and errors*), the view's component (or `Grouped`, a component now), and a layout effect that puts the scroll and the focus back after each drawing of the frame's tree (*Since (2026-12-11):* superseded by *Decided during V* 10: the place puts them back after a drawing it asked, `DatabasePlace.settle`). Since a part subscribed on its own draws later in the same queue than the frame, the effect does its work once the queue is done (`afterDrawn`, shared/afterdrawn.ts) and only where the drawing is still the place's. Focus and Load more's focus find items by `itemProps`' mark (today's `data-item`, `data-group`, `data-in-group`, names unchanged and internal).
- `placeHost` makes the drawing's own sources (data, meta, listing, the conditions being typed, look, limit) and the host's `computed`s over them once per drawing, the host carrying the kit's part under its `Symbol` key; a condition typed sets `drawn.typed`'s signal (no `shownAgain()`); the place sets the sources while the drawing is its own; `updateWith`, `drawnNow` around `update()` and `instance` go: a change of the data is a new value of the drawing's source, nothing called. A write's promise resolves after the read it asks (`place.refresh()`, as `refreshed()` does today) has set the source.
- `endView` stops setting the drawing's sources and makes the body inert as today; the drawing stays shown until the place draws anew (Preact keeps it, so no still copy of the view's). The place's own still copy when it is let go (`destroy`) stays.
- `core/groups.tsx`: `Grouped` a component, a section per group, each `<ViewFrame>` with the group's host (made once per group key per drawing, *The new contract*), its own boundary; folding by `setFolded` as today.
- `core/calculating.ts`: the database's revision moving with what it shows (its formula options), its last `shown.database` object kept while that revision is the same (*Signals*). `core/data.ts`: the database's and the items' revisions kept apart, the database object kept while its revision is the same; items kept as the same objects while alike (*Items*).
- `refresh()` goes from every caller (tsc names them): views/groups.tsx `setFolded`, views/spans.ts and timeline.tsx's scale (the meta written changes `host.meta`, which draws), and views/order.tsx's drag whose row was drawn away (`drag.ended()` releases `useRowDrag`'s frozen snapshot, which draws the data as they are).
- views/builtin/table.tsx `Cell`: its optimistic value by `onDone`'s `written`, taken back where `isRefused(await result)` and the edit is still its last (`edits.current === turn`), in place of `show()` told twice.
- modules/peek/row.tsx: `Value` and `ValueEditor` under their public names and props, the peek's `EditorHost` made with the kit's part (`withTools`, internal), `onDone` in place of `show`.
- `menu(host, menu)` given a `ViewMenuBuilder` made from the place's builder with the documented members alone (an item's other fields dropped); the place's own menus keep shared/menuslots.ts' builder.
- Each built-in view (views/builtin/) its component reading the host's signals and the kit under its public names; `preactView`, `Given`, `AsGiven` go; `drawnAnewWhen` goes, replaced by `memo` in views/drawn.ts (the kit's: the component drawn as a child, *Items*), the built-in views' lines and views/fileseditor.tsx's `FileRow` on it, `sameItem` beside it (internal). scripts/manualpaint.test.ts loses `silverware-database/src/views/preactview.tsx` from `ALLOWED`; scripts/uiislands.test.ts loses `core/look.ts` and `views/more.ts` (`core/media.ts` stays: a file's preview is Silverware Assets' element, held in a ref).
- Modules (`ModuleHost`, the peek) take `ItemLooks` in the new forms too (`itemProps` attributes, `icon` a child): internal, no release weight.

## Migration guide (draft for the library page, *Moving a view to 3.0*)

> Silverware Database 3.0 draws a view of yours as a Preact component, the way it draws its own. A view gives `component` in place of `render`; Silverware Database refuses a view with `render` alone and says so in a notification. Your module's function gets Preact (`h`, the hooks, the signals) with the built-in views' parts.
>
> | 2.x | 3.0 |
> |---|---|
> | `render(host, element)` | `component: ({ host }) => …`, drawn with `HELPERS.h` |
> | `update()` | Nothing: read `host.items.value` (and the other data) while drawing, and the view draws again as they change |
> | `destroy()` | The cleanup of a `useEffect` |
> | `host.items`, `total`, `database`, `grouping` | `host.items.value`, … (`.peek()` in a handler) |
> | `host.listing.filter`, `sort`, `group` | `host.listing.value.filter`, …; `host.listing.setFilter(…)` is `host.setFilter(…)` (and `setSort`, `setGroup`, `setGroupArrangement`, `validateCondition`) |
> | `host.look.shownProperties`, `colorBy` | `host.look.value.shownProperties`, …; `setHiddenProperties`, `setColorBy` on `host` |
> | `host.look.icon(item)`, `ownIcon(value, className)` | `host.icon(item)`, `host.ownIcon(value, { class })`: Preact children now, put among an element's children (no element form) |
> | `host.look.item(item, element)` | `h("li", host.itemProps(item), …)`; on an element you draw yourself, `HELPERS.applyItemProps(element, host.itemProps(item))` |
> | `host.limit.more(items, group)`'s parts | `h(HELPERS.LoadMore, { host, items, group })` |
> | `host.getMeta(key)`, `refresh()` | `host.meta.value[key]`; `setMeta` draws the view again itself |
> | `host.document` | `document`, or the element of a `ref` |
> | `host.media.draw(…)` | `h(HELPERS.Value, { host, item, property, files: "large" })` |
> | `host.media`, `current`, `undo`, `documents`, `openByName`, `openMention` | Not given to a view: `Value` and `ValueEditor` open files, links and mentions themselves |
> | `HELPERS.editValue(host, cell, item, key, show)` | `h(HELPERS.ValueEditor, { host, item, property, anchor: cellRef, onDone })` |
> | `HELPERS.valueNodes(…)`, `fieldNodes(…)` | `h(HELPERS.Value, …)`, `h(HELPERS.Field, …)` |
>
> **The shortest port: your 2.x view kept as it is.** Your `render(host, element)` and the `update` and `destroy` it gives stay unchanged. A component gives an empty `div`, calls your `render` into it once, your `update` as the data change, your `destroy` as it goes; Preact never touches what is inside the `div`. Your view is given a host of 2.x's shape, made of 3.0's. What it cannot give, and what to use in 3.0 instead:
>
> - `limit`: every item is drawn (`limit.shown` gives them all, `limit.more` nothing); for Load more, draw `HELPERS.LoadMore` in 3.0's way.
> - `look.icon` gives no icon and `look.ownIcon` the value as text; for icons, `host.icon(item)` and `host.ownIcon(value)` in 3.0's way.
> - `media` (files), `current`, `undo`, `documents`, `openByName`, `openMention`: not given; values with files, links and mentions are drawn and opened by `HELPERS.Value` and `HELPERS.ValueEditor`.
> - `destroy` runs as the next drawing of the block is mounted (a write of the block, another view picked), not the moment the view ends: the ended drawing stays shown until then.
>
> A failure of your `render` or `update` is caught and told in a notification (`The view "Names" failed: …`), as a view of 3.0's is.
>
> ```js
> // Your 2.x view, unchanged
> function render(host, element) {
>   const list = element.appendChild(document.createElement("ul"));
>   const draw = () => list.replaceChildren(...host.items.map((item) => {
>     const line = document.createElement("li");
>     line.textContent = item.name;
>     host.look.item(item, line);
>     return line;
>   }));
>   draw();
>   return { update: draw, destroy: () => list.remove() };
> }
>
> export default ({ h, useLayoutEffect, useRef, applyItemProps }) => {
>   // 2.x's host, its members read as they are now, as 2.x's were
>   const oldHost = (host) => ({
>     get database() { return host.database.peek(); },
>     get items() { return host.items.peek(); },
>     get total() { return host.total.peek(); },
>     get grouping() { return host.grouping.peek(); },
>     get listing() { return { ...host.listing.peek(), setFilter: host.setFilter, setSort: host.setSort, setGroup: host.setGroup, setGroupArrangement: host.setGroupArrangement, validateCondition: host.validateCondition }; },
>     get look() {
>       return {
>         ...host.look.peek(), setHiddenProperties: host.setHiddenProperties, setColorBy: host.setColorBy,
>         item: (item, element) => applyItemProps(element, host.itemProps(item)),
>         // No icons as elements in 3.0: none, and an icon of yours as its text
>         icon: () => undefined,
>         ownIcon: (value, className) => Object.assign(document.createElement("span"), { className, textContent: value }),
>       };
>     },
>     // No Load more as elements in 3.0: every item drawn
>     limit: { shown: (items) => items, more: () => undefined },
>     getMeta: (key) => host.meta.peek()[key],
>     refresh: async () => {},
>     document,
>     type: host.type, text: host.text, setting: host.setting, notify: host.notify,
>     update: host.update, create: host.create, rename: host.rename, remove: host.remove, move: host.move, open: host.open, setMeta: host.setMeta,
>   });
>
>   // Your render or update run, a failure told as 3.0 tells a view's (an effect's error is not caught otherwise)
>   const run = (host, what) => {
>     try {
>       what();
>     } catch (error) {
>       console.error(error);
>       host.notify(`The view "Names" failed: ${error.message}`);
>     }
>   };
>
>   function Old({ host }) {
>     const box = useRef(null);
>     const instance = useRef(undefined);
>     const started = useRef(false);
>     // Read while drawing: the component draws again, and the second effect runs, as any of them changes
>     const seen = [host.database.value, host.items.value, host.total.value, host.grouping.value, host.listing.value, host.look.value, host.meta.value];
>     // Your render once, your destroy as the view goes (as the block's next drawing is mounted)
>     useLayoutEffect(() => {
>       const element = box.current;
>       run(host, () => { instance.current = render(oldHost(host), element) || undefined; });
>       return () => {
>         run(host, () => instance.current?.destroy?.());
>         element.replaceChildren();
>       };
>     }, []);
>     // Your update as the data change (a view giving no update drawn anew, as 2.x did)
>     useLayoutEffect(() => {
>       if (!started.current) {
>         started.current = true;
>         return;
>       }
>       const element = box.current;
>       run(host, () => {
>         if (instance.current?.update) instance.current.update();
>         else {
>           instance.current?.destroy?.();
>           element.replaceChildren();
>           instance.current = render(oldHost(host), element) || undefined;
>         }
>       });
>     }, seen);
>     return h("div", { ref: box });
>   }
>
>   return [{ name: "names", label: "Names", icon: "•", component: Old }];
> };
> ```
>
> Later, move part by part to `h` and the built-in parts (`HELPERS.Value`, `Field`, `ValueEditor`, `LoadMore`), so your view looks and behaves as the built-in ones.

## Decided during V (2026-12-11)

Taken while building V, decided by Claude (evident, to confirm at the end), each written into the code and the library page:

1. `ViewMenuBuilder.submenu` keeps a documented `value?: string`, shown after its label (the built-in calendar's and timeline's *Start: Due*).
2. `hasEditor(host, item, property)`, false for a checkbox, as `ValueEditor`'s own rules (it opens no editor there).
3. `LoadMore` is a thin public component over the parts the built-in views draw Load more with (`MoreParts`, views/more.tsx).
4. The timeline's name button is colored by the item's color without the item's mark (`data-item` is the bar's).
5. No flat host of 2.x's shape is left (revised 2026-12-11, the user's wish: the best code over less work; the coordinator's deviation 5, a flat host kept as the place's own tools' host, revoked): the place's own tools (`PlaceTools`, ⋯'s Group and Visible properties lists, Apply to all views, Undo) read the same host of signals a view is given (`peek()` as they are asked; Group's source `groupSourceOf(host)`, a snapshot of its values, its items peeked only where read; Undo the kit's part's `undo`), one host shape, the tests reading it too (no flat host of their own); nothing of 2.x's user contract is left (`render` views refused by validation with the guide's message).
6. The kit's warning for a host built by hand is said once per window and component (`Value`, `Field`, `ValueEditor`), not once per place: a kit's part knows no place.
7. `VERSION` comes to the kit from the entry (`viewKit(VERSION)`): views import nothing of src/'s root, where src/version.ts is (src/isolation.test.ts lets the entry alone read a root file).
8. Modules' looks (`ModuleHost.look`, internal) take the new forms: `icon` and `ownIcon` Preact children, `itemProps` attributes (the peek's swatch takes the color's alone, no item's mark); core/look.ts' DOM helpers and views/icons.tsx' `AsGiven` went with them.
9. The V4 UI tests check a view of 2.x and views given as a list refused by what the picker offers; the notification's text is a unit test's (index.test.ts, views.test.ts): SilverBullet's notification of the API page shows as Space Lua loads, gone before the test's page is ready.
10. Scroll and focus are put back by the place after a drawing it asked (`DatabasePlace.settle` after `drawnNow()`), not by the frame's layout effect: a view's own change of state moves neither.
11. A view's `menu` is given the whole view's host (its `grouping` the place's groups where the place draws them); the page says so.
12. A refused write in a view of the user's is a UI test (ownviews.spec.ts: the item's page written elsewhere while its editor is open), beside the unit tests.

## Changelog (draft)

```md
## 3.0.0 (YYYY-MM-DD)

- **Breaking:** views of your own (`silverware.database.defineViews`) are Preact components now: a view gives `component` in place of `render(host, element)`, reads its items as signals and draws with Preact and the built-in views' parts, all given to your module's function (`HELPERS.h`, `memo`, `Value`, `Field`, `Pill`, `ValueEditor`, `LoadMore`), so views are given by a function (`export default (HELPERS) => [ … ]`), no longer as a plain list; `editValue`, `valueNodes` and `fieldNodes` are gone, and a view's host no longer gives files, pages or undo. A view still written with `render` alone is not shown, and a notification says so. To move a view, see *Moving a view to 3.0* in the library page (the shortest way keeps your drawing as it is).
- A view of your own draws values, pills and editors exactly as the built-in views do, draws itself again as its items change (only the lines that changed, with `memo`), and a view that fails shows why in its block while the rest keeps working.
```

Plus the improvement of V6 where measured (the first drawing of a large database faster), a line of its own.

## Steps

Each part a commit or a few, built and checked as the root CLAUDE.md says (`verify` after each part, the UI tests of what it touched). Baselines are never written anew in V: a diff in them is a regression to fix.

1. **V1, the contract, the host's signals, the items' identity.** `core/view.ts` as above (the old types kept beside until V3, named `LegacyView…`, so each part builds; `ViewMenuBuilder`, `ViewMenuEntry`, `ViewMenuGroup`); `placeHost` makes the drawing's own sources (data, meta, listing, the conditions being typed as a signal, look, limit) and the host's `computed`s over them, each giving its last value where the new one is equal; the trimmed host with the kit's part under its `Symbol` key (`hostTools`); a group's host made once per group key per drawing; `icon`, `ownIcon`, `itemProps` (`class`, `className` and `style` joined; reading the item and the color-by alone), `limit.more` as data; every write resolving with a `Result`, `setMeta` refusing `STATE_KEYS` (a mixed call writing none) and writing `folded`; `core/calculating.ts` giving the database a revision that moves with its formula options and keeping its last shown object while that revision is the same; `core/data.ts` keeping the database object while its revision is the same and unchanged items as the same objects. Unit tests: the signals take a new value as the data change and keep the same one while the revisions are the same; **an item's write changes `items.value` but not `database.value`, `look.value`, `listing.value`, `meta.value` nor `grouping.value` where no group changed**; **a condition typed (not kept) changes `items.value` and `listing.value` without a write**; after `endView` a change of the data or of a typed condition changes none of the host's signals and an ended host's `computed` is not recomputed; a write from an ended host still writes its own meta; a write's promise resolves with `host.items.value` already showing it, a refused one with `isRefused` and the signals unchanged; an item unchanged across a read where another changed is the same object, a changed one a new object; `setMeta` changes `meta`, writes `folded`, resolves refused on `filter` and every other key of `STATE_KEYS` (one test per key, from the list itself), a call mixing a refused and an allowed key writing neither; `itemProps` with `own` joins `class`, `className` and `style` both ways round; `limit.shown` read while drawing draws again as Load more is pressed, `more()` from an ended drawing does nothing; **in a database with a property whose options are a formula over the items, an item's write that changes those options gives a new `database.value` with the new options, and one that does not keeps the same object** (core/calculating.test.ts and through the host); **a group's host is the same object across ten data changes** and gives its group's items, total and `create`; **an item's write in one group leaves another group's host's `items.value` and `total.value` the same objects and values**; **`hostTools({ ...host })` finds the kit's part, a host built by hand finds none**; the host's functions work taken off it; the writes' tests unchanged.
2. **V2, the place draws a component.** core/viewframe.tsx (`ViewFrame`: keyed by the drawing; the boundary not keyed, its error cleared by the first new value of any of the drawing's sources; scroll and focus put back), `Body` rendering it, `Grouped` a component with a frame per group; `present`, `updateWith`, `endView` as above; the menu catching a view's `menu` that throws and handing it a `ViewMenuBuilder`. Unit tests (core/place.test.ts ported): the focus and the scroll kept through a change; **a component's state (a counter in `useState`) kept through ten data changes with the boundary in place**, through an item's write, a condition typed and Load more (the documented floor; nothing asserted after a write of the block, which promises no loss); a grouped view, a group folded and opened (`setFolded` through `setMeta`); a view throwing on its first drawing noted in the body and the bar and menu still working; a view throwing in one group, the other groups drawn; a boundary cleared by the next data, **and by a condition typed with the data unchanged**, drawing the view once it no longer throws, and not looping where it throws on the same sources (drawings counted); a kit component throwing inside a view named as the view's; `menu` throwing, the menu opened without its entries and the user told; the builder a view's `menu` gets has no `segmented`, `actions` nor `open`, and an item's `detail` given is dropped; nothing drawn after the place is let go.
3. **V3, the built-in views as components.** Internals renamed to the public shape (`Value`, `Field`, `ValueEditor` with `property`, `anchor` in a layout effect, `onDone({ written, result })` once, nothing drawn and `onDone({})` at once with no editor); board, list, table, calendar, timeline read the host's signals and spread `itemProps`; the table's `Cell` keeps its optimistic value by `written` and takes it back where `result` is refused; the peek (modules/peek/row.tsx) on the public names, its `EditorHost` made with the kit's part; `setFolded` on `host.meta.peek()`, and `refresh()` gone from it, views/spans.ts, timeline.tsx's scale and views/order.tsx (*Built-in views and the place*); `Pill` split into the public one (documented props alone) and the internal `PillDrawn`; `memo` in views/drawn.ts (the component drawn as a child), the built-in views' lines and `FileRow` on it, `drawnAnewWhen` gone; `preactView`, `Given`, `AsGiven`, the legacy types go; manualpaint and uiislands lists lowered. Tests: views/builtin/*.test.ts ported; views/editors.test.ts: `onDone` once on a refused write with `isRefused(await result)`, once on a saved one with `written` and `result` resolving, at once on a checkbox and a read-only property, an anchor given as a ref on the first drawing; **views/builtin/table.test.ts: a refused write shows the kept value in the cell again, a saved one shows the written value at once and keeps it as the data catch up, an edit begun meanwhile not undone by the first one's refusal**; the peek's edit and refusal; `npm run test:ui:sb -- silverware-database` whole, and the rendering baselines (views, editors, menus, overlays) unchanged without `SW_BASELINES=update`; the drag tests (board, rows) and `--repeat-each 10` on the drag and focus files.
4. **V4, the kit and validation.** views/kit.ts (the components and functions above, `memo`, Preact's members, `OWN_SCROLL`, `applyItemProps`, the stubs as non-enumerable getters that throw); silverware-database/src/version.ts (`VERSION`) and scripts/versions.mjs checking it as it checks the core's; views/more.tsx; `validateView` with `component`, the message for `render`, both given; `defineViews` refusing a plain array; the kit's fallback where a host has no kit part (text, `onDone({})`, one warning). Unit tests: `validateView` (no component, `render` alone, both, a component that is no function); views given as an array refused with the message, types and converters as an array still defined; the kit's members are the very functions the built-in views import (`HELPERS.Value === Value` of views/values.tsx, `HELPERS.memo === memo` of views/drawn.ts, and the others); `Value`, `Field`, `Pill` called as plain functions outside a render do not throw (no hooks); **a list of memoized lines: one item edited draws that line alone (draws counted per line)**; **a memoized line reading `host.meta.value` (not given as a prop) draws again as `setMeta` changes it, within the drawing (memory host), its props the same**; **a memoized line with a `useSignal` of its own draws again as it is set, its props the same**; the public `Pill` given `mention`, `onClick` or `class` draws as without them (the documented props alone), `HELPERS.Pill` the public one; `Value` with a host built by hand draws text and warns once, with a spread host draws as with the host; the kit's names match the library page's tables (a member added without docs fails; the stubs listed apart); reading `HELPERS.editValue` throws the guide's message, `{ ...HELPERS }` does not, a module destructuring it is told by `listOf` with the message; `VERSION` equals the library page's version (scripts/versions.mjs' test as the core's); `src/docs.test.ts` runs the page's examples (the minimal view and the guide's port) given the kit. UI tests (ui-tests/helpers.ts' `VIEWS` rewritten as components, in SilverBullet): a view of the user's lists the items and draws again as an item is changed in another block of the page; its hooks and a `useSignal` work (the kit's Preact is the plugins'); its `ValueEditor` writes a status, and on a checkbox and a read-only property ends at once; **a refused write calls `onDone` once and the view's line shows the kept value again (its text checked)**; its `LoadMore` shows more, and pressed by keyboard gives the focus to the first item drawn; **a `Value` drawn with `{ ...host }` draws a link and follows it**; a view's `menu` entries shown and run; two databases on one page, one view throwing: its note shown, the other database edited and drawn anew, the first's bar still working; a view with `render` alone, and views given as an array, refused by a notification and the others defined; the guide's own-DOM port draws, updates as an item changes, tells a `render` that throws in a notification, and is destroyed as another view is picked.
5. **V5, the documentation.** silverware-database.md (*Your own views and types*: the contract, *Pass the host you were given* (a spread made once, `useMemo`, or the host itself, to memoized lines), *What a view keeps* (the floor alone: no loss promised after a write of the block), only the documented props of a component, *Loading, failure and errors*, the evolution rules with the stubs' exception, the kit with `memo` and the lines it saves, Preact for a view, `.value` and `.peek()` (not `.subscribe()`), views by a function only, `folded` in a view's meta, the pattern for a handler's errors, a module's state shared by its places, what a view cannot yet do as a built-in one (files dropped on its own elements, a group's head, rows ordered by hand), no test host for a user's view (try it in a space), *Moving a view to 3.0* with what its port cannot give); silverware-database/CLAUDE.md (the invariant on built-in views through `preactView` replaced; the kit's Preact version rule; the kit's components without hooks; the kit's part of a host under its `Symbol`, every host drawing the kit carrying it; `VERSION` in src/version.ts as the core's); silverware-core/CLAUDE.md (a Preact or signals major is a major of every plugin whose public API takes components); docs/silverware-preact.md (*Custom views and their helpers* replaced by what V built); docs/silverware-core.md (P2 marked replaced by V, `host.kept` not given, in a minor once a view asks); docs/silverware-core-extensions.md (a plugin's kit may carry the core's Preact members; the core's JS stays internal). The root CLAUDE.md's release rule and the `verify` line reworded as proposed under *Second review* below, once the user agrees (a rule of the user's: not changed without the word). This plan committed as docs/archive/silverware-database-views-preact.md. Docs only: no verify (the user's rule), the docs test run.
6. **V6, the first drawing's cost (overview item 21 (b)).** Drag and press listeners on the column or the list in place of each card; fewer components per card; `sameItem` as identity now that items keep it, the built-in views' lines on `memo` with identity (and its one component more per line measured against today's `drawnAnewWhen`). Measured before and after (ui-tests/bench.spec.ts, the playground's 1000 items: table, list, board; and one item edited in each, the lines drawn counted), kept only where faster, the baselines unchanged.
7. **The release**, in the joint release (decided): Silverware Database 3.0.0, the changelog as drafted, proposed with the others and waiting on the user's word; the release commit carries the library page's version line, the changelog entry and src/version.ts' `VERSION` with the bundle built from it (as the core's release does).

Estimate: V1 1.5 days, V2 1.5 days, V3 2 days, V4 1.75 days, V5 0.5 day, V6 1 day: about 8 days of work with the UI runs, 18 to 22 commits (was about 7 days and 16 to 20 before the second review: the signals kept where equal and the database kept by its revision, the typed conditions as a source, the group hosts kept, the unkeyed boundary over every source, the table's cell and the peek on `onDone`'s result, `memo`, the menu's own builder and the added tests). At today's pace of the agents, about 2 to 3 days.

## Risks

- **Scroll and focus put back too early.** A part subscribed on its own (a memoized line) draws after the frame's layout effect in the same queue; the effect therefore finishes in `afterDrawn`. A scenario of a change in a scrolled table and board, and of a focused cell, under parallel load (`--repeat-each 10`).
- **A drag cut by a drawing.** The board's and the rows' drags draw from the data they started on (`useRowDrag`, `peek()`); with signals the snapshot is the component's to keep. The drag tests of touch.spec.ts and database.spec.ts are the guard.
- **Items' identity costs a read.** Comparing each item to the last read's is one pass with today's `sameItem`; measured in V6 at 1000 items, and the built-in views' own comparisons it saves are measured with it. The `computed`s' own comparisons (`listing`, `look` by fields, `meta` by its JSON, `grouping` by its groups' keys and items) are small beside it and measured with it.
- **A line redrawn by a signal it read.** `memo` saves a line only where the signals it reads keep their values; one comparison missed (a `computed` giving an equal object anew) draws every line again, unseen by the baselines. The V1 tests of each signal kept and the V4 and V6 counts of lines drawn are the guard.
- **A line not redrawn by a signal it read** (review 3 B1): a memo calling its component in its own render, as `drawnAnewWhen` does, blocks @preact/signals' redraw. `memo` draws the component as a child; the V4 tests of a memoized line reading `host.meta` and one with a `useSignal` are the guard.
- **Errors.** Preact's boundary catches what a component throws while drawing, not what an effect or a handler throws; documented with the pattern. A module with its own Preact fails in the hooks; the boundary shows the message and the page says why.
- **A view that writes while drawing** loops (a write changes the signals, which draw again); the rule stays in the page, and the place's queue keeps one write at a time. The boundary clears its error only on a new value of a source, so a view throwing on the same sources never loops.
- **A host passed on in another shape.** A view wrapping the host in a `Proxy` or a class loses the kit's part; the kit draws text and warns rather than throwing, and the page says to pass the host or a spread of it.
- **Existing views break** at the update: no wrapper by decision. The notification names the guide; the major and the `**Breaking:**` line say it before the update; the stubs name it where a 2.x helper is read, and views given as an array are told to be given by a function.
- **The first drawing's cost** (item 21) could grow with signals per drawing; measured in V3 and V6 against today's numbers (table 512 ms, list 227, board 158 at 1000 items).

## Open questions

Decided by Claude (evident; to confirm at the end):

1. The kit comes through `defineViews`' function (`HELPERS`), not as exports of `silverware-database.js`: the one public way to extend a plugin is its `define…` functions.
2. The name `HELPERS` is kept, as for types and converters.
3. Every public component takes `host` as a prop, no context: the built-in views call the value parts as functions in loops for their cost; hence `Value`, `Field`, `Pill` have no hooks.
4. Not public now: `GroupHead`, `RowGrip`, `Popover`, `PropertyIcon`, `OptionPill`, `sameItem`, `itemColor`, files taken on a view's own element (added in a minor once a view needs one).
5. No `htm` in the core nor the kit: a tip in the page instead (a module's own, bound to the kit's `h`).
6. Preact is given in `HELPERS` (flat, beside the parts), the one way; the core's JS stays internal, no path in any page (reversed after review B1).
7. A view still written with `render` alone is refused with a message naming the guide, not drawn as a note in its place; with both, `component` wins.
8. One source signal per drawing, frozen when it ends; `effect` not given; `.value` and `.peek()` the supported members of a signal, `.subscribe()` not.
9. `itemProps(item, own?)` replaces `itemLook` and `look.item`: opaque attributes, `class` (`className` joined into it) and `style` joined; `own.group` the group the element draws the item in, marked on it; `OWN_SCROLL` and `applyItemProps` in the kit.
10. `ValueEditor`: `property` (as `Value`), `anchor` a ref or element read in a layout effect, `onDone({ written?, result? })` exactly once as the edit ends (saved: the item as saved and the write's promise; put aside or unchanged: `{}`), `{}` at once where there is no editor, `hasEditor` in the kit, uncontrolled and documented so; no `onRefused` (a refusal is `isRefused(await result)`). Reversed from "`{}` where refused" after review 2 NB1: the table's optimistic cell needs the refusal told after the edit ends.
11. A component's state lasts at least through changes of the items, writes of items, the filter typed and Load more (the boundary is not keyed); after a write of the block or a redraw by SilverBullet it may be lost, no loss promised (today a new drawing mounts the view anew, the frame keyed by the drawing: internal). Narrowed after review 3 S2.
12. Every write resolves once the host's signals show its result, or with a refused `Result` (the block's writes too, `setMeta` among them); none rejects; `isRefused` in the kit.
13. A view is drawn only with data; a failed read leaves its signals; a boundary per frame (per group where the place draws groups), not keyed, its error cleared by the first new value of any of the drawing's sources (data, meta, listing, conditions typed, look, limit); a throwing `menu` leaves its entries out and tells the user; handlers report by `host.notify`, no `reportError` member.
14. The host trimmed to what a view needs now (`media`, `current`, `undo`, the documents' and mentions' members kept internal for the kit), the kit's part under an enumerable `Symbol` key of the host (a spread carries it); a host without it gets text from `Value` and `Field`, `onDone({})` from `ValueEditor`, and one console warning.
15. Unchanged items keep their object across reads (guaranteed), so `sameItem` stays internal.
16. The internals renamed to the public shape; the kit's members are the built-in views' very functions.
17. Unknown definition fields are ignored (as today), for a view written for a later minor; evolution rules and `HELPERS.VERSION` in the page.
18. `setMeta` refuses `STATE_KEYS` alone (as the code names them), told to the user and resolving refused, a mixed call writing nothing; `folded` stays the view's own meta, written by `setFolded` through `setMeta` as today, documented.
19. The removed 2.x helpers are non-enumerable getters of `HELPERS` throwing the guide's message as they are read, through 3.x, removed in 4.0: the one exception to "check a member before using it".
20. `ownIcon(value, { class })` in place of a class parameter.
21. `host.kept` not given now: what must survive a new drawing goes into the block with `setMeta`; `kept` comes in a minor once a view asks (no built-in view needs it; a shape chosen now without a user would cost a major to change). Was the one question for the user; decided by Claude on the user's leave, 2026-12-10.
22. Every host signal takes a new value only where what it gives changed (a group host's too, narrowed to its group); the database object kept while what it shows is the same, by a revision core/calculating.ts moves with its formula options (review 3 B2).
23. The filter's conditions being typed are one of the drawing's sources (a signal in place of `drawn.typed`'s record and `shownAgain()`).
24. A group's host made once per group key per drawing; a view drawn per group does not know its group now (`host.group` in a minor once a view asks).
25. `memo(Component, same?)` in the kit, each prop by identity by default, the component drawn as a child (as preact/compat's `memo`), so signals and hooks redraw it; today's `drawnAnewWhen` goes (review 3 B1); preact/compat's `memo` and `Component` not given.
29. A component's documented props alone are the contract; what an undocumented one does may change in any release; the kit's `Pill` picks its documented props, the internal one keeps the rest (review 3 S1).
26. `menu` gets `ViewMenuBuilder`, Silverware Database's own type with the documented members alone (`slot.view`, `slot.custom`, `item`, `submenu`, `separator`), so shared/menuslots.ts can change without a Database major.
27. Views are given by a function only; a plain array of views is refused with a message naming the function form (types and converters still take an array).
28. `VERSION` is a source line (silverware-database/src/version.ts), checked by check-build against the library page as the core's is.

Nits declined:

- N5 (`notify` renamed or typed): it stays `notify`, documented as an error notification; an optional type can be added in a minor where a view needs an info one.
- N8 (a `.d.ts` or JSDoc types beside the library page): useful but not needed for 3.0; a later minor.
- None of the second review's nits declined.

Decided with the user (2026-12-10):

1. **When to release V:** in the joint release of every plugin, Silverware Database as 3.0.0.
2. **V6 inside V:** yes, item 21 (b) with item 11.

For the user: none open. (`host.kept` decided by Claude, (b), item 21 above.)

## Second review (2026-12-10): what changed

| Finding | Resolved by |
| --- | --- |
| NB1 `onDone` once, nothing on refusal | `onDone({ written?, result? })` once as the edit ends; the table's `Cell` takes its optimistic value back where `isRefused(await result)`; V3 table test of the cell's text after a refusal, V4 UI test of a user's line after a refusal. |
| NB2 boundary keyed remounts | The boundary is not keyed: it holds its error and clears it on the first new value of any of the drawing's sources (data, meta, listing, conditions typed, look, limit); V2 test of a `useState` counter through ten data changes, and of a recovery by a typed condition. |
| S1 `WeakMap` keyed by the host | The kit's part under an enumerable `Symbol` key of the host (a spread carries it); a host without it gets text and one warning; "pass the host you were given, or a spread of it" in the page; the peek's and the group hosts carry it; V1 and V4 tests of a spread host. |
| S2 other signals change object | Each host signal takes a new value only where what it gives changed; the database object kept by its own revision (core/data.ts' revisions kept apart); `itemProps` reading the item and the color-by alone; V1 test of an item's write leaving `database`, `look`, `listing`, `meta`, `grouping` as they were. |
| S3 no means to memoize a line | `memo(Component, same?)` in the kit (today's `drawnAnewWhen`); the *Items* section and the minimal example use it; `useMemo` per item warned against; V4 test of lines drawn counted. |
| S4 `setMeta` refusing `folded` | `setMeta` refuses `STATE_KEYS` alone (checked: `folded` is not among them); `folded` stays the view's meta, documented; every write (block's too) resolves with a `Result`, refused where refused; V1 and V2 tests. |
| S5 the port's 2.x host incomplete | `limit` (every item), `look.icon` (none), `look.ownIcon` (text) given; `render`, `update` and `destroy` run in a `try` telling a failure by `host.notify`; what the port cannot give and `destroy`'s timing listed in the guide; V4 UI test of a throwing `render`. |
| S6 a group's host identity | Made once per group key per drawing; same object across data changes (V1 test); a view per group does not know its group, said, `host.group` in a minor once asked. |
| S7 the typed filter as a source | `drawn.typed` a signal among the drawing's sources; V1 test of a typed condition changing `items` and `listing` without a write; the boundary clears on it too. |
| S8 the menu builder public by accident | `ViewMenuBuilder`, Database's own type with the documented members alone; in the trim table and the evolution rules; V2 test that `segmented`, `actions`, `open` and an item's `detail` are not handed on. |
| S9 a plain array cannot draw | Views given by a function only; an array refused with a message (types and converters keep it); V4 unit and UI tests. |
| B4 (first review, partly) | By NB1 above. |
| S3 (first review, partly) | By NB2 above. |
| S5 (first review, partly) | By S1 above. |
| S6 (first review, partly) | By S2 and S3 above. |
| S8 (first review, partly) | By S5 above. |
| N1 `.subscribe()` | `.value` and `.peek()` the contract, `.subscribe()` not supported, said why. |
| N2 `OwnItemProps.group` | Reworded: the group the element draws the item in, marked on it. |
| N3 `className` | Joined into `class`, as `class` is. |
| N4 `Value` in a `button` | The minimal example puts the value in a `span` beside its button, and turns a checkbox with `toggle`. |
| N5 stubs defeat presence checks | Stubs as non-enumerable getters throwing as read (a 2.x module fails at its function with the guide's message, told by `listOf`); the evolution rule names them as its one exception. |
| N6 `VERSION` and the release commit | `VERSION` a source line as the core's, check-build comparing it; the root rule's wording proposed below. |
| N7 files on a view's own element | Said under where a view of the user's does not yet behave as a built-in one, and in the list of what is not public now. |

**Proposed wording for the root CLAUDE.md** (not changed: the user's rule, to agree before V5 writes it):

- *Versions and changelogs*, today: "**A release is the last commit of a feature branch**, `chore(<scope>): release X.Y.Z`: the version line and the changelog entry, nothing else." Proposed: "**A release is the last commit of a feature branch**, `chore(<scope>): release X.Y.Z`: the version line and the changelog entry, and where the plugin's code states its version too (Silverware Core's `VERSION` in src/api.ts, Silverware Database's in src/version.ts) that line with the bundle built from it, nothing else."
- *Commands*, the `verify` line, today: "the core's `VERSION` its library page's". Proposed: "a plugin's `VERSION` its library page's (Silverware Core's, Silverware Database's)".

## Third review (2026-12-10): what changed

| Finding | Resolved by |
| --- | --- |
| B1 `memo` as `drawnAnewWhen` blocks signal redraws | `memo` draws the component as a child under a class whose `shouldComponentUpdate` is `!same(…)` (as preact/compat's), signals and hooks attached to the inner component; `drawnAnewWhen` goes, `FileRow` moves onto `memo` in V3; the extra component per line measured in V6; the page says to spread a host once (`useMemo`) or pass it as is; V4 tests of a memoized line reading `host.meta.value` and of one with a `useSignal`, both drawn again with the same props. Today's code checked: no component under `drawnAnewWhen` reads a signal, so no bug before V (*Where things are today*). |
| B2 formula options stale under an unchanged revision | core/calculating.ts gives the database a revision that moves with its formula options (`${database.revision}:${optionsRevision}` where `withFormulaOptions` gave another object) and keeps its last shown object while that revision is the same; core/data.ts keeps by it; checked that nothing writes against that revision; V1 test of an item's write changing the options (new object, new options) and of one not changing them (same object). |
| S1 undocumented props | The rule worded "pass only the documented props; what an undocumented prop does is not part of the contract and may change in any release"; the kit's `Pill` takes `text`, `color?`, `title?` alone, the internal `PillDrawn` keeps `mention` and the press props; `Value`, `Field`, `ValueEditor`, `LoadMore` checked to read their documented props alone; V4 test of the public `Pill` and `HELPERS.Pill` naming it. |
| S2 state loss on a block write as a promise | *What a view keeps* promises the floor alone (through items' changes and writes, the filter typed, Load more), state after a write of the block or a redraw by SilverBullet "may be lost: keep what must survive with `setMeta`"; today's remount internal; V2 no longer asserts the loss. |
| S3 group hosts' signals | A group host's signals take a new value only where what they give changed, narrowed to the group; V1 test of an item's write in one group leaving another group's `items.value` and `total.value` the same. |
| Note: `refresh()` callers | `refresh()` goes from views/groups.tsx, views/spans.ts, timeline.tsx's scale and views/order.tsx (found too: a drag whose row was drawn away, now drawn by `drag.ended()` releasing `useRowDrag`'s snapshot), listed in *Where things are today* and V3. |
