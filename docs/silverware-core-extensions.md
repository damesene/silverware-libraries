# Silverware: extending the plugins (2026-12-05)

Status: reference

How anyone's extension (a script of a space, a library of someone else's) extends the Silverware plugins, and how our
own plugins reach each other. The user's decisions of 2026-12-05 (docs/silverware-core-work.md, *After step 9: the
public way to extend Silverware*):

- **The one public way to extend a plugin from outside is its `silverware.<plugin>.define…` functions of Space Lua**:
  documented in its library page, their definitions checked (a mistake told in a notification, the others defined),
  under the plugin's semantic versioning (a definition's member changed or taken away is a major release of the plugin).
- **Silverware Core's services registry and the core's JS are internal** between our plugins: written here for our
  plugins' authors, not documented for outsiders, no guarantee of any kind. Nothing blocks someone reading the code
  from using them; nothing promises it keeps working.

## The public `define…` functions

Each takes definitions (usually a JS module of the space, `js.importFromSpace("Library/me/….js")`, its default export a
list), defines them anew at each load of Space Lua, and tells a mistake without stopping the script.

| Function | What it defines | Documented in |
| --- | --- | --- |
| `silverware.formulas.defineFunctions` | functions of the formulas, in Silverware Table and Database alike | silverware-core.md, *Your own functions and sources* |
| `silverware.formulas.defineSource` | a source of the space read by formulas as `@name` (a Lua function's rows) | silverware-core.md, *Your own functions and sources* |
| `silverware.table.defineTypes` | column types (a header's hashtag) | silverware-table.md, *Custom column types* |
| `silverware.table.defineSeries` | AutoFill series | silverware-table.md, *Custom series* |
| `silverware.table.defineConditions` | conditions of conditional formatting | silverware-table.md, *Custom conditions and formats* |
| `silverware.table.defineFormats` | formats of conditional formatting | silverware-table.md, *Custom conditions and formats* |
| `silverware.table.defineMenuEntries` | entries of a row's or a column's menu | silverware-table.md, *Custom menu entries* |
| `silverware.database.defineViews` | views of a database (Preact components, given the kit: the core's Preact and the built-in views' parts) | silverware-database.md, *Your own views and types* |
| `silverware.database.defineTypes` | property types | silverware-database.md, *Your own views and types* |
| `silverware.database.defineConverters` | converters of a block of markdown into items | silverware-database.md, *Your own views and types* |
| `silverware.toolbar.defineFormats` | formats of the toolbar (inline and block) | silverware-toolbar.md, *Custom formats* |
| `silverware.toolbar.defineActions` | actions of the toolbar | silverware-toolbar.md, *Custom actions* |
| `silverware.icons.defineSets` | sets of icons | silverware-icons.md, *A set of your own* |
| `silverware.tags.defineOperations` | operations of the tags' workspace | silverware-tags.md, *Custom operations* |
| `silverware.chart.defineFormats` | formats a chart is written in | silverware-chart.md, *Custom formats* |
| `silverware.assets.defineTypes` | types of file (an icon, a preview, a full view) | silverware-assets.md, *Your own types and actions* |
| `silverware.assets.defineActions` | actions on files (a file's menu, a click) | silverware-assets.md, *Your own types and actions* |

A plugin's kit (what its `define…` hands a definition, Silverware Database's `HELPERS`) may carry the core's Preact members, so an extension draws with the one Preact of the window; the core's JS stays internal, no path to it in any page, and a Preact or `@preact/signals` major is a major of that plugin.

No version is handed over with a definition: what a `define…` function takes stays within its plugin's major (a
member added is a minor, one changed or taken away a major), so an extension needs the plugin's major it was written for
(a library of its own says so by its `requires:`; our viewers `requires:` Silverware Assets from their release on).

Other functions of the plugins' Space Lua APIs (`silverware.table.evaluate`, `tables`, `onWrite`,
`silverware.database.items`) are documented for scripts in their library pages; they are no extension points.

**Our viewers are the living example** of an extension from outside: Silverware Assets PDF, DOCX and XLSX define their
types by `silverware.assets.defineTypes`, their init pages handing it their module's `types()`
(silverware-assets-pdf/silverware-assets-pdf-init.md), and tell the user where Silverware Assets is missing. Their JS
takes nothing of Silverware Assets but the types of shared/assets.ts.

A plugin of ours may call another's `define…` functions from its pages, as any script may, and check one is there
first (`silverware.assets and silverware.assets.defineTypes`); nothing else of another's Space Lua API
(`scripts/coregate.mjs` `validateOwnApi`, in check-build).

