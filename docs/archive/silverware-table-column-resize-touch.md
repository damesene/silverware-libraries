# Silverware Table: column widths by touch

Status: done (2026-12-08)

Written 2026-12-08 (step 10 (x3)). The user's wish: on a phone a table's column widths could not be changed, in the page nor in the sheet view. The design was left to Claude; it is to be confirmed at the end of step 10. What holds for widths otherwise: docs/archive/silverware-table-column-resize.md.

## Why touch did not work

Read from the code and confirmed by the scenarios below failing on the code before (step 10 (x3) in docs/silverware-core-work.md):

1. **Off by design.** The style page turned both handles off for a finger: a header's handle `pointer-events: none` under `@media (pointer: coarse)`, the sheet's letters' edges `display: none` there ("Off for a finger, as a table's width handles are"). On a phone there was nothing to press.
2. **Pressed by mouse events.** The widths module took the header's handle in `mouseDown` and followed it with `host.drag(…, { events: "mouse" })`. A browser fires mouse events after a touch only for a tap; a finger moving from the handle fires pointer and touch events, and the browser pans the page instead.
3. **No `touch-action`.** Neither handle said `touch-action: none`, so even a press taken by pointer events would end in a `pointercancel` as soon as the finger moved: the browser takes the move for a scroll (the page's, the table's box's sideways, the sheet's board).
4. **Too thin for a finger.** 8 px (a header's) and 6 px (a letter's edge), against some 40 px a finger needs.
5. **No double tap.** Fit to content (a grid's: automatic) is a double click (`detail` 2 of a mousedown, the sheet's `dblclick`), which a touch does not give reliably. *Fit to content* in a column's menu already worked by touch (the column's grip, or a long press on its header); a grid's *Auto width* too.

The sheet's letters were followed by pointer events already (`widthPress`, with pointer capture): only 1, 3 and 4 kept them from a finger.

## Criteria

- Consistent with the table's other touch controls: the selection's dots show only after a touch, on what is selected, 28 px for a finger; a tap selects, a second tap or a long press gives the menu; the grips show beside the cell tapped.
- A finger's target: about 40 px hit area, the visible part may be smaller.
- Not stealing the page's scroll, the table's box's sideways scroll, nor the sheet board's.
- Discoverable without hover.
- The page's header and the sheet view's letters row alike.
- A mouse's behaviour exactly unchanged (the widths tests pass unchanged).
- Fit to content by touch.
- No new text or setting unless the design needs one.

## Designs weighed

### A. A handle on the edge of what is selected (as Google Sheets' and Excel's apps)

After a touch, a header cell selected or edited (a tap selects it, the first tap edits it in *Edit mode*; a column selected whole by its grip selects its header too) shows a handle on its right edge: a small pill on the edge line, in a 40 px wide hit area as tall as the header and at least 40 px, `touch-action: none`. Dragged, it does what a mouse's drag of the edge does (the same widths, the same stored metadata); a double tap fits the column (a grid's: automatic). In the sheet view the letters' row shows the same handle on the right edge of the letter of each column the selection is in (a table's cells selected, or the empty cell selected or edited): letters are not selectable themselves, and the selection's column is the one a spreadsheet's app lights.

- Consistent: it follows the selection's dots exactly (shown after a touch, on what is selected, a finger's size, dragged).
- Target: 40 px wide, at least 40 px tall (a letter's edge: 40 px tall within the letters' room).
- Scroll: only the shown handle has `touch-action: none`; everywhere else a swipe scrolls as before, the header too (no handle on an unselected header).
- Discoverable: a tap on a header (or on any cell, for the sheet's letters) shows it, without hover.
- Both places, one rule. Mouse unchanged: the new CSS only applies after a touch (`data-swt-pointer="touch"`), the mouse's press path is not touched.
- Fit: a double tap on the handle, and *Fit to content* in the column's menu as before.
- Cost: while shown, the handle's half past the edge covers 20 px of the next header's left (a tap there is the handle's). No new text.

### B. A "Resize column" mode from the column's menu

A menu entry puts the column in a mode with a big handle (or arrows / a field for the width) until a tap elsewhere.

- Target and scroll: good (the mode owns the gestures).
- Discoverable: only by reading the menu; three steps for every change (menu, entry, drag).
- Consistency: nothing else in the table works by modes entered from a menu but *Move to…* and *AutoFill to…*, which pick a cell, not drag.
- Needs a new menu entry and its text (to confirm, documented), and a way out of the mode.
- The sheet's letters have no menu: a column no table has could not be resized at all (or the empty cell's menu would need the entry too).

### C. A long press on the header's edge

A long press near a header's right edge starts a resize drag (as a long press then drag moves things on a phone's home screen).

