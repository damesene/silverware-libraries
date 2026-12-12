---
name: Library/damesene/silverware-assets-docx
tags: meta/library
version: 2.0.0
description: "Silverware Assets DOCX: Word documents (.docx) in your pages, with Silverware Assets: a preview shows the first page, and a document shown full, in the side panel or enlarged is a reader of the whole document with zoom. Works offline."
requires:
- ../silverware-core/silverware-core.md
- ../silverware-assets/silverware-assets.md
files:
- silverware-assets-docx.js
- silverware-assets-docx-init.md
- silverware-assets-docx-style.md
- silverware-assets-docx-docxpreview.js
---
# Silverware Assets DOCX

Word documents (`.docx`) your pages embed, drawn in SilverBullet, where without it they are only a card. It needs [Silverware Assets](https://github.com/damesene/silverware-libraries/blob/main/silverware-assets/silverware-assets.md), which shows your embedded files: Silverware Assets DOCX draws how a document looks there.

- **A preview** (`![[report.docx|||{ view: preview }]]`, or previews chosen in Silverware Assets' settings) is the document's first page, drawn smaller, as high as your previews are. A click on it does what Silverware Assets' settings say (open it in a new tab, in a side panel, enlarged).
- **Full** (`{ view: full }`) is a reader of the whole document in a box of the page, its pages one under another, scrolled inside it. Its bar shows the page you are on and how many there are, and zooms out, back to the width (the percentage), and in.
- **The side panel and the enlarged view** (a file's menu: *Open in side panel*, *Open enlarged*) are the same reader, as large as the panel. SilverBullet's shortcuts (Ctrl+K, Ctrl+/, …) do nothing while the reader has the focus (its zoom's buttons pressed); one pressed there says so.

The documents are drawn by [docx-preview](https://github.com/VolodymyrBaydalka/docxjs), which comes with this library (installed beside it), so it works offline. It is loaded the first time a document is shown, not before. A preview is drawn once and kept in your space (Silverware Assets' `_silverware-assets-previews` folder): shown from there after, the document not read again until it changes.

## Styling

A `space-style` block of your own (on a page under `Library/`) restyles Silverware Assets DOCX by its variables: set them on `:root` for the whole space (`html[data-theme="dark"]` for the dark look only), no `!important` needed. They style a document's preview and reader; any left out stays as SilverBullet has it. The same names under `--swa-` (`--swa-color`…) set Silverware Assets and its readers together, as a file's preview and its reader are one; under `--sw-` (`--sw-accent`, `--sw-background`…) they set every Silverware plugin at once (see [Silverware Core](https://github.com/damesene/silverware-libraries/blob/main/silverware-core/silverware-core.md#styling)).

| Variable | What it sets | Default |
|---|---|---|
| `--swa-docx-background` | The ground of its menus, dialogs, panels and bars (and text on the accent) | SilverBullet's `--root-background-color` |
| `--swa-docx-color` | Their text, and the tints mixed from it | SilverBullet's `--root-color` |
| `--swa-docx-font` | The font of its controls | SilverBullet's `--ui-font` |

Its classes (`swa-docx-…`) are internal: they may change in any release. Style by the variables above.

```css
:root {
  --swa-docx-background: #f8fafc;
}
```

## Good to know

- A document is drawn close to how Word shows it, never exactly: Word lays a document out by its fonts and its printer, so lines and pages can break elsewhere. Pages break where the document has a page break of its own, and where Word last broke them in a document it saved (a document of another program without that: one long page between its own breaks).
- Only `.docx` (Word 2007 and later) is read; an old `.doc` stays a card.
- The reader only shows the document: to edit it, open it in Word or another editor.
- Fonts the document names and your system has not are replaced by your system's.
- Without Silverware Assets, this library shows nothing: documents are shown as SilverBullet shows them.
