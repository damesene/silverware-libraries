---
tags: meta
---
# Silverware Database API

The Space Lua API of [Silverware Database](silverware-database.md): `silverware.database.items` (a database's items, its formulas' values among them), `silverware.database.defineViews` (your own views), `silverware.database.defineTypes` (your own property types) and `silverware.database.defineConverters` (your own converters of selected text). It is loaded before your scripts, so they can call it. It is installed with the library; see its page for how it is used, and [silverware-database-init](silverware-database-init.md) for what starts Silverware Database.

```space-lua
-- A mistake in a definition, told alike by every Silverware plugin (written by scripts/definenotice.mjs: edit it there,
-- never here): its define… functions hand it what was wrong, shown until it is closed with the pages calling the
-- function and a way there; no error of Lua's, which would stop the rest of the user's script
-- priority: 55
silverware_internal = silverware_internal or {}
silverware_internal.database = silverware_internal.database or {}
-- The pages whose space-lua blocks call the function (a definition does not say where it comes from), each with its
-- first such block's ref (Page@123)
local function callers(name)
  local pages = {}
  local seen = {}
  for _, block in ipairs(query[[from index.tag "space-lua"]]) do
    -- (A call with parentheses, or with a table alone, Lua's `f { … }`)
    local calls = string.find(block.script, name .. "(", 1, true) or string.find(block.script, name .. " {", 1, true) or string.find(block.script, name .. "{", 1, true)
    local defines = string.find(block.script, "function " .. name, 1, true)
    local page = block.ref
    local at = string.find(page, "@", 1, true)
    while at do
      local next = string.find(page, "@", at + 1, true)
      if not next then break end
      at = next
    end
    if at then page = string.sub(page, 1, at - 1) end
    if calls and not defines and not seen[page] then
      seen[page] = true
      pages[#pages + 1] = { name = page, ref = block.ref }
    end
  end
  return pages
end
-- What a define… function's JS said was wrong (nothing: all is well), name the function's whole name
function silverware_internal.database.definitionProblem(problem, name)
  if not problem then return end
  local pages = callers(name)
  local names = {}
  local actions = {}
  for i, page in ipairs(pages) do
    names[i] = page.name
    if i <= 3 then
      actions[#actions + 1] = { name = "Open " .. page.name, run = function() editor.navigate(page.ref) end }
    end
  end
  if #pages > 0 then
    problem = problem .. " Called on " .. table.concat(names, ", ") .. "."
  else
    problem = problem .. " Search the space for " .. name .. " to find the script."
  end
  -- (No actions where no page was found: an empty Lua table reaches SilverBullet as an object, not a list)
  local options = { timeout = 0 }
  if #actions > 0 then options.actions = actions end
  editor.flashNotification(problem, "error", options)
end
```

```space-lua
-- Silverware Core's gate (written by scripts/coregate.mjs: edit it there, never here), before the plugin's own blocks (priority
-- 55: after the core's API page, 60, before the plugins' API pages, 50): Silverware Database starts only with a core of major
-- 1, minor 0 or later; else it says so once, its API's functions say the same, its blocks do nothing
-- priority: 55
silverware = silverware or {}
silverware_internal = silverware_internal or {}
silverware_internal.database = silverware_internal.database or {}
silverware_internal.database.refused = nil
if js and js.window then
  local ok, core = pcall(js.importFromSpace, "Library/damesene/silverware-core.js")
  local installed = ok and core and core.VERSION or nil
  local problem = nil
  if not installed then
    problem = "Silverware Database needs Silverware Core 1.0 or later (not installed): run Library: Update All, then reload the page"
  else
    local major, minor = string.match(installed, "^(%d+)%.(%d+)%.")
    major, minor = tonumber(major), tonumber(minor)
    if not major or not minor or major < 1 or (major == 1 and minor < 0) then
      problem = "Silverware Database needs Silverware Core 1.0 or later (installed " .. installed .. "): run Library: Update All, then reload the page"
    elseif major > 1 then
      problem = "Silverware Database works with Silverware Core 1.x only (installed " .. installed .. "): update Silverware Database: run Library: Update All, then reload the page"
    end
  end
  if problem then
    silverware_internal.database.refused = problem
    editor.flashNotification(problem, "error")
    -- Its API's functions refuse with the same message, so a script calling one says why
    local function refused() error(problem) end
    silverware.database = {}
    silverware.database.items = refused
    silverware.database.defineViews = refused
    silverware.database.defineTypes = refused
    silverware.database.defineConverters = refused
    -- The core missing, its own API with it: silverware.formulas' functions refuse alike (the first gate's message)
    if not installed and not silverware.formulas then
      silverware.formulas = { defineFunctions = refused, defineSource = refused }
    end
  end
end
```

