---
name: Library/damesene/silverware-core
tags: meta/library
version: 1.0.0
description: "Silverware Core: what the Silverware plugins share in a window. Installed with them; nothing on its own."
files:
- silverware-core.js
- silverware-core-formulas.js
- silverware-core-api.md
- silverware-core-style.md
---
# Silverware Core

What the Silverware plugins share while they run: one copy for every plugin in the window, so they work together. It does nothing on its own, and you need not install it yourself: each Silverware plugin installs it with itself.

## Where a plugin says it needs a newer Silverware Core

A plugin built for a newer Silverware Core than the one installed does not start, and says so in a notification ("Silverware Table needs Silverware Core 1.1 or later (installed 1.0.0)"). Its Space Lua functions say the same where a script calls them. To fix it:

1. Run **Library: Update All** (updating one plugin alone leaves Silverware Core as it was).
2. Reload the page: an updated Silverware Core is loaded only by a reload of the browser.

The same holds where Silverware Core is missing: Library: Update All installs it.

## Your own functions and sources

Formulas in Silverware Table's tables and Silverware Database's formula properties call the same functions, so a function of yours is defined once for both. In a `space-lua` block on a page under `Library/` (a block with a priority of its own must have one below 50):

```lua
silverware.formulas.defineFunctions(js.importFromSpace("Library/me/functions.js"))
silverware.formulas.defineSource({ name = "tasks", data = function() return query[[from t = index.tag "task" select { name = t.name, due = t.due }]] end })
```

* `silverware.formulas.defineFunctions` takes your functions written in JavaScript in a file of your space: how they are written is on Silverware Table's page, *Custom functions*. `=VAT([@price])` then works in a table and in a database's formula alike.
* `silverware.formulas.defineSource` gives the formulas a table of the space built from a query, read as `@tasks`: see Silverware Table's page, *Sources of the space*. Silverware Table reads sources; a database's formulas do not.
* A mistake is shown in a notification until you close it, with the pages calling the function; the rest is defined. Both are defined again whenever SilverBullet loads Space Lua again.
* `silverware.table.defineFunctions` and `silverware.table.defineSource` are their old names: they still work, but are deprecated and will be removed in a later major version.
