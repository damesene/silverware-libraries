# Silverware Icons: plan

Status: reference

A plugin of its own, **Silverware Icons** (`silverware-icons/`, prefix `swi-`,
API `silverware.icons`): sets of icons other plugins show and offer to pick
from, the user's icon beside an action or an item in the colors of the page
(monochrome), not only an emoji. Asked by the user on 2026-11-10: emoji are
fine, but their colors often do not fit; the icons must be usable outside the
toolbar, and a set must be easy to add or replace.

## Decided (with the user, 2026-11-10)

1. **A plugin of its own**, not a part of the toolbar: Silverware Toolbar and
   Silverware Database use it (later others), none of them needing it
   installed (see *Without Silverware Icons*).
2. **Sets are data, files of their own**, beside the bundle:
   `silverware-icons-lucide.js`, `silverware-icons-emoji-search.js`; the plugin's code
   knows no set by name, a manifest the build writes lists them (*The sets*).
3. **Lucide** is the first set of icons (ISC; 24×24, stroke 2, round caps and
   joins, `currentColor`: the grammar the plugins' own icons are drawn in,
   silverware-toolbar/src/icons.ts).
4. **An icon of a set of icons is written `<set>:<name>`** wherever a plugin
   keeps one: `icon = "lucide:house"` in CONFIG, `icon: lucide:house` in a
   page's frontmatter. Plain text, read by Lua and queries. **An emoji is
   written as itself** (`icon = "🏠"`), as now: a set of characters' value is
   its character, so nothing written today changes and no emoji has the form
   of a reference.
5. **Emoji move into Silverware Icons**, as its set `emoji` (the data
   scripts/emoji.mjs makes now, the picker of shared/emoji.ts): one copy of
   their data instead of one per plugin, one picker, one list of the last used.
   A breaking change (see *What changes for a space*).
6. **Picking**: one picker, a tab per set (*Icons*, *Emoji*), opened on the
   tab used last; a search within the tab; the set's groups as a filter.
   Typing a character into a field stays.
7. **A set's groups as a filter, its look by how many there are**: up to
   `ROW_GROUPS` (10) a row of icons over the search, as the emoji picker has
   them now (emoji: 9 groups); more, a dropdown of their names beside the
   search (Lucide: 43 categories). A rule of the picker, not a choice of a set:
   no set is an exception anywhere. All of a set's groups are offered; none is
   picked by hand.
8. **Replacing a set is prepared for, not built**: a reference names its set,
   so a set gone shows its references as missing (never rewritten). Lucide's
   own renames are followed (its aliases); a set taking another's names
   (`replaces`) can be added when it is needed, the written form allowing it.

## The plugin

```
silverware-icons/
  silverware-icons.md          library page: what it is, the sets, a set of your own; `files:` the pages and files below
  silverware-icons-api.md      `-- priority: 50`: silverware.icons (defineSets; the JS API offered through Silverware Core's services)
  silverware-icons-style.md    the picker's CSS (swi-), the icon box (`swi-icon`), the stand-in (`swi-missing`)
                               (no init page: nothing to set and nothing to start, the API page imports the JS)
  silverware-icons.js          the bundle: the manifest, registry, drawing, picker
  silverware-icons-lucide.js           a set's icons: names, nodes, aliases (what drawing needs)
  silverware-icons-lucide-search.js    its keywords and groups (what the picker needs)
  silverware-icons-emoji-search.js     emoji (moved from the toolbar's and the database's; a character needs no drawing data)
  src/
    index.ts                   the API object, one per module (js.importFromSpace gives the same module on each load of Space Lua)
    manifest.ts                the built-in sets and their files (written by scripts/icons/index.mjs)
    set.ts                     the shape of a set and its checks (built-in and the user's alike)
    registry.ts                the manifest's sets and the user's, loaded as first needed; a reference resolved (aliases)
    draw.ts                    an icon's markup
    element.ts                 `<swi-icon>`, an icon of a set drawing itself as it comes into a page
    picker.tsx                 the picker (Preact, moved from shared/emoji.ts, over sets)
```

### The sets

- **The manifest** (written by the build into the bundle, as data): each
  built-in set's `name`, `label` (its tab), `kind`, `license` and its files.
  So the tabs and `text()` know every set before any file is loaded; adding a
  set is its data script and its entry in the build's list, nothing in `src/`.
