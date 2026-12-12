---
tags: meta
---
# Silverware Core API

The Space Lua API of [Silverware Core](silverware-core.md): `silverware.core.version`, the version installed, and `silverware.formulas.defineFunctions` and `defineSource` (your own functions and sources for the formulas of Silverware Table and Silverware Database). It is loaded before the Silverware plugins' own API pages, which check it before they start. It is installed with the library; see its page for how each is used.

```space-lua
-- A mistake in a definition, told alike by every Silverware plugin (written by scripts/definenotice.mjs: edit it there,
-- never here): its define… functions hand it what was wrong, shown until it is closed with the pages calling the
-- function and a way there; no error of Lua's, which would stop the rest of the user's script
-- priority: 55
silverware_internal = silverware_internal or {}
silverware_internal.core = silverware_internal.core or {}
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
function silverware_internal.core.definitionProblem(problem, name)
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
-- priority: 60
-- Silverware Core's Space Lua API, loaded before the plugins' API pages (priority 50), whose gates check its version
-- (docs/silverware-core.md, *Loading and the version gate*): silverware.core.version; silverware.formulas.defineFunctions
-- and silverware.formulas.defineSource, see "Your own functions and sources"
silverware = silverware or {}
silverware.core = silverware.core or {}
silverware.formulas = silverware.formulas or {}
if js and js.window then
  local silverwareCoreJs = js.importFromSpace("Library/damesene/silverware-core.js")
  silverware.core.version = silverwareCoreJs.VERSION
  -- The plugins' services to each other, one registry per window (docs/silverware-core.md, *Services* F), internal
  -- between the plugins (their JS imports it): each load takes anew
  silverwareCoreJs.silverBulletLoading()
  -- SilverBullet's API handed to the plugins once (docs/silverware-core.md, *Services* B), first, so nothing after it here
  -- keeps it from them: each plugin's binding takes it from the core, its own init page handing only what is its own
  local configPage = "Library/Config"
  silverwareCoreJs.silverBulletApi({
    getCurrentPage = editor.getCurrentPage,
    getText = editor.getText,
    replaceRange = editor.replaceRange,
    getCursor = editor.getCursor,
    getSelection = editor.getSelection,
    setSelection = editor.setSelection,
    moveCursor = editor.moveCursor,
    focus = editor.focus,
    undo = editor.undo,
    redo = editor.redo,
    reloadUI = editor.reloadUI,
    invokeCommand = editor.invokeCommand,
    getUiOption = editor.getUiOption,
    posAtDOM = editor.posAtDOM,
    navigate = editor.navigate,
    openMentions = editor.openNavigator and function(identity)
      editor.openNavigator("inbox", { dropdown = identity, focus = false })
    end or nil,
    readPage = space.readPage,
    writePage = space.writePage,
    deletePage = space.deletePage,
    listPages = function()
      local names = {}
      for _, page in ipairs(space.listPages()) do
        table.insert(names, page.name)
      end
      return names
    end,
    listDocuments = function()
      local names = {}
      for _, document in ipairs(space.listDocuments()) do
        table.insert(names, document.name)
      end
      return names
    end,
    deleteDocument = space.deleteDocument,
    getDocumentMeta = space.getDocumentMeta,
    getFileMeta = space.getFileMeta,
    readDocument = space.readDocument,
    writeDocument = space.writeDocument,
    listFiles = space.listFiles,
    invokeFunction = system.invokeFunction,
    reloadPage = editor.reloadPage,
    renamePage = function(from, to)
      return system.invokeFunction("index.renamePageCommand", { oldPage = from, page = to })
    end,
    renamePrefix = function(from, to)
      return system.invokeFunction("index.renamePrefixCommand", { oldPrefix = from, newPrefix = to, disableConfirmation = true })
    end,
    queryTag = function(tag)
      return query[[from index.tag(tag)]]
    end,
    awaitIndex = function()
      mq.awaitEmptyQueue("indexQueue")
    end,
    indexIdle = function(done)
      local stats = mq.getQueueStats("indexQueue")
      if stats.queued > 0 then return false end
      if stats.processing == 0 or not done then return stats.processing == 0 end
      -- (A page counted as being indexed whose indexing is known done, `done` the core's: its key and lease's time are
      -- SilverBullet's, `query` indexed by name, a word of Space Lua's queries)
      for _, entry in ipairs(datastore["query"]({ prefix = { "mq", "processing", "indexQueue" } })) do
        local body = entry.value.body
        local path = type(body) == "string" and body or (body and body.path)
        if not path or not entry.value.ts or not done(path, entry.value.ts) then return false end
      end
      return true
    end,
    flash = function(message, type, options)
      if options and options.actions then
        local actions = {}
        for _, action in ipairs(options.actions) do
          local run = action.run
          table.insert(actions, { name = action.name, run = function() run() end })
        end
        editor.flashNotification(message, type, { timeout = options.timeout, actions = actions })
      else
        editor.flashNotification(message, type, options)
      end
    end,
    confirm = editor.confirm,
    prompt = editor.prompt,
    filterBox = function(label, options, hint)
      return editor.filterBox(label, options, "", hint)
    end,
    getConfig = config.get,
    listCommands = system.listCommands,
    -- (Booleans handed over, not a JS object: each option set only where true, none given where neither is)
    renderMarkdown = function(text, expand, positions)
      if not expand and not positions then
        return markdown.markdownToHtml(text)
      end
      local options = {}
      if expand then options.expand = true end
      if positions then options.annotationPositions = true end
      return markdown.markdownToHtml(text, options)
    end,
    -- Written as the Configuration Manager writes it (synced, indexed, the configuration loaded again); `set`: indexed,
    -- not loaded again (which starts every plugin anew), these values set in the configuration as it is
    saveConfigPage = function(text, set)
      space.writePage(configPage, text)
      local ok, err = pcall(function()
        sync.performFileSync(configPage .. ".md")
        mq.send("indexQueue", configPage .. ".md")
        mq.awaitEmptyQueue("indexQueue")
        if set then
          for path, value in pairs(set) do
            config.set(path, value)
          end
        else
          editor.reloadConfigAndCommands()
        end
      end)
      if not ok and set then
        editor.flashNotification("Silverware: the setting is saved in " .. configPage .. ", but indexing it failed (" .. tostring(err) .. ")", "error")
      elseif not ok then
        editor.flashNotification("Silverware: the settings are saved in " .. configPage .. ", but loading them failed (" .. tostring(err) .. "): reload the page", "error")
      end
    end,
  })
  -- The events every plugin follows, told to the core once (a plugin's init page listens only to its own), each with
  -- the page it is of where it has one
  for _, name in ipairs({ "editor:pageLoaded", "editor:pageModified", "page:index", "page:indexed", "page:deleted", "mq:emptyQueue:indexQueue", "system:ready" }) do
    event.listen {
      name = name,
      run = function(e)
        local data = e and e.data
        local page = type(data) == "string" and data or (data and data.name) or nil
        silverwareCoreJs.silverBulletEvent(name, page)
      end,
    }
  end
  -- Space Lua is loaded (again): the definitions of before kept until a script gives them again, those not given again
  -- taken off once Space Lua has loaded (the block at -900)
  silverwareCoreJs.formulasAnew()
  --- Your own functions for formulas (Silverware Table's and Silverware Database's), written in JavaScript in your
  --- space; they replace those defined before. A mistake in one is shown in a notification, the others are defined.
  --- @param definitions table a JS module's functions, e.g. js.importFromSpace("Library/me/functions.js")
  --- @see Library/damesene/silverware-core#Your own functions and sources
  function silverware.formulas.defineFunctions(definitions)
    silverware_internal.core.definitionProblem(silverwareCoreJs.defineFunctions(definitions), "silverware.formulas.defineFunctions")
  end
  --- A source of the space, or a list of them: a table formulas, views and pivots of Silverware Table read as
  --- @name (@tasks[due]). Its data function gives its rows (a query's, usually); it runs now and again a moment
  --- after SilverBullet indexes a page. A mistake is shown, the source keeping the rows it had.
  --- @param definition table { name = "tasks", data = function() … end, columns = { "name", "due" } }, or a list of such
  --- @see Library/damesene/silverware-core#Your own functions and sources
  function silverware.formulas.defineSource(definition)
    silverware_internal.core.definitionProblem(silverwareCoreJs.defineSource(definition), "silverware.formulas.defineSource")
  end
else
  -- Space Lua without a window (no plugin starts): nothing to define
  silverware.core.version = nil
  function silverware.formulas.defineFunctions() end
  function silverware.formulas.defineSource() end
end
```

```space-lua
-- priority: -900
-- Space Lua has loaded (after your scripts, unless they say otherwise): the formulas' functions and sources defined
-- before that no script defined again taken off
if js and js.window then
  js.importFromSpace("Library/damesene/silverware-core.js").formulasDone()
end
```

```space-lua
-- priority: -1000
-- Space Lua has loaded (after every block of ours and, unless they say otherwise, the scripts'): a service a plugin
-- takes that is of a version that does not fit, or that it needs and nobody offered, told once each load
if js and js.window then
  js.importFromSpace("Library/damesene/silverware-core.js").silverBulletLoaded()
end
```
