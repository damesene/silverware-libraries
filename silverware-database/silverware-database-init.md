---
tags: meta
---
# Silverware Database init

What starts [Silverware Database](silverware-database.md) in SilverBullet: its settings (shown in the Configuration Manager), the JavaScript loaded (SilverBullet's API it takes from Silverware Core), the code widget drawing each `silverware-database` block and its commands. It is installed with the library; its Space Lua API is [silverware-database-api](silverware-database-api.md).

```space-lua
-- priority: -10

-- (After the API page, priority 50, and the user's scripts, priority 0: their views and types are defined by now)
config.defineCategory {
  name = "Silverware Database",
  description = "Databases of pages, shown in your pages by views.",
  priority = 3,
}

config.define("silverware.database", {
  description = "Silverware Database settings",
  type = "object",
  properties = {
    -- Each view's own settings, by its name (enabled, and those the view declares): silverware.database.views.<view>.<key>
    views = { type = "object", additionalProperties = true },
    -- How many items a view (each group of it) shows at first, and Load more shows more by: 10 to 10,000, 50 by default
    -- (one outside the range taken as 50)
    pageSize = { type = "number" },
  },
})

-- SilverBullet's editor, space, index, config and UI API is Silverware Core's, handed over once by its API page (with the
-- index's events); here the other plugins' APIs, its commands and its widget
if js and js.window and not silverware_internal.database.refused then
  local silverwareDatabaseJs = js.importFromSpace("Library/damesene/silverware-database.js")
  -- Silverware Icons, Editor, Layout and Assets taken from Silverware Core's services, where they are installed: items'
  -- and properties' icons drawn and picked, an item's content edited in Silverware Editor (else a plain text field), the
  -- places laid out at the width their blocks keep, the files an item's content embeds drawn in the peek's field as the
  -- page draws them (else images alone)
  silverwareDatabaseJs.start()
  for _, name in ipairs(silverwareDatabaseJs.commandNames()) do
    command.define {
      name = name,
      run = function()
        silverwareDatabaseJs.runCommand(name)
      end,
    }
  end
  -- The slash commands (/database), each running a command
  for _, slash in ipairs(silverwareDatabaseJs.slashCommands()) do
    local name = slash.command
    slashCommand.define {
      name = slash.name,
      description = slash.description,
      run = function()
        silverwareDatabaseJs.runCommand(name)
      end,
    }
  end
  codeWidget.define {
    language = "silverware-database",
    render = function(body, pageName)
      return widget.new { html = silverwareDatabaseJs.render(body, pageName), display = "block", cssClasses = { "swd-widget" } }
    end,
  }
end
```
