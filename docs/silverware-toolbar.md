# Silverware Toolbar: plan

Status: reference

Since 2026-12-11 the toolbars are kept under `silverware.toolbar.toolbars` (settings migration 3, docs/silverware-migrations.md); `silverware.toolbar.favorites` below is the key as it was when each part was decided.

Decided on 2026-10-26, built on the branch `silverware-toolbar`,
merged into `main` (the branch deleted on 2026-10-31).

## The request

Select text in a SilverBullet page and a toolbar shows beside it, as Notion's
does: it formats the text (bold, italic, …) and turns a block into another
(a paragraph into a list and back, a heading, a quote, …). Built on the
principles of Silverware Table: a core offering an API, modules registering
actions into menus; a module does not know what shows it, and a module turned
off is not loaded at all. The toolbar shows favourite actions as icons
(configurable), and a popup with every action, searched as soon as it opens,
usable without a mouse.

## What SilverBullet offers (its source, 2026-10-26)

- `client/plugos/syscalls/editor.ts`: `editor.getSelection()` gives
  `{ from, to, text }` of the main selection, `editor.setSelection(from, to)`,
  `editor.replaceRange(from, to, text)` (one undo step), `editor.getText()`,
  `editor.invokeCommand(name)`, `editor.dispatch(transaction)`. No event when the
  selection changes and nothing about where it is on screen: both come from the
  DOM (`selectionchange`, the selection's range in `.cm-content`).
- `plugs/editor/editor.plug.yaml`: commands `Text: Bold` (`**`), `Text: Italic`
  (`_`), `Text: Strikethrough` (`~~`), `Text: Marker` (`==`), `Text: Quote
  Selection`, `Text: Listify Selection`, `Text: Number Listify Selection`,
  `Text: Taskify Line`, `Text: Link Selection`, `Text: Wiki Link`; none for
  headings. **Mod-. is a chord prefix** there (`Mod-. k/j/h/l` move outline
  items, `Mod-. Mod-.` toggles a fold).

## Decisions

1. **Silverware Toolbar**: folder `silverware-toolbar/`, settings and Space Lua
   API `silverware.toolbar.*`, CSS prefix `swb-` (`swt-` is the table's).
2. **Its own core**, no code shared with Silverware Table for now; a shared
   folder (bundled into each plugin, no dependency at run time) once it is
   clear what really repeats (floating elements, menus, a dialog, icons).
3. **Edits by its own functions** over the markdown (pure, tested; toggling,
   turning one block into another), not SilverBullet's commands; those come as
   a module of their own (`commands`, later), so any command can be a
   favourite.
4. **When it shows**: once a selection is made (the mouse let go, or selected
   with the keyboard, after a short pause), not while dragging; it goes when
   typing, scrolling or the selection ends.
5. **The key is `Ctrl-Shift-q`** (a setting), on every system: Ctrl-. was the
   first choice, but SilverBullet reserves `Mod-.` as a chord prefix (`Mod-. l`
   indents selected items, `Mod-. t` cycles tasks), which a selection broke;
   `Cmd-Shift-q` logs out on a Mac. Firefox on Windows quits on
   `Ctrl-Shift-q` (Chrome no longer does, since 2018): the library page says
   so. Changed on 2026-10-26, see *Extensions*.
6. **Desktop first**: on a phone SilverBullet has its own bar over the
   keyboard, and the system's selection menu would cover the toolbar.
   Since 2026-10-26 the toolbar docks at the bottom there (*Status and next*).
7. **Default favourites**: *Turn into* with its label in a row of its own,
   under it bold, italic, code, a separator, link, highlight (see
   *Favourites: rows of items*).

## Design

- **Core** (`core/`): follows the selection in the page's text (not in a
  table's cell or another widget), gives modules a **context** (the text
  selected, `from`/`to`, the lines it touches, their block type: paragraph,
  heading 1–6, bullet list, numbered list, task, quote, code; the inline
  formats around it), **writes** (one `replaceRange` per action, the selection
  set again after it), shows the **toolbar** by the selection (above it, below
  near the top of the view) with the favourites as icons and `…`, and the
  **popup** of every action (a search field focused when it opens, arrows,
  Enter, Esc, groups by menu). Modules are created in a fixed order; one off
  (`silverware.toolbar.modules.<name>.enabled`) is not loaded.
- **A module** gives actions: `id`, `label`, `icon`, `keywords` (search),
  `menu` (its group: *Format*, *Turn into*, *Insert*…), `active(context)` (shown
  as on: bold already), `enabled(context)`, `edit(context)` (named `run` at first, renamed on 2026-10-26: it gives a change of the text; `perform` does something else). It knows
  nothing of what shows it: the toolbar, the popup, later a palette or a menu.
- **Favourites**: `silverware.toolbar.favorites`, the ids of the actions shown
  as icons, in their order.

## Modules (first version)

| Module | Actions |
|---|---|
| `inline` | bold, italic, strikethrough, highlight, code: each a toggle |
| `blocks` | turn into a paragraph, heading 1–3, bullet list, numbered list, task, quote, and back; over several lines too |
| `links` | link, wiki link `[[…]]`, remove a link (to go: link and wiki link become inline formats, see *Extensions*) |
| `clear` | remove inline formatting |
| `commands` (built 2026-10-26) | any SilverBullet command as an action (a favourite too), found by the popup's search, not listed as it opens |
| `keyboard` (built 2026-10-26) | on a touch screen: the on-screen keyboard hidden, the selection kept |
| `gestures` (built 2026-10-26) | no actions: a kind of favourite, the gesture button (*Kinds of favourites*) |

## Steps

1. Skeleton: the folder, build and deploy for two plugins, the library page
   (the JS loaded, `config.define`), an empty core and registry.
2. A playground for it: a real CodeMirror with markdown as SilverBullet has it
   (Playwright needs a selection in it; the table's playground has no
   CodeMirror).
3. The core: following the selection, the context, writing, the toolbar with
   the favourites, the popup with search and keys, settings.
4. Modules `inline` and `blocks`: pure functions with unit tests, then UI tests
   of the toolbar and the popup.
5. Modules `links` and `clear`; docs (the library page, CLAUDE.md).
6. Checked in a live SilverBullet (by the user): the selection, where the
   toolbar shows, alongside tables and SilverBullet's own keys.
7. Later: `commands`, favourites edited from the popup (a star), phones.
8. *Extensions* below: the formats domain, built-in formats moved into it,
   `defineFormats` / `defineActions`, the key as the command's, the toolbar
   without a selection, favourites, the shared dialog and settings.

## Extensions (decided and built 2026-10-26; the settings dialog and the shared dialog not yet then, built since: *Status and next*)

Formats (bold, a heading, a link) and actions can be added, built-in and the
user's alike, without changing the core, the formats domain or a module. The
model is Silverware Table's column types and functions: one shape for built-in
and custom definitions, given in JS, custom ones replacing built-in ones by
name.

### Layers

| Layer | Knows | Does not know |
|---|---|---|
| core (`core/`) | actions, the context (text, selection, lines, a line's index), a change, the UI | markdown, formats |
| formats domain (`formats/`) | the registry; two engines: block (Turn into) and inline (toggle, clear) | any particular format |
| formats (`formats/builtin/`, the user's) | their own syntax: indentation, numbering, markers | the engines, the UI |
| modules (`modules/`) | which formats and actions to offer | a format's syntax |

```
src/formats/
  format.ts     the Format type, Helpers
  registry.ts   built-in and custom, their order, formatsOf(scope)
  custom.ts     the user's definitions checked; a throwing read/write caught
  helpers.ts    HELPERS (numberByIndent, isUrl, readLine, cursor…)
  block.ts      the Turn into engine
  inline.ts     the toggle and clear engine
  builtin/      one format per file, index.ts their list
  index.ts      the domain's API
src/modules/
  inline.ts     an action per inline format
  blocks.ts     Turn into, a choice per block format that has `write`
  clear.ts      clear, through the inline engine
```

`markdown/` goes (its logic split into the engines and the built-in formats);
the `links` module goes (link and wiki link are inline formats, group
*Links*).

### A format

```js
{
  name: "heading2",
  scope: "block",                 // "block" | "inline"
  label: "Heading 2",
  icon: "…",
  group: "…",                     // the popup's group (inline)
  keywords: ["title", "h2"],
  marker: "## ",                  // shorthand for read/write
  read: (text, context) => …,     // is it this format? its plain text
  write: (text, info) => …,       // the plain text in this format
  multiline: true,                // block: read/write get every line
  literal: true,                  // inline: its content is not formatted
  afterWrite: (written, editor) => { … },
}
```

A definition is a function given HELPERS that returns a format, or a list of
them; built-in formats are the same and get HELPERS the same way.

**`scope`**:

| | `"block"` | `"inline"` |
|---|---|---|
| acts on | the lines the selection touches, whole | the text selected on each line (without the line's block marker and spaces at its ends) |
| towards others | exclusive: a line has one block format | combines: bold, italic and a link at once |
| run | Turn into: the current format's `read`, the target's `write`; lines all of the target already: back to paragraphs | a toggle: `read` recognizes it, it is taken off; else `write` puts it on |
| offered as | a choice of Turn into (module `blocks`) | an action and an icon (module `inline`) |
| shown as on | a check by the current format | the button pressed when `read` recognizes every line |
| `info` | `{ index, indent }` | `{ index }` |
| its own option | `multiline` | `literal` |
| `marker` | a line's prefix (`"## "`) | a pair around the text (`"**"`), with the whole engine (formats nested, pairs merged, the caret inside) |

**Block formats.** The engine takes each line's indentation off (`indent`) and
hands it over; the format decides what becomes of it (a list keeps it, a
heading drops it). Numbering is the numbered list's own: it is `multiline` and
counts with `helpers.numberByIndent`. A format without `write` (a fence, a
table, a rule) is only recognized: its lines stay as they are. Reading order:
custom formats first, then built-in ones in a fixed order (a task before a
bullet); the paragraph is last and reads anything.

**Inline formats.** `read(text, context)`: `context.before` and
`context.after` are the line's text before and after the selection (not the
block marker), each with `text` and `touching(x)`: what touches the selection
(its end for `before`, its start for `after`), for a string, a regex (anchored
by the engine) or a number of characters, else `undefined`. `read` returns the
plain text when the selection is this format exactly, `{ text, start, end }`
when the format reaches past the selection (`start`, `end`: the parts of
`before` and `after` it covers, each optional), else `undefined`. The engine
checks `start` and `end` really touch the selection and, taking the format
off, replaces `start` + the selection + `end` with `text`; it does not know
which characters are markers. An empty selection (the caret) is read the
same, so a caret inside a link or bold shows its button pressed. A format that
does not look at the context is recognized only when selected exactly.
`literal` (code, wiki link): other formats wrap it but are not put inside it;
put on text with formats, it takes their markers off.

**The selection after writing.** `write` may put `helpers.cursor()` (a caret
there) or `helpers.cursor("url")` (`url` written and selected) into its text:
two Private Use Area characters (U+E000, U+E001) the engine takes out before
`replaceRange` and makes the selection of; not typeable text such as
`{{cursor}}`, which SilverBullet's templates use. Several (a format on several
lines): the last one counts; a wrong use (an end before its start) writes
nothing and shows a notification. Without them the text written is selected.
`afterWrite(written, editor)` stays for anything else: called once after the
format is put on (not when taken off), `written.text` the text written,
`editor` a small API of the core (`select(from, to)` relative to it, for now).
The core still writes once, one undo step.

**The link**, complete:

```js
export default (helpers) => ({
  name: "link",
  scope: "inline",
  label: "Link",
  icon: "…",
  group: "Links",
  keywords: ["url", "href"],
  read: (text, { before, after }) => {
    const whole = /^\[([^\]]*)\]\([^)]*\)$/.exec(text);
    if (whole) return whole[1];
    const start = before.touching(/\[[^\][]*/);
    const end = after.touching(/[^\][]*\]\([^)]*\)/);
    if (!start || !end) return undefined;
    const label = start.slice(1) + text + end.slice(0, end.indexOf("]"));
    return { text: label, start, end };
  },
  write: (text) =>
    helpers.isUrl(text)
      ? `[${helpers.cursor()}](${text})`
      : `[${text || "link"}](${helpers.cursor()})`,
});
```

`Notion` → `[Notion](‸)`; `https://notion.so` → `[‸](https://notion.so)`;
nothing selected → `[link](‸)`; the caret or a part of the text inside
`[Notion](https://x.cz)` → `Notion`.

### Registration and ids

```lua
silverware.toolbar.defineFormats(js.importFromSpace("Library/my-formats.js"))
silverware.toolbar.defineActions(js.importFromSpace("Library/my-actions.js"))
```

As the table's `defineTypes`: the priority-50 API block; each load of
Space Lua replaces the definitions before; a mistake is a notification.
`defineActions` takes actions with code that are no format:
`{ name, label, icon, group, edit(context) → change }` (or `perform(context, editor)`, `listed`), `afterWrite` too.

Built as decided, with these details: a block format's `read` is always one
line (only `write` is `multiline`: a line's format must be told line by
line); lines of the format turned into are left as written (a task done
stays done), a multiline format gets every line changed; the format lines go
back to is the one read last (the paragraph), not one named; a marker is one
sign written once or more (the engine reads runs of them); a part inside a
pair of markers is taken off that part only (`**wo**r**d**`), a caret in a
pair takes the pair off; a list's indentation is the line's, whatever its
format (a paragraph indented by two spaces turned into a bullet stays
indented).

Ids are by what a thing is, not by the module offering it: `formats.<name>`
(`formats.bold`, `formats.heading2`, `formats.link`) and `actions.<name>`
(`actions.clear`, `actions.turnInto`, the user's). A custom definition of a
built-in name replaces it in its place, so favourites keep working; two custom
ones of a name: the later one, with a notification. A module turned off leaves
its formats and actions out (favourites skip them).

### The key and the toolbar without a selection

- The key is the command's: `command.define { name = "Silverware Toolbar:
  Show actions", key = <the setting> }`, so SilverBullet handles it, shows it
  in the command palette and resolves conflicts; `core/shortcut.ts` goes.
- `…` and the key open the popup under the toolbar, which stays: Esc closes the
  popup only, an action run closes it and the toolbar shows its new state.
- Without a selection the key shows the toolbar at the caret with the popup
  open; its buttons show the formats around the caret (a caret in a link: Link
  pressed, a click takes it off). Esc closes the popup, a second Esc the
  toolbar; typing or moving the caret closes it.

### Favourites: rows of items (decided and built 2026-10-26)

The toolbar is a column of rows, each a list of items, as Notion's (its
block type above the formats):

```lua
config.set("silverware.toolbar.favorites", {
  { { id = "actions.turnInto", show = "label" } },
  { { id = "formats.bold" }, { id = "formats.italic" }, { id = "formats.code" }, { type = "separator" }, { id = "formats.link" }, { id = "formats.highlight" } },
})
```

- An item is an object, its optional properties left out: an action
  (`type = "action"`, the default) by its `id` (`id`, not the item's: within
  an action's item it is the action's id, as the Actions table calls it),
  `show = "icon"` (the default) or `"label"` (its icon and name; several in a
  row may), or `{ type = "separator" }`.
- An action offering `choices` has a chevron (in both looks), from its
  registration, not a setting; its icon and label are the choice on for the
  selection, else its `mixed` text (Turn into: "Multiple types"). Any action
  may (`defineActions` takes `choices` and `mixed`).
- Items keep their own width (none stretched); `…` ends the last row; an id
  no action has is left out, separators at a row's ends or twice left out,
  rows left empty left out; an item that is none (a property more: `shwo`) is
  left out and logged.
- The schema (config.define) describes rows of objects; SilverBullet checks
  values with JSON Schema draft 7 (`@cfworker/json-schema`, client/config.ts);
  its Configuration Manager edits no lists ("Configure manually in CONFIG"):
  the settings dialog's Favorites tab is where they are edited.

### … as an item (decided and built 2026-10-27)

- … is the core's action `actions.more` (*Every action*: the popup opened, or
  closed again), an item of the favourites as any other: anywhere, removed,
  or in any slot of a kind's item (a gesture button's swipe). The default has
  it at the end of the last row.
