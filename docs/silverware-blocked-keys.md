# SilverBullet's shortcuts where a plugin keeps them

Status: reference

A plugin's surface stops the keys it gets, so SilverBullet does not act on them: a grid's cell edited (Silverware
Layout), a database's peek (Silverware Database), a document's reader (Silverware Assets DOCX and XLSX, in the page or in
Silverware Assets' side panel). SilverBullet's shortcuts do nothing there, and a user pressing one sees nothing happen.
Decided with the user (2026-11-16): such a key is told in SilverBullet's notification, short, the command named:
"Open Command Palette doesn't work here". Only told, nothing offered to run it; the user learns what works where.

## Probed (SilverBullet 2.12.1, 2026-11-16)

- `system.listCommands()` lists every command, 172 in a fresh space, each with `key` and `mac` (a string or a list) where
  it has a shortcut. 45 of them are CodeMirror's editing ("Editor: Cursor Line Up" on ArrowUp, "Editor: Insert Newline"
  on Enter): what a field does itself, never told. The other 38 are SilverBullet's and the plugins' own (Ctrl-/, Ctrl-k,
  Ctrl-b, Alt-ArrowLeft…), some a sequence of two (`Ctrl-q q`, `Mod-. k`). The user's `shortcuts` setting was none there.
- SilverBullet takes its shortcuts at the document: Ctrl+K in a field outside the editor opens the page picker, in one
  whose keydown is stopped it does not. So every key a surface of ours stops is kept from SilverBullet.

## How

- `shared/silverbullet/keptkeys.ts` (generic, knows no surface): `keptKeys`, given how to read the commands (the core's
  host's `commands()`, SilverBullet's `system.listCommands()`) and how to tell (its `platform.ui.notify`), a function a
  surface calls with each key it stops.
  Told only where the key is a command's shortcut (the first key of a sequence: the commands it starts named, or "<key>
  shortcuts" where several), on its keydown alone, the field did not take it (`defaultPrevented`: CodeMirror's own
  keys, Esc, a toolbar's shortcut), not AltGr typing, nor a key a browser's own text field does itself (`textFieldKey`),
  once per key whichever surface tells it (marked on the event), the same message not again within 2 s. The commands
  read once, again after 30 s (Space Lua loaded again adds or changes them); a reading that failed is not kept. Without
  a way to read them (another host, the playground) nothing is told.
- `shared/keys.ts`: `keyMatches` (moved from shared/editor.ts, its users importing it from here) also takes a key by its key code
  where Ctrl, Alt or Cmd is held, as CodeMirror's keymaps (SilverBullet's) do: `Ctrl-Shift-8` where the key typed is
  `*`. Shift as named, never Ctrl with Alt off a Mac (AltGr typing).
- Silverware Layout: `GridHost.keyKept`, made by its binding (host/silverbullet/grid.ts) of the core's host, the cell's
  field's element telling each key it stopped (a listener of its own on that element: it runs after the editor's, which
  stops it).
- Silverware Core: every overlay of its stack (a dialog, a menu, a side panel: a database's peek among them) keeps every
  key from the host, and tells each through `OverlaysSide.keyKept` (src/ui/stack.ts), which its binding makes
  (src/host/silverbullet/overlays.ts). Silverware Database tells none of its own.
- Silverware Assets DOCX and XLSX: `keyKeptOf` (shared/silverbullet/keptkeys.ts) of the core's host's commands and
  notification (a test may give its own); the init pages hand nothing over. The reader's shell (`shared/docreader.tsx`)
  tells each key it stops.
- Not told: typing in the peek's read-only content (the user's choice: no message).

## Steps

1. [x] `shared/keys.ts`, `shared/silverbullet/keptkeys.ts`, their tests.
2. [x] Layout's cells, Database's peek, DOCX and XLSX readers; init pages. *Since (2026-12-11):* the commands and the
   notification are the core's host's, the init pages hand nothing, and the peek's keys are told by the core's stack.
3. [x] Checked in SilverBullet 2.12.1 (each surface's message, what JS gets of `system.listCommands()` read): a UI test each, the grid's cell (grid.spec.ts), the peek (database.spec.ts), a reader in the side panel (docx.spec.ts, xlsx.spec.ts).
