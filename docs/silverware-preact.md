# Preact for the plugins' own UI (plan, 2026-11-25)

Status: reference

*Steps* 2 to 5 built (2026-12-06, the database's data layer and its place's UI state: below, layers 1 and 2,
*As built*; the table's conditions dialog: *Steps* 4, *As built*; the board: *Steps* 5, *As built*), checkpoint C
passed (2026-12-06); *Steps* 6 and 7 built (2026-12-07 and 2026-12-08, step 10 (a) to (l), *As built* under each): every island of el() converted.
Every island's state in signals, nothing drawn by hand (step R1, 2026-12-10: *State in an island*); a database's views
Preact components given the kit (step V, 2026-12-11: *Custom views and their helpers*). On branch `silverware-core`, after Silverware
Core's first steps: Preact comes from Silverware Core (docs/silverware-core.md,
*Services* A). The work's order and progress: docs/silverware-core-work.md.
Below, "core/" is Silverware Database's src/core/; Silverware Core is named
in full. Revisits docs/archive/ui-without-framework.md (2026-11-02), whose condition for looking
again ("a plugin's own UI has a large part that changes often with its state,
and redrawing it loses focus, a field's text or a scroll") Silverware Database
now meets.

## Why

The plugins' own islands are drawn by `el()` and redrawn whole
(`replaceChildren`): a database's views, its peek, the Properties dialog, the
table's conditions and pivot dialogs, the toolbar's settings, the tags
workspace. What a whole redraw drops is put back by hand, case by case:

- a view's redraw held while a card is dragged (`Drag.pending`,
  views/builtin/board.ts, calendar.ts: `update()` deferred to the drag's end),
- the focus and scroll put back (23 uses of `activeElement` in the database's
  code alone: core/place.ts, core/groups.ts, modules/peek/panel.ts),
- what a place had open handed to the place drawn after its write
  (`handovers`, `PlaceKept`, `keptTools`, `stillCopy` in index.ts and core/place.ts),
- which parts of a dialog to redraw after a change (each dialog's `render()`,
  its preview drawn apart: conditionsdialog.ts, pivotdialog.ts), the toolbar's
  item panel lost from its item through an edit (fixed twice).

Of the 319 fixes from 2026-10-01 to 2026-11-25, about 79 are by their subjects
about state lost or kept through a redraw; roughly 15 to 25 of those were in
the plugins' own islands. The rest came from SilverBullet drawing its DOM anew,
which no framework of ours changes.

Goal: stability and less code keeping state by hand. Not speed, not fewer
lines for their own sake.

## What it does not cover

- SilverBullet's DOM, decorated: tables, CodeMirror's lines (Silverware
  Layout's grids), embeds (Silverware Assets). `el()` stays for it (*Two
  ways, one rule*). Silverware Toolbar's bar is an island of its own, placed
  by the caret: Preact.
- Pure code: shared/pages, markdown, yaml, table; the formulas (Silverware Core's); the stores.

## Two ways, one rule

At the end there are two ways to make DOM, each for its own kind, never both
for one:

- **Preact for every island of a plugin's own**: what is inside one of
  Silverware Core's overlays (a dialog, a menu, a side panel, a floating
  panel), a database's views and place, the toolbar's bar and settings, the
  tags workspace, a chart's settings, a plain confirmation. A new one is
  Preact.
- **`el()` for what is put into or onto SilverBullet's DOM**: marks and small
  nodes in its rendered tables, embeds and lines, and the controls laid on its
  widgets and measured with them at once (a table's toolbar, grips and +, a
  chart's toolbar, a grid's handles). These live by SilverBullet's rendering,
  not by a state of ours.
- **Checked**: a test (scripts/uiislands.test.ts, in `verify`) fails on a file
  that imports an element builder (shared/elements.ts, a plugin's own `e`
  helper over it) or calls `createElement`, outside the modules it lists as
  decorating SilverBullet's DOM; today's islands listed with the step that
  converts each, the list holding only decorations at the end.

## Choice

Preact with `@preact/signals` (13.5 kB / 5.7 kB gzip with hooks, 21 kB /
8.3 kB with signals, measured 2026-11-02 for Preact 11.1.1), one copy per
window in Silverware Core, pinned.

- esbuild compiles `.tsx` itself, tsc 7 checks it; the JSX options in
  tsconfig, read by every esbuild context (build and playground).
- Listeners on the elements themselves, not delegated: `stopPropagation` in
  `onKeyDown` keeps a key from SilverBullet's document listener as today.
- No Shadow DOM; classes, `data-*` and structure stay as they are.
- An update is rendered in a batch, after the code that set the state:
  measuring and focusing after a change in `useLayoutEffect` or a ref
  callback; unit tests act through `act()` (preact/test-utils) or wait for
  what is drawn (`vi.waitFor`).

Weighed: Solid (Babel for its JSX; reactivity lost silently on a destructured
prop or an early return), Lit and lit-html (templates not checked by tsc),
Svelte 5 (piloted 2026-11-02, rejected: unchecked props, +60 kB), Vue (size,
vue-tsc).

## The model: state apart from components

### Identity: the element, as today

A place's live state belongs to its element (`app.shown: Map<HTMLElement,
Shown>`, silverware-database/src/host/silverbullet/index.ts), and so does its UI state: kept on
the `Shown` record, never keyed by the block's text. Text is no identity: two
blocks written alike would share a typed filter and the focus, and an Undo of
a hand edit would bring an old state back.

It moves only where it moves today:

- **a write**: the handover (page and text written, `HANDOVER_MS` 10 s, one
  shot) hands the UI state itself to the element drawn for the new text,
  instead of a `PlaceKept` read out of the DOM;
- **the widget cache** giving back an element that wrote and went out
  (`backInPage`): the state is reset with the place, as now;
- **a place out of the page** is kept `KEPT_OUT_MS` (60 s) by `tidy`, its
  state with it.

### Three layers of state (the database)

1. **Data, one per database** (`databaseData(id)`): the schema, the items with
   their formulas' values, a problem. Fed by the calculating store's
   `onChanged` (not the index: the store already drops early changes), its
   reads serialized per database with a generation number so a late read
   never overwrites a newer one, and a timer where a formula reads the time
   (calculating.ts's moment changes values with no store event). Replaces each
   place's own reading of data and `stillCopy`. `redrawAll` stays for what it
   is for (views, types or modules defined again, settings saved, a conflict
   written), as a signal of definitions every place reads.

   *As built* (2026-12-06, step 10 (a); decided by Claude, to confirm): `core/data.ts` `DatabasesData`, one per
   window over the calculating store, each database held by its places (`use`, `release`: let go with the last, read
   anew by the next). Reads of a database one after another, a read asked while one waits to start being that one; so
   a later read lands last without a generation number. What was read is a signal (`DataState`: the data, none for a
   database missing, or a problem); a read giving the same revisions keeps the same object and tells nothing, so a
   change the index tells twice (early, then whole) updates a view once. A place follows the signal (an `effect`) and
   reads through it as it draws and after its writes (`refresh`), as before, so its view sees its own write at once;
   another place of the same database follows that read. `redrawAll` is a signal (`definitions`) every place follows.
   Two parts of the plan not taken, each for what a user would see:
   - **No timer for a formula reading the time.** A place still reads anew as it draws and refreshes (the calculating
     store keeps a calculation while its revisions and minute hold), so `TODAY()` and `NOW()` are as fresh as before;
     a timer would update such a view every minute by itself, which the library page does not promise ("calculated
     anew each time the database is shown again").
   - **`stillCopy` kept.** A place's first drawing must be in the page: the calendar (`clientWidth`, its narrow
     months) and the timeline (its scroll to today, its names' width) measure their element as they draw, and
     SilverBullet puts a widget's element in the page after `render` gives it. The data in memory shortens the time
     before the new place draws (no store read), not to nothing, and the no-blink test ("a sort written into the block
     draws the place anew with no frame of it empty") looks at the DOM each frame. It goes once the views measure
     after they are in the page (Preact's layout effects, *Steps* 5 and 6).
2. **A place's UI**: what is never written or not yet (the filter being
   typed, the filter field open, a menu open, over the window, the opener, the
   focus as an element's key and caret). Written state stays in the block's
   text (`<view>.<key>` lines, core/statekeys.ts), parsed into a signal of the
   block. **Scroll stays keyed by database and view**, as today: two blocks of
   one database share it.

   *As built* (2026-12-06, step 10 (b); decided by Claude, to confirm): `core/placeui.ts` `PlaceUi`, a plain object
   (no signal yet: no component reads it while the place is `el()`), kept as it changes: the filter's panel open, the
   field typed in (its text and caret as typed, kept on its `input`, `keyup`, `mouseup` and `select`; let go as the
   focus leaves for something else, and checked against the document's focus as the place is drawn anew or hands
   over, as before), ⋯ open at a list with the focus there, over the window, the opener. On the binding's `Shown`,
   given to its place, handed itself (`handOver` gives the object, the place before keeping a new one), anew where a
   place is made anew otherwise. `PlaceKept` and `keptTools` gone. Not taken: the written state as a signal of the
   block (`BlockState` stays a store read synchronously): nothing reads it reactively before the views are Preact
   (*Steps* 5 and 6).
3. **The peek, one per window**: the item open, the draft typed and not
   written; its item and `stale` computed from layer 1. The side panel's
   frame and width are Silverware Core's (docs/silverware-core.md, C). The peek
   module is made anew on a reload of Space Lua (`modules.stop()`): its state
   lives in the module's kept part, and the new module shows what was open.

How views and modules reach the signals: they import core types only (the
database's layers, src/isolation.test.ts), so signals reach them through
`ViewHost` / `ModuleHost`. Since step V a view's host holds its data as
`ReadonlySignal`s (core/view.ts `ViewHost`: `database`, `items`, `total`,
`grouping`, `listing`, `look`, `meta`), read by the view's component itself;
no adapter, no `update()`.

### Not data, not in signals

- **A drag going on.** HTML5 drag and drop ends when its source element
  leaves; a re-render moving a card into another column's parent remounts it.
  A dragging component renders from **a snapshot of the data frozen until
  `dragend`** (what `pending` did): a view keeps the data it drew as the
  drag starts and draws from them until it ends
  (views/builtin/board.tsx, calendar.tsx, table.tsx `frozen`), so the snapshot
  holds whatever the signals tell meanwhile.
- Write queues (`writing`, `queue`, `moves` of the peek): services.
- A `TextEditor` (shared/editor.ts): held by a ref in a container Preact
  gives no children.

### Lifecycle of a root

A root is unmounted by its owner's end, **never by its element leaving the
page**: places are kept 60 s out of view (a scroll would drop a drag's refs),
and SilverBullet renders a block twice, one element never put in the page. So
`render(null, element)` in `DatabasePlace.destroy()` (called by `tidy`, a
reload of Space Lua in `init`, `backInPage`), and by Silverware Core's
overlays as one closes. A view is a component of the place's tree (since
step V), unmounted with it; it has no `destroy()` of its own.

## Rules for code in a Preact tree

- **No imperative changes inside a tree Preact renders.** 48 `classList`
  changes in the database's code; in a converted part each becomes state.
  Another plugin changing our element (Silverware Layout on `.swd-place`)
  only on the root element, which our `render()` makes.
- **What lies over the page** goes through Silverware Core (dialogs, menus,
  side panels, `overlays.float`), never moved into the body by hand.
- **Grouped views**: core/groups.tsx `Grouped` draws a view once per group,
  each in a section with its group's host (`groupHost`), its head
  views/groups.tsx `GroupHead`; one tree, the place's, no root per section.
- Imports: `preact` (through Silverware Core) only in the layers that draw;
  the isolation tests get the rule.

## State in an island

An island is drawn once and draws itself again from its state (step R1, docs/silverware-core-work.md). No `paint()`,
no `redraw` handed down, no root rendered again by hand: `scripts/manualpaint.test.ts` counts it, file by file, and
fails on any (its list of what is left, `ALLOWED`, empty since step V).

- **Its state in signals** (`@preact/signals`, the core's): an owner (the dialog's class, the picker's model, a
  reader's function) holds a `signal` per thing it shows, and `computed` where a value is derived (what the popup's
  search finds, the picker's layout). A change is a new value (a new object, `Set` or `Map`), never one mutated in
  place: a signal tells nothing of a change inside its value. What nothing draws (a cache, a timer, a preview to end)
  stays a plain field.
- **Its parts are components**: a method of the owner drawing a part is called inside a small component
  (`function Part({ part }) { return <>{part()}</>; }`), so the signals it reads are its subscriptions and a change
  draws that part again. A dialog is handed to Silverware Core's `dialogs.open({ bar, content, footer })` as such
  parts, drawn once in the core's tree, straight in the core's body and foot boxes (a bar a plain element of the
  caller's round its part, its box with its class and role).
- **Data in, results out**: the caller passes what the island shows as arguments or props (the dialog's store, the
  rows a bar shows) and gets results by callbacks it passes (`save`, `picked`, `closed`) or a promise. A part of
  another owner (a tab of Silverware Layout's dialog) gives a `view()` reading its own signals, which the dialog's
  Save follows through its `changed()`.
- **Events from outside** reach it as a call of its owner that sets a signal (`setZoom`, `setActions`), or as a signal
  handed in and read where it draws; never as a render asked for.
- **Drawing is asynchronous**: a signal's change draws in a microtask (Preact's queue). What must follow the drawing
  (a focus on a field just drawn, a measurement, a list scrolled to its current row) goes in a layout effect of the
  component, or after the change through `afterDrawn` (shared/afterdrawn.ts: a microtask queued after the change,
  which runs after Preact's), never inside a `batch`. A unit test awaits a task (`setTimeout(0)`) or `vi.waitFor`
  before it reads what a change drew.
- **Drawn at once where the owner measures right after**: what its owner shows and places at once (the toolbar's bar,
  a menu's content given by its caller) is rendered by the owner with its new props (`render(<Rows …/>, element)`),
  its own state still signals; the guard counts those renders.
- **Shared parts**: a dialog's button is shared/button.tsx `Button` (its click's default prevented, its text or an
  icon's markup), a yes-or-no question shared/ask.ts `confirmed` (the host's `ask`, else the browser's `confirm`).
- `openPainted` (shared/dialogparts.tsx, every dialog's body and foot rendered again by its owner's `paint()`) went with
  its last callers, Silverware Assets' (R1d2). The last thing drawn by hand, the database's view contract's `update()`
  (views/preactview.tsx), went with step V (2026-12-11).

## Custom views and their helpers

Replaced by step V (docs/archive/silverware-database-views-preact.md, Silverware Database 3.0): a database's view, the user's
(`silverware.database.defineViews`) and the built-in ones alike, is a Preact component (`component: ({ host }) => …`),
drawn by the place in its body inside an error boundary (core/viewframe.tsx `ViewFrame`). Its host's data are signals
of the core's `@preact/signals` (`database`, `items`, `total`, `grouping`, `listing`, `look`, `meta`), each a new
value only where what it gives changed, so a view draws again only what changed; its writes resolve once the signals
show them. A view's module is given the kit (views/kit.ts, `HELPERS`): the core's Preact (one copy per window, never
a user's own) and the built-in views' own parts under their public names (`Value`, `Field`, `Pill`, `ValueEditor`,
`LoadMore`, `memo`, …). What went: `render(host, element)`, `update`, `destroy`, the DOM helpers (`editValue`,
`valueNodes`, `fieldNodes`, `look.icon` as an element, `limit.more` as elements), `preactView` and its manual render.
`host.kept` (docs/silverware-core.md, *API changes* P2) was not given: what must survive a write goes into the block
with `setMeta`; `kept` comes in a minor once a view asks.

## Steps

The conversions, in their order; each is a step of docs/silverware-core-work.md
(after Silverware Core, its bridge, overlays and registry).

1. **Rendering baselines** of each part before it is converted
   (docs/silverware-core-work.md, step S): its DOM, its look and geometry as
   text, its rendering stability per action (the element kept, nothing
   blinking, focus, caret and scroll kept), its cost. The conversion keeps the
   DOM, look and geometry unchanged (a difference is a decision: a theme's
   selectors, a major; never an update of a baseline in passing) and turns
   the stability tests that record today's blinks green.
2. **The database's data layer** (layer 1) and its definitions signal, under
   today's `el()` views. Worth it alone.
3. **The database's place UI** (layer 2) on `Shown`, the handover's payload,
   `keptTools` and `PlaceKept` replaced; still `el()`.
4. **The table's conditions dialog** (features/conditionsdialog.ts, 630 lines):
   its own dialog, state (rules, the one open, saved, previewed), a list that
   changes, a preview; inside Silverware Core's dialog. Shows the patterns (state,
   `act` in tests, an `el()` edge: shared/formulafield.ts) without the
   database's hard parts.

   *As built* (2026-12-06, step 10 (c); decided by Claude, to confirm): features/conditionsdialog.tsx, its content
   and foot Preact's children of Silverware Core's dialog (`Content`), drawn in the dialog's root. Its state apart from
   the components, signals made as it opens (the rules, the one open, the preview as last sampled, and `epoch`: the
   changes not typed counted), what was shown in the table and saved plain variables its callbacks read; a change draws
   what it changed, every other element kept (a value typed and a format picked: two stability tests of the dialogs'
   baselines, which failed before). A field typed in keeps its own text until a change not typed (`epoch`) shows its
   rule's value again, as the list drawn anew from the rules did (a number cleared shows its default only then). The
   focus stays where it is; where its element goes, the one taking its place by its `data-focus` takes it, else the
   list, as before. A formula's field stays shared/formulafield.ts' element in a box Preact gives no children of its
   own, made anew only where a change not typed shows another text than the one typed in it. Unit tests await what a
   press draws (`flush`) before reading it.
5. **The board** through `preactView`, with the drag snapshot.

   *As built* (2026-12-06, step 10 (d); decided by Claude, to confirm): views/preactview.tsx `preactView(data, View)`
   gives a view's `render` over the contract unchanged (`update()`, `destroy()`, no argument): the view's data taken
   from its host as it is drawn and as `update` is called (the only way data reach it), the root drawn again with them
   at once, so what the place does after `update` (its scroll, the focus) finds it drawn. `destroy` leaves a copy of
   what was drawn (nothing of it listening) as it unmounts the root, the place keeping it inert until it draws anew
   (no frame of the block empty). views/builtin/board.tsx: the board's data (`BoardData`: its columns with the cards
   each draws and Load more's parts, the properties shown, a signature of what cards are drawn from); a drag draws
   from the data it started on (`frozen`) until it ends (its `dragend`, after a drop too), what was told meanwhile drawn then; its marks
   (the card faded, the column over, the line's place) state, its bookkeeping (the item, the column it left, where it
   goes) a ref its events read. Cards and columns keyed, a card drawn anew only where its item (by its revision, name,
   values and look) or what it is drawn from changed (`drawnAnewWhen`, none of Preact's compat being in the core). The
   helpers' nodes (an item's icon, a card's lines by `fieldNodes`, a column's title and its option's pill, Load more)
   are held by elements Preact gives no children (`Holding`), until the helpers are components (*Steps* 6);
   `host.look.item` and `takeFiles` stay the helpers' own attributes and listeners on the card. Gone: `Drag.pending`,
   the redraw at the element's `dragend`, the check of the card dragged still in the page, the drawing whole by
   `replaceChildren`, the line element, the column over and the fading kept and taken off by hand. `stillCopy` stays:
   the calendar and the timeline still measure as they draw (*Steps* 6).
   *Changed* (2026-12-11, step V): `preactView`, `update()`, `destroy()` and `drawnAnewWhen` gone; the board is a
   component reading its host's signals (*Custom views and their helpers*), `Holding` gone already in step 10 (f).
   *Checkpoint C*: the board's and calendar's drag tests `--repeat-each 10`,
   the whole database suite in parallel, the rendering baselines; hand-kept state of the
   converted parts gone, not moved. Decided there: `update(snapshot)` (P2),
   and the rest of this list adjusted.
6. **The database**: list, table, calendar, timeline (grouped: several roots),
   the place's chrome (core/place.ts: switcher, filter, toolbar), the peek's
   content, the Properties dialog, the editors (views/editors.ts) through
   Silverware Core's floating, the helpers.

   *As built*, its first half (2026-12-06, step 10 (e); decided by Claude, to confirm): the list, the table, the
   calendar and the timeline through `preactView` as the board (views/builtin/*.tsx): each view's data taken from its
   host as it is drawn and as `update` is called, its rows, cells, entries and bars keyed by item and drawn anew only
   where the item or what it is drawn from changed (`drawnAnewWhen`). A row dragged by its grip (views/order.tsx,
   `RowGrip` and `useRowDrag`, the list's and the table's) draws from the data it started on until it ends, then the
   order it was let go in until its write is drawn (no frame of the row back where it was); a table's cell being edited
   alike until its edit ends (its editor is the cell's); a calendar's or a timeline's drag alike until its `dragend`.
   A view grouped that does not draw its groups itself (the list, the calendar, the timeline) is drawn once per section
   by core/groups.ts `drawGrouped`, so a root each, as planned; `drawGrouped` itself stays `el()` with the place (its
   second half). The calendar and the timeline measure only once they are in the page: the calendar at a click (its
   narrow fold), the timeline in a layout effect (a `ResizeObserver` while its box has no width yet). `stillCopy`
   stays: the place draws a view anew only after it read its settings (asynchronously), so the copy keeps the block
   drawn meanwhile; it goes with the place (the second half), not with the views. The helpers' nodes are still held by
   `Holding` (an icon, a value by `fieldNodes`, Load more, a group's head).
   *Changed*: `drawGrouped` went with the place (step 10 (f), core/groups.tsx), `Holding` with the helpers (below);
   `preactView` and `drawnAnewWhen` with step V (2026-12-11), every view a component reading its host's signals.

   *As built*, the helpers (2026-12-06, step 10 (f); decided by Claude, to confirm): a value, a field, the pills and a
   group's head drawn by Preact (views/values.tsx `DrawnValue`, `DrawnField`, `Pill`, `OptionPill`, `MissingPill`;
   views/groups.tsx `GroupHead`), the views drawing them in their own elements; `Holding` gone. The value's parts are
   functions without hooks the views call (`{DrawnField({ … })}`), not components: measured, a component of each part
   made a first drawing of 10,000 cards cost as much again. `valueNodes`, `fieldNodes` (HELPERS) and the element forms
   el() code still takes (`pill`, `optionPill`, `missingPill`, `groupHead`) render them once into a fragment
   (`nodesOf`), never while a component renders (Preact's hooks know one rendering at a time: a render inside one broke
   the views' hooks). What the host gives over the contract as DOM stays DOM: an icon (`look.icon`, `look.ownIcon`) is
   drawn as its markup (`AsGiven`), Load more's parts (`limit.more`, listeners of their own) held by `Given`; the view
   contract unchanged. A table's cell keeps its value's nodes put in by a layout effect until its editor is a component
   (the editor takes the cell, `editValue`). `drawnAnewWhen` one component, not two (its inner function called as the
   class's render). The first drawing of many items stays dearer than el()'s (the runbook's *Step 10 (f)*): Preact's own
   work per keyed item.

   *As built*, the editors (2026-12-06, step 10 (f), second sub-part; decided by Claude, to confirm): views/editors.tsx
   `ValueEditor` (a field, a list to pick from, a person's names offered, boxes for several, a link's two fields, the
   documents' search) and views/fileseditor.tsx `FilesEditor`, components; their panels floated by `useFloatPanel`
   (over Silverware Core's `overlays.float`). What an editor opened on is read once as it opens; a field's text is the
   browser's (no value of Preact's on it), a box's tick the editor's state. A table's cell draws its editor and its
   value as Preact's own children (the value by `DrawnValue`, no nodes of its own any more); `editValue` (HELPERS, the
   peek) renders `ValueEditor` into the element it is given and unmounts it before `show()`, as planned. Still el(),
   held: the names offered under a field (shared/suggest.ts, part (g)), what the media draws of a file (another's
   element, beside its row's grip, the row drawn once) and a file's menu as the core's stack takes it (an element,
   until I2). Not done: unmounting a helper's editor as its cell leaves the page (CodeMirror takes the block out of
   view and back: the editor would end where it did not before); its own ends unmount it.

   *As built*, the place (2026-12-06, step 10 (f), third sub-part; decided by Claude, to confirm): core/placechrome.tsx
   `PlaceChrome`, the place's bar (its name and count, the view's picker, the tools: filter, sort, Undo, the modules',
   ⋯), the filter's panel, its notes and the body its view is drawn into (a body each drawing, Preact giving it no
   children but the notes), drawn by core/place.ts at once (`paint`, a plain `render` of a root, no hooks) as it draws
   and as what they show changes; the tools' menus Silverware Core's through core/placemenu.ts `ToolMenu`, their
   buttons the chrome's. A view grouped is drawn in sections by Preact (core/groups.tsx), each view in a body of its
   own. **`stillCopy` gone**: a place's first drawing takes what is there already (its database's data held, here by
   the place before it, and the settings as last read, kept by the settings they were read of) and draws before the
   next frame, nothing awaited that is not done (`readQuickly`); it reads anew after, drawn again only where that
   differs. `destroy` leaves a still copy of its own as it unmounts (a reload of Space Lua, an element back after
   writing: the next place in the element replaces it as it draws). Left el(), each with its part: ⋯'s Group and
   Visible properties lists (elements of the shared menu's, with shared/menu.ts, part (g)).

   *As built*, the peek (2026-12-07, step 10 (f), fourth sub-part; decided by Claude, to confirm):
   modules/peek/panel.tsx draws what the panel shows (its top, the look's row and pickers, the properties' rows, the
   note) from the panel's own state, at once as it changes (`paint`, a plain `render` of the box's root, as the place's
   chrome; a drawing asked during one drawn after it), every element kept across drawings of one item, made anew for
   another (the root keyed by the showing). The content's field, a `TextEditor`, is the box's last child after
   Preact's; the box is the content of Silverware Core's side panel. A value is edited by `ValueEditor` in its row, kept
   through a drawing anew; a dragged row put back as the drag ends, the order let go in drawn until its move is written.
   The pickers' box a component (views/popover.tsx `Popover`, `IconChoice`). Left: Properties, with popover's el()
   form and the pills' element forms (`pill`, `optionPill`) it takes.
   *As built*, Properties (2026-12-07, step 10 (f), fifth sub-part; decided by Claude, to confirm):
   modules/properties/dialog.tsx draws the dialog's body and its foot, each a root of its own in the boxes of
   Silverware Core's dialog, from the dialog's state at once as it changes (`paint`, as the peek); `draw` the drawing
   from the draft anew (the pickers and the palette closed, the details from the draft as it is then, the focus kept),
   a text typed drawing its row's head and the foot alone from it. Every element still there kept across drawings; a
   text's field the browser's (`defaultValue`), drawn anew with the draft. shared/'s switches, segments, formula fields
   and the names offered held as elements, made once; an option's colors a Preact-drawn element opened as an overlay of
   the stack. modules/properties/formula.tsx `FormulaDetails`, drawn by the dialog's `paint`. popover's el() form and
   the pills' element forms gone; `nodesOf` local to views/values.tsx, for `HELPERS.valueNodes` and `fieldNodes`.
   Since R1c3 (2026-12-10) the peek and Properties hold their state in signals, drawn by `Part`s of the core's side
   panel and dialog, their elements by refs: `paint` and `draw` gone (docs/silverware-core-work.md, *R1c3*).
   Left of the database: its dialogs, look, media, float, icons, more and the binding's problem widget.
   *As built*, the dialogs and the rest (2026-12-07, step 10 (f), sixth sub-part; decided by Claude, to confirm): the
   conflict's dialog and Delete database's (core/conflictdialog.tsx, deletedatabase.tsx) drawn by Preact from their
   state through core/dialogparts.tsx `openPainted` (the core's dialog, its body and foot a root each, drawn at once by
   `paint`, as Properties draws); the conflict's runs of lines shared/diffview.ts' elements held (`Given`), until part
   (g). A property's icon a function the drawing calls (views/icons.tsx `PropertyIcon`), its element form gone. Left
   el() by design: what the database gives as DOM over its public view contract (core/look.ts' icons, core/media.ts'
   files, views/more.ts' Load more), the mark Silverware Core's float takes as an element (views/float.ts), the block's
   widget and its problem (the binding: a decoration of SilverBullet's DOM). Left for part (g): the settings' dialog
   (core/settings.ts: shared/tabs.ts' tabs and controls.ts' rows and switches are the whole of it) and ⋯'s two lists.
   *Changed* (2026-12-10, R1c): the conflict's and Delete database's dialogs in signals, `openPainted` gone with
   Assets' (R1d2).
7. **The others**, every island left (*Two ways, one rule*): the toolbar's
   bar, popup and settings, the tags workspace, the table's conditions'
   siblings (pivot, choices, view, function dialogs), the chart's settings,
   Silverware Assets' panels and dialogs, the viewers' readers, the plain
   confirmations, shared/formulafield.ts; until the islands test's list holds
   only decorations.

   *As built*, shared/'s parts (2026-12-07, step 10 (g); decided by Claude, to confirm): shared/menu.tsx `MenuView`
   (the menus' content: a component the core's `showMenu` draws at once as it changes, its owner's `redraw`; the entry
   `element` gone for `text`, a line in the caller's look, and `content`, Preact's children), tabs.tsx (`TabButtons`,
   `TabPanel`; a `TabBar` then, removed 2026-12-10), controls.tsx (`SettingRow`, `Switch`, `Segments`), suggest.tsx (`Suggesting`, the names
   offered as a field is typed, with `SuggestList` and the hook `useSuggestions`), formulafield.tsx (`FormulaTyping`
   with `FormulaFieldView`, `FormulaField`), diffview.tsx (`DiffRuns`) and icons.tsx' stand-in (`IconsNeeded`) are
   components; what follows a field's events is a controller of its own (a class), drawn by a view without state, so
   a Preact caller takes it by a hook and a caller not yet converted by a wrapper drawing at once. The wrappers
   (`settingRow`, `switchControl`, `segmentedControl`, `tabs`, `suggestionList`, `formulaField`, `drawDiffRuns`) render
   the component into a fragment of their own and give its element, which stays updated where the caller puts it; the
   islands test lists each with the part removing it (`WRAPPERS`). Silverware Database's settings dialog
   (core/settings.tsx), ⋯'s Group and Visible properties lists (core/groupmenu.tsx, propertiesmenu.tsx, the menu's
   `content` entries), the person field's names, its formula fields and the conflict's runs of lines use them, as do
   the table's conditions dialog's formula field. The editor's stand-in (shared/editor.ts, a `<textarea>`) stays an
   element by design: a `TextEditor`, an imperative contract as Silverware Editor's CodeMirror is, held by a ref.

   *As built*, Silverware Table's dialogs (2026-12-07, step 10 (h); decided by Claude, to confirm): choices,
   function, pivot, view, Excel, result and settings are Preact (`.tsx`), their state plain variables a `paint()`
   draws at once, through shared/dialogparts.tsx `openPainted` (moved there from Silverware Database, taking an
   `open(options)`); the wrapper `formulaField` is gone.

   *As built*, Silverware Toolbar (2026-12-07, step 10 (i); decided by Claude, to confirm): the bar (by the selection
   and docked, Turn into's list), the popup, an action's panel's frame, the gesture and snippet buttons and the
   settings dialog are Preact (`.tsx`), their state plain fields a `paint()` draws at once; the outer elements drawn
   once and placed by their owner; the kinds' contract (core/items.ts) gives VNodes; the bar's buttons kept across
   drawings, so a gesture begun goes on as another selection settles. An action's panel's content stays the action's
   own DOM (`fill(element)`). No wrapper dropped: each has callers left (Tags, Chart, Layout, Assets).

   *As built*, Silverware Tags (2026-12-07, step 10 (j); decided by Claude, to confirm): the window (its tabs, the tags'
   view, a tag's detail, the review), By page, Cleanup, the rename field and the settings dialog are Preact (`.tsx`),
   the window's and the settings' state plain fields a `paint()` draws at once through `openPainted` (its bar's
   `hidden` new, for the views' tabs), hooks only in the small fields. The modules' contract gives what a view draws
   (`View.open` giving a drawing asked at each painting, `WorkspaceHost.paint`, `TagParts.name(mark)`). A view shown
   anew is drawn anew as before; the tree's rows are kept as it is searched or walked. The wrapper `drawDiffRuns` is
   gone; the others have callers left (Chart, Layout, Assets).

   *As built*, Silverware Layout, Chart and Icons (2026-12-07, step 10 (k); decided by Claude, to confirm): Layout's
   page dialog with its Alignment and Markdown tabs, Chart's settings dialog and Icons' picker are Preact (`.tsx`),
   their state plain fields a `paint()` draws at once (the dialogs through `openPainted`); a tab of another part of
   Layout's dialog gives `draw(changed)`; the place picker's bar, mark and label drawn once and placed by their owner.
   The picker's list is drawn in view alone (docs/archive/silverware-icons-picker-speed.md): rows of a fixed height, keyed,
   the keys by index. The wrappers `settingRow` and `switchControl` are gone; `segmentedControl`, `suggestionList` and
   `tabs` have Assets' callers left (l).

   *Changed* (2026-12-10, R1a, R1b and R1d1): in (h) to (k) the state is in signals, nothing drawn by hand, drawn by
   components reading them (the table's dialogs by `Part`s of the core's dialog); `paint()` and `openPainted` gone (*State in an island*; docs/silverware-core-work.md,
   *R1a*, *R1d1*).

   *As built*, Silverware Assets' panels and dialogs, the document readers (2026-12-08, step 10 (l); decided by
   Claude, to confirm): the insert dialog, Rename and the settings window (its tabs Files, Appearance and Markdown, the
   samples and the label's, card's and link's editors) are Preact (`.tsx`), their state plain fields a `paint()` draws
   at once through `openPainted`; a tab gives `draw({ paint, readOnly })`, an editor of the samples `draw(paint)`, its
   owner drawing it again as it tells a change (no `change` event any more); a drag of a sample's property puts the
   element back where it was before the tree is drawn again. The side panel's and the enlarged view's head and body are
   Preact (`builtin/panels.tsx`), a type's view put by its own `draw` into a body Preact gives no children; the
   uploads' panels one root per document (`ui/uploadprogress.tsx`). The readers' shell is `readerShell` and
   `drawnReader` (shared/docreader.tsx: a root by design, the element a type's `full` view gives, drawn whenever its
   owner paints, never unmounted by its drawing's end: a panel's reader shares its signal with the embed it was opened
   from, and stays shown and zoomed as that embed is drawn anew, as before; the reviews' findings), DOCX's and XLSX's readers drawn from their state, the library's DOM (docx-preview's
   document, a sheet's table) in a box of their own. What is left el() is a decoration: a file's "…" on its frame
   (`ui/moremenu.ts`), its card and label, the hidden input the browser's file picker is opened by
   (`ui/filepicker.ts`). The wrappers `segmentedControl`, `suggestionList` and `tabs` are gone, and with them every
   el()-facing form of shared/: scripts/uiislands.test.ts lists decorations and DOM by design alone, its roots of
   shared/ by design alone (`ROOTS_BY_DESIGN`).

   *Changed* (2026-12-10, R1d2): their state in signals, nothing drawn by hand: the dialogs' parts `Part`s of the core's
   dialog, a tab gives `view(readOnly)` and an editor of the samples `view()`, read where the window draws them (its
   Save following a tab's `changed()`); the focus after a change by refs and `afterDrawn`; a row's file drawn by the host
   as its box is drawn; the uploads' column drawn once per document, its panels from their signals. `openPainted` gone.

## Risks

- **DOM as public surface**: kept by the baselines, not by the look tests
  (ui-tests/look compares the page, a grid's cell and the peek, not the
  views' markup).
- **Rendering**: where the conversion goes wrong is drawing, not logic; the
  baselines' look, geometry and stability tests are the guard, unit tests
  alone are not.
- **Unit tests written for synchronous drawing** (about 1300 `querySelector`
  in the tests of database, table, toolbar, tags): rewritten with their part,
  only after a UI scenario covers what they checked (the runbook's rule).
- **Two ways to make DOM**, each for its kind (*Two ways, one rule*), kept
  apart by the islands test; the rule goes into the root CLAUDE.md with
  step 2 of the runbook.
- **Effort.** The database's UI code is about 7,000 lines (place.ts 1265,
  peek 1019, Properties 1230), its tests about 10,000; steps 2 to 7 about 10
  to 14 weeks, every island converted.
- **Releases.** Converted parts change no settings, API or stored markdown:
  a minor where the rendering baselines hold.
