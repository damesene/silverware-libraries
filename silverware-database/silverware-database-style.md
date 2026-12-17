---
tags: meta
---
# Silverware Database style

The look of [Silverware Database](silverware-database.md): a database's place (its views' switcher, its notes). Its classes start with `swd-`. It is installed with the library.

```space-style
/* No browser's tap highlight on a database's place and what opens from it (a phone's grey or blue box over what a
   finger taps): what a tap does shows itself (a menu, a dialog, a selection, the look a tap gives as a hover's).
   Inherited, so set on the plugin's own outermost elements alone, never on SilverBullet's (its widgets, tables and
   images keep theirs) */
.swd-place,
.swd-lifted,
.swd-floated,
.swd-suggest,
.swd-pop {
  -webkit-tap-highlight-color: transparent;
}
/* What Silverware Database assumes about SilverBullet's DOM, all of it here: its own controls of a database's block
   (its widget menu: Reload, Copy, Edit, .sb-widget-menu-bar; the block's Copy buttons in the block's first line, .cm-line > .sb-actions) left out, as Silverware Chart leaves them
   out of a chart's: the database's own tools are its controls; .swd-widget is the class the init page gives the widget */
/* (SilverBullet's frame of a widget, #sb-main .cm-editor .sb-lua-directive-block { border: 1px solid … }: none round a
   database, which draws its own; the same path, the widget's own class beside it, outweighs it) */
#sb-main .cm-editor .swd-widget.sb-lua-directive-block {
  border: none;
}
/* (!important: SilverBullet's elements, over its rules and a theme's naming them) */
.swd-widget .sb-widget-menu-bar,
.cm-line:has(.swd-widget) > .sb-actions {
  display: none !important;
}
/* SilverBullet's dark look: the browser's own controls (a date field's calendar icon, a list, a scrollbar) drawn dark too,
   as SilverBullet sets no color-scheme of its own (a date's icon was black on the dark page) */
html[data-theme="dark"] :is(.swd-widget, .swd-peek, .swd-settings-backdrop) {
  color-scheme: dark;
}
/* The widget takes the focus of a press in it on what takes none (index.ts, pressBeside): no ring for it */
.swd-widget:focus {
  outline: none;
}

/* The look's own values, from SilverBullet's: a line, a quiet text, a surface a little apart from the page; what a place lays
   over the page from the body has them too (views/float.ts: an editor's panel, a menu) */
.swd-place,
.swd-peek,
.swd-lifted {
  --swd-line-now: var(--swd-line, var(--sw-line, var(--button-border-color, rgba(128, 128, 128, 0.3))));
  --swd-quiet: color-mix(in srgb, var(--swd-color, var(--sw-color, var(--root-color, currentColor))) 68%, transparent);
  --swd-hover: color-mix(in srgb, var(--swd-color, var(--sw-color, var(--root-color, currentColor))) 7%, transparent);
  --swd-surface: color-mix(in srgb, var(--swd-color, var(--sw-color, var(--root-color, currentColor))) 4%, var(--swd-background, var(--sw-background, var(--root-background-color, transparent))));
  --swd-accent-now: var(--swd-accent, var(--sw-accent, var(--ui-accent-color, #4a6cf7)));
}

/* A place: one bar, the database's name and count quietly, then the view's picker (Launch plan 10 Board),
   the tools at its end; what the view draws under it */
.swd-place {
  margin: 0.5em 0;
}
/* A note, not a heading: quiet, its name cut with an ellipsis where the bar is narrow (it gives way before the view's
   picker does, down to its first letters), the tools never pushed out */
.swd-place-head {
  display: flex;
  flex: 0 1 auto;
  align-items: baseline;
  gap: 6px;
  /* (Its first letters and the count kept: "Lau… 10") */
  min-width: 7ch;
  padding-left: 2px;
  color: var(--swd-quiet);
  font-size: 0.85em;
}
.swd-place-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.swd-place-count {
  flex: 0 0 auto;
}
.swd-place-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  border-bottom: 1px solid var(--swd-line-now);
}
/* A place over the whole window (the full screen module): its box laid over the page and SilverBullet's top bar, under the
   peek (z-index 70) and the dialogs, its views scrolling in it; the page's look kept */
.swd-place.swd-over-window {
  position: fixed;
  inset: 0;
  z-index: var(--sw-layer-over-window);
  box-sizing: border-box;
  width: 100vw;
  height: 100vh;
  height: 100dvh;
  margin: 0;
  padding: 12px 20px 20px;
  overflow: auto;
  overscroll-behavior: contain;
  background: var(--swd-background, var(--sw-background, var(--root-background-color, #fff)));
}
/* SilverBullet's editor scrolls in a box that is a stacking context under its top bar: lifted over it while it holds a place
   shown so (as Silverware Table lifts it for a table over the window) */
/* (Over CodeMirror's own z-index of its scroller, a class's weight more; SilverBullet sets none) */
.cm-scroller:has(.swd-place.swd-over-window) {
  z-index: var(--sw-layer-lifted);
}
/* The view shown: one button (its icon, its label, a mark of its list) opening the views in a menu; the tools at the bar's end */
.swd-view-picker-box {
  /* (Cut only once the database's name is down to its first letters: a shrink so small that it gets none of what the bar
     lacks until the name can give no more, which a flex box then gives it whole) */
  flex: 0 0.00001 auto;
  min-width: 0;
  margin-right: auto;
}
.swd-view-picker {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
  min-width: 0;
  max-width: 100%;
  min-height: 34px;
  padding: 4px 8px 4px 10px;
  border: 0;
  border-radius: 6px;
  color: inherit;
  background: none;
  font: inherit;
  /* (Named, not shouted: a touch under the page's text, half bold) */
  font-size: 0.95em;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
}
.swd-view-picker:disabled {
  color: var(--swd-quiet);
  cursor: default;
}
.swd-view-picker:not(:disabled):hover,
.swd-view-picker[aria-expanded="true"] {
  background: var(--swd-hover);
}
/* A view's icon: its own markup (an SVG of the built-in views, a character of a user's) at the text's size */
.swd-view-picker-icon,
.swd-view-picker-mark {
  display: inline-flex;
  flex: none;
}
.swd-view-picker-icon svg {
  width: 16px;
  height: 16px;
}
.swd-view-picker-label {
  overflow: hidden;
  text-overflow: ellipsis;
}
.swd-view-picker-mark {
  color: var(--swd-quiet);
}
.swd-view-picker-mark svg {
  width: 14px;
  height: 14px;
}
.swd-place-body {
  overflow-x: auto;
}
/* A view gone while the place is drawn anew: shown, taking no presses */
.swd-place-body[inert] {
  opacity: 0.6;
}
.swd-place-note {
  margin: 0.25em 0;
  color: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
}
/* What every view has beside its picker, as icons: the filter, the sort, Undo, ⋯ */
.swd-tools {
  display: flex;
  flex: 0 0 auto;
  /* (At the bar's end, whatever is before it) */
  margin-left: auto;
  align-items: center;
  gap: 2px;
  padding-bottom: 2px;
}
.swd-tool {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 32px;
  min-height: 32px;
  justify-content: center;
  padding: 4px 6px;
  border: 0;
  border-radius: 6px;
  color: var(--swd-quiet);
  background: none;
  font: inherit;
  font-size: 0.9em;
  cursor: pointer;
}
.swd-tool:hover,
.swd-tool[aria-expanded="true"] {
  color: inherit;
  background: var(--swd-hover);
}
/* A tool that holds something (a filter set, a sort): in the accent's color */
.swd-tool.swd-tool-on {
  color: var(--swd-accent-now);
}
.swd-tool:disabled {
  opacity: 0.4;
}
.swd-tool-icon {
  display: inline-flex;
}
.swd-tool-icon svg {
  width: 16px;
  height: 16px;
}
.swd-tool-text {
  max-width: 9em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.swd-tool-badge {
  min-width: 1.4em;
  padding: 0 4px;
  border-radius: 999px;
  color: var(--swd-background, var(--sw-background, var(--root-background-color, #fff)));
  background: var(--swd-accent-now);
  font-size: 0.75em;
  line-height: 1.5;
}
/* A tool's menu (the sort's, ⋯, the view's picker): Silverware Core's, laid over the page under its tool (core/placemenu.ts) */
.swd-tool-box {
  position: relative;
  display: inline-flex;
}
.swd-menu {
  position: fixed;
  display: flex;
  flex-direction: column;
  min-width: 12em;
  max-height: 60vh;
  overflow-y: auto;
  padding: 4px;
  border: 1px solid var(--swd-line-now);
  border-radius: 8px;
  background: var(--swd-background, var(--sw-background, var(--root-background-color, #fff)));
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
}
/* In the body: over the other plugins' controls, as their menus are */
.swd-menu.swd-lifted {
  z-index: var(--sw-layer-menu);
}
/* ⋯'s menu (core/placemenu.ts): the shared menu (shared/menu.tsx) in Silverware Database's look, its classes swd-menu-…:
   its title (a way back in a submenu, its ×), then its entries one under another */
.swd-menu {
  min-width: 200px;
  max-width: 320px;
  font-family: var(--swd-font, var(--sw-font, var(--ui-font, system-ui, sans-serif)));
  font-size: 13px;
  color: var(--swd-color, var(--sw-color, var(--root-color)));
}
/* <shared-menu> generated from its template by scripts/sharedstyles.mjs (npm run build): edit the template, not this */
/* The look of the menus (shared/menu.tsx' entries): one template for every plugin drawing them, its classes those MenuView gives
   (`<base>-menu-item`…) with a placeholder for the base; scripts/sharedstyles.mjs writes it, the plugin's base (`swt`,
   `swc`, `swd`) in place, into each plugin's style page (between its marks; npm run build), and check-build fails where
   one differs.
   The menu's box (where it shows, its size, its font, its background) is the plugin's own, `.<base>-menu`. */

/* No browser's tap highlight in a menu (a phone's grey or blue box over what a finger taps): its controls show what a
   tap does (their hover's look, or what the tap opens). Inherited by all in it */
.swd-menu {
  -webkit-tap-highlight-color: transparent;
}
/* The menu's entries one under another */
[role="menu"].swd-menu,
.swd-menu > [role="menu"] {
  display: flex;
  flex-direction: column;
  outline: none;
}
/* The title centered; a submenu's back arrow at the left */
.swd-menu-title {
  /* No say in the menu's width: as wide as its items, a long title cut */
  contain: inline-size;
  display: grid;
  /* The back arrow | the title | its pencil | the ×: the sides keep room for the arrow and the ×, the title is cut first */
  grid-template-columns: minmax(22px, 1fr) minmax(0, max-content) auto minmax(22px, 1fr);
  align-items: center;
  gap: 4px;
  padding: 4px 8px 6px;
  font-size: 12px;
  font-weight: 600;
}
.swd-menu-title-text {
  grid-column: 2;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* A submenu's way back: an arrow before its title */
.swd-menu-back {
  justify-self: start;
  display: inline-flex;
  margin: -3px 0 -3px -5px;
  padding: 3px;
  color: inherit;
  background: none;
  border: 0;
  border-radius: 5px;
  cursor: pointer;
}
.swd-menu-back:hover,
.swd-menu-back:focus-visible {
  background: color-mix(in srgb, var(--swd-accent, var(--sw-accent, var(--ui-accent-color))) 14%, transparent);
  outline: none;
}
.swd-menu .swd-menu-back svg {
  width: 14px;
  height: 14px;
}
/* The × closing the menu, at the title's right */
.swd-menu-close {
  grid-column: 4;
  grid-row: 1;
  justify-self: end;
  display: inline-flex;
  margin: -3px -5px -3px 0;
  padding: 3px;
  color: inherit;
  opacity: 0.6;
  background: none;
  border: 0;
  border-radius: 5px;
  cursor: pointer;
}
.swd-menu-close:hover,
.swd-menu-close:focus-visible {
  opacity: 1;
  background: color-mix(in srgb, var(--swd-accent, var(--sw-accent, var(--ui-accent-color))) 14%, transparent);
  outline: none;
}
.swd-menu .swd-menu-close svg {
  width: 14px;
  height: 14px;
}
/* What the menu is about named in its title: a pencil after the title, the title a field once pressed */
.swd-menu-rename {
  grid-column: 3;
  grid-row: 1;
  justify-self: start;
  display: inline-flex;
  margin: -3px 0;
  padding: 3px;
  color: inherit;
  opacity: 0.6;
  background: none;
  border: 0;
  border-radius: 5px;
  cursor: pointer;
}
.swd-menu-rename:hover,
.swd-menu-rename:focus-visible {
  opacity: 1;
  background: color-mix(in srgb, var(--swd-accent, var(--sw-accent, var(--ui-accent-color))) 14%, transparent);
  outline: none;
}
.swd-menu-rename[aria-disabled] {
  opacity: 0.3;
  cursor: default;
  background: none;
}
.swd-menu .swd-menu-rename svg {
  width: 14px;
  height: 14px;
}
.swd-menu-title.swd-naming {
  display: block;
  padding: 2px 6px 6px;
}
.swd-menu-name {
  box-sizing: border-box;
  width: 100%;
  padding: 3px 6px;
  font: inherit;
  font-weight: 400;
  color: inherit;
  background: var(--swd-background, var(--sw-background, var(--root-background-color)));
  border: 1px solid var(--swd-accent, var(--sw-accent, var(--ui-accent-color)));
  border-radius: 5px;
  outline: none;
}
.swd-menu-name-clear {
  margin: 4px 0 0;
  padding: 2px 6px;
  font: inherit;
  font-size: 12px;
  font-weight: 400;
  color: inherit;
  background: none;
  border: 1px solid var(--swd-line, var(--sw-line, var(--button-border-color, rgba(128, 128, 128, 0.4))));
  border-radius: 5px;
  cursor: pointer;
}
.swd-menu-name-problem {
  max-width: 260px;
  padding: 0 8px 6px;
  font-size: 12px;
  color: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
}
/* An item: its icon, its label (and its value), a mark where it opens a submenu or is checked */
.swd-menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 8px;
  text-align: left;
  font: inherit;
  color: inherit;
  background: none;
  border: 0;
  border-radius: 5px;
  cursor: pointer;
}
.swd-menu-item:hover,
.swd-menu-item:focus-visible {
  background: color-mix(in srgb, var(--swd-accent, var(--sw-accent, var(--ui-accent-color))) 14%, transparent);
  outline: none;
}
/* A list opened in the menu's place: its choice highlighted (focusMenu), not
   the item that came under the pointer, until the pointer moves */
.swd-menu.swd-menu-still .swd-menu-item:hover:not(:focus-visible),
.swd-menu-still .swd-menu-item:hover:not(:focus-visible) {
  background: none;
}
.swd-menu-item.swd-menu-current {
  background: color-mix(in srgb, var(--swd-accent, var(--sw-accent, var(--ui-accent-color))) 14%, transparent);
}
.swd-menu-item[aria-disabled="true"] {
  cursor: default;
  opacity: 0.45;
}
.swd-menu-item[aria-disabled="true"]:hover {
  background: none;
}
.swd-menu-item .swd-label {
  flex: 1;
}
.swd-menu-item.swd-menu-sub::after {
  content: "\203A";
  opacity: 0.6;
}
.swd-menu-item[aria-checked="true"]::after {
  content: "\2713";
  color: var(--swd-accent, var(--sw-accent, var(--ui-accent-color)));
}
.swd-menu-item.swd-danger {
  color: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
}
.swd-icon {
  display: inline-flex;
}
.swd-menu svg {
  width: 16px;
  height: 16px;
}
/* An item's icon its own size, centred on its line: a plugin's own rules for its class (Silverware Assets' file
   icons, 22 px) do not reach into its menus. Where any item of a menu has an icon, each item keeps its place, so
   their words line up (an item without one an empty place) */
.swd-menu .swd-icon {
  width: auto;
  height: auto;
  align-items: center;
}
.swd-menu:has(.swd-menu-item > .swd-icon > svg) .swd-menu-item > .swd-icon {
  flex: 0 0 16px;
  width: 16px;
}
/* A menu of no icons: no empty place before an item's words (with the gap after it, they began further in than a row
   of choices' label above them) */
.swd-menu:not(:has(.swd-menu-item > .swd-icon:not(:empty))) .swd-menu-item > .swd-icon:empty {
  display: none;
}
.swd-menu .swd-icon > svg {
  width: 16px;
  height: 16px;
}
/* An item's detail: a bubble beside the menu, at the item's height */
.swd-menu-detail {
  position: absolute;
  left: calc(100% + 8px);
  width: max-content;
  max-width: 280px;
  padding: 8px 10px;
  font-size: 12px;
  line-height: 1.45;
  color: var(--swd-color, var(--sw-color, var(--root-color)));
  background: var(--swd-background, var(--sw-background, var(--root-background-color)));
  border: 1px solid var(--swd-line, var(--sw-line, var(--button-border-color, rgba(128, 128, 128, 0.4))));
  border-radius: 8px;
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.18);
  pointer-events: none;
}
.swd-menu-detail.swd-left {
  left: auto;
  right: calc(100% + 8px);
}
.swd-menu-detail[hidden] {
  display: none;
}
.swd-menu-detail-title {
  margin-bottom: 4px;
  font-weight: 600;
}
.swd-menu-detail-code {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-bottom: 6px;
}
.swd-menu-detail-code code {
  font-family: var(--editor-monospace-font, monospace);
  padding: 1px 5px;
  font-size: 11px;
  background: color-mix(in srgb, var(--swd-accent, var(--sw-accent, var(--ui-accent-color))) 12%, transparent);
  border-radius: 4px;
}
.swd-menu-detail p {
  margin: 0;
}
.swd-menu-detail .swd-menu-detail-note {
  margin-top: 6px;
  opacity: 0.7;
}
/* The icon of an item's value: Type: ☆ Stars */
.swd-menu-value-icon {
  display: inline-flex;
  margin-right: 3px;
  vertical-align: -2px;
}
.swd-menu .swd-menu-value-icon svg {
  width: 14px;
  height: 14px;
}
.swd-menu-separator {
  height: 1px;
  margin: 4px 2px;
  background: var(--swd-line, var(--sw-line, var(--button-border-color, rgba(128, 128, 128, 0.3))));
}
/* A row of icon buttons after a label: a choice (Align) or a pair of actions (Move up, Move down). Its buttons under
   the label, at the right, where they do not fit beside it (a menu as wide as a phone lets it: a grid's columns, eight
   of them, ran out of the menu), on more lines where they do not fit on one */
.swd-menu-segmented {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 8px;
  padding: 2px 4px 2px 8px;
}
.swd-menu-segmented > .swd-segments {
  flex-wrap: wrap;
  justify-content: flex-end;
  margin-left: auto;
}
/* A menu whose items have icons: a row's label where their words begin (the icon's place and the gap after it) */
.swd-menu:has(.swd-menu-item > .swd-icon > svg) .swd-menu-segmented {
  padding-left: 32px;
}
/* A long label (a sheet's name) cut, whole in its tooltip: the menu as wide as its items; a short one whole, never
   squeezed by the buttons beside it (Show as) */
.swd-menu-segmented > .swd-label {
  flex: 0 0 auto;
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* Something missing (a table shown as a sheet on none): its label in the danger color */
.swd-menu-segmented .swd-label.swd-attention {
  font-weight: 600;
  color: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
  opacity: 1;
}
/* (Its buttons, swd-segments and swd-segment, are shared/segments.css's) */
.swd-action[aria-disabled="true"] {
  opacity: 0.35;
  cursor: default;
}
/* A bar of actions, a caption under each icon (Copy, Cut, Paste): first in a menu */
.swd-menu-actions {
  display: flex;
  gap: 2px;
  padding: 2px;
}
.swd-action {
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  min-width: 44px;
  padding: 6px 2px 4px;
  font: inherit;
  font-size: 11px;
  line-height: 1.2;
  color: inherit;
  background: none;
  border: 0;
  border-radius: 6px;
  cursor: pointer;
}
.swd-action .swd-icon {
  display: inline-flex;
}
.swd-action:not([aria-disabled="true"]):hover,
.swd-action:focus-visible {
  background: color-mix(in srgb, var(--swd-accent, var(--sw-accent, var(--ui-accent-color))) 15%, transparent);
  outline: none;
}
.swd-action-caption {
  white-space: nowrap;
  opacity: 0.85;
}
/* Choices laid out as tiles, an icon over each label (a gallery: a chart's types) */
.swd-menu-tiles {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 2px;
}
.swd-menu-tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 8px 4px;
  font: inherit;
  font-size: 11px;
  color: inherit;
  background: none;
  border: 1px solid transparent;
  border-radius: 6px;
  cursor: pointer;
}
.swd-menu-tile[aria-checked="true"] {
  border-color: var(--swd-accent, var(--sw-accent, var(--ui-accent-color)));
}
.swd-menu-tile[aria-checked="true"] .swd-label::after {
  content: " \2713";
  color: var(--swd-accent, var(--sw-accent, var(--ui-accent-color)));
}
.swd-menu-tile[aria-disabled="true"] {
  cursor: default;
  opacity: 0.45;
}
.swd-menu-tile:not([aria-disabled="true"]):hover,
.swd-menu-tile:focus-visible,
.swd-menu-tile.swd-menu-current {
  background: color-mix(in srgb, var(--swd-accent, var(--sw-accent, var(--ui-accent-color))) 14%, transparent);
  outline: none;
}
.swd-menu-tile svg {
  width: 22px;
  height: 22px;
}
/* </shared-menu> */
/* <shared-segments> generated from its template by scripts/sharedstyles.mjs (npm run build): edit the template, not this */
/* Joined buttons side by side, one of them pressed: a choice (a menu's Align,
   a width's unit px or %) or a pair of actions (Move up, Move down). Drawn
   by a menu's segmented entry (shared/menu.tsx) and by Segments
   (shared/controls.tsx) */
.swd-segments {
  display: flex;
  gap: 2px;
  padding: 2px;
  border-radius: 6px;
  background: color-mix(in srgb, var(--swd-color, var(--sw-color, var(--root-color))) 6%, transparent);
}
.swd-segment {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 4px 6px;
  font: inherit;
  color: inherit;
  background: none;
  border: 0;
  border-radius: 4px;
  cursor: pointer;
}
.swd-segment:not([aria-disabled="true"]):hover,
.swd-segment:focus-visible {
  background: color-mix(in srgb, var(--swd-accent, var(--sw-accent, var(--ui-accent-color))) 14%, transparent);
  outline: none;
}
.swd-segment[aria-checked="true"] {
  color: var(--swd-accent, var(--sw-accent, var(--ui-accent-color)));
  background: var(--swd-background, var(--sw-background, var(--root-background-color)));
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.15);
}
.swd-segment[aria-disabled="true"] {
  opacity: 0.35;
  cursor: default;
}
/* A finger's targets: bigger buttons in a row */
@media (pointer: coarse) {
  .swd-segment {
    padding: 8px 10px;
  }
}
/* </shared-segments> */
/* <shared-icons> generated from its template by scripts/sharedstyles.mjs (npm run build): edit the template, not this */
/* An icon of the plugin's own (shared/icons.tsx; Silverware Icons draws it as markup in this box): text (an emoji,
   "H1") or an SVG, on the line and of the text's size, in its color; an icon of a set while Silverware Icons is not
   installed a dotted box, its title saying so */
.swd-own-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1em;
  height: 1em;
  line-height: 1;
  vertical-align: -0.125em;
}
.swd-own-icon > svg {
  width: 1em;
  height: 1em;
}
.swd-own-icon-missing {
  box-sizing: border-box;
  width: 1em;
  border: 1px dashed currentColor;
  border-radius: 3px;
  opacity: 0.5;
}
/* </shared-icons> */
/* A view drawn once per group (Group by in ⋯, core/groups.ts): each group's head, folded or not, then the view */
.swd-group + .swd-group {
  margin-top: 12px;
}
.swd-group-head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 4px;
  border: 0;
  border-radius: 6px;
  color: inherit;
  background: none;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.swd-group-head:hover {
  background: var(--swd-hover);
}
.swd-group-chevron {
  display: inline-flex;
  color: var(--swd-quiet);
  transition: transform 0.1s;
}
.swd-group-chevron.swd-group-open {
  transform: rotate(90deg);
}
.swd-group-chevron svg {
  width: 14px;
  height: 14px;
}
.swd-group-label.swd-invalid {
  color: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
}
.swd-group-count {
  color: var(--swd-quiet);
  font-weight: normal;
}
.swd-group-body {
  margin-top: 4px;
}
/* Group in ⋯ (core/groupmenu.ts): Hide empty groups as a switch, then the groups, each its grip, name, count and eye;
   Visible properties in ⋯ (core/propertiesmenu.ts) the same look: the properties, each its name and eye */
.swd-group-list,
.swd-shown-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.swd-group-switch,
.swd-group-all,
.swd-group-grip,
.swd-group-eye,
.swd-shown-all,
.swd-shown-eye {
  border: 0;
  color: inherit;
  background: none;
  font: inherit;
  cursor: pointer;
}
.swd-group-switch {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 6px;
  text-align: left;
}
.swd-group-switch:hover,
.swd-group-row:hover,
.swd-group-all:hover,
.swd-shown-row:hover,
.swd-shown-all:hover {
  background: var(--swd-hover);
}
.swd-group-switch-track {
  position: relative;
  flex: none;
  width: 26px;
  height: 14px;
  border-radius: 7px;
  background: var(--swd-line-now);
  transition: background 0.1s;
}
.swd-group-switch-track::after {
  content: "";
  position: absolute;
  top: 2px;
  left: 2px;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--swd-background, var(--sw-background, var(--root-background-color, #fff)));
  transition: transform 0.1s;
}
.swd-group-switch[aria-checked="true"] .swd-group-switch-track {
  background: var(--swd-accent-now);
}
.swd-group-switch[aria-checked="true"] .swd-group-switch-track::after {
  transform: translateX(12px);
}
.swd-group-list-head,
.swd-shown-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 8px 2px;
  color: var(--swd-quiet);
  font-size: 12px;
}
.swd-group-all,
.swd-shown-all {
  padding: 1px 6px;
  border-radius: 4px;
  color: var(--swd-quiet);
  font-size: 12px;
}
.swd-group-rows,
.swd-shown-rows {
  display: flex;
  flex-direction: column;
}
.swd-group-row,
.swd-shown-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 4px;
  border-radius: 6px;
}
.swd-group-row-label,
.swd-shown-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.swd-group-row-label.swd-invalid {
  color: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
}
.swd-group-off .swd-group-row-label,
.swd-shown-off .swd-shown-label,
.swd-group-row-count {
  color: var(--swd-quiet);
}
.swd-group-grip {
  display: inline-flex;
  padding: 2px;
  color: var(--swd-quiet);
  cursor: grab;
  touch-action: none;
}
.swd-group-eye,
.swd-shown-eye {
  display: inline-flex;
  padding: 3px;
  border-radius: 4px;
  color: var(--swd-quiet);
}
.swd-group-eye[aria-pressed="true"],
.swd-shown-eye[aria-pressed="true"] {
  color: inherit;
}
.swd-group-grip svg,
.swd-group-eye svg,
.swd-shown-eye svg {
  width: 14px;
  height: 14px;
}

/* A select's value: a pill in its option's color, mixed from SilverBullet's text and page so it reads in light and dark */
.swd-pill {
  --swd-pill: rgb(128, 128, 128);
  display: inline-block;
  max-width: 100%;
  /* (Within a line of the text around it, never taller: a table's row with one as high as one without) */
  margin: 0 4px 0 0;
  padding: 0 7px;
  overflow: hidden;
  border-radius: 4px;
  color: color-mix(in srgb, var(--swd-pill) 55%, var(--swd-color, var(--sw-color, var(--root-color, #000))));
  background: color-mix(in srgb, var(--swd-pill) 16%, var(--swd-background, var(--sw-background, var(--root-background-color, #fff))));
  font-size: 0.9em;
  line-height: 1.5;
  text-overflow: ellipsis;
  white-space: nowrap;
  /* (Its box from the line's top: on the baseline, its smaller font's box sat lower and the line grew) */
  vertical-align: top;
}
/* The palette (domain/colors.ts: gray, blue, green, yellow, orange, red, purple, pink), each a color: a select's options
   and an item's color by their name in it. A space-style may set them anew (on :root: ours of no weight, :where, so
   a user's wins wherever its page sorts) */
:where(:root) {
  --swd-palette-gray: rgb(120, 120, 130);
  --swd-palette-blue: rgb(51, 126, 169);
  --swd-palette-green: rgb(68, 131, 97);
  --swd-palette-yellow: rgb(190, 135, 30);
  --swd-palette-orange: rgb(210, 105, 10);
  --swd-palette-red: rgb(212, 76, 71);
  --swd-palette-purple: rgb(144, 101, 176);
  --swd-palette-pink: rgb(193, 76, 138);
}
.swd-pill[data-color="gray"] { --swd-pill: var(--swd-palette-gray); }
.swd-pill[data-color="blue"] { --swd-pill: var(--swd-palette-blue); }
.swd-pill[data-color="green"] { --swd-pill: var(--swd-palette-green); }
.swd-pill[data-color="yellow"] { --swd-pill: var(--swd-palette-yellow); }
.swd-pill[data-color="orange"] { --swd-pill: var(--swd-palette-orange); }
.swd-pill[data-color="red"] { --swd-pill: var(--swd-palette-red); }
.swd-pill[data-color="purple"] { --swd-pill: var(--swd-palette-purple); }
.swd-pill[data-color="pink"] { --swd-pill: var(--swd-palette-pink); }
/* An item's color (core/look.ts): `--swd-item` on the element drawing it, the palette's by name, else its own (set inline);
   how it shows is each view's (below with the view) */
[data-swd-item-color="gray"] { --swd-item: var(--swd-palette-gray); }
[data-swd-item-color="blue"] { --swd-item: var(--swd-palette-blue); }
[data-swd-item-color="green"] { --swd-item: var(--swd-palette-green); }
[data-swd-item-color="yellow"] { --swd-item: var(--swd-palette-yellow); }
[data-swd-item-color="orange"] { --swd-item: var(--swd-palette-orange); }
[data-swd-item-color="red"] { --swd-item: var(--swd-palette-red); }
[data-swd-item-color="purple"] { --swd-item: var(--swd-palette-purple); }
[data-swd-item-color="pink"] { --swd-item: var(--swd-palette-pink); }
/* An item's icon: a character as large as the text around it, the CSS of where it is sizing it */
.swd-item-icon {
  display: inline-block;
  margin-right: 0.35em;
  font-style: normal;
  font-weight: normal;
  line-height: 1;
  text-decoration: none;
}
/* Its color in the views: a stripe by a table's name, a list's line and a card tinted, a calendar's and a timeline's bar too */
.swd-table tr[data-swd-item-color] > td[data-key="name"] {
  box-shadow: inset 3px 0 0 var(--swd-item);
}
.swd-list-item[data-swd-item-color] {
  background: color-mix(in srgb, var(--swd-item) 9%, transparent);
}
.swd-board-card[data-swd-item-color],
.swd-cal-item[data-swd-item-color] {
  border-color: color-mix(in srgb, var(--swd-item) 45%, transparent);
  background: color-mix(in srgb, var(--swd-item) 14%, var(--swd-background, var(--sw-background, var(--root-background-color, #fff))));
}
.swd-board-card[data-swd-item-color] {
  border-left: 3px solid var(--swd-item);
}
.swd-tl-bar[data-swd-item-color] {
  border-color: color-mix(in srgb, var(--swd-item) 70%, transparent);
  background: color-mix(in srgb, var(--swd-item) 26%, var(--swd-background, var(--sw-background, var(--root-background-color, #fff))));
}
.swd-cal-item[data-swd-item-color]:hover,
.swd-board-card[data-swd-item-color]:hover {
  background: color-mix(in srgb, var(--swd-item) 24%, var(--swd-background, var(--sw-background, var(--root-background-color, #fff))));
}
.swd-tl-bar[data-swd-item-color]:hover,
.swd-tl-bar[data-swd-item-color]:focus-visible {
  background: color-mix(in srgb, var(--swd-item) 38%, var(--swd-background, var(--sw-background, var(--root-background-color, #fff))));
}
/* A card's icon a little larger */
.swd-board-name > .swd-item-icon {
  font-size: 1.15em;
}
/* A value that is none of the options: no color, a dashed edge, why in its title */
/* A required value missing, in a list's line or on a card: a pill of no color in the danger's color */
.swd-pill.swd-pill-missing {
  color: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
  background: none;
  outline: 1px dashed currentColor;
  outline-offset: -1px;
  opacity: 0.85;
}
.swd-board-none.swd-board-missing {
  color: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
}
.swd-pill.swd-pill-none {
  color: inherit;
  background: none;
  outline: 1px dashed var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
  outline-offset: -1px;
}
/* A person whose option has no color of its own (Auto): as SilverBullet draws a mention in the page (its variables, its
   edge and corners; one given a color is a pill of that color). Pressed where the host shows where one is mentioned. One
   none of the options and not taken keeps the dashed edge of a value none of them */
.swd-pill.swd-mention {
  padding: 0 4px;
  /* (Its edge drawn inside it, as a pill's height is a line's) */
  box-shadow: inset 0 0 0 1px var(--editor-at-mention-border-color, currentColor);
  border-radius: 6px;
  color: var(--editor-at-mention-color, inherit);
  background: var(--editor-at-mention-background-color, none);
}
/* (A pill pressed for something, a person's showing where it is mentioned: the hand, whatever its look) */
.swd-pill[role="link"] {
  cursor: pointer;
}
.swd-pill.swd-mention.swd-pill-none {
  box-shadow: none;
}

.swd-filter {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(12em, 1fr));
  gap: 6px 12px;
  margin-bottom: 8px;
  padding: 8px;
  border: 1px solid var(--swd-line, var(--sw-line, var(--button-border-color, currentColor)));
  border-radius: 6px;
}
.swd-filter[hidden] {
  display: none;
}
.swd-filter-row {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 0.85em;
}
/* (The field and its name; its help after them, out of the label) */
.swd-filter-label {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.swd-filter-label input,
.swd-editor {
  font: inherit;
  color: inherit;
  background: var(--swd-background, var(--sw-background, var(--root-background-color)));
  border: 1px solid var(--swd-line, var(--sw-line, var(--button-border-color, currentColor)));
  border-radius: 4px;
  padding: 2px 4px;
}
/* Under the filter's field with the focus, in its row: what the field understands and the property's values to tick
   (shared/filterhelp.tsx; its rules the shared block below) */
.swd-filter-help {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 2px;
  padding: 6px;
  font-size: 12px;
  border: 1px solid var(--swd-line-now);
  border-radius: 6px;
  background: var(--swd-surface);
}
/* <shared-filterhelp> generated from its template by scripts/sharedstyles.mjs (npm run build): edit the template, not this */
/* A filter field's help (shared/filterhelp.tsx): its hints, a button each, and the values to tick */
.swd-filter-hints {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.swd-filter-hint {
  padding: 1px 6px;
  font: inherit;
  color: inherit;
  background: none;
  border: 1px solid color-mix(in srgb, currentColor 20%, transparent);
  border-radius: 4px;
  cursor: pointer;
  white-space: nowrap;
}
.swd-filter-hint:hover {
  background: color-mix(in srgb, var(--swd-accent, var(--sw-accent, var(--ui-accent-color))) 14%, transparent);
}
.swd-filter-hint code {
  font-family: var(--editor-monospace-font, monospace);
  font-size: 11px;
  color: var(--swd-accent, var(--sw-accent, var(--ui-accent-color)));
}
.swd-filter-values {
  display: flex;
  flex-direction: column;
  max-height: 240px;
  overflow-y: auto;
  border-top: 1px solid color-mix(in srgb, currentColor 14%, transparent);
  padding-top: 4px;
}
.swd-filter-value {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 4px;
  border-radius: 4px;
  cursor: pointer;
}
.swd-filter-value:hover {
  background: color-mix(in srgb, var(--swd-accent, var(--sw-accent, var(--ui-accent-color))) 12%, transparent);
}
.swd-filter-value input {
  margin: 0;
  cursor: pointer;
}
.swd-filter-value-label {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.swd-filter-value-count {
  opacity: 0.55;
  font-variant-numeric: tabular-nums;
}
/* (Holding the focus, its boxes turned by a press of their value alone, the box itself too: a press on the box would
   turn it by the browser and by the help, the browser's undone as the press is taken) */
.swd-filter-values-held input {
  pointer-events: none;
}
/* </shared-filterhelp> */
.swd-invalid,
.swd-filter-label input.swd-invalid {
  color: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
  border-color: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
}
/* A value's editor in place, its choices in a panel over what is under it */
.swd-editor {
  width: 100%;
  box-sizing: border-box;
}
.swd-editor-choices {
  position: absolute;
  z-index: 10;
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: auto;
  min-width: 10em;
  padding: 6px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
}
.swd-editor-choice {
  display: flex;
  gap: 6px;
  align-items: center;
  white-space: nowrap;
}
/* An editor's panel laid over the page by its cell or field, in the body (views/float.ts): over everything around it, the
   other plugins' controls and the peek too (an editor of the peek's), scrolled where it is cut to the room in the window */
.swd-floated {
  z-index: var(--sw-layer-sheet-panel);
  overflow-y: auto;
}
/* A field offering names as typed (a person's with Anyone: shared/suggest.tsx): the list under the field, over what is
   below it */
.swd-suggest-field {
  position: relative;
}
.swd-suggest {
  position: absolute;
  z-index: 10;
  top: calc(100% + 2px);
  left: 0;
  min-width: 10em;
  max-height: 16em;
  margin: 0;
  padding: 3px;
  overflow-y: auto;
  list-style: none;
  background: var(--swd-background, var(--sw-background, var(--root-background-color)));
  border: 1px solid var(--swd-line, var(--sw-line, var(--button-border-color, currentColor)));
  border-radius: 4px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
}
.swd-suggest[hidden] {
  display: none;
}
.swd-suggest-item {
  padding: 2px 6px;
  border-radius: 3px;
  cursor: pointer;
  white-space: nowrap;
}
.swd-suggest-item:hover,
.swd-suggest-item[aria-selected="true"] {
  background: var(--swd-hover);
}
/* A value typed besides the options (a person's with Anyone): a field under the boxes and Add beside it, a value added
   there ticked above them */
.swd-editor-add-row {
  display: flex;
  gap: 4px;
  margin-top: 4px;
}
.swd-editor-add-button {
  flex: none;
  padding: 2px 8px;
  font: inherit;
  color: inherit;
  background: none;
  border: 1px solid var(--swd-line, var(--sw-line, var(--button-border-color, currentColor)));
  border-radius: 4px;
  cursor: pointer;
}
.swd-editor-add-button:disabled {
  opacity: 0.5;
  cursor: default;
}
/* Pressed: a ground, as no hover's look shows one (and a phone draws no tap highlight over it) */
.swd-editor-add-button:active:not(:disabled) {
  background: var(--swd-hover);
}
.swd-editor-add {
  flex: 1 1 auto;
  /* (A width of its own, the panel's least as wide as it and its Add: a text field's default comes from its font's
     character widths, which change with the font's files and with a font of the user's) */
  width: 13em;
  min-width: 0;
  font: inherit;
  color: inherit;
  background: var(--swd-background, var(--sw-background, var(--root-background-color)));
  border: 1px solid var(--swd-line, var(--sw-line, var(--button-border-color, currentColor)));
  border-radius: 4px;
  padding: 2px 4px;
}
/* The table */
.swd-table-box {
  overflow-x: auto;
}
.swd-table {
  /* A body cell's room above and below its text (SilverBullet's own for its tables' cells, said here so what is laid
     over a cell, a row's Open, knows where its first line is). In px as SilverBullet's, whatever the font's size
     (Silverware Layout's font zoom): a row as high as a table's of Silverware Table, its line and this room */
  --swd-cell-pad-y: 8px;
  border-collapse: collapse;
  width: 100%;
}
.swd-table th,
.swd-table td {
  position: relative;
  padding: 4px 8px;
  border-bottom: 1px solid var(--swd-line, var(--sw-line, var(--button-border-color, rgba(128, 128, 128, 0.3))));
  text-align: left;
  vertical-align: top;
}
.swd-table th {
  background: var(--editor-table-head-background-color, transparent);
}
/* A table grouped: one table, a part per group, each its head over the whole width, its own header row (as a table's head
   looks: SilverBullet colors `thead tr`, which a group's is not), its rows and + New; a group folded its head alone, its rows
   kept in the layout unseen (folding moves no column). The group's head and its + New on the page's ground, not striped:
   SilverBullet stripes every other row of a body (`tbody tr:nth-of-type(even)`, its colors.scss), these too; :is() weighs
   as an id */
:is(#sb-main, html) .swd-place .swd-table .swd-table-headrow {
  background-color: var(--editor-table-head-background-color);
  color: var(--editor-table-head-color);
}
:is(#sb-main, html) .swd-place .swd-table :is(.swd-table-group-head, .swd-table-group-add) {
  background-color: transparent;
}
.swd-table .swd-table-group-head > th {
  padding: 18px 0 6px;
  border-bottom: 0;
  background: none;
  color: inherit;
  text-align: left;
  font-weight: inherit;
}
.swd-table .swd-table-group:first-child > .swd-table-group-head > th {
  padding-top: 0;
}
.swd-table .swd-table-group.swd-folded > tr:not(.swd-table-group-head) {
  visibility: collapse;
}
.swd-table .swd-table-group-add > td {
  padding: 4px 0;
  border-bottom: 0;
}
/* Long text wraps, as in Notion, a cell at most --swd-cell-max-width wide (a space-style may set it on .swd-place) and at
   least a few words (a wide table in a narrow page is not squeezed to a letter a line, it scrolls sideways); the row's grip,
   its actions and a checkbox as narrow as they are. SilverBullet keeps the editor's table cells on one line
   (`#sb-main .cm-editor td { white-space: nowrap }`, its editor.scss), which reaches a block's widget: :is() weighs as an id */
