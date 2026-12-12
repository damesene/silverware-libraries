# Silverware Assets XLSX: changelog

## 2.0.0 (2026-12-12)

- **Breaking:** needs SilverBullet 3.0 or later. On SilverBullet 2.12, use the versions kept for it in the branch `silverbullet-2.12`: add its repository, `https://github.com/damesene/silverware-libraries/blob/silverbullet-2.12/REPO.md` (*Library: Add Repository*), then remove this library and install it again from there (or change `blob/main/` to `blob/silverbullet-2.12/` in the `share.uri` of its page).
- **Breaking:** needs Silverware Core, installed with it, and Silverware Assets 3.0.0 or later: update every Silverware plugin together with **Library: Update All**, then reload the page in the browser. Without Silverware Assets it says so.
- Styling by CSS variables (see *Styling*); they fall back on Silverware Assets' (`--swa-color`…), so restyling files by Silverware Assets' variables restyles the workbook's reader too. `--swa-xlsx-font` is the font of its controls: a sheet's cells keep the workbook's fonts. Workbook previews kept in your space are drawn once anew.
- Fixes: Esc in the reader closes the panel or view it lies in; the reader in the side panel stays drawn as its embed is drawn again or zoomed; a cell's bold kept over SilverBullet's first column.

## 1.0.2 (2026-11-19)

- The document reader scrolls with a thin scrollbar, the same in every Silverware plugin; SilverBullet's own scrollbar is unchanged.

## 1.0.1 (2026-11-17)

- A sheet keeps a spreadsheet's look in SilverBullet's next version (3.0), whose own styling of a table in an embed (striped rows, bold header, padding) no longer shows over it.
- A workbook's preview takes its corners and outline from your theme, like other files' previews, in the page, in a grid and in a grid cell's field alike (with Silverware Assets 1.0.1).

## 1.0.0 (2026-11-14)

First release.

- With Silverware Assets, an Excel workbook's (.xlsx) preview is its first sheet's first cells.
- A workbook's preview is made once and kept in your space (with Silverware Assets), shown from there on every device.
- A workbook shown full, in the side panel or enlarged is a reader of every sheet as a spreadsheet shows it (fonts, colours, borders, merged cells, frozen rows and columns), with a tab for each sheet and zoom.
- SilverBullet's shortcuts pressed in the reader do nothing there and say so.
- ExcelJS comes with the library: it works offline.
