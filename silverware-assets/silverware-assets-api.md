---
tags: meta
---
# Silverware Assets API

The Space Lua API of [Silverware Assets](silverware-assets.md): `silverware.assets.defineTypes` and `silverware.assets.defineActions` (your own types of file and actions on files). It is loaded before your scripts and before the other plugins start, so they can call it. It is installed with the library; see its page for how each is used.

```space-lua
-- A mistake in a definition, told alike by every Silverware plugin (written by scripts/definenotice.mjs: edit it there,
-- never here): its define… functions hand it what was wrong, shown until it is closed with the pages calling the
-- function and a way there; no error of Lua's, which would stop the rest of the user's script
-- priority: 55
silverware_internal = silverware_internal or {}
silverware_internal.assets = silverware_internal.assets or {}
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
function silverware_internal.assets.definitionProblem(problem, name)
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
-- 55: after the core's API page, 60, before the plugins' API pages, 50): Silverware Assets starts only with a core of major
-- 1, minor 0 or later; else it says so once, its API's functions say the same, its blocks do nothing
-- priority: 55
silverware = silverware or {}
silverware_internal = silverware_internal or {}
silverware_internal.assets = silverware_internal.assets or {}
silverware_internal.assets.refused = nil
if js and js.window then
  local ok, core = pcall(js.importFromSpace, "Library/damesene/silverware-core.js")
  local installed = ok and core and core.VERSION or nil
  local problem = nil
  if not installed then
    problem = "Silverware Assets needs Silverware Core 1.0 or later (not installed): run Library: Update All, then reload the page"
  else
    local major, minor = string.match(installed, "^(%d+)%.(%d+)%.")
    major, minor = tonumber(major), tonumber(minor)
    if not major or not minor or major < 1 or (major == 1 and minor < 0) then
      problem = "Silverware Assets needs Silverware Core 1.0 or later (installed " .. installed .. "): run Library: Update All, then reload the page"
    elseif major > 1 then
      problem = "Silverware Assets works with Silverware Core 1.x only (installed " .. installed .. "): update Silverware Assets: run Library: Update All, then reload the page"
    end
  end
  if problem then
    silverware_internal.assets.refused = problem
    editor.flashNotification(problem, "error")
    -- Its API's functions refuse with the same message, so a script calling one says why
    local function refused() error(problem) end
    silverware.assets = {}
    silverware.assets.defineTypes = refused
    silverware.assets.defineActions = refused
    -- The core missing, its own API with it: silverware.formulas' functions refuse alike (the first gate's message)
    if not installed and not silverware.formulas then
      silverware.formulas = { defineFunctions = refused, defineSource = refused }
    end
  end
end
```

```space-lua
-- priority: 50
-- Silverware Assets' Space Lua API, loaded before your scripts (priority 0 unless they say otherwise) and the other
-- plugins' init pages: silverware.assets.defineTypes and silverware.assets.defineActions, your own types of file and
-- actions on files (the module imported also offers what the other Silverware plugins use through Silverware Core's
-- services, once per window)
silverware = silverware or {}
silverware.assets = silverware.assets or {}
if js and js.window and not silverware_internal.assets.refused then
  local silverwareAssetsJs = js.importFromSpace("Library/damesene/silverware-assets.js")
  -- Space Lua is loaded (again): the definitions of before kept until a script gives them again (a type given alike
  -- kept as it is, no file drawn anew), those not given again taken off once Space Lua has loaded
  silverwareAssetsJs.resetDefinitions()
  --- Your own types of file (how the files of a kind are drawn: an icon, a preview, a full view), written in
  --- JavaScript in your space; one of a built-in type's name replaces it. A mistake in one is shown in a
  --- notification, the others are defined.
  --- @param definitions table a JS module's types, e.g. js.importFromSpace("Library/me/types.js")
  --- @see Library/damesene/silverware-assets#Your own types and actions
  function silverware.assets.defineTypes(definitions)
    silverware_internal.assets.definitionProblem(silverwareAssetsJs.defineTypes(definitions), "silverware.assets.defineTypes")
  end
  --- Your own actions on files (in a file's menu, and for a click on it where they fit), written in JavaScript in
  --- your space; one of a built-in action's name replaces it. A mistake in one is shown in a notification, the
  --- others are defined.
  --- @param definitions table a JS module's actions, e.g. js.importFromSpace("Library/me/actions.js")
  --- @see Library/damesene/silverware-assets#Your own types and actions
  function silverware.assets.defineActions(definitions)
    silverware_internal.assets.definitionProblem(silverwareAssetsJs.defineActions(definitions), "silverware.assets.defineActions")
  end
elseif not silverware_internal.assets.refused then
  -- Space Lua without a window (no file to draw): nothing to define
  function silverware.assets.defineTypes() end
  function silverware.assets.defineActions() end
end
```

```space-lua
-- priority: -900
-- Space Lua has loaded (after your scripts, unless they say otherwise): the types and actions defined before that no
-- script defined again taken off, what they replaced back
if js and js.window and not silverware_internal.assets.refused then
  js.importFromSpace("Library/damesene/silverware-assets.js").definitionsDone()
end
```
