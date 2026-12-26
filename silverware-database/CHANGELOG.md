# Silverware Database: changelog

## 3.0.2 (2026-12-26)

- Fix: a page scrolled near its end keeps its place as a filter or another setting of a view is written, on SilverBullet versions newer than 3.0.1 too.

## 3.0.1 (2026-12-18)

- Fix: leaving a filter's field by a click elsewhere, or by Esc, leaves it: the field no longer takes the focus back with its help open once the condition is written (newer SilverBullet versions brought this out).
- Fix: a view's text setting in the settings dialog looks like its number fields, and it and the fields of a cell's editors (a link, a person's Add, a reference's search) and of a new property keep their width when SilverBullet's font changes.

## 3.0.0 (2026-12-12)

- **Breaking:** needs Silverware Core, installed with it, and works only with the other Silverware plugins of this release: update every Silverware plugin together with **Library: Update All**, then reload the page in the browser.
- **Breaking:** a view of your own is a Preact component (`component`), given Preact and the built-in views' parts (`Value`, `Field`, `Pill`, `ValueEditor`, `LoadMore`) by your module's function; its data are signals and its writes say whether they were done. A view written for 2.x (`render(host, element)`) is not shown, and a notification says so: *Moving a view to 3.0* on the library page shows how to rewrite one, also keeping its own drawing as it is.
- **Breaking:** the palette's variables are named by color, full CSS colors: `--swd-palette-gray`, `-blue`, `-green`, `-yellow`, `-orange`, `-red`, `-purple`, `-pink` (were `--swd-palette-0` to `7`, each `r, g, b`); `--swd-item` is a full color (`color-mix(in srgb, var(--swd-item) 15%, transparent)`). Rename them in your styles and views. `Pill` takes a color of the palette by name (`"blue"`) or `"#rrggbb"`.
- **Breaking:** the module *Full screen* is `fullScreen`, as Silverware Table's: a `silverware.database.modules.fullscreen.enabled` you set is no longer read; set `silverware.database.modules.fullScreen.enabled` instead.
- **Changed:** a filter on a property holding several values (a multiple select, tags, files) reads each of them: `=a` keeps the items having `a` among others, `!=a` those without it (comparisons and regular expressions alike); a kept filter may show other items than before.
- The filter's fields get the same help as Silverware Table's filter: what a field understands, and the values to tick, the field's own and those of every item.
- Styling by CSS variables: a `space-style` block sets Silverware Database's colors, font and widths (see *Styling*), or every Silverware plugin's at once by `--sw-*`. Its classes are internal and may change.
- A view of your own cannot be named `layout`, `id` or `view`, which a database's block keeps for its other lines.
- Your own functions (`silverware.formulas.defineFunctions`) work in formula properties as in a table.
- A file's menu in a files cell is keyed by ↑ ↓, Home and End; the calendar's days are picked by the keys (Tab to the picked day, the arrows to another, into another month too).
- A mistake in what your script defines shows in a notification until you close it, naming the pages calling the function with a button opening each; when SilverBullet loads Space Lua again, your definitions stay until it has loaded, those no script gives again taken off then. An `icon` you define takes an SVG, an icon of Silverware Icons or a short text such as an emoji.
- Fixes: a database scrolled out of view for a minute no longer shows empty when scrolled back; the peek keeps the focus and its name through Enter and Esc, and its content is as tall as its text; the filter keeps what you type while the view is written; the properties dialog keeps what it refused marked; a formula read without the spaces around it; many smaller fixes to dragging, menus and pickers.

## 2.0.0 (2026-11-25)

- **Breaking:** needs SilverBullet 3.0 or later. On SilverBullet 2.12, use the versions kept for it in the branch `silverbullet-2.12`: add its repository, `https://github.com/damesene/silverware-libraries/blob/silverbullet-2.12/REPO.md` (*Library: Add Repository*), then remove this library and install it again from there (or change `blob/main/` to `blob/silverbullet-2.12/` in the `share.uri` of its page).
- A reference offers every page of yours: SilverBullet's own are those under `Library/`, and a template elsewhere is one of yours.
- Two blocks written the same on one page: a view picked in one is written into it wherever the other is, also far up or down the page (it was refused).
- Fixed: a card or a calendar item you drag is no longer dropped when the view refreshes under it (as it did dragging items quickly one after another).

## 1.4.2 (2026-11-24)

- Settings are saved again on SilverBullet 3.0: saving any setting kept nothing before (SilverBullet 3.0 tells its configuration page another way).
- Fixed: content typed in an item's peek as SilverBullet reloads its scripts (another plugin's settings saved) is saved, and no longer reported as lost.

## 1.4.1 (2026-11-22)

