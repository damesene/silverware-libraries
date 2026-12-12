# Silverware Table: changelog

## 4.0.0 (2026-12-12)

- **Breaking:** needs Silverware Core, installed with it, and works only with the other Silverware plugins of this release: update every Silverware plugin together with **Library: Update All**, then reload the page in the browser.
- **Breaking:** `silverware.table.defineFunctions` and `silverware.table.defineSource` are gone: call `silverware.formulas.defineFunctions` and `silverware.formulas.defineSource` (Silverware Core's) instead, which take the same definitions.
- **Breaking:** the setting *Cells with Lua expressions: delay before refreshing (ms)* (`silverware.table.expressions.refreshDelay`) is gone: cells with `${…}` reading the index refresh as soon as the page is indexed. A value set in your configuration is ignored; remove it at will.
- **Breaking:** the theme variables `--swt-color`, `--swt-font` and `--swt-border` are `--swt-cell-color`, `--swt-cell-font` and `--swt-line-color`, and the sheet view's `--swt-invalid` and `--swt-line` are `--swt-sheet-invalid` and `--swt-sheet-handle-line`: rename them in your themes and styles.
- Styling by CSS variables: a `space-style` block sets Silverware Table's colors and fonts (see *Styling*), or every Silverware plugin's at once by `--sw-*`. Its classes are internal and may change. A theme's selector is now written `[data-swt-theme="sand"]` alone (the form with `.sb-table-widget` still works).
- A conditionally formatted cell keeps its fill, color, bar, icon, bold and italic against a theme's rules on cells, hover and stripes.
- Your own functions work in Silverware Database's formula properties too; the list of functions is on Silverware Core's page.
- On a touch screen: a column's width is dragged by a handle on its tapped header (a double tap fits it to its content); a whole row's or column's selection keeps its corners, and a tap on its rings opens the selection's menu.
- A table's toolbar with no room above the header folds to its ⋯, unfolded by pointing at it or a tap; a dot on ⋯ says something in it asks for attention.
- The sheet view: a table moved alone goes onto a new sheet, with its column widths; row lines are drawn through its tables as its column lines are.
- *Maximum table height* takes text in px (`600px`) too.
- A column type's and a menu entry's `icon` take an icon of Silverware Icons (`lucide:thermometer`) or an emoji too.
- A mistake in what your script defines shows in a notification until you close it, naming the pages calling the function with a button opening each; when SilverBullet loads Space Lua again, your definitions stay until it has loaded, those no script gives again taken off then.
- Fixes: a header held at the view's top as the page scrolls past its table; the sheet's tabs and toolbar clear of a docked bar and of the space tree; the on-screen keyboard and a cell's edit on a phone; a large pivot's question asked as SilverBullet's dialog; a conditional format's Color and Style no longer pressed by a click on their name; many smaller fixes to selection, menus and the formula help on a phone.

## 3.0.0 (2026-11-25)

- **Breaking:** needs SilverBullet 3.0 or later. On SilverBullet 2.12, use the versions kept for it in the branch `silverbullet-2.12`: add its repository, `https://github.com/damesene/silverware-libraries/blob/silverbullet-2.12/REPO.md` (*Library: Add Repository*), then remove this library and install it again from there (or change `blob/main/` to `blob/silverbullet-2.12/` in the `share.uri` of its page).

## 2.0.2 (2026-11-24)

- Settings are saved again on SilverBullet 3.0: saving any setting kept nothing before (SilverBullet 3.0 tells its configuration page another way).
- Tables keep their width and scroll sideways on SilverBullet 3.0, which now draws a table in a frame that let it grow past the text.
- On a phone, a table's toolbar and handles no longer lie over SilverBullet's space tree, where a tap on a page in the tree hit them.
- The sheet view shows its column lines in every theme, also through striped and coloured rows.

## 2.0.1 (2026-11-22)

- **Changed:** a custom function reading every argument whole declares it as `argument: "range"`; the helper `ALL_RANGES` of the first 2.0.0 is gone (write `"range"` in its place). A function by its arguments' place, `argument: (at) => …`, is as it was.
- Fixed: cells held by Lazy saving are no longer lost from the page when you come back to it before they were written.

## 2.0.0 (2026-11-22)

- **Breaking:** a custom function that reads a range (a sum or a lookup of your own) has to say so: `argument: "range"`, or by the argument's place, `argument: (at) => (at === 0 ? "range" : "value")`. Without it, a function given a range is now called once for each of its values, as a built-in one is. Add `argument` to such functions in the files you load with `silverware.table.defineFunctions`.
- Functions of one value given a range are calculated for each of its values, as in Excel 365: `TEXTJOIN(", ", TRUE, UPPER([name]))` joins the names in capitals, `IF([qty] > 10, "bulk", "single")` decides for each row. Left alone in a cell, such a result is `#SPILL!` (Show result shows its values); a table's data where one value is expected is `#VALUE!`. In an Excel file such formulas are written as array formulas.
- New functions: `IFS` and `SWITCH`, as in Excel.
- Faster formulas: a part that reads nothing of its row (`SUM([hours])` in `=[@hours]/SUM([hours])`) is calculated once, not once per row.

## 1.4.0 (2026-11-21)

- **Changed:** `silverware.table.tables(text)` (and the table custom menu entries get) gives each row's cells by the table's columns: a cell past the header, in a row longer than its header, is left out. A column's name with repeated spaces is given with one (`Unit  price` is `Unit price`); its key is the same as before.
- Deleting a column no longer removes the rows' names: a row's name stays with its row whichever column is deleted. Cells' names in that column still go with it, as Silverware Table says before.
- Faster saving in large tables: a table drawn anew after an edit keeps its look from the start instead of being restyled whole.
- Large tables with Silverware Layout installed: the rows out of view are taken out before the table is laid out again, as without it, so saving no longer lays out every row.
- Many small fixes to how cells, headers, names and metadata are written, found while rebuilding how tables are read and stored.

## 1.3.1 (2026-11-19)

- Fixed: letting go of something dragged in a dialog (a column's options), or cancelling the drag with Esc, no longer counts as a click on what lies under the pointer.
- Its thin scrollbar is now shared with every Silverware plugin; it looks as before.

## 1.3.0 (2026-11-17)

- Works with SilverBullet's next version (3.0) as well as 2.12.1: settings are saved in `Library/Config` there; a table scrolls sideways in its box, scrolls up and down again where it has a maximum height, and keeps its look at full screen where SilverBullet draws tables as cards. Your own functions, types, series, menu entries, conditions and themes go in a block on a page under `Library/` there.
- With Silverware Layout: a table placed at the left, in the middle or at the right of the text, from the menu of the bar beside it.
- Fixed: after a touch, a selection's handles no longer lie under the held header, and stay inside the table's edges in the middle of a whole row or column.
- Menus line up their icons and words, and a row of buttons wraps onto further lines on a narrow screen instead of running out of the menu; a page with tables opens faster.

## 1.2.0 (2026-11-12)

- Inserting rows and columns with +: a small dot marks each border while a cell of the table is selected or edited, and turns into a + as the pointer reaches it. Hovering a table shows none, so they stay out of the way while you write.
- Fixed: the header of a table with a maximum height no longer stays at the top of the page after the table has scrolled away.

## 1.1.0 (2026-11-12)

- With Silverware Layout: a table wider or narrower than the text, by the bar beside it; its width kept in its metadata (it needs *Store table metadata*).
- A table with a maximum height scrolls with a thin scrollbar, hidden while its header is held at the top of the page.
- Fixed: the + to add a row no longer shows over another plugin's full screen or panel (a database's peek).

## 1.0.0 (2026-11-11)

First versioned release.

- Markdown tables edited in place: cells, sorting, filtering, adding, moving and deleting rows and columns, copying and pasting with spreadsheets, column widths.
- Formulas (Excel's functions, arrays), column types, conditional formatting and themes.
- Views and pivot tables kept up to date, tables from Space Lua queries.
- Full screen and sheet view, pinned rows and columns, export to Excel.
