# Silverware Table: the core and the SilverBullet adapter

The model of layers, hosts and the write pipeline is in `silverware-table/CLAUDE.md`. Here: what the core's code must keep that the code does not say. The adapter's files named below (`modules/…`, `columns.ts`, `drawn.ts`, `cells.ts`) are in `host/silverbullet/`.

## Rules for the core

- The core names no module and touches no table's DOM itself: rendering is the adapter's (`core/adapter.ts`, `host/silverbullet/`), SilverBullet DOM assumptions are `dom.ts`'s. A module-specific need becomes a generic hook or host function in `core/feature.ts`.
- Modules get the host from `modulehost.ts` (members forwarded, methods bound once, fields read live, the module's own `offer`). Metadata access per owner is `metaaccess.ts` (`ownMeta`): an owner reads and writes only its own attributes.
- `host/silverbullet/modules/` may touch the rendered DOM; the same rules about rows apply (through `TableRows`, not queries).

## Tables and their rows

- `TableRows` (`rows.ts`) keeps each table's rows as SilverBullet rendered them, taken in the MutationObserver callback before layout (`tableAdded`), so `bodyRows`/`shownRows`/`cellAt` have every row in the document or not. `renderedRows` takes a table's rows (the core's, as it pairs and enhances); a reader outside the core reads them with `readRows`, which takes nothing: Silverware Layout's provider, whose observer sees a table rendered anew before the core's, made it a known table, which no feature was then told of, and largeTables left every row to be laid out at each write (460 ms for 2000 rows). `rowNeeded` puts one back before it is measured, `rowsAttached` tells rows came back, `holdInDocument` keeps a dragged row; `placeRows` lets a feature place rows itself (largeTables).
- `scan()` compares the tables enhanced with the last scan and calls `layoutChanged` where one is gone (another page opened, a table out of CodeMirror's viewport), so what features placed for it goes.
- Tables inside the core's own floating elements (a theme preview) are not enhanced (`ownTable`).
- A table drawn by a feature (`DRAWN_CLASS`, the sheet's) stands for SilverBullet's table of its key (`tableFor`, `widgetForKey`, `shownTables`). SilverBullet's table under it, rendered anew, is only registered and `enhanced` (`covered`: laying both out cost 210 → 160 ms for 400 rows); once the drawn one goes, every such table is shown as itself (`showEnhanced`, `drawnKeys`). `STAND_IN_CLASS` copies are left out by the core.

## Writing

- Writes go through `writeTable` in the controller, on the model (the core's own too: a sorting, pins, Silverware Layout's entries); what no model expresses is the store's (`tidy`, a write's option: Format table's padding; Remove metadata's change, `TableHost.withoutStoredMetadata`: the table as its store reads it without what it keeps beyond its content); see the invariants in the parent file. Extras: `insertTable` (a new table where an `InsertPlace` says: after another or at the cursor, read as it is written, one edit, through `beforeWrite`), `deleteTable` (asks with `tableDeleteWarning`, deletes the blank line after it, other tables changed in the same edit), `editBeyond` (a cell past the last row/column, written with the table grown in one write; `claims` in WriteOptions; nothing written while empty), `takeEditor` (the editor's value saved in the caller's write), `pendingEdits` (edits a feature holds, applied to the table a write reads (`writeNow`) so any write takes them along; `tableOf(info)` is the table with them).
- `structure.ts`: structural edits as functions over `ModelHost` (rows above bottom pins, columns left of right pins: `growTo`).
- History markers (`modules/history.ts`): the editor's cursor is put outside the table before each write (after it, else before it where the edit does not start): CodeMirror keeps a cursor before text inserted at its place, which would put it in the table and show its markdown.
- `anchor.ts`: a table written keeps its top's offset in the scroller, restored after it renders anew and for `ANCHOR_MS` or until the user wheels, touches, presses or types (CodeMirror scrolled while measuring the new rendering). Not for drawn tables: their feature places them.

## The page's view and floating controls

- `viewBounds` (geometry.ts) is CodeMirror's scroller (`.cm-scroller`, below SilverBullet's top bar) even when the page is too short to scroll (`scrollParentOf` finds nothing; the window's top would put the toolbar over the top bar), cut to the visual viewport (on-screen keyboard) and less the host's panels lying over the page (Silverware Core's `page.panels.beside(view)`, SilverBullet's space tree on a phone from 3.0, measured by the core's binding, none without it: the unit tests, the playground; the controller placing again as one opens, subscribed to `page.panels.changed`, its first call as it subscribes skipped, ended by `stop()`): the toolbar hidden where it has no room beside such a panel (`swt-out-of-view`, still shown for its table), the grips within the view (`rectOf`'s `"table"` cut to it, `"view"`). A table laid over the window (position fixed) counts as in view across the window.
- The toolbar (`toolbar.ts`) is built at once and placed in the next frame; it keeps `BAR_CLEAR` clear of the + at the table's right edge and never goes out left of the view. Names in it follow the `toolbarNames` setting (`shift` by default: while Shift alone is held, `holdShift`); they are always in the ⋯ menu.
- Hovering a table includes `HOVER_ABOVE` (20 px) above its header, where its label tab is.
- **The +** (`insert.ts`): only for the table with the focus (a cell edited or selected, `focused`): a dot on each border it inserts at (`showDots`, one floating layer, rows and columns in view), turned into the + with its line when the pointer is near one (`INSERT_NEAR`), in a lane of its own beside the grips (`INSERT_LANE_*`). Hovering alone shows neither (they were in the way while writing, 2026-11-12). Its press is taken on `mousedown` (SilverBullet would put the cursor into the table) except on a line of page text the band reaches over (`inTextLine`); the band keeps its presses (and the grips follow the pointer there) with or without the focus. With no table hovered, the band is the focused table's (`focusedWidget`, as `showDots` found it), so a dot is reached from outside the table too; entering it hovers that table. Rows and columns scrolled under what is held over them (`heldBounds`) get no grip, dot or +: the controls are in `body`, so CSS cannot put the held header above them. Recomputed on scroll (`followPointer`, `showDots` in `followLayout`); none while a grip menu is open.
- `pressedWith` sets `data-swt-pointer` on `<html>`: CSS shows touch or mouse controls without modules knowing each other.
- `dialog.ts`: a feature's modal dialog keeps its keys and presses; the cell editor stays open meanwhile (`dialogOpen`: its blur is not leaving it).
- `editor.ts`: in the cell (input) or its popup (textarea in a floating panel, F2 / `toPopup`). In the popup the keys are the text's (Ctrl+arrows, Ctrl+Alt+arrows, Ctrl+Enter do nothing to the table). The popup is cut as its cell is (`shownPart`) and placed before features' `layoutChanged`, which place by it.

## Over the window (`overwindow.ts`: fullScreen, the sheet's board)

- One at a time per document (`claimWindow`/`releaseWindow`). The table stays where SilverBullet rendered it; CSS lays its box over the window (position fixed), so its scroll, sticky header and controls work as in a box. CodeMirror's scroller is a stacking context under SilverBullet's top bar, lifted while it holds such a table (`:has`).
- Rendered anew, the table is found by the same `data-pos`, else by its place among the page's tables, and shown so at once (`tableAdded`), confirmed by key once enhanced. Missing is not gone (several tables written are enhanced one by one): it ends on `pageLoaded` or after `GONE_MS` without a table of its key.
- CodeMirror removes the table from the DOM once the page under it scrolls far enough (its place in the text counts), see *Which tables are in the DOM* in the parent file.
- Letters above the header are an `OUT_OF_LINE` element per header cell (so they move with the sticky header); row numbers a fixed layer placed in `layoutChanged`.

## Sticky header and pinned rows (`modules/sticky.ts`)

- Native `position: sticky` for a table that fits its width (smooth on a phone, where a header moved after scroll events lags); `position: sticky` against its own box for one that scrolls in it (`swt-sticky-inside`; held at the view's top, no room for the toolbar, where the page has the box's top above the view: `--swt-box-top`, set by script); `position: sticky` against the box for a table laid over the window.
- Held `STICKY_GAP` (66 px, kept in step with the CSS) below the view's top, or less for a table near the page's top (`--swt-sticky-top`). Bottom rows subtract the scroller's bottom padding (`--swt-sticky-bottom`: SilverBullet's 360 px pushed them to the table's top).

## Cells and headers

- `layOutCells` (in `applyView`, after any feature replaced content) wraps each body cell's content in `div.swt-cell-content`; Silverware Table's own elements (`UI_CLASS`) stay outside. A header is always one line (`layOutHeaderCell`: `span.swt-head` with the name cut by an ellipsis and the inline icons); `OUT_OF_LINE_CLASS` elements (pin mark, width handle, fill handle) stay in the cell at its edge.
- Column widths (`applyColumnWidths`, `ColumnWidths`): with a width for every column the table is laid out by `colgroup.swt-fixed-columns` (`table-layout: fixed`, percentages), the table `sum / box` percent of its box; no cell is styled, a cell's content box is held to its cell by CSS. `columns.ts` (`ColumnLayouts`) looks at every table after layout (next frame, and on a ResizeObserver of its box): a fixed table narrower than its box was keeps each column at its header's need (at most `HEADER_FLOOR_MAX` and its width: `shrunkWidths`), and every header cut gets its name (and the cell's own title) as its `title`; all read, then all written. Where it changed the columns it says so (`AdapterContext.columnsResized`): the core places the pins again (`tableResized`) and adapter features get `columnsResized` (longText checks its cells). What a table's widths and box came to is kept (`KEPT_SHARES`) and shown at once when it is rendered anew, so a write lays it out once. With a width for only some columns, those columns' cells (and their content boxes) are styled. Measuring (`measureColumns`, `columnContentWidth`) lets go of what holds a box for the read and puts it back, all reads in one layout. The sheet's drawn tables have a colgroup of their own (`swt-sheet-cols`).
- longText (`modules/longtext.ts`) sets the limits and marks overflowed cells `swt-cut` (after layout, on resize, by a ResizeObserver, after fonts load).
- largeTables (`modules/largetables.ts`): rows out of view replaced by spacer rows, taken out in `tableAdded` before layout; header min-widths keep columns from changing as rows come in. A row held in the document stays.
- `modules/expressions.ts` re-evaluates `${…}` cells after a page is indexed, told once the index is whole (Silverware Core's host: its settled index), its setting's wait (`expressions.refreshDelay`) still kept after that.

## The sheet view (`modules/sheet.ts` + `features/sheets.ts` + `sheet/`)

Design, limits and decisions: docs/silverware-table-sheets.md. Not obvious from the code:

- The board draws each table of the sheet itself from the page's text (`drawn.ts`, cells by `cells.ts`: plain cells as text, the rest in one call of the platform's `renderer.markdownToHtml` per table), so tables SilverBullet keeps out of the DOM show too; links go to `host.navigate`.
- The grid's reach only grows while the board shows (a column widened by a write would change how many empty columns follow, and the scrollbars jumped). Rows are one height; columns are the sheet's `sheet.width.*` (kept in the sheet's first table in the page, handed over in the same edit whenever that changes) else the widest table's, capped.
- After every write and on any page change, changed tables are drawn anew at their place before insertion (else a far table scrolled the board), with a stand-in copy until enhanced (SilverBullet enhances a frame later, as settings are read through Lua). Not under a cell being edited (`putOff`).
- Empty cells: a press selects or edits them; next to a table it grows that table (`editBeyond`), elsewhere it makes a new table (`writeNew` via `insertTable`, key reserved as the editor opens). A table alone becomes `Sheet1` in the same edit. Needs the metadata setting.
- A growing table moves the others on its sheet in the same edit (`roomFor` in sheet/layout.ts, the one place of that rule; nothing moves back). Moves over another table are refused (`validatePlace`).
- Tabs switch with Ctrl+Shift+PageUp/PageDown (a browser keeps Ctrl+PageUp/PageDown). Removing a sheet moves the board to the next tab first, else its refresh would end it.
- Formulas see the sheet's addresses through `addressFrame` (translated by the formulas module, `framedOut`/`framedIn`); a formula it cannot show so stays as stored.

## Touch

- `touch-keyboard.ts` (see the parent file): on a touch screen a touch in a table takes the focus from the rest of the page (SilverBullet's text, another plugin's field in a widget; a cell's field is the table's, what lies over the page keeps it), the focus is not handed back to SilverBullet's editor after editing, the edited cell is revealed as the view resizes, and a field of its own keeps the keyboard up between two cells' fields. SilverBullet's scroll to its cursor is Silverware Core's binding's to counter (focuskept.ts), not this file's.
- `press.ts` `watchPress` tells taps and long presses (`TAP_MS`, `LONG_PRESS_MS` 550) from pointer events.
