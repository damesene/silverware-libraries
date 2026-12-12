---
tags: meta
---
# Silverware Assets XLSX init

What starts [Silverware Assets XLSX](silverware-assets-xlsx.md) in SilverBullet: the JavaScript loaded and handed Silverware Assets' API, with which it registers how an Excel workbook is drawn. It is installed with the library.

```space-lua
-- Silverware Core's gate (written by scripts/coregate.mjs: edit it there, never here), before the plugin's own blocks (priority
-- 55: after the core's API page, 60, before the plugins' API pages, 50): Silverware Assets XLSX starts only with a core of major
-- 1, minor 0 or later; else it says so once, its API's functions say the same, its blocks do nothing
-- priority: 55
silverware = silverware or {}
silverware_internal = silverware_internal or {}
silverware_internal.assets_xlsx = silverware_internal.assets_xlsx or {}
silverware_internal.assets_xlsx.refused = nil
if js and js.window then
  local ok, core = pcall(js.importFromSpace, "Library/damesene/silverware-core.js")
  local installed = ok and core and core.VERSION or nil
  local problem = nil
  if not installed then
    problem = "Silverware Assets XLSX needs Silverware Core 1.0 or later (not installed): run Library: Update All, then reload the page"
  else
    local major, minor = string.match(installed, "^(%d+)%.(%d+)%.")
    major, minor = tonumber(major), tonumber(minor)
    if not major or not minor or major < 1 or (major == 1 and minor < 0) then
      problem = "Silverware Assets XLSX needs Silverware Core 1.0 or later (installed " .. installed .. "): run Library: Update All, then reload the page"
    elseif major > 1 then
      problem = "Silverware Assets XLSX works with Silverware Core 1.x only (installed " .. installed .. "): update Silverware Assets XLSX: run Library: Update All, then reload the page"
    end
  end
  if problem then
    silverware_internal.assets_xlsx.refused = problem
    editor.flashNotification(problem, "error")
  end
end
```

```space-lua
-- Silverware Assets XLSX draws workbooks through Silverware Assets' public Space Lua API (silverware.assets.defineTypes, as
-- anyone's script would): without it, nothing is drawn, and you are told it is needed
if js and js.window and not silverware_internal.assets_xlsx.refused then
  local types = js.importFromSpace("Library/damesene/silverware-assets-xlsx.js").types()
  -- (Silverware Assets refused by its gate: its functions refuse, having said why)
  if not (silverware.assets and silverware.assets.defineTypes) or not pcall(silverware.assets.defineTypes, types) then
    editor.flashNotification("Silverware Assets XLSX needs Silverware Assets (not installed, or not started): install it with Library: Install, then reload the page", "error")
  end
end
```