- **A set's data**, split by who needs it:
  - for drawing (loaded as an icon of the set is first drawn): `icons` by
    name, each `nodes` (kind svg) or `text` (kind text), `aliases`;
  - for picking (loaded as its tab first opens): each icon's `label`,
    `keywords`, `groups`, and the set's `groups` (`id`, `label`, `icon`: a
    value of this set).
  Rendering one favourite at every start of SilverBullet then loads no search
  data. Emoji are one file: a character needs no drawing data, so their file
  is the picker's alone.
- **SVG icons are drawn from nodes**, Lucide's own `icon-nodes.json` form
  (`[tag, attrs]`, 24×24, stroke and fill as the set's defaults), as markup the
  plugin writes: the elements (`path`, `circle`, `rect`, `line`, `polyline`,
  `polygon`, `ellipse`) and attributes (geometry, `fill`, `stroke*`,
  `transform`, `opacity`) allowed listed, values escaped; `style`, `href` and
  `on*` never. Not as a protection from a user's set (`defineSets` already runs
  the user's JS), but so a set of any source (a converted font, a copy from a
  site) cannot break the page it is drawn in, and every set is drawn alike.
  Labels and names go in as text only.
- **Checked as the plugins check definitions** (`set.ts`): a set that is wrong
  refused whole, said in a notification naming it; an icon that is wrong left
  out, said once.
- **The user's sets**: `silverware.icons.defineSets(js.importFromSpace(…))` in
  Space Lua, as `defineFormats` / `defineActions`: replaced as Space Lua loads
  again; a built-in set's name replaced in place. One file (drawing and
  picking data together): the split is for the built-in sets' size.

### The API other plugins get

The plugins draw icons as markup (`innerHTML`: the toolbar's `Action.icon` in
core/bar.ts, core/popup.ts, modules/gestures.ts, settings/dialog.ts; its own
icons through `ownIconHtml` in core/favorites.ts and core/controller.ts;
snippets' `swb-glyph`) and as elements (the database's `itemIcon` in
core/look.ts, views/icons.ts `ownIcon`/`propertyIcon`). So the API gives
markup, which an element takes too:

```ts
type Icons = {
  // Its markup now, in `<base>-icon` (sized 1em, on the line): an emoji as text; a set's icon its SVG where its set
  // is loaded, else a placeholder `<swi-icon class="swi-icon" data-swi-icon="lucide:house">` of the same size, which
  // draws itself once the set is in (below); a reference no set has: a stand-in, its title why
  markup(value: string, base: string): string;
  // As text (a tooltip, a screen reader, a native <option>): an emoji itself, an icon its label (before its set's
  // picking data is loaded: its name)
  text(value: string): string;
  // The picker in `into` (the caller's panel); `picked(value)` told the value as written (an emoji's character,
  // `set:name`); `sets`: its tabs (none: all; the toolbar's Emoji action: ["emoji"], it writes into the page);
  // `shown` once its data is in (the caller places its panel again); `searchIcon` the caller's; gives a close
  pick(into: HTMLElement, options: { sets?: readonly string[]; picked(value: string): void; shown?(): void; searchIcon?: string }): () => void;
};
```

- **Placeholders draw themselves** (step R1b, 2026-12-10; before it a pass over
  the document as a set loaded and a MutationObserver of the body ended 1 s
  after the last load, which missed markup kept out of the page longer: a
  database's view drawn as the page loaded, shown on a scroll seconds later,
  the user's bug): an icon of a set is an element of Silverware Icons' own,
  `<swi-icon>` (src/element.ts), defined once per window; as it comes into a
  page (a document's or a shadow root's) it is drawn where its set is in, and
  the icons in a page are drawn anew as a set comes in. So markup may be kept
  and put in any time after (`ICONS` 1.1), and a plugin writes markup and knows
  nothing of loading. The class is a shell calling the drawing of the bundle
  evaluated last (kept on the window by a key of its own), as
  `customElements.define` cannot be done again.
- **How a plugin gets it**: offered through Silverware Core's services as the
  module is evaluated (shared/icons.tsx `ICONS`, src/host/silverbullet/index.ts), taken by a
  plugin as it starts (`startWith`: Silverware Database's `Own`'s `icons`,
  Silverware Toolbar's `init` argument), as Silverware Chart takes Silverware
  Table's (its src/host.ts). JS functions and plain
  objects through Lua come back the same (verified for the table's API); an
  object whose methods JS calls is checked in step 2.
- **`shared/icons.tsx`** holds the type, the service's key (`ICONS`, its
  version, which Silverware Core's services match: a plugin and Silverware
  Icons are updated apart) and `iconsOf(given)`: the API taken from the
  services, else the stand-in below; `isReference(value)` (pure, by its
  form: `^[a-z][a-z0-9-]*:[a-z0-9][a-z0-9-]*$`) is shared/iconref.ts'. A
  plugin calls `iconsOf(…)` once and uses what it gets; nothing in a plugin
  asks whether Silverware Icons is installed. The consumers' isolation tests
  refuse any other plugin's code (silverware-toolbar/src/isolation.test.ts:
  any `silverware-<other>/` import; the database's: nothing outside src/ but
  shared/), so `silverware-icons/src` among it.
- **The plugins' own rules for a value stay theirs**, each also taking a
  reference whole: the toolbar's `iconOf` (any text of up to MAX_ICON
  graphemes: "H1", "✎"; a reference one), the database's `validateIcon` (one
  grapheme, in its pure domain, run as the store reads frontmatter; a
  reference too). Neither asks whether a set is loaded or installed, so no
  value read is ever dropped for it.
