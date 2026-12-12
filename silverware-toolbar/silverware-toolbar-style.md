---
tags: meta
---
# Silverware Toolbar style

The look of [Silverware Toolbar](silverware-toolbar.md): the toolbar, the list of every action and the settings. It is installed with the library.

```space-style
/* No browser's tap highlight on the toolbar, its lists and its popup (a phone's grey or blue box over what a finger
   taps): what a tap does shows itself (a menu, a dialog, a selection, the look a tap gives as a hover's). Inherited,
   so set on the plugin's own outermost elements alone, never on SilverBullet's (its widgets, tables and images keep
   theirs) */
.swb-floating {
  -webkit-tap-highlight-color: transparent;
}
/* Silverware Toolbar (prefix swb-): the toolbar by the selection, the list
   of a button's choices under it, the popup of every action. Over the page and
   SilverBullet's top bar (z-index 20), under its dialogs. Shown and hidden by
   the two rules after it alone, of more weight than a part's own display: the
   bar, its lists and the popup are no buttons, which a theme may set display on
   with !important (Tiniri does) */
.swb-floating {
  position: fixed;
  z-index: var(--sw-layer-menu);
  box-sizing: border-box;
  font: 13px/1.3 var(--swb-font, var(--sw-font, var(--ui-font, system-ui, sans-serif)));
  color: var(--swb-color, var(--sw-color, var(--root-color, #222)));
  background: var(--swb-background, var(--sw-background, var(--root-background-color, #fff)));
  border: 1px solid var(--swb-line, var(--sw-line, var(--button-border-color, rgba(128, 128, 128, 0.35))));
  border-radius: 8px;
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.16);
}
/* Shown for a field in a sheet over the window (a database's peek's content): over the sheet and its own panels */
:root[data-swb-over-sheet] .swb-floating {
  z-index: calc(var(--sw-layer-sheet-panel) + 1);
}
.swb-floating:not(.swb-visible) {
  display: none;
}
.swb-floating.swb-visible {
  display: flex;
}
.swb-floating svg {
  width: 18px;
  height: 18px;
  flex: none;
}
/* The toolbar: icons in a row */
.swb-bar {
  flex-direction: column;
  align-items: stretch;
  gap: 2px;
  padding: 3px;
}
.swb-button {
  /* (!important: a theme's display set on every button with !important, Tiniri's flex, would undo it) */
  display: inline-flex !important;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  padding: 0;
  color: inherit;
  background: none;
  border: 0;
  border-radius: 6px;
  cursor: pointer;
}
.swb-button:hover:not(:disabled),
.swb-button[aria-expanded="true"] {
  background: color-mix(in srgb, currentColor 10%, transparent);
}
.swb-button[aria-pressed="true"] {
  color: var(--swb-accent, var(--sw-accent, var(--ui-accent-color, #464cfc)));
  background: color-mix(in srgb, var(--swb-accent, var(--sw-accent, var(--ui-accent-color, #464cfc))) 14%, transparent);
}
.swb-button:disabled {
  opacity: 0.35;
  cursor: default;
}
/* A row of the favourites */
.swb-row {
  display: flex;
  align-items: center;
  gap: 2px;
}
/* Docked at the bottom (a phone): across the window over the keyboard, each row a line scrolled sideways, one under
   another, … at the last one's end */
.swb-bar.swb-docked {
  flex-direction: column;
  align-items: stretch;
  gap: 2px;
  box-sizing: border-box;
  width: 100vw;
  max-width: none;
  padding: 4px 4px 4px 6px;
  border-width: 1px 0 0;
  border-radius: 0;
  box-shadow: 0 -2px 8px rgba(0, 0, 0, 0.12);
}
/* Room for the toolbar docked always or while writing (its height on html, set while it shows so): SilverBullet's
   editor padded by it, so it covers no text and the editor keeps the cursor clear of it. With the rule after it, the
   places outside src/host/silverbullet/dom.ts that assume SilverBullet's DOM: its editor's id and height (100%), its selection's bubble */
#sb-editor {
  /* (Its height SilverBullet's 100%: the padding within it) */
  box-sizing: border-box;
  padding-top: var(--swb-docked-top, 0px);
  padding-bottom: var(--swb-docked-bottom, 0px);
}
/* SilverBullet's own toolbar by a selection (its markup bar's bubble, after 2.12.1) hidden while this one runs (its
   root mark): one toolbar by the selection, this one. Its settings offer turning it off where SilverBullet draws it, so
   it is not drawn at all */
html[data-swb-running] .sb-selection-bubble {
  display: none;
}
/* Docked at the top: under SilverBullet's top bar, its line and shadow below it */
.swb-bar.swb-docked.swb-docked-top {
  border-width: 0 0 1px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
}
/* A row docked: its pinned items at its ends, the others between them */
.swb-bar.swb-docked .swb-dock-line {
  display: flex;
  align-items: center;
  min-width: 0;
}
/* Lines one under another: a faint hairline between them, short of the bar's ends (fainter than the bar's other
   lines, the pinned items' and the separators, so it does not compete with them) */
.swb-bar.swb-docked .swb-dock-line + .swb-dock-line {
  position: relative;
}
.swb-bar.swb-docked .swb-dock-line + .swb-dock-line::before {
  content: "";
  position: absolute;
  top: -1.5px;
  left: 10px;
  right: 10px;
  height: 1px;
  background: color-mix(in srgb, currentColor 6%, transparent);
  pointer-events: none;
}
/* Its items in a box faded out and shaded at each end it scrolls further to (swb-more-left / -right) */
.swb-bar.swb-docked .swb-dock-scroll {
  position: relative;
  display: flex;
  flex: 1 1 auto;
  min-width: 0;
}
/* At an end it scrolls further to, its items fade out there (a mask), a faint shade over it: darker on a light bar,
   lighter on a dark one (SilverBullet's data-theme), where black alone did not show; scrolled to that end, neither */
.swb-dock-shade {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 14px;
  opacity: 0;
  pointer-events: none;
  transition: opacity 150ms;
  --swb-shade: rgba(0, 0, 0, 0.1);
}
html[data-theme="dark"] .swb-dock-shade {
  --swb-shade: rgba(255, 255, 255, 0.1);
}
.swb-dock-shade-left {
  left: 0;
  background: linear-gradient(to right, var(--swb-shade), transparent);
}
.swb-dock-shade-right {
  right: 0;
  background: linear-gradient(to left, var(--swb-shade), transparent);
}
.swb-dock-scroll.swb-more-left .swb-dock-shade-left,
.swb-dock-scroll.swb-more-right .swb-dock-shade-right {
  opacity: 1;
}
.swb-bar.swb-docked .swb-dock-scroll.swb-more-right .swb-dock-items {
  -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 22px), transparent);
  mask-image: linear-gradient(to right, #000 calc(100% - 22px), transparent);
}
.swb-bar.swb-docked .swb-dock-scroll.swb-more-left .swb-dock-items {
  -webkit-mask-image: linear-gradient(to left, #000 calc(100% - 22px), transparent);
  mask-image: linear-gradient(to left, #000 calc(100% - 22px), transparent);
}
.swb-bar.swb-docked .swb-dock-scroll.swb-more-left.swb-more-right .swb-dock-items {
  -webkit-mask-image: linear-gradient(to right, transparent, #000 22px, #000 calc(100% - 22px), transparent);
  mask-image: linear-gradient(to right, transparent, #000 22px, #000 calc(100% - 22px), transparent);
}
.swb-bar.swb-docked .swb-dock-items {
  flex: 1 1 auto;
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: none;
  touch-action: pan-x;
}
.swb-bar.swb-docked .swb-dock-items::-webkit-scrollbar {
  display: none;
}
.swb-bar.swb-docked .swb-button {
  flex: none;
  width: 40px;
  height: 36px;
}
.swb-bar.swb-docked .swb-button.swb-labeled,
.swb-bar.swb-docked .swb-button.swb-choices {
  width: auto;
}
.swb-bar.swb-docked .swb-more {
  flex: none;
  margin-left: 2px;
}
/* Items pinned at an end, out of what scrolls: a line between them and it */
.swb-bar.swb-docked .swb-dock-pinned {
  flex: none;
}
/* (No margin past the line: the room is the scrolled items' own, so their shade and fade start right at it) */
.swb-bar.swb-docked .swb-dock-pinned-left {
  padding-right: 4px;
  border-right: 1px solid var(--swb-line, var(--sw-line, var(--button-border-color, rgba(128, 128, 128, 0.35))));
}
.swb-bar.swb-docked .swb-dock-pinned-right {
  padding-left: 4px;
  border-left: 1px solid var(--swb-line, var(--sw-line, var(--button-border-color, rgba(128, 128, 128, 0.35))));
}
.swb-bar.swb-docked .swb-dock-pinned-left + .swb-dock-scroll .swb-dock-items {
  padding-left: 4px;
}
.swb-bar.swb-docked .swb-dock-scroll:has(+ .swb-dock-pinned-right) .swb-dock-items {
  padding-right: 4px;
}
.swb-bar.swb-docked .swb-dock-pinned-right .swb-more {
  margin-left: 0;
}
/* An action with its label, one offering choices with a chevron (its choice on) */
.swb-button.swb-labeled,
.swb-button.swb-choices {
  width: auto;
  gap: 6px;
  padding: 0 6px;
  font: inherit;
}
.swb-button.swb-labeled {
  max-width: 200px;
}
.swb-button .swb-label {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
/* A favourite's own icon: a character, an emoji, as large as an icon */
.swb-own-icon {
  display: inline-flex;
  justify-content: center;
  min-width: 18px;
  font-size: 16px;
  line-height: 1;
}
/* A label of a fixed width (--swb-width, in characters): as wide whatever it says, a longer one cut */
.swb-button.swb-fixed {
  max-width: none;
}
.swb-fixed .swb-label {
  flex: none;
  box-sizing: content-box;
  width: var(--swb-width);
  text-align: left;
}
.swb-button.swb-choices:not(.swb-labeled) {
  gap: 0;
  padding: 0 2px 0 6px;
}
.swb-button.swb-choices svg:last-child {
  width: 14px;
  height: 14px;
  opacity: 0.6;
}
/* The gestures module's button: its faces in one cell (as wide as the widest), on a reel rolled by
   --swb-roll (0 the click's face, 1 the swipe up's, -1 the swipe down's), following the pointer while
   dragged (swb-rolling: no transition), settling once let go, the button tinted while letting go would
   run a swipe's action; each swipe's icon small in its top right corner (up) or its bottom right one
   (down), showing its action's state */
.swb-button.swb-gesture {
  --swb-roll: 0;
  --swb-rolled: 0;
  position: relative;
  overflow: hidden;
  touch-action: pan-x;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}
.swb-gesture-reel {
  display: grid;
  align-items: stretch;
  justify-items: stretch;
  height: 100%;
  min-width: 0;
}
.swb-gesture-face {
  grid-area: 1 / 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 0;
  box-sizing: border-box;
  transition: transform 180ms cubic-bezier(0.2, 0.8, 0.2, 1);
  will-change: transform;
}
.swb-gesture-tap {
  transform: translateY(calc(var(--swb-roll) * -100%));
}
.swb-gesture-up {
  transform: translateY(calc((1 - var(--swb-roll)) * 100%));
}
.swb-gesture-down {
  transform: translateY(calc((-1 - var(--swb-roll)) * 100%));
}
.swb-gesture.swb-rolling .swb-gesture-face {
  transition: none;
}
.swb-gesture-face.swb-off {
  opacity: 0.35;
}
.swb-gesture-up.swb-on,
.swb-gesture-down.swb-on {
  color: var(--swb-accent, var(--sw-accent, var(--ui-accent-color, #464cfc)));
}
.swb-button.swb-gesture.swb-armed {
  background: color-mix(in srgb, var(--swb-accent, var(--sw-accent, var(--ui-accent-color, #464cfc))) 14%, transparent);
}
.swb-button.swb-gesture[aria-disabled="true"] {
  cursor: default;
}
/* Quiet; on (in the accent, at full strength) where the swipe's action is on for the
   selection, so a swipe turns it off (bold already); gone as the button rolls (its faces go past it) */
.swb-gesture-hint {
  position: absolute;
  right: 2px;
  display: flex;
  --swb-hint: 0.45;
  opacity: max(0, var(--swb-hint) - var(--swb-rolled) * 3 * var(--swb-hint));
  pointer-events: none;
  transition: opacity 120ms;
}
/* In the page's color while off, also in a button pressed (its color the accent) */
.swb-gesture-hint:not(.swb-on) {
  color: var(--swb-color, var(--sw-color, var(--root-color, #222)));
}
.swb-gesture-hint.swb-hint-up {
  top: 2px;
}
.swb-gesture-hint.swb-hint-down {
  bottom: 2px;
}
.swb-gesture-hint.swb-on {
  --swb-hint: 1;
  color: var(--swb-accent, var(--sw-accent, var(--ui-accent-color, #464cfc)));
}
.swb-floating .swb-gesture-hint svg {
  width: 8px;
  height: 8px;
  stroke-width: 3;
}
/* Following the pointer: at once */
.swb-gesture.swb-rolling .swb-gesture-hint {
  transition: none;
}
@media (prefers-reduced-motion: reduce) {
  .swb-gesture-face {
    transition-duration: 1ms;
  }
}
.swb-divider {
  width: 1px;
  align-self: stretch;
  margin: 4px 3px;
  background: var(--swb-line, var(--sw-line, var(--button-border-color, rgba(128, 128, 128, 0.35))));
}
/* A list of choices (under a button), the popup's actions */
.swb-menu,
.swb-popup {
  flex-direction: column;
}
.swb-menu {
  min-width: 180px;
  padding: 4px;
}
/* (No !important: a theme's display: flex !important on every button, Tiniri's, is this one's) */
.swb-menu-item,
.swb-option {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 30px;
  padding: 4px 8px;
  text-align: left;
  font: inherit;
  color: inherit;
  background: none;
  border: 0;
  border-radius: 6px;
  cursor: pointer;
}
.swb-menu-item:hover:not(:disabled),
.swb-option.swb-current {
  background: color-mix(in srgb, var(--swb-accent, var(--sw-accent, var(--ui-accent-color, #464cfc))) 14%, transparent);
}
.swb-menu-item:disabled,
.swb-option[aria-disabled="true"] {
  opacity: 0.4;
  cursor: default;
}
.swb-icon {
  display: inline-flex;
  opacity: 0.8;
}
.swb-label {
  flex: 1;
}
.swb-check {
  display: inline-flex;
  color: var(--swb-accent, var(--sw-accent, var(--ui-accent-color, #464cfc)));
}
.swb-check:empty {
  width: 18px;
}
/* The popup: a search field over the actions found */
.swb-popup {
  width: 320px;
  max-height: min(420px, 70vh);
}
.swb-search {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-bottom: 1px solid var(--swb-line, var(--sw-line, var(--button-border-color, rgba(128, 128, 128, 0.35))));
  opacity: 0.9;
}
/* A panel of an action's own (the emoji picker), where the popup shows */
.swb-panel.swb-visible {
  flex-direction: column;
  width: 340px;
  max-width: calc(100vw - 16px);
}
/* <shared-icons> generated from its template by scripts/sharedstyles.mjs (npm run build): edit the template, not this */
/* An icon of the plugin's own (shared/icons.tsx; Silverware Icons draws it as markup in this box): text (an emoji,
   "H1") or an SVG, on the line and of the text's size, in its color; an icon of a set while Silverware Icons is not
   installed a dotted box, its title saying so */
.swb-own-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1em;
  height: 1em;
  line-height: 1;
  vertical-align: -0.125em;
}
.swb-own-icon > svg {
  width: 1em;
  height: 1em;
}
.swb-own-icon-missing {
  box-sizing: border-box;
  width: 1em;
  border: 1px dashed currentColor;
  border-radius: 3px;
  opacity: 0.5;
}
/* </shared-icons> */
/* Icons by the search field (the settings) */
.swb-popup-tools {
  display: flex;
  gap: 2px;
}
.swb-popup-tool {
  /* (!important: a theme's display set on every button with !important, Tiniri's flex, would undo it) */
  display: inline-flex !important;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  color: inherit;
  background: none;
  border: 0;
  border-radius: 6px;
  opacity: 0.7;
  cursor: pointer;
}
.swb-popup-tool:hover {
  opacity: 1;
  background: color-mix(in srgb, currentColor 10%, transparent);
}
.swb-popup-tool svg {
  width: 16px;
  height: 16px;
}
.swb-search-field {
  flex: 1;
  min-width: 0;
  padding: 2px 0;
  font: inherit;
  font-size: 14px;
  color: inherit;
  background: none;
  border: 0;
  outline: none;
}
.swb-list {
  overflow-y: auto;
  padding: 4px;
}
/* The popup's actions (blocks, not buttons: their box the content's) as wide as the list's line, their padding within
   it: 100% and padded besides, they were wider than the list, which scrolled sideways */
.swb-list > .swb-option {
  width: auto;
}
.swb-group {
  padding: 8px 8px 4px;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  opacity: 0.55;
}
.swb-none {
  padding: 12px 8px;
  opacity: 0.6;
}
/* An action's choices open in the popup: the way back over them, its label the title */
/* (No !important: a theme's display: flex !important on every button, Tiniri's, is this one's) */
.swb-back {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 6px 8px;
  font: inherit;
  font-weight: 600;
  color: inherit;
  text-align: left;
  background: none;
  border: 0;
  border-radius: 6px;
  cursor: pointer;
}
.swb-back:hover {
  background: color-mix(in srgb, currentColor 8%, transparent);
}

/* The settings dialog (Silverware Toolbar settings…, "Silverware Toolbar: Settings"):
   Silverware Table's settings' look, tabs, rows in cards, switches */
/* <shared-dialog> generated from its template by scripts/sharedstyles.mjs (npm run build): edit the template, not this */
/* A dialog's frame (Silverware Core's dialogs, silverware-core/src/ui/dialog.tsx; `swb-settings` the dialog's base (e.g. swt-dialog)):
   over the page and SilverBullet's top bar, in the part of the window an on-screen keyboard leaves (--sw-view-*), in the
   page's colors. Its size, its subtitle's font and what is in its body and foot are the plugin's page's own */
.swb-settings-backdrop {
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
  font-family: var(--swb-font, var(--sw-font, var(--ui-font, system-ui, sans-serif)));
}
/* No browser's tap highlight in a dialog (a phone's grey or blue box over what a finger taps): its controls show what a
   tap does (their hover's look, or what the tap opens). Inherited by all in it */
.swb-settings-backdrop,
.swb-settings {
  -webkit-tap-highlight-color: transparent;
}
.swb-settings {
  --swb-settings-line: var(--swb-line, var(--sw-line, var(--button-border-color, rgba(128, 128, 128, 0.3))));
  --swb-settings-card: color-mix(in srgb, var(--swb-color, var(--sw-color, var(--root-color))) 4%, var(--swb-background, var(--sw-background, var(--root-background-color))));
  display: flex;
  flex-direction: column;
  /* (Its border within the height: SilverBullet sets no box-sizing) */
  box-sizing: border-box;
  max-height: calc(100vh - 32px);
  max-height: calc(var(--sw-view-height, 100dvh) - 32px);
  color: var(--swb-color, var(--sw-color, var(--root-color)));
  background: var(--swb-background, var(--sw-background, var(--root-background-color)));
  border: 1px solid var(--swb-settings-line);
  border-radius: 10px;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.28);
  font-size: 14px;
  overflow: hidden;
}
.swb-settings:focus {
  outline: none;
}
.swb-settings button {
  font: inherit;
  color: inherit;
  cursor: pointer;
}
.swb-settings-head {
  flex: none;
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 14px 16px 8px;
}
.swb-settings-titles {
  flex: 1;
  min-width: 0;
}
.swb-settings-title {
  margin: 0;
  font-size: 17px;
  line-height: 1.3;
}
.swb-settings-subtitle {
  margin: 2px 0 0;
  font-size: 12px;
  opacity: 0.65;
}
.swb-settings-close,
.swb-settings-peek {
  display: inline-flex;
  padding: 5px;
  background: none;
  border: 0;
  border-radius: 6px;
  opacity: 0.65;
}
.swb-settings-close:hover,
.swb-settings-peek:hover,
.swb-settings-peek[aria-pressed="true"] {
  opacity: 1;
  background: var(--swb-settings-card);
}
.swb-settings-close svg,
.swb-settings-peek svg {
  width: 16px;
  height: 16px;
}
.swb-settings-peek {
  touch-action: none;
}
.swb-settings-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.swb-settings-foot {
  flex: none;
}
/* Held at the window's top (anchor: "top"; whether the page under it is darkened is the plugin's page's) */
.swb-settings-backdrop.swb-settings-backdrop-top {
  align-items: flex-start;
}
/* The look at the page under the dialog: the page the user's meanwhile (presses, scrolling), the way back alone taking
   presses, the dialog gone */
.swb-settings-backdrop.swb-settings-peeking {
  background: transparent;
  pointer-events: none;
}
.swb-settings-peeking > .swb-settings {
  opacity: 0;
  transition: opacity 0.12s;
}
.swb-settings-peek-back {
  display: none;
}
.swb-settings-peeking > .swb-settings-peek-back {
  display: block;
  position: absolute;
  left: 50%;
  bottom: 24px;
  transform: translateX(-50%);
  padding: 10px 18px;
  font: inherit;
  white-space: nowrap;
  color: #fff;
  background: var(--swb-accent, var(--sw-accent, var(--ui-accent-color, #4a7cf0)));
  border: 0;
  border-radius: 999px;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.3);
  cursor: pointer;
  pointer-events: auto;
}
.swb-settings-peeking > .swb-settings-peek-back:focus-visible {
  outline: 2px solid var(--swb-color, var(--sw-color, var(--root-color, #000)));
  outline-offset: 2px;
}
/* </shared-dialog> */
.swb-settings {
  /* Of one height whatever its tab shows (switching tabs moves nothing), 720px where the window has room;
     its body scrolls (a phone: the whole screen, below) */
  width: min(600px, calc(100vw - 24px));
  height: min(720px, calc(100vh - 32px));
  height: min(720px, calc(var(--sw-view-height, 100dvh) - 32px));
}
/* One row however many tabs: too wide for the dialog (a phone), it scrolls sideways */
.swb-settings-tabs {
  /* Never shrunk by a tall body (it scrolls sideways, so a column's flex would squeeze it: on a phone it slid under the body) */
  flex: none;
  display: flex;
  flex-wrap: nowrap;
  overflow-x: auto;
  scrollbar-width: none;
  gap: 2px;
  padding: 0 12px;
  border-bottom: 1px solid var(--swb-settings-line);
}
.swb-settings-tab {
  flex: none;
  white-space: nowrap;
  padding: 7px 10px;
  margin-bottom: -1px;
  background: none;
  border: 0;
  border-bottom: 2px solid transparent;
  opacity: 0.7;
}
.swb-settings-tab:hover {
  opacity: 1;
}
.swb-settings-tab[aria-selected="true"] {
  opacity: 1;
  font-weight: 600;
  border-bottom-color: var(--swb-accent, var(--sw-accent, var(--ui-accent-color)));
}
.swb-settings-body {
  padding: 4px 16px 12px;
}
.swb-settings-panel[hidden] {
  display: none;
}
.swb-settings-group {
  margin: 14px 2px 6px;
  font-size: 12px;
  font-weight: 600;
  opacity: 0.6;
}
.swb-settings-panel > .swb-settings-card:first-child {
  margin-top: 12px;
}
.swb-settings-card {
  background: var(--swb-settings-card);
  border: 1px solid var(--swb-settings-line);
  border-radius: 8px;
}
.swb-settings-card > :not(:first-child) {
  border-top: 1px solid var(--swb-settings-line);
}
.swb-settings-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 9px 12px;
  /* (A label's, as a row of a field has it; one of buttons is no label) */
  cursor: default;
}
.swb-settings-label {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}
.swb-settings-module-name,
.swb-settings-name {
  font-weight: 500;
}
.swb-settings-hint {
  font-size: 12px;
  line-height: 1.35;
  opacity: 0.62;
}
.swb-settings-row select,
.swb-settings-row input[type="number"] {
  flex: none;
  font: inherit;
  color: inherit;
  background: var(--swb-background, var(--sw-background, var(--root-background-color)));
  border: 1px solid var(--swb-settings-line);
  border-radius: 6px;
  padding: 4px 8px;
}
.swb-settings-row select {
  max-width: 55%;
}
.swb-settings-row input[type="number"] {
  width: 6.5em;
}
.swb-settings-row input.swb-settings-invalid {
  border-color: var(--swb-danger, var(--sw-danger, var(--danger-color, #c62828)));
}
/* A switch: the checkbox (invisible, still focusable) drawn as a track and a knob */
.swb-settings-switch {
  position: relative;
  flex: none;
  width: 34px;
  height: 20px;
}
.swb-settings-switch input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}
.swb-settings-knob {
  position: absolute;
  inset: 0;
  border-radius: 10px;
  background: color-mix(in srgb, var(--swb-color, var(--sw-color, var(--root-color))) 22%, var(--swb-background, var(--sw-background, var(--root-background-color))));
  transition: background 0.15s;
  pointer-events: none;
}
.swb-settings-knob::after {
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
.swb-settings-switch input:checked + .swb-settings-knob {
  background: var(--swb-accent, var(--sw-accent, var(--ui-accent-color)));
}
.swb-settings-switch input:checked + .swb-settings-knob::after {
  transform: translateX(14px);
}
.swb-settings-switch input:focus-visible + .swb-settings-knob {
  outline: 2px solid var(--swb-accent, var(--sw-accent, var(--ui-accent-color)));
  outline-offset: 2px;
}
.swb-settings-switch input:disabled + .swb-settings-knob {
  opacity: 0.5;
}
/* A module's own settings: under it, indented, while it is on */
.swb-settings-module-settings {
  margin: 0 12px 10px 24px;
  border-left: 2px solid var(--swb-settings-line);
}
.swb-settings-module-settings .swb-settings-row {
  padding: 6px 0 6px 12px;
}
.swb-settings-module-settings[hidden] {
  display: none;
}
.swb-settings-foot {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px 12px;
  border-top: 1px solid var(--swb-settings-line);
}
.swb-settings-note {
  flex: 1;
  font-size: 12px;
  opacity: 0.75;
}
.swb-settings-cancel,
.swb-settings-save {
  padding: 6px 16px;
  border-radius: 6px;
  border: 1px solid var(--swb-settings-line);
  background: var(--swb-background, var(--sw-background, var(--root-background-color)));
}
/* (Within the dialog: over its rule giving every button its text's color) */
.swb-settings .swb-settings-save {
  color: #fff;
  background: var(--swb-accent, var(--sw-accent, var(--ui-accent-color)));
  border-color: var(--swb-accent, var(--sw-accent, var(--ui-accent-color)));
}
.swb-settings-save:disabled {
  opacity: 0.45;
  cursor: default;
}
@media (max-width: 480px), (pointer: coarse) and (max-height: 600px) {
  .swb-settings {
    width: 100vw;
    height: 100vh;
    height: var(--sw-view-height, 100dvh);
    max-height: none;
    border: 0;
    border-radius: 0;
  }
  .swb-settings-body {
    flex: 1 1 auto;
  }
  .swb-settings-tab {
    padding: 10px 12px;
  }
  .swb-settings-row {
    min-height: 44px;
  }
  .swb-settings-cancel,
  .swb-settings-save {
    padding: 10px 18px;
  }
  .swb-settings-row {
    flex-wrap: wrap;
  }
  /* The name keeps room to be read; a control that does not fit beside it goes under it, the row's width */
  .swb-settings-label {
    flex: 1 1 14em;
  }
  .swb-settings-row select {
    flex: 1 1 auto;
    max-width: 100%;
  }
  .swb-settings-row select,
  .swb-settings-row input[type="number"] {
    font-size: 16px;
  }
}

/* The settings' own controls: the key's field, the favourites' rows of items
   (dragged, moved with Alt+arrows), the search of actions to add */
.swb-settings-row input.swb-settings-key {
  width: 160px;
  flex: 0 0 auto;
  padding: 5px 8px;
  font: inherit;
  color: inherit;
  background: var(--swb-background, var(--sw-background, var(--root-background-color)));
  border: 1px solid var(--swb-settings-line);
  border-radius: 6px;
}
.swb-settings-intro {
  margin: 0 0 12px;
  opacity: 0.75;
  font-size: 13px;
}
.swb-settings-favrow {
  margin-bottom: 12px;
  padding: 10px 12px;
  background: var(--swb-settings-card);
  border: 1px solid var(--swb-settings-line);
  border-radius: 8px;
}
.swb-settings-favhead {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 8px;
  font-size: 12px;
  font-weight: 600;
}
.swb-settings-favhead > span {
  opacity: 0.7;
}
/* A row's ×, at the right end of its head */
.swb-settings-row-remove {
  /* (!important: a theme's display set on every button with !important, Tiniri's flex, would undo it) */
  display: inline-flex !important;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  margin-left: auto;
  padding: 0;
  color: inherit;
  background: none;
  border: 0;
  border-radius: 4px;
  opacity: 0.6;
  cursor: pointer;
}
.swb-settings-row-remove:hover {
  opacity: 1;
  background: color-mix(in srgb, currentColor 10%, transparent);
}
.swb-settings-row-remove svg {
  width: 14px;
  height: 14px;
}
/* A row's handle: dragged, the row moves up or down */
.swb-settings-row-grip {
  /* (!important: a theme's display set on every button with !important, Tiniri's flex, would undo it) */
  display: inline-flex !important;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  margin-left: -4px;
  padding: 0;
  background: none;
  border: 0;
  border-radius: 4px;
  opacity: 0.6;
  cursor: grab;
  touch-action: none;
}
.swb-settings-row-grip:hover {
  opacity: 1;
  background: color-mix(in srgb, currentColor 10%, transparent);
}
.swb-settings-row-grip svg {
  width: 16px;
  height: 16px;
}
/* Dragged (an item or a row): its place held, dimmed, the others sliding aside; a copy following the pointer */
.swb-settings-placeholder {
  opacity: 0.3;
}
.swb-settings-ghost {
  position: fixed;
  z-index: var(--sw-layer-dragged);
  margin: 0;
  pointer-events: none;
  box-sizing: border-box;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
  cursor: grabbing;
  opacity: 0.95;
}
/* The search of what to add: its field and its close button */
.swb-settings-pick-top {
  display: flex;
  gap: 6px;
  align-items: center;
}
.swb-settings-pick-close {
  /* (!important: a theme's display set on every button with !important, Tiniri's flex, would undo it) */
  display: inline-flex !important;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 32px;
  height: 32px;
  padding: 0;
  background: none;
  border: 1px solid var(--swb-settings-line);
  border-radius: 6px;
}
.swb-settings-pick-close svg {
  width: 16px;
  height: 16px;
}
.swb-settings-items {
  display: flex;
  flex-wrap: wrap;
  /* Each item as tall as it is (an action beside a gesture button not stretched) */
  align-items: flex-start;
  gap: 6px;
  min-height: 34px;
  padding: 2px;
  border-radius: 6px;
}
.swb-settings-empty {
  align-self: center;
  padding: 0 6px;
  opacity: 0.55;
  font-size: 13px;
}
.swb-settings-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 4px 4px 8px;
  background: var(--swb-background, var(--sw-background, var(--root-background-color)));
  border: 1px solid var(--swb-settings-line);
  border-radius: 6px;
  cursor: grab;
  /* A finger's move scrolls the tab; held still a moment, it takes the item (shared/drag.ts hold) */
  touch-action: pan-x pan-y;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}
.swb-settings-item:focus-visible {
  outline: 2px solid var(--swb-accent, var(--sw-accent, var(--ui-accent-color, #464cfc)));
  outline-offset: 1px;
}
.swb-settings-item.swb-settings-unknown {
  opacity: 0.5;
  border-style: dashed;
}
.swb-settings-item.swb-settings-separator .swb-settings-item-icon::before {
  content: "";
  display: block;
  width: 1px;
  height: 16px;
  margin: 0 auto;
  background: currentColor;
  opacity: 0.6;
}
.swb-settings-item-icon {
  display: inline-flex;
  width: 18px;
  justify-content: center;
}
.swb-settings-item-icon svg {
  width: 18px;
  height: 18px;
}
.swb-settings-remove {
  /* (!important: a theme's display set on every button with !important, Tiniri's flex, would undo it) */
  display: inline-flex !important;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  background: none;
  border: 0;
  border-radius: 4px;
  opacity: 0.7;
}
.swb-settings-remove:hover {
  opacity: 1;
  background: color-mix(in srgb, currentColor 10%, transparent);
}
.swb-settings-remove svg {
  width: 16px;
  height: 16px;
}
/* An item's button opening its look's panel (saying whether it is open): out of sight, as the item itself opens it
   by a click or Enter, but where the keys reach it */
.swb-settings-item-look:not(:focus-visible) {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  border: 0;
}
.swb-settings-item-look:focus-visible {
  /* (!important: a theme's display set on every button with !important, Tiniri's flex, would undo it) */
  display: inline-flex !important;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  background: none;
  border: 0;
  border-radius: 4px;
}
.swb-settings-item-look svg {
  width: 16px;
  height: 16px;
}
/* An item as it shows in the toolbar: its icon alone (its name kept for a screen reader, in its tooltip),
   or its label too, of a fixed width (--swb-width, in characters) where it has one; its look's panel open (its
   button says so): marked */
.swb-settings-item.swb-settings-iconly .swb-settings-item-name {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.swb-settings-item.swb-settings-fixed .swb-settings-item-name {
  flex: none;
  box-sizing: content-box;
  width: var(--swb-width);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.swb-settings-item:has(> .swb-settings-item-look[aria-expanded="true"]) {
  border-color: var(--swb-accent, var(--sw-accent, var(--ui-accent-color, #464cfc)));
  background: color-mix(in srgb, var(--swb-accent, var(--sw-accent, var(--ui-accent-color, #464cfc))) 12%, var(--swb-background, var(--sw-background, var(--root-background-color))));
  box-shadow: 0 0 0 1px var(--swb-accent, var(--sw-accent, var(--ui-accent-color, #464cfc)));
}
/* An item's look, under its row: each setting on a line of its own (icon or icon and label; the label's
   width), its × in the top right corner */
.swb-settings-look {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  margin-top: 8px;
  padding: 8px 36px 8px 8px;
  font-size: 13px;
  background: var(--swb-background, var(--sw-background, var(--root-background-color)));
  border: 1px solid var(--swb-settings-line);
  border-radius: 6px;
}
.swb-settings-look-shows {
  display: inline-flex;
  border: 1px solid var(--swb-settings-line);
  border-radius: 6px;
  overflow: hidden;
}
.swb-settings-look-show {
  /* (!important: a theme's display set on every button with !important, Tiniri's flex, would undo it) */
  display: inline-flex !important;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  font: inherit;
  color: inherit;
  background: none;
  border: 0;
  cursor: pointer;
}
.swb-settings-look-show + .swb-settings-look-show {
  border-left: 1px solid var(--swb-settings-line);
}
.swb-settings-look-show[aria-checked="true"] {
  color: var(--swb-accent, var(--sw-accent, var(--ui-accent-color, #464cfc)));
  background: color-mix(in srgb, var(--swb-accent, var(--sw-accent, var(--ui-accent-color, #464cfc))) 12%, transparent);
}
.swb-settings-look-show svg {
  width: 14px;
  height: 14px;
}
.swb-settings-look-line {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
/* Names line up as a column; a longer one (an action's parameter: Toolbar) widens its line, never meets its field */
.swb-settings-look-name {
  flex: none;
  min-width: 4.5em;
  opacity: 0.8;
}
/* An action's parameter picked from its choices, in the look of the panel's other fields */
.swb-settings-param-choice {
  min-width: 8em;
  padding: 3px 6px;
  font: inherit;
  color: inherit;
  background: var(--swb-background, var(--sw-background, var(--root-background-color)));
  border: 1px solid var(--swb-settings-line);
  border-radius: 6px;
}
.swb-settings-look-own-line {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
/* A slot's panel: its action and Change… */
.swb-settings-look-action {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.swb-settings-look-change {
  padding: 3px 10px;
  font: inherit;
  color: inherit;
  background: var(--swb-background, var(--sw-background, var(--root-background-color)));
  border: 1px solid var(--swb-settings-line);
  border-radius: 6px;
  cursor: pointer;
}
.swb-settings-look-own {
  width: 14em;
  max-width: 100%;
  padding: 3px 6px;
  font: inherit;
  color: inherit;
  background: var(--swb-background, var(--sw-background, var(--root-background-color)));
  border: 1px solid var(--swb-settings-line);
  border-radius: 6px;
}
/* An own icon's line: what it shows beside its field (an icon of a set is a name there), Choose… the picker */
.swb-settings-look-own-shown {
  display: inline-flex;
  font-size: 16px;
}
.swb-settings-look-choose {
  padding: 3px 10px;
  font: inherit;
  color: inherit;
  background: var(--swb-background, var(--sw-background, var(--root-background-color)));
  border: 1px solid var(--swb-settings-line);
  border-radius: 6px;
  cursor: pointer;
}
.swb-settings-icon-picker {
  max-width: 360px;
  margin: 4px 0;
  background: var(--swb-background, var(--sw-background, var(--root-background-color)));
  border: 1px solid var(--swb-settings-line);
  border-radius: 8px;
}
/* Wide enough for an icon of a set's name (lucide:arrow-big-down), what it shows beside it */
.swb-settings-look-own-icon {
  width: 11em;
}
.swb-settings-look-reset {
  /* (!important: a theme's display set on every button with !important, Tiniri's flex, would undo it) */
  display: inline-flex !important;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  color: inherit;
  background: none;
  border: 0;
  border-radius: 4px;
  opacity: 0.6;
  cursor: pointer;
}
.swb-settings-look-reset:hover {
  opacity: 1;
  background: color-mix(in srgb, currentColor 10%, transparent);
}
.swb-settings-look-reset svg {
  width: 14px;
  height: 14px;
}
.swb-settings-look-unit {
  opacity: 0.7;
}
.swb-settings-look-width {
  width: 4.5em;
  padding: 3px 6px;
  font: inherit;
  color: inherit;
  background: var(--swb-background, var(--sw-background, var(--root-background-color)));
  border: 1px solid var(--swb-settings-line);
  border-radius: 6px;
}
.swb-settings-look-close {
  position: absolute;
  top: 6px;
  right: 6px;
  /* (!important: a theme's display set on every button with !important, Tiniri's flex, would undo it) */
  display: inline-flex !important;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  color: inherit;
  background: none;
  border: 0;
  border-radius: 4px;
  opacity: 0.6;
  cursor: pointer;
}
.swb-settings-look-close svg {
  width: 14px;
  height: 14px;
}
/* A row of Touch's own: on top its boxes of items pinned left and right side by side (the ends of its docked line,
   shown empty too, named), under them its other items */
.swb-settings-zones {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.swb-settings-pins {
  display: flex;
  gap: 6px;
}
.swb-settings-pin-box {
  display: flex;
  flex-direction: column;
  flex: 1 1 0;
  min-width: 0;
  padding: 2px 4px 4px;
  border: 1px dashed var(--swb-line, var(--sw-line, var(--button-border-color, rgba(128, 128, 128, 0.45))));
  border-radius: 6px;
}
.swb-settings-pin-name {
  padding: 0 4px;
  font-size: 11px;
  opacity: 0.6;
}
/* Room to drag an item into, empty too; its items as tall as they are, at its top */
.swb-settings-pin-box > .swb-settings-items {
  flex: 1 1 auto;
  align-items: flex-start;
  align-content: flex-start;
  min-height: 36px;
}
/* An item's panel and its slot's search under its line, a line of their own (the items after it under them): in
   the accent's border and tint as the item open, its arrow pointing at it (--swb-pointer-x, set as it is laid out),
   its head naming it */
.swb-settings-detail {
  position: relative;
  flex: 1 1 100%;
  min-width: 0;
  box-sizing: border-box;
  margin: 8px 0 4px;
  padding: 6px 8px 8px;
  background: color-mix(in srgb, var(--swb-accent, var(--sw-accent, var(--ui-accent-color, #464cfc))) 7%, var(--swb-background, var(--sw-background, var(--root-background-color))));
  border: 1px solid var(--swb-accent, var(--sw-accent, var(--ui-accent-color, #464cfc)));
  border-radius: 8px;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.18);
}
.swb-settings-detail::before {
  content: "";
  position: absolute;
  top: -7px;
  left: calc(var(--swb-pointer-x, 24px) - 6px);
  width: 12px;
  height: 12px;
  background: inherit;
  border-top: 1px solid var(--swb-accent, var(--sw-accent, var(--ui-accent-color, #464cfc)));
  border-left: 1px solid var(--swb-accent, var(--sw-accent, var(--ui-accent-color, #464cfc)));
  transform: rotate(45deg);
}
.swb-settings-detail-head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 30px 2px 2px;
  font-size: 13px;
  font-weight: 600;
}
.swb-settings-detail-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* Its settings within it: no box of their own, their × in its top right corner, by its head */
.swb-settings-detail > .swb-settings-look {
  position: static;
  margin-top: 0;
  padding: 4px 28px 0 2px;
  background: none;
  border: 0;
}
.swb-settings-detail > .swb-settings-look .swb-settings-look-close {
  top: 4px;
  right: 6px;
}
/* A kind's item as the toolbar shows it: its first slot's icon, the others' small in its corners (a gesture
   button's swipes: up top right, down bottom right) */
.swb-settings-item-face {
  position: relative;
  display: inline-flex;
}
/* (Room for its corners' icons before what follows: its name, its ×) */
.swb-settings-item-face:has(.swb-settings-item-hint) {
  margin-right: 8px;
}
.swb-settings-item-hint {
  position: absolute;
  right: -9px;
  display: inline-flex;
  font-size: 9px;
  line-height: 1;
  opacity: 0.75;
}
.swb-settings-item-hint svg {
  width: 9px;
  height: 9px;
}
.swb-settings-item-hint-1 {
  top: -5px;
}
.swb-settings-item-hint-2 {
  bottom: -5px;
}
.swb-settings-kind .swb-settings-item-face + .swb-settings-item-name {
  margin-left: 4px;
}
.swb-settings-kind .swb-settings-item-name {
  flex: 0 1 auto;
  /* (Narrow, a pinned box: cut, its × beside it) */
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* A kind's slots in its item's panel, one under another (a gesture button's Click, Swipe up, Swipe down), their
   names in a column of their own so the actions line up */
.swb-settings-slots {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  padding-bottom: 2px;
}
/* In an item's panel: as wide as the panel */
.swb-settings-look > .swb-settings-slots {
  align-self: stretch;
}
.swb-settings-slots > .swb-settings-slot,
.swb-settings-slots > .swb-settings-field {
  flex: none;
}
.swb-settings-slots > .swb-settings-slot > .swb-settings-slot-name {
  min-width: 5.5em;
  text-align: left;
}
/* The toolbars' bar: their tabs, New toolbar, Reset to defaults; the toolbar edited's card under them */
.swb-settings-toolbars-bar {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 8px 0 10px;
}
.swb-settings-toolbars-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.swb-settings-toolbars-actions {
  display: flex;
  gap: 6px;
}
.swb-settings-reset,
.swb-settings-toolbar-new,
.swb-settings-toolbar-duplicate,
.swb-settings-toolbar-delete {
  padding: 4px 10px;
  font: inherit;
  color: inherit;
  background: none;
  border: 1px solid var(--swb-settings-line);
  border-radius: 6px;
  cursor: pointer;
}
.swb-settings-toolbar-new:disabled,
.swb-settings-toolbar-duplicate:disabled,
.swb-settings-toolbar-delete:disabled {
  opacity: 0.45;
  cursor: default;
}
/* Pressed: a ground, as no hover's look shows one (and a phone draws no tap highlight over it) */
:is(.swb-settings-reset, .swb-settings-toolbar-new, .swb-settings-toolbar-duplicate, .swb-settings-toolbar-delete):active:not(:disabled) {
  background: color-mix(in srgb, currentColor 10%, transparent);
}
.swb-settings-toolbar-tabs {
  display: inline-flex;
  align-self: flex-start;
  padding: 2px;
  border: 1px solid var(--swb-settings-line);
  border-radius: 7px;
}
.swb-settings-toolbar-tab {
  padding: 4px 14px;
  font: inherit;
  color: inherit;
  background: none;
  border: 0;
  border-radius: 5px;
  cursor: pointer;
}
.swb-settings-toolbar-tab[aria-checked="true"] {
  color: #fff;
  background: var(--swb-accent, var(--sw-accent, var(--ui-accent-color, #464cfc)));
}
/* The toolbars: their tabs (each its name and, small, what shows it) and + New toolbar beside them */
.swb-settings-toolbar-tabs-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.swb-settings-toolbar-tabs {
  flex-wrap: wrap;
  max-width: 100%;
}
.swb-settings-toolbar-tab {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
}
.swb-settings-toolbar-tab-for {
  font-size: 11px;
  opacity: 0.7;
}
/* The toolbar edited: a card, its name and buttons on a line, what it is used for, where and when under them */
.swb-settings-toolbar-line {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--swb-settings-line);
  border-radius: 8px;
}
.swb-settings-toolbar-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.swb-settings-toolbar-label {
  display: flex;
  flex: 1 1 220px;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.swb-settings-toolbar-name {
  flex: 1 1 auto;
  min-width: 0;
  padding: 4px 8px;
  font: inherit;
  color: inherit;
  background: var(--swb-background, var(--sw-background, var(--root-background-color)));
  border: 1px solid var(--swb-settings-line);
  border-radius: 6px;
}
.swb-settings-toolbar-buttons {
  display: flex;
  gap: 6px;
}
.swb-settings-toolbar-delete:not(:disabled) {
  color: var(--swb-danger, var(--sw-danger, var(--ui-danger-color, #c0392b)));
}
.swb-settings-toolbar-problem:empty {
  display: none;
}
.swb-settings-toolbar-problem {
  font-size: 12px;
  color: var(--swb-danger, var(--sw-danger, var(--ui-danger-color, #c0392b)));
}
.swb-settings-toolbar-use-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
}
.swb-settings-toolbar-use[aria-pressed="true"] {
  color: var(--swb-accent, var(--sw-accent, var(--ui-accent-color, #464cfc)));
  background: color-mix(in srgb, var(--swb-accent, var(--sw-accent, var(--ui-accent-color, #464cfc))) 12%, transparent);
}
/* Where and when the toolbar edited shows */
.swb-settings-toolbar-choices {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 16px;
}
.swb-settings-toolbar-choice {
  display: flex;
  align-items: center;
  gap: 8px;
}
.swb-settings-toolbar-choice select {
  padding: 3px 6px;
  font: inherit;
  color: inherit;
  background: var(--swb-background, var(--sw-background, var(--root-background-color)));
  border: 1px solid var(--swb-settings-line);
  border-radius: 6px;
}
/* An item pinned, the toolbar by the selection: a pin by its name */
.swb-settings-item-pin {
  display: inline-flex;
  opacity: 0.6;
}
.swb-settings-item-pin svg {
  width: 13px;
  height: 13px;
}
/* … missing: the button putting it at the end */
.swb-settings-warning-add {
  margin-left: 4px;
  padding: 2px 8px;
  font: inherit;
  color: inherit;
  background: none;
  border: 1px solid var(--swb-accent, var(--sw-accent, var(--ui-accent-color, #464cfc)));
  border-radius: 6px;
  cursor: pointer;
}
/* Pressed: a ground, as no hover's look shows one (and a phone draws no tap highlight over it) */
.swb-settings-look-show:not([aria-checked="true"]):active:not(:disabled),
:is(.swb-settings-look-change, .swb-settings-look-choose, .swb-settings-look-close, .swb-settings-warning-add):active:not(:disabled) {
  background: color-mix(in srgb, currentColor 10%, transparent);
}
.swb-settings-toolbar-line .swb-settings-look-name {
  min-width: 4.5em;
}
/* … not in the favourites: added at the end, said so */
.swb-settings-warning {
  margin: 0 0 10px;
  padding: 8px 10px;
  border-left: 3px solid var(--swb-accent, var(--sw-accent, var(--ui-accent-color, #464cfc)));
  border-radius: 4px;
  background: color-mix(in srgb, var(--swb-accent, var(--sw-accent, var(--ui-accent-color, #464cfc))) 8%, transparent);
}
.swb-settings-slot {
  /* (!important: a theme's display set on every button with !important, Tiniri's flex, would undo it) */
  display: inline-flex !important;
  flex: 1 1 200px;
  align-items: center;
  gap: 4px;
  min-width: 0;
  min-height: 30px;
  padding: 2px 8px;
  font: inherit;
  color: inherit;
  background: none;
  border: 1px solid var(--swb-settings-line);
  border-radius: 4px;
  cursor: pointer;
}
.swb-settings-slot:hover,
.swb-settings-slot[aria-expanded="true"] {
  background: color-mix(in srgb, currentColor 8%, transparent);
}
.swb-settings-slot[aria-expanded="true"] {
  border-color: var(--swb-accent, var(--sw-accent, var(--ui-accent-color, #464cfc)));
}
.swb-settings-slot.swb-settings-unknown {
  border-style: dashed;
  opacity: 0.7;
}
.swb-settings-slot-name {
  flex: none;
  white-space: nowrap;
  font-size: 11px;
  opacity: 0.65;
}
.swb-settings-slot-action {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
/* A field of a kind's item (a snippet's text), typed in place */
.swb-settings-field {
  display: inline-flex;
  flex: 1 1 200px;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 2px 6px;
  border: 1px solid var(--swb-settings-line);
  border-radius: 4px;
}
.swb-settings-field.swb-settings-field-multiline {
  flex-basis: 100%;
  align-items: flex-start;
}
.swb-settings-field-input {
  flex: 1;
  min-width: 0;
  padding: 3px 0;
  font: inherit;
  color: inherit;
  background: none;
  border: 0;
  outline: none;
  resize: vertical;
}
.swb-settings-field:focus-within {
  border-color: var(--swb-accent, var(--sw-accent, var(--ui-accent-color, #464cfc)));
}
.swb-settings-slot .swb-settings-item-icon:empty {
  display: none;
}
.swb-settings-add,
.swb-settings-add-row {
  margin-top: 8px;
  padding: 4px 10px;
  background: none;
  border: 1px solid var(--swb-settings-line);
  border-radius: 6px;
}
.swb-settings-add:hover,
.swb-settings-add-row:hover {
  background: color-mix(in srgb, currentColor 8%, transparent);
}
.swb-settings-picker {
  margin-top: 8px;
}
.swb-settings-pick-field {
  box-sizing: border-box;
  width: 100%;
  padding: 6px 8px;
  font: inherit;
  color: inherit;
  background: var(--swb-background, var(--sw-background, var(--root-background-color)));
  border: 1px solid var(--swb-settings-line);
  border-radius: 6px;
}
.swb-settings-pick-list {
  max-height: 220px;
  margin-top: 4px;
  overflow-y: auto;
}
/* (No !important: a theme's display: flex !important on every button, Tiniri's, is this one's) */
.swb-settings-pick {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 5px 8px;
  text-align: left;
  background: none;
  border: 0;
  border-radius: 6px;
}
.swb-settings-pick:hover,
.swb-settings-pick:focus-visible {
  background: color-mix(in srgb, currentColor 8%, transparent);
  outline: none;
}
.swb-settings-pick-label {
  flex: 1 1 auto;
}
.swb-settings-pick-group {
  font-size: 12px;
  opacity: 0.6;
}
.swb-settings-pick-separator .swb-settings-item-icon::before {
  content: "";
  display: block;
  width: 1px;
  height: 16px;
  margin: 0 auto;
  background: currentColor;
  opacity: 0.6;
}
.swb-settings-pick-none {
  padding: 8px;
  opacity: 0.6;
}
/* Advice under the settings (SilverBullet's keyboard bar on): its button as the dialog's others */
.swb-settings-advice {
  margin-top: 12px;
  border-color: color-mix(in srgb, var(--swb-accent, var(--sw-accent, var(--ui-accent-color, #464cfc))) 45%, var(--swb-settings-line));
}
.swb-settings-advice + .swb-settings-card {
  margin-top: 12px;
}
.swb-settings-advice-button {
  flex: none;
  padding: 5px 12px;
  background: none;
  border: 1px solid var(--swb-settings-line);
  border-radius: 6px;
}
.swb-settings-advice-button:hover {
  background: color-mix(in srgb, currentColor 8%, transparent);
}
/* <shared-scrollbar> generated from its template by scripts/sharedstyles.mjs (npm run build): edit the template, not this */
/* The boxes of the plugin's own that scroll (a view, a list, a panel, a dialog's body, a menu): a thin scrollbar, its
   thumb quiet in the text's color and its track clear, the same in every plugin (Silverware Table's first). The page's
   own scrollbar is SilverBullet's, left as it is. Of no weight of its own (`:where`): a rule of the plugin's for one of
   them (a strip whose scrollbar is hidden) still holds. A theme sets another thumb by `--sw-scrollbar-thumb` */
:where(.swb-list, .swb-settings-body, .swb-settings-pick-list) {
  scrollbar-width: thin;
  scrollbar-color: var(--sw-scrollbar-thumb, color-mix(in srgb, var(--swb-color, var(--sw-color, var(--root-color, #333))) 30%, transparent)) transparent;
}
/* </shared-scrollbar> */
```
