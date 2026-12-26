# Silverware Core: changelog

## 1.0.1 (2026-12-26)

- Fix: a table's cell, a grid's cell or a database's field edited by touch on SilverBullet versions newer than 3.0.1 with the keyboard hidden (its *Browse without keyboard*) stays drawn and keeps what you type, instead of showing its markdown and losing the text.

## 1.0.0 (2026-12-12)

First release.

- What the Silverware plugins share while they run, one copy for all of them in the window, so they work together: their dialogs, menus and side panels (one menu open at a time, Esc closing the topmost, SilverBullet's shortcuts pressed in any of them saying they do nothing there), the formulas, the icons and editors one plugin lends another. Nothing on its own: each Silverware plugin installs it with itself.
- Where a plugin needs a newer Silverware Core, or one that does not fit, the plugin says so once in a notification with what to do (Library: Update All, then reload the page); the other plugins work on.
- The formulas' functions, shared by Silverware Table's tables and Silverware Database's formula properties, listed on its page; your own functions and tables of the space by `silverware.formulas.defineFunctions` and `silverware.formulas.defineSource` (one source or a list).
- *Styling*: six variables (`--sw-accent`, `--sw-background`, `--sw-color`, `--sw-line`, `--sw-danger`, `--sw-font`) set every Silverware plugin's colors and font at once.
- `silverware.core.version` gives the version installed, for a script that needs it.
- Needs SilverBullet 3.0 or later.