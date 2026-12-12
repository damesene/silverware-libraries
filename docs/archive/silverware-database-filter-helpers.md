# Silverware Database: the filter helped as Silverware Table's

Status: done (2026-12-08)

Status (2026-12-08): planned and built in step 10 (t6) (docs/silverware-core-work.md, *Step 10 (t6)*). Asked by the
user (2026-12-08): the database's filter is to have Silverware Table's helpers in its UI; not 1:1 where that does not
suit a database, each departure thought through and said. The user is not waited on: every decision below is
**decided by Claude, to confirm** at the end of step 10.

## What Silverware Table has (silverware-table/src/features/filters.ts, ui-tests/filters.spec.ts)

- **The bubble** under the field typed in (a field of the filter row, or a column's filter on its own under its
  header), shown while smart filters are on (the setting `smartFilters`), its body:
  - **Hints**, one button each: `code` and a word. For a column of numbers (at least half of its filled values read
    as numbers, `asNumber`): `>10` above, `<10` below, `>=10` at least, `=text` exactly, `!text` not, `a|b` either;
    else `=text` exactly, `!text` not, `a|b` either, `/^a.*z$/` regular expression. A press rewrites the field's text
    (`>` + the text without its operator, `!` put before, `|` put after, the text in slashes), as typed.
  - **The column's values to tick**, where the column has at most 12 different values (`MAX_VALUES`) and none holds
    `|`: each value (its label as the cell shows it, `(empty)` for none) with how many body rows have it, ticked where
    the field's `=a|b` names it; ticking composes `=a|b` (one empty value alone `=|`), unticking takes it out, the
    last one unticked empties the field. Values of every body row (those the filter hides too, the pinned ones not).
  - Its buttons and boxes take no keys (`tabindex -1`); the field is focused again after a press.
- Writes: the table's filters are typed state, stored (with the metadata setting) once no field has the focus.
- **A cell's menu**: *Filter: = values* / *Filter: ≠ values* (`withValues`, `=a|b` or `!=a|b` grown by the cells'
  values). **A column's menu**: Filter (its filter alone under its header) and its ×.
- On a phone the same bubble (baselines `filterBubble-phone`).

The syntax is shared already (shared/filter.ts, `parseFilter`); the database's filter panel (core/placechrome.tsx,
core/place.ts; its fields and their help kept by core/placetools.ts `FilterFields`) has a field per property and none of the helpers.

## One implementation in shared/

- `shared/filterhelp.ts` (pure): the hints (`FilterHint`, `hintsFor(values)`: the rule for numbers), the values
  counted and which are offered (`FilterValue`, `offeredValues`, `MAX_VALUES`), what a field ticks (`tickedOf`) and
  the text a tick makes (`ticked`), `withValues` (moved from the table's module, which imports it).
- `shared/filterhelp.tsx`: `FilterHelp` (Preact), the hints and the values list for a base (`swt`, `swd`): the DOM the
  table's bubble body has today, the same classes under the base. Silverware Table's bubble draws its body by it (a
  root in the bubble's body; its frame, its field and the column's popover head stay el(), the core's panel): its
  baselines hold, nothing a user sees of the table changes.
- `shared/filterhelp.css`: the template of the help's rules (the table's today, under `__base__`), written into the
  table's and the database's style pages (scripts/sharedstyles.mjs). The frame around it is each plugin's.

## The database

1. **Where it shows** (decided by Claude, to confirm): **in the panel, under the field that has the focus, in that
   field's row** (in the flow), drawn by the place's chrome as the field's help, gone with the focus. First built
   floated over the page under the field, as the table's bubble is (Silverware Core's `float`): the phone's test found
   it lying over the next field, which a finger could not reach (the table's bubble lies over rows, never over another
   field: its fields are side by side in one row; the panel's are under each other on a phone, in rows of a grid on a
   wider screen). Weighed too: the help at the panel's foot (nothing moves, but far from its field, under the
   on-screen keyboard on a phone); a column's filter on its own under a header as the table's popover (only the
   database's table view has headers; the panel is every view's). In the row, the fields under it move down while it
   shows (on a wider screen only those of the rows under it); the focus moves on a press, so a press on another field
   still lands in it. Its frame is the database's (`.swd-filter-help`), its content the table's.
2. **Hints** (decided by Claude, to confirm): the table's, the same codes, words and rule for numbers, over the
   property's values. Weighed: numbers by the property's type (number, progress, order); rejected for one rule in
   both plugins that also serves formula properties and the user's types; a number property with no value yet
   offers the text hints (as an empty table column does).