- Favourites without it anywhere get it pinned at the toolbar's end (the last
  row's, out of what the docked bar scrolls), as before it was an item; the
  settings say so (*is required*). Found by `hasAction`: an action's item, or
  any slot of an item of a kind a module on gives, so the core knows no
  kind's schema. Not offered in the popup itself.

### Favourites for touch (decided and built 2026-10-27)

*Since (2026-11-10):* replaced by toolbars (*Toolbars: rows, where and when one
thing* below); `favorites-touch` and `favorites-touch-enabled` are moved into
toolbars by the settings' migration 2 (src/migrations/2-toolbars.ts).

- Two sets: `silverware.toolbar.favorites` (Click: a mouse, and the
  default) and `silverware.toolbar.favorites-touch` (Touch), the latter
  shown where the device is worked by finger: `(pointer: coarse)`, its main
  pointer (`byTouch` in core/favorites.ts; a laptop's touch screen is Click,
  its touchpad being its main pointer). By the device, not by where the
  toolbar shows (docked or not): one device has one set. Gesture buttons work
  in either; the point is only which a device shows.
- `silverware.toolbar.favorites-touch-enabled` (default true) turns Touch's
  off for a while, its own kept: Click's show by finger too. Touch with none
  of its own shows Click's.
- Settings: *Click* | *Touch* at the Favorites tab's top (by finger Touch's
  first where its own are on, else Click's); *Own favourites for touch* turns
  them on and off (Click's shown dimmed, not edited); *Copy from Click* /
  *Copy from Touch* puts the other's over the ones shown; *Reset to
  defaults* left of it (asked first), each its own defaults.
- Defaults (2026-10-27, as the user laid them out): Click four rows (Turn
  into; B I highlight U strike; link, wiki link, code, code block; Emoji,
  …); Touch, on by default, the same in gesture buttons (B up I down
  highlight; strike down U; link up wiki link; code up code block).
  Headings, task, bullet and numbered list are in Turn into only (the user
  took them out of both the same day). Not
  where they would break what a space has: its own favourites and none for
  touch keep Touch off (its own by finger, as before), and without the
  Gestures module Touch has no defaults. Told by being set: config.define
  gives neither favourites (nor the switch) a default, as SilverBullet copies
  a default into the configuration (client/config.ts `applySchemaDefaults`)
  and a setting left out would come back as it; the toolbar applies its own.
- A label's fixed width and pinned items (2026-10-27, as the user decided):
  an item's `width` (characters, kept within 3 and 30 as it is read: 0 would
  hide the label, a large one run the bar off a phone; not refused by the
  schema, which would fail the whole setting), so a label that changes
  (Turn into) moves nothing after it; an item's `pin` ("left", "right"),
  docked only (the floating toolbar does not scroll): pinned items at the
  bar's ends, out of what scrolls, read wherever they are in the rows. The
  settings show items as the toolbar does (an icon alone, its name kept for a
  screen reader and its tooltip; a label at its width); a click (or Enter) on
  one opens a panel under its row, each setting on a line of its own, named
  as its property: Show (Icon | Label), Width (characters). On Touch two boxes above the rows, Pinned left and Pinned
  right, edited as rows (a separator cannot be pinned); written back with
  each item's `pin`, the left ones at the first row's start, the right ones
  at the last row's end (`joinPins`). Touch's default: Turn into pinned left,
  `width = 8` (both defaults, since 2026-10-27), … pinned right, as a gesture button whose
  swipe down hides the keyboard (the user's, the same day).
- An action's own icon and label (2026-10-27, as the user decided): an
  action's item's `icon` (up to 3 characters, an emoji counted as one,
  written as text: no SVG of the user's, which would put markup into the
  page) and `label`, in place
  of the action's in the toolbar and the settings; the label is its tooltip
  and its name for a screen reader too, alone (not the action's after it), and
  can be set whatever `show` is; an action offering choices (Turn into) keeps
  showing the choice on, its own label its tooltip. In the settings' panel:
  Icon and Label fields (empty: the action's), a ↺ beside one that is set.
- A gesture button's actions each with their own (the same day): a slot is
  an action's id or `{ id, icon, label }` (old ones keep working); the core
  gives the kind the slot's action with its own icon and label (the kind
  knows nothing of it). In the settings a click on a slot opens its panel,
  as a click on an item opens the item's: Action (Change… opens the search,
  another action drops the own look), Icon, Label; a slot needing an action
  and without one opens the search at once.
- A text snippet on a gesture button's slot (2026-11-10, asked by the user:
  a snippet is a kind of item, not an action, so no slot offered it): a kind
  whose item is one action says so (`ItemKind.action(item)`: the snippet's),
  and a slot may hold such an item in place of an action's id
  (`up = { type = "snippet", text = "%%{s}%%", icon = "💬" }`, `slotItemOf`);
  the core makes the slot's action of it where the kind's `check` finds
  nothing wrong, else the slot is as one without an action. The settings
  offer those kinds for a slot beside the actions; picked, the slot's panel
  shows the kind, Change…, its own icon and label (its kind's `ownLook`) and
  its fields (`setSlotField`). Generic: the core and the dialog know no kind
  by name.

### Kinds of favourites: the gesture button (decided and built 2026-10-26)

A module may give a kind of favourite beyond an action and a separator
(`ToolbarModule.itemKinds`, `core/items.ts`): its `type`, a label and icon for
the settings dialog, its slots (fields holding an action's id, each named),
and its button in the toolbar (`render`, given the slots' actions and the
toolbar's host: an action's state, its content as a button has it, running it
or opening its choices).

- **What every item has** is the core's: `type` (a string, "action" by
  default) and `show`; the schema allows other properties, which the core keeps
  and hands to the kind (`favoriteItemOf`). A kind no module turned on gives is
  unknown: its items are left out of the toolbar (nothing reads them) and shown
  dimmed in the settings; an item whose slot has no action (empty, or an id no
  action has) is left out too.
- **The settings dialog knows slots only as keys and labels**: *Add* offers
  the kinds after the separator; a kind added, the search goes on for each of
  its slots in turn; a slot's button opens the search for it again.
- **The gestures module's `gesture`** (`tap`; `up` and `down` optional, slots
  the settings offer None for; later perhaps left, right, hold): a click runs
  `tap`; dragged up, its faces roll as a reel under the pointer (1:1, no
  transition; all faces in one grid cell, so the button is as wide as the
  widest and never changes), let go past half its height or flicked runs `up`,
  dragged down the same for `down` (its face from above), dragged back runs
  nothing, the reel settling in 180 ms. Each swipe's icon small in a corner,
  `up`'s the top right, `down`'s the bottom right (centred above and under the
  main icon they crowded it), in the accent's color alone where its action
  is on for the selection (a swipe turns it off: bold already); the button
  tinted while letting go would run one. `tap`'s state is the button's
  (pressed); a swipe's action not offered is dimmed and let go runs nothing.
  A sideways move is not the gesture: `touch-action: pan-x` leaves it to the
  browser, which scrolls the docked bar. After a swipe ran, the button drawn
  anew for the same favourite goes on from where the one before was let go,
  holds that face a moment and rolls back.

### Text snippets (decided and built 2026-10-27)

- The snippets module's kind `snippet`: `icon` (any character, an emoji
  too), `label`, `text` written at the cursor, `show`. In the text `{s}` is
  the selection, `{c}` the cursor (short, as only the user's own snippets
  hold them; `{{s}}` / `{{c}}` write them as they are). With `{c}` the cursor
  goes there; without it the first `{s}` is selected after (nothing selected:
  the cursor there, `%%{s}%%` typed into); without either the selection is
  replaced and the cursor goes to the end.