:is(#sb-main, html) .swd-place .swd-table :is(th, td) {
  white-space: normal;
}
:is(#sb-main, html) .swd-place .swd-table td {
  padding-top: var(--swd-cell-pad-y);
  padding-bottom: var(--swd-cell-pad-y);
}
.swd-table th:not(.swd-table-actions):not([data-type="checkbox"]):not([colspan]),
.swd-table td:not(.swd-table-actions):not([data-type="checkbox"]):not([colspan]) {
  min-width: 6em;
  max-width: var(--swd-cell-max-width, 24em);
  overflow-wrap: anywhere;
}
.swd-table-sort {
  padding: 0;
  border: 0;
  color: inherit;
  background: none;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.swd-table td:not(.swd-readonly):not(.swd-table-actions):not([colspan]) {
  cursor: text;
}
/* A cell being edited keeps its size: what it showed stays under the editor, hidden (table.ts), and the editor lies over
   it on its first line, adding nothing to the row's height nor the column's width; a multiple select's list of boxes
   opens under it as everywhere */
.swd-editing-held {
  visibility: hidden;
}
.swd-table td.swd-editing > .swd-editor:not(.swd-editor-choices) {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: min(100%, calc(1lh + 8px));
  margin: 0;
  padding: 0 7px;
  border-radius: 0;
  border-color: var(--swd-accent, var(--sw-accent, var(--ui-accent-color)));
  outline: none;
  box-shadow: inset 0 0 0 1px var(--swd-accent, var(--sw-accent, var(--ui-accent-color)));
}
/* The cell being edited over its neighbours (each cell is positioned: a later one would be drawn over its editor) */
.swd-table td.swd-editing {
  z-index: 1;
}
/* The name's cell: its Open right after the last word, the two held on one line (a touch screen's); never narrower than a few words (a phone) */
.swd-table-name {
  overflow-wrap: anywhere;
}
.swd-table-name-end {
  white-space: nowrap;
}
/* A header's sort arrow held to its name's last word */
.swd-table-sort-end {
  white-space: nowrap;
}
/* A row's Open: with a mouse a chip at the right end of the name's cell, laid over the name (as Notion's: it takes no room
   of the column), shown as the row is hovered (below): its icon (a page) alone in a narrow cell, with "Open" where the cell
   has room (its box laid over the whole cell, measured as a container: a table's cell cannot be one without losing its
   width); on a touch screen its icon alone right after the name, with room for a finger round it */
.swd-table .swd-open {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  vertical-align: -0.15em;
}
.swd-table .swd-open svg {
  width: 0.972em;
  height: 0.972em;
}
@media (hover: hover) {
  /* (As high as the cell's first line and its room above and below: the button in its middle, by the name's first line
     where the row is taller, another value wrapping) */
  .swd-table td[data-key="name"] .swd-open-room {
    position: absolute;
    inset: 0 0 auto;
    height: min(100%, calc(1lh + 2 * var(--swd-cell-pad-y)));
    container-type: inline-size;
    pointer-events: none;
  }
  @container (min-width: 10em) {
    .swd-table-name .swd-open::after {
      content: "Open";
    }
  }
  .swd-table td[data-key="name"] .swd-open {
    position: absolute;
    /* (In the middle of its box: the cell's first line) */
    top: 50%;
    right: 6px;
    transform: translateY(-50%);
    margin: 0;
    /* (4 px and 8 px of its 14.4 px: as the text's size) */
    padding: 0.278em 0.556em;
    border: 1px solid var(--swd-line-now);
    border-radius: 6px;
    color: var(--swd-quiet);
    /* (Opaque, over the name: the page's background a little lighter, as a surface of its own) */
    background: color-mix(in srgb, var(--swd-color, var(--sw-color, var(--root-color, currentColor))) 6%, var(--swd-background, var(--sw-background, var(--root-background-color, #fff))));
    font-size: 0.8em;
    line-height: 1.2;
    white-space: nowrap;
    pointer-events: auto;
    opacity: 1;
    transition: background-color 0.12s, border-color 0.12s, color 0.12s;
  }
  .swd-table td[data-key="name"] .swd-open:hover,
  .swd-table td[data-key="name"] .swd-open:focus-visible {
    border-color: var(--swd-accent-now);
    color: var(--swd-accent-now);
    background: color-mix(in srgb, var(--swd-accent-now) 12%, var(--swd-background, var(--sw-background, var(--root-background-color, #fff))));
  }
}
@media (hover: none) {
  .swd-open-room {
    display: contents;
  }
  .swd-table .swd-open {
    margin: -10px -10px -10px -2px;
    padding: 10px;
    color: var(--swd-quiet);
    opacity: 1;
  }
}
.swd-table td[data-key="name"] {
  min-width: 8em;
}
/* A row's grip: dragged to its place by hand (a table's at the left edge of its name's cell, as Silverware Table's grip lies
   at a table's edge, no column of its own; a list's line's start); shown as its row is hovered or it has the focus, always
   on a touch screen; none to press while the view is sorted. The name's cell and its header as far in, whatever room
   SilverBullet gives a cell (8px in 2.12.1, 16px since): :is() weighs as an id */
:is(#sb-main, html) .swd-place .swd-table :is(td[data-key="name"], .swd-table-headrow > th:first-child) {
  padding-left: 20px;
}
/* (Its cell's, not its content's: kept so where the content is held under an editor, adding no width. The cell's font and
   line: `1lh` below its first line's, not a button's own) */
.swd-table td[data-key="name"] .swd-row-grip {
  font: inherit;
  line-height: inherit;
  position: absolute;
  left: 2px;
  /* (By the name's first line, in its middle) */
  top: calc(var(--swd-cell-pad-y) + (1lh - 22px) / 2);
  width: 16px;
}
/* (Its size whatever the font's, as Silverware Table's handle) */
.swd-row-grip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 22px;
  padding: 0;
  border: 0;
  color: var(--swd-quiet, currentColor);
  background: none;
  cursor: grab;
  touch-action: none;
  opacity: 0;
}
.swd-row-grip svg {
  width: 14px;
  height: 14px;
}
tr:hover .swd-row-grip,
li:hover .swd-row-grip,
.swd-row-grip:focus-visible {
  opacity: 0.7;
}
@media (hover: none) {
  .swd-row-grip {
    opacity: 0.45;
  }
}
.swd-list-item .swd-row-grip {
  align-self: center;
  margin: 0 -8px 0 -4px;
}
.swd-row-grip:disabled {
  cursor: default;
  visibility: hidden;
}
/* A row dragged: its place held, dimmed; a copy following the pointer (shared/drag.ts) */
.swd-rows-placeholder {
  opacity: 0.3;
}
.swd-rows-ghost {
  position: fixed;
  z-index: var(--sw-layer-dragged);
  margin: 0;
  pointer-events: none;
  box-sizing: border-box;
  display: block;
  border-radius: 6px;
  background: var(--swd-background, var(--sw-background, var(--root-background-color)));
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
  opacity: 0.95;
}
/* A required value missing: its cell says so, quietly in the danger's color */
.swd-table td.swd-missing:not(.swd-editing)::after {
  content: "Required";
  color: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
  font-size: 0.85em;
  opacity: 0.75;
}
/* A date, a number: one line, as a value broken at its dash reads as two */
:is(#sb-main, html) .swd-place .swd-table td:is([data-type="date"], [data-type="number"]) {
  white-space: nowrap;
}
/* A date's column as wide as the browser's date field (its parts and its picker's button cannot scroll as a text does), so its
   editor fits in its cell and the column does not change as it opens */
.swd-table td[data-type="date"] {
  min-width: 9.5em;
}
.swd-open,
.swd-remove {
  margin-left: 6px;
  padding: 0 4px;
  border: 0;
  /* (The row's font, zoomed with it: a button's own is the browser's, which a host may not change) */
  font: inherit;
  color: inherit;
  background: none;
  opacity: 0.4;
  cursor: pointer;
}
.swd-open:hover,
.swd-remove:hover,
tr:focus-within .swd-open {
  opacity: 1;
}
/* With a mouse, a row's Open and ✕ show only as it is hovered or has the focus (a touch screen shows them always) */
@media (hover: hover) {
  .swd-table tbody tr:not(:hover):not(:focus-within) .swd-open,
  .swd-table tbody tr:not(:hover):not(:focus-within) .swd-remove {
    opacity: 0;
  }
}
/* A board column's head: its option's pill (another property's value: its text; none: its name, quiet) and how many cards */
.swd-board-none {
  color: var(--swd-quiet);
}
.swd-board-label.swd-invalid {
  color: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
}
.swd-board-count {
  color: var(--swd-quiet);
  font-weight: normal;
  font-size: 0.85em;
}
.swd-table-actions {
  width: 1px;
}
/* Load more under a group's (or a view's) items drawn: its button and how many are shown (src/views/more.ts); in a
   table's row across it, kept at its left edge as a wide table scrolls sideways */
.swd-load-more {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 6px 0;
}
.swd-load-more[hidden] {
  display: none;
}
.swd-table-more .swd-load-more {
  position: sticky;
  left: 0;
  width: max-content;
  margin: 2px 0;
}
/* In a timeline's row: from the names' column on, on one line over the row's empty track where the column is narrower
   (folded to a strip, a narrow place), the row as high as any */
.swd-tl-more-cell {
  position: sticky;
  left: 0;
  z-index: 1;
  flex: none;
  display: flex;
  align-items: center;
  width: var(--swd-tl-names);
  padding: 0 8px;
  box-sizing: border-box;
}
.swd-tl-more-cell .swd-load-more {
  width: max-content;
  margin: 0;
  padding-right: 8px;
  white-space: nowrap;
  background: var(--swd-background, var(--sw-background, var(--root-background-color)));
}
.swd-load-more-button {
  padding: 3px 10px;
  font: inherit;
  font-size: 0.9em;
  color: inherit;
  background: transparent;
  border: 1px dashed var(--swd-line-now);
  border-radius: 6px;
  cursor: pointer;
}
.swd-load-more-button:hover {
  background: color-mix(in srgb, var(--swd-accent, var(--sw-accent, var(--ui-accent-color))) 12%, transparent);
}
.swd-load-more-count {
  color: var(--swd-quiet);
  font-size: 0.85em;
}
.swd-table-foot {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 6px 0;
}
.swd-table-add,
.swd-board-add {
  padding: 3px 8px;
  border: 1px dashed var(--swd-line, var(--sw-line, var(--button-border-color, currentColor)));
  border-radius: 6px;
  color: inherit;
  background: none;
  font: inherit;
  opacity: 0.8;
  cursor: pointer;
}
/* + New (a table's, a list's, a board's column's, a calendar's day): quiet until the pointer is on it, then plainly a
   button, in the accent's color */
:is(.swd-table-add, .swd-board-add, .swd-cal-agenda-add) {
  transition: background-color 0.12s, border-color 0.12s, color 0.12s;
}
:is(.swd-table-add, .swd-board-add, .swd-cal-agenda-add):hover,
:is(.swd-table-add, .swd-board-add, .swd-cal-agenda-add):focus-visible {
  opacity: 1;
  border-style: solid;
  border-color: var(--swd-accent-now);
  color: var(--swd-accent-now);
  background: color-mix(in srgb, var(--swd-accent-now) 10%, transparent);
}
.swd-table-count {
  font-size: 0.85em;
  opacity: 0.7;
}
/* The list */
.swd-list {
  margin: 0;
  padding: 0;
  list-style: none;
}
.swd-list-item {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.333em 0.667em;
  padding: 0.222em 0;
  border-bottom: 1px solid var(--swd-line, var(--sw-line, var(--button-border-color, rgba(128, 128, 128, 0.3))));
  overflow-wrap: anywhere;
}
/* A long name or value wraps within the line, never wider than it */
.swd-list-item > * {
  min-width: 0;
  max-width: 100%;
}
/* An item's name (a button: a click opens it) in a list or on a card wraps too. SilverBullet keeps every button in a widget
   on one line (`button:not(.sb-button):not(…)… { white-space: nowrap }`, its editor.scss, weighing an id and five classes
   before 3.0): its white-space !important, over it */
:is(#sb-main, html) .swd-place :is(.swd-list-name, .swd-board-name) {
  white-space: normal !important;
  overflow-wrap: anywhere;
  text-align: left;
}
/* A list's name beside its grip on the line's first row, however long (a flex line breaks by an item's size, clamped by its
   maximum: the room the grip and the gap leave), its values after it or on the rows under it */
.swd-list-item > .swd-list-name {
  max-width: calc(100% - 2.5em);
}
.swd-list-name,
.swd-board-name {
  padding: 0;
  border: 0;
  color: var(--swd-accent, var(--sw-accent, var(--ui-accent-color)));
  background: none;
  font: inherit;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}
.swd-list-value,
.swd-board-value {
  font-size: 0.85em;
  opacity: 0.8;
}
/* The calendar: a month of days, seven columns of equal width; its head (‹ month ›, Today, the property its days are of).
   How narrow it is is the place's width, not the window's (an editor's column, a page zoomed): a container */
.swd-cal {
  container-type: inline-size;
}
.swd-cal-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
  margin-bottom: 8px;
}
.swd-cal-title {
  min-width: 9em;
  margin: 0 4px;
  font-size: 1.1em;
  font-weight: 600;
  text-align: center;
  outline: none;
}
.swd-cal-step,
.swd-cal-today {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 30px;
  padding: 2px 10px;
  border: 1px solid var(--swd-line-now);
  border-radius: 6px;
  color: inherit;
  background: none;
  font: inherit;
  cursor: pointer;
}
.swd-cal-step {
  padding: 2px 6px;
}
.swd-cal-step svg {
  width: 16px;
  height: 16px;
}
.swd-cal-step:hover,
.swd-cal-today:hover {
  background: var(--swd-hover);
}
.swd-cal-by {
  margin-left: auto;
  color: var(--swd-quiet);
  font-size: 0.85em;
}
.swd-cal-box {
  border: 1px solid var(--swd-line-now);
  border-radius: 8px;
  overflow: hidden;
}
.swd-cal-weekdays,
.swd-cal-week {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
}
/* A week: a row of seven days, each over the whole row (its rows: the days' heads, the lanes of bars, the room left: set
   inline, as many lanes as it shows), the items' bars over them, each across the days it lasts */
.swd-cal-week {
  row-gap: 2px;
  min-height: 7.5em;
  padding-bottom: 4px;
  border-bottom: 1px solid var(--swd-line-now);
}
.swd-cal-week:last-child {
  border-bottom: 0;
}
.swd-cal-weekdays > span {
  padding: 4px 6px;
  border-bottom: 1px solid var(--swd-line-now);
  color: var(--swd-quiet);
  font-size: 0.8em;
  text-align: center;
}
/* A day: its number and + at its top, the week's bars over the rest of it */
.swd-cal-day {
  grid-row: 1 / -1;
  min-width: 0;
  margin-bottom: -4px;
  padding: 4px;
  transition: background 0.1s;
}
.swd-cal-day + .swd-cal-day {
  border-left: 1px solid var(--swd-line-now);
}
.swd-cal-weekend {
  background: var(--swd-surface);
}
.swd-cal-other > .swd-cal-day-head .swd-cal-date {
  opacity: 0.45;
}
.swd-cal-day.swd-drop {
  background: color-mix(in srgb, var(--swd-accent-now) 14%, transparent);
  outline: 2px dashed var(--swd-accent-now);
  outline-offset: -3px;
}
.swd-cal-day-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 24px;
}
.swd-cal-date {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 24px;
  padding: 0 4px;
  border-radius: 12px;
  font-size: 0.85em;
}
/* Today: its number on the accent */
.swd-cal-now .swd-cal-date {
  color: var(--swd-background, var(--sw-background, var(--root-background-color, #fff)));
  background: var(--swd-accent-now);
  font-weight: 600;
}
/* A day's +: shown as the day is hovered or its + focused; always on a touch screen, where nothing is hovered */
.swd-cal-add {
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  color: var(--swd-quiet);
  background: none;
  font: inherit;
  line-height: 1;
  cursor: pointer;
  opacity: 0;
}
.swd-cal-day:hover .swd-cal-add,
.swd-cal-add:focus-visible {
  opacity: 1;
}
.swd-cal-add:hover {
  color: inherit;
  background: var(--swd-hover);
}
@media (hover: none) {
  .swd-cal-add {
    opacity: 0.6;
  }
}
/* An item: its time, then its name, as one text on two lines at most, cut where it does not fit (its whole name its title) */
.swd-cal-item {
  position: relative;
  display: block;
  flex: none;
  min-width: 0;
  padding: 2px 6px;
  border: 1px solid var(--swd-line-now);
  border-radius: 5px;
  color: inherit;
  background: var(--swd-background, var(--sw-background, var(--root-background-color, transparent)));
  font: inherit;
  font-size: 0.85em;
  text-align: left;
  cursor: pointer;
}
.swd-cal-item[draggable="true"] {
  cursor: grab;
}
.swd-cal-item:hover {
  background: var(--swd-hover);
}
.swd-cal-dragged {
  opacity: 0.4;
}
/* A bar across days in a week, over the days; one going on before or after the week its square end at that edge */
.swd-cal-week > .swd-cal-item {
  z-index: 1;
  align-self: start;
  margin: 0 4px;
}
.swd-cal-week > .swd-cal-before {
  margin-left: 0;
  border-left-style: dashed;
  border-top-left-radius: 0;
  border-bottom-left-radius: 0;
}
.swd-cal-week > .swd-cal-after {
  margin-right: 0;
  border-right-style: dashed;
  border-top-right-radius: 0;
  border-bottom-right-radius: 0;
}
/* A bar's ends: dragged to change its start or its end (shown as it is hovered) */
.swd-cal-handle {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 7px;
  cursor: ew-resize;
}
.swd-cal-handle-start {
  left: -1px;
  border-radius: 5px 0 0 5px;
}
.swd-cal-handle-end {
  right: -1px;
  border-radius: 0 5px 5px 0;
}
.swd-cal-item:hover > .swd-cal-handle {
  background: color-mix(in srgb, var(--swd-accent-now) 45%, transparent);
}
.swd-cal-week > .swd-cal-more {
  z-index: 1;
  justify-self: start;
  margin-left: 4px;
}
.swd-cal-days {
  color: var(--swd-quiet);
  font-size: 0.9em;
}
/* The properties a calendar shows (Visible properties in ⋯): a line each under the item's name, quiet, cut where long */
.swd-cal-value {
  display: block;
  overflow: hidden;
  color: var(--swd-quiet);
  font-size: 0.9em;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.swd-cal-text {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  white-space: normal;
  /* (A word broken only where it is longer than a line: else it goes whole to the next; SilverBullet's editor breaks words
     anywhere, and lines after any white space, which its lines inherit) */
  overflow-wrap: break-word;
  word-break: normal;
  line-break: auto;
}
.swd-cal-time {
  color: var(--swd-quiet);
  font-variant-numeric: tabular-nums;
}
/* The day picked: its items whole under the month (on a phone how they are reached) */

.swd-cal-agenda {
  display: none;
  flex-direction: column;
  gap: 4px;
  margin-top: 10px;
  padding: 8px;
  border: 1px solid var(--swd-line-now);
  border-radius: 8px;
}
.swd-cal-agenda.swd-drop {
  outline: 2px dashed var(--swd-accent-now);
  outline-offset: -3px;
}
.swd-cal-agenda-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-weight: 600;
}
.swd-cal-agenda-add {
  padding: 2px 8px;
  border: 1px dashed var(--swd-line-now);
  border-radius: 6px;
  color: var(--swd-quiet);
  background: none;
  font: inherit;
  font-weight: normal;
  cursor: pointer;
}
.swd-cal-agenda-none {
  margin: 0;
  color: var(--swd-quiet);
  font-size: 0.9em;
}
.swd-cal-agenda > .swd-cal-item {
  padding: 6px 8px;
  font-size: 0.95em;
}
.swd-cal-more {
  align-self: flex-start;
  padding: 0 6px;
  border: 0;
  border-radius: 4px;
  color: var(--swd-quiet);
  background: none;
  font: inherit;
  font-size: 0.8em;
  cursor: pointer;
}
.swd-cal-more:hover {
  color: inherit;
  background: var(--swd-hover);
}
/* The items without a date: over the month, near every day they are dragged onto; a few rows at most, scrolled beyond */
.swd-cal-undated {
  margin-bottom: 8px;
}
.swd-cal-undated-label {
  padding: 2px 6px;
  border: 0;
  border-radius: 6px;
  color: var(--swd-quiet);
  background: none;
  font: inherit;
  font-size: 0.85em;
  cursor: pointer;
}
.swd-cal-undated-label::before {
  content: "▾ ";
}
.swd-cal-undated.swd-folded .swd-cal-undated-label::before {
  content: "▸ ";
}
.swd-cal-undated-label:hover {
  color: inherit;
  background: var(--swd-hover);
}
.swd-cal-undated-items {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  max-height: 5.5em;
  margin-top: 4px;
  overflow-y: auto;
}
.swd-cal-undated-items > .swd-cal-item {
  max-width: 16em;
}
/* A phone, a narrow page: a day's items as marks (their names too narrow to read, their buttons too small to press: a
   press on the day picks it), its + and +N more left to the day's list under the month, which shows */
@container (max-width: 600px) {
  .swd-cal-week {
    min-height: 3.6em;
  }
  .swd-cal-day {
    padding: 2px;
    cursor: pointer;
  }
  .swd-cal-week > .swd-cal-item {
    margin: 0 2px;
  }
  .swd-cal-grid .swd-cal-item {
    height: 5px;
    padding: 0;
    border: 0;
    border-radius: 3px;
    background: var(--swd-accent-now);
    pointer-events: none;
  }
  .swd-cal-grid .swd-cal-item > * {
    display: none;
  }
  .swd-cal-grid .swd-cal-item[data-swd-item-color] {
    background: var(--swd-item);
  }
  .swd-cal-grid :is(.swd-cal-add, .swd-cal-more) {
    display: none;
  }
  /* (A week opened whole where the calendar was wide: closed again here too) */
  .swd-cal-grid .swd-cal-fewer {
    display: block;
    justify-self: center;
  }
  .swd-cal-agenda {
    display: flex;
  }
  .swd-cal-picked {
    box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--swd-accent-now) 55%, transparent);
  }
  .swd-cal-by {
    flex-basis: 100%;
    margin-left: 0;
  }
}
/* The timeline: a row an item, its name on the left (kept in view as the axis scrolls sideways: sticky), its bar on an axis
   of days; its head (Today, the scale, what the bars are of). Its width the place's: a container. The names' width in
   pixels: the same for every element using it, whatever its font size */
.swd-tl {
  container-type: inline-size;
  --swd-tl-names: 190px;
  --swd-tl-row: 34px;
}
.swd-tl-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
  margin-bottom: 8px;
}
.swd-tl-today,
.swd-tl-scale {
  display: inline-flex;
  align-items: center;
  min-height: 30px;
  padding: 2px 10px;
  border: 1px solid var(--swd-line-now);
  border-radius: 6px;
  color: inherit;
  background: none;
  font: inherit;
  cursor: pointer;
}
.swd-tl-scales {
  display: inline-flex;
}
.swd-tl-scale {
  border-radius: 0;
}
.swd-tl-scale + .swd-tl-scale {
  margin-left: -1px;
}
.swd-tl-scale:first-child {
  border-radius: 6px 0 0 6px;
}
.swd-tl-scale:last-child {
  border-radius: 0 6px 6px 0;
}
.swd-tl-scale[aria-pressed="true"] {
  position: relative;
  border-color: var(--swd-accent-now);
  color: var(--swd-accent-now);
  background: color-mix(in srgb, var(--swd-accent-now) 12%, transparent);
}
.swd-tl-today:hover,
.swd-tl-scale:hover {
  background: var(--swd-hover);
}
.swd-tl-by {
  margin-left: auto;
  color: var(--swd-quiet);
  font-size: 0.85em;
}
/* (A stacking context of its own: its names, bars and today's line over each other, not over what is around it) */
.swd-tl-box {
  position: relative;
  isolation: isolate;
  overflow-x: auto;
  border: 1px solid var(--swd-line-now);
  border-radius: 8px;
}
.swd-tl-axis-row,
.swd-tl-row {
  display: flex;
  width: max-content;
}
/* The names' column: over the bars scrolled under it */
.swd-tl-corner,
.swd-tl-name {
  position: sticky;
  left: 0;
  z-index: 3;
  flex: none;
  box-sizing: border-box;
  width: var(--swd-tl-names);
  border-right: 1px solid var(--swd-line-now);
  background: var(--swd-background, var(--sw-background, var(--root-background-color, #fff)));
}
.swd-tl-corner {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 4px;
  padding: 4px 4px 4px 8px;
  border-bottom: 1px solid var(--swd-line-now);
  color: var(--swd-quiet);
  font-size: 0.8em;
}
.swd-tl-axis {
  flex: none;
  border-bottom: 1px solid var(--swd-line-now);
}
.swd-tl-months,
.swd-tl-units {
  position: relative;
  height: 22px;
}
.swd-tl-month,
.swd-tl-unit {
  position: absolute;
  top: 0;
  bottom: 0;
  box-sizing: border-box;
  overflow: hidden;
  padding: 2px 6px;
  border-left: 1px solid var(--swd-line-now);
  font-size: 0.8em;
  white-space: nowrap;
}
.swd-tl-month {
  /* (Its name cut at the month's edge, never over the next month's: a clip, not overflow, which would end its stickiness;
     the browser places a sticky name anew only once the box scrolls, so drawn scrolled it may start past its place) */
  overflow: visible;
  clip-path: inset(0);
  font-weight: 600;
}
/* A month's name kept in view right of the names while the month is (sticky within its head) */
.swd-tl-month > span {
  position: sticky;
  left: calc(var(--swd-tl-names) + 6px);
}
.swd-tl-unit {
  padding: 2px 0;
  color: var(--swd-quiet);
  text-align: center;
}
.swd-tl-unit.swd-tl-weekend {
  background: color-mix(in srgb, var(--swd-color, var(--sw-color, var(--root-color, currentColor))) 3%, transparent);
}
.swd-tl-unit.swd-tl-now {
  color: var(--swd-background, var(--sw-background, var(--root-background-color, #fff)));
  background: var(--swd-accent-now);
  font-weight: 600;
}
/* The rows: today's line and the weekends (Days) or the weeks' starts (Weeks) each row's background, under its bar; the
   weekends quiet, as the axis' heads show them */
.swd-tl-rows {
  --swd-tl-quiet: color-mix(in srgb, var(--swd-color, var(--sw-color, var(--root-color, currentColor))) 3%, transparent);
  --swd-tl-today: linear-gradient(
    to right,
    transparent calc(var(--swd-tl-now) - 1px),
    color-mix(in srgb, var(--swd-accent-now) 70%, transparent) calc(var(--swd-tl-now) - 1px) calc(var(--swd-tl-now) + 1px),
    transparent calc(var(--swd-tl-now) + 1px)
  );
}
.swd-tl-rows .swd-tl-track {
  background-image: var(--swd-tl-today), var(--swd-tl-rule);
}
.swd-tl-by-days .swd-tl-track {
  background-image:
    var(--swd-tl-today),
    var(--swd-tl-rule),
    repeating-linear-gradient(to right, transparent 0 calc(5 * var(--swd-tl-day)), var(--swd-tl-quiet) calc(5 * var(--swd-tl-day)) calc(7 * var(--swd-tl-day)));
}
.swd-tl-by-weeks .swd-tl-track {
  background-image:
    var(--swd-tl-today),
    var(--swd-tl-rule),
    repeating-linear-gradient(to right, var(--swd-line-now) 0 1px, transparent 1px calc(7 * var(--swd-tl-day)));
}
/* A row's line under it: its name's border, and in its track a background under today's line (a border of the row cut
   that line into a piece a row); every row of one height, the names shown or folded to a strip */
.swd-tl-row {
  --swd-tl-rule: linear-gradient(to top, var(--swd-line-now) 1px, transparent 1px);
  height: calc(var(--swd-tl-row) + 1px);
}
.swd-tl-row > :first-child {
  height: 100%;
  border-bottom: 1px solid var(--swd-line-now);
}
.swd-tl-row:last-child {
  --swd-tl-rule: linear-gradient(transparent, transparent);
}
.swd-tl-row:last-child > :first-child {
  border-bottom: 0;
}
.swd-tl-name {
  overflow: hidden;
  padding: 0 8px;
  border-radius: 0;
  border-top: 0;
  border-bottom: 0;
  border-left: 0;
  color: inherit;
  font: inherit;
  font-size: 0.9em;
  line-height: var(--swd-tl-row);
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}
.swd-tl-name[data-swd-item-color] {
  box-shadow: inset 3px 0 0 var(--swd-item);
  background: color-mix(in srgb, var(--swd-item) 9%, var(--swd-background, var(--sw-background, var(--root-background-color, #fff))));
}
.swd-tl-name:hover {
  background: color-mix(in srgb, var(--swd-color, var(--sw-color, var(--root-color, #000))) 5%, var(--swd-background, var(--sw-background, var(--root-background-color, #fff))));
}
.swd-tl-track {
  position: relative;
  flex: none;
  height: 100%;
}
/* A row without a start: a press there gives it that day */
.swd-tl-empty {
  cursor: copy;
}
.swd-tl-empty:hover {
  background-color: color-mix(in srgb, var(--swd-accent-now) 4%, transparent);
}
/* The names' column folded to a strip (the corner's button, kept per browser; folded where the place is narrow): the items'
   icons alone, their names their titles (the bars name them), a group's title over its row, a row without a bar naming its
   item in what it says */
.swd-tl-fold {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: 5px;
  color: var(--swd-quiet);
  background: none;
  cursor: pointer;
}
.swd-tl-fold svg {
  width: 14px;
  height: 14px;
}
.swd-tl-fold:hover,
.swd-tl-fold:focus-visible {
  color: inherit;
  background: var(--swd-hover);
}
.swd-tl-folded .swd-tl-box {
  --swd-tl-names: 40px;
}
.swd-tl-folded .swd-tl-corner {
  justify-content: center;
  padding: 4px 0;
}
.swd-tl-folded :is(.swd-tl-count, .swd-tl-name-text) {
  display: none;
}
.swd-tl-name-initial {
  display: none;
}
.swd-tl-folded .swd-tl-name-initial {
  display: inline;
  color: var(--swd-quiet);
  font-size: 0.72em;
  font-weight: 600;
  letter-spacing: -0.02em;
}
.swd-tl-folded .swd-tl-name {
  padding: 0;
  text-align: center;
}
.swd-tl-folded .swd-tl-name > .swd-item-icon {
  margin: 0;
}
.swd-tl-folded .swd-tl-group-cell {
  overflow: visible;
}
.swd-tl-folded .swd-tl-group-cell .swd-group-head {
  flex: none;
}
.swd-tl-folded .swd-tl-group-cell .swd-group-label {
  overflow: visible;
}
.swd-tl-hint-name {
  display: none;
}
.swd-tl-folded .swd-tl-hint-name {
  display: inline;
  color: var(--swd-color, var(--sw-color, var(--root-color, inherit)));
  font-style: normal;
}
/* A group's head (views/groups.ts): its title in the names' column, held there as the axis scrolls, a quiet ground; the
   axis' days and today go on through it */
.swd-tl-group {
  background: var(--swd-surface);
}
.swd-tl-group-cell {
  position: sticky;
  left: 0;
  z-index: 3;
  flex: none;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  width: var(--swd-tl-names);
  padding: 0 4px;
  border-right: 1px solid var(--swd-line-now);
  /* (Over the bars scrolled under it: never see-through, whatever the page's ground) */
  background: linear-gradient(var(--swd-surface), var(--swd-surface)), var(--swd-background, var(--sw-background, var(--root-background-color, #fff)));
  overflow: hidden;
  white-space: nowrap;
}
.swd-tl-none {
  margin: 0;
  padding: 12px;
  color: var(--swd-quiet);
  font-size: 0.9em;
}
.swd-tl-group-cell .swd-group-head {
  min-width: 0;
}
.swd-tl-group-cell .swd-group-label {
  overflow: hidden;
  text-overflow: ellipsis;
}
.swd-tl-group-track {
  height: 30px;
}
/* What a row without a bar says, held in view right of the names as the axis scrolls */
.swd-tl-hint {
  position: sticky;
  left: calc(var(--swd-tl-names) + 8px);
  display: inline-block;
  padding: 0 8px;
  color: var(--swd-quiet);
  font-size: 0.8em;
  font-style: italic;
  line-height: var(--swd-tl-row);
  white-space: nowrap;
  pointer-events: none;
}
.swd-tl-hint.swd-invalid {
  border: 0;
  color: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
}
/* The day a press gives: a bar of one day, dashed, under the pointer */
.swd-tl-ghost {
  position: absolute;
  top: 5px;
  bottom: 5px;
  box-sizing: border-box;
  border: 1px dashed var(--swd-accent-now);
  border-radius: 5px;
  background: color-mix(in srgb, var(--swd-accent-now) 12%, transparent);
  pointer-events: none;
}
.swd-tl-ghost[hidden] {
  display: none;
}
/* A bar: its name in it (seen past its end where it is short: the bar's own overflow shown) */
.swd-tl-bar {
  position: absolute;
  top: 5px;
  bottom: 6px;
  z-index: 1;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  min-width: 6px;
  padding: 0 8px;
  border: 1px solid color-mix(in srgb, var(--swd-accent-now) 60%, transparent);
  border-radius: 5px;
  background: color-mix(in srgb, var(--swd-accent-now) 20%, var(--swd-background, var(--sw-background, var(--root-background-color, #fff))));
  font-size: 0.85em;
  white-space: nowrap;
  cursor: pointer;
  /* (A finger's move scrolls the timeline, either way, until it is held on a bar: timeline.ts takes it then) */
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}
.swd-tl-bar.swd-tl-movable {
  cursor: grab;
}
.swd-tl-bar:hover,
.swd-tl-bar:focus-visible {
  background: color-mix(in srgb, var(--swd-accent-now) 32%, var(--swd-background, var(--sw-background, var(--root-background-color, #fff))));
}
.swd-tl-bar.swd-invalid {
  border-style: dashed;
}
/* A bar going on past the axis' reach: its ends dashed */
.swd-tl-bar.swd-tl-beyond {
  border-left-style: dashed;
  border-right-style: dashed;
}
.swd-tl-dragging {
  z-index: 2;
  cursor: grabbing;
  box-shadow: 0 2px 8px rgb(0 0 0 / 20%);
}
.swd-tl-bar-text {
  overflow: visible;
  pointer-events: none;
}
/* The properties a timeline shows (Visible properties in ⋯): after its bar on its row, part of the bar so they go with it as
   it is dragged; quiet, on one line, taking no press. As wide as the axis leaves after the bar (set inline), cut past it:
   else they would widen the box past its days; none while the bar is dragged (a bar dragged past the axis widens it, so it
   scrolls on, its values not) */
.swd-tl-dragging .swd-tl-values {
  display: none;
}
.swd-tl-values {
  position: absolute;
  top: 50%;
  left: calc(100% + 8px);
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--swd-quiet);
  font-size: 0.85em;
  overflow: hidden;
  white-space: nowrap;
  transform: translateY(-50%);
  pointer-events: none;
}
.swd-tl-value {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
/* Its ends: dragged to change its start or its end (shown as it is hovered; on a touch screen always) */
.swd-tl-handle {
  position: absolute;
  top: -1px;
  bottom: -1px;
  width: 8px;
  cursor: ew-resize;
}
.swd-tl-handle-start {
  left: -1px;
  border-radius: 5px 0 0 5px;
}
.swd-tl-handle-end {
  right: -1px;
  border-radius: 0 5px 5px 0;
}
.swd-tl-bar:hover > .swd-tl-handle {
  background: color-mix(in srgb, var(--swd-accent-now) 55%, transparent);
}
@media (hover: none) {
  .swd-tl-handle {
    width: 10px;
    background: color-mix(in srgb, var(--swd-accent-now) 35%, transparent);
  }
}
/* A narrow place: the names' column narrower */
@container (max-width: 600px) {
  .swd-tl-box {
    --swd-tl-names: 110px;
  }
  .swd-tl-by {
    flex-basis: 100%;
    margin-left: 0;
  }
}
/* The board: columns side by side, scrolled sideways where they are more than the page's width */
.swd-board {
  display: flex;
  gap: 10px;
  overflow-x: auto;
  padding-bottom: 6px;
}
/* Each column as wide as the others, whatever its cards hold (--swd-column-width, a space-style may set it on .swd-place):
   their text wraps, as in Notion */
.swd-board-column {
  flex: 0 0 var(--swd-column-width, 16em);
  width: var(--swd-column-width, 16em);
  min-width: 0;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--swd-color, var(--sw-color, var(--root-color))) 5%, var(--swd-background, var(--sw-background, var(--root-background-color))));
}
/* A drag: the column under the pointer tinted, the card dragged faded where it was, a line where it goes */
.swd-board-column.swd-drop {
  background: color-mix(in srgb, var(--swd-accent, var(--sw-accent, var(--ui-accent-color))) 10%, var(--swd-background, var(--sw-background, var(--root-background-color))));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--swd-accent, var(--sw-accent, var(--ui-accent-color))) 45%, transparent);
}
.swd-board-card.swd-dragging {
  opacity: 0.35;
}
.swd-board-drop-line {
  height: 3px;
  margin: -1.5px 0;
  border-radius: 2px;
  background: var(--swd-accent, var(--sw-accent, var(--ui-accent-color)));
  pointer-events: none;
}
.swd-board-title {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  font-size: 0.9em;
}
.swd-board-cards {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-height: 1.5em;
}
.swd-board-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  overflow-wrap: anywhere;
  padding: 6px 8px;
  border: 1px solid var(--swd-line, var(--sw-line, var(--button-border-color, rgba(128, 128, 128, 0.3))));
  border-radius: 6px;
  background: var(--swd-background, var(--sw-background, var(--root-background-color)));
  cursor: grab;
}

/* The settings dialog (the command "Silverware Database: Settings"), Properties, a conflict, a database deleted
   (Silverware Core's dialogs, base swd-settings): the toolbar's settings' look, its frame the template's; tabs, rows in
   cards, switches; of one height, so switching tabs moves nothing */
/* <shared-dialog> generated from its template by scripts/sharedstyles.mjs (npm run build): edit the template, not this */
/* A dialog's frame (Silverware Core's dialogs, silverware-core/src/ui/dialog.tsx; `swd-settings` the dialog's base (e.g. swt-dialog)):
   over the page and SilverBullet's top bar, in the part of the window an on-screen keyboard leaves (--sw-view-*), in the
   page's colors. Its size, its subtitle's font and what is in its body and foot are the plugin's page's own */
.swd-settings-backdrop {
  position: fixed;
  inset: 0;
  top: var(--sw-view-top, 0);
  bottom: auto;
  height: 100vh;
  height: var(--sw-view-height, 100dvh);
  z-index: var(--sw-layer-dialog);
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--modal-backdrop-color, rgba(0, 0, 0, 0.35));
  font-family: var(--swd-font, var(--sw-font, var(--ui-font, system-ui, sans-serif)));
}
/* No browser's tap highlight in a dialog (a phone's grey or blue box over what a finger taps): its controls show what a
   tap does (their hover's look, or what the tap opens). Inherited by all in it */
.swd-settings-backdrop,
.swd-settings {
  -webkit-tap-highlight-color: transparent;
}
.swd-settings {
  --swd-settings-line: var(--swd-line, var(--sw-line, var(--button-border-color, rgba(128, 128, 128, 0.3))));
  --swd-settings-card: color-mix(in srgb, var(--swd-color, var(--sw-color, var(--root-color))) 4%, var(--swd-background, var(--sw-background, var(--root-background-color))));
  display: flex;
  flex-direction: column;
  /* (Its border within the height: SilverBullet sets no box-sizing) */
  box-sizing: border-box;
  max-height: calc(100vh - 32px);
  max-height: calc(var(--sw-view-height, 100dvh) - 32px);
  color: var(--swd-color, var(--sw-color, var(--root-color)));
  background: var(--swd-background, var(--sw-background, var(--root-background-color)));
  border: 1px solid var(--swd-settings-line);
  border-radius: 10px;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.28);
  font-size: 14px;
  overflow: hidden;
}
.swd-settings:focus {
  outline: none;
}
.swd-settings button {
  font: inherit;
  color: inherit;
  cursor: pointer;
}
.swd-settings-head {
  flex: none;
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 14px 16px 8px;
}
.swd-settings-titles {
  flex: 1;
  min-width: 0;
}
.swd-settings-title {
  margin: 0;
  font-size: 17px;
  line-height: 1.3;
}
.swd-settings-subtitle {
  margin: 2px 0 0;
  font-size: 12px;
  opacity: 0.65;
}
.swd-settings-close,
.swd-settings-peek {
  display: inline-flex;
  padding: 5px;
  background: none;
  border: 0;
  border-radius: 6px;
  opacity: 0.65;
}
.swd-settings-close:hover,
.swd-settings-peek:hover,
.swd-settings-peek[aria-pressed="true"] {
  opacity: 1;
  background: var(--swd-settings-card);
}
.swd-settings-close svg,
.swd-settings-peek svg {
  width: 16px;
  height: 16px;
}
.swd-settings-peek {
  touch-action: none;
}
.swd-settings-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.swd-settings-foot {
  flex: none;
}
/* Held at the window's top (anchor: "top"; whether the page under it is darkened is the plugin's page's) */
.swd-settings-backdrop.swd-settings-backdrop-top {
  align-items: flex-start;
}
/* The look at the page under the dialog: the page the user's meanwhile (presses, scrolling), the way back alone taking
   presses, the dialog gone */
.swd-settings-backdrop.swd-settings-peeking {
  background: transparent;
  pointer-events: none;
}
.swd-settings-peeking > .swd-settings {
  opacity: 0;
  transition: opacity 0.12s;
}
.swd-settings-peek-back {
  display: none;
}
.swd-settings-peeking > .swd-settings-peek-back {
  display: block;
  position: absolute;
  left: 50%;
  bottom: 24px;
  transform: translateX(-50%);
  padding: 10px 18px;
  font: inherit;
  white-space: nowrap;
  color: #fff;
  background: var(--swd-accent, var(--sw-accent, var(--ui-accent-color, #4a7cf0)));
  border: 0;
  border-radius: 999px;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.3);
  cursor: pointer;
  pointer-events: auto;
}
.swd-settings-peeking > .swd-settings-peek-back:focus-visible {
  outline: 2px solid var(--swd-color, var(--sw-color, var(--root-color, #000)));
  outline-offset: 2px;
}
/* </shared-dialog> */
.swd-settings {
  /* Of one height whatever its tab shows (switching tabs moves nothing), 560px where the window has room;
     its body scrolls (a phone: the whole screen, below) */
  width: min(600px, calc(100vw - 24px));
  height: min(560px, calc(100vh - 32px));
  height: min(560px, calc(var(--sw-view-height, 100dvh) - 32px));
}
/* One row however many tabs: too wide for the dialog (a phone), it scrolls sideways */
.swd-settings-tabs {
  /* Never shrunk by a tall body (it scrolls sideways, so a column's flex would squeeze it: on a phone it slid under the body) */
  flex: none;
  display: flex;
  flex-wrap: nowrap;
  overflow-x: auto;
  scrollbar-width: none;
  gap: 2px;
  padding: 0 12px;
  border-bottom: 1px solid var(--swd-settings-line);
}
.swd-settings-tab {
  flex: none;
  white-space: nowrap;
  padding: 7px 10px;
  margin-bottom: -1px;
  background: none;
  border: 0;
  border-bottom: 2px solid transparent;
  opacity: 0.7;
}
.swd-settings-tab:hover {
  opacity: 1;
}
.swd-settings-tab[aria-selected="true"] {
  opacity: 1;
  font-weight: 600;
  border-bottom-color: var(--swd-accent, var(--sw-accent, var(--ui-accent-color)));
}
.swd-settings-body {
  padding: 4px 16px 12px;
}
.swd-settings-panel[hidden] {
  display: none;
}
.swd-settings-group {
  margin: 14px 2px 6px;
  font-size: 12px;
  font-weight: 600;
  opacity: 0.6;
}
.swd-settings-panel > .swd-settings-card:first-child {
  margin-top: 12px;
}
.swd-settings-card {
  background: var(--swd-settings-card);
  border: 1px solid var(--swd-settings-line);
  border-radius: 8px;
}
.swd-settings-card > :not(:first-child) {
  border-top: 1px solid var(--swd-settings-line);
}
.swd-settings-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 9px 12px;
}
.swd-settings-label {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}
.swd-settings-module-name,
.swd-settings-name {
  font-weight: 500;
}
.swd-settings-hint {
  font-size: 12px;
  line-height: 1.35;
  opacity: 0.62;
}
.swd-settings-row select,
.swd-settings-row input[type="number"],
.swd-settings-row input[type="text"] {
  flex: none;
  font: inherit;
  color: inherit;
  background: var(--swd-background, var(--sw-background, var(--root-background-color)));
  border: 1px solid var(--swd-settings-line);
  border-radius: 6px;
  padding: 4px 8px;
}
.swd-settings-row select {
  max-width: 55%;
}
.swd-settings-row input[type="number"] {
  width: 6.5em;
}
.swd-settings-row input[type="text"] {
  /* (A width of its own: a text field's default comes from its font's character widths and its size of 20, which
     change with the font's files, as SilverBullet's Inter did when it was split into subsets. Its padding and border
     inside it, so it is never wider than its row) */
  box-sizing: border-box;
  width: 16.8em;
  max-width: 100%;
}
.swd-settings-row input.swd-settings-invalid {
  border-color: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
}
/* A switch: the checkbox (invisible, still focusable) drawn as a track and a knob */
.swd-settings-switch {
  position: relative;
  flex: none;
  width: 34px;
  height: 20px;
}
.swd-settings-switch input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}
.swd-settings-knob {
  position: absolute;
  inset: 0;
  border-radius: 10px;
  background: color-mix(in srgb, var(--swd-color, var(--sw-color, var(--root-color))) 22%, var(--swd-background, var(--sw-background, var(--root-background-color))));
  transition: background 0.15s;
  pointer-events: none;
}
.swd-settings-knob::after {
  content: "";
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
  transition: transform 0.15s;
}
.swd-settings-switch input:checked + .swd-settings-knob {
  background: var(--swd-accent, var(--sw-accent, var(--ui-accent-color)));
}
.swd-settings-switch input:checked + .swd-settings-knob::after {
  transform: translateX(14px);
}
.swd-settings-switch input:focus-visible + .swd-settings-knob {
  outline: 2px solid var(--swd-accent, var(--sw-accent, var(--ui-accent-color)));
  outline-offset: 2px;
}
.swd-settings-switch input:disabled + .swd-settings-knob {
  opacity: 0.5;
}
/* A module's own settings: under it, indented, while it is on */
.swd-settings-module-settings {
  margin: 0 12px 10px 24px;
  border-left: 2px solid var(--swd-settings-line);
}
.swd-settings-module-settings .swd-settings-row {
  padding: 6px 0 6px 12px;
}
.swd-settings-module-settings[hidden] {
  display: none;
}
.swd-settings-foot {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px 12px;
  border-top: 1px solid var(--swd-settings-line);
}
.swd-settings-note {
  flex: 1;
  font-size: 12px;
  opacity: 0.75;
}
.swd-settings-cancel,
.swd-settings-save {
  padding: 6px 16px;
  border-radius: 6px;
  border: 1px solid var(--swd-settings-line);
  background: var(--swd-background, var(--sw-background, var(--root-background-color)));
}
/* (Within the dialog: over its rule giving every button its text's color) */
.swd-settings .swd-settings-save {
  color: #fff;
  background: var(--swd-accent, var(--sw-accent, var(--ui-accent-color)));
  border-color: var(--swd-accent, var(--sw-accent, var(--ui-accent-color)));
}
.swd-settings-save:disabled {
  opacity: 0.45;
  cursor: default;
}
/* Deleting a database (core/deletedatabase.tsx): what goes, its name typed, Delete in the danger color */
.swd-settings.swd-delete-database {
  width: min(520px, calc(100vw - 32px));
  height: auto;
}
.swd-delete-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.swd-delete-status:empty {
  display: none;
}
.swd-delete-status {
  margin: 0;
  color: var(--swd-quiet);
  /* (Its counts' digits of one width: the line does not shift as they change) */
  font-variant-numeric: tabular-nums;
}
.swd-delete-status.swd-delete-problem {
  color: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
}
.swd-delete-lines {
  margin: 0;
  padding-left: 20px;
}
.swd-delete-lines li + li {
  margin-top: 4px;
}
.swd-delete-ask {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.swd-delete-ask[hidden] {
  display: none;
}
/* Its uploaded files, deleted with it where ticked */
.swd-delete-files {
  display: flex;
  gap: 8px;
  align-items: flex-start;
}
.swd-delete-files[hidden] {
  display: none;
}
.swd-delete-name {
  padding: 6px 8px;
  border: 1px solid var(--swd-settings-line);
  border-radius: 6px;
  color: inherit;
  background: var(--swd-background, var(--sw-background, var(--root-background-color)));
  font: inherit;
}
.swd-settings-save.swd-delete-confirm {
  background: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
  border-color: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
}
/* The dialog of a write changed since it was shown (core/conflictdialog.tsx): the lines writing it would change on each
   page, as Silverware Tags' review shows them (shared/diffview.tsx: swd-diff-*) */
/* (Of the dialogs' one height, its body scrolling: as many items and pages as the conflict has, the dialog stays) */
.swd-settings.swd-conflict {
  width: min(760px, calc(100vw - 32px));
}
/* (Their buttons at the right of their foot, as the settings' are with a note beside them) */
.swd-settings:is(.swd-conflict, .swd-delete-database) .swd-settings-foot {
  justify-content: flex-end;
}
.swd-conflict-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow: auto;
}
.swd-conflict-section {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
}
.swd-conflict-note {
  margin: 0;
  color: var(--swd-quiet);
}
.swd-conflict-document + .swd-conflict-document {
  margin-top: 8px;
}
.swd-conflict-summary {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}
.swd-conflict-name {
  font-weight: 600;
  overflow-wrap: anywhere;
}
.swd-conflict-open {
  margin-left: auto;
  text-decoration: none;
  padding: 2px 8px;
  border: 1px solid var(--swd-settings-line);
  border-radius: 6px;
  color: inherit;
  background: transparent;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
/* A formula's field (shared/formulafield.tsx): a formula property's in the properties' dialog */
/* <shared-formulafield> generated from its template by scripts/sharedstyles.mjs (npm run build): edit the template, not this */
/* A formula's field (shared/formulafield.tsx, any plugin's dialog): the choices for the name typed in a list under it, the syntax of the function the caret is in. `--swd-formulafield-line` its lines' color, where the plugin's differ */
.swd-formulafield {
  display: inline-flex;
  flex-direction: column;
  gap: 4px;
  max-width: 100%;
}
/* The field and its list, the list right under the field */
.swd-formulafield-input {
  position: relative;
  display: inline-flex;
  max-width: 100%;
}
.swd-formulafield-input input.swd-formulafield-text {
  width: 28em;
  max-width: 100%;
  padding: 4px 6px;
  font: inherit;
  font-family: var(--editor-monospace-font, monospace);
  color: inherit;
  background: var(--swd-background, var(--sw-background, var(--root-background-color)));
  border: 1px solid var(--swd-formulafield-line, var(--swd-line, var(--sw-line, var(--button-border-color, rgba(128, 128, 128, 0.3)))));
  border-radius: 6px;
  min-width: 0;
}
/* Over the dialog (fixed: its body scrolls and would cut it), placed under the field by the script */
.swd-formulafield-choices {
  position: fixed;
  z-index: 2;
  min-width: 16em;
  max-width: min(32em, calc(100vw - 24px));
  max-height: 14em;
  overflow: auto;
  padding: 3px;
  background: var(--swd-background, var(--sw-background, var(--root-background-color)));
  border: 1px solid var(--swd-formulafield-line, var(--swd-line, var(--sw-line, var(--button-border-color, rgba(128, 128, 128, 0.3)))));
  border-radius: 6px;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.2);
}
.swd-formulafield-choices[hidden] {
  display: none;
}
.swd-formulafield-choice {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 3px 8px;
  border-radius: 4px;
  cursor: pointer;
}
.swd-formulafield-choice:hover,
.swd-formulafield-choice-active {
  background: color-mix(in srgb, var(--swd-accent, var(--sw-accent, var(--ui-accent-color))) 18%, transparent);
}
.swd-formulafield-choice-name {
  font-family: var(--editor-monospace-font, monospace);
}
.swd-formulafield-choice-kind {
  font-size: 11px;
  opacity: 0.6;
}
.swd-formulafield-problem {
  font-size: 12px;
  color: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
}
.swd-formulafield-problem:empty {
  display: none;
}
.swd-formulafield-help {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-width: 34em;
}
.swd-formulafield-help:empty {
  display: none;
}
.swd-formulafield-syntax {
  font-size: 12px;
}
.swd-formulafield-syntax b {
  color: var(--swd-accent, var(--sw-accent, var(--ui-accent-color)));
}
.swd-formulafield-description {
  margin: 0;
  font-size: 12px;
  opacity: 0.7;
}
/* </shared-formulafield> */
/* <shared-diff> generated from its template by scripts/sharedstyles.mjs (npm run build): edit the template, not this */
/* A document's change as a review shows it (shared/diffview.tsx): its runs of lines, each its first line's number, the
   lines removed and added */
.swd-diff {
  padding: 4px 10px 8px;
  font: 12px/1.5 var(--editor-monospace-font, monospace);
}
.swd-diff-run + .swd-diff-run {
  margin-top: 6px;
}
.swd-diff-line-number {
  font-family: var(--swd-font, var(--sw-font, var(--ui-font, system-ui, sans-serif)));
  font-size: 11px;
  opacity: 0.55;
}
.swd-diff-removed,
.swd-diff-added {
  padding: 0 6px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  border-radius: 3px;
}
.swd-diff-removed {
  background: color-mix(in srgb, var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828))) 14%, transparent);
}
.swd-diff-removed::before {
  content: "− ";
  opacity: 0.6;
}
.swd-diff-added {
  background: color-mix(in srgb, #2e9e4f 16%, transparent);
}
.swd-diff-added::before {
  content: "+ ";
  opacity: 0.6;
}
/* </shared-diff> */
@media (max-width: 480px), (pointer: coarse) and (max-height: 600px) {
  .swd-settings {
    width: 100vw;
    height: 100vh;
    height: var(--sw-view-height, 100dvh);
    max-height: none;
    border: 0;
    border-radius: 0;
  }
  .swd-settings-body {
    flex: 1 1 auto;
  }
  .swd-settings-tab {
    padding: 10px 12px;
  }
  .swd-settings-row {
    min-height: 44px;
  }
  .swd-settings-cancel,
  .swd-settings-save {
    padding: 10px 18px;
  }
  .swd-settings-row {
    flex-wrap: wrap;
  }
  /* The name keeps room to be read; a control that does not fit beside it goes under it, the row's width */
  .swd-settings-label {
    flex: 1 1 14em;
  }
  .swd-settings-row select {
    flex: 1 1 auto;
    max-width: 100%;
  }
  .swd-settings-row select,
  .swd-settings-row input[type="number"],
  .swd-settings-row input[type="text"] {
    font-size: 16px;
  }
}
/* The properties' dialog (the Properties module): a property a row (grip, type's icon, name, type), dragged to its place;
   a row open shows its details under it; options a list of their own, each with its grip, color, name and × */
.swd-properties {
  /* (Positioned: a picker of a property's, its icon's, opens in it under its button, past the list's clipped edge) */
  position: relative;
  --swd-line-now: var(--swd-settings-line);
  --swd-quiet: color-mix(in srgb, var(--swd-color, var(--sw-color, var(--root-color, currentColor))) 68%, transparent);
  --swd-hover: color-mix(in srgb, var(--swd-color, var(--sw-color, var(--root-color, currentColor))) 7%, transparent);
  --swd-accent-now: var(--swd-accent, var(--sw-accent, var(--ui-accent-color, #4a6cf7)));
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.swd-properties input,
.swd-properties select {
  box-sizing: border-box;
  min-height: 32px;
  padding: 4px 8px;
  border: 1px solid var(--swd-line-now);
  border-radius: 6px;
  color: inherit;
  background: var(--swd-background, var(--sw-background, var(--root-background-color)));
  font: inherit;
}
.swd-props {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--swd-line-now);
  border-radius: 8px;
  overflow: hidden;
}
.swd-prop + .swd-prop {
  border-top: 1px solid var(--swd-line-now);
}
.swd-prop-row {
  display: flex;
  align-items: center;
}
.swd-prop-grip {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 28px;
  min-height: 40px;
  padding: 0;
  border: 0;
  color: var(--swd-quiet);
  background: none;
  cursor: grab;
  touch-action: none;
  opacity: 0.6;
}
.swd-prop-grip:hover,
.swd-prop-grip:focus-visible {
  opacity: 1;
}
.swd-prop-grip svg {
  width: 16px;
  height: 16px;
}
.swd-prop-head {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  gap: 8px;
  min-width: 0;
  min-height: 40px;
  padding: 4px 6px 4px 0;
  border: 0;
  color: inherit;
  background: none;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.swd-prop-row:hover {
  background: var(--swd-hover);
}
.swd-prop-icon,
.swd-prop-lock,
.swd-prop-chevron {
  display: inline-flex;
  flex: 0 0 auto;
  color: var(--swd-quiet);
}
.swd-prop-icon svg,
.swd-prop-lock svg,
.swd-prop-chevron svg {
  width: 16px;
  height: 16px;
}
/* What the draft does to a property, after its name in the list until Save: Changed, New, Removed (its name struck) */
.swd-prop-mark {
  flex: 0 0 auto;
  padding: 0 6px;
  border-radius: 4px;
  color: var(--swd-accent-now);
  background: color-mix(in srgb, var(--swd-accent-now) 12%, transparent);
  font-size: 0.75em;
  line-height: 1.6;
}
.swd-prop-mark-removed {
  color: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
  background: color-mix(in srgb, var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828))) 12%, transparent);
}
.swd-prop-removed .swd-prop-name,
.swd-prop-removed .swd-prop-type {
  text-decoration: line-through;
  opacity: 0.6;
}
/* Save, nothing changed: nothing to write */
.swd-properties-save:disabled {
  opacity: 0.45;
  cursor: default;
}
/* A property required: a * after its name in the list */
.swd-prop-required {
  margin-left: 3px;
  color: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
  font-weight: 600;
}
.swd-prop-name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
}
.swd-prop-type {
  flex: 0 0 auto;
  color: var(--swd-quiet);
  font-size: 0.9em;
}
.swd-prop-chevron {
  padding: 0 10px 0 4px;
  cursor: pointer;
  transition: transform 0.15s;
}
.swd-prop-open .swd-prop-chevron {
  transform: rotate(90deg);
}
.swd-prop-open > .swd-prop-row {
  background: var(--swd-hover);
}
/* A property open: its fields one a line, the name of each at the left (above it on a phone) */
.swd-prop-detail {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px 14px 28px;
}
/* A property's own icon (an emoji) where its type's would be: as large as that, centered in its place */
.swd-prop-own-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  line-height: 1;
}
/* Its icon's field in its details: what is shown, and the way to change it */
.swd-property-icon {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  justify-self: start;
  padding: 4px 10px;
  border: 1px solid var(--swd-line-now);
  border-radius: 6px;
  color: inherit;
  background: none;
  font: inherit;
  cursor: pointer;
}
.swd-property-icon:hover,
.swd-property-icon[aria-expanded="true"] {
  background: var(--swd-hover);
}
.swd-property-icon-shown svg {
  width: 16px;
  height: 16px;
}
.swd-property-icon-text {
  color: var(--swd-quiet);
  font-size: 0.9em;
}
/* A table's header: a property's own icon before its name */
.swd-table-head-icon {
  margin-right: 0.35em;
  font-weight: normal;
}
/* A formula's column: its ƒ before its name (its values calculated); an error's cell its code, muted */
.swd-table-head-formula {
  display: inline-flex;
  vertical-align: -0.15em;
  color: var(--swd-quiet);
}
.swd-table-head-formula svg {
  width: 1em;
  height: 1em;
}
.swd-table td.swd-formula-error {
  color: color-mix(in srgb, var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828))) 70%, transparent);
  font-size: 0.9em;
}
/* A link (URL): opened in a tab of its own; its address without what says nothing, its path a little quieter */
.swd-link {
  color: var(--link-color, var(--swd-accent-now));
  text-decoration: none;
  overflow-wrap: anywhere;
}
.swd-link:hover {
  text-decoration: underline;
}
.swd-link-rest {
  opacity: 0.7;
}
/* A property's name before its value where the value stands alone (Name in views): quieter than the value */
.swd-field-name {
  margin-right: 4px;
  color: var(--swd-quiet);
}
/* A reference: a link to a page of the space, opened by a press, side by side with the others */
.swd-reference {
  margin-right: 6px;
  color: var(--link-color, var(--swd-accent-now));
  text-decoration: none;
  cursor: pointer;
  overflow-wrap: anywhere;
}
.swd-reference:hover {
  text-decoration: underline;
}
.swd-reference-folder {
  opacity: 0.7;
}
/* Files (Files & media): side by side, each a button opening it. A small line of a fixed height (a table's cell, a list's
   row, a card's line), the rest counted; a large one (the peek's row) wrapping. Each file in its box, whose size the
   script sets on it as variables (`--swd-media-width`, `--swd-media-height`), times the content's zoom
   (`--sw-content-scale`, Silverware Layout's: files zoom with the text); an image held in it from the first (a large one
   drawn before it has loaded), then sized by the script once loaded (fitted in its box, cropped to its middle where too
   narrow or too low); another file its preview, else its icon and name */
.swd-media-strip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  vertical-align: middle;
}
.swd-media-strip.swd-media-small {
  height: var(--swd-media-height);
  overflow: hidden;
}
.swd-media-strip.swd-media-large {
  flex-wrap: wrap;
  gap: 8px;
}
.swd-media-button {
  display: inline-flex;
  flex: none;
  align-items: center;
  max-width: 100%;
  margin: 0;
  padding: 0;
  border: none;
  border-radius: 4px;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
  overflow: hidden;
}
/* A small line narrower than its files (a board's card): each shrinks, a name cut, an image its middle shown; the
   rest's count kept whole */
.swd-media-small .swd-media-button {
  flex: 0 1 auto;
  min-width: 20px;
}
.swd-media-small .swd-media,
.swd-media-small .swd-media-name {
  min-width: 0;
}
.swd-media-button:focus-visible {
  outline: 2px solid var(--swd-accent-now);
  outline-offset: 1px;
}
/* At most its box's width, in px alone: a percentage there counts for nothing as its button is sized by its content, which
   took a long name's whole width (the button wider than its card, hovered and pressed past it to the line's end). Narrower
   where its button is (a flex item of it, shrinking) */
.swd-media {
  display: inline-flex;
  align-items: center;
  min-width: 0;
  max-width: var(--swd-media-width, 100%);
  max-height: var(--swd-media-height, none);
}
.swd-media img {
  display: block;
  max-width: var(--swd-media-width);
  max-height: var(--swd-media-height);
  object-fit: contain;
  border-radius: 3px;
}
/* A file not drawn: its icon and name, a quiet pill */
.swd-media[data-swd-media="file"] {
  gap: 4px;
  padding: 2px 6px;
  border: 1px solid var(--swd-line-now);
  border-radius: 4px;
  background: var(--swd-surface);
}
.swd-media-small .swd-media[data-swd-media="file"] {
  /* (Within its line's box, as much of it at any zoom: 24px of 28 at none) */
  height: calc(var(--swd-media-height) * 6 / 7);
  box-sizing: border-box;
  font-size: 0.85em;
}
.swd-media-icon {
  display: inline-flex;
  flex: none;
  color: var(--swd-quiet);
}
/* (As large as the name beside it: zoomed with the text) */
.swd-media-icon svg {
  width: 1.15em;
  height: 1.15em;
}
.swd-media-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.swd-media-button:hover .swd-media[data-swd-media="file"] {
  background: var(--swd-hover);
}
/* A preview of another plugin's: as large as its box lets it, cut at its right where it is wider (a document's) */
.swd-media[data-swd-media="preview"] {
  justify-content: flex-start;
  overflow: hidden;
}
.swd-media[data-swd-media="preview"] > * {
  max-width: 100%;
  max-height: 100%;
}
/* Where files dragged over it go (a value of files: a table's cell, a card, the peek's row, the files' editor) */
.swd-files-over {
  outline: 2px dashed var(--swd-accent-now);
  outline-offset: -2px;
  background: color-mix(in srgb, var(--swd-accent-now) 8%, transparent);
}
.swd-media-more {
  flex: none;
  padding: 0 4px;
  color: var(--swd-quiet);
  font-size: 0.85em;
}
/* References' editor: a search over the pages, the pages picked then those found, a box each; the list scrolls */
.swd-editor-documents {
  min-width: 16em;
  max-width: min(28em, 90vw);
}
.swd-editor-search {
  box-sizing: border-box;
  width: 100%;
  /* (Not widening the panel by its font's character widths: the panel as wide as its least or its pages' names) */
  contain: inline-size;
  margin-bottom: 4px;
}
.swd-editor-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-height: 16em;
  overflow-y: auto;
}
/* A document's row: its box and name (the label), its folder icon after them, its folder under its name */
.swd-editor-documents .swd-editor-choice {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  column-gap: 6px;
  align-items: start;
  padding: 2px 0;
  white-space: normal;
  overflow-wrap: anywhere;
}
.swd-editor-pick {
  display: contents;
}
.swd-editor-pick > input {
  margin-top: 0.25em;
}
.swd-editor-document-folder {
  grid-column: 2;
  justify-self: start;
  color: var(--swd-quiet);
  font-size: 0.8em;
}
.swd-editor-document-into {
  grid-column: 3;
  grid-row: 1;
}
/* A document's folder and its icon: each puts its path in the search (a new document made there), quiet until hovered */
button.swd-editor-document-folder,
.swd-editor-document-into {
  padding: 0 2px;
  border: none;
  border-radius: 4px;
  background: none;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
button.swd-editor-document-folder {
  font-size: 0.8em;
  color: var(--swd-quiet);
}
.swd-editor-document-into {
  display: inline-flex;
  color: var(--swd-quiet);
  opacity: 0.5;
}
.swd-editor-document-into svg {
  width: 14px;
  height: 14px;
}
.swd-editor-choice:hover .swd-editor-document-into {
  opacity: 1;
}
button.swd-editor-document-folder:hover,
.swd-editor-document-into:hover {
  color: var(--swd-accent-now);
  background: var(--swd-hover);
}
.swd-editor-note {
  padding: 2px 4px;
  color: var(--swd-quiet);
  font-size: 0.9em;
}
/* Files' editor: its files a row each (a grip, the file drawn, its name, ×), scrolled where many; a search of the space's
   files under them, those found a button each (its name, its folder under it), Upload last */
.swd-editor-files {
  /* (Its height cut to the room it has: its list alone scrolls, the field always in view) */
  overflow: hidden;
  gap: 6px;
  /* (As wide as a file's picture, at most 150px, with its grip and its ⋯) */
  width: min(250px, 90vw);
  font-size: 0.9em;
}
.swd-files-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  /* (Room left under it for the field, Upload and what is found: a phone's screen too) */
  flex: 1 1 auto;
  min-height: 0;
  max-height: min(40vh, 30em);
  overflow-y: auto;
}
.swd-files-list:empty {
  display: none;
}
.swd-files-row {
  display: grid;
  /* (Every ⋯ at the right, a few px from the edge: one place to press, whatever the picture's width) */
  grid-template-columns: auto minmax(0, 1fr) auto;
  padding-right: 4px;
  gap: 6px;
  align-items: center;
  padding: 2px;
  border-radius: 4px;
}
.swd-files-row:hover {
  background: var(--swd-hover);
}
.swd-files-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.swd-files-grip,
.swd-files-more {
  display: inline-flex;
  padding: 3px;
  border: 0;
  border-radius: 4px;
  background: none;
  color: var(--swd-quiet);
  cursor: pointer;
}
.swd-files-grip {
  cursor: grab;
  touch-action: none;
}
.swd-files-grip svg {
  width: 14px;
  height: 14px;
}
/* A file's menu: by its ⋯ (beside the file), over everything, the script placing it within the window */
.swd-files-menu-box {
  position: relative;
}
.swd-files-menu {
  position: fixed;
  z-index: var(--sw-layer-dialog);
  display: flex;
  flex-direction: column;
  min-width: 10em;
  padding: 4px;
  border: 1px solid var(--swd-line-now);
  border-radius: 6px;
  background: var(--swd-background, var(--sw-background, var(--root-background-color)));
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
}
.swd-files-menu[hidden] {
  display: none;
}
.swd-files-menu > * {
  padding: 4px 8px;
  border: 0;
  border-radius: 4px;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
}
.swd-files-menu > :hover,
.swd-files-menu > :focus-visible {
  background: var(--swd-hover);
}
.swd-files-grip:hover,
.swd-files-more:hover {
  background: color-mix(in srgb, currentColor 12%, transparent);
  color: var(--swd-color, var(--sw-color, var(--root-color, currentColor)));
}
/* The field adding a file, Upload beside it; those found under them, a line each, cut where long */
.swd-files-add {
  display: flex;
  gap: 6px;
  align-items: center;
}
.swd-files-add .swd-editor-search {
  flex: 1;
  min-width: 0;
  font: inherit;
}
.swd-files-upload {
  flex: none;
  padding: 3px 10px;
  border: 1px solid var(--swd-line-now);
  border-radius: 4px;
  background: var(--swd-surface);
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.swd-files-upload:hover:not(:disabled) {
  background: var(--swd-hover);
}
.swd-files-upload:disabled {
  opacity: 0.5;
  cursor: default;
}
.swd-files-found {
  max-height: 12em;
  overflow-x: hidden;
}
.swd-files-found[hidden] {
  display: none;
}
.swd-files-found-item {
  display: grid;
  justify-items: start;
  width: 100%;
  min-width: 0;
  padding: 3px 6px;
  border: 0;
  border-radius: 4px;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.swd-files-found-item:hover,
.swd-files-found-item:focus-visible {
  background: var(--swd-hover);
}
.swd-files-found-item .swd-editor-document-folder {
  grid-column: 1;
}
.swd-files-found-item > * {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.swd-editor-new {
  color: var(--swd-quiet);
  font-style: italic;
}
/* A link's editor: its address and its text, one under the other */
.swd-editor-link {
  display: flex;
  flex-direction: column;
  gap: 4px;
  /* (A width of its own: its fields' default came from their font's character widths, which change with the font's
     files and with a font of the user's; in the peek the row's, .swd-peek-value's rule) */
  width: 14.5em;
}
.swd-editor-link input {
  width: 100%;
  box-sizing: border-box;
}
/* A share done (Task progress): a short bar filled to it, before its percent */
.swd-progress {
  display: inline-block;
  width: 3em;
  height: 0.45em;
  margin-right: 0.4em;
  vertical-align: middle;
  border-radius: 999px;
  background: var(--swd-line-now);
  overflow: hidden;
}
.swd-progress-done {
  display: block;
  height: 100%;
  background: var(--swd-accent-now);
}
/* A system property's details: what gives its values, in place of its type and settings */
.swd-prop-system {
  margin: 0;
  color: var(--swd-quiet);
}
.swd-prop-field {
  display: grid;
  grid-template-columns: 8em 1fr;
  gap: 4px 12px;
  align-items: center;
}
@media (max-width: 520px) {
  .swd-prop-field {
    grid-template-columns: 1fr;
  }
}
.swd-prop-field-name {
  display: flex;
  flex-direction: column;
  color: var(--swd-quiet);
  font-size: 0.9em;
}
.swd-prop-field-name .swd-settings-hint {
  font-size: 0.85em;
}
/* A formula property's details (src/modules/properties/formula.ts): its field across the width, its panel under it (its
   result for an item, the properties to put in with their values for that item) */
.swd-prop-field.swd-prop-formula {
  align-items: start;
}
.swd-prop-formula > .swd-prop-field-name {
  padding-top: 5px;
}
.swd-formula-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.swd-formula-box .swd-formulafield {
  --swd-formulafield-line: var(--swd-settings-line);
  display: flex;
}
.swd-formula-box .swd-formulafield-input,
.swd-formula-box .swd-formulafield-input input.swd-formulafield-text {
  width: 100%;
}
/* On a phone: the formula and its panel first in the property's details */
@media (max-width: 520px) {
  .swd-prop-detail > .swd-prop-formula {
    order: -1;
  }
}
.swd-formula-panel {
  display: flex;
  flex-direction: column;
  min-width: 0;
  border: 1px solid var(--swd-settings-line);
  border-radius: 6px;
}
/* Its head: = the result for the item picked, the item's field */
.swd-formula-panel-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border-bottom: 1px solid var(--swd-settings-line);
}
.swd-formula-result-equals,
.swd-formula-result-for {
  color: var(--swd-quiet);
}
.swd-formula-result {
  flex: 1 1 8em;
  min-width: 0;
  font-family: var(--editor-font, monospace);
  font-weight: 600;
  overflow-wrap: anywhere;
}
.swd-formula-result:empty::before {
  content: "…";
  color: var(--swd-quiet);
  font-weight: normal;
}
.swd-formula-result-error {
  color: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
  font-weight: normal;
}
/* Its items' list over the dialog (fixed: the dialog's body scrolls and would cut it), placed under the field by the script */
.swd-formula-result-item-box .swd-suggest {
  position: fixed;
  z-index: 2;
}
.swd-formula-result-item {
  width: 11em;
  max-width: 100%;
}
.swd-formula-result-item[hidden] {
  display: none;
}
/* The properties: a row each, its icon, name and value for the item, Σ at its end; a few rows high, scrolled */
.swd-formula-properties {
  max-height: 12.5em;
  overflow-y: auto;
  padding: 3px;
}
.swd-formula-property-row {
  display: flex;
  align-items: stretch;
  border-radius: 4px;
}
.swd-formula-property-row[hidden] {
  display: none;
}
.swd-formula-property-row:hover {
  background: color-mix(in srgb, var(--swd-accent, var(--sw-accent, var(--ui-accent-color))) 10%, transparent);
}
.swd-formula-property,
.swd-formula-property-all {
  font: inherit;
  color: inherit;
  background: transparent;
  border: 0;
  border-radius: 4px;
  cursor: pointer;
}
.swd-formula-property {
  display: grid;
  grid-template-columns: 1.2em minmax(6em, 2fr) minmax(0, 3fr);
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
  padding: 3px 6px;
  text-align: left;
}
.swd-formula-property-icon {
  display: inline-flex;
  color: var(--swd-quiet);
}
.swd-formula-property-icon svg {
  width: 1em;
  height: 1em;
}
.swd-formula-property-name,
.swd-formula-property-value {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.swd-formula-property-value {
  color: var(--swd-quiet);
  font-size: 0.9em;
}
.swd-formula-property-value.swd-formula-property-empty {
  font-style: italic;
  opacity: 0.7;
}
.swd-formula-property-all {
  flex: none;
  width: 2em;
  color: var(--swd-quiet);
}
.swd-formula-property:hover,
.swd-formula-property-all:hover {
  color: inherit;
  background: color-mix(in srgb, var(--swd-accent, var(--sw-accent, var(--ui-accent-color))) 16%, transparent);
}
.swd-formula-panel-foot {
  margin: 0;
  padding: 4px 8px 6px;
  border-top: 1px solid var(--swd-settings-line);
  color: var(--swd-quiet);
  font-size: 0.8em;
}
/* Where a property's options come from (Fixed list, From a formula), over them; the options a formula gives, as pills */
.swd-prop-options-by {
  margin-bottom: 4px;
}
.swd-prop-options-by .swd-segment {
  white-space: nowrap;
}
.swd-prop-options-by > .swd-segments {
  width: fit-content;
  max-width: 100%;
}
.swd-prop-options-by .swd-segment {
  font-size: 0.85em;
}
.swd-prop-field.swd-prop-options-formula {
  align-items: start;
}
.swd-options-given {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  font-size: 0.9em;
}
.swd-options-given-count,
.swd-options-given-more {
  color: var(--swd-quiet);
}
.swd-options-given-error {
  color: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
}
.swd-options-given-note {
  padding: 0;
  border: 0;
}
/* A setting turned by a switch (Required, Name in views, Locked in views): its name and hint across the width, the switch
   at the right, on a phone too (in the names' narrow column the hint broke every few words) */
.swd-prop-field.swd-prop-switch-row {
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: start;
}
.swd-prop-switch-row .swd-prop-field-name {
  gap: 2px;
}
/* A property removed in the draft: whether its values go too, its label and hint across the width, its switch at the right,
   on a phone too */
.swd-prop-field.swd-property-values-off {
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: start;
  padding: 0 4px;
}
.swd-property-values-off .swd-prop-field-name {
  gap: 2px;
  color: inherit;
  font-size: 1em;
}
.swd-property-values-off .swd-prop-field-name .swd-settings-hint {
  color: var(--swd-quiet);
}
.swd-prop-options {
  align-items: start;
}
.swd-prop-options > .swd-prop-field-name {
  padding-top: 6px;
}
/* Advanced: what is seldom set, folded under its summary */
.swd-prop-advanced {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.swd-prop-advanced[open] > .swd-prop-field {
  margin-top: 10px;
}
.swd-prop-advanced-summary {
  width: fit-content;
  color: var(--swd-quiet);
  font-size: 0.9em;
  cursor: pointer;
}
.swd-prop-advanced-summary:hover {
  color: inherit;
}
.swd-prop-actions {
  display: flex;
  justify-content: flex-end;
  padding-top: 4px;
  border-top: 1px solid var(--swd-line-now);
}
.swd-properties .swd-property-remove {
  min-height: 32px;
  padding: 4px 10px;
  border: 1px solid transparent;
  border-radius: 6px;
  color: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
  background: none;
  font: inherit;
  cursor: pointer;
}
.swd-properties .swd-property-remove:hover {
  border-color: color-mix(in srgb, var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828))) 40%, transparent);
}
.swd-property-locked {
  cursor: pointer;
}
/* A row dragged: its place held, dimmed, the others sliding aside; a copy following the pointer (shared/drag.ts) */
.swd-props-placeholder {
  opacity: 0.3;
}
.swd-props-ghost {
  position: fixed;
  z-index: var(--sw-layer-dragged);
  margin: 0;
  pointer-events: none;
  box-sizing: border-box;
  border-radius: 6px;
  background: var(--swd-background, var(--sw-background, var(--root-background-color)));
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
}

/* A select's options: a list, each its grip, its color, its name, ×; one added under them; saved together */
.swd-options-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.swd-options {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.swd-option {
  display: flex;
  align-items: center;
  gap: 6px;
  border-radius: 6px;
}
.swd-option:hover {
  background: var(--swd-hover);
}
.swd-option .swd-prop-grip {
  width: 22px;
  min-height: 32px;
}
.swd-properties .swd-option-name {
  flex: 1 1 auto;
  min-width: 0;
  border-color: transparent;
  background: transparent;
}
.swd-properties .swd-option-name:hover,
.swd-properties .swd-option-name:focus {
  border-color: var(--swd-line-now);
  background: var(--swd-background, var(--sw-background, var(--root-background-color)));
}
.swd-properties .swd-option-color,
.swd-properties .swd-option-swatch {
  flex: 0 0 auto;
  padding: 2px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: none;
  font: inherit;
  cursor: pointer;
}
.swd-properties .swd-option-color-none {
  cursor: default;
  opacity: 0.4;
}
.swd-properties .swd-option-color:not(.swd-option-color-none):hover,
.swd-properties .swd-option-color[aria-expanded="true"],
.swd-properties .swd-option-swatch:hover {
  border-color: var(--swd-line-now);
}
.swd-properties .swd-option-swatch[aria-pressed="true"],
.swd-properties .swd-option-own[aria-current="true"] {
  border-color: var(--swd-accent-now);
}
.swd-option-color .swd-pill,
.swd-option-swatch .swd-pill {
  margin: 0;
}
.swd-option-color .swd-pill {
  min-width: 1.2em;
}
.swd-properties .swd-option-remove {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  color: var(--swd-quiet);
  background: none;
  cursor: pointer;
}
.swd-properties .swd-option-remove:hover {
  color: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
  background: var(--swd-hover);
}
.swd-option-remove svg {
  width: 14px;
  height: 14px;
}
/* A new option: its field and Add beside it, as high as the field, off while nothing is typed */
.swd-option-add-row {
  display: flex;
  gap: 6px;
  margin-left: 28px;
}
.swd-properties .swd-option-new {
  flex: 1 1 auto;
  min-width: 0;
  border-style: dashed;
}
.swd-option-add {
  flex: none;
  min-height: 32px;
  padding: 4px 12px;
  border: 1px solid var(--swd-line-now);
  border-radius: 6px;
  color: inherit;
  background: none;
  font: inherit;
  cursor: pointer;
}
.swd-option-add:hover:not(:disabled) {
  background: var(--swd-hover);
}
.swd-option-add:disabled {
  opacity: 0.45;
  cursor: default;
}
.swd-option-palette {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  padding: 6px 0 6px 28px;
}
.swd-option-palette[hidden] {
  display: none;
}
.swd-properties .swd-option-own {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 0.85em;
}
.swd-properties .swd-option-own-input {
  flex: 0 0 auto;
  width: 22px;
  height: 22px;
  min-height: 0;
  padding: 0;
  border: 1px solid var(--swd-line-now);
  border-radius: 4px;
  background: none;
  cursor: pointer;
}
.swd-properties .swd-option-auto {
  padding: 2px 8px;
  font-size: 0.85em;
}

/* A property added: its name, its type, Add, one line under the list */
.swd-property-adder {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.swd-property-adder-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
/* Values outside the database: the way to them (a quiet link), and their screen, each key a row */
.swd-property-loose-open {
  align-self: flex-start;
  padding: 2px 0;
  border: 0;
  color: var(--swd-quiet);
  background: none;
  font: inherit;
  font-size: 0.9em;
  text-decoration: underline dotted;
  cursor: pointer;
}
.swd-property-loose-open:hover {
  color: inherit;
}
.swd-loose {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.swd-loose-head {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 600;
}
.swd-loose-back {
  display: inline-flex;
  padding: 4px;
  border: 0;
  border-radius: 6px;
  color: inherit;
  background: none;
  cursor: pointer;
}
.swd-loose-back:hover {
  background: var(--swd-hover);
}
.swd-loose-back svg {
  width: 16px;
  height: 16px;
}
.swd-loose-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.swd-loose-row {
  display: grid;
  grid-template-columns: minmax(8em, 1fr) minmax(0, 1.4fr) auto;
  gap: 4px 10px;
  align-items: center;
  padding: 6px 4px;
  border-bottom: 1px solid var(--swd-line-now);
}
.swd-loose-key {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.swd-loose-key code {
  font-family: var(--editor-monospace-font, monospace);
  overflow-wrap: anywhere;
}
.swd-loose-count,
.swd-loose-samples,
.swd-loose-reading,
.swd-loose-none {
  color: var(--swd-quiet);
  font-size: 0.9em;
}
.swd-loose-samples {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.swd-loose-actions {
  display: flex;
  gap: 6px;
  align-items: center;
}
.swd-loose-remove {
  color: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
}
@media (max-width: 600px) {
  .swd-loose-row {
    grid-template-columns: 1fr;
  }
}
.swd-properties .swd-property-new-label {
  /* (Its type and Add beside it where they fit, else under it: by a width of its own, not a text field's default,
     which comes from its font's character widths; about that default's width before, so it wraps where it did) */
  flex: 1 1 16.8em;
  min-width: 0;
  border-style: dashed;
}
.swd-properties .swd-property-add {
  min-height: 32px;
  padding: 4px 12px;
  border: 1px solid var(--swd-line-now);
  border-radius: 6px;
  color: inherit;
  background: none;
  font: inherit;
  cursor: pointer;
}
/* A change shown before it is written: its summary, Back and Apply */
.swd-property-review-box {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.swd-property-review {
  padding: 4px 12px;
}
.swd-property-review .swd-settings-row {
  justify-content: flex-end;
}

/* The peek: an item beside the page, over the right of the editor's area; the whole window on a phone. Silverware Core's
   side panel (its frame: shared/sidepanel.css' block, as Silverware Assets' panel has it), over the other plugins' floating
   controls (60 at most: a table's +, a chart's toolbar, placed by their widget under it), under the database's own panels
   (.swd-floated) and every dialog (100 and over) */
/* <shared-sidepanel> generated from its template by scripts/sharedstyles.mjs (npm run build): edit the template, not this */
/* A side panel's frame (Silverware Core's side panels, silverware-core/src/ui/sidepanel.tsx; its classes by the panel's
   base): at the right of the editor's area (the core places it), over part of the window (the sheet's layer), in the
   page's colors and the interface's font; what is in it (its head, its body) the plugin's page's own */
.swd-peek {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: var(--sw-layer-sheet);
  display: flex;
  flex-direction: column;
  width: min(560px, 100vw);
  max-width: 100vw;
  color: var(--swd-color, var(--sw-color, var(--root-color)));
  background: var(--swd-background, var(--sw-background, var(--root-background-color)));
  border-left: 1px solid var(--swd-line, var(--sw-line, var(--button-border-color, rgba(128, 128, 128, 0.4))));
  box-shadow: -6px 0 24px rgba(0, 0, 0, 0.18);
  font-family: var(--swd-font, var(--sw-font, var(--ui-font, system-ui, sans-serif)));
  /* (Focused by a press in it on what takes no focus, as a dialog's box: no ring) */
  outline: none;
}
/* No browser's tap highlight in a side panel (a phone's grey or blue box over what a finger taps): its controls show
   what a tap does (their hover's look, or what the tap opens). Inherited by all in it */
.swd-peek {
  -webkit-tap-highlight-color: transparent;
}
/* Its left edge dragged to set its width: a zone to hit over its height, the cursor saying what it does, nothing drawn
   but a line in the accent's color while pointed at or focused */
.swd-peek-resize {
  position: absolute;
  top: 0;
  bottom: 0;
  left: -5px;
  z-index: 1;
  width: 10px;
  cursor: col-resize;
  touch-action: none;
  outline: none;
}
.swd-peek-resize::before {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: 4px;
  width: 2px;
  background: var(--swd-accent, var(--sw-accent, var(--ui-accent-color, #4a90e2)));
  opacity: 0;
  transition: opacity 0.12s;
}
.swd-peek-resize:is(:hover, :focus-visible)::before {
  opacity: 1;
}
/* On a phone (a window 600 px wide at most: the core lays it over the whole window there) a page of its own: no edge
   drawn, its grip, which moves nothing there, gone */
@media (max-width: 600px) {
  .swd-peek {
    border-left: 0;
    box-shadow: none;
  }
  .swd-peek-resize {
    display: none;
  }
}
/* </shared-sidepanel> */
/* Its own: the editor's font where SilverBullet does not tell its look (the panel sets it from the editor's text as it
   opens), 600 px wide where no width is set (its module's setting) */
.swd-peek {
  box-sizing: border-box;
  width: min(600px, 100vw);
  font-family: var(--editor-font, inherit);
}
/* What it shows, in a box that scrolls (its grip, the frame's, held at its left edge); its sides' room a variable, which
   its top held there covers too. Its own stacking: what is in it (its top held there) under the frame's grip, which
   reaches into its left edge */
.swd-peek-scroll {
  --swd-peek-side: 20px;
  isolation: isolate;
  box-sizing: border-box;
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
  padding: 10px var(--swd-peek-side) 20px;
  overflow: auto;
  outline: none;
}
/* Its fields in its own font (a browser's fields have their own); of no weight, a field's own size (the name's) kept */
:where(.swd-peek) :is(input, textarea, select) {
  font: inherit;
}
/* On a phone the whole window, as a page of its own */
@media (max-width: 600px) {
  .swd-peek-scroll {
    --swd-peek-side: 16px;
    padding: 8px var(--swd-peek-side) max(16px, env(safe-area-inset-bottom));
  }
}
/* The item's icon and color over its name (modules/peek/look.ts): the icon large, a quiet button to add one where none,
   shown while the panel is hovered or a button of its focused; the color its swatch and name */
.swd-peek-look {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 32px;
}
.swd-peek-icon,
.swd-peek-color {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 6px;
  border: 0;
  border-radius: 6px;
  color: inherit;
  background: none;
  font: inherit;
  cursor: pointer;
}
.swd-peek-icon:hover,
.swd-peek-color:hover,
.swd-peek-icon[aria-expanded="true"],
.swd-peek-color[aria-expanded="true"] {
  background: var(--swd-hover);
}
.swd-peek-icon > .swd-item-icon {
  margin: 0;
  font-size: 2.2em;
}
.swd-peek-icon-none,
.swd-peek-color-none {
  color: var(--swd-quiet);
  font-size: 0.85em;
  opacity: 0;
  transition: opacity 0.1s;
}
.swd-peek:hover :is(.swd-peek-icon-none, .swd-peek-color-none),
.swd-peek-look:focus-within :is(.swd-peek-icon-none, .swd-peek-color-none),
:is(.swd-peek-icon-none, .swd-peek-color-none)[aria-expanded="true"] {
  opacity: 1;
}
@media (hover: none) {
  .swd-peek-icon-none,
  .swd-peek-color-none {
    opacity: 0.8;
  }
}
.swd-peek-color:not(.swd-peek-color-none) {
  font-size: 0.85em;
}
/* A color's swatch: its color, none a dashed ring */
.swd-peek-swatch {
  display: inline-block;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  box-sizing: border-box;
  border: 1px dashed var(--swd-quiet);
}
.swd-peek-swatch[data-swd-item-color] {
  border: 0;
  background: var(--swd-item);
}
/* A picker under its button, over the panel's content */
.swd-pop {
  position: absolute;
  z-index: 5;
  display: flex;
  flex-direction: column;
  width: 340px;
  max-width: calc(100% - 16px);
  border: 1px solid var(--swd-line-now);
  border-radius: 8px;
  background: var(--swd-background, var(--sw-background, var(--root-background-color)));
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.18);
  font-size: 14px;
}
.swd-pop-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 10px 0;
}
.swd-pop-title {
  color: var(--swd-quiet);
  font-size: 0.85em;
  font-weight: 600;
}
.swd-pop-remove {
  padding: 2px 8px;
  border: 0;
  border-radius: 6px;
  color: var(--swd-quiet);
  background: none;
  font: inherit;
  font-size: 0.85em;
  cursor: pointer;
}
.swd-pop-remove:hover {
  color: inherit;
  background: var(--swd-hover);
}
.swd-pop-icons {
  display: flex;
  flex-direction: column;
}
.swd-peek-pop-colors {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  padding: 8px 10px 10px;
}
.swd-peek-pop-color {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: none;
  cursor: pointer;
}
.swd-peek-pop-color > .swd-peek-swatch {
  width: 20px;
  height: 20px;
}
.swd-peek-pop-color:hover,
.swd-peek-pop-color[aria-pressed="true"] {
  background: var(--swd-hover);
}
.swd-peek-pop-color[aria-pressed="true"] {
  box-shadow: inset 0 0 0 2px var(--swd-accent-now);
}
.swd-peek-pop-own {
  width: 30px;
  height: 30px;
  padding: 2px;
  border: 0;
  border-radius: 6px;
  background: none;
  cursor: pointer;
}
/* Its controls and the item's name: held at its top as the panel scrolls (its top padding above them) */
.swd-peek-top {
  position: sticky;
  top: -10px;
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: -10px;
  padding-top: 10px;
  padding-bottom: 4px;
  background: var(--swd-background, var(--sw-background, var(--root-background-color)));
}
/* Its ground over the box's sides' room too, under what it holds: the properties' grips, in the room at their left, go
   under it as the panel scrolls, not past it (the top's own box, which its pickers are placed in, kept as wide as the
   content) */
.swd-peek-top::before {
  content: "";
  position: absolute;
  inset: 0 calc(-1 * var(--swd-peek-side));
  z-index: -1;
  background: var(--swd-background, var(--sw-background, var(--root-background-color)));
}
.swd-peek-head {
  display: flex;
  align-items: center;
  gap: 4px;
  margin: 0 -8px;
}
.swd-peek-gap {
  flex: 1;
}
.swd-peek-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 34px;
  min-height: 34px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  color: var(--swd-quiet);
  background: none;
  /* (Open a link, to its page: a button's look, no underline) */
  text-decoration: none;
  cursor: pointer;
}
.swd-peek-button:hover {
  color: inherit;
  background: var(--swd-hover);
}
/* Remove: in the danger color as the pointer is on it (it takes the item away, Undo bringing it back) */
.swd-peek-remove:hover,
.swd-peek-remove:focus-visible {
  color: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
}
.swd-peek-button svg {
  width: 18px;
  height: 18px;
}
/* × beside the page, ← where the peek is the whole window (a phone's) */
.swd-peek-close-back {
  display: none;
}
.swd-peek-close-x {
  display: inline-flex;
}
@media (max-width: 600px) {
  .swd-peek-close-x {
    display: none;
  }
  .swd-peek-close-back {
    display: inline-flex;
  }
}
/* Its name as a page's title: no field's edge until it is edited */
.swd-peek-name {
  width: 100%;
  box-sizing: border-box;
  padding: 2px 4px;
  margin: 0 -4px;
  border: 0;
  border-radius: 4px;
  outline: none;
  color: inherit;
  background: transparent;
  font: inherit;
  font-size: 1.6em;
  font-weight: 700;
}
.swd-peek-name:hover,
.swd-peek-name:focus {
  background: var(--swd-hover);
}
/* The properties' box: past this height it scrolls on its own, the content under it always in view (the room left of its
   rows, where their grips show, kept inside it: a box that scrolls clips what is outside it) */
.swd-peek-props-box {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: none;
  max-height: var(--swd-peek-properties-max-height, 45vh);
  overflow-y: auto;
  overscroll-behavior: contain;
  margin-left: -18px;
  padding-left: 18px;
}
.swd-peek-properties {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
/* A property's row: its grip (shown as it is hovered), its name (a button opening it in Properties), its value */
.swd-peek-row {
  display: grid;
  grid-template-columns: 18px 9.5em 1fr;
  gap: 0 6px;
  align-items: start;
  margin-left: -18px;
}
.swd-peek-grip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 32px;
  padding: 0;
  border: 0;
  color: var(--swd-quiet);
  background: none;
  cursor: grab;
  touch-action: none;
  opacity: 0;
}
.swd-peek-row:hover .swd-peek-grip,
.swd-peek-grip:focus-visible {
  opacity: 0.7;
}
.swd-peek-grip svg {
  width: 14px;
  height: 14px;
}
.swd-peek-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  min-height: 32px;
  padding: 0 6px;
  border: 0;
  border-radius: 6px;
  color: var(--swd-quiet);
  background: none;
  font: inherit;
  font-size: 0.9em;
  text-align: left;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
button.swd-peek-label {
  cursor: pointer;
}
button.swd-peek-label:hover {
  color: inherit;
  background: var(--swd-hover);
}
.swd-peek-add-property {
  align-self: flex-start;
  min-height: 32px;
  padding: 4px 8px;
  border: 0;
  border-radius: 6px;
  color: var(--swd-quiet);
  background: none;
  font: inherit;
  font-size: 0.9em;
  cursor: pointer;
}
.swd-peek-add-property:hover {
  color: inherit;
  background: var(--swd-hover);
}
/* A phone: the grip always shown (no hover), the row's name narrower */
@media (hover: none) {
  .swd-peek-grip {
    opacity: 0.5;
  }
}
@media (max-width: 520px) {
  .swd-peek-row {
    grid-template-columns: 18px 7.5em 1fr;
  }
}
/* The peek as the whole window (a phone's): the grips within its padding */
@media (max-width: 600px) {
  .swd-peek-row {
    margin-left: -12px;
  }
}
.swd-peek-type {
  display: inline-flex;
}
/* Its name cut with an ellipsis, so the marks after it (*, hidden) stay in view */
.swd-peek-label-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
/* A property the view the peek was opened from hides: its name fainter, an eye struck through after it (its title names
   the view); the value as any other's, edited the same */
.swd-peek-hidden .swd-peek-label {
  opacity: 0.6;
}
.swd-peek-hidden button.swd-peek-label:hover,
.swd-peek-hidden button.swd-peek-label:focus-visible {
  opacity: 1;
}
.swd-peek-hidden-mark {
  display: inline-flex;
  flex: none;
}
.swd-peek-hidden-mark svg {
  width: 13px;
  height: 13px;
}
.swd-peek-type svg {
  width: 15px;
  height: 15px;
}
.swd-peek-value {
  position: relative;
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  min-height: 32px;
  padding: 0 6px;
  border-radius: 6px;
  overflow-wrap: anywhere;
}
.swd-peek-value[role="button"] {
  cursor: pointer;
}
.swd-peek-value[role="button"]:hover {
  background: var(--swd-hover);
}
/* The pencil after a link: edits it, the link taking its own press; quiet until the value is hovered. The link
   narrowed to keep it on its line, however long */
.swd-peek-value > .swd-link {
  flex: 0 1 auto;
  min-width: 0;
}
.swd-peek-edit {
  display: inline-flex;
  flex: none;
  margin-left: auto;
  padding: 4px;
  border-radius: 4px;
  color: var(--swd-quiet);
  opacity: 0.6;
}
.swd-peek-edit svg {
  width: 14px;
  height: 14px;
}
.swd-peek-value:hover .swd-peek-edit {
  opacity: 1;
}
.swd-peek-edit:hover {
  background: color-mix(in srgb, currentColor 12%, transparent);
  color: var(--swd-accent-now);
}
/* An editor of choices in the peek (a select's boxes, references, a link's fields): in its row, not over it (a panel over
   the properties' box was cut by its edge), as narrow as the row is (a phone's), framed as a field rather than lifted */
/* (The files' popup not: laid over the page, as in a table, not cut by the properties' box) */
.swd-peek-value > .swd-editor-choices:not(.swd-editor-files) {
  position: static;
  width: 100%;
  min-width: 0;
  max-width: none;
  margin: 2px 0;
  box-shadow: none;
  border: 1px solid var(--swd-line, var(--sw-line, var(--button-border-color, rgba(128, 128, 128, 0.3))));
  border-radius: 6px;
}
.swd-peek-value > .swd-editor:not(.swd-editor-choices) {
  width: 100%;
}
/* A required value missing, in the peek */
.swd-peek-empty.swd-peek-missing {
  color: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
  opacity: 0.85;
}
.swd-peek-empty {
  color: var(--swd-quiet);
  opacity: 0.7;
}
.swd-peek-check {
  display: inline-flex;
  width: 18px;
  height: 18px;
  box-sizing: border-box;
  border: 1.5px solid var(--swd-quiet);
  border-radius: 4px;
}
.swd-peek-check.swd-on {
  border: 0;
  color: var(--swd-accent-now);
}
.swd-peek-check svg {
  width: 18px;
  height: 18px;
}
.swd-peek-note p {
  margin: 0 0 6px;
  color: var(--swd-danger, var(--sw-danger, var(--danger-color, #c62828)));
}
/* Its content: text under its properties, a line between, no field's edge until it is edited; as tall as its text at
   least (never shrunk to less where the panel's box overflows: its ground, as it is edited, under all its text), the
   panel's height left otherwise */
.swd-peek-body {
  flex: 1 0 auto;
  min-height: 12em;
  padding: 12px 4px 4px;
  border: 0;
  border-top: 1px solid var(--swd-line-now);
  border-radius: 0;
  outline: none;
  resize: none;
  color: inherit;
  background: transparent;
  font: inherit;
  /* (The page's text's line, as the panel has it from the editor's: the content's lines as far apart as the page's) */
  line-height: inherit;
}
/* (The stand-in's field focused, or Silverware Editor's editor holding the focus within it) */
.swd-peek-body:is(:focus, :focus-within) {
  background: var(--swd-surface);
}
/* <shared-scrollbar> generated from its template by scripts/sharedstyles.mjs (npm run build): edit the template, not this */
/* The boxes of the plugin's own that scroll (a view, a list, a panel, a dialog's body, a menu): a thin scrollbar, its
   thumb quiet in the text's color and its track clear, the same in every plugin (Silverware Table's first). The page's
   own scrollbar is SilverBullet's, left as it is. Of no weight of its own (`:where`): a rule of the plugin's for one of
   them (a strip whose scrollbar is hidden) still holds. A theme sets another thumb by `--sw-scrollbar-thumb` */
:where(.swd-peek-scroll, .swd-peek-props-box, .swd-place-body, .swd-place.swd-over-window, .swd-table-box, .swd-board, .swd-tl-box, .swd-cal-undated-items, .swd-files-list, .swd-editor-list, .swd-floated, .swd-suggest, .swd-filter-values, .swd-menu, .swd-settings-body, .swd-conflict-body) {
  scrollbar-width: thin;
  scrollbar-color: var(--sw-scrollbar-thumb, color-mix(in srgb, var(--swd-color, var(--sw-color, var(--root-color, #333))) 30%, transparent)) transparent;
}
/* </shared-scrollbar> */
```
