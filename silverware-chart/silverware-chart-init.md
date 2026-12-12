---
tags: meta
---
# Silverware Chart init

What starts [Silverware Chart](silverware-chart.md) in SilverBullet: its settings (shown in the Configuration Manager), the JavaScript loaded (SilverBullet's API it takes from Silverware Core), a code widget for each language charts are written in and its commands. It is installed with the library; its Space Lua API is [silverware-chart-api](silverware-chart-api.md).

```space-lua
-- priority: -10
-- (After the libraries of priority 0, SilverBullet's Mermaid among them: the code widgets defined here are the ones
-- used, and what drew a language before is kept to draw what is no chart)
config.defineCategory {
  name = "Silverware Chart",
  description = "Charts written as Mermaid, drawn with Chart.js.",
  priority = 3,
}

config.define("silverware.chart", {
  description = "Silverware Chart settings",
  type = "object",
  properties = {
    height = {
      type = "string",
      default = "300px",
      description = "For a chart whose block sets no height: a number is pixels, or CSS such as 20em.",
      ui = { category = "Silverware Chart", label = "Default height", priority = 1 },
    },
    modules = {
      type = "object",
      additionalProperties = false,
      properties = {
        mermaid = { type = "object", additionalProperties = false, properties = { enabled = { type = "boolean", default = true, description = "Draws ```mermaid blocks of xychart-beta and pie as charts.", ui = { category = "Silverware Chart", label = "Mermaid charts", priority = 0.9 } } } },
        types = { type = "object", additionalProperties = false, properties = { enabled = { type = "boolean", default = true, description = "Bar, line, area, scatter, pie, doughnut, polar area and radar.", ui = { category = "Silverware Chart", label = "Built-in chart types", priority = 0.8 } } } },
        settings = { type = "object", additionalProperties = false, properties = { enabled = { type = "boolean", default = true, description = "What a chart's own Settings… dialog offers: its title, height, legend and axes, the rows of its table, each series' name, color and look.", ui = { category = "Silverware Chart", label = "Each chart's Settings…", priority = 0.75 } } } },
        tables = { type = "object", additionalProperties = false, properties = { enabled = { type = "boolean", default = true, description = "A markdown table as a chart's data (above or below the chart, or under a heading, on this page or another), followed as you edit it.", ui = { category = "Silverware Chart", label = "Tables as data", priority = 0.7 } } } },
        silverwareTable = { type = "object", additionalProperties = false, properties = { enabled = { type = "boolean", default = true, description = "Where Silverware Table is installed: a table it names as a chart's data, the chart's data written with each edit of the table.", ui = { category = "Silverware Chart", label = "Silverware Table's tables", priority = 0.6 } } } },
        insert = { type = "object", additionalProperties = false, properties = { enabled = { type = "boolean", default = true, description = "The command Silverware Chart: Insert chart and the slash command /chart.", ui = { category = "Silverware Chart", label = "Insert a chart", priority = 0.5 } } } },
      },
    },
  },
})

-- Silverware Chart takes SilverBullet's API from Silverware Core, and Silverware Table's and Silverware Layout's from the
-- core's services, where they are installed
if js and js.window and not silverware_internal.chart.refused then
  local silverwareChartJs = js.importFromSpace("Library/damesene/silverware-chart.js")
  silverwareChartJs.start()
  -- The commands and slash commands of the modules turned on
  for _, name in ipairs(silverwareChartJs.commandNames()) do
    command.define {
      name = name,
      run = function()
        silverwareChartJs.runCommand(name)
      end,
    }
  end
  -- Its settings dialog, as every plugin's Settings (the same settings are in the Configuration Manager too)
  command.define {
    name = "Silverware Chart: Settings",
    run = function()
      silverwareChartJs.openSettings()
    end,
  }
  for _, slash in ipairs(silverwareChartJs.slashCommandNames()) do
    local name = slash.name
    slashCommand.define {
      name = name,
      description = slash.description,
      run = function()
        silverwareChartJs.runSlashCommand(name)
      end,
    }
  end
  -- A code widget for each language a format reads; a block that is no chart goes to what drew that language before
  -- (never ours: SilverBullet clears the configuration each time it loads Space Lua, so each load defines it anew)
  for _, language in ipairs(silverwareChartJs.languages()) do
    local before = config.get({ "codeWidgets", language }, nil)
    codeWidget.define {
      language = language,
      render = function(body, pageName)
        local element = silverwareChartJs.render(language, body, pageName)
        if element then
          return widget.new { html = element, display = "block", cssClasses = { "swc-widget" } }
        end
        if before and before.render then
          return before.render(body, pageName)
        end
        return widget.new { html = silverwareChartJs.codeBlock(language, body), display = "block" }
      end,
    }
  end
end
```