- A date or a time picked in its calendar is saved at once, its formulas shown anew; one typed is still saved by Enter or as you leave the field.
- Fixed: the item that had the focus keeps it as its view is drawn again (a change shown, a sort).

## 1.4.0 (2026-11-22)

- Formula properties: a property calculated from the item's values or the whole database (`=[@qty]*[@price]`, `=[@hours]/SUM([hours])`), made in Properties with its result shown as you type, its formula over its column; never written into the items' pages.
- A select's, a multiple select's or a person's options can be given by a formula.
- `silverware.database.items(id)`: a database's items for Space Lua, with their formulas' values.
- Load more: a view shows its first 50 items of each group, Load more shows more, so a database of tens of thousands of items stays quick; set how many in Settings, General, **Items shown at first**. The calendar's lists use it too.
- An item you add opens in the item's panel, its name selected to type over.
- Fixes: renaming an item in its panel no longer closes the panel; the panel closed on a phone leaves the page where it was; a sort, a filter or another view picked no longer makes the database blink.

## 1.3.1 (2026-11-21)

- Shares updated code with Silverware Table 1.4.0; nothing changes in use.

## 1.3.0 (2026-11-19)

- New property type **Files & media**: images, PDFs, documents, any file of your space or an address of the web, several in one value. Tables, lists and cards show them as small pictures (a PDF, Word or Excel file as its first page with Silverware Assets and its viewer), the item's panel larger; a press opens a file in Silverware Assets' side panel.
- Files are added in a small panel by the value (each with a menu: view the original, download, remove; dragged to reorder), dropped on a cell, a card or the item's panel, or pasted on a cell. Uploads go through Silverware Assets' dialog into the database's own `files` folder; each file may get a title.
- Files are kept in the item's page as wiki links, so renaming a file or the database keeps them linked, and queries read them as any link.
- Removing an item offers to delete the uploaded files only it used; deleting a database can delete its uploaded files too (a box, not ticked by default).
- Files zoom with the text where Silverware Layout zooms files.
- **Convert selection to database** reads links to files as a Files & media property.
- A table's row grip no longer takes a column of its own: it shows at the left edge of the name, on its first line, so names start close to the table's edge.
- Fixed: letting go of a dragged row (or cancelling the drag with Esc) over a name no longer starts renaming it; a file's card in a cell reacts to the pointer on the card alone, not up to the cell's end.
- Panels, the peek's sidebar and its properties box scroll with a thin scrollbar, the same in every Silverware plugin.

## 1.2.2 (2026-11-18)

- In an item's peek, files zoom with the text, as in the page.
- Headings, bold text, code and `---` in an item's content drawn as in the page.

## 1.2.1 (2026-11-18)

- Fixes: a database block shows its database once SilverBullet has indexed it (opened before that, it stayed "not found" until reloaded); moving properties quickly in the peek with Alt+↑/↓ no longer fails with "changed elsewhere"; the full screen icon works when pressed right after Esc.
- The peek's content keeps the page's line spacing and list layout.

## 1.2.0 (2026-11-17)

- Works with SilverBullet's next version (3.0) as well as 2.12.1: settings are saved in `Library/Config` there, SilverBullet's own pages (under `Library/`) are not offered as references, and your own views and types go in a `space-lua` block on a page under `Library/`.
- The peek's content is edited in Silverware Editor where it is installed (markdown highlighted, tasks you tick, lists continued, links to pages completed), drawn in your page's look.
- Images and other files in an item's content are drawn in the peek as in the page (by Silverware Assets where installed, else images alone); a link clicked there opens its page or file (Ctrl+click: a new tab).
- With Silverware Toolbar, its toolbar shows for text selected in the peek.
- A SilverBullet shortcut pressed in the peek (Ctrl+K, Ctrl+/, …) now says it does nothing there.
- With Silverware Layout: a database placed at the left, in the middle or at the right of the text, from the menu of the bar beside it.
- Fixed: a row's remove button kept its size at a smaller font; the peek's content is written when it closes after a file's view changed in it.

## 1.1.1 (2026-11-12)

- Fixed: a database's menus, value editors and suggestions show over a table's header and over other plugins' controls (a table's tab, the width handle of Silverware Layout).

## 1.1.0 (2026-11-12)

- With Silverware Layout: a database wider or narrower than the text, by the bar beside it; its width a line of its block.
- Rows follow the editor's font size, as a table's do; the grip keeps its size.
- Fixed: a table's + and a chart's toolbar no longer show over a database's peek.

## 1.0.0 (2026-11-11)

First versioned release, still in development.

- Databases of pages: an item a page, its properties the page's frontmatter.
- Shown as a table, a list or a board, or by views of your own; made, changed and undone safely.
- Converting existing markdown (lists, tasks) into items, and items copied back as tasks.