- Kinds declare `fields` (texts the settings dialog types in place, knowing
  nothing of them) and `check` (an item that cannot show is left out, the
  dialog says why: a snippet without its text).
- Since actions' items have their own icon and label (2026-10-27), the
  snippet's are those (`ownLook` on its kind: set in the item's panel as an
  action's, its chip showing them); its one field is its text. Its items as
  written before keep working: the keys are the same.

### The emoji picker (decided and built 2026-10-27)

- The emoji module's `actions.emoji` opens a picker in a panel of its own
  (`Action.panel`, core/panel.ts): its groups over the search as filters
  (*All*, then each group by its icon, what it most plainly is: 😀 🧑 🐻
  🍔 ✈️ ⚽ 💡 🔣 🚩; that group alone, searched too), search by name and keywords (English), the
  emoji by Unicode's groups, those used last first, arrows and Enter; one
  picked replaces the selection, the cursor after it. Its emoji are not the
  popup's actions (too many among the formats). Basic emoji only, no skin
  tones; Emoji 15.1 at most (newer ones were empty boxes in Chrome on Windows).
- *Since:* the picker and its emoji are Silverware Icons' (its emoji set,
  `silverware-icons-emoji-search.js`, made by scripts/icons/emoji.mjs), opened by
  the emoji module (src/modules/emoji.ts); without Silverware Icons the panel says
  it is needed. What follows is how it was first built.
