# Silverware Table: modules isolated from the rendering

Status: done (2026-10-22)

Since step 3 of docs/silverware-core-work.md (2026-11-29) the formulas' engine is Silverware Core's, `silverware-core/src/formulas/` (imported as `silverware-core/formulas`): read `shared/formulas` below as that, the record kept as written.

Status (2026-10-22, branch `core-view-isolation`): steps 1 to 6 done but the
second renderer (*Since (2026-12-11):* none was needed: the sheet draws its
tables in SilverBullet's form, `host/silverbullet/drawn.ts`, and the one
adapter enhances them as SilverBullet's). The modules in `src/features/` are typed against `ModelHost`
and `TableInfo` (no element of the rendering); the rendering modules are the
adapter's (`host/silverbullet/modules/`, `AdapterFeature`, `TableHost`);
`isolation.test.ts` checks what types cannot (imports, selectors). Since
2026-11-21 (docs/archive/silverware-table-store-plan.md) the tables are kept by a
store apart from the core, and the model and the formulas are shared with the
other plugins (docs/archive/silverware-formulas-shared.md): *The boundary* below.

## Why

Silverware Table decorates the tables SilverBullet renders. Every module
(formulas, selection, filters, AutoFill, …) works on that DOM itself: classes
on `<td>`, elements put into cells, cells measured, rows found by `<tr>`. So a
change of SilverBullet's DOM in a new version breaks modules all over, and the
rendering cannot be swapped: the sheet of several tables needs tables drawn by
Silverware Table itself (SilverBullet keeps only the part of the page near the
view in the DOM, see silverware-table-sheets.md), and drawing them would mean
writing every module again.

## The boundary

- **Modules** (`src/features/`) work in model terms only: a table by its key
  (`WidgetInfo` without its element), a cell by its row in the markdown (the
  header 0) and its column, ranges of those. They never touch the rendered
  table: no `<table>`, `<tr>`, `<td>`, the widget, their classes, styles,
  content, size or place, nor `querySelector` on the page.
- A module may build **its own UI** as DOM (the content of a panel, a dialog,
  a bubble, a list), inside a container the core gives it (`openDialog`,
  `panel`, menus from `MenuEntry` data) and placed by the core by what it is
  anchored to in model terms (a cell, a header, the cell editor, a point).
- **The core** (`src/core/`, `controller.ts`) holds the model of each table
  shown, the view (sorting, rows hidden, their order), the cell editor's state,
  writes, menus, and routes events to the modules in model terms. It does not
  touch the DOM of the tables either: it asks **the adapter**.
- **The adapter** (`core/adapter.ts` the interface `TableAdapter`,
  `host/silverbullet/` its implementation for SilverBullet) is SilverBullet's
  binding's, handed to the core behind that interface (`core/binding.ts`): it knows the rendering. SilverBullet's adapter
  finds the tables SilverBullet rendered, applies to them what the modules
  asked for (the looks of cells, marks, outlines, handles), turns DOM events
  into events on cells and answers geometry; everything about SilverBullet's
  DOM is in it (with `dom.ts`). What is really rendering moves there from the
  modules: the sticky header, large tables' rows in view, long text wrapped or
  cut, columns' widths applied, pinned columns, the expand button,
  middle-button autoscroll, `${…}` cells re-evaluated. A rendering drawing
  tables itself (the sheet; later perhaps the page's tables too) is another
  adapter of the same interface. (*Built otherwise:* the sheet draws its
  tables in SilverBullet's form, `host/silverbullet/drawn.ts`, through the
  same adapter; docs/silverware-table-renderer.md weighs the page's tables.)
- **Mechanisms in the core, decisions in the modules**: the core and the
  adapter offer what a rendering can show and what events it gives, in
  general terms (a cell's display, value, marks and title; icons in a header;
  a panel at an anchor; the editor's text and caret); what to highlight,
  format or offer is the module's. Neither names a module, its classes or its
  settings in code (as CLAUDE.md asks of the core already).
- **What tables keep is read and written through the host, each module its
  own** (silverware-table/CLAUDE.md, *The mental model*): every module gets a host made
  for it (`core/modulehost.ts`), whose metadata functions (`attribute`,
  `withAttribute`, `columnAttributes`, `canStore`…, a cell's on the model too) make
  each attribute's name from the module's and its key (the store writes it
  whole: `metanames.ts`), so a
  module names no attribute whole and cannot write another's; the names of
  tables, columns, rows and cells are the core's, read and written by host
  functions. Domain code (formulas, the sheet, Excel) reads none itself: its
  module hands it what it needs (`FormulaCells`, `SheetMeta`, a table's name).
  A module uses another's data through what that one offers (`offer`,
  `offered`). The metadata setting off, the core stores nothing new
  (`withAttribute`, and a write step for cells' tags).
- **The store** (`core/store.ts`, the interface; the binding makes it,
  `TableBinding.store`) keeps the tables: the core reads a document's tables
  as models with their keys and revisions and hands it transactions (`plan`,
  `apply`, `planUndo`), never a page's text. The core imports no codec and no
  markdown (the register alone reads a text's tables, to key them); the
  markdown store (`store/markdown/`: the codec, the metadata row, hidden tags,
  page formulas, how a table is written) is the one place of the markdown's
  form, written through the page writer of `shared/pages/` alone; Copy as
  Markdown and a table's data for other plugins are the store's and the
  model's.
- **Shared with the other plugins**: the model (`shared/table/`) and the
  formulas (`shared/formulas/`) import no plugin's code (`shared/imports.test.ts`),
  so another plugin bundles them and calculates its own rows; how a formula is
  kept in a cell, the formulas module, page formulas and sources stay
  Silverware Table's. Modules use the formulas through their API
  (`shared/formulas/index.ts`) and offer each other what they make of them
  through `formulas/offers.ts`.
- A test fails when a module refers to the rendered table (its element types,
  its selectors and classes, the host's methods that hand out its elements),
  or imports the core's functions for what tables keep (a guard against
  calling them by mistake, not an enforcement).

## The types

- `TableInfo`: a table shown, in model terms (its model and revision, key,
  shape: columns, rows, whether it ends with a metadata row; pins); `WidgetInfo` is it with its rendered `<table>`, the
  adapter's.
- `ModelHost`: what the core offers the modules, in model terms only.
  `TableHost` extends it with the rendering (elements, rows as rendered, the
  cell editor's field), for the adapter's modules.
- `Feature`: the modules' hooks, without the widget (`cellMenu(info, at,
  point)`, `toolbarButtons(info)`, `action(name, info, column)` …).
  `AdapterFeature` adds the rendering's hooks (`decorate`, `tableAdded`,
  `placeRows`, `rowNeeded`, `rowsAttached`, `cellHovered` with its td).
- `CellEditor`: the editor's model (its cell, text, selection, calls);
  `RenderedEditor` adds its widget, cell and field, the adapter's.
- Order of what modules add without knowing each other: the modules' order in
  the binding (`host/silverbullet/binding.ts`), and named slots where one list takes several modules'
  entries (`CELL_MENU_ORDER` for the cell menu's groups, `HEADER_ICON_ORDER`
  for icons after a header's name).

## The API, in model terms

What replaces what the modules do on the DOM (the inventory of 2026-10-22):

- **Reading**: `shownOrder(info)` (the rows shown, display order, the header
  first), `shownText(info, ref)` (a cell's text as rendered: a link's text, a
  `${…}` result), `shownValue(info, ref)` (what sorting and filters compare:
  a type's value, the edited cell's text), `tableFor(key)`.
- **Writing by key**: `writeTable(target, change, options)` (`target` the
  table's key and revision) and the structural edits (`core/structure.ts`) by
  the table's key, rendered or not.
- **Looks of cells**: `Feature.looks(info, table)` returns what cells show and
  are (`CellLook`: `display`, text or a link, `value` for sorting, `marks`,
  `title`) and headers (`HeaderLook`: icons after the name, marks, the type
  hashtag hidden); the core merges the modules' looks in their order
  (`core/looks.ts`) and the adapter applies them. `Feature.tableLook(table)`:
  how the table looks as a whole (the theme), from its metadata (as rendered,
  before the table is read: a table of its metadata row only).
- **Marks** that change without a new rendering (the selection, the column a
  grip hovers): `host.markLayer(mark).set(key, cells)`, `tableMark`,
  `pageMark`; kept by table key and cell, so a table rendered anew shows them
  again.
- **Outlines** of ranges (copied, cut, filled, a move's target, a formula's
  references) and **handles** at a range's corner (the fill handle, the
  selection's handles), drawn by the renderer, reporting presses and drags.
- **Events** in cell terms: a press on a cell (with its keys, button, pointer
  kind, a tap told from a long press), hovering a cell, **drag sessions** that
  report the cell under the pointer (clamped to the table where asked), with
  autoscroll near the edges and Esc in the core; picking the next cell
  pressed (*Move to…*, *AutoFill to…*).
- **Panels**: a floating container a module fills, anchored to a cell, a header,
  the cell editor or a point, placed below or above where it fits, following
  scrolling, hidden when its anchor is out of view; a tip at the pointer.
- **The cell editor's state**: the cell, its text and selection, and calls to
  insert text (undoable), set the text and caret, save; an input hook.
- **The clipboard**: copy and cut of cells asked from the core (it owns the
  window's events and the active field's checks), paste into the editor.
- **Line drags** (a row's or column's grip): the core carries the lines (the
  ghost, the room opened, rows out of the document), the module says where
  they may go and writes the move.

## Order

Each step leaves `npm run verify` and the UI tests passing; the old host
methods stay until no module uses them.

1. The model API beside the old one (reading, geometry by ref, looks, marks,
   writing by key); names, metadata, export, excel, lazy, pagelinks, themes,
   history, fullScreen moved onto it.
2. Column types (looks, the editor's choice list as a panel), filters (header
   icons, the filter row as a container the module fills, its bubble a panel).
3. Selection, paste, AutoFill, grips (outlines, handles, drag sessions,
   clipboard, line drags).
4. Formulas (looks, the hint as a panel at the editor, reference outlines with
   drag handles, pointing as cell presses).
5. The rendering modules into the renderer (sticky, largeTables, longText,
   popup, autoscroll, history, expressions, the views over the window). The
   widths stayed a module: the widths are its decision (`columnWidths`), the
   adapter applies them.
6. The types split (`ModelHost`/`TableHost`, `Feature`/`AdapterFeature`,
   `CellEditor`/`RenderedEditor`), the isolation test on. Left: the sheet's own
   tables as a second renderer (variant B, kept in a stash of the branch
   `sheet-self-render`). *Since (2026-12-11):* not needed: the sheet draws
   them in SilverBullet's form (`host/silverbullet/drawn.ts`), enhanced by the
   one adapter.