- **Where the database gets it**: the binding (host/silverbullet) hands
  `Icons` to the core with the platform (a field `icons` of shared/platform.ts
  `UserInterface`, its stand-in in the memory platform and the playground), so
  core/look.ts, views/icons.ts and the properties' dialog draw and pick
  through it.

### Without Silverware Icons

`iconsOf(undefined)`, written once in shared/icons.tsx:
- `markup`: an emoji (any text) as text: what a space shows now still shows;
  a reference a stand-in (a dotted box), its title *Needs Silverware Icons*.
- `pick`: the picker's place says *Emoji and icons need Silverware Icons*, with
  where to install it from (its entry in REPO.md).
- `text`: the text itself, a reference its name (`house`).

Typing a character into a field works without it. The consumers' library
pages say what needs Silverware Icons.

Done in step 4: shared/icons.tsx (`referenceOf`, `isReference`, `ICONS_VERSION`,
`Icons`, `PickOptions`, `iconsOf` and the stand-in, `escapeMarkup`, which
Silverware Icons' drawing uses too), shared/icons.css (the `<base>-icon` box and
`<base>-icon-missing`, written by scripts/sharedstyles.mjs into the style pages
of the plugins as they move onto it, `shared-icons` marks). The stand-in's
note is styled in place: without Silverware Icons none of its CSS is there.

*Since:* Steps 5 and 6 below handed the API over through the init pages' Lua
(`silverware.icons.api`, a bridge); it is offered through Silverware Core's
services now (`ICONS`, *How a plugin gets it* above), no Lua handing it over and
no bridge; `ICONS_VERSION` is the key's version.

Done in step 5 (Silverware Toolbar): the init page hands `icons =
silverware.icons and silverware.icons.api` over (bridge.ts `icons`), index.ts
makes `iconsOf(bridge.icons)` once and gives it to the modules (`ModuleHost.icons`),
the controller (the bar's `ownIcon`, a slot's `withOwnLook`) and the settings
dialog (`SettingsContext.icons`); an own icon is drawn as markup in
`swb-own-icon` (OWN_ICON) everywhere, a snippet's too (`swb-glyph` gone);
*Choose…* by the icon's field opens the picker in a box under its line (Esc or
Choose… again closes it, the dialog stays); the Emoji action opens it with
`sets: ["emoji"]`. Seen in the playground: an icon of a favourite is a blank
box for the moment its set loads the first time (356 kB unpacked from the dev
server), then drawn. The picker's rules are scoped under `.swi-picker`: the
toolbar's dialog sets `button { font: inherit }`, which shrank the emoji.

Done in step 6 (Silverware Database): `UserInterface.icons` (shared/platform.ts),
which the binding fills from its bridge (`iconsOf(bridge.icons)`, the init page
handing `silverware.icons.api` over); `ModuleHost.icons` for the pickers;
`ItemLooks.ownIcon(value, className)` beside `icon(item)`, so a view and a
module draw a property's own icon as an item's (core/look.ts `ownIconElement`,
`swd-own-icon`); `validateIcon` takes a reference by its form (shared/iconref.ts,
pure, which the domain may import: its isolation test allows it); the peek's
and the properties dialog's pickers `iconChoice` (views/popover.tsx) over
`Icons.pick`, every set. shared/emoji.ts, shared/emoji.css, both plugins' emoji
files and the build's emoji loop gone.

## The picker