- Its data is a file beside the bundle (`silverware-toolbar-emoji.js`, 118 kB,
  39 kB gzipped), in the library page's `files:`, imported the first time the
  picker opens through the bundle's own URL (`import.meta.url`): the main
  bundle stays as it was, nothing is loaded with the module off. Verified by a
  probe in the local SilverBullet and in 2.12.1 with its service worker; not
  verified: offline, and an install from GitHub (*Library: Install* copies
  every file of `files:`, by its source).
- Made by scripts/emoji.mjs from emojibase-data (pinned, MIT; names and
  keywords Unicode CLDR's), checked by `check-build` as the bundle is.

### Also decided

- **Default favourites** in the core, in a file of their own
  (`core/favorites.ts`), by id; an id no action has (a module off, renamed,
  missing) is skipped in the toolbar and shown dimmed in the settings; a test
  keeps them equal to the library page's `config.define`.
- **A shared dialog** (`shared/`): a generic dialog with optional tabs (a
  component of its own), usable outside settings; writing CONFIG a separate
  function. The table's settings dialog moves onto it. See *Next* for how.
- **The toolbar's settings dialog**: tabs General, Favorites, Modules (in
  this order). See *Next*.
- **The page unchanged between reading and writing**: an action checks it
  (a snapshot of the text it read), else writes nothing.