- Conflicts: a long press on a header opens its column's menu (the core's); telling "near the edge" from "on the header" by a few pixels under a finger is a guess, and a menu opened by mistake on the other side.
- Invisible: nothing tells the user it is there. Discoverable only by documentation.
- Slow: 550 ms each time.
- Scroll: fine (a swipe that moves before the long press is a scroll).

### D. The handles always shown and widened on a touch screen

Every header's edge (every letter's edge) a 40 px handle after a touch.

- Steals: 40 px of every header is the handle's, a tap there selects nothing, and a swipe started on a header no longer scrolls the table sideways or the page (`touch-action: none` everywhere on the header row). On a phone a column is often 80 to 120 px: up to half the header.
- Clutter: a pill on every edge.
- Discoverable: yes. Consistent: no (no other touch handle is shown on what is not selected).

## Comparison

| Criterion | A: on what is selected | B: a mode | C: long press | D: always |
| --- | --- | --- | --- | --- |
| Like the other touch controls | yes (as the selection's dots) | partly | no (a long press is the menu) | no |
| 40 px target | yes | yes | n/a (no target) | yes |
| Scroll kept | yes | yes | yes | no |
| Discoverable without hover | yes (a tap shows it) | weak | no | yes |
| Sheet's letters | yes | no (no menu there) | awkward | yes |
| Mouse unchanged | yes | yes | yes | yes |
| Fit by touch | double tap, and the menu | menu | menu | double tap, and the menu |
| New text | none | an entry | none | none |

## Decision

**A, a handle on the edge of what is selected** (decided by Claude, to confirm). It is the one design meeting every criterion, it is how the spreadsheet apps on phones do it, and it repeats the table's own touch pattern (select, then drag a dot) so nothing new is to be learnt. B is slower and leaves the sheet's empty columns out, C collides with the long press that opens the column's menu and cannot be seen, D takes the header's swipe and taps from the user.

Details (each decided by Claude, to confirm):

- Shown after a touch only (`html[data-swt-pointer="touch"]`, the core's mark of the last press), on a header cell selected or edited; in the sheet's letters on the columns of the selection. A mouse after a touch gets these wider handles where they show, until its first press changes the mark (as the selection's dots).
- A drag starts after the finger moved more than a tap's 10 px (`TAP_MOVE`): a tap that shakes a pixel stores nothing. Past it the widths follow the finger from the press, as a mouse's do.
- A double tap (two taps within 400 ms, `DOUBLE_TAP_MS`, on the same handle) is a double click: the column fitted to its content (a grid's: automatic).
- A press on the handle is the handle's: no cell selected or edited under it, no long-press menu, no scroll.
- No new text, menu entry or setting. The library page's *Touch screens* section says how, in one line.

## Code

- `core/press.ts`: `DOUBLE_TAP_MS`, `doubleTaps()` (a second tap on the same thing in time), shared by the widths and sheet modules.
- `features/widths.ts`: a touch's press on a handle by pointer events (`pointerdown`, `host.drag` with `events: "pointer"`), the press taken (`takePress`), the slop and the double tap; the mouse's `mouseDown` unchanged. A second finger is no press of a handle (`isPrimary`). The last column's handle (marked `swt-at-right`, as every handle on the table's right edge) has its finger's area inside the table (past its edge the table clips it).
- `host/silverbullet/modules/sheet.ts`: the letters' edges of the selection's columns marked `swt-sheet-width-shown` as they are placed (after a touch), placed again as the selection changes or an empty cell's editor closes; `widthPress` with the slop and the double tap for a touch, the letters' `dblclick` left to a mouse (a browser may fire one after a double tap).
- The style page: the touch handles' rules, under `html[data-swt-pointer="touch"]`; the mouse's rules unchanged.
