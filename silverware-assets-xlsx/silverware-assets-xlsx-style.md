---
tags: meta
---
# Silverware Assets XLSX style

The look of [Silverware Assets XLSX](silverware-assets-xlsx.md): a workbook's preview and its reader. It is installed with the library.

```space-style
/* No browser's tap highlight on a workbook's preview (a phone's grey or blue box over what a finger taps): what a tap
   does shows itself (a menu, a dialog, a selection, the look a tap gives as a hover's). Inherited, so set on the
   plugin's own outermost elements alone, never on SilverBullet's (its widgets, tables and images keep theirs) */
.swa-xlsx-preview {
  -webkit-tap-highlight-color: transparent;
}
/* A workbook's preview (src/preview.ts): a box of the preview's room with the type's icon and the file's name while
   it is read (and where it cannot be); then the first sheet's first cells, small, cut to the room */
.swa-xlsx-preview {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  /* (Its room's width in px, not a share: a frame as wide as what it shows takes its width from it) */
  width: var(--swa-xlsx-box-width, 100%);
  max-width: 100%;
  height: var(--swa-xlsx-box-height, 160px);
  box-sizing: border-box;
  padding: 8px;
  overflow: hidden;
  color: var(--swa-xlsx-color, var(--swa-color, var(--sw-color, var(--root-color))));
  background: color-mix(in srgb, var(--swa-xlsx-color, var(--swa-color, var(--sw-color, var(--root-color, #000)))) 6%, transparent);
  border-radius: 4px;
  cursor: pointer;
}
/* While it is drawn: shown only after a moment (a preview kept in the space comes at once, with no box before it to
   jump from) */
@keyframes swa-xlsx-wait {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
.swa-xlsx-preview[data-swa-xlsx-state="reading"] {
  animation: swa-xlsx-wait 0s 0.4s both;
}
.swa-xlsx-preview-icon {
  display: inline-flex;
  width: 32px;
  height: 32px;
  opacity: 0.7;
}
.swa-xlsx-preview-icon svg {
  width: 100%;
  height: 100%;
}
.swa-xlsx-preview-name {
  max-width: 100%;
  overflow: hidden;
  font-size: 0.85em;
  text-overflow: ellipsis;
  white-space: nowrap;
  opacity: 0.8;
}
.swa-xlsx-preview[data-swa-xlsx-state="sheet"] {
  display: block;
  /* (As wide as its cells, at most its room: no white beside a narrow sheet) */
  width: fit-content;
  max-width: min(100%, var(--swa-xlsx-box-width, 100%));
  padding: 0;
  background: #fff;
  /* (Its corners and outline Silverware Assets' own for every preview a type draws: as the theme gives a picture) */
}
.swa-xlsx-preview-sheet {
  overflow: hidden;
  /* (What it shows, kept in the space, drawn within it alone: a fixed position held to it, nothing painted outside) */
  contain: paint;
  height: 100%;
}

/* A sheet (src/table.ts) as a spreadsheet shows it: a workbook's own font where its cells name none (Calibri 11 pt,
   black on white), Excel's grid, the columns' letters and the rows' numbers on a quiet ground, held as it scrolls. No
   ancestor named (a sheet drawn in an editor's shadow root, a grid's cell edited, has none of the page's). What
   SilverBullet's rules for a table in an embed set too after 2.12.1 (its card's striped rows, header, borders, padding,
   font size, an id and more) is !important here; a cell's own look is inline and wins over the rest, and what of it
   would lose to an !important here (its weight, its fill, its right and bottom borders, its indent) the cell gives as variables
   read here (`--swa-xlsx-cell-…`) */
.swa-xlsx-sheet {
  --swa-xlsx-sheet-font: Calibri, Carlito, "Segoe UI", Arial, sans-serif;
  table-layout: fixed;
  border-collapse: separate !important;
  border-spacing: 0;
  font-family: var(--swa-xlsx-sheet-font);
  font-size: 11pt !important;
  line-height: 1.2;
  color: #000;
  background: #fff;
}
.swa-xlsx-sheet :is(td, th) {
  box-sizing: border-box;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: clip;
  vertical-align: bottom;
}
/* (!important, here and below: over SilverBullet's, as said above; a cell's own weight, fill, grid and indent its variables) */
.swa-xlsx-sheet td {
  padding: 1px 4px 1px var(--swa-xlsx-cell-indent, 4px) !important;
  border-right: var(--swa-xlsx-cell-border-right, 1px solid #d4d4d4) !important;
  border-bottom: var(--swa-xlsx-cell-border-bottom, 1px solid #d4d4d4) !important;
  font-weight: var(--swa-xlsx-cell-weight, normal) !important;
  background: var(--swa-xlsx-cell-fill, #fff) !important;
}
.swa-xlsx-sheet th {
  padding: 1px 4px !important;
  border-right: 1px solid #c8c8c8 !important;
  border-bottom: 1px solid #c8c8c8 !important;
  border-top-color: #c8c8c8 !important;
  border-left-color: #c8c8c8 !important;
  font-weight: normal !important;
  font-size: 9pt !important;
  text-align: center !important;
  vertical-align: middle;
  color: #444 !important;
  background: #f3f3f3 !important;
}
.swa-xlsx-sheet .swa-xlsx-sheet-letters th {
  position: sticky;
  top: 0;
  z-index: 4;
}
/* (A frozen row's number: its place and layer inline, src/table.ts holdFrozen) */
.swa-xlsx-sheet .swa-xlsx-sheet-number {
  position: sticky;
  left: 0;
  z-index: 1;
}
/* (The letters' row's first cell: th, as their cells' rule names them, so this one, after it, outweighs it) */
.swa-xlsx-sheet .swa-xlsx-sheet-letters th.swa-xlsx-sheet-corner {
  left: 0;
  z-index: 5;
}

/* <shared-reader> generated from its template by scripts/sharedstyles.mjs (npm run build): edit the template, not this */
/* A document's reader (shared/docreader.tsx): a box of the embed's height in the page (filling a side panel or the
   enlarged view), a bar on top (a label at its left, the zoom at its right, clear of a file frame's "…" at its top
   right, Silverware Assets', which lay over it), the document on a quiet ground under it, scrolled inside it */
.swa-xlsx-reader {
  display: flex;
  flex-direction: column;
  width: 100%;
  box-sizing: border-box;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--swa-xlsx-color, var(--swa-color, var(--sw-color, var(--root-color, #000)))) 14%, transparent);
  border-radius: 6px;
  background: color-mix(in srgb, var(--swa-xlsx-color, var(--swa-color, var(--sw-color, var(--root-color, #000)))) 5%, var(--swa-xlsx-background, var(--swa-background, var(--sw-background, var(--root-background-color, #fff)))));
}
.swa-xlsx-reader.swa-xlsx-reader-fills {
  height: 100%;
}
/* No browser's tap highlight in a reader (a phone's grey or blue box over what a finger taps): its controls show what a
   tap does (their hover's look, or what the tap opens). Inherited by all in it */
.swa-xlsx-reader {
  -webkit-tap-highlight-color: transparent;
}
.swa-xlsx-reader-bar {
  display: flex;
  flex: none;
  align-items: center;
  gap: 8px;
  padding: 4px 40px 4px 8px;
  font: 13px var(--swa-xlsx-font, var(--swa-font, var(--sw-font, var(--ui-font, system-ui, sans-serif))));
  color: var(--swa-xlsx-color, var(--swa-color, var(--sw-color, var(--root-color))));
  background: var(--swa-xlsx-background, var(--swa-background, var(--sw-background, var(--root-background-color, #fff))));
  border-bottom: 1px solid color-mix(in srgb, var(--swa-xlsx-color, var(--swa-color, var(--sw-color, var(--root-color, #000)))) 12%, transparent);
}
.swa-xlsx-reader-label {
  flex: none;
  font-variant-numeric: tabular-nums;
  opacity: 0.8;
}
.swa-xlsx-reader-tools {
  display: flex;
  flex: 1;
  min-width: 0;
  gap: 2px;
  overflow-x: auto;
}
.swa-xlsx-reader-zoom {
  display: inline-flex;
  flex: none;
  gap: 2px;
}
.swa-xlsx-reader-button {
  min-width: 28px;
  padding: 2px 6px;
  font: inherit;
  color: inherit;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 4px;
  cursor: pointer;
  white-space: nowrap;
}
.swa-xlsx-reader-button:hover,
.swa-xlsx-reader-button:focus-visible {
  border-color: color-mix(in srgb, var(--swa-xlsx-color, var(--swa-color, var(--sw-color, var(--root-color, #000)))) 25%, transparent);
}
.swa-xlsx-reader-button[aria-pressed="true"] {
  background: color-mix(in srgb, var(--swa-xlsx-color, var(--swa-color, var(--sw-color, var(--root-color, #000)))) 10%, transparent);
}
.swa-xlsx-reader-fit {
  min-width: 48px;
  font-variant-numeric: tabular-nums;
}
.swa-xlsx-reader-scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
}
/* </shared-reader> */
/* A workbook's reader (src/reader.ts), in the shared shell: a sheet's tabs in its bar, the sheet from the reader's
   top left, what is said of it (cut, empty, unread) quietly under it */
.swa-xlsx-reader-tab {
  max-width: 14em;
  overflow: hidden;
  text-overflow: ellipsis;
}
.swa-xlsx-reader-cut,
.swa-xlsx-reader-empty,
.swa-xlsx-reader-failed {
  margin: 8px 12px;
  font: 13px var(--swa-xlsx-font, var(--swa-font, var(--sw-font, var(--ui-font, system-ui, sans-serif))));
  opacity: 0.8;
}
/* <shared-scrollbar> generated from its template by scripts/sharedstyles.mjs (npm run build): edit the template, not this */
/* The boxes of the plugin's own that scroll (a view, a list, a panel, a dialog's body, a menu): a thin scrollbar, its
   thumb quiet in the text's color and its track clear, the same in every plugin (Silverware Table's first). The page's
   own scrollbar is SilverBullet's, left as it is. Of no weight of its own (`:where`): a rule of the plugin's for one of
   them (a strip whose scrollbar is hidden) still holds. A theme sets another thumb by `--sw-scrollbar-thumb` */
:where(.swa-xlsx-reader-scroll) {
  scrollbar-width: thin;
  scrollbar-color: var(--sw-scrollbar-thumb, color-mix(in srgb, var(--swa-xlsx-color, var(--swa-color, var(--sw-color, var(--root-color, #333)))) 30%, transparent)) transparent;
}
/* </shared-scrollbar> */
```