- Not now: keys per action, a dialog for links. (A code block came on
  2026-10-27: Turn into's *Code block*, formats/codeblock.ts; and underline,
  `<u>…</u>`.)

## Status and next (2026-10-26)

**Done** (on `main`): steps 1 to 5; *Extensions* (the
formats domain, `defineFormats`, `defineActions` with `choices` and `mixed`,
ids `formats.<name>` / `actions.<name>`, the key as the command's, the
toolbar at the caret, the popup under the toolbar, the page checked
unchanged before a write); the favourites in rows (*Favourites: rows of
items*); *Next* 1, `shared/` (the table on it); *Next* 2, the settings dialog;
step 7's `commands` module (the popup's stars were built and taken out again on 2026-10-26: the favourites are edited in the settings dialog only, as the user decided); phones (decided with the
user on 2026-10-26: the toolbar docked at the bottom over the keyboard after a
touch, one row of the same favourites, over SilverBullet's keyboard bar where
it shows, its turning off offered in the settings; when it shows a setting: always
while writing, always on a phone (the default), or after a selection; checked
in Chrome's phone emulation, against the playground and SilverBullet, not on a
phone yet); kinds of favourites and the gestures module (*Kinds of
favourites*; mouse and touch checked in the playground and Chrome's phone
emulation, not on a phone yet); docked within SilverBullet's editor, not over
its sidebars, and at the top as a choice of the placement, Esc leaving a
toolbar shown always (the user's, 2026-10-27).

**Checked in a real SilverBullet** (2026-10-26, its release 2.12.1, by the
interaction tests, which run against it as against the playground): the
command's key from `config.get`, the toolbar by a selection and at the caret,
`editor.focus`, the settings saved into CONFIG (the key and the modules in the
Configuration Manager's block, the favourites in the toolbar's own) and read
back from Lua through `config.get` after a reload, `editor.reloadUI`,
SilverBullet's confirm dialog. **Not checked yet** (step 6, the user): the
toolbar over the top bar and with the Tiniri theme, by eye; alongside tables in
daily use.

**Next**, in this order, each with unit tests and, for what is used by
pointer or keys, UI tests (`npm run test:ui`):

*Since (2026-12-11):* 1 and 2 are done (*Done* above). What they name has
moved on: the dialog is Silverware Core's (`shared/dialog.ts` gone, step 7),
the tabs and a setting's row and switch are Preact (`shared/tabs.tsx`
`TabButtons`/`TabPanel`, `shared/controls.tsx` `SettingRow`/`Switch`), the
configuration page is the core's binding's
(silverware-core/src/host/silverbullet/configpage.ts), the toolbar's dialog is
`src/settings/dialog.tsx`, and settings are saved through the core's host
(`saveSettingsIn`), no `bridge` nor Lua handed over. 3 is left to the user.

