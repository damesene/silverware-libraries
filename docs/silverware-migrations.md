# Old forms still read: migrations and old keys (2026-12-11)

Status: reference

What a space may hold in an older form (a setting, a stored block, a page's metadata, a Space Lua helper's name) that the code still reads, rewrites or takes out, so each can be removed once no space can hold it. The user's decision (2026-12-11): every such place is listed here, with the date and the plugin's version of the change; a new one is added here as it is written.

**How it is kept in step**: each place in the code carries a comment `old-form: <id>` naming its row here (more than one place may carry the same id). `scripts/migrations.test.ts` (in `npm run verify`) fails where an id in the code has no row here, or a row's id is in no code. Removing one: take out the code carrying its id, its tests, and its row, in one commit, and say it in the plugin's changelog where a space could still hold it (a **Breaking** line).

**Which version**: the plugin's version when the change was made (*before 1.0.0* where the plugin had none yet), and the first release that carried it. A form written only before a plugin's first release can be held only by a space that ran an unreleased build.

| Id | Plugin | Kind | The old form, and what it is now | Since (date, version) | Released in |
| --- | --- | --- | --- | --- | --- |
| `toolbar-model-1` | Toolbar | Settings migration 2 | The model of 1 (no `silverware.toolbar.version`): the rows of each device (`favorites` as rows, `favorites-touch`, `favorites-touch-enabled`), `placement`, `placement-touch`, `show`, `show-touch` and their old values (`auto`, `mobile`), made toolbars `{ name, useFor, placement, show, rows }`; the old keys taken out | 2026-11-10, before 1.0.0 | 1.0.0 |
| `toolbar-favorites-key` | Toolbar | Settings migration 3 | The toolbars kept under `silverware.toolbar.favorites`, moved to `silverware.toolbar.toolbars`, `favorites` taken out (a `toolbars` set by hand kept) | 2026-12-11, 2.x (with 3.0.0) | not yet |
| `assets-former-settings` | Assets | Old setting keys | `silverware.assets.originals`, `anchor` (2026-11-14), `heights`, `previews`, `labels`, `originalLabels`, `linkIcons` (2026-11-16): written as none, so a save takes them out; nothing reads them. Now the settings by view (`preview`, `full`, `card`, `link`) and Silverware Layout's alignment | 2026-11-14, 1.0.0 (unreleased then) | 1.0.1 |
| `tags-name-problem` | Tags | Old helper name | `nameProblem`, a helper given to `silverware.tags.defineOperations`' operations: an alias of `validateName` | 2026-11-07, before 1.0.0 | 1.0.0 |
| `database-format-key` | Database | Old stored form (a database's root page) | `_database.format: 1`, read as version 1; taken off as the root page is written, `_database.version` written | 2026-11-07, before 1.0.0 | 1.0.0 |
| `database-hidden-properties` | Database | Old stored form (the schema) | `_database.properties.<key>.hidden`, from before each view kept its own visible properties: left out as read, dropped as the schema is written | 2026-11-09, before 1.0.0 | 1.0.0 |
| `icons-recent-emoji` | Icons | Old browser storage (not the space) | `localStorage` keys `silverware.toolbar.recentEmoji` and `silverware.database.recentEmoji`, read once into `silverware.icons.recent` and removed | 2026-11-10, before 1.0.0 | 1.0.0 |
| `table-meta-double-quotes` | Table | Old stored form (a table's markdown) | A table's hidden `<meta x="…">` with double quotes and `&quot;`, read as `<meta x='…'>`; a table written anew written with apostrophes | 2026-10-22, before 1.0.0 (rewritten from 2026-11-20, 1.3.1) | 1.0.0 (rewriting 1.4.0) |
| `formulas-page-wide-names` | Core (formulas; Table's before) | Old stored form (a formula's text) | `[[Page]]vat` and a bare name of another table's cell, from when names were the page's: `#NAME?` saying how to write it (`[[Page]]table!vat`), qualified as the formula is saved | 2026-10-22, before 1.0.0 (in Table) | Table 1.0.0; the core not yet |
| `formulas-unescaped-ref` | Core (formulas; Table's before) | Old stored form (a cell's result) | An error written `#REF!` (a hashtag to SilverBullet), read as the error, the table marked out of date so it is written `\#REF!` | 2026-11-05, before 1.0.0 (in Table) | Table 1.0.0; the core not yet |

## Removed without being read (nothing in the code)

What a release took away and the code does not read, for the changelog's **Breaking** lines; no `old-form` id.

- Silverware Database 3.0.0: the module `fullscreen` named `fullScreen`, its key `silverware.database.modules.fullscreen.enabled` not read (the user's decision, 2026-12-11); the palette's variables `--swd-palette-0` … `7` (`r, g, b`) named `--swd-palette-gray` … `pink`, full colors, `--swd-item` a full color, `Pill`'s `color` by name.
- Silverware Table 4.0.0: `silverware.table.expressions.refreshDelay`; the variables `--swt-color`, `--swt-font`, `--swt-border`, `--swt-invalid`, `--swt-line`, named `--swt-cell-color`, `--swt-cell-font`, `--swt-line-color`, `--swt-sheet-invalid`, `--swt-sheet-handle-line` (the user's decision, 2026-12-11).
- Silverware Assets: the attribute `data-swa-asset` and the views' names of before 2026-11-16 (docs/archive/silverware-assets-names.md); a wide element's mark `data-asset-wide`, now `data-swa-wide` (2026-12-11).