### A type of file, as an extension writes it

Its JS (`Library/me/my-viewer.js`; a renderer as shared/assets.ts' `Renderer`, its icon SVG text, an icon of a set, an emoji or an image's URL):

```js
const MY_TYPE = { name: "myformat", label: "My format", match: { kind: ["file"], ext: ["myf"] }, icon: MY_ICON_SVG, views: { preview: drawPreview } };

export default [MY_TYPE];
```

and its page (`Library/me/My viewer.md`):

```lua
silverware.assets.defineTypes(js.importFromSpace("Library/me/my-viewer.js"))
```

The module is imported once a window, so each load of Space Lua hands the same type over, which Silverware Assets keeps
as it is (no file drawn anew); a type no longer given is taken off as Space Lua has loaded.

### What a function gives back where something does not hold

Three shapes, each kept as released (the public-surface audit's L5, 2026-12-11; no change planned): Silverware Table's
formulas and their API give an error as `{ code, detail }` (`code` a formula's error, `#REF!`, what a cell shows),
Silverware Database's writes `{ problem, cause }` (`problem` what to tell, `cause` the kind), and Silverware Chart's
formats `{ problem }`. A `validate…` check gives its text, `undefined` where it holds. A new function takes the one of
its plugin; a new plugin takes `{ problem }` (with `cause` where a caller tells kinds apart).

## The registry (internal, for our plugins' authors)

- `services` (src/services.ts, exported by the core's `src/api.ts`), one per window: our plugins import it in their JS
  (`import { services } from "silverware-core"`) and take through `startWith` (shared/services.ts). There is no Space
  Lua API of it (`silverware.core.services` was removed, 2026-12-05).
- `services.offer(key, api)`: an API offered by its key. One by a name offered before replaces it.
- `services.whenOffered(key, { by, required }, taken)`: `taken(api)` called now where the API is offered and of a
  version that fits, else as it comes, and again as another replaces it; the function given back stops it. `by` is
  what the user is told the taker is (a plugin's title); `required: true` where it does nothing without it.
- **A key** is `{ name, version, title }`: the name the API is offered by, its version `"major.minor"`, the title of
  what offers it. The offering plugin and its takers each hold the key as they were built: the core compares the
  versions. Within a major an API only adds (a minor); a member changed or taken away is a new major.
- **A version that fits** is the same major and at least the taker's minor. Else the taker is not given it, and once
  Space Lua has loaded the user is told, as the core's gate tells a plugin of another core:
  - `<by> needs <title> <version> or later of its API (it offers <offered>): run Library: Update All, then reload the page`
  - `<by> works with <title>'s API <major>.x only (it offers <offered>): update <by>: run Library: Update All, then reload the page`
  - and where `required` and none is offered: `<by> needs <title> (not installed, or not started): install it with Library: Install, then reload the page`
- **Offers stay, takings last one load.** A plugin's module is evaluated once a window, so it offers once, as it is
  imported. Each load of Space Lua (System: Reload, a settings page saved) ends every taking: each plugin takes again as
  it starts again.

### The services offered today

| Name | Version | Offered by | What (its types) |
| --- | --- | --- | --- |
| `icons` | 1.1 | Silverware Icons | icons drawn and picked: `markup` (an icon of a set an element `<swi-icon>` drawing itself wherever and whenever it is put in, from 1.1), `text`, `pick` (shared/icons.tsx `Icons`) |
| `editor` | 1.0 | Silverware Editor | markdown editors of a field: `create`, `highlightCode` (shared/editor.ts `Editors`) |
| `layout` | 1.0 | Silverware Layout | widgets laid out by their handle: `register(provider)`, `layOutAgain`, `rendered` (shared/layout.ts `Layout`, shared/rendered.ts) |
| `assets` | 1.0 | Silverware Assets | types of file and actions (`types.register`, `actions.register`: Space Lua's `defineTypes` and `defineActions` register there too), and what another plugin's files need (shared/assets.ts `Assets`) |
| `table` | 1.0 | Silverware Table | a text's tables as data, its writes told: `tables(text)`, `onWrite(listener)` giving back its stop (shared/tables.ts `Tables`) |
| `toolbar` | 1.0 | Silverware Toolbar | buttons of a plugin's own: `defineActions(by, definitions)`, kept by who defined them, as the user's custom actions are written; of a name defined twice the last counts, a user's custom action over all, the clash told (shared/toolbar.ts `Toolbar`) |

The types are in shared/ of this repository, beside each key.