1. **`shared/`** (a folder of the repository, bundled into each plugin; no
   dependency at run time):
   - `shared/dialog.ts` (gone in step 7 of docs/silverware-core-work.md: Silverware Core's dialogs since, the same frame): a modal dialog over the page, its look given by a
     class base (`base`, e.g. `swt-dialog`, `swt-settings`, `swb-dialog`): the
     backdrop `${base}-backdrop` (plus classes the caller adds: the table's
     UI_CLASS), the box `${base}`, `${base}-head` with `${base}-titles`
     (`${base}-title`, `${base}-subtitle`) and `${base}-close` (its icon
     given), an optional bar under the head (the tabs' bar), `${base}-body`
     (the content), an optional `${base}-foot`. Its keys are its own (no key
     reaches the page), Tab stays in it, Esc / × / a press on the backdrop
     ask `dismiss` first (a promise: the settings ask where changes would be
     lost), the focus goes back where it was. With the bases the table uses
     now, its classes stay as they are: `swt-dialog-*` (the core's
     `Dialogs`, the Functions and Excel dialogs) and `swt-settings-*` (the
     settings; only its subtitle, today `swt-settings-scope`, becomes
     `swt-settings-subtitle`, CSS and test changed with it).
   - `shared/tabs.ts`: tabs as a component of their own: a bar
     (`${base}-tabs`, buttons `${base}-tab` with `aria-selected`,
     `data-<prefix>-tab`) and panels (`${base}-panel`, `hidden` but one,
     `data-<prefix>-panel`), the first selected; the dialog takes the bar
     and the panels apart.
   - `shared/controls.ts`: a setting's row (`${base}-row`, `-label`,
     `-name`, `-hint`) and a switch (`${base}-switch`, `-knob`), the
     table's settings' markup, so the table's CSS stays.
   - `shared/configpage.ts`: the table's `configpage.ts` moved there
     (`withConfigSettings`, CONFIG_PAGE, MANAGED_MARKER; its test moved too),
     writing lists and tables as Lua too (`{ { { id = "…", show = "label" } } }`),
     a value on one line. Built otherwise than first planned: the Configuration
     Manager reads no table back (`parseLuaLiteral` in its lua.ts) and writes
     its block anew from what it read on any save (`changes` in
     ui/use_config_editor.ts), so a table in its block would be lost; tables go
     in a plugin's own block (`withConfigSettings`' marker), which it leaves
     alone, and `saveConfigPage` (read, a sync conflict refused, written) is
     shared too.
   - The table moves onto them: `core/dialog.ts` (Dialogs) over
     `shared/dialog.ts`, `settings.ts` over dialog, tabs and controls,
     `controller.ts` imports `shared/configpage.ts`. Its behaviour and tests
     stay (settings.test.ts, its UI tests); `npm run test:ui` for the whole
     repository before committing.