3. **Which values are offered** (decided by Claude, to confirm): **of every item of the database**, not the view's
   filtered list nor what Load more drew (the table offers every body row, hidden ones too); counted per item.
   - **A property with options** (select, person; a type whose look is `options`): **all its options in their
     order, unused ones too (count 0)**, then values present that are none of them, then `(empty)` where an item has
     none; listed whatever their number (the list scrolls, as the table's at 240 px). Weighed: the values present
     alone, as the table (rejected: a select's options are what one picks from, as Notion offers them, and a view
     kept for an option nobody has yet, *Blocked*, is a real use). A choice whose options a formula lists shows those
     the calculating store lists.
   - **Other types**: the table's rule, at most 12 different values (a value holding `|` left out, it cannot be
     listed).
4. **Values that are lists** (multi-select, person of several, tags, references, files, a user's type saying
   `lists`) (decided by Claude, to confirm): each element offered on its own, and **a filter on such a property
   holds for an item where it holds for the whole text (`a, b`) or for any one element**; a filter starting with `!`
   holds where its rest holds for neither (`!=a|b`: none of them). Without it, ticking `a` would keep only items whose
   value is `a` alone. Weighed: the whole texts offered (rejected: `a, b`, `a`, `b, c` as separate choices, useless
   to pick by); plain alternatives `a|b` (substring: `Ada` finds `Adam`); a regular expression composed (unreadable
   in the field); a new operator (a change of the syntax in both plugins). `listMatcher` in shared/filter.ts, generic;
   domain/listing.ts uses it for a type that `lists`. **A change of what a kept filter shows**: `=a` on a multiple
   select kept items whose value is exactly `a`, it now keeps every item having `a` (the whole text still matches, so
   `=a, b` keeps what it kept), and comparisons and regular expressions hold for an element alike (`>2` for `1, 3`,
   `/^red$/` for `red, green`); to say in the release's changelog.
5. **Checkbox** (decided by Claude, to confirm): its values as the filter reads them, `true`, `false` and `(empty)`
   (an item never ticked nor unticked), each with its count; ticking `false` and `(empty)` makes `=false|`. Weighed:
   *Checked* / *Unchecked* labels (rejected: new texts that are not what the field then says, and two values hidden
   under one).
6. **Dates, dates and times, Created and Modified** (decided by Claude, to confirm): their text as shown; listed where
   at most 12 differ; the text hints. No *before* / *after*: the shared syntax compares numbers only (`>2026-01-01` is
   a text); left open for both plugins.
7. **Numbers, Task progress, Order**: the number hints where the rule finds numbers (a percent `67%` reads as 67).
8. **Formula properties**: their calculated values, as any type's. **Name**, **Page**: their texts (rarely 12 or
   fewer: hints alone). **Tags**: a list (4).
9. **What is written** (decided by Claude, to confirm): a hint or a tick puts its text into the field **as typed**:
   the view filters by it at once, nothing written; the block keeps it by Enter, Esc or the field left (the rule of
   2026-11-10). The help's presses take no focus (the press's `mousedown` prevented), so the field keeps it and
   several ticks are one write. The table's buttons take the focus and give it back (their blur is no write there);
   in the database a blur writes the block, which draws it anew, so they never take it: the only difference in how
   they work, `FilterHelp`'s `holdFocus`.
10. **Phone and touch** (decided by Claude, to confirm): the same help under the field; a tap on a hint or a value
    keeps the field focused and the on-screen keyboard up (no focus taken).
11. **Keyboard**: as the table, the hints and values are for a pointer (`tabindex -1`); keys type the syntax.
    Left open for both: arrows into the values.
12. **Not ported now** (decided by Claude, to confirm): the cell menu's *Filter: = value* (the database's views have
    no cell menu) and a column's filter alone under its header (1). The smart filters setting (the database has
    none: always smart, the help always shown).
13. **Texts**: the table's (the hints' codes and words, `(empty)`); none new in the UI. The library page's Filter
    paragraph says what the help does.

## Steps

1. shared/filterhelp.ts, .tsx, .css with unit tests; the table on them (its bubble's body, `withValues`), its tests
   and baselines unchanged.
2. `listMatcher` (shared/filter.ts) and the database's listing by it for lists; the values offered
   (domain/filtervalues.ts, pure, unit tests).
3. The help in the place's filter panel (core/placechrome.tsx, core/place.ts, core/placetools.ts), the style page's frame.
4. UI tests (silverware-database/ui-tests/filterhelp.spec.ts): a hint applies an operator; ticks compose `=a|b`, an
   untick takes one out; a multiple select's option keeps items having it among others; nothing written while ticking,
   the block keeping it once the field is left; a value only past Load more offered; on a phone the same by taps.
5. The library page's Filter paragraph.
