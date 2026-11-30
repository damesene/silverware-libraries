---
tags: meta
---
# Silverware Layout init

What starts [Silverware Layout](silverware-layout.md) in SilverBullet: its settings (shown in the Configuration Manager), the JavaScript loaded (SilverBullet's API it takes from Silverware Core), its command, and the events of its own it follows. It is installed with the library; its Space Lua API is [silverware-layout-api](silverware-layout-api.md).

```space-lua
-- Settings, shown in the Configuration Manager (Configuration: Open)
config.defineCategory({
  name = "Silverware Layout",
  description = "The layout of a page: the width of its text, its widgets' widths and the editor's font size.",
  priority = 3,
})

config.define("silverware.layout", {
  description = "Silverware Layout settings",
  type = "object",
  properties = {
    textWidth = {
      type = "string",
      default = "",
      description = "The width of the text of pages without their own, in px (1100px) or in % of the editor's pane (90%). Empty: your theme's.",
      ui = { category = "Silverware Layout", label = "Default text width", priority = 1 },
    },
    textAlign = {
      type = "string",
      enum = { "center", "left", "left-with-panel" },
      default = "center",
      description = "Where the text of pages without their own alignment stands: centred, at the left, or centred and at the left while a file or an item is open in a side panel (left-with-panel).",
      ui = { category = "Silverware Layout", label = "Default text alignment", priority = 0.95 },
    },
    minPaneWidth = {
      type = "number",
      default = 600,
      description = "Where the editor is narrower than this (px), as on a phone, Silverware Layout sets no width: the text is as wide as the screen.",
      ui = { category = "Silverware Layout", label = "Narrowest editor laid out (px)", priority = 0.9 },
    },
    fontSize = {
      type = "string",
      default = "",
      description = "The editor's font size on every page, in px (18px). Empty: your theme's.",
      ui = { category = "Silverware Layout", label = "Font size", priority = 0.8 },
    },
    fontZoom = {
      type = "object",
      additionalProperties = false,
      properties = {
        enabled = {
          type = "boolean",
          default = true,
          description = "Ctrl + scroll over the page makes its font larger or smaller on this device, as the browser zooms; Ctrl+0 puts it back.",
          ui = { category = "Silverware Layout", label = "Font zoom", priority = 0.7 },
        },
        pinch = {
          type = "boolean",
          default = true,
          description = "A pinch with two fingers makes the font larger or smaller on this device; a tap with two fingers still opens the page picker.",
          ui = { category = "Silverware Layout", label = "Font zoom by a pinch", priority = 0.69 },
        },
        scaleFiles = {
          type = "boolean",
          default = true,
          description = "The files a page shows (images, previews, PDFs) grow and shrink with this device's font zoom, as the text does.",
          ui = { category = "Silverware Layout", label = "Files zoom with the text", priority = 0.68 },
        },
      },
    },
    syntaxMode = {
      type = "object",
      additionalProperties = false,
      properties = {
        hideGrids = {
          type = "boolean",
          default = true,
          description = "Changes SilverBullet's own behaviour. SilverBullet can show a page as plain markdown, without formatting (command Editor: Toggle Markdown Syntax Rendering). It still draws grids there, under their markdown. On: <grid> and <cell> stay plain text, like the rest of the page. Off (SilverBullet's own): the grid is drawn under its markdown.",
          ui = { category = "Silverware Layout", label = "Plain markdown view: hide grids", priority = 0.6 },
        },
      },
    },
    links = {
      type = "object",
      additionalProperties = false,
      properties = {
        clickPlacesCursor = {
          type = "boolean",
          default = true,
          description = "Changes SilverBullet's own behaviour. A link shows as markdown while the cursor is in it, and in the plain markdown view. SilverBullet opens it on a click there too, which makes it hard to edit. On: a click only places the cursor; Ctrl+click opens the link. Off (SilverBullet's own): a click opens it.",
          ui = { category = "Silverware Layout", label = "Links shown as markdown: a click only places the cursor; Ctrl+click opens the link", priority = 0.59 },
        },
      },
    },
    guides = {
      type = "array",
      description = "The widths a drag snaps to and shows a guide at, in px (\"1200px\"), in % of the editor's width (\"80%\"), or full (the editor's width). Set in the settings dialog (Guides), kept in Silverware Layout's own block of the configuration page.",
      items = { type = "string" },
    },
    alignments = {
      type = "object",
      description = "Where each kind of widget stands where it says nothing itself, by its plugin and kind (\"silverware-assets/preview\" = \"right\"): left, center or right. Set in the settings dialog (Alignment), kept in Silverware Layout's own block of the configuration page.",
    },
  },
})

-- Silverware Layout takes SilverBullet's API from Silverware Core; here what is its own
if js and js.window and not silverware_internal.layout.refused then
  local silverwareLayoutJs = js.importFromSpace("Library/damesene/silverware-layout.js")
  -- SilverBullet's editor, space, config and UI API is Silverware Core's, handed over once by its API page (with the
  -- event of the page edited); here what is Silverware Layout's own
  silverwareLayoutJs.start({
    -- A grid's cell: its markdown rendered as SilverBullet renders a page, its embeds expanded, each element marked with
    -- its offset in the text
    renderMarkdown = function(text)
      return markdown.markdownToHtml(text, { expand = true, annotationPositions = true })
    end,
    -- A grid's cell edited in Silverware Editor's editor where it is installed (else a plain text field)
    editor = silverware.editor and silverware.editor.api,
  })
  for _, name in ipairs(silverwareLayoutJs.commandNames()) do
    command.define({
      name = name,
      run = function()
        silverwareLayoutJs.runCommand(name)
      end,
    })
  end
  -- Wrap in grid and Move to grid as buttons of Silverware Toolbar, their mode a parameter (through its public API, where it
  -- is installed and not refused by its gate: its stubs only refuse)
  if silverware.toolbar and silverware.toolbar.defineActions and not (silverware_internal.toolbar and silverware_internal.toolbar.refused) then
    silverware.toolbar.defineActions(silverwareLayoutJs.toolbarActions)
  end
  for _, slash in ipairs(silverwareLayoutJs.slashCommands()) do
    local name = slash.name
    slashCommand.define({
      name = name,
      description = slash.description,
      run = function()
        silverwareLayoutJs.runSlashCommand(name)
      end,
    })
  end
  -- Columns: a grid's lines, from <grid …> alone on its line to the first </grid>, drawn as its cells side by side
  -- (SilverBullet's custom syntax: active once the page is loaded again after it is first defined)
  syntax.define({
    name = "SilverwareLayoutGrid",
    startMarker = "^<grid(\\s[^>]*)?>\\s*$",
    endMarker = "^</grid>\\s*$",
    mode = "block",
    renderClass = "swl-grid-widget",
    renderWidget = function(body, pageName)
      return widget.new({ html = silverwareLayoutJs.renderGrid(body), display = "block" })
    end,
  })
  -- A page indexed: the links in its grids indexed too (SilverBullet's index sees nothing in a grid), so backlinks and
  -- a rename of a page or an attachment find them. SilverBullet clears a page's objects before this event: these
  -- replace, never pile up
  event.listen({
    name = "page:index",
    run = function(event)
      local page = event.data
      local objects = silverwareLayoutJs.gridIndexObjects(page.name, page.text, page.meta and page.meta.lastModified)
      if objects then
        index.indexObjects(page.name, objects)
      end
    end,
  })
  -- Another page opened: its own text width read here from its meta (one call) and handed over, so it is set before
  -- the page is painted (verified: a few ms ahead; read from JS, each call of the bridge a promise, it took frames)
  event.listen({
    name = "editor:pageLoaded",
    run = function()
      local meta = editor.getCurrentPageMeta()
      local layout = meta and meta._layout
      silverwareLayoutJs.pageLoaded(editor.getCurrentPage(), type(layout) == "table" and layout.width or nil, type(layout) == "table" and layout.align or nil)
    end,
  })
end
```