2. **The toolbar's settings dialog** (`src/settings.ts`, the command
   *Silverware Toolbar: Settings*, and an item at the end of the popup), in
   the table's look (its CSS copied with the prefix `swb-`), reading the
   configuration when it opens, writing nothing until Save:
   - **General**: the key (text, as SilverBullet writes keys; applies after
     a reload).
   - **Favorites**: the rows one under another, each its items in order
     (an action's icon and name; a separator; an id no action has dimmed,
     named by its id); an item dragged within its row or into another
     (pointer; with the keyboard: Alt+← → within the row, Alt+↑ ↓ into the
     row above or below); per item a switch icon / icon and label and a
     remove button; *Add* in each row opens a search of every action (the
     popup's search, the choices too) and a separator; *Add row*; a row left
     empty is left out when saved.
   - **Modules**: each module's name, description and switch (*Save and
     reload*, as the table's).
   - Saved as the table saves: `bridge.saveSettings` (the playground's
     store) or the CONFIG page's managed block through the library page's
     Lua `saveConfigPage` (as the table's: writePage, sync, index,
     `editor.reloadConfigAndCommands`); the library page hands over
     `readPage`, `saveConfigPage`, `reloadUI`, `confirm`. The playground
     gets a *Settings* button and a store, as the table's playground has.
3. Then step 6 (the user, in a live SilverBullet) and step 7.

### Slash commands from the toolbar (2026-11-10)

Asked by the user: SilverBullet's slash commands from the toolbar, as a
phone's keyboard has "/" a page away. A snippet writing "/" did not do it: a
"/" written through the editor's API opens no completion (CodeMirror starts
it on typing). So an action of a module of its own (`slash`, off with
`silverware.toolbar.modules.slash.enabled`): `actions.slashCommands` writes
"/" at the selection's end (`ActionEditor.write`, one edit, the caret after
it), a space before it where SilverBullet's `slashCommandRegexp`
(`([^\w:]|^)\/[\w#-]*`, client/plugos/hooks/slash_command.ts of 2.12.1)
would not match, and starts the completion (`ActionEditor.startCompletion`,
`editor.startCompletion`, a syscall of 2.12.1; asked first, `completes`, so
a SilverBullet without it gets no stray "/"). Text selected stays as text,
"/" after it and the caret after the "/", as replacing it would lose it.

### Rows docked as lines, and the settings' migrations (2026-11-10)