```space-lua
-- priority: 50
-- Silverware Database's Space Lua API, loaded before your scripts: see "Your own views and types"
silverware = silverware or {}
silverware.database = silverware.database or {}
if js and js.window and not silverware_internal.database.refused then
  local silverwareDatabaseJs = js.importFromSpace("Library/damesene/silverware-database.js")
  -- Space Lua is loaded (again): the definitions of before kept until a script gives them again, those not given again
  -- taken off once Space Lua has loaded (the block at -900)
  silverwareDatabaseJs.resetDefinitions()
  --- A database's items, in their order by hand: each its values by their properties' keys (a formula's
  --- calculated, an error's as its code: "#DIV/0!"; Created and Modified among them), its name and its page (ref).
  --- @param id string the database's id, as its block names it (id: tasks)
  --- @return table? the items, a list; nil where there is no such database, or not yet (Silverware Database
  --- starting, the index not having it yet: a ${…} is shown anew once it has it)
  --- @see Library/damesene/silverware-database#Reading a database from Space Lua
  function silverware.database.items(id)
    return silverwareDatabaseJs.items(id)
  end
  --- Your own views, from a JS module of the space; a mistake is shown, the others are defined.
  --- @param definitions table a JS module's views, e.g. js.importFromSpace("Library/me/board.js")
  --- @see Library/damesene/silverware-database#Your own views and types
  function silverware.database.defineViews(definitions)
    silverware_internal.database.definitionProblem(silverwareDatabaseJs.defineViews(definitions), "silverware.database.defineViews")
  end
  --- Your own property types, from a JS module of the space; a mistake is shown, the others are defined.
  --- @param definitions table a JS module's types, e.g. js.importFromSpace("Library/me/rating.js")
  --- @see Library/damesene/silverware-database#Your own views and types
  function silverware.database.defineTypes(definitions)
    silverware_internal.database.definitionProblem(silverwareDatabaseJs.defineTypes(definitions), "silverware.database.defineTypes")
  end
  --- Your own converters of selected text into a database, from a JS module of the space; a mistake is shown, the others are defined.
  --- @param definitions table a JS module's converters, e.g. js.importFromSpace("Library/me/converters.js")
  --- @see Library/damesene/silverware-database#Your own views and types
  function silverware.database.defineConverters(definitions)
    silverware_internal.database.definitionProblem(silverwareDatabaseJs.defineConverters(definitions), "silverware.database.defineConverters")
  end
elseif not silverware_internal.database.refused then
  -- Space Lua without a window (nothing to draw): nothing to define, no database read
  function silverware.database.items() return nil end
  function silverware.database.defineViews() end
  function silverware.database.defineTypes() end
  function silverware.database.defineConverters() end
end
```

```space-lua
-- priority: -900
-- Space Lua has loaded (after your scripts, unless they say otherwise): what Silverware Database defined before that no
-- script defined again taken off
if js and js.window and not silverware_internal.database.refused then
  js.importFromSpace("Library/damesene/silverware-database.js").definitionsDone()
end
```
