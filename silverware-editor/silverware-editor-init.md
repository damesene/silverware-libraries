---
tags: meta
---
# Silverware Editor init

What starts [Silverware Editor](silverware-editor.md) in SilverBullet: the space's pages taken from Silverware Core (for links completed as you type `[[`), the editor loaded when the browser is idle. It is installed with the library; its Space Lua API is [silverware-editor-api](silverware-editor-api.md).

```space-lua
if js and js.window and not silverware_internal.editor.refused then
  local silverwareEditorJs = js.importFromSpace("Library/damesene/silverware-editor.js")
  -- SilverBullet's space (its pages, offered as a link is typed) is Silverware Core's, handed over once by its API page
  silverwareEditorJs.init({
    -- SilverBullet takes Ctrl+Z (Ctrl+Y) at the window and holds them back (2.12.1): our editors undo at the window too
    historyAtWindow = true,
  })
end
```
