# Styling the plugins: CSS variables as the API

Status: reference

The user's decisions (2026-12-09): what a user's own style (a theme, a `space-style` block) may rely on is a short,
documented list per plugin: CSS variables and the `data-` attributes that tell a part's state. CSS classes are
internal: they may change in any release. No Tailwind. Done as a step of its own, released with the plugins' next
releases (it changes what users are promised).

## Requirements (the user's)

1. **Themes work without `!important`**: a user sets a variable, or writes an ordinary rule on a documented attribute,
   and it takes effect. Needing `!important` (or a selector longer than ours) is a bug of ours.
2. **No `!important` in our own styles unless strictly necessary**: only against SilverBullet's own `!important` or an
   inline style it sets, each with a comment saying which.
3. **Conditional formatting is not overridden by accident**: an ordinary theme rule (cells' text color or background,
   a row's hover, stripes) leaves a formatted cell as its condition says. A deliberate, targeted rule (on the
   formatted cells' own selector, or `!important`) may win: the aim is to protect from mistakes, not to forbid.

## Today

- Silverware Table already has a theme API of variables: a theme is a `space-style` block setting `--swt-*` on
  `.sb-table-widget[data-swt-theme="…"]` (library page, *Themes*, *Your own theme*); its default themes leave a
  formatted cell alone by `:not(.swt-cf-fill)` and alike. Conditional formatting sets `--swt-cf-*` inline on the cell
  with classes `swt-cf-fill`, `swt-cf-color`, `swt-cf-text`, `swt-cf-bar`, `swt-cf-icon`: a user's rule on all cells'
  background, written after ours with the same or a higher specificity, wins over a formatted cell today.
- The other plugins: no documented styling surface; any class is reachable, so every class rename is in effect
  breaking.
- `!important` in the style pages (2026-12-09): table 67, layout 48, assets 27, toolbar 19, chart 5, assets PDF 4,
  database 3, tags 2, assets XLSX 1 (176).
- SilverBullet orders style blocks by priority, then page name, then place (CLAUDE.md, *Verified in SilverBullet*):
  ours have none, so a user's rule alike on `Library/Style` loses to ours; hence today's `var(--x, default)` and
  `:where()` patterns.

## Steps

1. **Inventory** per plugin: what users plausibly restyle (colors, fonts, spacing, radii, a bar's or a panel's
   background, a selection's color), the variables that exist, the ones missing. Output: a table per plugin in this
   file (variable, what it sets, default, light and dark).
2. **Variables added** where missing, read by our rules as `var(--swX-name, default)`; defaults unchanged, so nothing
   looks different (the rendering baselines hold).
3. **`!important` audit**: each of the 176 kept only where SilverBullet's `!important` or inline style forces it,
   with a comment; the rest replaced by specificity or `:where()`. Baselines hold.
4. **`@layer`, decided by measuring**: list which of our rules style SilverBullet's own elements (its table cells,
   editor lines, panels) and would lose to SilverBullet's unlayered CSS if ours were layered. Then either our styles
   in a layer (a user's unlayered rule always wins), only the rules on our own elements layered, or no layer (the
   variables alone). Note: in a layer an `!important` of ours beats a user's `!important`; requirement 2 keeps that
   rare.
5. **Conditional formatting protected** (requirement 3): its rules get a precedence an ordinary theme rule does not
   reach (in a layer above, or a selector of our own a generic `td` rule does not outweigh), never `!important`.
   Scenario: a theme setting all cells' color and background, a row's hover and stripes; formatted cells still show
   their fill, color, bar and icon; a rule on `.swt-cf-fill` itself wins (the deliberate case).
6. **Documented**: each library page gets a *Styling* section listing its variables and state attributes, saying that
   classes are internal and may change, with one example (Silverware Table's *Your own theme* folded into it).
7. **Guarded by tests**: a unit test that every variable a library page documents is read by its style page (and the
   reverse for variables marked public), so the list cannot drift; a UI scenario per plugin setting two or three
   documented variables in a `space-style` block on `Library/…` and checking they apply without `!important`.

## Release

Each plugin's changelog: the styling section and its variables (a feature); classes declared internal written as
**Breaking:** where a plugin's classes were in practice what users styled (Silverware Table's themes keep working: they
are variables already). Proposed to the user with the release.

## Open (decided while working, logged "decided by Claude, to confirm")

Both decided (*Record* below):

- The prefix of shared variables (`--sw-*` for what every plugin reads alike, such as a dialog's colors, beside each
  plugin's own `--swt-*`, `--swd-*`): decided in step 2, `--sw-*` read under each plugin's own
  (`var(--swd-accent, var(--sw-accent, …))`).
- Which state attributes are public (e.g. `data-swt-theme`, `data-swt-stripes`), which stay internal: decided in step 8
  (the user's, 2026-12-10), `data-swt-theme`, `data-swt-stripes`, `data-swa-type`, `data-swa-view` public, the rest
  internal.

## Record (done 2026-12-09, Claude; decisions marked "decided by Claude, to confirm")

### Step 1: inventory

What a user plausibly restyles in every plugin is alike: the accent (a selection, a focus ring, a primary button), the
background of its own surfaces (menus, dialogs, panels, bars), its text color, its lines, the color of a danger
(Remove, an error) and its controls' font. Every plugin read these from SilverBullet's own variables and had no
variable of its own for them; spacing and radii are written per part (4px, 6px, 8px, 999px, by what the part is), so
one variable could not stand for them without changing a look: left out (a variable per part where users ask).

**The variables every plugin reads** (step 2): each its own (`--<prefix>-<name>`, one plugin) and a shared one
(`--sw-<name>`, every plugin), falling back to SilverBullet's, so nothing looks different until one is set. Defaults as
SilverBullet 3.0 has them:

| Name | What it sets | Falls back to | Light | Dark |
| --- | --- | --- | --- | --- |
| `accent` | Selection, focus, primary buttons, marks | `--ui-accent-color` | `#0059b8` | `#5b7cf0` |
| `background` | Menus, dialogs, panels, bars (and text on the accent) | `--root-background-color` | `#fcfcfd` | `#15171e` |
| `color` | Their text, and the tints mixed from it | `--root-color` | `#1f2330` | `#e3e5ec` |
| `line` | Their lines and borders | `--button-border-color` | `#e4e6ee` | `#2a2e3a` |
| `danger` | Remove, errors, a value that does not read | `--danger-color`, `--ui-danger-color` | `#b4232f` | `#f08a8a` |
| `font` | Their controls' font | `--ui-font` | `Inter, system-ui, sans-serif` | same |

Per plugin (prefix; the six above of its own unless said; what existed before):

| Plugin | Prefix | Of its own | Existing variables kept public | State attributes made public |
| --- | --- | --- | --- | --- |
| Silverware Table | `swt` | `accent` only | its themes' 23 (`--swt-head-bg` … `--swt-head-font`, library page *Your own theme*); the conditional formats' palette (`--swt-cf-<color>-fill`, `-text`, `-solid`, 10 colors) | `data-swt-theme`, `data-swt-stripes` (on the table's element, documented as `[data-swt-theme="…"]` alone from 2026-12-11); `--swt-sheet-invalid`, `--swt-sheet-handle-line` (named `--swt-invalid`, `--swt-line` until 2026-12-11), `--swt-excel-ok`, `--swt-excel-error` listed in step 8 |
| Silverware Database | `swd` | all six | `--swd-cell-max-width`, `--swd-column-width`, `--swd-peek-properties-max-height` (documented before); the palette `--swd-palette-<name>` (gray … pink, full colors, renamed from `0` … `7` with 3.0); `--swd-item` (an item's color, a full color, on what `itemProps` is spread on: a view of the user's colors its element by it, from 3.0) | `data-swd-item-color` (internal since step 8) |
| Silverware Toolbar | `swb` | all six | none | `data-swb-running` (on `html`; internal since step 8) |
| Silverware Tags | `swg` | all six | none | none |
| Silverware Chart | `swc` | all six | none | none |
| Silverware Layout | `swl` | all six | none | `data-swl-border` (a grid's lines; internal since step 8) |
| Silverware Assets | `swa` | all six | none | `data-swa-type`, `data-swa-view` (a file's widget) |
| Silverware Assets PDF, DOCX, XLSX | `swa-pdf`, `swa-docx`, `swa-xlsx` | all six, each falling back on Silverware Assets' (`--swa-pdf-color, --swa-color, --sw-color`; from 2026-12-11; XLSX's sheet's own font `--swa-xlsx-sheet-font`, `--swa-xlsx-font` before) | none | none |
| Silverware Icons | `swi` | all six | none | none |
| Silverware Core, Editor | (no style of their own: core's dialogs and side panels are drawn by each plugin's page) | | | |

Silverware Table's themes keep their variables: its tables are themed by them. Its menus, dialogs and toolbar read the
shared `--sw-*` and `--swt-accent` (decided by Claude, to confirm: a table's text color reaching its menus would make one
variable two things). The user's decision (2026-12-11, the public-surface audit's answer 6): the themes' `--swt-color`,
`--swt-font` and `--swt-border`, which in every other plugin would name its controls' text, font and lines, are
`--swt-cell-color`, `--swt-cell-font` and `--swt-line-color`, and the sheet view's `--swt-invalid` and `--swt-line`
are `--swt-sheet-invalid` and `--swt-sheet-handle-line` (Table 4.0.0, breaking; the names of before read nowhere).

Found in the inventory (fixed in step 2): the declarations of variables a user was told to set lost to ours. Silverware
Database's palette (`:root { --swd-palette-blue: … }`, "a space-style may set them anew") and Silverware Table's
conditional formats' palette (`:root`) are declared on `:root` as a user's would be, and a user's page (`Library/Style`)
sorts before ours (`Library/damesene/…`), so ours won; a built-in table theme's variables (`.sb-table-widget[data-swt-theme="slate"]`)
the same against a user's rule changing one of them. Database's `--swd-accent` and `--swd-line`, Tags' `--swg-accent`,
`--swg-line` and `--swg-danger` were declared on the plugin's own elements, where a user's value on `:root` cannot
reach.

### Step 2: the variables read, nothing declared over a user's

- Every style page reads SilverBullet's colors and font through the plugin's variable and the shared one
  (`var(--swd-accent, var(--sw-accent, var(--ui-accent-color, …)))`), written so by `scripts/stylevariables.mjs`
  (`withStyleVariables`, also run on the shared blocks by `scripts/sharedstyles.mjs`); `shared/stylevariables.test.ts`
  fails on a read left bare.
- No style page declares a public variable but under `:where()` (of no weight): the database's palette
  (`:where(:root)`), the table's conditional formats' palette (`:where(:root)`, `:where(html[data-theme="dark"])`) and
  its 23 built-in theme blocks (`:where(.sb-table-widget[data-swt-theme="…"])`, the dark one after its light one as
  before). The shorthands a plugin's rules used under a public name are internal now, `-now`: `--swd-accent-now`,
  `--swd-line-now`, `--swg-accent-now`, `--swg-line-now`, `--swg-danger-now` (each reading the public one).
- No default look changed: every plugin's rendering baselines passed unchanged but the database's, whose DOM baselines
  list the inline variables a lifted menu carries (`PLACE_LOOK`, src/views/float.ts): `--swd-accent` and `--swd-line`
  there renamed `-now`, 64 lines in 32 files, nothing else (the diff read before the rewrite, 2026-12-09).

### Step 3: !important

Declarations with `!important` (comments left out), before and after:

| Plugin | Before | After | What is kept, and why |
| --- | --- | --- | --- |
| Table | 63 | 20 | `max-height` ×2 (the table's own inline Maximum table height), `transform` ×2 (the sticky module's inline transform), 14 on `.swt-floating` (a theme's `display` on every button with `!important`, Tiniri's), `.swt-filter-clear` ×2 (the same) |
| Layout | 47 | 2 | the syntax-shown hide (an sb-slot's inline `display`), the picking hide (the grip is a button: Tiniri) |
| Assets | 27 | 15 | the syntax-shown hide, `.swa-native-hidden`, the media's sizes ×7 (SilverBullet's inline width, height, max-width), the panel's media ×6 |
| Toolbar | 17 | 10 | `display: inline-flex` on its buttons (Tiniri's `button { display: flex !important }` would undo it) |
| Chart | 5 | 0 | |
| Assets PDF | 4 | 0 | |
| Database | 3 | 0 | |
| Tags | 2 | 0 | |
| Assets XLSX | 1 | 0 | |
| DOCX, Icons | 0 | 0 | |

What replaced them: two ids' weight without `!important` (`:not(#swX-none):not(#swX-none)`, over SilverBullet's one-id
rules and the table themes', the pattern XLSX and Layout had), and a dialog's primary button scoped to its dialog (over
the shared block's `button { color: inherit }`). Each kept one says why in its rule's comment;
`shared/stylevariables.test.ts` fails on one that does not.

Decided by Claude, to confirm:

- `display: inline-flex`, `none` or `block` on a button keeps `!important` against a theme's `button { display: flex
  !important }` (Tiniri); `display: flex` on a button needs none (the theme gives the same), a div none.
- The kept ones resting on what SilverBullet sets inline were not each probed again in its source: the sb-slot's
  `display: contents` (Assets' and Layout's syntax-shown hide), the native iframe hidden, the side panel's media.

### Step 4: @layer, measured

Rules of each style page (`/home/svc-dev/sw-runs/theming/scripts/measure.mjs`, 2026-12-09), and how many a layer
would put under SilverBullet's own unlayered rules:

| Page | Rules | On SilverBullet's elements | On its elements marked by ours | Subject a bare element |
| --- | --- | --- | --- | --- |
| Table | 824 | 62 | 37 | 89 |
| Database | 838 | 8 | 2 | 66 |
| Assets | 387 | 0 | 0 | 32 |
| Layout | 333 | 0 | 0 | 38 |
| Toolbar | 293 | 2 | 0 | 25 |
| Tags | 223 | 1 | 0 | 16 |
| Chart | 175 | 1 | 0 | 29 |
| XLSX | 30 | 0 | 0 | 5 |
| DOCX | 22 | 0 | 0 | 1 |
| PDF | 6 | 0 | 0 | 2 |
| Icons | 33 | 0 | 0 | 2 |

Decision (decided by Claude, to confirm): **no layer**; the variables and `:where()` instead. Any unlayered rule beats
a layered one whatever its weight, and SilverBullet's main.css is unlayered with generic rules (`button, input, select,
textarea { font-family }`, `thead tr`, `tbody tr:nth-of-type(even)`, many `#sb-main .cm-editor …`): layered, the
table's 99 rules on SilverBullet's elements and every rule on a bare element would lose to them, and the conditional
formats could not keep a cell's look against a user's unlayered rule (requirement 3).

### Step 5: conditional formatting

- Silverware Table: a formatted cell's fill, text color, bar, icon, bold and italic (marks `swt-cf-bold`,
  `swt-cf-italic`, each set only where the format sets it) are of two ids' weight, a fill also clear of a tint drawn
  as an image (review, 2026-12-09) (`:is(#sb-main, html)` and
  `:not(#swt-none)`), so an ordinary rule of a theme or a user (one id, as SilverBullet's) on cells, a row's hover or
  stripes leaves it as its rule says. Before, its text color was `(1,3,1)` and lost to a striped row's rule
  `#sb-main .cm-editor .sb-table-widget tbody tr:nth-of-type(even) td` `(1,3,4)`. A rule meant for the formatted cells
  wins by `!important`; their colors are the palette's variables, now on `:where(:root)` so a user's win (decided by
  Claude, to confirm: the deliberate way is `!important` or the palette).
- Scenario: silverware-table/ui-tests/conditions.spec.ts, "a theme's rules on cells, a row's hover and stripes leave a
  formatted cell as its rule says; a rule meant for it wins": failed with the style page of before (the striped row's
  text color), passes with the fix, 10 of 10 on the playground and on SilverBullet.
- Silverware Database: no conditional formatting is built yet (docs/silverware-database-conditional-formatting.md,
  "Nothing of it is built yet"); when it is, its marks take the same weight.

### Step 6: Styling sections

Every library page has `## Styling` (written from one script, `/home/svc-dev/sw-runs/theming/scripts/styling-docs.py`):
the plugin's variables it reads (with SilverBullet's variable each defaults to), its other public variables, its state
attributes, "classes are internal and may change", one example; Silverware Core's lists the shared `--sw-*` and
`data-silverware-over-window`, `data-silverware-side-panel` (internal since step 8). Silverware Table's *Your own theme* points to it, its 23
variables unchanged and its palette added. The database's widths example moved into the section's.

### Step 7: tests

- `shared/stylevariables.test.ts` (in `verify`): reads wrapped, no public variable declared but under `:where()`, each
  page's Styling section there and listing what its style page reads (and only that), every `!important` said why.
- `cross-plugin/ui-tests/theming.spec.ts` (SilverBullet only): for each plugin a `space-style` block on a page under
  `Library/` (sorting before ours) sets its variables on `:root`, and its parts show them, no `!important`; the plugin's
  own over the shared ones; a built-in table theme's variable set anew on its own selector.

### Step 8 (T2): !important in place of two ids' weight, fewer public attributes

The user's decisions (2026-12-10), replacing parts of steps 3, 5 and 6 above:

- **No two ids' weight.** Every `:not(#swX-none)` is gone (200 in rules: table 89, layout 72, assets XLSX 14,
  assets 12, database 7, chart 4, assets PDF 2). A declaration that must win over SilverBullet's rules or a theme's is
  `!important`, its value read from the styling variables, so a theme changes it by a variable; where an ordinary
  selector wins already it is plain; never on a property our code sets inline. The reason is said once for a run of
  rules one after another. Which declarations: those `!important` before step 3 where step 3 had put the trick (by
  the rule's selector, 4be2b1fb~1); where the trick was older (Layout's grid cells, Assets XLSX's sheet) those another
  rule (SilverBullet's 3.0.0 main.css, Tiniri's, our pages') sets on the same element with at least its weight; the
  conditional formats' declarations all.
- `!important` declarations now (comments left out): table 72, layout 104, assets 25, assets XLSX 16, toolbar 10,
  assets PDF 5, database 2, chart 1, the rest 0 (before: table 20, assets 15, toolbar 10, layout 2). *Since
  (2026-12-11):* table 74, assets XLSX 17, toolbar 11, the others as above (counted the same way, comments left out).
- Assets XLSX: a cell's weight, fill, right and bottom borders and indent are inline variables
  (`--swa-xlsx-cell-weight`, `-fill`, `-border-right`, `-border-bottom`, `-indent`) read by the sheet's `!important`
  rules, so the sheet wins over SilverBullet's table rules (its first column's 600 among them, in a preview without
  row numbers) and a cell's own look still wins over the sheet. A preview kept in the space carries its form
  (`data-swa-xlsx-form="2"`): one kept before, its looks inline, is drawn anew from the workbook.
- Silverware Layout's text cursor over a link shown as markdown is `!important` of a class's weight (`:where()`), so
  a table's drag cursor (`!important` on any element) stays over it.
- Conditional formatting (step 5): a format's fill, text color, bold, italic, bar and icon are `!important`; a
  deliberate change is by the palette's variables alone (the scenario sets `--swt-cf-red-fill` on the root).
- Fixed on the way: Silverware Assets' missing file's `display` was of two ids' weight, so the full view's and
  Layout's width rules on it never applied; only its `display` is `!important` now.
- **Public attributes** (step 6) cut to those a variable cannot replace, which tables or files a rule is for:
  `data-swt-theme`, `data-swt-stripes`, `data-swa-type`, `data-swa-view`. No longer documented (still in the DOM,
  internal): `data-swd-item-color` (the palette's variables), `data-swl-border` (`--swl-line`), `data-swb-running`,
  `data-silverware-over-window`, `data-silverware-side-panel` (states). Silverware Table's `--swt-invalid`,
  `--swt-line`, `--swt-excel-ok`, `--swt-excel-error` were read but not listed: listed now.
- Guards (shared/stylevariables.test.ts): a selector's ids SilverBullet's elements' alone (no made-up id in any form);
  every variable of a plugin's prefix that its style page reads and neither the page (but as a default under the
  root's or a theme's `:where()`) nor the code sets is listed in its *Styling*.
- The record of runs, the review and the decisions to confirm: docs/silverware-core-work.md, *T2*.

### Review and runs

Reviewed by a fresh subagent given the diff, its findings fixed and reviewed again twice; the runs, the decisions to
confirm and the changelog lines drafted are in docs/silverware-core-work.md, *Theming: CSS variables as the styling
API*.
