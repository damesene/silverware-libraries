# Silverware Layout: changelog

## 4.0.1 (2026-12-12)

- Fix: a picture or file in a grid's cell no longer shows at full size for a moment as the page opens, before it turns into its card or preview.

## 4.0.0 (2026-12-12)

- **Breaking:** needs Silverware Core, installed with it, and works only with the other Silverware plugins of this release: update every Silverware plugin together with **Library: Update All**, then reload the page in the browser.
- **Breaking:** `silverware.layout.api` is gone: the other Silverware plugins share it among themselves. Silverware Layout has no Space Lua API of its own now.
- Styling by CSS variables: a `space-style` block sets Silverware Layout's colors and font (see *Styling*), or every Silverware plugin's at once by `--sw-*`. Its classes and attributes are internal and may change.
- A grid snapped to a guide ends exactly at it, also after you let go and while you edit a cell.
- A click beside a picture or a table in a grid's cell keeps it drawn instead of showing its markdown; in a cell you are editing it leaves the cursor where it was, as the page does.
- A cell's edit refused because the cell changed meanwhile offers what you typed to copy from the notice.
- *Narrowest editor laid out (px)* takes text in px (`700px`) too.
- Fixes: a widget's handle keeps clear of the widget's own controls (a picture's … in a grid's cell can be pressed) and stays centred on it; a cell's edit kept as its grid is drawn again by another write; a text cursor over links in a cell.

## 3.0.0 (2026-11-25)

- **Breaking:** needs SilverBullet 3.0 or later. On SilverBullet 2.12, use the versions kept for it in the branch `silverbullet-2.12`: add its repository, `https://github.com/damesene/silverware-libraries/blob/silverbullet-2.12/REPO.md` (*Library: Add Repository*), then remove this library and install it again from there (or change `blob/main/` to `blob/silverbullet-2.12/` in the `share.uri` of its page).
- Fixed: of two grids written the same, a cell edited in the second was written into the first where the first was far up the page.

## 2.0.5 (2026-11-24)

- Settings are saved again on SilverBullet 3.0: saving any setting kept nothing before (SilverBullet 3.0 tells its configuration page another way).
- On a narrow screen, a widget's handle no longer lies over SilverBullet's space tree.

## 2.0.4 (2026-11-22)

- Fixed: a grid drawn before the page's styles were loaded takes the page's look (its text zoomed) once they are, instead of keeping the look it read first.

## 2.0.3 (2026-11-21)

- Fixed: grids take the page's look again when its text size changes after they are drawn (a zoom), and a grid added to the page after a zoom takes the page's look then.

## 2.0.2 (2026-11-19)

- Panels, menus and dialogs scroll with a thin scrollbar, the same in every Silverware plugin; SilverBullet's own scrollbar is unchanged.

## 2.0.1 (2026-11-18)

- A grid's cell draws quotes, headings, bold text, code and `---` as the page does: their colours, font, sizes and spacing.
- Code in a cell highlighted in its language, with Silverware Editor installed.

## 2.0.0 (2026-11-17)

- **Breaking:** the command **Silverware Layout: Page layout** is now **Silverware Layout: Settings**: a keyboard shortcut or a toolbar button that runs it by its old name needs the new one. Your settings and the widths kept in your pages stay as they are.
- Columns: type **/grid** for cells side by side, or select text and run **Wrap in grid** (as a gallery, or split into columns) or **Move to grid**, also as Silverware Toolbar buttons.
- A grid's cell edited where it is (with Silverware Editor, drawn as the page draws it); text dragged into a cell, between cells and out of them; each cell moved, added, cleared or deleted from its grip.
- A grid's columns: their widths dragged (snapping to even shares), as many as fit (Auto, with a min width), lines between or round its cells, its width and place by the bar beside it; its links show in backlinks and follow a renamed page or file.
- Where a widget stands: a table, database, chart, grid or file at the left, in the middle or at the right, from the menu of the bar beside it; a default for each kind on the new **Alignment** tab.
- Embedded files (with Silverware Assets) made wider or narrower by the same bar, in a grid's cell snapping to a quarter, a half or three quarters of it.
- Font zoom by a pinch on a touch screen, and on any device by the **This device** row of the dialog; the files a page shows zoom with the text. Both can be turned off.
- The settings dialog reworked: tabs of rows alike, ↺ takes a value of your own back, the dialog fades while you hold a slider so you see the page; guides set by sliders, with **Hold to preview** and **Restore defaults**.
- Two changes to SilverBullet's own behaviour, each can be turned off: a click on a link shown as markdown only places the cursor (Ctrl+click opens it), and grids stay plain text in the plain markdown view.
- Works with SilverBullet's next version (3.0) as well as 2.12.1: settings saved to `Library/Config` where SilverBullet keeps them there.
- Fixes: a grid's cell draws its lists, quotes, tables, blank lines and embedded pages as the page does, in your theme's look, and a click on a blank line puts the cursor where you clicked; the font zoom's label stays above a toolbar docked at the bottom.

## 1.0.0 (2026-11-12)

First release.

- A page's text width, its own or a default for every page, in px or % of the editor, set in the Page layout dialog.
- Tables (Silverware Table), databases (Silverware Database) and charts (Silverware Chart) wider or narrower than the text: drag the bar beside one, and it snaps to the text's width and to guides of your own, in px or % of the editor.
- The editor's font size for every page, and Font zoom: Ctrl + scroll makes the font larger or smaller on this device, Ctrl+0 puts it back.
- By touch on a tablet; on a phone the text and widgets keep the screen's width.