Asked by the user: the favourites for touch had pinned items for the whole
toolbar (two boxes above the rows in the settings) and every row shown in one
docked line. Now each row is a line of its own where the toolbar is docked,
one under another, each scrolled sideways, its items pinned left and right at
its own ends (`Bar.dockLine`; … at the last line's end). The settings edit
Touch's own so: each row three lists, pinned left, the others, pinned right
(`pinOrdered`, `placeItem`; Pin in an item's panel, `setPin`). The default
for touch is one row, the same line as before.

What a space wrote before would change its look (several rows: several
lines), so the user asked for a migration, kept apart and easy to add to or
take out: `src/migrations/`, a file per migration named by its version, a
list in `index.ts`, each reading settings by path and giving what to write.
The model's version is `silverware.toolbar.version` (not set: 1);
a migration runs where the space's is lower, the toolbar reads the result
(`Settings.migrated`) and writes it back with the version once
(`writeMigrated`), and the settings dialog writes the version with any
favourites it saves, so rows written in the new model are never joined.
Nothing is written where nothing changes (a space with no favourites of its
own). Version 2 joins touch's rows into one, a separator between rows whose
items are not all pinned, as the docked line showed them, where Touch's
placement docks (its default); Click's too where Click's placement docks (the
same change of look), not otherwise (by the selection, rows are rows
already). Where a finger showed Click's docked (no favourites for touch of the
space's own, their switch not set on), Click's joined become its own for touch,
turned on, so a computer keeps Click's rows; with its own kept off (switch
false), a finger's Click's are not joined (that would change a computer's).
Where the toolbar could not write the migration back, the settings
dialog writes it with the version the next time it saves favourites.

### Toolbars: rows, where and when one thing (2026-11-10)

Asked by the user: favourites by device (Click, Touch) made switching a
phone between a docked toolbar and one by the selection hard, as each wants
rows of its own (one line docked, several by the selection). Decided with
the user, step by step: a toolbar is a named thing of its own, `{ name, useFor,
placement, show, rows }` in `silverware.toolbar.favorites`, up to 5 (names
unique), `useFor` an array of the ways of working showing it (`"click"`,
`"touch"`; a later one, a pen's, would join it; a condition of another kind,
the screen's size, would be a key of its own); every way of working shows
exactly one, a toolbar for none kept to switch to. Where and when it shows
are the toolbar's, no longer a device's setting: General keeps the key and
the word at the cursor. The settings' tab is *Toolbars* (a tab per toolbar,
New, Duplicate, Delete, Reset to defaults; Used for, Where, When on its card).
Defaults: *Float* (by the selection, after selecting text, Click) and
*Docked* (at the bottom, always, Touch; the user's change of the same day from while writing). Pinned items' boxes only for
a docked toolbar; by the selection a pin orders its row only, kept for when
it docks, marked by a pin, and an item moved by hand loses a pin that would
undo the order. The settings of before (version 1) migrate to version 2
(migrations/2-toolbars.ts, the user's call after first deciding against one):
Click's and Touch's favourites each a toolbar where and when that way of
working showed them, one for both where alike, a finger without its own
given Click's, Touch's own turned off kept for none, a docked one's rows
joined as its one line showed them; the keys of before taken out of either
block of CONFIG (index.ts saveSettings takes a setting out wherever it was). A toolbar without *Every action*
says so with a button putting it at the end of its last row (docked: pinned
right).

### Switching the toolbar (2026-11-10)

Asked by the user: a command switching the toolbar of the way of working now
to another, which may be a button of the toolbar too. `actions.switchToolbar`
(the core's, core/switch.ts): a choice per toolbar, the one on checked (one
toolbar a button of its own, switching to it with no list: its parameter
`toolbar`, see *Actions' parameters* below; at first a choice's id,
`toolbars.<name>`, replaced the same day); the command *Silverware Toolbar: Switch toolbar* opens the popup at
them. A switch is that way of working's toolbar at once (`switchTo`: the
controller's settings, the bar shown anew as the new one shows: by the
selection, at the caret while writing, or always) and kept in `useFor` in
CONFIG (the user's choice over this device alone), written in the background
(`keepSwitched`, through the one queue of every write of the configuration,
`queued`: a switch, the dialog's Save, a migration; the last switch made
meanwhile counting; the toolbars alone). SilverBullet loading its
configuration again after it, the toolbar started for it reads the switch not
written yet in place of what it read (`pendingSwitch`) and compares the
toolbars as written (`sameSettings`), so it goes on as it is. Not offered: a
toolbar's own icon, a Next toolbar action (both set aside by the user). A
toolbar renamed in the dialog takes the buttons switching to it along
(`withArgRenamed`: the values of a parameter that `refersTo` a toolbar).

### Actions' parameters (2026-11-10)

Asked by the user after the switch of toolbars, its toolbars at first a
choice each (`toolbars.<name>`, a parameter written into an id): a general
way for an action to take parameters, as clean as the rest. An action declares
them (`params`: a key, a label, `choices` or a text typed; `describe` its name
by their values); a favourite gives their values (`args`, texts by key, on an
action's item or a kind's slot); the controller binds them (`withArgs`: the
action's functions given them, its choices dropped, so it runs), so the bar,
the popup and the gesture button know nothing of them; the settings show each
in the item's or the slot's panel as declared; the add-action search offers
such an action alone, its choices left to the popup (asked by the user: the
toolbars listed under Toolbar only repeated its parameter), and opens its
panel at them once it is added.
The switch of toolbars moved onto it, one way of writing it: `{ id =
"actions.switchToolbar", args = { toolbar = "Float" } }` (a toolbar renamed in
the settings takes those values along: `withArgRenamed`). Custom actions
declare them too. Values are texts (a number or true/false written in CONFIG
read as text), so a parameter's type is the action's to read.


### None over a full screen (2026-11-11)

Asked by the user: docked, the toolbar lay over a table or a database shown
over the whole window, where it has no use yet. While another plugin shows
something over the whole window (Silverware Table's full screen and sheet,
Silverware Database's full screen), no toolbar shows, floating or docked, nor
its popup or panel, and the room kept for a docked one is given back; once it
ends, a toolbar shown always or while writing shows again (one by a selection,
with the next selection). The plugins know nothing of each other: the one
showing marks its element with `data-silverware-over-window`
(`shared/overwindow.ts`), and the toolbar follows Silverware Core's
`overlays.overWindow` (its one watcher of the document for the mark: told at
once as one shows, 100 ms after the last goes, so a view rendered anew does not
flicker) and checks it before it reads the page for a show.
