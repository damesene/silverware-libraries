---
name: Library/damesene/silverware-assets-xlsx
tags: meta/library
version: 2.0.0
description: "Silverware Assets XLSX: Excel workbooks (.xlsx) in your pages, with Silverware Assets: a preview shows the first sheet's first cells, and a workbook shown full, in the side panel or enlarged is a reader of every sheet as a spreadsheet shows it. Works offline."
requires:
- ../silverware-core/silverware-core.md
- ../silverware-assets/silverware-assets.md
files:
- silverware-assets-xlsx.js
- silverware-assets-xlsx-init.md
- silverware-assets-xlsx-style.md
- silverware-assets-xlsx-exceljs.js
---
# Silverware Assets XLSX

Excel workbooks (`.xlsx`) your pages embed, drawn in SilverBullet, where without it they are only a card. It needs [Silverware Assets](https://github.com/damesene/silverware-libraries/blob/main/silverware-assets/silverware-assets.md), which shows your embedded files: Silverware Assets XLSX draws how a workbook looks there.

- **A preview** (`![[budget.xlsx|||{ view: preview }]]`, or previews chosen in Silverware Assets' settings) is the first sheet's first cells, drawn small, as high as your previews are. It is drawn once and kept in your space (Silverware Assets' `_silverware-assets-previews` folder): shown from there after, the workbook not read again until it changes. A click on it does what Silverware Assets' settings say (open it in a new tab, in a side panel, enlarged).
- **Full** (`{ view: full }`) is a reader of the workbook in a box of the page, scrolled inside it: a sheet as a spreadsheet shows it (the columns' letters, the rows' numbers, the cells' fonts, colours, alignment, borders and merged cells, the columns' widths, the rows and columns frozen in Excel held in view), a tab for each sheet in its bar, and zoom.
- **The side panel and the enlarged view** (a file's menu: *Open in side panel*, *Open enlarged*) are the same reader, as large as the panel. SilverBullet's shortcuts (Ctrl+K, Ctrl+/, …) do nothing while the reader has the focus (its zoom's buttons pressed); one pressed there says so.

The workbooks are read by [ExcelJS](https://github.com/exceljs/exceljs), which comes with this library (installed beside it), so it works offline. It is loaded the first time a workbook is shown, not before.

## Styling

A `space-style` block of your own (on a page under `Library/`) restyles Silverware Assets XLSX by its variables: set them on `:root` for the whole space (`html[data-theme="dark"]` for the dark look only), no `!important` needed. They style a workbook's preview and reader; any left out stays as SilverBullet has it. The same names under `--swa-` (`--swa-color`…) set Silverware Assets and its readers together, as a file's preview and its reader are one; under `--sw-` (`--sw-accent`, `--sw-background`…) they set every Silverware plugin at once (see [Silverware Core](https://github.com/damesene/silverware-libraries/blob/main/silverware-core/silverware-core.md#styling)).

| Variable | What it sets | Default |
|---|---|---|
| `--swa-xlsx-background` | The ground of its menus, dialogs, panels and bars (and text on the accent) | SilverBullet's `--root-background-color` |
| `--swa-xlsx-color` | Their text, and the tints mixed from it | SilverBullet's `--root-color` |
| `--swa-xlsx-font` | The font of its controls (a sheet's cells keep the workbook's fonts) | SilverBullet's `--ui-font` |

Its classes (`swa-xlsx-…`) are internal: they may change in any release. Style by the variables above.

```css
:root {
  --swa-xlsx-background: #f8fafc;
}
```

## Good to know

- A formula shows the value Excel saved with it: nothing is calculated, so a workbook saved by a program that does not save its formulas' values shows them empty.
- Numbers and dates are shown by their format near enough (decimals, thousands, percent, currency, dates in your browser's language), not always exactly as Excel shows them; charts, pictures, comments and conditional formatting are not shown.
- A sheet larger than 2000 rows or 100 columns shows its first ones and says so: open the file to see all of it.
- Only `.xlsx` (Excel 2007 and later) is read; an old `.xls` stays a card. Hidden sheets are not shown.
- The reader only shows the workbook: to edit it, open it in Excel or another spreadsheet.
- Without Silverware Assets, this library shows nothing: workbooks are shown as SilverBullet shows them.
