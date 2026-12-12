# Silverware Core (plan, 2026-11-25)

Status: in progress

Built on branch `silverware-core`: steps 1 to 10, K, R1, R5 and V (and the
further steps in the runbook's *Progress*); the release left. The plugins' own
UI moves to Preact on top of it: docs/silverware-preact.md. **The work itself
(its order, each step's scope and what done means, its progress) is
docs/silverware-core-work.md**: start there.

## What it is

A library for the other plugins, nothing on its own (as Silverware Icons):
**one module per window that every plugin loads**, so what the plugins share
at run time has one instance. Every plugin `requires:` it (SilverBullet 3.0's
library dependencies) and refuses to start, saying why, where the installed
core is not one it works with.

`shared/` stays: code bundled into each plugin where no instance needs to be
shared (pure code, helpers). Silverware Core is for what needs one instance, or
one version for every plugin at once.

## Why

Today nothing is shared at run time (`shared/` is bundled into each plugin),
and what the plugins must agree on goes through side channels:

- **Marks in the DOM**, each watched by a MutationObserver of each plugin
  that reads it (`shared/watchmark.ts`): `data-silverware-over-window` (a full
  screen, a sheet, a peek: the toolbar stands back, Silverware Layout's CSS
  leaves the element's width alone), `data-silverware-side-panel` (Silverware
  Layout moves its text), `data-silverware-takes-files`, the editor's
  companion (`COMPANION_ATTRIBUTE`), SilverBullet's widget menu taken off
  (shared/silverbullet/widgetmenu.ts: every bundle watches the document for
  the same attribute).
- **CSS variables on the root**: the layers (`--sw-layer-*`, set by each of 7
  plugins as it starts, `applyLayers`), the room a docked bar takes
  (`--sw-room-*`), the content's zoom (`--sw-content-scale`).
- **APIs handed through Lua**: `silverware.icons.api`, `silverware.editor.api`,
  `silverware.assets.api`, `silverware.layout.api`, `silverware.table.tables`,
  each with its bridge in a Lua page, ordered by the pages' priorities.
- **Each plugin's own copy of what should be one**: a dialog opened over
  another plugin's dialog (Silverware Assets' upload dialog over a database's
  peek, Silverware Icons' picker over a settings dialog) fights it for Tab,
  Esc and where the focus goes back, as each plugin's `Dialogs`
  (shared/dialog.ts) knows its own alone; two side panels lie over each other
  at the right (src/ui/sidepanelmark.ts: "Several may be open at once"); the peek
  keeps a hand-written list of elements a press on which does not close it
  (`NOT_BESIDE` in modules/peek/panel.tsx), other plugins' among them; menus
  are placed and closed by shared/popupmenu.ts (Silverware Assets, Layout;
  gone in step 7, their menus the core's), by
  their callers (Silverware Table, Database, Chart, drawing shared/menu.ts),
  or by a code of their own (Silverware Toolbar's popup).
- **Registries one per bundle where the user expects one**: a function defined
  by `silverware.table.defineFunctions` is `#NAME?` in a database's formulas
  (docs/archive/silverware-database-formulas.md, *Later*), as each bundle has its own
  registry (shared/formulas/registry.ts).
- **SilverBullet's API handed over by every plugin's Lua**: 8 to 19 functions
  each (`posAtDOM` and `listCommands` by several), the events
  (`editor:pageLoaded` by 4 plugins, `page:index` by 3) listened to apiece; a
  change of SilverBullet's API is met in each.

All of it works; it is protocol over side channels, untyped, ordered by Lua.

## Probes (2026-11-25, SilverBullet 3.0.0 and edge, Chromium)

Run in a scratch space with plugins of a probe's own (no plugin of the
repository changed).

1. **One instance.** `js.importFromSpace` is a plain `import()` of
   `<base>/.fs/<path>` with no cache-buster (client/space_lua/stdlib/js.ts), and
   a browser keeps one module per URL: three plugins' bundles importing
   `./core.js` (one from another folder, `../probe/core.js`; one by `import()`;
   Lua itself by `js.importFromSpace`) got the same module, evaluated once.
2. **Space Lua loaded again** (System: Reload) evaluates no module again: the
   core's state, and each plugin's module state, survive it. A changed file is
   loaded only by a reload of the browser (as plugins' bundles today).
3. **A missing core**: imported statically, the plugin's whole script fails,
   told in the console alone (nothing the user sees), the other plugins
   unharmed; imported by `import()`, the failure is caught; in Lua,
   `pcall(js.importFromSpace, …)` catches it, and Lua reads the module's
   exports (its version) as they are.
4. **Installed by `requires:`** (Library: Install of a plugin requiring
   `./core.md`): the core is installed with it, its files beside the plugin's.
   **Library: Update of the plugin alone leaves the core as it was** (as
   SilverBullet documents: requirements already installed are not updated);
   a version check in the plugin refused it ("needs core 2.x, has 1.0").
   **Library: Update All** updated the core too. A requirement missing is
   installed by an update (SilverBullet's `updateLibrary` calls
   `installMissingRequirements`): a user updating a plugin to its first
   release needing the core gets the core with it.
5. **Offline** (emulated phone, network off): SilverBullet 3.0 keeps pages
   offline, and other files (a bundle is one) only with
   `config.set("sync.documents", true)`. Without it **no Silverware plugin
   starts offline today**, core or not (the service worker answers 404); with
   it the plugin and the shared core start offline and survive System: Reload.

Not probed: Safari (not a target until a user reports a problem); an install
from GitHub itself, and a `requires:` entry going up a folder
(`../silverware-core/silverware-core.md`; SilverBullet's
client/workbench/libraries/library_requires.ts resolves `..` within the
repository): both checked with the first release's install, step 1's
definition of done.

## Shape

- Folder `silverware-core/`, library page `silverware-core.md` (user docs: what
  it is, that the other plugins need it, what to do where one says so),
  `-api.md`, `-init.md` where it needs one, `-style.md`, the built
  `silverware-core.js`, `CHANGELOG.md`, `src/`, `ui-tests/`, `CLAUDE.md`.
  Prefix `swk-`; Space Lua API under `silverware.core`, and
  `silverware.formulas` (*API changes* P1).
- Like every plugin: its version and changelog (scripts/versions.mjs), its
  isolation test, deployed by `npm run deploy`, listed in REPO.md, in the
  build's, the playground's and the UI test servers' lists.
- The repository's rules change with step 1 (root CLAUDE.md: "a plugin needs
  no other installed" and "nothing is shared at run time" no longer hold; the
  plugins' table, the prefix, the commit scope `core`).

### Loading and the version gate

- **The core's version is its API's version**: a plugin works with a core of
  the same major and at least the minor it was built against. Within a major
  the core only adds; a change that breaks a plugin is a new major, released
  with every plugin. No second number: the gate reads the library's version,
  exported by the bundle (`VERSION`, checked against the library page by
  scripts/versions.mjs).
- **The core's API page runs first of ours** (`-- priority: 60`; the plugins'
  API pages are at 50, their init pages at 0 or below): it hands
  SilverBullet's API to the core (*Services* B) and defines `silverware.core`
  and `silverware.formulas`.
- **The gate is in each plugin's API page, before its `importFromSpace`**
  (every API page imports its bundle, e.g. silverware-table-api.md:77):
  `pcall(js.importFromSpace, "Library/damesene/silverware-core.js")`, its
  `VERSION` against the plugin's need. Missing or not matching: one
  notification ("Silverware Table needs Silverware Core 2.1 or later (installed
  1.4): run Library: Update All, then reload the page": a core updated is
  loaded only by a reload, probe 2), the bundle not imported, the plugin's
  Space Lua API defined as stubs that tell the same, so a user's script calling
  it fails with that message, not on a nil; the init page sees the plugin
  refused (`silverware_internal.<name>.refused`) and does nothing. Matching:
  the bundle is imported and imports the core statically (loaded by then).
- The gate is one block of Lua, written into each API page by a script between
  marks with the plugin's need as a parameter (as scripts/sharedstyles.mjs
  writes the CSS blocks with each page's base), checked by check-build.
- **A plugin's need** is the core's version it is built against, in one place
  per plugin, read by the gate's block; check-build fails where the
  repository's core is older. Kept true by a test, not by memory: every export
  of the core's public modules carries `@since X.Y`, and the test fails where a
  plugin imports an export newer than its need (a need bumped by hand is
  forgotten; one set to the newest core refuses older cores for nothing).
- Each library page `requires:` `../silverware-core/silverware-core.md`.
- **Space Lua loaded again**: Lua pages run again, modules do not. The core
  takes SilverBullet's API again (the new functions replace the old), and every
  registration with the core is keyed by the plugin, a second one replacing
  the first, never added beside it.

### Build and tests

- The plugins' bundles take the core as external, written
  `./silverware-core.js`: esbuild's `external` with aliases for the core's
  module and for `preact`, `preact/hooks`, `preact/jsx-runtime` and
  `@preact/signals` (re-exported by the core); tsconfig `paths` alike, so tsc
  checks against the core's source.
- **Unit tests and the playground start the core without Lua**: a bridge of
  memory (the platform the playground fakes today) and `ready` given at once;
  vitest and scripts/playground.mjs (its 6 entries) resolve the core to its
  source.
- Types: plugins import the core's public module (`silverware-core/src/api.ts`),
  never its internals (each plugin's isolation test).
- The UI test servers deploy the core with the plugins (scripts/deploy.mjs
  lists it). UI tests of the gate: a plugin with no core, with an older core,
  says so, starts nothing, and its API's stubs say so.

## Where code goes: the core or shared/

One rule, checked by a test, so the line between the two does not blur:

- **Silverware Core**: what must be **one per window** (a registry every
  plugin reads, the overlay stack, a watcher of the document, a signal every
  plugin follows) or **one version for every plugin** (the formulas' engine,
  whose values are told by class).
- **shared/**: code bundled into each plugin. Pure, or with state that is
  **meant to be each plugin's own** (each bundle its copy on purpose), and
  then only listed.
- **The test** (shared/modulestate.test.ts, in `verify`): every file of
  shared/ read line by line; a declaration at the module's top level that holds
  mutable state fails it (`let` or `var`; a `const` made by `new Map`, `Set`,
  `WeakMap`, `WeakSet`, `MutationObserver`, or an array, not typed
  `ReadonlyMap`, `ReadonlySet` or `readonly …[]`; a class's `static` field
  not `readonly`), unless the test's list names it with why it is each
  plugin's own. Constants are typed readonly. Its blind spot, said where the
  rule is written: state made by a call (`const cache = makeCache()`), which a
  line cannot tell from a constant; a reviewer's to catch.

shared/ today (2026-11-25), by that rule:

- **To the core** (one per window): the formulas' registry and its parse
  cache (shared/formulas/registry.ts `custom`, `anew`; parser.ts `parsed`),
  with the engine (G); SilverBullet's widget menu's watcher
  (silverbullet/widgetmenu.ts `watched`, B); the menus' counter of ids
  (menu.ts `problemIds`) goes with the menus (C); the layers' variables, set on
  the root by each of 7 plugins (layers.ts `applyLayers`), set once by the
  core (C), `LAYERS` staying a constant.
- **Each plugin's own, listed**: the page writer's parts (pages/parts.ts
  `parts`, `partOf`: a plugin's parts are its own, no other plugin's types see
  them), the copy command's guard (clipboard.ts `copying`), caches of a
  bundle's own (intl.ts `numberFormats`, `dateFormats`; table/model.ts
  `madeFrom`).
- **Constants, typed readonly**: formulas/help.ts `BEFORE_OPERAND`,
  formulas/references.ts `VOLATILE`, safehtml.ts `DOCUMENT_ATTRIBUTES`,
  silverbullet/editorsample.ts `EM`, pages/parts.ts `BODY`, table/model.ts
  `NO_ATTRIBUTES`.

*Since (2026-12-11):* the formulas went to the core in step 3, the widget
menu's watcher in step 4, the layers' variables in step 7; the menus' counter
of ids stayed in shared/menu.tsx, listed as each plugin's own (its ids carry
the plugin's base). Today's list is shared/modulestate.test.ts's.

## SilverBullet kept apart

SilverBullet is the host, one of possible hosts: what knows it is a binding,
in one place per plugin and one in the core, never spread through them. The
core concentrates it: one binding of SilverBullet's API (B) instead of one
per plugin, so a host of another kind would need one binding and each
plugin's few own pieces.

- **What "knows SilverBullet" means**: its API and Lua (syscalls,
  `js.importFromSpace`, `posAtDOM`, events, Space Lua's reload), its DOM
  (`.sb-*` classes, its navigator, widget menu, modal and notifications), its
  index's names and its pages' places (`Library/`, `Library/Config`, the index
  queue). Markdown is not SilverBullet's (*Storage*); CodeMirror is the
  editor's, met by Silverware Editor and Layout as today.
- **The core's own layers**: `silverware-core/src/` holds what is host-free
  (the stack, the registry, signals, the formulas, the geometry's and the
  surfaces' interfaces) and `src/host/silverbullet/` the binding (the Lua
  bridge, events, SilverBullet's panels as geometry, its widget menu, the
  look's sample, the settled index). The core's public API names no
  SilverBullet concept; its isolation test keeps the layers, as Silverware
  Database's does (src/isolation.test.ts).
- **Each plugin**: `src/host/silverbullet/` its binding (Silverware Assets,
  Database, Layout and Table have one today; Chart, Toolbar, Tags, Icons,
  Editor and the viewers keep SilverBullet in their entry files, `index.ts`,
  `bridge.ts`, `dom.ts`, and Tags in `space/silverbullet.ts`, since step 4
  `host/silverbullet/space.ts`). The entry
  composes the binding with the rest and holds no SilverBullet code itself.
  Leaks today (2026-11-25), to move into bindings: the peek's `NOT_BESIDE` with
  SilverBullet's classes (Database, modules/peek/panel.tsx; since step 4 the
  binding's `ModuleHost.overPage`), the database's entry reading SilverBullet's
  line classes (src/index.ts `blockLine`: `sb-fenced-code-hide`; since step 4
  in its binding), the toolbar's commands module (modules/commands.ts; since step 4 its list read by its binding),
  the table's and toolbar's `dom.ts` (`sb-root`, `sb-viewport-tracked`; since step 4 each in its binding,
  told to its core as the host's page).
- **Two homes, one rule**: SilverBullet's knowledge that must be one per
  window (the bridge, events, watchers of its DOM, settings) is the core's
  binding; what each plugin reads for itself (following a link as SilverBullet
  does, its commands' keys, an image drawn) is shared/silverbullet/, read by
  the plugins' bindings.
- **shared/**: what knows SilverBullet is in shared/silverbullet/ only, imported
  by bindings only. Most of it moves into the core's binding with its service
  (navpanels, widgetmenu, editorsample, position), and so did
  shared/configpage.ts (`Library/Config`: the settings are the core's binding's,
  *Storage*; moved 2026-11-30); what stays (keptkeys, links, embedimage, commands, and platform.ts, left a
  file's URL and the names in a list SilverBullet gives) is read by the plugins' bindings.
- **The test** (scripts/hostisolation.test.ts, in `verify`): every plugin's and
  the core's src/ outside `host/`, entry files included, and shared/ outside
  shared/silverbullet/, read for SilverBullet's markers
  (imports of shared/silverbullet/ or of a `host/silverbullet/`; a string
  literal starting with `sb-` or holding `.sb-` or `#sb-`, so a class or an
  id given bare is caught as a selector is; `Library/`, `js.importFromSpace`,
  `posAtDOM`, its event names; a method's call `view.posAtDOM(…)` in a file
  importing `@codemirror/view` is CodeMirror's own, no hit: Silverware Editor's
  editor, step 5);
  each hit fails it unless the test's list names it, the list naming today's
  leaks with the step that moves each (docs/silverware-core-work.md) and empty
  at the end. Comments saying what SilverBullet does (the markdown read "as
  SilverBullet's parser does") are no hit: the test reads code, not comments.
  Nor is an entry's import of its own binding's one module (`src/index.ts` of
  `./host/silverbullet/index.ts`): that is the entry composing it (decided
  2026-11-30, step 4, as the leaks' own reasons say: "its binding imported by
  it").

## Storage

Markdown stays the format; nothing here changes what a space holds. What
changes is that every plugin reaches it through the abstraction that fits
what it works on, and none writes a page's text by itself.

### Two kinds of plugins, two abstractions

- **A plugin with a model of its own**: what the user works on is not text,
  only kept as text. A database's item is a record kept as a page with its
  frontmatter; a table is a model of cells kept as a markdown table. **A store
  with a contract** maps the model to markdown and back, with a store in
  memory beside the real one, both passing the contract's tests. Silverware
  Database (`DatabaseStore`, src/store/, src/store/contract.ts, its items
  opaque `ItemKey`s) and Silverware Table (its markdown store over the table
  model, src/store/, core/store.ts) are so today.
- **A plugin over the document**: what the user works on is the document's
  own syntax: a hashtag (Silverware Tags), a grid (Silverware Layout), an
  embed (Silverware Assets), a chart's block (Silverware Chart). There is no
  model kept as text; it is the text. **The document model** is the
  abstraction: the markdown reader (shared/markdown/: blocks, grids, embeds,
  tags, a block's lines) gives structure, and the page writer's parts
  (shared/pages/: `tags`, `grids`, `embeds`, `codeBlocks`, a plugin's own
  registered part) take planned changes. A store over these would only pass
  calls on. A plugin whose block holds a format of its own reads and writes it
  by a codec (Silverware Chart's formats: `read` and `write` between its model
  and the block's text), the block itself written by the `codeBlocks` part.

Silverware Toolbar is neither: it is an editing tool, changing the user's text
in the surface being edited, as the user would; so are a field's own edits
(`setText` in a grid's cell or the peek).

### Rules

- **Every write of a page's text goes through the page writer** (shared/pages/),
  never a range written by a plugin: the writer reads the page as it is, tells
  blocks written alike apart by their place, and leaves a page changed since it
  was read. **Kept by types, not by a comment**: `Platform`'s `Editor` and
  `Space` lose `replace` and `write` (done 2026-11-30: shared/platform.ts had
  them "for the page writer alone", and nothing kept it); those two go to a port of
  their own, `DocumentWriter`, which the binding hands to the page writer and
  to the editing tools alone (the toolbar's surfaces, an editor's field), so a
  plugin's domain or UI has nothing to write a range with, and tsc says so.
- **A plugin over the document works on structure, not on places in the
  text**: it reads through the reader and writes through a part's changes,
  never by offsets of its own.
- **The domain plans writes; the UI calls the domain.** No dialog or panel
  composes page changes itself.
- **Settings through `Platform.settings`** (shared/platform.ts: `get`, `save`),
  made by the core's binding (B); a plugin's settings that are tables (the toolbar's
  favourites), kept in its own block of the configuration page
  (the core's binding's configpage.ts), go through it too (a `save` of the plugin's own
  block). No plugin reads or writes `Library/Config` itself: where settings
  are kept is the host's.
- **The formulas** read through `TableSource` and `FormulaCells`
  (silverware-core/src/formulas/, moved from shared/formulas/ in step 3),
  never a store or a page: moving them into the core takes no knowledge of
  storage with them. The core holds no storage: its index (H) is the binding's
  reading of SilverBullet's index, handed to the stores through `Platform`'s
  `index` as today.

### Where the plugins are today (2026-11-25)

- **Silverware Chart** reads its block through its formats' codec, then writes
  the text it made by `replaceRange` of the block's offsets
  (src/core/controller.ts:203, src/modules/insert.ts:36): to be written by the
  `codeBlocks` part, as Silverware Database writes its block. Done (2026-11-30,
  step 4, unit 3: `rewrite`, `insert`).
- **Silverware Layout**'s `/grid` puts a grid in by `replaceRange` (src/index.ts,
  since step 4 src/host/silverbullet/index.ts, `runSlashCommand`): to go through the `grids` part. Done
  (2026-11-30, step 4, unit 3: `grids.insert`).
- **Silverware Tags** composes page changes in its UI (src/ui/chips.tsx,
  workspace.tsx) beside its modules: the UI to call its modules alone. Checked
  (2026-12-11): its UI writes nothing, it runs the modules' actions and plans
  (src/core/module.ts, plan.ts).
- **Silverware Database**'s conversion puts the database's block in after the
  converted lines by `editor.replace` (src/index.ts, since step 4
  src/host/silverbullet/index.ts, after `range.to`; since the `DocumentWriter`
  split by the host's writer from the binding): to go
  through the `codeBlocks` part (an insertion). Done (2026-11-30, step 4,
  unit 3: `codeBlocks.insert`).
- **Settings**: every plugin reads them through its bridge and writes its block
  of `Library/Config` through shared/configpage.ts; Silverware Database alone
  through `Platform.settings`. (Since step 4, 2026-11-30: every plugin through the
  core's host, configpage.ts in its binding.)
- Silverware Table and Assets keep to the rules already.

**The checks**: the `DocumentWriter` split (tsc) for what goes through
`Platform`; and scripts/pagewrites.test.ts (in `verify`) for the functions a
binding could hand on past it: SilverBullet's write functions (`replaceRange`,
`writePage`, `writeFile`, `CONFIG_PAGE`) named outside a binding, the page
writer and the listed editing tools fail it, today's places listed with the
step that moves each.

## Services

What goes into the core, each a service the plugins call in TypeScript.

### A. Runtime

- **Preact and `@preact/signals`**, re-exported: the plugins import them
  through the core, one copy per window. Pinned; a major of Preact is a major
  of the core. The core's components and a plugin's can be one tree (a
  plugin's content in the core's dialog is a vnode, not a DOM node).

### B. SilverBullet bridge and events

- **SilverBullet's API handed over once**, by the core's API page: the editor,
  space, index, UI and system functions the plugins take today one by one, as
  the `Platform` of shared/platform.ts (`editor`, `space`, `index`, `ui`,
  `settings`) and the few beyond it (`posAtDOM`, `listCommands`,
  `renderMarkdown`, `moveCursor`). A plugin's binding keeps what is its own
  (its settings' definitions, `config.define`; its commands; its widgets); a
  rename in SilverBullet is met in one place.
- **Events once**: the core's Lua listens to `editor:pageLoaded`,
  `editor:pageModified`, `page:index`, `page:deleted`,
  `mq:emptyQueue:indexQueue`, `system:ready`, and the plugins subscribe in JS.
  A plugin's Lua keeps only events that are its own (a slash command, a code
  widget, `editor:complete`).
- **SilverBullet's widget menu taken off** (widgetmenu.ts `keepFromWidgetMenu`):
  one watcher of the document, the plugins telling the core their widgets.

### C. Overlays

One stack of what is laid over the page and closed again, across plugins:

- **The stack**: what opens goes on top; Esc, Tab and the keys kept from
  SilverBullet go to the top one alone; a press beside the top one closes it,
  a press on another overlay of the stack is no press beside; the focus goes
  back to where it was in the one under it, another plugin's too.
- **Its layers**: the stack orders `sheet`, `sheetPanel`, `menu` and `dialog`
  of src/ui/layers.ts by their place in it (a menu opened from a dialog over
  it, a dialog from a menu over that). `lifted`, `overWindow`, `control` and
  `dragged` stay layers of their own: a widget over the window lies under the
  plugins' controls on purpose (its own toolbar over it, layers.ts). The core
  sets every `--sw-layer-*` variable once as it starts; `LAYERS` stays a
  constant the CSS and the stack read; no plugin calls `applyLayers`.
- **Dialogs** (from shared/dialog.ts): the same frame and classes by the
  plugin's base (`swt-dialog`, `swb-dialog`), so themes and users' styles keep
  working; `peek` (put aside, out of the stack meanwhile), `above` (now any
  plugin's), `dismiss`. **The frame's CSS becomes a template**
  (shared/dialog.css, written into each style page by scripts/sharedstyles.mjs
  with its `__base__`, as menu.css is): today 10 style pages style the frame
  by hand; one frame drawn by the core is styled once, its selectors as they
  are (no major), check-build keeping the copies equal. What a plugin's
  dialogs look like beyond the frame stays its page's.
- **Menus** (from shared/popupmenu.ts, which already places and closes
  Silverware Assets' and Layout's menus): open at an anchor, flipped at the
  window's edges, a sheet on a phone, submenus, one menu open across plugins,
  closed by a press beside or Esc. Entries stay data (`MenuEntry`, shared/menu.tsx,
  drawn by the core's `MenuView`, src/ui/menuview.tsx); `menuslots.ts` stays in shared/. Since step 7,
  unit 3, the core's (`overlays.menu`), shared/popupmenu.ts gone.
- **Side panels** (Silverware Assets' file panel, a database's peek): the frame
  at the right of the editor's area (the core's `page.editor.sheetArea()`,
  shared/sheetarea.ts), the whole view on a phone, its width dragged or keyed and
  kept by its kind, Esc (and a press beside, where the panel asks: the peek's). **A second panel goes on top of
  the first** (decided 2026-11-25), Esc or its back takes it off, the first as
  it was. One frame for both since step 7, unit 6 (the user's decision, a
  change of their look and their rendering baselines: docs/silverware-core-work.md,
  step 7), its CSS a template as the dialog's (shared/sidepanel.css).
- **Floating** (`overlays.float`): what a part lays over the page while it is its
  own (an editor's panel, the names offered under a field): `liftOut` and
  `floatPanel` (views/float.ts) with all they do (a mark where it came from,
  back into its place while CodeMirror takes the block out, closed as its
  holder leaves the page, the computed variables of its origin). Since step 7,
  unit 7, the core's alone (`overlays.float`, `overlays.liftOut`); Silverware
  Database's views/float.ts gives it the database's look, classes and mark.
- **The marks stay; their watchers go.** The overlay host writes
  `data-silverware-over-window` and `data-silverware-side-panel` on the
  elements as today: Silverware Layout's CSS selects them, `overWindowOf(node)`
  asks of an element (Silverware Chart, Table, Toolbar), and users' styles may
  select them. What changes: a plugin wanting to know whether something is
  open reads the core's signal instead of a MutationObserver
  (shared/watchmark.ts goes). `NOT_BESIDE` keeps the host's own elements
  only (its modal, notifications: the binding's `ModuleHost.overPage` since
  step 4; `dialog` elements).

- Built (2026-12-02, step 6, unit 5): the stack (silverware-core/src/ui/stack.ts, `overlays` in the API): `open`
  an element on top, its layer ordered by its place, Esc and Tab the top one's (Esc after what has the focus there),
  every key typed in one kept from the host, a press beside the top one closing it alone (one on an overlay under it
  is beside it; SilverBullet's modal box and notifications, a companion, a `dialog` element, what it keeps are not),
  the focus back as it opened; `setAside` for a dialog peeked under. The marks followed by two signals of the core
  for the window's life (`overWindow`, `sidePanel`), the layers' variables set as it is evaluated.

- Built (2026-12-02, step 6, units 6 to 10): dialogs (`Dialogs`), menus (`overlays.menu`, `opensMenu`), side
  panels (`overlays.openSidePanel`), what floats (`overlays.float`, `liftOut`; `useFloating` and `useKeptFocus` taken out in R5: the first into Silverware Database, its one user, the second used by none), drawn by
  the core in Preact (silverware-core/src/ui/), their frames' CSS templates (shared/dialog.css, shared/sidepanel.css);
  an overlay's `opener`, and the surface focused kept in an overlay opened from it (rule (d)).

### D. The page's geometry

- The view less SilverBullet's panels (shared/silverbullet/navpanels.ts,
  watched by Silverware Table, Layout and Toolbar apiece), the room a bar
  docked at an edge takes (room.ts), the content's zoom (contentscale.ts), the
  editor's area and the sheet's (editorarea.ts, sheetarea.ts). One watcher,
  signals read by every plugin; the CSS variables stay for CSS that reads them.
- Built (2026-11-30, step 5, unit 3): the core's `page` (src/page.ts), its
  SilverBullet side (navpanels.ts, editorarea.ts) in the core's binding. What
  is measured is measured when asked, a `changed` signal telling only that it
  may have changed; the panels' and the area's watchers run from their
  signal's first subscriber to its last. The room and the zoom are signals
  with setters, the variables written on the root as before and followed by
  one observer of its `style`, kept for the window's life. The
  variables' names and the pure helpers (`scaledPx`, `SheetArea`, `sheetRect`)
  stay in shared/.
- Every plugin on it (2026-11-30, step 5, unit 4): Table, Layout, Toolbar,
  Database, Assets and Assets PDF read `page`; shared/'s copies
  (silverbullet/navpanels.ts, silverbullet/editorarea.ts, room.ts' `setRoom`,
  contentscale.ts' `contentScaleOf` and `showContentScale`) removed.
- The window's scrolls, resizes and part seen (2026-12-11, item 257):
  `page.onScroll`, `page.onResize`, `page.onSeenChange` (src/viewevents.ts),
  one listener of each per window for every follower, from the first to the
  last; and the last press's kind (`presses`, src/presses.ts, the core's
  menu's before). Chart, Layout, Database, Table, Toolbar, shared/'s formula
  field and the core's own menu, dialog, side panel, float, keyboard and look
  follow them; no plugin listens to the window's scroll, resize or visual
  viewport itself (the inventory: docs/silverware-core-work.md, *257: the
  plugins' watchers on the core's*).

### E. Editing surfaces

- A field that edits markdown (a grid's cell, the peek's content) registers
  with the core, and so does a companion of an editor (Silverware Toolbar's
  bar, today `COMPANION_ATTRIBUTE`); Silverware Toolbar asks the core for the
  surface focused instead of finding it in the DOM (shared/editor.ts
  `surfaceOf`). Kept keys (keptkeys.ts) stay in shared/: pure once
  `listCommands` comes from the bridge.
- Built (2026-12-01, step 5, unit 5): the core's `surfaces` (src/surfaces.ts:
  `register`, `at`, `focused`, `markCompanion`, and `keeps`, what keeps the
  surface focused, which an editor's blur asks too), SilverBullet's page's
  editor and modal navigator in the core's binding (surfaces.ts there). The
  palette's rule needed one more step than planned: SilverBullet gives its
  editor the focus as the palette closes, before the command run there reads
  anything, so the core gives the field the focus back then (not where a
  press moved it).

### F. Services of the plugins to each other

Built in step 8 (2026-12-05, docs/silverware-core-work.md). The one way one
plugin's API reaches another of ours; internal between our plugins (the user's
decision, 2026-12-05): anyone's extension goes through each plugin's
`silverware.<plugin>.define…` functions of Space Lua instead
(docs/silverware-core-extensions.md).

- **A registry, `services`** (src/services.ts): `offer(key, api)` and
  `whenOffered(key, { by, required }, taken)`. A key is `{ name, version
  "major.minor", title }`; an offered API is a typed contract between our
  plugins, versioned, its key and types in shared/ (`ICONS`, `EDITOR`, `LAYOUT`, `ASSETS`,
  `TABLE`, `TOOLBAR`). A taker is given the API at once where it is offered,
  and again where it is offered anew (a Space Lua reload's offer replaces the
  first), only where the versions fit (the same major, the offer's minor at
  least the taker's).
- **Offers last for the window, takings for a load**: a module is never
  unloaded (probe 2), so an offer made as a bundle is evaluated stays; Space
  Lua's definitions are made anew each load, so the takings are cleared as the
  core's API page loads (`servicesLoading`) and every plugin takes again as it
  starts. Our plugins take through `startWith` (shared/services.ts): started
  once every service it wants was looked for, again where one comes later or
  anew.
- **Never silent**: a `required` service missing, or one whose version does not
  fit (either way), is told to the user once a load, after the last page of
  Space Lua (the core's block at -1000): who needs what, and what to do. An
  optional one missing is no problem (the stand-ins: `iconsOf`, `editorsOf`).
- **From JS alone**: our plugins import `services`; `silverware.core.services`,
  its Space Lua handle of step 8, was removed on 2026-12-05 (the registry is no
  public API).

### G. Formulas' registries

- **Custom functions and sources, one registry**: the formulas' engine
  (shared/formulas/) moves into the core, its registries with it, so a
  function defined once is every plugin's and meets one engine of one version.
- **Its two files**, so a user with only the toolbar loads none of its 6,300
  lines while the engine stays synchronous for those who use it:
  - **the core's main file** holds the definitions as given (the user's
    modules, data, not yet read) and their reset once per load; the core's
    API page defines `silverware.formulas.*` on it, loading nothing more;
  - **`silverware-core-formulas.js`** beside it holds the engine and reads the
    definitions as it loads and as they change; Silverware Table and Database
    import it statically (their gate passed, so it is there), the engine as
    synchronous as today; one URL, so one instance;
  - its public module (`silverware-core/src/formulas.ts`) is the second one
    the plugins may import, beside `api.ts` (the isolation tests).
- **The plugins take the formulas from the core alone**, never from
  shared/formulas: the engine tells its values by class (`FormulaError`,
  `TimeValue`, shared/formulas/values.ts; `instanceof` in custom.ts,
  criteria.ts, evaluate.ts), and a second copy's classes would not be told.
  shared/table (the model) has no classes and stays bundled in each plugin
  and in the formulas' file; the isolation tests forbid importing
  shared/formulas once it moved.
- **Definitions anew once per load**: the core's API page resets the
  formulas' definitions as Space Lua loads (`formulasAnew`, built in step 3), before the
  plugins' pages; a plugin's `resetDefinitions` (seven API pages call one) keeps
  resetting its own definitions (views, types, conditions) and no longer the
  formulas'. Since 2026-12-11 (the public-surface audit, M2) every plugin keeps one
  rule, shared/definitions.ts `LoadDefinitions`: those of before kept until the load
  gives them again or ends, each API page's block at -900 ending it
  (`definitionsDone`, the core's `formulasDone`).
- Conditional formatting's conditions join it when the database shares them
  (docs/silverware-database-conditional-formatting.md).

### H. The index

- **The settled index** (before step 9 Silverware Database's host/silverbullet/settledindex.ts:
  the last reading kept while SilverBullet's index queue is busy, changes told
  early and whole): moved into the core, read by Silverware Tags and Table too.
  Done (step 9, 2026-12-05): the core's host's `platform.index` is it
  (silverware-core/src/host/silverbullet/settledindex.ts); the host's
  `indexIdle` and `onIndexSettled` went with Database's copy; Tags' wait for its
  writes follows its whole changes, not a poll; Table follows the whole changes.

### I. The page's look

- The editor's look sampled once per load (shared/silverbullet/editorsample.ts,
  shared/editorlook.ts: before step 9 Silverware Database and Layout each
  rendered and read their sample) and kept as a signal, read again as a theme changes.
  Done (step 9, 2026-12-05): the core's host's `look` (src/look.ts, its
  SilverBullet side src/host/silverbullet/look.ts): the sample rendered once a
  load, the editor's own look and the text's read once and kept until the
  look may have changed (`onChanged`: the theme on the root, the page's
  styles, a resize; and as asked, by what tells the look apart, the
  text's computed font); Database, Layout and Chart follow it, the two files
  of shared/ gone.

### Weighed and left out

- **A write queue across plugins** (every page write through the core):
  `replanOpenPage` covers the open page, and no race between two plugins'
  writes is known. Taken up only if one is reproduced.
- **A queue for the configuration page's writes**: every plugin's settings go
  through `Platform.settings` (*Storage*), each its own block, made by one
  binding; nothing more is needed unless a race is reproduced.
- **Pure code** stays in shared/ and bundled: markdown and its parser
  (lezer), yaml, the page writer, the table model, elements, clipboard,
  shadow DOM helpers, keys, kept keys, menu slots, the formula field's
  helpers. No instance to share; each bundle takes only what it imports.
- **Silverware Icons and Silverware Editor stay plugins**, offering their APIs
  through the registry: optional, released on their own, the editor's
  CodeMirror (700 kB) a file of its own loaded on use. Merging them into the
  core is weighed again once the registry is in place.
- **No store of the plugins' state.** A plugin's module is never evaluated
  again on a reload of Space Lua (probe 2), so its own state lives in its
  module (the database's `keptParts`, its places' UI: docs/silverware-preact.md).
  The core holds only state that is the plugins' together.
- **Undo** stays each plugin's.

## API changes

Weighed for what they bring; each changes only with the step that needs it.

### Public

- **P1. `silverware.formulas`** (the core's API page): `defineFunctions` and
  `defineSource`, one registry for Silverware Table's and Database's formulas,
  defined once. Brings: a user's function works in a database (`#NAME?`
  today). `silverware.table.defineFunctions` and `defineSource` become
  aliases, said deprecated in the table's library page from then, and are
  removed in the major that removes P3's handovers: one public way to define
  a function, not two kept for good (consistency over compatibility). Removed
  in step 8 (2026-12-05).
- **P2. Custom views (Silverware Database)**: replaced by step V
  (docs/archive/silverware-database-views-preact.md, Silverware Database 3.0): a view
  is a Preact component given the kit (the core's Preact and the built-in
  views' parts) by `defineViews`' function; `render(host, element)`,
  `update()`, `destroy()` and the DOM helpers went, a view written for 2.x is
  refused with the guide's message. `host.kept` was not given: what must
  survive a write goes into the block with `setMeta`; `kept` comes in a minor
  once a view asks.
- **P3. The Lua handovers between our plugins go**: `silverware.icons.api`,
  `silverware.editor.api`, `silverware.assets.api`, `silverware.layout.api`
  are handed from Lua to JS for the other plugins; once every plugin takes them
  from the registry they are removed, **a breaking change** of those plugins'
  Space Lua API (`!`, a major, said in their changelogs). `silverware.table.tables`
  and `onWrite` stay (documented for scripts), the registry beside them. Done in
  step 8 (2026-12-05): every handover removed with its Lua bridge, no alias; the
  toolbar's `defineActions` from another plugin's init page became the
  toolbar's service (`TOOLBAR`), and Silverware Table's `tables` and `onWrite`
  are offered as `TABLE` for plugins (Silverware Chart).
- Settings, the DOM marks, the overlays' classes, and each plugin's other Space
  Lua API do not change.

### Internal

- **I1. One binding of SilverBullet** (B): `Platform` made once; the plugins'
  `host/silverbullet/` keep what is theirs. Done (2026-11-30, step 4): the
  core's host's `platform`, every plugin's binding on it.
- **I2. Dialogs** `dialogs.open({ look, title, content, … })`, a handle to
  close it; shared/dialog.ts goes. Built as `overlays.dialogs(doc, look).open(…)`
  (step 7, unit 2: shared/dialog.ts gone). `content` takes a DOM node too only while
  the plugins' content is still `el()` (steps 7 to 10); once every island is
  Preact (docs/silverware-preact.md, *Two ways, one rule*), a vnode alone, the
  node's path removed (step 11). The same for menus' and panels' content.
  Done (2026-12-09, step 11): dialogs' and side panels' `Content` is Preact's
  children alone; an empty box for a caller's own root was asked as such (a
  body `null`, `emptyFoot`), until the last such root went (R1d2, 2026-12-10:
  `emptyFoot` removed, every dialog's parts components reading its state). A menu's `element`
  entry stays: it is how a user's view in Silverware Database's ⋯ gives an
  entry (a public contract, framework-free by design).
- **I3. Menus** `menus.open({ anchor, look, entries })`, from
  shared/popupmenu.ts; the callers' own placing and closing goes. Done (step 7,
  units 3 and 4, 2026-12-04): `overlays.menu` (and `overlays.opensMenu`),
  shared/popupmenu.ts gone.
- **I4. Side panels** `panels.open({ look, kind, content })`. Done (step 7,
  unit 6, 2026-12-04): `overlays.openSidePanel`.
- **I5. Watchers to signals**: watchmark.ts, `watchOverWindow`,
  `watchSidePanel` go; the attributes stay. `applyLayers` leaves the plugins:
  the core sets the layers' variables once. Done (step 7, unit 1, 2026-12-04):
  the signals `overlays.overWindow` and `overlays.sidePanel`, `applyLayers` the
  core's stack's alone (src/ui/stack.ts).
- **I7. Page writes by type**: `Platform`'s `Editor` and `Space` without
  `replace` and `write`; `DocumentWriter` for the page writer and the editing
  tools (*Storage*). Done (2026-11-30, step 4, unit 3): the host's `writer`.
- **I6. The settled index** read from the core (H). Done (2026-12-05, step 9):
  the core's host's `platform.index` (src/host/silverbullet/settledindex.ts).

## Releases

- The first release with the core: the core 1.0.0, each plugin a minor (it
  needs the core, installed with its update: probe 4; nothing of a space
  changes), except where P2 (Silverware Database 3.0), P3 or a changed
  rendering baseline makes it a major.
- **Formula features become the core's releases**: a formula function added
  is a minor of the core, and a plugin needing it refuses until the core is
  updated. Releases of the core and the plugins go together.

## Risks

- **One point of failure**: the core broken stops every plugin. Its tests are
  the strictest; the gate keeps a plugin from half starting.
- **A user's versions apart**: updated one by one, a plugin may need a newer
  core; the gate says so and how.
- **Load order**: the core's API page first of ours; Space Lua loaded again
  hands the bridge again (registrations replace, never add).
- **The branch is long**: kept green at each step; `main` meanwhile gets only
  what is apart (the offline note).
- **Themes**: overlays drawn with the plugins' classes and structure, kept by
  the rendering baselines (docs/silverware-core-work.md, step S); a change of
  a class or of structure is a decision and a major.

## Decided

- 2026-11-25: one core for what needs one instance; `shared/` for the rest.
  Preact lives in the core (docs/silverware-preact.md).
- 2026-11-25: the version gate in Lua in each plugin's API page, before its
  bundle; a plugin refused starts nothing, its API stubs say why and how.
- 2026-11-25: the core's version is its API's; no second number.
- 2026-11-25: a second side panel goes on top of the first (a stack, as
  dialogs and menus).
- 2026-11-25: the DOM marks stay (CSS and users' styles select them); only
  their watchers move to the core's signals.
- 2026-11-25: what must be one per window or one version for every plugin is
  the core's; shared/ holds pure code and state meant to be each plugin's own,
  listed; a test of shared/'s module-level state keeps the line (*Where code
  goes*). The measure of the plan is the cleanest code to maintain at its end,
  not how soon Preact comes: the services stay as planned, the formulas'
  engine in the core.
- 2026-11-25: SilverBullet is a host kept apart: its knowledge in bindings
  (`host/silverbullet/` of each plugin and of the core, shared/silverbullet/),
  checked by a test of markers; the core is host-free outside its binding.
- 2026-11-25: storage: markdown stays the format. A plugin with a model of its
  own has a store with a contract; a plugin over the document works through
  the reader and the page writer's parts, on structure, not offsets; every
  write of a page's text goes through the writer (editing tools apart);
  settings through `Platform.settings`. No store added where the text is the
  model (*Storage*).
- 2026-11-25 (the end state's review): page writes kept by types
  (`DocumentWriter`), not by a scan alone; the formulas in two files of the
  core (definitions in its main file, the engine beside it, synchronous for
  Table and Database); one way to build a plugin's own UI (Preact; `el()` only
  for SilverBullet's DOM); the overlays' frames styled by templates; a
  plugin's need of the core checked by `@since`; the layers' variables set by
  the core alone; the table's formulas aliases removed with P3's major.
- 2026-11-25: Safari is not tested; it is met when a user reports a problem.
- ~~2026-11-25: custom views stay framework-free (only DOM and callbacks cross
  their contract).~~ Superseded by step V (2026-12-11, P2): a view is a Preact
  component given the kit, Silverware Database 3.0.
- 2026-11-30 (step 4): the core's host (`host()`, src/host.ts) is SilverBullet's API handed over once by the core's
  API page, its events told once; a plugin's binding takes it, its init page handing only what is its own. The
  index's changes it tells are early (SilverBullet's own `page:index`); the settled index stays Silverware
  Database's until step 9 (H), fed by the host's `onIndexSettled` (moved into the core's host by step 9, 2026-12-05,
  `onIndexSettled` gone). A write past the page writer
  (`insertAtCursor`) is no part of it: a plugin hands it itself until step 4's page writes by type (Silverware
  Database's gone 2026-11-30: its blocks put in by the page writer's `codeBlocks.insert`). An entry
  importing its own binding's `index.ts` is no leak for scripts/hostisolation.test.ts.
- 2026-11-30: editing surfaces (E) are the editors Silverware Editor makes, each registered by it as made and ended
  as destroyed; its `<textarea>` stand-in registers none (the toolbar acts in no cell or peek without it, as before).
  The core keeps the surface focused; the toolbar asks it. The surface stays focused while the focus is in a
  companion of any plugin (`data-silverware-editor-companion`: the toolbar's own, Layout's handle, Assets' dialogs),
  not only the toolbar's: the core knows no plugin by name. Focus anywhere else (the page's text, another field) ends it.
  What the core keeps is always a surface, the page's editor among them. The rules, in the order they come: within
  the surface's DOM (step 5); in a companion (step 5, until step 7); in SilverBullet's command palette or filter box
  (step 5, the binding knowing them); in an overlay opened from the surface, its opener its logical parent (step 6).
  Since step 7 (unit 8, 2026-12-03) a companion is only what acts on a field without being opened from it (Silverware
  Toolbar's bar, popup and panel, Silverware Layout's handle's box, each by `surfaces.markCompanion`): Assets' dialogs
  and the core's menus opened from a field are its by their opener, rule (d), no mark of their own.
- 2026-11-30: Silverware Table's `Bridge` goes in step 7 (its dialogs and menus reworked there), not step 5.
- 2026-12-01 (step 5, unit 5): the editing surfaces' API is `register`, `at`, `focused`, `markCompanion` and `keeps`
  (whether the focus at a node keeps the surface focused, which Silverware Editor's blur and the toolbar's own checks
  ask: one rule for both). Rule (c) needed two more steps than planned, found by the UI scenario: SilverBullet gives its
  editor the focus as the palette closes, before the command run there reads anything, so the core gives the field the
  focus back then (unless the last press was into the page's text); and the palette leaves the DOM a moment before,
  the focus at nothing, which keeps the field while the palette's hold lasts (ended by the next focus, or a second
  or so after the palette is seen gone). A press on SilverBullet's top bar's Run command button leaves a grid's cell as any press
  beside it (Layout's rule, kept); the palette from a cell is reached by the keyboard (the toolbar's command of it).
- 2026-12-05 (step 8, decided by Claude; changed by the user's decision the same day, below): the services registry (F)
  is the one way between plugins; offers last for the window, takings for one load of Space Lua; a required service missing or of a
  version that does not fit is told once a load at -1000. Our plugins import `services` from the core statically, an
  extension takes `silverware.core.services`. The keys are in the contracts in shared/. Silverware Toolbar's actions
  of other plugins are a service of their own (`TOOLBAR`), kept by who defined them. No plugin's Lua reads another's
  Space Lua API (check-build, `validateOwnApi`).
- 2026-12-05 (the user's decisions): public extension from outside goes only through each plugin's
  `silverware.<plugin>.define…` functions of Space Lua (documented, checked, under semver); the registry and the
  core's JS stay internal between our plugins, undocumented for outsiders, nothing done to block a reader of the code.
  `silverware.core.services` removed; Silverware Assets got `silverware.assets.defineTypes` and `defineActions`, and
  its viewers define their types through them as an outside extension would; `validateOwnApi` lets a plugin's pages
  call another's `define…` functions, nothing else of its API (docs/silverware-core-extensions.md).
