---
tags: meta
---
# Silverware Core API

The Space Lua API of [Silverware Core](silverware-core.md): `silverware.core.version`, the version installed, and `silverware.formulas.defineFunctions` and `defineSource` (your own functions and sources for the formulas of Silverware Table and Silverware Database). It is loaded before the Silverware plugins' own API pages, which check it before they start. It is installed with the library; see its page for how each is used.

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
  -- The plugins' services to each other, one registry per window (docs/silverware-core.md, *Services* F): what an
  -- extension offers and takes, from its JS (its init page hands this over) or from Space Lua; each load takes anew
  silverwareCoreJs.silverBulletLoading()
  silverware.core.services = silverwareCoreJs.services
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
    indexIdle = function()
      local stats = mq.getQueueStats("indexQueue")
      return stats.queued == 0 and stats.processing == 0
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
  for _, name in ipairs({ "editor:pageLoaded", "editor:pageModified", "page:index", "page:deleted", "mq:emptyQueue:indexQueue", "system:ready" }) do
    event.listen {
      name = name,
      run = function(e)
        local data = e and e.data
        local page = type(data) == "string" and data or (data and data.name) or nil
        silverwareCoreJs.silverBulletEvent(name, page)
      end,
    }
  end
  -- Space Lua is loaded (again): the scripts' definitions replace those of before (kept until then)
  silverwareCoreJs.formulasAnew()
  -- The pages whose space-lua blocks call silverware.formulas.<api> (the definitions do not say where they come from),
  -- each with its first such block's ref (Page@123)
  local function callers(api)
    local pages = {}
    local seen = {}
    for _, block in ipairs(query[[from index.tag "space-lua"]]) do
      local calls = string.find(block.script, "silverware.formulas." .. api .. "(", 1, true)
      local defines = string.find(block.script, "function silverware.formulas." .. api, 1, true)
      -- Its ref is the page and where the block starts (Page@123)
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
  -- The others are defined; a mistake is shown until it is closed, with where it may come from and a way there,
  -- the rest of the script goes on
  local function shown(problem, api)
    if problem then
      local pages = callers(api)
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
        problem = problem .. " Search the space for silverware.formulas." .. api .. " to find the script."
      end
      editor.flashNotification(problem, "error", { timeout = 0, actions = actions })
    end
  end
  --- Your own functions for formulas (Silverware Table's and Silverware Database's), written in JavaScript in your
  --- space; they replace those defined before. A mistake in one is shown in a notification, the others are defined.
  --- @param definitions table a JS module's functions, e.g. js.importFromSpace("Library/me/functions.js")
  --- @see Library/damesene/silverware-core#Your own functions and sources
  function silverware.formulas.defineFunctions(definitions)
    shown(silverwareCoreJs.defineFunctions(definitions), "defineFunctions")
  end
  --- A source of the space: a table formulas, views and pivots of Silverware Table read as @name (@tasks[due]).
  --- Its data function gives its rows (a query's, usually); it runs now and again a moment after SilverBullet
  --- indexes a page. A mistake is shown, the source keeping the rows it had.
  --- @param definition table { name = "tasks", data = function() … end, columns = { "name", "due" } }
  --- @see Library/damesene/silverware-core#Your own functions and sources
  function silverware.formulas.defineSource(definition)
    shown(silverwareCoreJs.defineSource(definition), "defineSource")
  end
else
  -- Space Lua without a window (no plugin starts): nothing to define
  silverware.core.version = nil
  silverware.core.services = nil
  function silverware.formulas.defineFunctions() end
  function silverware.formulas.defineSource() end
end
```

```space-lua
-- priority: -1000
-- Space Lua has loaded (after every block of ours and, unless they say otherwise, the scripts'): a service a plugin or an
-- extension takes that is of a version that does not fit, or that it needs and nobody offered, told once each load
if js and js.window then
  js.importFromSpace("Library/damesene/silverware-core.js").silverBulletLoaded()
end
```
