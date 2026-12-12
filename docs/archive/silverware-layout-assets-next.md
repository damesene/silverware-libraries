# Silverware Layout and Silverware Assets: where the branch stands, what is next

Status: done (2026-11-17)

Written 2026-11-14 so that a new session can start from here; brought up to date 2026-11-16. Branch `docs/layout-assets` (squashed to 12 commits past `main` on 2026-11-16; nothing of it released). The design and decisions of each part are in its own plan, kept up to date: [silverware-layout-grid.md](silverware-layout-grid.md) (the grid: columns, dividers, edges, blank lines, Wrap in grid and Move to grid), [silverware-assets.md](../silverware-assets.md) (the files: views, cards, links, menus, previews, which embed a widget is), [silverware-assets-split.md](silverware-assets-split.md) (Assets split out of Layout: all its steps done), [silverware-layout.md](../silverware-layout.md) (widths, font, guides). This file says what is left and how to work.

*Since (2026-12-11):* a record. The branch was merged (PR #36, 2026-11-17) and its plugins released (Silverware Layout 2.0.0, Silverware Assets 1.0.0 and the others: each plugin's `CHANGELOG.md`); what it lists as left is marked below. `shared/silverbullet/position.ts` is Silverware Core's now (`silverware-core/src/host/silverbullet/position.ts`).

## Done on the branch (in short)

- **Silverware Layout**: the grid (`<grid>`/`<cell>`, a cell edited in place, its caret and selection carried, Ctrl+Z, tasks, `/grid`, Wrap in grid with its modes and Move to grid (named Put into grid at first), a cell's menu by its grip (a "…" at first), embedded pages' grids, indexing); column widths dragged by a divider between columns, snapping to ratios and to the page text's edges, guides shown; a grid's edges dragged alone (its place kept as `shift` beside `width`; Alt: both ways) in place of the width handle's bar; grips for every handle (the user's choice); blank lines of a cell kept as the editor shows them, a click on one placing the caret there; an empty cell a line high; Wrap in grid taking a paragraph's lines as blocks each.
- **Silverware Assets** (new plugin, prefix `swa-`, `silverware.assets`, command `Silverware Assets: Settings`): embedded files shown full, as a preview or a card; links to files with their icon and menu; link ↔ embed; side panel and enlarged views; the settings window (Assets, Markdown tabs; a preview's size for all files and per type; a full PDF's height); the markdown-as-written mode (`shared/syntaxmode.ts`); which embed a widget of the editor is (SilverBullet's `editor.posAtDOM` first, public from 3.0, `shared/silverbullet/position.ts`; else the text around it; else the run of widgets drawn).
- A review of the whole branch (2026-11-14) and its findings fixed; the isolation tests check Assets' layers and its use of Layout through its API alone.

## Left before the merge

1. ~~The Page layout dialog closed when another plugin saved the configuration~~: fixed 2026-11-14. Started again, Silverware Layout took the page it had for none (`start` set it `""`), and `pageOpened` closed the dialog as over another page; the page is kept now, and what the open dialog shows is not undone (`app.test.ts`, and Assets' markdown-as-written test with Layout's dialog open as Assets saves).
2. **SilverBullet after 2.12.1 (edge)**: [silverware-sb-edge.md](silverware-sb-edge.md) plans the change for every plugin (scripts only under `Library/`, CONFIG moved to `Library/Config`). Silverware Assets' init page has its own `saveConfigPage` writing `CONFIG`: add Assets to that plan (since step 4 of docs/silverware-core-work.md its settings go through Silverware Core's host). The grid and the assets were never tried on edge. *Since (2026-12-11):* done; SilverBullet 3.0 is required from 2026-11-25 (branch `drop-silverbullet-2.12`, PR #58), settings through Silverware Core's host.
3. *Since (2026-12-11):* released with the merge, 2026-11-17 (Layout 2.0.0, Assets 1.0.0; some versions differ from those proposed here: each plugin's `CHANGELOG.md`). **Releases** (on the user's word only, the last commit of the branch, root `CLAUDE.md` *Versions*). No tag exists yet: a
   plugin's history since its last release is `git diff origin/main..HEAD -- silverware-<name>/ shared/`. Proposed at the
   review before the release (2026-11-16):
   - First releases, 1.0.0: Silverware Assets, Silverware Editor, Silverware Assets PDF, DOCX and XLSX (their entries
     dated anew; Assets' redrafted for what ships), each added to `REPO.md` and the README.
   - Silverware Layout 2.0.0 (its command `Silverware Layout: Page layout` renamed `Silverware Layout: Settings`: a
     toolbar button or key bound to the old name breaks), Database 1.2.0, Toolbar 1.1.0, Table 1.2.1, Chart 1.1.1;
     Tags and Icons none.
4. **The PR to `main`**, merged on GitHub (the user's way), then the tags (one per plugin released: `assets-v1.0.0`, `layout-v2.0.0`, …), each with the user's confirmation. *Since (2026-12-11):* the PR merged 2026-11-17 (#36); no tag is in the repository yet.

## Waiting on others

- **The user's pull request to SilverBullet**: a position on an embed's widget (`inline_content.ts`, `lua_widget.ts`). It became `editor.posAtDOM` (#2241, merged 2026-11-14, in 3.0), which Silverware Assets now asks (`shared/silverbullet/position.ts`, now Silverware Core's `src/host/silverbullet/position.ts`); `editorposition.ts` keeps `posAtCoords` alone.

## Proposed, not started (the user's word needed)

- **`posAtDOM` for the other plugins**: done 2026-11-25 (branch `drop-silverbullet-2.12`), through SilverBullet's public `editor.posAtDOM` (the user's pull request #2241, in 3.0): Silverware Chart, Database and Layout's grids tell blocks written alike apart by it (`shared/placed.ts`), Silverware Assets asks it in place of `client.editorView`. Silverware Table keeps its `data-pos` (its pairing is synchronous): docs/archive/silverware-sb-edge.md, *Cleanup* > *Done*.
- **A PDF's page**: `![[doc.pdf|||{ page: 3 }]]`, the viewer's URL given `#page=3` (Chrome, Edge, Firefox), in the full view and the preview; a menu item "Show page…". Not on a phone without a PDF viewer (a card there).

## Decided, not to do now

- **A PDF's height by a handle**: left (the user: an image cannot be deformed, so a second handle fits nothing but a PDF); the height is the settings' (`heights.embed`, the settings window) or the embed's own (`|640x900`).
- **A preview widened by the handle**: never (its size is the settings').
- **A grid anchored at the text's start**: tried, worse; a grid is centred by default, aligned as any widget since (docs/archive/silverware-layout-align.md).
- **Marks for how a grid's cells were apart** (`<cell line>`): dropped; taken apart, a cell ending in a line of text and the next starting with one are a line break apart.

## Open questions (the user's)

- A gallery keeping its columns on a phone (or a grid asking so), or its cells under one another as now.
- The names of the grid's attributes to come (`gap`, a column's `span`, `align`).
- A centred file (as a widget) besides one at the text's start; the names of the settings' keys and the card's fields (docs/silverware-assets.md, *Open*).

## Known, small

- A grid drawn watches for its element to come into the page up to 30 s (`whenConnected` in `src/grid/grids.ts`): one observer a drawing that never comes in. Bounded; left. *Since (2026-12-11):* `whenConnected` is gone.
- The column dividers on a touch screen have no UI test of their own (the user to try them on a tablet).
- SilverBullet 2.12.1 draws the medium of two identical embeds (`![[a.png]]` twice) in one of their widgets alone (its widget cache, keyed by the text): SilverBullet's, nothing of ours.

## Later (the plans' backlogs)

- The grid: attributes (`gap`, `span`, `align`), a grid in a grid, a grid exported (`renderHtml`), a grid's tasks and items indexed, several images uploaded into a grid at once (a phone's camera too).
- The files: paste and drop, an embedded page as a type of its own, a video's first frame, types and renderers from Space Lua, actions `open` and `embed`, a long press on a touch screen.

## How to work

*Since (2026-12-11):* superseded: the Windows machine, its paths and PowerShell, and SilverBullet 2.12.1 are of then; how to work now is the root `CLAUDE.md`.

- **The user's SilverBullet**: the fork's native build on port 3010 (LAN `10.10.0.5:3010`), its space `C:/Users/sliva/AppData/Local/Temp/claude/c5d418ac92c22714/ccd2e357-ac17-4391-bf5e-392416192085/scratchpad/space` (find a running one: `Get-CimInstance Win32_Process -Filter "Name='silverbullet.exe'"`). Deploy after each visible change: `npm run deploy -- <that space>` (fine while it runs), the user reloads twice. Start it, where it is not running: `SB_DISABLE_SERVICE_WORKER=1 SB_RUNTIME_API=0 d:/git/silverbullet/target/debug/silverbullet.exe <space> -p 3010 -L 0.0.0.0 --single` (a background task). Its CONFIG is written only while it is stopped.
- **A scratch SilverBullet for probes**: `./.cache/silverbullet/2.12.1/silverbullet.exe <scratchpad>/grid-space -p 3062 --single`, the plugins deployed into it, Playwright scripts outside the repository (`file:///D:/git/silverbullet-libraries/node_modules/playwright/index.mjs`; `chromium.launch({ channel: "chromium" })` has the browser's PDF viewer, the default headless shell has none). After a deploy, load a page twice before trusting what it runs.
- **UI tests** against SilverBullet: `$env:SW_SB_FIRST_PORT = "3100"; npm run test:ui:sb -- silverware-layout/ui-tests silverware-assets/ui-tests` (PowerShell); a filter with `|` or `'` breaks on Windows: run the folder and read the output. The playground: `npx playwright test silverware-layout/ui-tests`. Before each commit: `npm run build`, `npm run verify` (from `D:\` in PowerShell).
- **Shell**: a heredoc in Git Bash mangles `\` (and `\n` in string literals): edit text with backslashes with the editor tools, or a Python file written by the Write tool.
- **Working style the user asked for**: the conversation in Czech, the repository in English; commit each change on its own (one line, Conventional Commits, no co-author), the bundles built from its own changes; tests for anything fragile; deploy to the user's SilverBullet after a visible change; propose, don't decide, where it is the user's (UX, names, releases).
