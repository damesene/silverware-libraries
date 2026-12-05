# Silverware Core: extending the plugins (2026-12-05)

How anyone's extension (a script of a space, a library of someone else's) uses the Silverware plugins' APIs and offers
its own: Silverware Core's services (docs/silverware-core.md, *Services* F; silverware-core/src/services.ts). The one
public way, the plugins of this repository included: they take each other's APIs exactly as an extension does, so their
code is the example (a viewer: silverware-assets-pdf/src/index.ts; a widget laid out: Silverware Chart's
`layout.register`; icons: Silverware Toolbar's `start`).

For extension authors, kept here and not in a library page (the user's decision, 2026-12-04). Built in step 8 of
docs/silverware-core-work.md; its decisions there.

## The registry

- `silverware.core.services` (Space Lua, the core's API page, priority 60) is the core's registry, one per window. Its
  JS is the same object: an extension's init page hands it to its own module.
- `services.offer(key, api)`: an API offered by its key. One by a name offered before replaces it.
- `services.whenOffered(key, { by, required }, taken)`: `taken(api)` called now where the API is offered and of a
  version that fits, else as it comes, and again as another replaces it; the function given back stops it. `by` is
  what the user is told the taker is (a plugin's title, an extension's name); `required: true` where it does nothing
  without it.
- **A key** is `{ name, version, title }`: the name the API is offered by, its version `"major.minor"`, the title of
  what offers it (for what the user is told). The offering plugin and its takers each hold the key as they were built:
  the core compares the versions. Within a major an API only adds (a minor); a member changed or taken away is a new
  major.
- **A version that fits** is the same major and at least the taker's minor. Else the taker is not given it, and once
  Space Lua has loaded the user is told, as the core's gate tells a plugin of another core:
  - `<by> needs <title> <version> or later of its API (it offers <offered>): run Library: Update All, then reload the page`
  - `<by> works with <title>'s API <major>.x only (it offers <offered>): update <by>: run Library: Update All, then reload the page`
  - and where `required` and none is offered: `<by> needs <title> (not installed, or not started): install it with Library: Install, then reload the page`
- **Offers stay, takings last one load.** A plugin's module is evaluated once a window, so it offers once, as it is
  imported. Each load of Space Lua (System: Reload, a settings page saved) ends every taking: each plugin and script
  takes again as it starts again. A taking in Space Lua belongs in a block of priority 60 or under (the default, 0, is
  fine): one of a higher priority runs before the core clears the takings.

## The services offered today

| Name | Version | Offered by | What (its types) |
| --- | --- | --- | --- |
| `icons` | 1.0 | Silverware Icons | icons drawn and picked: `markup`, `text`, `pick` (shared/icons.ts `Icons`) |
| `editor` | 1.0 | Silverware Editor | markdown editors of a field: `create`, `highlightCode` (shared/editor.ts `Editors`) |
| `layout` | 1.0 | Silverware Layout | widgets laid out by their handle: `register(provider)`, `layOutAgain`, `rendered` (shared/layout.ts `Layout`, shared/rendered.ts) |
| `assets` | 1.0 | Silverware Assets | types of file and actions: `types.register`, `actions.register`, and what another plugin's files need (shared/assets.ts `Assets`) |
| `table` | 1.0 | Silverware Table | a text's tables as data, its writes told: `tables(text)`, `onWrite(listener)` giving back its stop (shared/tables.ts `Tables`) |
| `toolbar` | 1.0 | Silverware Toolbar | buttons of one's own: `defineActions(by, definitions)`, kept by who defined them, as the user's custom actions are written; of a name defined twice the last counts, a user's custom action over all, the clash told (shared/toolbar.ts `Toolbar`) |

The types are in shared/ of this repository, beside each key. A TypeScript extension may copy them; its key's version is
the one it was written for.

## Examples

A viewer of a kind of file, through Silverware Assets (its JS, `Library/me/my-viewer.js`):

```js
const ASSETS = { name: "assets", version: "1.0", title: "Silverware Assets" };

export function start(services) {
  services.whenOffered(ASSETS, { by: "My viewer", required: true }, (assets) => {
    // (Its icon an image's URL or SVG text; its renderers as shared/assets.ts' `Renderer`)
    assets.types.register({ name: "myformat", match: { ext: ["myf"] }, icon: MY_ICON_SVG, views: { preview: drawPreview } });
  });
}
```

and its page (`Library/me/My viewer.md`):

```lua
if js and js.window and silverware.core.services then
  js.importFromSpace("Library/me/my-viewer.js").start(silverware.core.services)
end
```

A service of one's own, offered from Space Lua and taken by another script:

```lua
local GREETER = { name = "my-greeter", version = "1.0", title = "My greeter" }
silverware.core.services.offer(GREETER, { greet = function(who) return "hello " .. who end })
silverware.core.services.whenOffered(GREETER, { by = "My script" }, function(api)
  print(api.greet("you"))
end)
```

A button on Silverware Toolbar's bar (its JS):

```js
const TOOLBAR = { name: "toolbar", version: "1.0", title: "Silverware Toolbar" };

export function start(services) {
  services.whenOffered(TOOLBAR, { by: "My extension" }, (toolbar) => {
    const problem = toolbar.defineActions("My extension", [{ name: "myShout", label: "Shout", icon: "lucide:megaphone", edit: (context) => ({ from: context.from, to: context.to, text: context.text.slice(context.from, context.to).toUpperCase() }) }]);
    if (problem) console.error(problem);
  });
}
```

## What is not here yet

- The services' keys as a package of types to install: today the types are this repository's shared/ files.