- Its markup and CSS are Silverware Icons' (`swi-*`, its style page), one look
  wherever it opens; the caller's panel sets its colors and size through CSS
  variables on `into` (the toolbar's panel, the database's popover). The
  `shared-emoji` template of scripts/sharedstyles.mjs and its blocks in the
  toolbar's and the database's style pages go. What stays shared is the icon
  box and the stand-in (`<base>-icon`, a template written into each consumer's
  style page, as the menu's).
- A tab per set (its `label`), in the sets' order, the one used last open (localStorage
  `silverware.icons.lastSet`, per browser, a convenience); `sets` narrows
  them (one: no tabs).
- The search (shared/search.ts `findByWords`: labels, keywords, groups'
  labels), arrows and Enter, as the emoji picker has them.
- Groups: a row of icons (up to ROW_GROUPS) or a dropdown (more), *All* first.
  In *All* Lucide's icons are one grid by name (an icon in several categories
  shown once); emoji keep Unicode's order in their groups as now.
- The last used, of every set, first: localStorage `silverware.icons.recent`;
  the two lists of now, `silverware.toolbar.recentEmoji` (toolbar
  modules/emoji.ts) and `silverware.database.recentEmoji` (database
  views/popover.tsx), read into it once (the toolbar's first, then the
  database's not in it yet) and removed.
- A set's picking data loaded as its tab first opens (an SVG set's drawing
  data with it: its grid is drawn at once); its place shown meanwhile, `shown`
  called once it is in.
- Lucide's *All*, its 2046 icons, drawn in about 106 ms in the playground
  (Chrome on a laptop, 2026-11-10), the emoji picker's order of cost: no
  windowing of the grid. *Since (2026-12-07):* a virtual scroll, only the rows
  in view drawn (step 10 (k), docs/archive/silverware-icons-picker-speed.md).
- Done in step 3: silverware-icons/src/picker.ts, its CSS in the style page,
  `api.pick`; playground/icons.html (the picker in a panel, the icon picked
  drawn as the plugins draw it) and silverware-icons/ui-tests/ (the picker on
  the playground, `@playground`; the API from Space Lua against
  SilverBullet). shared/emoji.ts stays until the toolbar and the database
  move off it (steps 5, 6).

## Data

