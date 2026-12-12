# Silverware Tags

A manager of the space's tags (prefix `swg-`, settings and API under `silverware.tags`). The plan, its decisions and what was checked in SilverBullet: [docs/silverware-tags.md](../docs/silverware-tags.md) (*Status and next* last). User docs: `silverware-tags.md`; the code pages: `-init.md` (settings, its start (SilverBullet's API and the index's tags the core's host's), commands, the Tags panel's `view.define`), `-api.md` (priority-50 `defineOperations`), `-style.md`.

## The host

- **`TagsHost`** (src/host.ts) is `Pick<Host, "platform" | "writer" | "whenIndexed" | "ownDocuments">` of Silverware Core's host: the page open, the pages, the index's tags, the user and the settings (`platform`), the pages written (`writer`, the controller's page writer alone), the index caught up (`whenIndexed`), SilverBullet's own pages (`ownDocuments`). Nothing is its own: the init page hands `{}`. `init(host)` reads the settings (src/config.ts: the modules, `PATHS`, `readSettings` of `host.platform.settings`) and starts the controller over the Space, Notifier and writing platform the binding makes of the host (`host/silverbullet/space.ts`).
- Unit tests of the binding run on the core's test host (`silverware-core/testing`'s `testHost()`); the core's and the modules' over `space/memory.ts`, as the playground.

## Mental model

- **One window, nothing opening over it** (decided 2026-10-31, replacing five stacked dialogs): views as tabs (*By tag*, the core's; *By page*, the pages module's; Cleanup), and a change's review shown in place of the view (Back / Esc, Apply).
- **The Tags panel** (the panel module) is for browsing, in SilverBullet's navigator; bulk changes stay in the window, because the navigator has no multi-row selection and its built-in space tree cannot be changed (`register` refuses a built-in name). The module offers rows and actions as data (`PanelOffer` in core/offers.ts; each module's `panelActions`); the init page's Lua turns them into the view's `actions`, `keymap` and `onMove`, knowing none of them. Only where `view.define` exists; the playground draws a list.
- **Every change across pages is an `Operation`**: planned (pages read, nothing written), reviewed (lines before and after, pages left alone and why), applied page by page only where a page is still as read, kept for Undo. Undo is an operation too (`undoOperation` in core/plan.ts), reviewed the same way.
- **Custom operations** (`silverware.tags.defineOperations`, src/custom.ts, modules/custom.ts): a user's JS gives `TagAction`s as data, the same shape the built-in modules give, so the core reviews, applies, undoes them and protects meta pages for them. Their HELPERS are the pure functions of `shared/pages/tags/`; `nameProblem` is kept as an alias of `validateName` for scripts.

## Invariants

- **The page writer (`shared/pages/`) is the one place that writes a page's text.** An operation says what changes in the writer's terms (`change(p, page)`: `p.tags.rename` / `merge` / `remove` / `add`; `p.editText` only for a custom operation's edit). `isolation.test.ts` fails if core, ui, modules, space or tags import the text-editing functions (`renameTags`, `applyEdits`, …); custom.ts alone hands them to a user's script.
- Isolation (`src/isolation.test.ts`): `tags/` (the pure domain: similar, query, tree) imports nothing outside it; core and ui import no module, nor `config.ts`, `host.ts` / `host/` (its binding: `host/silverbullet/space.ts`, SilverBullet's Space, Notifier and writing platform made of the core's host); modules import no other module, nor `host.ts`, `host/` or `space/`. Modules reach each other only through offers (`host.offer` / `host.offered(name)`, contracts in core/offers.ts): the panel's drag renames through the rename module's offer.
- Each module gets its own host (`Controller.hostFor`). A module turned off (`silverware.tags.modules.<name>.enabled`) is not created. The writer's platform (`WritingPlatform` in space/space.ts) goes to the controller apart, so no module can reach it.
- Settings: any change is *Save and reload* (the init page defines the panel's segments as it loads).

## Meta pages

- `silverware.tags.protectMeta` (on by default, decided 2026-10-31; shown as *Hide and protect library pages* from 2026-11-25): a library page (the space's `hostPages`: in SilverBullet the core's host's `ownDocuments`, under `Library/`; the playground gives its own) is out of the catalog (`catalogOf`'s `hideMeta`), and the controller's `Guard` (core/plan.ts, the writer's `leaveAlone`) leaves one alone by its name. So renaming `#auto` skips library pages. The tags `meta` and under it (`isMetaTag`: what SilverBullet tells templates and libraries by) are left out of the window's view and the panel too, on whatever page.
- Off: meta tags are shown apart: panel segments All, Page tags, Tasks without them and Meta; the window's Tags | Meta; By page without library pages.

## Gotchas

- **Table rows' hashtags are in no `tag` object** (SilverBullet 3.0 makes them of paragraphs, items, tasks and headings, probed 2026-11-25): the binding also reads the core's index's `table` objects and their `tags` (host/silverbullet/space.ts `tagRecordsIn`), else a rename missed them.
- **The index's tags are read whole** (Silverware Core's host: its settled index, the last reading made while no page was half indexed): after a change the window waits for the index to have its pages as written (core/catalog.ts `indexCaughtUp`), its tags read again each time the space tells a page taken in whole (`Space.onIndexed`, the core's change not `early`), at most `INDEX_WAIT_MS`.
- **Hashtags are found in the blocks lezer's parser reads** (shared/pages/tags/scan.ts on shared/markdown/parse.ts, since 2026-11-11), so the bundle carries lezer (about 60 kB). A difference from what SilverBullet finds is a bug of `parse.ts` (its blocks) or `inline.ts` (a line's marks), not of the scanner: fix it there, with a test.
- Page tags are written into the frontmatter in the page's own form (a list of dash lines stays one, `a, b` a string); a page whose tags cannot be read safely is left alone and said in the review.
- F2 in the panel: the navigator focuses its own filter field after the key is handled, so the window takes the focus back for a moment (`keepFocus` in ui/workspace.tsx).
- Hundreds of pages: the writer reads and writes six at a time (shared/pages/batch.ts), a progress dialog while a plan is read or undone, preview lines made as a page is opened, ten changes kept for Undo (`KEPT` in shared/pages/history.ts: each holds every page's text before and after).

## Verified in SilverBullet

- `view.define` (`presentation.mode = "tree"`, a count as decoration, segments, `keymap`, `onMove`) in 2.12.1's source (tag of 2026-10-12). A click returning `"navigator:expand"` opens a level.
- In the local SilverBullet (main, 2026-10-16/31, by a script): the Lua's hand-over of SilverBullet's API (the core's host since), commands from `commandNames()`, the tree, a click opening the window at the tag, F2, a drag onto a level reviewing the rename, a rename applied (a table cell's tag too), Page tags written through the editor, meta pages apart.
- SilverBullet renames pages, never tags. `index.patchFrontmatter` dumps the YAML anew (comments and other keys' form may change): why the writer edits the frontmatter's text itself.
- Not verified: a phone; the notification's Undo button in 2.12.1.

## Tests

- Unit tests in `src/**/*.test.ts` over `space/memory.ts` (a map of pages, its own writer: `writerOf`).
- Interactions in `ui-tests/` (helpers.ts: the playground `/tags.html`, or SilverBullet with the sample pages under `UiTags/`).