- **Lucide** from `lucide-static` (devDependency, ISC; 1.71.0 the latest on
  2026-11-10): `icon-nodes.json` (2046 icons, 847 kB as published, 105 kB
  gzipped) and `tags.json` (the keywords; 358 kB as compact JSON). **Its
  categories and aliases are in no npm package** (checked 2026-11-10: not in
  lucide-static, lucide or `@lucide/lab`): they are in Lucide's repository,
  `icons/<name>.json` (`categories`, `aliases`: `{ name, deprecated, … }`) and
  `categories/<id>.json` (`title`, `icon`; 43 of them; an icon's category
  `$extends:<icon>` is that icon's categories, followed by the script; a
  category's icon is not always of that category). A script
  (`scripts/icons/lucide-meta.mjs`) reads them at the tag of the version
  installed and writes `scripts/icons/lucide-meta.json`, committed; the build
  reads it, so building and `check-build` need no network. Run again with each
  update of lucide-static; the build fails where an icon has no entry there or
  an entry names no icon (as scripts/emoji.mjs fails on a group's icon).
- **Emoji** from emojibase-data as now (scripts/emoji.mjs moved to
  scripts/icons/emoji.mjs, its output in the set's shape).
- The files minified (a path's node its `d` alone, the most of them) and
  checked by check-build as the emoji file is now (scripts/build.mjs,
  `iconFiles`; the manifest `silverware-icons/src/manifest.ts` with them).
- **Sizes** (measured 2026-11-10, Lucide 1.71.0): `silverware-icons-lucide.js`
  356 kB (92 kB gzipped), what a start pays for once where a favourite has an
  icon of it (the browser's cache after); `silverware-icons-lucide-search.js`
  370 kB (73 kB), as the picker's tab first opens;
  `silverware-icons-emoji-search.js` 141 kB (39 kB). Writing a path's node as
  its text saved 100 kB of the drawing file but 4 kB gzipped: smaller forms
  would not pay.

## The repository

- scripts/build.mjs (the library list, the set files written beside the
  bundle in place of the emoji loop), scripts/deploy.mjs (the library list),
  scripts/playground.mjs (the set files written at its start, in place of the
  emoji files), check-build.
- REPO.md: the entry; the toolbar's and the database's wording of "an emoji
  picker".
- `silverware-icons/ui-tests/` (a CI job of its own, by its folder:
  scripts/ui-test-groups.mjs); a playground page `/icons.html`.
- The UI tests that pick emoji (toolbar emoji.spec.ts, toolbar.spec.ts,
  touch.spec.ts, database database.spec.ts) need Silverware Icons deployed in
  the test space; a test of each consumer without it (the message).
- CLAUDE.md: the plugin's entry and layout; the toolbar's and the database's
  entries.

## What changes for a space

- **Silverware Toolbar** (its own icon of an item, of a snippet, of a gesture
  button's slot): a button *Choose…* by the field opens the picker; `iconOf`
  takes a reference whole; every icon a favourite has of its own goes through
  `markup` (`ownIconHtml`, the snippet's glyph). Its Emoji action opens the
  picker with `sets: ["emoji"]`.
- **Silverware Database** (an item's icon, a property's icon): the popover's
  and the properties' dialog's emoji picker (`emojiChoice`) is the Icons
  picker; `itemIcon`, `ownIcon` and `propertyIcon` draw through `markup`;
  `validateIcon` takes a reference (read in the store, store/pages/versions.ts,
  and checked in core.ts).
- **Breaking** (`feat(toolbar)!`, `feat(database)!`, and the announcement):
  without Silverware Icons installed, the toolbar's *Emoji* action and the
  database's icon pickers show the message instead of the picker. Values
  written (CONFIG, frontmatter) do not change. The files
  `silverware-toolbar-emoji.js` and `silverware-database-emoji.js` leave the
  library pages' `files:`; a space keeps them until deleted, unused.

## Steps

Each its commits, a review after each, docs (the library pages, CLAUDE.md,
this file) in step with the code, the local SilverBullet after each.

1. **The data**: scripts/icons/ (Lucide's meta, the sets' files split for
   drawing and picking, emoji moved in its shape), the manifest, the sizes
   measured, check-build.
2. **The plugin**: set.ts, registry.ts (aliases), draw.ts (placeholders
   filled), the API page and the init page, `defineSets`, the build, deploy
   and playground lists, REPO.md; unit tests; checked in the local
   SilverBullet that `silverware.icons.api` reaches another plugin's init page
   as the same object, its methods called synchronously, and what the
   observer costs.
3. **The picker**: shared/emoji.ts over sets into silverware-icons/src/picker.ts
   (tabs, groups' row or dropdown, the last used and the old keys read in),
   its CSS; `/icons.html` and its ui-tests/.
4. **shared/icons.tsx**: the type, `isReference`, `iconsOf` (its version) and
   the stand-in, the icon box's CSS template; its tests.
5. **Silverware Toolbar** onto it (`markup` for its own icons and snippets,
   the picker in the item's, the snippet's and the slot's panels, `iconOf`;
   the Emoji action), its emoji file and the shared-emoji CSS gone; its
   isolation test; its tests, UI tests on both targets, with and without
   Silverware Icons.
6. **Silverware Database** onto it (`Icons` through the platform, items' and
   properties' icons drawn and picked); the same.
7. The library pages, the announcement.

## Left as it is (the review of 2026-11-10)

- A toolbar's own icon of text that has a reference's form (`a:1`, lower
  case letters, a colon, letters or digits) is read as an icon of a set,
  drawn as a dotted box naming the set it lacks: three characters of that
  form are unlikely as an icon; said on the toolbar's library page.
- A set of characters without groups (a user's) shows its icons in one grid
  under *All*; icons of no group in a set that has groups under *Other*.

## To verify

- Verified in the local SilverBullet (step 2, 2026-11-10): the API page's
  `silverware.icons.api` called from Lua (`markup`, `text`), the set's file
  loaded beside the bundle (`import.meta.url`, as the emoji file), Lucide's
  aliases followed (`lucide:home`); (step 5) the object handed to the toolbar
  through its bridge and called from its JS synchronously (the Emoji action's
  picker drawn, 1898 emoji). Not measured: the observer's cost while a set
  loads. *Since:* the API is offered through Silverware Core's services, no
  longer `silverware.icons.api` nor a bridge; the observer gone with step R1b
  (`<swi-icon>` draws itself).
- Lucide's repository at the tag of 1.71.0 (seen on `main`, 2026-11-10:
  `icons/house.json` with `categories` and `aliases`, `categories/home.json`
  with `title` and `icon`).
- Which icons SilverBullet itself uses (Feather is thought; Lucide descends
  from it): only whether they look alike, nothing depends on it.
