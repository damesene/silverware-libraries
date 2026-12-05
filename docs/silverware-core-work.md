# Silverware Core and Preact: the work (runbook)

The entry point for anyone (a person or an agent with no earlier context)
working on Silverware Core and the move of the plugins' UI to Preact. It says
where the work is, what to do next and what done means. **What** is built and
**why** is in the plans; this file is **how and in what order**.

- docs/silverware-core.md: the core, its services, loading and the version
  gate, the probes, API changes, releases, decisions.
- docs/silverware-preact.md: the UI on Preact, the state model, rules, custom
  views, the conversions.

## Before you start

1. Read the root CLAUDE.md (working rules, commits, versions, shared/), then
   both plans whole, then the CLAUDE.md of each plugin your step touches.
2. Find the first step in *Progress* that is not done. Read its section in
   *Steps*: scope, what is not in it, the files, what done means.
3. Read *Notes for the next session*, first its *Where the work stands and
   what is next*: what the last session left open and what to do next.
4. Work on branch `silverware-core` only. Never on `main`, never push
   without being asked (for step S the user asked for a push of
   `silverware-core` after each unit of work: *Notes for the next session*).

## Rules of this work

- **One step at a time, in order.** A step needs only the ones before it; do
  not start the next one with the current one unfinished.
- **Every commit**: `npm run build`, then `npm run verify` passes (read its
  "Tests N passed"; on Windows run it from `D:\`); a change to how something is used gets
  its UI scenario and `npm run test:ui` passes. Commit messages as the root
  CLAUDE.md says: one line, Conventional Commits, scope the plugin or `core`,
  `!` for a breaking change, no body, no co-author trailer.
- **The branch stays green** after each step: it could be merged at any
  checkpoint.
- **The suites run**: `test:ui:sb` and `test:ui`. `test:ui:sb:edge` is not run: the user's decision (2026-12-04): the edge suite left to CI, not run in this work (CI's
  edge-tests.yml keeps running it); a step's text or an older entry naming it is read so.
- **The UI tests are the oracle.** A commit that converts or moves code adds
  UI tests but changes none: a test that must change for it shows a change of
  behaviour, which is the user's decision. A part's unit tests written for
  synchronous drawing are rewritten only after a UI scenario covers what they
  checked.
- **Rendering baselines first** (step S): before a part is converted or moved
  onto the core, its DOM, look, geometry and rendering stability are recorded
  against today's code; after, they hold.
- **Plans follow the code.** A decision made while working goes into the
  plan's *Decided* with its date, in the same commit; a step's scope that
  turned out different is corrected in its section here. Nothing is kept only
  in a conversation.
- **CLAUDE.md follows the code, in the same commit.** A step that moves,
  adds or removes what a CLAUDE.md describes (the root's shared/ section names
  its modules one by one: formulas, navpanels, widgetmenu, editorsample, room,
  contentscale, watchmark, dialog, popupmenu…) updates that text with it, so
  no CLAUDE.md describes code that is gone. Step 11 only checks.
- **A bug a test finds in today's code is recorded, not fixed in passing**, in
  every step (agreed with the user, 2026-11-26): the test asserts the behaviour
  wanted and is marked `test.fail(true, "Known (YYYY-MM-DD): …")` just before
  that assertion, after what sets it up, `expectNoPageErrorsYet(page)` on the
  line above it (an error of the page before the mark a failure, not taken for
  the known bug); the bug is listed in step S's *Known*
  with the file and the step expected to fix it. A step whose work fixes one
  sees it "unexpectedly passed" and takes the mark and the entry off in the
  same commit. What is left is step K's. **The behaviour such a test asserts
  is a claim, not the oracle**: what was taken for right when the bug was
  found, never checked by a passing run. Before a fix makes it pass, it is
  checked again (step K, *Before each fix*). `scripts/ui-test-locks.test.ts` (in
  `verify`) fails on a mark without a dated reason, without that check above
  it, or whose file is named nowhere in this runbook (it does not read the
  *Known* list itself: keep each marked file's entry there).
- **`main` is merged into this branch at a checkpoint only** (decided with
  the user, 2026-11-27): SilverBullet's image and `main`'s fixes can move the
  rendering baselines; they are run before and after the merge and written
  anew only in the merge's own commit, their diff shown to the user.
- **What step S left for a later step is recorded before that step starts**
  (decided with the user, 2026-11-27): each such case is the first task of the
  step that changes it (steps 6 and 8 name theirs).
- **A test's list of exceptions only shrinks.** The checks of this work
  (module state, SilverBullet's markers, page writes, UI islands) start with
  today's exceptions listed, each with the step that removes it; an entry is
  added only by the user's decision, with why.
- **Stop and ask the user** (do not decide alone):
  - at a checkpoint (A, B, C): measure, write the result here, wait;
  - a change of anything a space has: settings, the Space Lua API, a class,
    `data-*` or structure a theme may select (a rendering baseline that
    changed),
    stored markdown;
  - keeping a test from the parallel run (a lock), a test given a time of its
    own;
  - a deviation from the plans beyond the step's scope;
  - a version, a changelog entry, a release, a merge, a push (but step S's
    pushes of `silverware-core`, asked for by the user).
- **Step S's rest and step 1 run on without stopping** (the user, 2026-11-28: "unless something truly needs deciding,
  do the whole of step 1 autonomously"): step S's stop (*Next* 5) becomes a report of the *Known* list, not a wait;
  step 1's commits are pushed to `silverware-core` as step S's are. What still waits for the user (the core's version
  and its changelog's first entry confirmed, 2026-11-28: 1.0.0 and the entry drafted, its date that of the release): a baseline changed (shown by groups, above), a lock, a change
  of what a space has, a deviation from the plans; and Library: Install checked by hand, which only the user can do.
- **A baseline that changed is shown to the user by groups** (decided with the
  user, 2026-11-27, for step 1 on): for each commit that changes baselines, a
  short summary of each group of parts changed alike (which parts, what changed:
  the DOM, a colour, a box by how many px; and why: the change meant, its cause
  in the commit); the user approves a group, not each file. A change the agent
  cannot explain is a regression: fixed first, never written anew.
- **A commit of docs alone needs no `npm run verify`** (the user, 2026-11-27): it checks code, bundles and
  changelogs, none of which such a commit touches; a commit with any code or test runs it, as the root CLAUDE.md says.
- **At the end of a session**: *Progress* and *Notes for the next session*
  updated and committed (a `docs:` commit where the step is not done).
- **No own way where the core or shared/ has one** (the user, 2026-11-30): at the end of the refactoring a plugin
  reads, writes or does nothing on its own that belongs to the core or shared/ (a page's text, a block read, a page
  writer, SilverBullet's API, a layer, an overlay); it uses the core instead. Each such place met while working, and
  each other place that would make the code cleaner and fit the concept better, goes into *Own ways found* below at
  once; it is refactored at the end (step 11), or right away within the plugin's change where that is fitting and
  cheaper. Most need no compromise: the core's way in place of the plugin's own.

## Own ways found

What a plugin does its own way where the core or shared/ has one, or what else would make the code cleaner (the rule
above). Each with where, what the core's way is, and when it goes: *now* (within the current step), a step, or 11.

| Where | Own way | The core's way | When |
| --- | --- | --- | --- |
| silverware-chart/src/core/blocks.ts | its own reader of fenced blocks beside shared/pages/blocks.ts (their CRLF bodies differed: a write found no block, fixed by reading the shared one in `writeBlock`) | `codeBlocksOf` | done (2026-11-30): core/blocks.ts removed; the shared `codeBlocksAlike` (Chart, Database, the codeBlocks part) |
| silverware-database/src/host/silverbullet/index.ts | two page writers (`PagesStore`'s and the binding's), and the conversion's block written by the host's writer (`pageWrites`) | one page writer; `codeBlocks.insert` | done (2026-11-30): one page writer; New database, Insert database and the conversion put their block in by `codeBlocks.insert`, the init page's `insertAtCursor` gone |
| silverware-table/src/controller.ts, core/binding.ts, store/markdown/store.ts | the page writer made inside the markdown store, its `DocumentWriter` carried through the controller and the store's context | the binding making the page writer and handing it to the store | 11, or with Table's insertions (step 4, unit 3) where cheaper |
| `bridge.ts` and the binding's `bridgeOf` of Assets, Chart, Layout, Tags, Toolbar (Toolbar's done, 2026-12-01: step 5, unit 6; Table's `Bridge` is a test and playground adapter of its `TablePlatform` alone; Editor's two members are its own) | a `Bridge` of its own, made of the core's host member by member, its optional members there only for hand-made bridges, `listOf` again (Chart, Tags, Table) | the plugin's code taking `Pick<Host, …>` and what is truly its own (`Own`: other plugins' APIs, Toolbar's `startCompletion` and `hostSelectionBar`, Table's `evalExpression`); `bridge.ts`, `bridgeOf`, `missingBridgeFunctions`, `readSettings(bridge)` removed | the order below |
| Table's and Layout's `expand` (their init pages) beside the core's `renderMarkdown` | markdown rendered three ways | one `host.renderMarkdown(text, options)` | done (2026-11-30): `RenderOptions` (`expand`, `positions`), the init pages hand none |
| Tags' `queryTags` (its init page) | the index's tags queried its own way | the core's `index.objects("tag")` | done (2026-11-30): its binding's `tagRecordsIn` of `tag` and `table` objects; the init page hands nothing |
| shared/silverbullet/navpanels.ts (and its test), shared/silverbullet/editorarea.ts, shared/room.ts `setRoom`, shared/contentscale.ts `contentScaleOf` and `showContentScale` | copies of what the core now has: the plugins (Table, Layout, Toolbar, Database, Assets, PDF, Layout's zoom) still import them, and shared/ may not re-export a file of the core (scripts/coreneeds.test.ts) | the core's `page` (src/page.ts) and its binding's navpanels.ts and editorarea.ts | step 5, unit 4: each plugin onto `page`, the last removing these files and functions (the variables' names, `scaledPx`, `scaledNumber`, `SheetArea`, `sheetRect` stay). Table done (2026-11-30): it imports none of them. Layout done (2026-11-30): it imports none of them (`scaledPx` alone, which stays); `showContentScale` is used by none now. Toolbar done (2026-11-30): it imports none of them (`page.panels`, `page.setRoom`); shared/silverbullet/navpanels.ts and shared/room.ts' `setRoom` are used by none now, their own tests alone. Database and Assets done (2026-11-30): they import none of them (`page.editor.sheetArea()`); shared/silverbullet/editorarea.ts is used by none now. Done (2026-11-30): PDF reads `page.contentScale`, and the files and functions are removed (`CONTENT_SCALE`, `scaledPx`, `scaledNumber`, `roomVariable`, `SheetArea`, `sheetRect` kept) |
| shared/popupmenu.ts (gone, 2026-12-02: step 7, unit 3; its marking now the core's menu's own, src/ui/menu.tsx), silverware-assets/src/ui/insertdialog.ts and renamedialog.ts, silverware-database/src/modules/peek/panel.ts (`NOT_BESIDE`) and views/fileseditor.ts | companions of an editor marked and read by the attribute itself (`COMPANION_ATTRIBUTE`, `inCompanion`) | the core's `surfaces.markCompanion` and `surfaces.keeps` | done (2026-12-03, step 7, unit 8): what a field opens is its by its opener (rule (d)), no mark: the core's menus by their anchor, Assets' Rename by what had the focus, its insert dialog by the field's element (`DialogOptions.opener`); the files' popup asks `overlays.openedFrom`; `NOT_BESIDE` gone, the stack's rule alone (decisions 35, 36, 38); companions left: Silverware Toolbar's bar, popup and panel and Silverware Layout's handle's box, by `surfaces.markCompanion` |
| silverware-database/src/views/fileseditor.ts (a file's menu in a value's files) | a menu of its own (`.swd-files-menu`, its buttons, placing, Esc and press within the files' popup), not shared/menu.ts' (found by step 7, unit 4: decision 17) | `overlays.menu` (or the popup's own overlay, rule (d)) | done (2026-12-03, step 7, unit 8): its own element laid in the stack where it is drawn, its Esc, a press beside and the focus back the stack's (decision 37) |
| shared/silverbullet/keptkeys.ts:77, silverware-assets/src/ui/renamedialog.ts:149 and insertdialog.ts:591, silverware-icons/src/picker.ts:229, silverware-table/src/features/excel.ts:293 and selection.ts:368, silverware-table/src/core/editor.ts:268 (found by step 7, unit 5's review) | a composition's key told by `isComposing` alone, where Safari ends one with an Enter not marked composing (`keyCode` 229) | shared/keys.ts' `composing` | done (2026-12-03, step 7, unit 8): each of them `composing`; on Android keyboards sending keyCode 229 for every key it also skips Table's cell editor's Enter, Tab and Esc (a phone check in *Open for unit 9*) |
| a memory bridge for tests and the playground, promised by step 1 (docs/silverware-core.md, "Unit tests and the playground start the core without Lua") | each plugin's tests and playground pages build a bridge of their own | the core's test host: the real `silverBulletHost()` handed a SilverBullet API in memory (pages, the open page's edits, settings, notifications, places, events; an index optional, as Tags' `memorySpace` makes it), from a test entry of the core allowed only in tests and the playground | built (2026-11-30, step 5, unit 1): `silverware-core/testing`'s `testHost()`; Silverware Database's tests on it; Silverware Toolbar's tests and playground page on it (2026-12-01, step 5, unit 6); the other plugins' tests and playground pages follow, each with its item 3 below |
| silverware-database/src/core/module.ts (`ModuleHost.editorArea`, `onEditorAreaChanged`, host/silverbullet/platform.ts `editorAreaHost`), shared/assets.ts and silverware-assets (`ActionContext.sheetArea`, `AssetHost.sheetArea`), shared/sidepanel.ts `markSidePanel` (found by step 7, unit 6) | what placed the side panels before the core did: no module reads the editor's area now, Assets' own action no sheet area, and no plugin marks a side panel itself (a unit test alone calls `markSidePanel`); left so the frames' merge reverts alone | the core's side panel placing itself (`page.editor.rect()`) and marking itself | done (2026-12-03, step 7, unit 8): `ModuleHost.editorArea`, `onEditorAreaChanged`, `editorAreaHost`, `markSidePanel` and the peek's own `keyKept` (`ModuleHost.keyKept`) removed; `ActionContext.sheetArea` and `AssetHost.sheetArea` kept, Silverware Assets' API to other plugins' actions (decision 39, for the user) |
| silverware-database/src/host/silverbullet/settledindex.ts, silverware-tags/src/core/catalog.ts (its 300 ms poll) | the index waited for by each plugin: Database's settled index, Tags polling until its writes show | the core's host's settled index (`platform.index`, early and whole changes) | done (2026-12-05, step 9): moved into the core; Tags waits on `Space.onIndexed`, Table follows the whole changes |
| shared/editorlook.ts, shared/silverbullet/editorsample.ts, Database's `fieldLook` and `editorLook`, Layout's sample rendered once a page, silverware-chart/src/core/theme.ts `watchTheme` | the page's look sampled and watched by each plugin | the core's host's `look` (`PageLook`) | done (2026-12-05, step 9): sampled once a load, one watcher, Database, Layout and Chart following it |
| silverware-editor/ui-tests/helpers.ts (its `space` fixture) | a copy of scripts/ui-test-helpers.ts `withSpace` (a test's folder, its pages written and removed, Library/Config put back), with `saved` added for hosts.spec.ts (found by a review, 2026-12-01) | `withSpace`, `saved` built on it | the user's decision; older than step 5 |
| SilverBullet's binding in the core (step 11; the user's check by hand after step 7, 2026-12-04: B, H3, H4) | SilverBullet scrolls to its editor's cursor as a field of ours takes the focus or the on-screen keyboard shows (B, H3: a grid's cell, a database's field), Silverware Table's `TouchKeyboard` (silverware-table/src/core/touch-keyboard.ts) countering it for tables alone; and a touch in a table blurs only SilverBullet's editor, another plugin's field keeping the focus (H4) | the core's SilverBullet binding countering it for every field of `surfaces` (an editing surface focused: SilverBullet's scroll to its cursor undone, its editor blurred under a touch), Table's workaround then gone | done (2026-12-04, before step 8; the user's decision, the mechanism decided by Claude, to confirm): the core's binding keeps the focus in every widget of ours (`ownWidget`) from SilverBullet (src/host/silverbullet/focuskept.ts: `focusin` stopped at the widget, `focusout` where the focus stays in it), not by `surfaces` (a table's cell and a database's value are plain inputs); Table's hold gone, its touch taking the focus from another plugin's field too (H4); see *Before step 8: SilverBullet's scroll to its cursor countered in the core*. Left: a grid's or a database's field not revealed as the on-screen keyboard shrinks the view over https (a reveal of the focused field could be the core's) |

**The `Bridge` layer removed** (the user, 2026-11-30; reviewed by a fresh agent: remove it, in this order):
1. In step 4, unit 3: `renderMarkdown` with options in the core's host, Tags' `queryTags` dropped (rows above). Done (2026-11-30).
2. The core's test host (row above); Silverware Database's tests moved onto it first, as their proof (they already run the core's host over an API in memory).
3. Plugin by plugin, the thinnest first (Chart, Tags, Layout, Assets, Toolbar, then Table: its `tablePlatform` adapter gone, its tests through `testing/page.ts`): its code taking `Pick<Host, …>` and `Own`, its tests and playground page on the test host, its bridge's files removed, its `test:ui:sb` run. Each when the plugin is touched in steps 5 to 7, after step 8 for those whose `Own` is mostly other plugins' APIs (Assets, Chart, Layout): step 8's registry takes those from Lua.
4. Step 11: what is left, and the isolation rule of the core's test entry.

## Progress

| Step | What | State |
| --- | --- | --- |
| 0 | The plans | done (2026-11-25) |
| S | The safety net: tests against today's code | done (2026-11-28; the lists left of items 2 to 4: *Next* 3; item 6's numbers in item 6) |
| 1 | The core's skeleton, the gate, `requires:`, build and tests | done (2026-11-29): the core 1.0.0 confirmed by the user, its changelog's first entry with it; pushed; Library: Install checked by the user (*Where the work stands*) |
| 2 | Preact in the core, `.tsx` everywhere | done (2026-11-29): bundles measured (step 2's section); verify, `test:ui:sb`, `test:ui` green; two reviews by fresh agents, their findings fixed |
| A | Checkpoint A | reached (2026-11-29): stopped for the user |
| 3 | The formulas' registries (G), P1 | done (2026-11-29): one commit, *Where the work stands* |
| 4 | SilverBullet bridge and events (B), every plugin's binding, settings and page writes | done (2026-11-30; two of its *Done when* carried, as the user decided: the bridges' entries to the bridge's removal, the `posAtDOM` leaks to step 5): units 1 and 2 done (2026-11-30: every plugin's SilverBullet API from the core's host, its bindings moved; the leaks left are CodeMirror's `posAtDOM` alone); unit 3 (page writes) done (2026-11-30: the `DocumentWriter`, Chart's writes, markdown rendered and tags read by the core's host, Layout's `/grid`, Database's blocks; Table's inserts were the page writer's already, their methods renamed; the bridges' entries wait for the bridge's removal); unit 4 done (2026-11-30: `test:ui:sb:edge` 945 passed, `test:ui:sb` 945, the playground 323, every failure a known `test.fail`; a drag's scroll fixed, it was a race shown by the load); step 5 next |
| 5 | Geometry and editing surfaces (D, E) | done (2026-12-01; checked by the user by hand on a phone and a PC, 2026-12-02, after the palette's fix on a phone): units 1 to 7 done; the suites whole: `test:ui:sb` 955 passed, `test:ui:sb:edge` 955, the playground 324, none failed or flaky; step 6 next, after the user's checkpoint |
| 6 | Overlays in the core (C) | done (2026-12-02): units 1 to 12 (step 6, *Its units*); the suites whole green (`test:ui:sb` 999 passed, `test:ui:sb:edge` 999, the playground 334); steps 6 and 7 autonomous (the user, 2026-12-02), the decisions to confirm in step 6's section (1 to 19); step 7 next |
| 7 | The plugins onto the overlays | done (2026-12-04): its units planned (step 7, *Its units*); unit 1 done (the marks read by the core's signals, the layers set by the core alone); unit 2 done (every plugin's dialogs the core's, their frames shared/dialog.css; shared/dialog.ts gone); unit 3 done (Assets' and Layout's menus the core's; shared/popupmenu.ts gone); unit 4 done (Chart's, Database's and Table's menus the core's; decisions 12 to 20); unit 5 done (Silverware Toolbar's popup, panel and Turn into's list on the stack, its Esc its own; decisions 21 to 24); unit 6 done (Assets' side panel and the database's peek on the core's side panel, their frames merged; decisions 25 to 33); unit 7 done (the database's editors' panels floated by `overlays.float`, views/float.ts its look alone; decision 34); unit 8 done (the companions by rule (d), `overlays.openedFrom`, the file's menu on the stack, what was kept for the merge's revert removed; decisions 35 to 41); unit 9 done (the suites whole green: `test:ui:sb` 1030 passed, the playground 343, no baseline changed, no *Known* entry passed, five of them expected of steps 9, 10 and K, decision 42; two races of Database's tests and one unit test's fixed; the edge suite left to CI by the user, 2026-12-04); the decisions to confirm in step 7's section (1 to 42) |
| B | Checkpoint B | reached (2026-12-04): one stack across plugins; stopped for the user (step 7's decisions to confirm, its *For the user at the end*, the phone check of `composing`) |
| 8 | The registry of the plugins' APIs (F), P3 | done (2026-12-05, autonomous; its decisions to confirm and drafts in step 8's section): the services in the core, every handover gone, P1's aliases gone; two fresh reviews, their findings fixed; `test:ui:sb` 1051 passed (2 flaky: one a race older than step 8, the other not brought out again), `test:ui` 344 passed |
| 9 | The settled index and the page's look (H, I) | done (2026-12-05, autonomous; its decisions to confirm and drafts in step 9's section): the settled index and the look one per window in the core's host, every plugin reading them, their copies gone; fresh reviews, their findings fixed; `test:ui:sb` 1053 passed (none flaky), `test:ui` 344 passed; the database's conflict test a race older than step 9 |
| 9+ | The public way to extend Silverware (the user's decisions, 2026-12-05) | done (2026-12-05; its section after step 9, its decisions to confirm and the new notification texts there): `silverware.core.services` gone, `silverware.assets.defineTypes` and `defineActions`, the viewers on them, the gate's exception for `define…`; a fresh review and its re-review, their findings fixed; `test:ui:sb` 1061 passed (none flaky), `test:ui` 344 passed |
| 10 | Preact conversions | not started |
| C | Checkpoint C (inside step 10, after the board) | |
| K | The known bugs fixed: no `test.fail` mark left | not started |
| 11 | Cleanup and release | not started |

Letters in parentheses name sections of docs/silverware-core.md, *Services*;
P1 to P3 and I1 to I6 its *API changes*.

## Notes for the next session

### Where the work stands and what is next (2026-11-29)

Read this first; the dated entries below are the record of what each item did and found.

- **Step 6, units 5 to 12: the overlays in the core; step 6 done (2026-12-02)**. Next: step 7, the plugins onto the
  overlays (its *Scope*; decisions 1, 13 to 18 name what it takes up: each page's frame block, Assets' `overWindow` and
  `widthKey`, the peek's `closesBeside`, the database's `liftOut` look and class, menus' entries from `PopupMenu`).
  (1) What was built, silverware-core/src/ui/: the stack (`overlays.open`, layers ordered by place, Esc and Tab the
  top one's, keys kept from SilverBullet, a press beside the top one, the focus back, `setAside`, `adopt`, `opener`,
  `origin`; the marks' signals `overlays.overWindow`, `overlays.sidePanel`; the layers' variables set as the core is
  evaluated), dialogs (`Dialogs`, the frame's DOM as shared/dialog.ts', shared/dialog.css), menus (`overlays.menu`,
  `opensMenu`, `prefersSheet`), side panels (`overlays.openSidePanel`, shared/sidepanel.css), what floats
  (`overlays.float`, `liftOut`, `useFloating`, `useKeptFocus`), rule (d) in src/surfaces.ts; the proof of the chain
  (chain.tsx) gone. Every unit reviewed by a fresh agent given its diff, its findings fixed and the fixes reviewed
  again (each unit's *Done* and decisions 8 to 19 say what changed). (2) The core's UI tests
  (silverware-core/ui-tests/overlays.spec.ts) found one bug of the new code, fixed: a menu took no Esc on itself.
  (3) Left as limits, said in silverware-core/CLAUDE.md: a field's blur waiting through a companion while the focus
  goes into an overlay opened from another field is not told; an overlay over a dialog takes the `dragged` layer's
  number; what floats keeps the z-index it was lifted with. (4) The commits are local: the session's pushes are the
  user's (the previous session's were refused by its permissions).

- **Step 6, units 3 and 4: what step S left recorded, the baselines of every dialog, menu and side panel in place
  (2026-12-02)**. Next: unit 5, the stack and its layers in the core. (1) Unit 3, a commit per plugin (Table,
  Database, Layout, Assets, Toolbar, Tags, Icons), then the review's fixes: each layer step S's item 3 had left on top
  whole and its Esc, Icons' picker's states, the database's tool menu held at the window's right edge (step 6, *Its
  units*, 3). One bug found, older than the work: Esc in Properties' option palette closes the dialog too (*Known*,
  expected by step 7). `onTopAt` reads a layer taking no pointer (decision 6). (2) Unit 4: the list written in *Its
  units*, 4; six parts were missing (Assets' insert dialog, Rename and side panel, Layout's cell grip menu, the
  toolbar's Turn into list, on a phone its docked choices), recorded in a commit of their own, 30 new baseline files, no other baseline changed
  (decision 5). (3) A fresh review of unit 3's diff: fixed, the fill tip's Esc checked before the button is let go and
  nothing filled after; `pointerless` putting the `style` attribute back as it was, its limit said; Move to grid's
  command awaited, the page unchanged after Esc checked; the filter's panel checked in the place's flow; two titles
  made exact. Left as nits: `propertiesOpen` taken from the baselines' parts.ts, a route's release not in a `finally`,
  two checks right after a key (the key's handler runs in its task). A fresh review of unit 4's diff: the side panel's
  body found in the browser's serif font (*Known*, its test in assets.spec.ts; Silverware Assets' fixture now hands its
  errors to `expectNoPageErrorsYet`), Turn into's docked choices on a phone given their own part, the insert dialog's
  sample waited for loaded, comments made exact. Runs (CET), every new or changed test `--repeat-each 10`, none
  failed or flaky, the known `test.fail` counted as passed: the playground (6 workers) Table's 50 (02:04 to 02:05), Icons',
  Toolbar's and Tags' 50 (02:22 to 02:24), Table's stacking whole after the fixes 90 (02:33 to 02:34); SilverBullet (3
  workers) Table's 50 (02:05 to 02:08), Database's 50 (02:12 to 02:17), Layout's, Assets', Toolbar's and Tags' 70 (02:22
  to 02:28), the fixed stacking tests and the new baselines 230 (02:45 to 03:03), the review's parts and known test 170
  (03:07 to 03:18); the three baselines folders whole, checking, 45 and the known test (03:03 to 03:06); verify 3512
  passed. (4) The pushes
  of this session's commits were refused by the session's permissions: for the user to push `silverware-core`.

- **Step 5's follow-up: the user's checks by hand (2026-12-01)**, in SilverBullet 3.0.0 on a phone and a PC, a page with
  a grid of two cells ("Left text in a cell", "Right cell"). (1) A toolbar command from SilverBullet's palette opened
  from a cell acted on the page (`****` at its start): the cell's text selected, the bar's … pressed, *Open Command
  Palette* pressed in its popup, *Silverware Toolbar: Show actions* pressed in the palette, Bold. Reproduced by touch
  only (silverware-toolbar/ui-tests/touch.spec.ts, "… tapped, Open Command Palette tapped in its popup, …"; by the
  mouse, the new surface.spec.ts "… pressed on the bar, …", it acts on the cell, as with the toolbar's defaults, a
  selection by a drag or a double click): where the pointer is not fine SilverBullet's `runCommandByName` focuses a
  hidden field of its own (an `<input aria-hidden="true" tabindex="-1">` it keeps in the body, blurred 1.5 s after,
  so a phone's keyboard stays up) before its palette takes the focus, and the core took that for the focus gone
  elsewhere: the page focused, the cell left. Fixed in the core: the binding's side takes the keeper for SilverBullet's
  own element holding the focus, and `stillHolds` (new in `SurfacesSide`, the binding's alone) ends its hold once it is
  blurred, as the palette's once it is gone. The user's PC case is not reproduced by the mouse: a PC whose primary
  pointer is coarse (a touch screen) would take this path; to check by hand there. (2) A grid's next cell drawn empty:
  reproduced (by the mouse and by touch, Bold by the bar or `**` typed): the first cell set bold and left by a press
  into the next, then the page below pressed; then set plain the same way: the next cell's rendering holds only its
  grip. The same at 46c1ba8c and 05d40af6 (a worktree each, run one after the other): older than step 5, not fixed,
  recorded in *Known* (silverware-layout/ui-tests/grid.spec.ts). The next cell taking no press, not reproduced. (3)
  Silverware Layout's width handle beside a grid at the text's width (the "Page width" guide while dragged): its box
  at the grid's box's right edge plus 6 px (`ui/handle.ts` `place`, `rect.right + 6`), its visible line (`::after`,
  4 px wide, its `left: 50%` less half its width by `translate(-50%, -50%)`: 4 px in) 10 to 14 px right of the guide (a
  page of `_layout.width` 900 in a 1400 px window: the grid's box ends at 1122.5, the guide at 1123, the bar's box 1129
  to 1141, its line 1133 to 1137), on the grid's frame, which is
  drawn some 13 px beyond the grid's box on each side (to about 1136): the handle looks glued to the frame and past the
  guide. Measured alike at HEAD and at 05d40af6: older than step 5, not fixed. **The user's decision (2026-12-02)**:
  a grid's handle placed as a database's view places its own (beside the guide, clear of its frame), the database's
  being right. A fresh review of the fix's diff found nothing to fix; a later
  review of the unreviewed commits (2026-12-01) left nits, fixed in the follow-up commits (2dde5ea4: the editor's look
  tests' folders named with the test's id; 52c73000: the codec's fuzz test's floor near its 1,891 edits; 0f66c08f: the
  keeper's hold blurred with no palette after it, unit-tested; and this entry's corrections). Runs: the three new
  scenarios (grid.spec.ts' known `test.fail` and surface.spec.ts' by the mouse, touch.spec.ts' by touch) `--repeat-each
  10`, 3 workers, on 0f66c08f (the fix unchanged): 30 passed (23:50 to 23:52 CET); on 232c55e7: `test:ui:sb` (3 workers) of
  the toolbar whole, Layout's grid.spec.ts and grid-touch.spec.ts and cross-plugin, 177 passed, the known `test.fail`
  among them (23:24 to 23:34 CET); `test:ui` of the toolbar 77 passed (23:34 to 23:36 CET).

- **Step 5, unit 7: the suites whole; step 5 done (2026-12-01)**. On 64ffce9f, one after another (never two runs of
  one target): `test:ui:sb` (3 workers) 955 passed, 34 skipped, 13:57 to 14:57 CET; `npm run test:ui` (the
  playground, 6 workers) 324 passed, 685 skipped, 14:57 to 15:01 CET; `test:ui:sb:edge` (3 workers) 955 passed, 34
  skipped, 15:01 to 16:03 CET. None failed, none flaky; the known `test.fail` counted as passed, as Playwright counts
  them. Step 5's *Done when* holds: one watcher of SilverBullet's panels (the core's, unit 3); the toolbar finds its
  surfaces through the core, its UI tests over a grid's cell (the palette's scenario) and a database's peek (unit 5);
  the host test's `LEAKS` empty (unit 2). Next: the user's checkpoint, then step 6 (its first task, the baselines'
  seen, covered or clipped lines, written anew once and shown to the user).

- **Step 5, unit 6: Silverware Toolbar without its `Bridge` (2026-12-01)**. Next: unit 7, the suites whole.
  (1) The toolbar takes Silverware Core's host whole (`ToolbarHost`, src/host.ts: `Pick<Host, "platform" | "writer" |
  "saveSettingsIn" | "settingsDocument" | "commands" | "runCommand" | "uiOption">`) and what its init page hands over of
  its own (`Own`: Silverware Icons' API, `startCompletion`, `hostSelectionBar`; the init page unchanged): `start(own,
  host)`, `init(host, own)`. src/bridge.ts is gone: what was not the bridge (the modules, `PATHS`, `OWN_MARKER`, the
  settings read, `readSettings` and `readShortcut` now of the platform's settings) is src/config.ts; `bridgeOf`,
  `OwnBridge`, `missingBridgeFunctions` and the playground's own `saveSettings` path are gone; the binding keeps
  `hostCommands` (and dom.ts). The controller reads and writes the page through the host (its editor's selection, text,
  select and focus; `writer.replace`, still its editing tool alone), tells the user by `ui.notify`, runs commands by
  `runCommand`, opens pages by `editor.open`; the one it runs takes a new `Own` on a load of Space Lua with the same
  settings (`Controller.own`), where it took a new bridge (the host's members call the last load's API, as the bridge's
  `latest()` did). The dialog asks by `ui.ask`, reloads by `ui.reload`, reads the keyboard bar by `uiOption` and turns
  it off by `runCommand`. `canSaveIn` went (always true). scripts/pagewrites.test.ts' entry of the toolbar's bridge is
  gone. (2) Its tests on the core's test host: config.test.ts (was bridge.test.ts, the settings read of a configuration
  by path; the tests of `missingBridgeFunctions` and of a bridge without `getConfig` went with them), controller.test.ts
  and dialog.test.ts, and index.test.ts (was the binding's test of `bridgeOf`): the settings saved in one write, settings
  of an older model written back with the notification naming Library/Config, `Own` taken by the toolbar running, the
  host's commands read. (3) The playground (playground/toolbar.ts) on the test host: its CodeMirror editor handed to the
  test host's API by `overrides` (text, selection, edits, focus, notifications, the browser's confirm, a reload, a page
  opened said, a few commands); its store (`silverware.toolbar.playground.settings`, values by path, which the UI
  tests set and read) written into the configuration page in memory as it starts and read back after each save, so a
  value goes through Lua as in SilverBullet (an empty list comes back an empty table). Differences of the playground
  alone, no test reading them: the migration's notification names Library/Config; a key of spaces is the default, as
  in SilverBullet. The key read before the editor is made (`readShortcut`, a top-level await). Own ways found: none
  new. One review by a fresh agent: no behaviour changed in SilverBullet; fixed: a store that is no object of settings
  read as none (the page started no editor), the dialog's answer made a boolean, index.test.ts' controller slot
  cleared between tests and the first controller's `Own` checked, the docs. Runs: verify 3502 passed; `test:ui` of the
  toolbar 77 passed and its known `test.fail` (13:40 to 13:42 CET; a first run failed the switch's test, which reads the
  playground's store: fixed by the store kept as values by path); `test:ui:sb` of the toolbar whole 93 passed and its
  2 known `test.fail` (13:42 to 13:48 CET); after the review's fixes (the dialog, the playground, a test): `test:ui:sb` of cross-plugin and the toolbar's settings.spec.ts 35 passed and 3 known `test.fail` (13:48 to 13:50 CET), `test:ui` of the toolbar 77 passed and its known one (13:50 to 13:53 CET).

- **Step 5, unit 5: editing surfaces in the core (2026-12-01)**. Next: unit 6, Silverware Toolbar without its `Bridge` (done, above).
  (1) A UI scenario of today first (silverware-toolbar/ui-tests/surface.spec.ts, "SilverBullet's command palette opened
  from it"): a grid's cell edited, the palette opened from it by the toolbar's command *Open Command Palette* (its own
  key is kept from a cell; a press on the top bar's Run command button leaves the cell as any press beside it, Layout's
  rule, kept), *Silverware Toolbar: Show actions* run there, bold picked. Today the palette taking the focus left the
  cell, and the popup acted on the page, its formats off: committed marked known, unmarked by the core's commit. (2)
  The core's `surfaces` (src/surfaces.ts, `@since 1.0`: `register`, `at`, `focused`, `markCompanion`, and `keeps`, one
  more than planned: what keeps the surface focused, asked by Silverware Editor's blur and the toolbar's own checks
  alike), SilverBullet's side in the binding (host/silverbullet/surfaces.ts: its page's `.cm-content`, its modal
  navigator `.sb-nav-root-modal`: the palette, a filter box, the page picker). Rule (c) took two more steps than
  planned, found by the scenario with the focus logged: SilverBullet removes the palette (the focus at nothing some
  25 ms) and then gives its editor the focus, right after it starts the command and before the command reads anything.
  So the core keeps the field while the palette's hold lasts (`keeps(null)`, the body too; ended by the next focus, or
  a second or so after the palette is seen gone, looked at every 250 ms) and gives the field the focus back as SilverBullet
  focuses its editor from there, unless the last press was into the page's text (a press in the palette, picking a
  command, is none; a touch's focus moves after its pointerup, so a press is kept until a task after its click or
  cancel). shared/editor.ts `companionBlur` takes `keeps` (default `inCompanion`, the stand-in's), its look at nothing
  asking it too. (3) Silverware Editor registers its CodeMirror editors (as made, ended as destroyed; the stand-in's
  none; `surfaceOf` kept until step 11) and hands the core's `keeps` to their blur. Silverware Toolbar reads
  `surfaces.focused` (`target()` only maps it to the bridge's or the field's calls now; its own choice of surface and
  `owns()` gone, `surfaces.keeps` in their place: a press on another plugin's companion, Layout's handle, no longer
  hides a bar shown at the caret), finds a node's field by `surfaces.at`, marks its bar, popup and panel through the
  core; Assets finds the field files go into by `surfaces.at` (host/silverbullet/insert.ts `fieldAt`); both init pages
  hand no `editor`. Layout's handle is marked by its host through the core (`HandleHost.markCompanion`). (4) A new
  scenario, the toolbar over a database's peek acting on its content (cross-plugin/ui-tests/stacking/stacking.spec.ts),
  and the palette's scenario with the command picked by a press too. (5) Reviews by fresh agents, three rounds: fixed a
  press that kept the field from being given back after a command picked by the mouse, a hold that never ended where
  SilverBullet focuses nothing, a field registered twice, fields taken out of the page found by `at`. Noted, not done:
  the page picker opened from a cell gives the cell the focus back a moment before the new page replaces it (harmless
  so far, untested); `surfaces.focused` may hold a field taken out of the page without its end (readers check its
  element, as the toolbar does). **Releases**: the toolbar and Assets now find a field only by Silverware Editor's
  registration, so they need this Editor (and the core) released with them. UI (`test:ui:sb`, 3 workers: this machine
  serves 3 SilverBullets, a fourth worker has no server): Toolbar whole, Layout's grid, Database's peek and stacking,
  Assets', Editor's, cross-plugin: 419 passed (2026-12-01, 09:22 to 09:50 CET; one flaky before the fixes, the
  toolbar's touch "a shade at each end", passing on its retry), the playground's toolbar 77 passed. The new scenarios
  `--repeat-each 10` all passed. After the review's fixes (09:54 to 10:22 CET): the same suites but Database's touch,
  files, reload and baselines, 333 passed, 2 flaky: Silverware Editor's ui-tests/look/surfaces.spec.ts' two tests
  (25 to 36 s alone) exceed the test's 60 s under three workers, and did so at 46c1ba8c, before this unit, too (6 of 6
  timed out at least once there): a load's timeout of today's, not this unit's, left for the user to decide (a time of
  its own or the test made lighter). Silverware Table's codec.fuzz.test.ts failed once in `verify` while a UI run went
  on beside it, passing alone and in the next `verify`. **The user's decisions (2026-12-01)**: the departures from the
  plan kept (`surfaces.keeps` in the API, the palette's hold and the focus given back, a press on another plugin's
  companion no longer hiding a bar shown at the caret); Silverware Editor's two look tests made lighter (no time of
  their own, no lock); codec.fuzz.test.ts given fewer seeds.

- **Step 5, unit 4, PDF; the shared files removed (2026-11-30)**: the unit's last commits. (1) Silverware Assets PDF
  reads the content's zoom from the core: src/preview.ts' `firstPage` takes `page.contentScale.peek()` (was
  `contentScaleOf(doc)` of shared/contentscale.ts), read once as a page is drawn, nothing subscribed, as before: the
  scale only makes the page drawn sharper (`ratio`, the box's pixels times the scale, 1 at least), its box following the
  scale as CSS (`scaledPx`, kept). One difference: the core reads the window's `document`, the preview's `doc` before
  (the same document in SilverBullet). Layer rules: src/isolation.test.ts keeps a module named bare (`silverware-core`)
  as written (it read it as a path beside the file: `silverware-core` in src/, refused, but `pdfjs/silverware-core` in
  pdfjs/, let pass, as Layout's, Toolbar's and Assets' did), allows `silverware-core` by name, and a new rule keeps the
  core to src/preview.ts (checked to fail with an import put in pdfjs/load.ts). scripts/preactlayers.ts needs nothing.
  Unit tests (src/preview.test.ts, new; pdf.js stood in for by a mock of src/pdfjs/load.ts, the scale a page is drawn at
  recorded): the box's sizes the CSS of the scale, nothing drawn again as `page.setContentScale(1.5)` changes it; a page
  drawn at twice the box at 1, three times at 1.5; a scale another script wrote on the root (2) read through the core's
  observer, four times; one below 1 (0.5) twice. Checked against the code: with the scale taken as 1, two fail. (2) The
  leftovers removed, used by no plugin: shared/silverbullet/navpanels.ts and its test (the core binding's copy and its
  test stay), shared/silverbullet/editorarea.ts, shared/room.ts' `setRoom` (shared/room.test.ts now checks
  `roomVariable` alone), shared/contentscale.ts' `contentScaleOf` and `showContentScale`. Kept, pure: `CONTENT_SCALE`,
  `scaledPx`, `scaledNumber`, `roomVariable`, shared/sheetarea.ts' `SheetArea` and `sheetRect` (what the core's page.ts
  and the plugins import). No list named them (shared/modulestate.test.ts, scripts/). The root CLAUDE.md's shared/
  section, docs/silverware-core.md D (a line: every plugin on it, the copies removed), docs/silverware-sb-edge.md (the
  space tree's finding names the core's `page.panels`), silverware-assets-pdf/CLAUDE.md and two comments of UI specs
  (Toolbar's settings.spec.ts, DOCX's docx.spec.ts: the core's setters) follow; *Own ways found*'s row done. UI specs
  exercising PDF's zoom (not run here): silverware-assets-pdf/ui-tests/pdf.spec.ts ("a PDF's preview grows with the
  content's scale…", "a PDF's preview drawn by pdf.js, none kept in the space, grows with the content's scale too…");
  DOCX's and XLSX's use only `scaledPx` and `scaledNumber`, unchanged. Next: unit 5, editing surfaces in the core (E).

- **Step 5, unit 4, Database and Assets (2026-11-30)**: Silverware Database and Silverware Assets read the editor's
  area from the core's page geometry. Database: its binding's platform.ts gives `editorAreaHost()` (in place of its
  re-export of shared/silverbullet/editorarea.ts), the modules' `ModuleHost.editorArea` and `onEditorAreaChanged` of
  `page.editor.sheetArea()` (its `rect` the core binding's `#sb-editor` inside its padding, its `watch` told at most once
  a frame as `page.editor.changed` ticks, not as it starts), spread into the module host by host/silverbullet/index.ts.
  The peek (modules/peek/panel.ts) is unchanged: it asks its host as before, the window where the host gives none.
  Assets: host/silverbullet/assets.ts' `sheetArea` is `page.editor.sheetArea()` (was `editorSheetArea(doc)`), the
  `SheetArea` of shared/sheetarea.ts its API's `ActionContext.sheetArea` (shared/assets.ts) carries as before: the
  API's shape unchanged. Behaviour: the same rect (the core binding's editorarea.ts is a copy of the shared one) and the
  same watch (a `ResizeObserver` of `#sb-editor` and a `MutationObserver` of its and the root's `style` and `class`,
  told once a frame), now one watcher for every plugin, started by the first subscriber; one difference, the core reads
  the window's `document`, the host's `doc` before (the same document in SilverBullet). Both plugins import none of
  shared/silverbullet/editorarea.ts, which is used by none now (kept until the unit's last commit removes the leftover
  files). Layer rules: Database's src/isolation.test.ts gains a rule that the core's `page` (a named import from
  `silverware-core`) is read in `host/silverbullet/` alone, a module asking its `ModuleHost` (its `imports` already kept
  packages as written; `silverware-core` itself is imported below too, for the formulas); Assets' src/isolation.test.ts
  now keeps a module named bare (`silverware-core`) as written (it read it as a path beside the file, as Layout's and
  Toolbar's did, so the rules of model/, core/ and builtin/ let it pass) and a new rule keeps `silverware-core` out of
  model/, core/, builtin/ and ui/ (each checked to fail with an import put in). scripts/preactlayers.ts needs nothing:
  `silverware-core` is no module of Preact, and nothing of Preact is imported. Tests and the playground: without the
  core's binding `page.editor.rect()` is none, as the shared file gave none where there was no `#sb-editor`; the
  playground's database.ts makes its own module host (`editorArea: () => undefined`), Assets has no playground page,
  and the existing tests give hand-made areas (peek.test.ts, fullscreen.test.ts, properties.test.ts `editorArea: () =>
  undefined`; builtin/panels.test.ts a `sheetArea` of its own): none changed. New unit tests (the core's page handed
  SilverBullet's editor's area by `providePage` and `editorAreaOf`, `#sb-editor` given a box and a bottom padding):
  modules/peek/peek.test.ts "the peek's place" (over the right of the area by `editorAreaHost()`, inside the padding;
  narrowed and moved down, placed again as the root's style changes, whole under 720px; the core's watch ended as the
  peek closes; without the binding over the window's right, nothing told), host/silverbullet/assets.test.ts "the side
  panel's area" (the host's `sheetArea` the editor's inside its padding, the side panel placed by it and again as it
  changes, the watch ended as the panel closes; without the binding none, the panel over the window). Checked against
  the code: without `onEditorAreaChanged` from `editorAreaHost` the peek's test fails, with a `sheetArea` that watches
  nothing the side panel's fails. UI specs exercising it (not run here): silverware-database/ui-tests/database.spec.ts
  ("the peek is 600px wide by default…": its width by `#sb-editor`'s), touch.spec.ts (the peek on a phone),
  stacking.spec.ts, baselines/dialogs.spec.ts and baselines/overlays.spec.ts (the peek opened), files.spec.ts (a file
  opened in the side panel from a cell); silverware-assets/ui-tests/assets.spec.ts ("the side panel's width dragged…":
  over `#sb-editor`, under `#sb-top`; "the settings: … the side panel"), stacking.spec.ts, api.spec.ts;
  cross-plugin/ui-tests/stacking/stacking.spec.ts (Assets' side panel over a database's peek, the toolbar over the
  peek). Run: `test:ui:sb` of Database's database, touch, stacking, files and two baselines specs, Assets' assets,
  stacking and api specs and cross-plugin stacking: 220 passed and the 6 known `test.fail`, no baseline changed (23:25
  to 23:42 CET). One review by a fresh agent: fixed: Assets' isolation rule given its root files too (`decorate.ts`,
  `provider.ts`, `bridge.ts`: no core but in the host and the entry). Next: unit 4, PDF (`contentScaleOf`), the last,
  removing the leftover shared files.

- **Silverware Toolbar, touch.spec.ts's gesture button docked no longer flaky (2026-11-30)**: two races of the test,
  none of the code (found by logging the events; the logging removed). (1) `selectByTouch` tapped the text and selected
  at once: the tap's mousedown came after Playwright's tap returned, and the editor read the caret the browser placed
  from the next `selectionchange`, after the selection was made, so the tap's bold ran on a caret. It now waits for the
  editor's caret in the line tapped (`caretAt`, the line by `posAtCoords`) before selecting; first the place itself,
  which failed on SilverBullet (two tests of the file, also on retry): where it hides a format's marks (`~~struck~~`)
  the browser's caret (113) and `posAtCoords` (111) differ by them. (2) That wait showed a second
  one: `swipe` lifted the finger while moving, Chrome started a fling, and a tap within about 60 ms of it stopped the
  fling and was dropped (no click; seen in 4 of 40). `swipe` now holds the finger still before lifting (its CDP events
  stamped a frame apart and a hold of 200 ms, in the past), so no fling starts. The test's `waitForTimeout(300)` after
  the sideways swipe is gone: the button is tapped after it and the text must be the tap's bold alone. Not a user's
  bug: a real tap is not followed by a selection made in the same instant, and a tap stopping a fling is Chrome's to
  drop. Runs: before, 1 to 5 of 40 failed (`--repeat-each 40 --workers 6`); after, the line's check: 3 runs of 40
  passed, none flaky (and 6 of 40 with the place's); the toolbar's playground suite 77 passed; on SilverBullet,
  touch.spec.ts whole 18 passed and the gesture test `--repeat-each 10` 10 passed; build and verify (3476) passed. The 250 ms pause in `selectByTouch` (the
  toolbar drawn anew once the selection settled) is still there, a pause to replace by a wait of its own.
- **Silverware Toolbar, a bar shown always and docked kept with no caret (2026-11-30)**: `again()` (after an action, or
  the actions read anew on `system:ready`) gave `showBar` the caret alone, so with none in the page's text the bar hid
  and gave its room back; now `caretOrDock()`, `showStaying`'s fallback, for a toolbar shown always and docked alone.
  Its unit test fails without it. One review by a fresh agent: nothing to fix. verify 3476; `test:ui:sb` of the
  toolbar's settings, touch and toolbar specs 61 passed; `test:ui` of the toolbar 76 and one flaky: touch.spec.ts:188
  (a gesture button docked, its swipe sideways), flaky on the code before it too (1 of 40 with 6 workers): a race of
  its own, looked into next.
- **Step 5, unit 4, Toolbar (2026-11-30)**: Silverware Toolbar reads the core's page geometry. The controller
  (core/controller.ts) stands back by `page.panels.overPage()` (`standsBack`) and follows `page.panels.changed` while it
  runs (subscribed in `start()`, the call made as it subscribes skipped as Table and Layout do, ended by `stop()`; told
  only as `overPage()` changes, as before); the bar (core/bar.ts `keepRoom`) writes the room it takes docked by
  `page.setRoom(edge, px)`, both importing `page` from `silverware-core`. The variables written are the same:
  shared/room.ts' `setRoom` and the core's both write `--sw-room-<edge>` as `<px>px` on the root and remove it for none
  (the core's names it by shared/room.ts' `roomVariable`); one difference, the core writes on the window's
  `document.documentElement`, the bar's own `this.doc` before (the same document in SilverBullet and the playground).
  The bar's own `--swb-docked-*` (the style page's padding) stay the bar's. `PageDom` (core/page.ts) lost
  `navPanelOverPage` and `watchNavPanels`, so the binding's dom.ts no longer imports shared/silverbullet/navpanels.ts;
  shared/silverbullet/navpanels.ts and shared/room.ts' `setRoom` are now used by no plugin (their own tests alone), kept
  until the unit's last commit removes them. Toolbar's `Bridge` untouched (unit 6). Layer rules: src/isolation.test.ts'
  check of other plugins' imports now reads a spec as written and lets `silverware-core` alone pass by name (it passed
  before only because its pattern wanted a `/`), and a new rule keeps the core out of the formats and the migrations
  (pure; the core, the binding and index.ts read it). scripts/preactlayers.ts needs nothing: `silverware-core` is no
  module of Preact, and the controller calls a signal's `subscribe` with no Preact import (Toolbar's layers that draw
  nothing, formats and migrations, import neither). The playground (playground/toolbar.ts) has no core binding, so
  `page.panels.overPage()` is false and the room is written as before; it needs no change. Unit tests
  (src/core/controller.test.ts, new; the core's page handed SilverBullet's panels by `providePage` and `navPanelsOf`):
  docked at the bottom and shown always, its room on the core's page (`--sw-room-bottom`, `--swb-docked-bottom` and
  `page.room.bottom` its height) and given back as it stops; the space tree put over the editor: hidden, the room given
  back, nothing else told, and back as it goes; a tree there as it starts: nothing shown and the page not read; without
  the core's binding a tree changes nothing; the core's watch running while the controller runs, ended by `stop()`.
  Checked against the code: with `standsBack` not asking `page.panels` two fail, with `keepRoom` not calling
  `page.setRoom` two fail. Found, not fixed: the controller's `again()` (after the modules' actions are read anew) shows
  a toolbar shown always at `watcher.caret()` alone, not at `showStaying`'s empty range where no caret is in the text, so
  a toolbar docked and shown always with no caret in the page is hidden once the actions are read (seen in jsdom; not
  checked in SilverBullet, where the editor usually has the caret; the test sets one). UI specs exercising it (not run
  here): silverware-toolbar/ui-tests/touch.spec.ts (the space tree over the docked toolbar; docked lines), settings.spec.ts
  (shown always and docked: room kept, `--sw-room-bottom`; given back under a full screen), toolbar.spec.ts,
  gestures.spec.ts and baselines/toolbar.spec.ts (docked toolbars), silverware-layout/ui-tests/fontsize.spec.ts (the
  label above `--sw-room-bottom`, set by the test itself, not by the toolbar). Run: `test:ui:sb` of those six files,
  88 passed and the known `test.fail` (22:14 to 22:21 CET); `test:ui` of the toolbar beside it, 77 passed and its known
  one. One review by a fresh agent: fixed: a pause in the new test (its read is synchronous). It confirmed the bug
  noted above in the code (`again()` without `showStaying`'s fallback): fixed in a commit of its own after this one.
  Next: unit 4, Database and Assets.

- **Step 5, unit 4, Layout (2026-11-30)**: Silverware Layout reads the core's page geometry. SilverBullet's host
  (src/host/silverbullet/dom.ts) gives `PageHost.view` less the panels by `page.panels.beside(...)` and `watchView` by
  `page.panels.changed` (subscribed, the call made as it subscribes skipped: nothing has moved then); app.ts sets the
  content's scale by `page.setContentScale` and widgetlayout.ts reads it by `page.contentScale.peek()` (read when the
  handle measures, nothing subscribed), all importing `page` from `silverware-core`. Layout imports none of
  shared/silverbullet/navpanels.ts and contentscale.ts' DOM functions (`scaledPx` alone, which stays), so
  `showContentScale` is used by none now; both stay for Toolbar and PDF (*Own ways found*). The room: Layout's code
  reads none, its style page's rule alone reads `--sw-room-bottom` (kept). Its layer rules: the core's `page` is
  host-free, so the app, the widgets' layout and SilverBullet's host import it, and the model, core and ui none (the
  handle and the zoom ask their host, `HandleHost.view` and `watchView`, as before); a new rule in
  src/isolation.test.ts checks that, and its `imports` now keeps a module named bare (`silverware-core`) as written (it
  read it as a path beside the file, `core/silverware-core`, which the layer rules of core/ and model/ let pass).
  scripts/preactlayers.ts needs nothing: `silverware-core` is no module of Preact, and nothing of Preact is imported.
  The playground's layout.ts takes `silverBulletPage` as before: without the core's binding `page.panels.beside` gives
  the view whole, as it had it (no `.sb-nav-root` there). Unit tests: src/widgetlayout.test.ts (new; the core's page
  handed SilverBullet's panels by `providePage` and `navPanelsOf`): the handle hidden as the space tree opens over it
  and back as it closes, nothing else told; without the binding the view whole; `watchView` told as the core's panels
  change, not as it starts, not after its end; a widget that `scales` widened by the arrow keys at a scale of 1.5,
  shown and written at the scale of 1 (273 of 410), one that does not as on the screen. src/app.test.ts: the content's
  scale set on the core's page from this device's zoom over All pages' size (30 over 20: 1.5), none without a zoom or
  with Files zoom off. UI specs exercising it (not run here): silverware-layout/ui-tests/navpanel-touch.spec.ts (the
  handle and the space tree), fontsize.spec.ts (the zoom, its label above a docked bar's room), pinch-touch.spec.ts,
  chart.spec.ts (a chart's text with the font zoomed), silverware-assets/ui-tests/assets.spec.ts ("files zoom with the
  font where asked", the handle writing back divided by the scale), silverware-assets-pdf/ui-tests/pdf.spec.ts.
  Run: `test:ui:sb` of those six files, 66 passed (22:02 to 22:06 CET); `test:ui` of Layout's folder, 13 passed beside
  it. One review by a fresh agent: nothing to fix; the isolation rule given `grid/ui` too, as `ui/` has it. Found: a
  `WidthHandle` keeps the end `watchView` gives (ui/handle.ts) nowhere, one per window, as before. Next: unit 4, Toolbar.

- **Step 5, unit 4, Table (2026-11-30)**: Silverware Table reads the core's page geometry. core/geometry.ts' `viewBounds`
  takes the view less the panels by `page.panels.beside(view)` and the controller places its controls again on
  `page.panels.changed` (subscribed as it starts, the call made as it subscribes skipped, ended by `stop()`), both
  importing `page` from `silverware-core`; the page's marks (`core/page.ts`) lost `besidePanels` and `watchPanels`, so
  the binding's dom.ts no longer imports shared/silverbullet/navpanels.ts and Table keeps no watcher of its own. Why
  the import and not the binding handing the functions over: nothing in Table's layer rules (src/isolation.test.ts,
  scripts/preactlayers.ts, scripts/coreneeds.test.ts) keeps its core from the core's public API, which is host-free
  (the modules already import `silverware-core/formulas`); the page's marks exist so that nothing outside the binding
  names SilverBullet's DOM, and `page` names none; a member handed by the binding would only forward the core's
  functions. The controller is not in a layer drawing nothing, and it imports no Preact module (a signal's
  `subscribe`). Without the core's binding (the unit tests, the playground) `page.panels` gives the view whole, as
  the playground had it before (no `.sb-nav-root` there); the playground uses neither member. Unit tests
  (src/controller.test.ts, handing the core's page SilverBullet's panels by `providePage` and `navPanelsOf`, imported
  from the core's files as tests may): the toolbar hidden beside the space tree (as before), placed again as the tree
  comes and goes with nothing else told (new; fails with the subscription's call taken out), and the core's watch
  ended by `stop()` (new). The bundle imports `page` from ./silverware-core.js, its need still 1.0. `test:ui:sb` of
  Table's touch, sticky, stacking, beside, menus, insert and baselines/menus: 84 passed, the 2 known `test.fail`, no
  baseline changed (21:47 to 21:53 CET); the space tree's test 10 times: 10 passed. One review by a fresh agent: nothing
  to fix. Found apart: `src/store/markdown/codec.fuzz.test.ts` ("writes what main wrote for random tables…") ran out
  of its 5 s with `npx vitest run silverware-table silverware-core` twice in a row (not in `verify`, nor alone): a
  cost under load to look into (a race, or a time of its own with the user's permission). Next: unit 4, Layout.

- **Step 5, unit 3, the page's geometry in the core (2026-11-30)**: silverware-core/src/page.ts (host-free), exported
  from src/api.ts as `page` (with the types `ScreenRect`, `RoomEdge`) `@since 1.0`, the core still 1.0.0: `page.panels`
  (`beside(view)`, `overPage()`, `changed`), `page.editor` (`rect()`, `changed`, `sheetArea()`), `page.room.top` /
  `.bottom` with `page.setRoom(edge, px)`, `page.contentScale` with `page.setContentScale(n)`. Measured when asked, a
  `changed` signal only telling that something may have changed. Each DOM watcher runs from its signal's first
  subscriber to its last (`watched` / `unwatched` of the pinned @preact/signals 2.11.4, signals-core 1.14.5), but the
  root's: its variables (written as shared/room.ts and contentscale.ts write them) are plain signals followed by one
  observer of its `style`, started as page.ts is evaluated in a document and kept for the window's life, so a write of
  ours is in its signal at once and another script's within a microtask (a review by a fresh agent: a first version
  followed them only while watched, a `Signal` subclass reading the root on a bare read, and a `computed` of it read
  bare stayed stale: signals-core's `Computed._refresh` returns early on an unchanged `globalVersion`). SilverBullet's side: navpanels.ts (with its test) and
  editorarea.ts copied into src/host/silverbullet/ (`navPanelsOf`, `editorAreaOf`), handed by the binding as it loads
  (`providePage`, as `keepOwnWidgets`); without a binding no panels, no editor's area. **The shared copies stay** until
  unit 4 (a row of *Own ways found*): the plugins still import them, and shared/ may not re-export a core file
  (scripts/coreneeds.test.ts); importing shared/'s from the binding instead would have kept one copy but left the move
  itself and its test to unit 4 against the plan's wording, so the core holds its own now and unit 4 only deletes.
  scripts/preactlayers.test.ts' fixture (the core's src/ read for Preact) lists page.ts' `@preact/signals`. Unit tests:
  src/page.test.ts (three subscribers one observer, for the panels and for the root's style; the area told once a
  frame; a variable set by the core and by another script both read), src/host/silverbullet/navpanels.test.ts (moved
  copy). A core UI test written, not run: ui-tests/page.spec.ts (600 px wide, Navigate: Tree ticks `changed`, makes
  `overPage()` true; it runs in the "mouse" project: SilverBullet 3.0.0's main.css lays `.sb-nav-root-lhs` over the page
  by `@media only screen and (max-width: 600px)` alone, not by touch). `npm run test:ui:sb -- silverware-core/ui-tests
  --repeat-each 10`: 100 passed, 21:26 to 21:31 CET (before the review's fix of the root's variables), again after it: 100 passed, 21:34 to 21:39 CET. A second review: nothing to fix.
  Next: unit 4.
- **Step 5, unit 2, CodeMirror's `posAtDOM` told apart (2026-11-30)**: scripts/hostisolation.test.ts reads a method's
  call `.posAtDOM(` in a file importing `@codemirror/view` as CodeMirror's own (Silverware Editor's `codemirror.ts` and
  `livepreview.ts`, its `view.posAtDOM`); a bare `posAtDOM`, a member read without a call, or a call in a file without
  that import is still a hit (its reading test). `LEAKS` is empty; its "not SilverBullet's" category went, an entry
  now only `until step N:`. docs/silverware-core.md, *The test*, says so. Next: unit 3.
- **Step 5, unit 1, the core's test host (2026-11-30)**: a third entry of the core, `silverware-core/src/testing.ts`
  (`silverware-core/testing`): `testHost(options)` gives the real `silverBulletHost()` handed a SilverBullet API in
  memory (src/host/silverbullet/testing.ts: pages read, written, deleted, listed, renamed and renamed by a prefix; the
  open page's text, selection (mapped by an edit) and `navigate`; the configuration from `config` given and the
  configuration page's `config.set` lines, read back as SilverBullet loads them, or the values `set` where the save
  does not reload; notifications recorded; `confirm` and `prompt` answered by `answers`; `queryTag` of an optional
  `index`; `posAtDOM` of `places`; any member by `overrides`), with `hand(api)` (a load of Space Lua) and `told(event,
  page)` (no event is told by a call). Aliased in tsconfig.json, vitest.config.ts and scripts/playground.mjs; refused
  in a plugin's bundle (scripts/coreexternal.mjs, its test); scripts/coreneeds.test.ts lets tests, their helpers
  (`testing.ts`, `testing/`) and `playground/` alone import it, its exports `@since 1.0` as the others' (no need
  checked against them: no bundle has them); src/isolation.test.ts names it an entry, its memory imported by it alone;
  scripts/hostisolation.test.ts takes its import of its memory as an entry's composing. Silverware Database's
  src/index.test.ts and src/host/silverbullet/platform.test.ts moved onto it, their assertions kept (a cursor moved
  now read as the editor's selection, put back at the page's start where a test had fixed it there); playground/database.ts builds no host part and was left. Unit tests:
  src/testing.test.ts. A review by a fresh agent: fixed: an empty Lua table read back as `{}` (as
  SilverBullet hands it), a selection mapped as CodeMirror maps a range (its start after a text inserted there), the cursor
  the selection's start, renames refused alike for a page and a prefix (any casing, the whole batch, its notification; an empty
  name or prefix refused, a new name trimmed, what was renamed said, the open page followed by `navigate`):
  checked in SilverBullet 3.0.0's bundle and @codemirror/state. Not run: the core's `ui-tests/` (no UI change). Found
  apart: the core's host's `space.rename` checks the name as given, so one untrimmed (`" B "`) is said not renamed where
  SilverBullet renamed it `B` (the plugins pass names trimmed; for step 11 unless a plugin meets it). Next: unit 2.

- **Step 4, unit 4, done (2026-11-30)**: run 17:15 to 19:19 CET (scripts detached: the playground beside
  `test:ui:sb:edge`, then `test:ui:sb`). Edge: 945 passed, 34 skipped; SilverBullet: 945 passed, 34 skipped; every ✘ a
  known `test.fail` (16 of them, alike on both). The playground: 323 passed, one flaky: Silverware Table's Choices, a
  long list scrolled while a value is held near its top. Not of step 4: shared/drag.ts scrolled 12 px a frame, so a
  loaded machine's few frames scrolled it slowly and the test's 5 s ran out (14 to 493 px short; alone 40 of 40 passed,
  with 6 workers nearly every run failed; 24 workers ran out of memory, the machine has 3 CPUs and 8 GB). Fixed by
  the time frames take (0.72 px a ms, a frame at most 100 ms: 12 px a frame at 60 a second as before; on a display of
  120 or 144 a second it scrolls slower than it did, as fast as at 60), shared/drag.test.ts its unit test; then 60 of
  60 under the same load. One review by a fresh agent: nothing to fix; its test made to run the scroll's frame, not a
  slide's. Step 4's *Done when* is short of two, told to the user: the bridges' entries in scripts/pagewrites.test.ts
  (gone with the bridge's removal, its order in *Own ways found*) and CodeMirror's two `posAtDOM` leaks in the host
  test's `LEAKS`. The user's decision (2026-11-30): step 4 done, the bridges' entries left to the bridge's removal,
  the two leaks carried to step 5 (*Done when* there). Next: step 5.
- **Step 4, unit 3, done (2026-11-30)**: Silverware Table's tables were inserted through its store (the page writer)
  already: `insertAtCursor` there was a name alike (the store's place at the cursor, the modules' commands), renamed
  `placeAtCursor` and `insertAtTheCursor`, their five entries gone from scripts/pagewrites.test.ts. Its entries left are
  the editing tools, what hands a `DocumentWriter` on, Database's `writeFile` and the plugins' bridges, now listed
  "until the bridge's removal" (*Own ways found*, its order). Table's page writer made in its store stays a row of
  *Own ways found* for step 11. Next: unit 4, `test:ui:sb:edge`.
- **Step 4, unit 3, Database's blocks put in (2026-11-30)**: one page writer (the store's, the places' and the inserts');
  New database, Insert database and Convert selection to database put their block in by `codeBlocks.insert` (the
  binding's `insertAtTheCursor`, `insertBlock`: a page changed since it was read left alone, said; the cursor put past
  the block's closing fence), the init page's `insertAtCursor` and the binding's `app.pageWrites` gone. A block now has a
  blank line after it where text follows (the part's rule); the part's `withBlockAt` leaves no blank line at the page's
  end where the place is the end of its last line (Chart's insert too). One review by a fresh agent: fixed: the cursor
  left on the closing fence where nothing came after the block, the cursor read with the text, tests of both.
  `test:ui:sb` of Database and Chart 273 passed (30 skipped: the benchmarks); verify 3426.
- **Step 4, unit 3, Layout's `/grid` (2026-11-30)**: put in by the page writer's new `grids.insert(at, read, cells)`
  (a page changed since it was read left alone, said: "…: no grid was put in"; the page's line break kept), where it goes
  `gridInsertion`, moved from Layout's grid/core/insert.ts into shared/markdown/gridbuild.ts; the binding's
  `insertGridAtCursor` (host/silverbullet/grid.ts), its one page writer kept for Wrap in grid and Move to grid too. One
  review by a fresh agent: no bug; fixed: CRLF pages, a place outside the page told apart, a write's throw said, stale
  docs, the binding's test. `test:ui:sb` of Layout 123 passed (2 skipped, as before); verify 3424.
- **Step 4, unit 3, markdown rendered and tags read by the core's host (2026-11-30)**: the core's host renders with
  options (`renderMarkdown(text, { expand, positions })`, its Lua given booleans, no options where neither); Silverware
  Layout's grid cells and Table's sheet take it, their init pages handing no `markdownToHtml` of their own. Silverware
  Tags reads its tags of the core's index (`tagRecordsIn`: the `tag` objects of a tag, a table's rows' `tags`), its init
  page handing nothing (`start({})`). One review by a fresh agent: nothing breaking; fixed: no options table where none
  is set, stale docs. `test:ui:sb` of Tags, Layout and Table's sheet 241 passed (2 skipped, as before); verify passed.
- **Step 4, unit 2, Toolbar's dom.ts (2026-11-30)**: src/dom.ts (SilverBullet's DOM, all of it) moved into
  src/host/silverbullet/dom.ts, told to the toolbar's core as the host's page (src/core/page.ts `pageDom()`, set as
  the binding loads), as Table's. One review by a fresh agent: no bug; fixed: a style page's comment, the plan's text.
  `test:ui:sb` of the toolbar 91 passed, `test:ui` 77; verify 3408.
- **Step 4, unit 2, Layout's and Assets' bindings (2026-11-30)**: their entries' bodies moved into
  src/host/silverbullet/index.ts as Database's (their `bridgeOf` now in `bridgeof.ts`; Layout's isolation test lets
  that one file import its areas; scripts/uiislands.test.ts' entry follows the file). One review by a fresh agent: no
  problem; fixed: stale comments and docs. `test:ui:sb` of Layout and Assets 196 passed, `test:ui` of Layout 13;
  verify 3408. **For unit 3, no longer flagged by scripts/pagewrites.test.ts** (a binding is exempt by its rule):
  Layout's `/grid` (`runSlashCommand`, `replaceRange`) and Database's conversion (`insertAtCursor`) still write past
  the page writer, now from their bindings; unit 3 moves them to the `grids` and `codeBlocks` parts as planned (Chart's
  moved: *Step 4, unit 3, Chart's writes*; Layout's: *Step 4, unit 3, Layout's `/grid`*).
- **Step 4, unit 2, Database's binding (2026-11-30)**: its entry's body moved into src/host/silverbullet/index.ts
  (the entry re-exports it; src/isolation.test.ts lets that one file import what the root may), so its SilverBullet
  code and its insertion at the cursor leave the lists; the peek's press beside takes SilverBullet's dialog and
  notifications from the binding (`ModuleHost.overPage`). One review by a fresh agent: no code problem; fixed:
  stale plan text. `test:ui:sb` of Database 234 passed; verify 3408.
- **Step 4, unit 2, a widget's place (2026-11-30)**: Chart's, Layout's and Assets' bridges take `positionOf` (a
  `PositionOf`, the core's host's) instead of SilverBullet's `posAtDOM`; shared/silverbullet/position.ts moved into
  the core's binding. One review by a fresh agent: fine; fixed: stale docs (a UI test's comment still names the old
  path: left). `test:ui:sb` of Chart, Layout and Assets 233 passed (and the chart's known mark); verify 3408.
- **Step 4, unit 2, the viewers' bindings (2026-11-30)**: DOCX's and XLSX's kept keys made in a binding each
  (`src/host/silverbullet/index.ts` `keyKeptOf`), their reader and type typed by shared/docreader.ts' new `KeyKept`.
  One review by a fresh agent: fine. `test:ui:sb` of both 14 passed; verify 3408.
- **Step 4, unit 2, Table's binding (2026-11-30)**: SilverBullet's widget class, a cell's alignment, the elements it
  acts on itself and its panels moved from src/dom.ts into src/host/silverbullet/dom.ts, told to the controller and the
  core as the page's marks (src/core/page.ts, set as the binding loads, `import "./dom.ts"` in binding.ts); its widgets
  marked by the core's `ownWidget`, and shared/silverbullet/widgetmenu.ts moved into the core's binding (one watcher
  per window, no plugin's bundle keeping its own). The UI tests' titles still name the old path (a test's name
  changed is a test changed: left). One review by a fresh agent: no bug; fixed: the binding's import made explicit,
  the preview's class from the binding, stale docs. `test:ui:sb` of the table, the core and the widget menus of
  Chart and Layout 325 passed, `test:ui` of the table 200 (twice); verify 3408.
- **Step 4, unit 2, where it stands (2026-11-30)**: every plugin's init page hands only what is its own, SilverBullet's
  API and the shared events the core's host's (units 1 to 9 below). Said done too soon in the commit "step 4 unit 2
  done" (corrected here): unit 2 also moves each plugin's SilverBullet code into its `src/host/silverbullet/`, its
  entry only composing, and that is left: 52 entries of scripts/hostisolation.test.ts' `LEAKS` (Database 11, Layout
  11, Toolbar 8, Assets 6, Table 4, Chart 3, DOCX 3, XLSX 3, Tags 1, shared 2; Table's, DOCX's and XLSX's moved since, the bridges' `posAtDOM`, Database's, Layout's and Assets' entries, Toolbar's dom.ts, Assets' settings.ts (a false hit: the scanner, scripts/sourcecode.ts, read a regular expression's quote as a string's start, and the comments after it as code; it reads such literals now), Toolbar's commands module (its list read by its binding, `hostCommands`): 4 left; an entry importing several of its
  binding's files or shared/silverbullet/ directly, `sb-` classes in `dom.ts` files, `Library/` in settings,
  `posAtDOM` in the bridges). Moved since: shared/silverbullet/widgetmenu.ts and position.ts into the core's binding (every
  plugin marking its widgets by `ownWidget`, every bridge's place of a widget the host's `positionOf`). Left:
  shared/configpage.ts (still Table's `tablePlatform` and the core's binding's). **Where it stands (2026-11-30,
  07:20)**: 4 leaks left. Two are texts a user reads, waiting for the user's decision (a text changed is a baseline
  or what a space shows): Silverware Tags' setting hint "SilverBullet's own pages (under Library/: …)"
  (src/settings.ts) and Silverware Toolbar's notification "your settings were updated … (Library/Config)"
  (src/index.ts); either moved into the binding (handed to the code as a text) or kept as said to the user. Two are
  shared/: shared/configpage.ts (`CONFIG_PAGE`, into the core's binding once Table's `tablePlatform` stops saving
  into the configuration page itself: its three settings tests move to the core's) and shared/pages/tags/names.ts
  (`isLibraryPage`, SilverBullet's own pages: to be given by the binding to the page writer's tags part and
  Silverware Database). **Next**: the user's answer on the two texts; then those two; then unit 3.
- **Step 4, unit 2, the host's facts (2026-11-30)**: the user chose (A′): no text moved, the binding gives the host's
  fact and the text keeps its place. The core's host gives `settingsDocument` (the configuration page by name) and
  `ownDocuments` (`is`, `where`: SilverBullet's library pages, `isLibraryPage` now in the core's binding);
  shared/configpage.ts moved into the core's binding (src/host/silverbullet/configpage.ts). Silverware Tags' space
  takes `hostPages` (its bridge's, the host's; the playground's its own), its catalog, guard and the setting's hint
  reading it; Silverware Toolbar's migration notification names the bridge's `settingsDocument`; Silverware Database's
  referable pages leave out the host's own. Silverware Table's bridge has no `saveConfigPage` any more (SilverBullet
  saves through the core's host; its three settings tests replaced by the core's: a page unreadable, a sync conflict,
  and one of the dialog saying why a save failed). The texts a user reads are the same. `LEAKS` keeps only
  CodeMirror's own `posAtDOM` (not SilverBullet's); pagewrites' `ALLOWED` loses `CONFIG_PAGE`. One review by a fresh agent: no bug; fixed: stale docs (Tags' and Table's CLAUDE.md, configpage.ts' comment). `test:ui:sb` of Tags, Toolbar, Table and the core 431 passed (the toolbar's gesture among them), of Database 234; `test:ui` of Tags 29; verify 3411. Step 4's unit 2 done: no leak left. **Next**: unit 3.
- **Step 4, unit 3, Chart's writes (2026-11-30)**: the page writer's `codeBlocks` part gained `rewrite` (a block
  written anew whole, its fences too: Convert) and `insert` (a new block at a place of the text as read, a blank line
  around it, refused where the page changed since: Insert chart, `/chart`). Every write of Silverware Chart goes
  through its controller's page writer (the env's `writer`, a `DocumentWriter`, in place of `replaceRange`): the block
  found by its place in the page writer's own reading (`writeBlock`: which of those alike, its body as that reader
  gives it, CRLF too), the open page planned anew where it was edited between plan and write; a skip flashed (*nothing
  was written*). **Changed for users:** a chart's block indented in a list item is no longer written (its edits refused,
  said: written by hand only), as every plugin's block through the page writer; Insert chart and `/chart` put nothing
  in where the page changed while the table was picked (before: at an offset gone stale). One review by a fresh agent:
  no bug; fixed: a CRLF page's block not found, the replan, tests (CRLF, indented, the layout write's block). New UI
  tests (writes.spec.ts): a block written while the page was edited elsewhere, one changed since its settings were
  opened (each 10× against SilverBullet, 20 passed); `test:ui:sb` of Chart 39 passed; verify 3417.
- **Step 4, unit 3, the DocumentWriter (2026-11-30)**: shared/platform.ts' `Editor` has no `replace`, its `Space` no
  `write`; `DocumentWriter` (both) is apart, the core's host's `writer`, handed by each binding to its page writer
  (`WritingPlatform`, shared/pages/writer.ts) and editing tools alone: Tags' spaces build it, Database's `PagesStore`
  is given a page writer, Table's `MarkdownStore` its writer through the binding's `StoreContext.writer()` (the
  controller holds it beside its platform; `bridgeWriter` for a bridge's). Left for this unit's next parts: Database's
  conversion writes its block through the host's writer from its binding (`app.pageWrites`), the bridges' own
  `replaceRange`/`writePage` (Chart, Layout, Assets, Toolbar, Tags' bridges, Table's insertions). One review by a
  fresh agent: no bug; done as it suggested: scripts/pagewrites.test.ts checks `DocumentWriter` too (the places
  handing it on listed, category "handed on"), Table's store without a space still refuses a page other than the
  open one (`openPageOnly`), Database's field named `pageWrites`, the core's `writer` tested. `test:ui:sb` whole 943
  passed, `test:ui` whole 324 (the marked known failures aside, no flaky); verify 3413.
- **Step 4, units 8 and 9: Silverware Editor and Icons (2026-11-30)**: Editor's init page no longer hands the space's
  pages: `init(bridge, host)` lists them by the core's host where the bridge lists none (its isolation test lets it
  import `silverware-core`; the import is in its main file alone, not its CodeMirror's). Icons' pages hand nothing
  of SilverBullet: nothing to move. One review by a fresh agent: fine; fixed: stale docs, the fallback tested
  (`withPages`, pages.test.ts; no UI test types a `[[` in our editor's field, said first wrongly here and corrected).
  `test:ui:sb` of Editor and Icons 11 passed, `test:ui` 5; verify 3407.
- **Step 4, unit 7: Silverware Toolbar (2026-11-30)**: its init page hands only its own (`start`: the other plugins'
  APIs, the editor's completion, SilverBullet's own toolbar by a selection); SilverBullet ready from the core's
  host's `onReady`; its `Bridge` made of the host (host/silverbullet/index.ts `bridgeOf`); its settings through the
  host's new `saveSettingsIn` (several blocks, one write: the scalars and its favourites' own block, as before); the
  host also hands over the editor's `focus`. One review by a fresh agent: no regression; fixed: stale texts, the
  bridge and the two blocks' save tested. `test:ui:sb` of the toolbar and the core 100 passed, the toolbar again 91;
  `test:ui` of the toolbar 77; verify 3407.
  - **Found, open: the toolbar's gesture button on a phone** (touch.spec.ts:188, "a swipe sideways runs nothing"):
    alone 1 of 10 and 1 of 20 runs fail (playground), the tap after the swipe up applying no bold; the test waits
    for the bar's settling by a pause (`selectByTouch`, 250 ms, and 300 ms after the sideways swipe), which a
    loaded machine outruns. Not this step's (the toolbar's code untouched here): for step K, as the database's
    press beside the block.
- **Step 4, unit 6: Silverware Tags (2026-11-30)**: its init page hands only the index's tags, queried in Lua
  (`start`); its `Bridge` made of the core's host (host/silverbullet/index.ts `bridgeOf`); src/space/silverbullet.ts
  moved to src/host/silverbullet/space.ts (its leaks and page writes leave the lists); settings through
  `saveSettings`; the old exported `start(space, …)` named `startOn` (the playground's too). The core's host gained
  `whenIndexed` (refused where none is handed over, not taken for an index caught up) and reloads the window where
  SilverBullet's reload is not handed over. One review by a fresh agent: no regression; fixed those two, stale docs.
  `test:ui:sb` of Tags and the core 48 passed (twice), `test:ui` of Tags 29; verify 3405.
- **Step 4, unit 5: Silverware Chart (2026-11-30)**: its init page hands only Silverware Table's and Layout's APIs
  (`start`); its `Bridge` made of the core's host (host/silverbullet/index.ts `bridgeOf`); the page's edits from the
  host's `onModified`, its text and name read together; its widgets marked by `ownWidget`; the old exported
  `start(doc, …)` named `startOn`. The shared `Choice` gained `hint` (the filter box's word beside an option, Chart's
  tables' places). One review by a fresh agent: no regression; fixed: the text and the name read together, stale
  comments, `bridgeOf` tested. `test:ui:sb` of Chart, cross-plugin and the core 59 passed (and its known mark),
  Chart again 37; verify 3405.
- **Step 4, unit 4: Silverware Assets and its viewers (2026-11-30)**: Assets' init page hands only the other
  plugins' APIs (`start`); its code keeps its `Bridge`, made of the core's host (host/silverbullet/index.ts
  `bridgeOf`), which gained the files' meta, read and write, every file, `invokeFunction` and `reloadDocument`; its
  settings through `saveSettings`, shared/configpage.ts no longer imported; the page opened told by the host and read
  as it starts (a page told meanwhile kept: the newer). DOCX and XLSX take their notification and SilverBullet's
  commands from the host (their init pages hand Assets' API alone, as PDF's did). Their isolation tests let them
  import `silverware-core`. One review by a fresh agent: no regression; fixed: the start's two reads of the page
  ordered, stale docs. `test:ui:sb` of Assets, its viewers and the core 103 passed, the viewers and Assets again 94
  (their playground tests skip there); verify 3403.
- **Step 4, unit 3: Silverware Layout (2026-11-30)**: its init page hands only its own (`start`: `renderMarkdown`
  with embeds expanded and positions, Silverware Editor's API); it keeps the events that need Lua's own data: a page
  indexed (its grids' links indexed in Lua, `index.indexObjects`) and a page opened (its meta read in Lua, before the
  page is painted). The page edited comes from the core's host (`onModified`, new, beside `runCommand` and
  `uiOption`). Its code keeps its `Bridge`, made of the host (host/silverbullet/index.ts `bridgeOf`); its settings
  through the bridge's `saveSettings` (the host's settings, or `settingsIn` for its own block), shared/configpage.ts
  no longer imported; its widgets marked by the core's `ownWidget`. Layout's isolation test now lets it import
  `silverware-core`. One review by a fresh agent: no regression; fixed: stale comments, `bridgeOf` tested.
  `test:ui:sb` of Layout and the core 132 passed, Layout again 123; `test:ui` of Layout 13 passed; verify 3403.
  The settings' failure notification now says "Silverware:" (the core's), as for Table and Database.
- **Step 4, unit 2: Silverware Table (2026-11-30)**: its init page hands only its own (`start`: `evalExpression`,
  `markdownToHtml` with `${…}` expanded, Silverware Layout's API); SilverBullet's API and the events of a page
  opened and indexed are the core's host's (`hostTablePlatform`, the events subscribed once per window,
  `__silverwareTableEvents`); `init(bridge)` stays for the playground and the tests. The core's host gained the
  editor's undo and redo, the UI's reload and a confirmation's `destructive`. The entry imports its binding's
  `index.ts` alone. One review by a fresh agent; fixed: the layers set on `start` too (a table alone in a space had
  none), the destructive confirmation passed on, a stale comment; tested (start.test.ts, the layers'
  mutation-checked). `test:ui:sb` of the table, the core and cross-plugin 314 passed, again after the fixes 301 of
  the table and the core; `test:ui` 322 passed, 2 flaky as it ran beside the SilverBullet run (28 min, 9 alone):
  Choices' long list dragged (5 runs alone green) and **the toolbar's gesture button on a phone, a swipe sideways**
  (touch.spec.ts:188: 1 of 5 runs alone failed, 5 of 5 on the commit before passed once; a gesture's timing, the
  toolbar untouched here): the toolbar's unit looks at it. Left: the table's `saveConfigPage` path in
  `tablePlatform` (the playground's and its settings tests'), until shared/configpage.ts moves.
- **Step 4, unit 1 (2026-11-30)**: the core's host (`host()`, silverware-core/src/host.ts; its binding
  src/host/silverbullet/silverbullet.ts): SilverBullet's API handed over once by the core's API page, first in its
  block, and the six shared events told once; one `Platform` of them and `settingsIn`, `positionOf`, `commands`,
  `renderMarkdown`, `prompt`, `files`, `indexIdle`, `onIndexSettled`, `onReady`; `ownWidget` (src/widgets.ts) kept
  from SilverBullet's widget menu by the binding. Silverware Database moved onto it in the same commit (its
  binding was the source of the code): its init page hands the other plugins' APIs and `insertAtCursor` alone, its
  platform wraps the host with its settled index (step 9 moves that), `validatePageName` moved to the core.
  Decisions in docs/silverware-core.md *Decided* (2026-11-30). Not yet moved, each with its plugin's unit:
  shared/silverbullet/widgetmenu.ts and position.ts (the core's binding imports them meanwhile), shared/configpage.ts.
  Tests: the binding's units, the database's index wiring (mutation-checked), silverware-core/ui-tests/host.spec.ts
  (10 runs green); `test:ui:sb` of the core and Database 243 passed, `test:ui` 324 passed, verify 3397. One review
  by a fresh agent; fixed: the handover first on the page, a refused notification caught, no `then` on the API's
  proxy, the wiring tested, CLAUDE.md's text. Left: the database's checks of a host lacking `pick`, a selection,
  the Mention Inbox now never fire (SilverBullet 3.0 has them all). Seen twice: codec.fuzz.test (Silverware Table)
  timing out at 5 s in `verify` while a UI run loads the machine, green alone; a test given a time of its own needs
  the user's permission, so it is left as it is.
- **Step 3 (2026-11-29)**: its *Scope* done in one commit (part 1, the engine's move, and part 2, the definitions,
  were written in one working tree before part 1 was committed: one `feat(core)` commit, its bundles its own).
  - **The engine**: shared/formulas moved to silverware-core/src/formulas (`git mv`), built as
    `silverware-core-formulas.js` beside the core's bundle, its public module `src/formulas.ts` (`silverware-core/formulas`,
    every export `@since 1.0`); Silverware Table and Database import it, their bundles taking it as
    `./silverware-core-formulas.js` (scripts/coreexternal.mjs); the isolation tests: nothing of the core's main file
    imports it (by file or by name), the engine imports its own files, `shared/table/`, `shared/filter.ts` and
    `silverware-core` alone, no Preact in it; no plugin imports shared/formulas (it is gone). Bundles, bytes / gzip -9:
    `silverware-core-formulas.js` 102,013 / 33,008 (new); the table's 841,350 / 273,332 before, 746,913 / 243,524 after;
    the database's 579,542 / 191,579 before, 498,182 / 166,089 after; the core's main file 26.9 kB as before (part 1's
    measure; part 2 adds the definitions' holder to it and a few lines to the engine). `shared/table/` is bundled into
    the formulas' file and each plugin's: the engine changes no cell's attribute itself, so `madeFrom` is always the
    plugin's copy's (silverware-core/src/formulas/CLAUDE.md).
  - **The definitions** (P1): `silverware.formulas.defineFunctions` and `defineSource` on the core's API page (priority
    60, which also makes them anew once per load, `formulasAnew`), kept as given in the main file
    (src/definitions.ts), read by the engine as it loads (src/formulas/given.ts: `onFunctionsDefined`,
    `functionsVersion`) and by Silverware Table's sources (`readSources`); `silverware.table.defineFunctions` and
    `defineSource` call them, said deprecated in the table's pages; no plugin's `resetDefinitions` resets them
    (silverware-core/src/definitions.test.ts reads every plugin's pages and code). A mistake's prefix is now
    "Silverware Core: custom functions not defined" (the table's test of it changed for that, and for
    `formulasAnew()` before `resetDefinitions()`, as Space Lua loads them; no other test of the engine changed). The
    database's places read their items again as functions are defined, its kept values told by `functionsVersion`
    (they were kept for the minute before). With the core missing, the gates stub `silverware.formulas` too.
  - **Done when**, as tested: a function defined once is calculated in a table and in a database
    (cross-plugin/ui-tests/formulas/formulas.spec.ts, by `silverware.formulas.defineFunctions`; units: the database's
    calculate.test.ts and core/formulas.test.ts, the table's features/formulas.test.ts, each defining through the
    core); the classes one copy (the same test: a `FormulaError` the helpers make taken by IFERROR in both); a space
    without Silverware Table and Database loads no `silverware-core-formulas.js`, one with them does
    (silverware-core/ui-tests/formulas.spec.ts, the context's script requests); no plugin's API page resets them
    (definitions.test.ts); the engine synchronous, its tests unchanged. New and changed UI tests 10 runs each green
    (formulas 30, the gate 50). One review by a fresh agent of each part, the findings fixed; left: a definition given
    while no reader is there says nothing of a mistake (noted in src/definitions.ts; none comes before the user's
    scripts in practice).
  - **Found under load, open**: silverware-database/ui-tests/database.spec.ts "a press beside the block, on its lines"
    failed in the full `test:ui:sb` of part 1 (and on its retry) and once in 40 runs of its file (4 at once): its
    step "the closing fence", the press landing in the editor, the block's markdown shown (trace: the press 400 ms
    after the step before). The same 40 runs on the commit before (a worktree of HEAD) passed it, and showed another
    test flaky (the item's icon picked in the peek, database.spec.ts:1091). Alone, 10 runs green. Not fixed here: a
    race of the press beside a block (the database's `pressBeside`) or of the test's wait, to be found with the
    database's known bugs (step K) unless it shows again.
  - **The full suites on both parts** (2026-11-29, 20:06 to 21:18 CET): `test:ui:sb` 938 passed, 2 flaky, 2 failed;
    `test:ui` 324 passed. The 2 failed were the table's settings baselines (desktop and phone), its sources' hint
    now naming `silverware.formulas.defineSource`: written anew on purpose, one line each. The 2 flaky (layout's
    guides, the table's System: Reload) both met `net::ERR_NETWORK_CHANGED` on the same server at once, the
    machine's network, not the code. The database's press beside the block passed this time.
  - **The changed baseline group approved by the user** (2026-11-29): the table's settings, desktop and phone, the
    sources' hint text alone. **Next**: step 4.

- **Step 2 (2026-11-29)**: its whole *Scope* done. Preact 11.2.0 and @preact/signals 2.11.4 pinned (exact, in
  devDependencies), every value of `preact`, `preact/hooks`, `preact/jsx-runtime`, `@preact/signals` re-exported by
  silverware-core/src/api.ts `@since 1.0`; a plugin writes Preact's own imports, its bundle takes them from
  `./silverware-core.js` and any other module of Preact is refused (scripts/coreexternal.mjs, the build's and the
  playground's); `.tsx` in tsconfig, vitest, Playwright, the CI groups and every scanner of sources; the layers that
  draw nothing checked to import no Preact (scripts/preactlayers.ts, in the isolation test of each plugin having
  such a layer, all but Assets DOCX and Assets PDF (and the core's formulas since step 3), and shared/imports.test.ts);
  the core's component `src/ui/chain.tsx` with its `act` test proving the chain; the rule *Two ways to make DOM* in
  the root CLAUDE.md. Bundles measured (step 2's section). The full `test:ui:sb` (938 passed, 1 flaky:
  `ERR_NETWORK_CHANGED` on the machine's network, the database's calendar test passing on its retry) and `test:ui`
  (324 passed) green; the core's `ui-tests/` 10 runs green (60). Two reviews by fresh agents, their findings fixed;
  kept as they are: the table's isolation patterns naming its own `.ts` files (a `.tsx` target already fails the
  lookahead that allows only those). **For the user**: the core is still 1.0.0, unreleased (never on `main`) and its
  bundle grew from 36 B to 26.9 kB: a test space that installed the 1.0.0 of step 1 keeps the old bundle until the
  core is installed anew (Library: Install of it, or its files deleted and Library: Update All). **Decided by the
  user (2026-11-29)**: the core stays 1.0.0 through the work, released once with everything at step 11; no bump
  before.
  **Next**: Checkpoint A, then step 3.

- **Step 1 (2026-11-28)**: its whole *Scope* done and pushed (commits `feat(core)`, `test`, `test(core)` of that day).
  Every plugin starts through its gate (silverware-core/ui-tests/gate.spec.ts: with the core; no core, 0.9.0, 2.0.0,
  each plugin's message told once, its API's stubs refusing alike, no command, no table drawn; the toolbar alone
  refused, Assets and Layout starting without its `defineActions`), 10 runs each green; the full `test:ui:sb` (937
  passed) and `test:ui` (324 passed) green with it; two reviews by fresh agents, their findings fixed. **Left, the
  user's**: Library: Install of a plugin from the pushed branch's GitHub URI installs the core by its `../`
  requirement (step 1's *Done when*): **checked by the user, 2026-11-29**, in a clean SilverBullet 3.0.0 (no library;
  a repository page listing Silverware Table from the branch): installing Silverware Table installed Silverware Core
  beside it in `Library/damesene/`. Step 1 done. Found, not verified:
  - Library: Update All installs a core **not installed**, as the gate's message and the core's library page tell
    the user: **checked by the user, 2026-11-29** (the core's files deleted: the Library Manager showed the
    requirement missing; Library: Update All put the core back).
  - The bundle's external `./silverware-core.js` (scripts/build.mjs) being the same module instance as the gate's
    `js.importFromSpace("Library/damesene/silverware-core.js")`: **verified in step 2** (2026-11-29,
    silverware-core/ui-tests/module.spec.ts: a module beside the core importing `./silverware-core.js` gets the
    gate's module; a mutant of the spec importing `./silverware-core.js?x`, run once and not kept, showed two).
  - With no core, the twelve plugins' notifications stack (one each), and each load of Space Lua while refused tells
    them again (the gate runs anew): seen, left as it is (the user's to decide, at release).
  - check-build's gate checks (scripts/coregate.mjs `validateGuarded`, `validateOthersTaken`) read each line of the
    pages: a guard goes on its `if`'s line, another plugin's function named whole (silverware-core/CLAUDE.md).
    (`validateOthersTaken` replaced by `validateOwnApi` in step 8, 2026-12-05: no plugin's Lua reads another's API.)

- **Done and pushed** (branch `silverware-core`, each a commit of its own): step S items 1 to 4, and item 5 for
  Silverware Database (`silverware-database/ui-tests/baselines/views.spec.ts`, `overlays.spec.ts`, `dialogs.spec.ts`,
  `menus.spec.ts`, `properties.spec.ts`, `editors.spec.ts`: done, *Next* 2) and for Silverware Table's dialogs and
  menus (`silverware-table/ui-tests/baselines/`, *Next* 2), and for Chart, Layout, Assets, Tags and Toolbar (each
  `<plugin>/ui-tests/baselines/<plugin>.spec.ts`, *Next* 2): item 5 done; and the shared baseline code with a part's
  place (*Next* 1). Fifteen known bugs are marked, in sixteen tests (step S, *Known*;
  `grep -rn "test.fail(" */ui-tests`).
- **Decided with the user (2026-11-28)**: the rendering baselines stay text, never screenshots: the DOM is a public
  surface (a theme's selectors: docs/silverware-preact.md, *Choice*, *Risks*), which a picture does not guard, and
  pixels differ between machines (on Windows the tests run against SilverBullet's release, not Docker). What text
  did not see, a control **covered** by another element (a layer's z-index, another plugin's overlay) or **clipped**
  by an ancestor, is recorded as text from step 6 on, its first unit (step 6, *Scope*): the overlays' layers change
  there. A baseline failing with nothing changed is written down here, each time; a part failing so again has what
  it records narrowed there alone, never everywhere.
- **Decided with the user (2026-11-27)**, after a review of the first answers against the plans and the code:
  - **Item 5 records every dialog, menu and floating list a later step changes, now**, before step 1: steps 1 to 5
    already reach them (step 3 the function dialog's list and help; step 4 every settings dialog, through
    `Platform.settings`, and a chart's block written by the `codeBlocks` part; step 5 where Silverware Table's
    toolbar, menus and controls are placed, `viewBounds`, and the side panels, by the core's watcher of the editor's
    area), steps 6 and 7 move them all. The parts, by plugin (each plugin's `baselines/` folder a CI group):
    Silverware Table's eight dialogs (settings, conditions, pivot, view, function, choices, result view, Excel
    export), its toolbar and menus, its floating lists (the choices list, the formula hint, the cell popup);
    Silverware Database's settings, conflict and delete dialogs, its Visible properties and Group submenus, the
    peek's icon and colour popover (its place menu, Properties and peek are recorded); Silverware Chart's settings and
    menu; Silverware Layout's page dialog and its handle's menu; Silverware Assets' settings dialog and file menu;
    Silverware Tags' settings and manager; Silverware Toolbar's settings and popup (narrowed with the user,
    2026-11-27: *Next* 2). Five small units beyond the database's.
  - **Placement is recorded too**: `lookOf` measures boxes against the part itself only, so a menu moved off its
    button, a dialog no longer centred or a panel shifted would pass. Before the parts above, `lookOf` and
    `settledLook` take an optional anchor: the part's box against it (the button, the widget) and against the window;
    the baselines recorded without it stay as they are. A menu opened near the window's right or bottom edge (its
    flipped place) and the phone's sheet are recorded among the parts.
  - **Form fields' state is part of a DOM baseline** (decided with the user, 2026-11-27): `domOf` records an `input`'s,
    a `textarea`'s and a `select`'s value, a box's `checked` and the option chosen (properties, which attributes do
    not show), what differs between runs replaced as the folder is: a conversion that loses a dialog's values while
    drawing the same boxes fails. The baselines recorded before it are written anew once, in a commit of their own,
    its diff (values added, nothing else) shown to the user.
  - **`main` is merged into this branch at a checkpoint only**: SilverBullet's image (Dependabot) and `main`'s fixes
    can move baselines, and each baseline written anew is the user's. The baselines are run before and after the
    merge, and written anew only in the merge's own commit, their diff shown to the user.
  - **The lists left of items 2 to 4** are each recorded **before the earliest step that changes it starts**. Those
    steps 3 to 5 change are part of step S's *Done when*: Silverware Table's functions and sources reset by a reload,
    Silverware Icons' `defineSets` after a reload, Silverware Database's press beside its block, the Tags panel
    across a reload, Silverware Layout's font zoom, Silverware Assets' File: Upload, a chart's exact block after a
    settings change and settings saved on the second of two blocks alike, Silverware Tags' operations with their
    Undo, Silverware Editor's keys in each host (Ctrl+Z, Ctrl+Y, leaving by a press beside, Ctrl+Enter, the notice of
    a key SilverBullet keeps). The rest are the first task of the step that changes them, written into its section:
    item 3's stackings left (step 6), the picker's states (step 6), `onWrite` reset and Layout's providers registered
    again (step 8).
  - **Item 6 measures in both places**, each for what it shows (the conversions change the views' code; SilverBullet
    draws the block's widget anew on a write, renders a code widget twice, empties the index while a page is indexed
    again: what the playground has none of):
    - **The playground**: one drawing's cost, steady. `database.html?big=N` (a database of N items over the memory
      store) and `__bench.store().changeOutside(…)` (an item changed elsewhere), as measured on 2026-11-22
      (docs/silverware-database-formulas.md); N 1,000 and 10,000, `silverware.database.pageSize` N (the drawing the
      conversions change) and the default 50 (what users get: Load more). Silverware Table by its playground's
      benchmark (`playground/benchmark.ts`, `profile.ts`), 1,000 and 10,000 rows: its tables are not converted to
      Preact, so its numbers watch steps 4, 5 and 9.
    - **SilverBullet**: **how many times** each action draws the place and the view (counted by a MutationObserver
      the spec sets on the page, the `.swd-place` and view roots added: never a counter in `src/`; the number steady
      where the time is not), and its time: the page opened, the block written (a filter by Enter), an item changed
      elsewhere, a filter typed. A database of 1,000 items (5,000 if its indexing, once per size, stays within a few
      minutes), seeded as `silverware-layout/ui-tests/bench.spec.ts` seeds its space, `silverware.database.pageSize`
      set to its size and to the default 50, as in the playground.
    - Per view (table, list, board, calendar, timeline): the first draw until the place holds still, the redraw
      after an item changed elsewhere, each filter key to the frame after it, Load more, a board's drag's frames;
      each with the long tasks (over 50 ms) and the nodes added and removed. One warm-up left out, then the median,
      least and most of 5; `--workers 1`, nothing else running.
    - Benchmark specs run on request (`SW_BENCH=1`, skipped otherwise), as `bench.spec.ts`. The numbers in a table
      in item 6's entry: what, items, time, draws, the commit, the date, the machine, SilverBullet's version. After
      each conversion (step 10) both are run on the commit before it and the one after, in the same session: numbers
      months apart (another machine, SilverBullet, Chromium) are not compared.
- **Next, in order**:
  1. **Done (2026-11-27)**: `scripts/ui-test-baselines.ts` has `PHONE`, `Part`, `recordParts` (a test per device,
     part and theme; the spec gives a `declare` that destructures its fixtures, as Playwright reads a test's fixtures
     from its parameters and keeps its file, and so its baselines' folder, where `test()` is called) and `lookOf`'s
     and `settledLook`'s optional `place` (`@place`: the part's box against the window and its `anchor`; probed on the
     database's menu: under its ⋯, right edges aligned). `overlays.spec.ts` uses it, its baselines unchanged;
     `views.spec.ts` takes `PHONE`. No part records its place yet: the parts below use it (a part laid over the
     page alone, its anchor one visible element).
  2. **Item 5's parts** (the decision above), a unit per plugin folder (Silverware Table perhaps two: its dialogs, then
     its menus and floating lists), each the database's way: a part per thing drawn, opened in its theme, its DOM from
     the light run, its look per theme and device with its placement, a `keptThrough` check of one action it redraws on.
     Silverware Tags and Toolbar have no `space` fixture (Tags: `openManager`, `pageName`; Toolbar: its favourites
     fixture): adapt to their helpers; moving them onto `withSpace` is not this item's. How to open some: Assets' side
     panel and a file enlarged, `silverware-assets/ui-tests/stacking.spec.ts`; the toolbar's settings, `openSettings` in
     `silverware-toolbar/ui-tests/settings.spec.ts` (moved into its `helpers.ts` to share it); the tags' manager,
     `openManager` (its views By tag, By page and Cleanup, and a review). Their stability actions: Assets, another file
     opened in the panel open; the toolbar's settings, an item's icon or label typed, the dialog's other rows kept; the
     tags' manager, the search typed, the tree's rows kept. **Baselines run against SilverBullet's release alone**: a
     baselines spec skips the playground (`test.skip(!onSilverBullet, …)`, as the database's helpers do), as
     `expectBaseline` keeps one file per name and the playground draws otherwise; a baseline differing on SilverBullet's
     edge is told to the user, never recorded for edge. Edge is not run per unit: CI's `edge-tests.yml` runs it as
     `main` or edge changes, and a difference found there is reported, not fixed in the spec. The `baselines/` area
     folders were agreed with the user (item 5's layout, below). Then mark item 5 done in *Progress* and here. **Done so
     far**: Silverware Table's eight dialogs (`silverware-table/ui-tests/baselines/dialogs.spec.ts`, each with its place
     in the window, each on a start page of its own, a `Part`'s `details`: `startingOn`), opened as a user on each
     device does (a desktop: a hover, a right click, clicks, a result's ⤢; a phone, `pointer: coarse` under the Pixel
     7's emulation, probed: a tap shows the toolbar, a long press a menu, taps choose, a result from its cell's menu,
     Show result). Silverware Table's toolbar, a cell's, a column's and the ⋯ menus, a choice column's choices, a
     formula's help, a filter's bubble and a cell's popup over a long text, each with its place against what it opened
     from, and a choices list near the window's bottom, laid above its cell (`menus.spec.ts`; the presses as a user's on
     each device, `press`, `barOn`, `barAction`, `menuOf` at a fixed point, `editCell`: Enter, a second tap on a phone,
     in its `helpers.ts`). A formula's help wider than a phone's window found (*Known*); a phone's filter row drawn
     twice and a table scrolling to and fro, first marked, were the emulation's (*Known*'s rule); the bubble's and the
     popup's baselines on a desktop alone (`Part.devices`), the formula's help recorded on a phone as it is (its fix
     shows as a change of that baseline). A fill's tip (a drag) is item 3's, left for step 6. Silverware Database's
     settings, a Properties save's conflict and Delete database dialogs, the ⋯ menu's Visible properties, Group and
     Group by submenus, the view picker's and the sort's menus, the peek's icon and colour popovers
     (`silverware-database/ui-tests/baselines/dialogs.spec.ts`; opened by clicks and taps: the database has no long
     press; `onPhone` and `press` moved to `scripts/ui-test-helpers.ts`, the table's helpers taking them there; the icon
     picker narrowed by a search, its thousands of icons Silverware Icons'), the settings on its General and Views tabs,
     and a `keptThrough` of Visible properties' eye; a draft of Properties not told of a change made elsewhere and that
     menu drawn anew whole found (*Known*). The database's last unit, in two commits (agreed with the user, 2026-11-27:
     smaller to review, the editors' data no hold on the rest). **First, done**: the ⋯ menu's Color by submenu and its
     title turned into the name's field, a calendar's Start and a timeline's End submenus (`views/spans.ts` `spanMenu`),
     the ⋯ menu of a place at the bottom of SilverBullet's scroller, laid above its button (`menus.spec.ts`; the page
     scrolled to its end, the button by `scrollIntoView` end: a phone's bar lies under the scroller, so the scroller's
     bottom, not the window's), Properties' option palette and icon picker and a formula's names offered
     (`properties.spec.ts`, the list on a desktop alone: in the emulation it closes as typed); what the specs share in
     `baselines/parts.ts` (not a spec); for Silverware Table a `keptThrough` each: the toolbar's Filter pressed
     (`menus.spec.ts`) and a height typed in the settings (`dialogs.spec.ts`, kept). The table's toolbar drawing its
     buttons anew found (*Known*); a phone's formula names closed as it is typed, first marked, was the emulation's
     (*Known*'s rule). A menu held in the window at its right edge (`placemenu.ts`' clamp to `innerWidth`) is not
     recorded yet: the ⋯ menus are laid leftwards from their button and the view picker's is laid rightwards from its
     button near the place's left (x 93 on a phone, the menu ending at 303 of 412), so none reaches it (the peek's
     colour popover at the right margin is `views/popover.ts`'); recorded first in step 6 (the overlays), a tool menu in
     a window narrower than its left edge plus its width. `keptThrough` now throws where two items share a name or one
     has none (a module's settings row has no `data-swt-setting`: rows are named by their text). **Second, done**: a
     cell's editors laid over the page (`editors.spec.ts`, on `parts.ts`, its font the place's, iA-Mono): a person's
     names offered (Anyone: a field taking any name), a multiple select's boxes, a reference's search (the space's
     pages: no database of its own; narrowed to the test's two pages and a new one), a value's files and a file's menu
     (an image under `<root page>/files`, Silverware Assets installed in the test space), a link's fields; the link the
     table's last column, so on a phone its panel, the reference's and the boxes' are held at the window's right edge
     (`views/float.ts`' clamp, every panel's, the typed select's suggestions too); a `keptThrough` of the reference's
     search typed on (known: its list drawn anew, *Known*). A select's and a date's pickers are the browser's (none to
     record), and so is an item's removal (`editor.confirm`). **After it, the rest of item 5 narrowed** (decided with the user,
     2026-11-27, weighing what the units found against their cost: the first ones found most, the submenus and popovers
     on the shared menu code little): one small unit a plugin, its main settings dialog and its main menu alone, what a
     step of the rewrite changes: Silverware Chart's settings and menu, Silverware Layout's page dialog and its handle's
     menu, Silverware Assets' settings dialog and file menu, Silverware Tags' settings and manager, Silverware Toolbar's
     settings and popup. Left out, on purpose: Layout's column grips' menu, Assets' insert and rename dialogs, side
     panel and file enlarged, Toolbar's action panel and Turn into list (the shared menu and dialog code they stand on
     is recorded; each part a later step changes on its own gets its baseline in that step, before it). **Chart,
     Layout and Assets, done** (2026-11-28, each `<plugin>/ui-tests/baselines/<plugin>.spec.ts`): Silverware Chart's
     ⋯ menu (the chart hovered, on a phone tapped: Chrome sends a tap's mousemove, which shows its toolbar) and its
     settings dialog (General's rows, a switch's track; a `keptThrough` of a switch turned on: its rows kept), and a
     known bug (a menu inside a menu, *Known*); Silverware Layout's settings dialog (its Page tab's slider, amount,
     px/% segments, alignment; its subtitle, the page's name, written one length before it is read) and a small
     table's handle's menu (Align alone; on a phone a handle shows only beside a widget narrower than the window);
     Silverware Assets' settings window (its first tab) and an image preview's "…" menu. **Tags and Toolbar, done**
     (2026-11-28): Silverware Tags' settings dialog and its manager (By tag on the sample's pages, its first tag
     chosen), and a known bug (the manager not over a phone's whole screen); Silverware Toolbar's popup of every action
     (from the bar's "…": on a phone the bar docked at the bottom, its fixture keeping an emulated phone's touch,
     `hasTouch`) and its settings dialog from it, and a known bug (the popup's actions wider than its list). Item 5 is
     done. The toolbar's bar of a chart
     is left out (the narrowing: its menu's place follows it). A fixture that gathers the page's errors itself hands
     them to `expectNoPageErrorsYet` by `gatherPageErrors` (Silverware Chart's, as the table's). **Two runs of one
     target never at once** (the root CLAUDE.md): a re-record started beside a `--repeat-each` run failed both.
  3. **The lists left of items 2 to 4 that steps 3 to 5 change** (the decision above), each in the plugin's own
     `ui-tests/` beside the item's other tests (`reload.spec.ts`, `writes.spec.ts`, `undo.spec.ts`, `hosts.spec.ts`).
     What the tests had of each (read 2026-11-28; the new test goes where it says):
     - Silverware Table's functions and sources across System: Reload: no UI test (unit tests alone:
       `features/formulas.test.ts`, `host/silverbullet/sources.test.ts`). In `silverware-table/ui-tests/reload.spec.ts`,
       with `sources.spec.ts`' `defineSources`, `SAMPLE_SOURCES` and its `=COUNTIFS(@tasks[done], "FALSE")`; functions
       by a `Library/` page calling `silverware.table.defineFunctions` (no helper yet).
     - Silverware Icons' `defineSets` after a reload: none. In `silverware-icons/ui-tests/reload.spec.ts`; its `open`
       writes under `UiIcons/` alone, so a `Library/` page needs a writer and its cleanup in its helpers.
     - Silverware Database's press beside its block: `database.spec.ts` (five points, without a reload) asserts the
       place shown and no fence alone. Missing: the caret and focus after it, the page unchanged, and after a reload.
       In `silverware-database/ui-tests/reload.spec.ts`.
     - Silverware Tags' panel across a reload: none (the manager alone). In `silverware-tags/ui-tests/reload.spec.ts`
       (`panelRow`, `panelAction`, `openManager`): a row opened gives one manager.
     - Silverware Layout's font zoom: `fontsize.spec.ts` exact (a pixel a step, the label, Ctrl+0), a browser reload
       alone. Missing: a step after System: Reload (a listener twice: two px a notch). In `fontsize.spec.ts`.
     - Silverware Assets' File: Upload: `insert.spec.ts` exact. Missing: one dialog after System: Reload, none told;
       the setting off. In `silverware-assets/ui-tests/reload.spec.ts` (`uploadReplaced`, `dialog`, `rows` moved from
       `insert.spec.ts` to helpers).
     - Silverware Chart: `writes.spec.ts` has the Type menu on the second of two blocks alike and Save with nothing
       changed, exact; a settings Save that changes something only by fragments (`chart.spec.ts`). Missing: the whole
       page after such a Save, on the first and on the second of two blocks alike. In `writes.spec.ts`.
     - Silverware Tags' operations with Undo: `undo.spec.ts` exact for Remove, merge, Cleanup's merge, by page.
       Missing (item 4's own list): Rename exact, Remove of several, the subtags' options, Page tags, the panel's + and
       −, the Undo command, a custom operation's, Undo of a page changed since, Add to and Remove from pages. In
       `undo.spec.ts` (`writtenThenUndone`).
     - Silverware Editor's keys: hosts are a grid's cell and the peek (Silverware Table's cell is not the editor).
       Ctrl+Z and Ctrl+Y in the grid (the editor not ensured), Ctrl+Z alone in the peek; a press beside, by
       fragments; Ctrl+Enter in neither (the grid binds `Mod-Enter` to leave; the peek passes keys: today's to record);
       the notice of a kept key in the grid, in the peek only in its name's plain input. In
       `silverware-editor/ui-tests/hosts.spec.ts`, the editor ensured (its "opened again until it is the editor").
     **Done** (2026-11-28), each where it says above: Table's VAT and sources read after System: Reload (a formula of
     each written again; `setOtherFile` writes a script's JS module); Icons' set of one's own still answering, defined
     once (whether its script ran again cannot be told: the registry keeps the sets of before until a new one, and
     SilverBullet was seen running a deleted page's block again after a load of the page: for step 3, which moves the
     registries); Database's press beside after a reload (the caret left at the page's end, the editor not focused,
     nothing written); Tags' panel across a reload (its row drawn anew pressed); Layout's notch a pixel after a reload;
     Assets' File: Upload after a reload (the command defined anew waited for); Chart's settings changed, the page whole,
     on the second of two blocks alike too; Tags' rename exact and undone, the Undo command, Undo of a page changed
     since; Editor's Ctrl+Z, Ctrl+Y, Ctrl+K said in the grid and the peek, Ctrl+Enter (the grid leaves, written; the
     peek binds none: the editor's own, a line more indented as the last). Left of item 4's Tags list, for step K or
     the step that changes them: Remove of several, the subtags' options, Page tags and the panel's + and − with Undo,
     a custom operation's Undo, Add to and Remove from pages.
  4. **Item 6** (the decision above): the playground's benchmark and SilverBullet's, their first numbers written.
     **Done** (2026-11-28): numbers in step S, item 6; a race of a database's filter found by it written there.
  5. Step S done: *Progress* updated, the *Known* list reported to the user (not a wait, *Rules*: step S's rest and
     step 1 run on). **Done** (2026-11-28). Then **step 1** (its section below), its commits pushed to
     `silverware-core`.
- **How each unit of work is done** (the user's way, agreed 2026-11-26), one unit (a test file, a part of an item) at
  a time:
  1. Write it; run it once (`npm run test:ui:sb -- <file>`: it starts SilverBullet's test servers in Docker itself,
     from port 3010; and `npm run test:ui -- <file>` where the plugin has a playground and the test is no baseline).
     A **new baseline** is written by `SW_BASELINES=update npm run test:ui:sb -- <folder>`, its JSON read (does it hold
     what the part shows: the dark theme's colours, the phone's size, no "none" where a part should be), then checked
     by a run without the variable. Writing new baselines is the agent's work; **an existing baseline that changes is
     the user's decision** (*Stop and ask*): never written anew to make a run pass.
  2. Run the new files 10 times in parallel (`--repeat-each 10`): every run green, none flaky. A flaky one is a race
     or a value that differs between runs: find which and fix it, never a pause or a retry. A value of a baseline
     that differs between runs is made stable (`opaque`, `replace`, `omit`, `settledLook`'s waits, opening the part
     in its final state) or its part left out of `parts` with a comment saying why; `TOLERANCE` (1 px) is raised
     only by the user.
  3. A review by a fresh agent (a general-purpose subagent, read-only, no Playwright: a run may be using the
     servers) given the files and the task, not your conclusions: the new specs and their baseline JSON, the helpers
     they use, the root CLAUDE.md's interaction-test rules, step S's item and *Rules of this work*; asked for races,
     values that differ between runs, assertions weaker than a test's title, parts or states left out, rule
     breaches, each finding with file:line and a fix. Fix what it finds; send the fixes to the same agent
     (SendMessage) for a second look; repeat until it finds nothing that matters.
  4. `npm run build`, then `npm run verify` (read its "Tests N passed"); one commit: Conventional Commits, one line,
     imperative, no body, no co-author trailer (root CLAUDE.md), scoped by the plugin where it is one plugin's
     (`test(assets): …`), no scope where it spans several; **push to `silverware-core`** (the user asked for that
     after each unit of step S; never to `main`).
  5. This section and the item's entry updated in the same commit, so nothing is kept only in a conversation.
- **Runs longer than a few minutes go detached**: the Claude session runs in code-server's extension host, which
  code-server stops 3 hours after its last browser tab closed (and a session controlled from a phone by Remote Control
  keeps no tab open), killing the session's background commands with it. Write the runs into a script in the
  session's scratchpad that appends a line per step to a results file there (each step's exit code and its
  "N passed / failed / flaky" line, a last line `done`), start it with
  `setsid nohup <script> > /dev/null 2>&1 < /dev/null &`, then wait for `done` in a background command (a loop
  reading the file every 30 s). A restarted session reads the file to know where the run got to. A run stopped half way leaves SilverBullet's test containers:
  `docker ps --format '{{.Names}}' | grep silverware-ui-tests | xargs -r docker rm -f`. Never two runs of one target at
  once (their ports collide). `pkill -f` with a pattern from the command line kills the shell running it: list the
  pids (`ps aux | grep …`) into a file and `kill` them.
- **What was found the hard way** (each also in the entry it belongs to):
  - Dark theme: SilverBullet 3.0 follows `prefers-color-scheme` (`page.emulateMedia`, then wait for
    `data-sb-scheme`); a `data-theme` set by hand changes no colour. A part that copies colours as it opens (the peek)
    is opened in its theme, the switch while open a test of its own.
  - A fixed day: `page.clock.setSystemTime` before the page loads (the time runs on); `setFixedTime` stops it and
    SilverBullet never finishes indexing.
  - Values given in the order things were read (a database item's `data-item`, `page-1`, `page-2`) differ under load:
    `domOf(…, { opaque: ["data-item"] })` numbers them by where they are drawn. A test folder's name (in an `href`,
    URL-encoded) is replaced. The focus ring (`outline`) is not part of a look.
  - CodeMirror draws the lines in view only: a widget under a long text is drawn once scrolled to.
  - Silverware Editor's editor loads when the browser is idle: a cell or peek opened before keeps a plain field;
    tests wait for it first, `editorLoaded(page)` (scripts/ui-test-helpers.ts), then open the field once (the retried
    opening of before replaced, 2026-12-04: *Before step 8*).
  - A database's module start (the peek, Properties) follows its init page: after System: Reload, wait for what it
    draws (the place menu's Properties) before using one.
  - `test.fail` with no reason, or before the setup, takes any failure for the known one: the rule in *Rules of this
    work*; `expectNoPageErrorsYet(page)` on the line above it; `scripts/ui-test-locks.test.ts` checks both.
  - CI runs the UI tests against SilverBullet alone: a playground's failure shows only in a local `npm run test:ui`.
    Silverware Table's touch tests of a tall dialog started on the sample page and set their own with `setPage`, so
    `cell(page, 1, 0, 1)` was the sample's table till the new page was drawn: the pivot's failed on every run from the
    commit that added it. They now start on their pages (`startingOn`), as the table's CLAUDE.md says.
  - A part whose place differs run to run may move by itself: watch it from before the action that opens it (its
    scroll events, or `requestAnimationFrame` in one `evaluate`) before taking it for a race of the test (a phone's
    table scrolling to and fro, found the emulation's, *Emulation's, not bugs*: read twice a second apart it seemed
    to land at random; read every frame it went to and fro for about 20 frames and then stayed).
  - Probing SilverBullet: a temporary spec under `cross-plugin/ui-tests/probe/` printing what it reads
    (`console.log`, read with `grep`), deleted after; what it found written here or in the plan.

- **Step S, how it is laid out** (agreed with the user, 2026-11-26): the plugins together are `cross-plugin/ui-tests/`
  (SilverBullet only; an area folder each, a CI group each: `stacking/` now). System: Reload goes in **each plugin's**
  `ui-tests/`, every one of the 12 (the viewers and Icons too: their init or API page runs again), a
  shared helper for the reload in `scripts/ui-test-helpers.ts`; "no listener twice" is checked by behaviour (an action
  done once: one write, one menu, one notification), never by hooks in `src/`. Item 3 covers every stacking, a
  plugin's own too (its menus over its dialogs, its controls over its widgets), those in its plugin's folder.
- **Shared helpers**: `scripts/ui-test-helpers.ts` has the space fixture (`withSpace`) and the page's errors
  (`pageErrors`); `cross-plugin/` uses them. The plugins' own helpers still have their copies: moved onto these when
  touched, not all at once.
- **Item 1 done** (`cross-plugin/ui-tests/stacking/stacking.spec.ts`, 12 scenarios, each green 10 times in
  parallel): Assets' dialog and side panel over the peek, Icons' picker over Properties (Esc, Tab and Shift+Tab at
  the dialog's edges, on top) and in the toolbar's settings, the toolbar and its popup over the peek and over a grid's
  cell, one menu open across plugins (by a command and as a user goes), a database over the window with its own menu
  on top and the toolbar standing back. **One menu open holds today by the focus leaving a menu or a press beside
  it**, no rule the plugins share (a database's menu closes as the focus leaves it or by a press beside it, the
  toolbar's popup by a press outside): the core's one stack of overlays (step 6) makes it a rule.
- **Item 2 done** (`<plugin>/ui-tests/reload.spec.ts` in each of the 12; `reloadSpaceLua` in
  scripts/ui-test-helpers.ts runs System: Reload and returns once Space Lua has run again, probed; what a plugin
  starts after its init page, a database's modules, is waited for by what it shows): after it each plugin works once
  (one bar, one menu, one editor, one chart toolbar, a row or an action done once, Silverware Assets' Upload file
  there with no notice of its actions defined again, Ctrl+Z undoing one edit, a preview or chart drawn once for an embed put in after), Undo kept, a
  table's sheet view kept, the toolbar's favourites kept, a peek's typed text written once. Not yet exercised by
  it (each re-run by a load, the cheapest check named; when each is recorded: the decision of 2026-11-27 above): Silverware Table's definitions and `onWrite` listeners
  reset (a unit test: one listener after a reset), Silverware Icons' `defineSets` (a `Library/` set, reloaded, its
  icon drawn, no notification), Layout's handle with each provider registered again (one handle on a table hovered),
  Silverware Database's press beside its block, the Tags panel (a row opened: one manager; a manager open across the
  reload), Layout's font zoom (one step per Ctrl+scroll), Assets' File: Upload (one dialog).
- **Item 3 done** (`onTopAt` and `ON_TOP` in scripts/ui-test-helpers.ts, each corner read past its own rounding;
  `<plugin>/ui-tests/stacking.spec.ts` in Chart, Layout, Table, Database, Assets, Toolbar and Tags): each plugin's own
  layers on top whole, and where one has an Esc, it closes that layer alone, what is under it kept in its own state (a
  selection, a chart's toolbar, a table over the window): a chart's toolbar, menu and settings; a grid's cell grip
  and handle with their menus; a table's toolbar, menu, round + and a dialog, and the table over the window with its
  toolbar and menu; a database's place menu, Properties, a value's files' popup with a file's menu over it, the peek
  and its color picker; Assets' file menu, side panel and a file enlarged (its box, not the backdrop); the toolbar's
  bar, popup, an action's panel and Turn into list; the tags' manager. Across plugins: item 1. Icons, Editor and the
  three viewers lay no layer of their own. **Not covered yet** (by worth): Properties' own menus over its dialog, a
  filter or sort tool's menu, Table's choices list, cell popup, formula hint and fill tip, Layout's Move to grid
  picker, Assets' Rename and insert dialogs and upload progress, the plugins' settings windows.
- **Item 4 done** (what the existing scenarios left out, recorded as it is today, each test's writes whole):
  Silverware Tags' manager: Remove, a merge, Cleanup's merge and a change by page, each with every page it wrote
  exactly, then undone, every page back (`silverware-tags/ui-tests/undo.spec.ts`; only Rename's Undo was tested). A
  chart's block: written into the one of two alike it was changed on; the settings saved unchanged writing nothing,
  a block following a table too; two blocks alike following one table both written by a cell's edit, the table as
  Silverware Table writes it (`silverware-chart/ui-tests/writes.spec.ts`). Silverware Icons' picker keys: at its
  edges, with the search empty, given back to the search as a key is typed (`silverware-icons/ui-tests/keys.spec.ts`).
  Silverware Editor's field in its two hosts (a grid's cell, a database's peek: the only `editors.create`) writing
  what SilverBullet's page editor writes for the same keys (`silverware-editor/ui-tests/hosts.spec.ts`, the page the
  reference: a list ended by Enter on its empty item puts the next text on the line after it, which Markdown reads
  as the item's; the page does the same). **Not recorded yet**: Tags' Remove of several tags, Remove taking the text
  too or from page tags only, the subtags options, Page tags on the open page, the panel's + and − and their Undo,
  the Undo command, a custom operation's Undo, Undo of a page changed after it, Add to pages and Remove from pages
  from a tag; a chart's exact block after a settings change, settings saved on the second of two alike; the picker's
  Nothing found, a group with a search, a tab switched; the editor's Ctrl+Z and Ctrl+Y per host, leaving by a press
  beside, Ctrl+Enter in a cell, the notice of a key SilverBullet keeps.
- **Item 5, how it is laid out** (agreed with the user, 2026-11-26): each plugin's baselines in an area of its own,
  `<plugin>/ui-tests/baselines/` (a CI group each), on `scripts/ui-test-baselines.ts`: `domOf` (normalized DOM),
  `lookOf` (computed styles and boxes of named parts against the part's own box, a part holding text without its
  width), `expectBaseline` (a file each, `<spec>.baselines/<name>.json`, boxes within 1 px; `SW_BASELINES=update`
  writes them, never a checking run), `setTheme` (light or dark as the system asks: SilverBullet 3.0 follows
  `prefers-color-scheme`; a `data-theme` set by hand changes no colour), `keptThrough` (which items' nodes an action
  keeps, and how many nodes it took out and put back), `settledLook` (read once SilverBullet's font is loaded and two
  readings a frame apart agree). The DOM keeps what shows (`hidden`, `title`, `disabled`…, an icon's hash), not other
  plugins' marks. **Item 5 so far**: Silverware Database's place and its table, list and board views (DOM and look,
  light and dark, on a desktop and a phone: Chrome's Pixel 7, its touch and pixel ratio), and a filter typed and an item changed
  elsewhere (`silverware-database/ui-tests/baselines/views.spec.ts`; the field keeps its focus and caret, every row is
  drawn anew: known, what was kept in the report's annotations); its menu, peek and Properties, and the calendar and
  timeline at a fixed day (`page.clock.setSystemTime`: the time runs, `setFixedTime` stopped SilverBullet's indexing),
  each opened in its theme, and a filter written into the block by Enter and by the field left, SilverBullet drawing
  the block's widget anew, the focus, caret and the page's scroll kept (`overlays.spec.ts`). What is left: *Where
  the work stands and what is next*, above.

## Steps

Estimates are rough; checkpoints correct them. About 6 to 8 months in all.

### S. The safety net (2 to 3 weeks)

Tests written against today's code, so they record today's behaviour and the
rewrite is checked against it. The UI tests (about 660 scenarios, run against
SilverBullet's release and edge; the user's decision (2026-12-04): the edge suite left to CI, not run in this work) check behaviour as a user acts; what they
miss is where this work reaches most (counted 2026-11-25): the plugins
together (Silverware Table 0 of 22 spec files touch another plugin, Database
2 of 5, Toolbar 2 of 8, Assets 3 of 7, Layout 5 of 15), Space Lua loaded
again (no scenario), what lies on top, the rendering itself, and the parts
with few scenarios that are rewritten (Silverware Tags 21, Chart 20, Icons 5,
Editor 3). The rest of the plan leans on this step.

- **Scope**:
  1. **The plugins together**, a suite of its own (a folder of ui-tests, its
     CI group): a dialog over another plugin's dialog (Esc, Tab, the focus
     back), Silverware Assets' upload dialog over a database's peek, Silverware
     Icons' picker in a settings dialog, the toolbar over a grid's cell and
     over the peek, one menu open at a time across plugins, a side panel over
     another, a widget over the window under its own controls.
  2. **System: Reload** in each plugin: after it the plugin works, no
     listener twice (an action done once), the database's Undo and an open
     peek kept, a table's view kept, the toolbar's settings kept.
  3. **What lies on top**: `elementFromPoint` at an overlay's middle and
     corners and at the controls over a widget, in each stacking the plugins
     make, not visibility alone.
  4. **Characterization of the parts rewritten with few scenarios**: the tags
     workspace (each action, its writes), a chart's block written (from its
     settings, a table followed, two blocks alike), the icons' picker, the
     editor's field in each host.
  5. **Rendering baselines** of each part the work converts or moves (views,
     the place's chrome, the peek, dialogs, menus, side panels, the toolbar's
     settings, the tags workspace), in its main states:
     - **DOM**: a normalized `outerHTML` (classes, `data-*`, structure);
     - **look and geometry**, kept as text, not pictures (and, decided
       2026-11-27, a part's place against its anchor and the window): the computed styles
       of its key elements (font, colours, spacing, borders, sizes) and their
       boxes against the anchor and each other, light and dark theme, desktop
       and phone, compared with a tolerance, text widths left out (they follow
       the machine's fonts). Catches what the DOM misses (a wrapper more that
       breaks a flex, a padding moved, a panel shifted) and reads as a diff;
     - **rendering stability** per action: the element kept (the same node
       after an action that rebuilds nothing: typing in a filter, one item
       changed), nothing blinking (a MutationObserver over the action: no node
       of an unchanged item removed and put back), the focus, the caret and the
       scroll kept through a data change, a write of the block and a redraw by
       SilverBullet. Where today's code blinks or loses the focus, the test
       records it as it is (marked, with the fix expected): the conversion
       turns it green, checkpoint C's measure.
  6. **Rendering cost**: a database's views and a table drawn with 1,000 and
     10,000 items, timed in the playground (one drawing's cost, steady), and in
     SilverBullet each action's draws counted and timed (what the playground
     lacks: the widget drawn anew on a write, rendered twice, the index emptied
     while a page is indexed again); decided 2026-11-27, its method in *Notes
     for the next session*' decision of that day; written here; compared after
     each conversion, the commit before and after run in one session.

     **Measured (2026-11-28)**, on commit b2606910 with the bench specs (nothing of `src/` changed), an Intel i3-9100
     (3 cores), Linux, Playwright 1.65.1's Chromium headless, SilverBullet 3.0.0 (Docker, `3.0.0-slim`); `--workers 1`,
     nothing else running; each cell the median (least-most) of 5 after a warm-up, in ms.

     *The playground's database* (`silverware-database/ui-tests/bench.spec.ts`): per action its time until the page
     holds still 500 ms, the long tasks' sum, the nodes added and removed (the mutation records' own nodes: a view's
     root redrawn counts as one). A calendar shows no Load more button (it lies in a day's cell, hidden where the day
     shows none: "-"). `?big=N` has a date property `due` since (the calendar and the timeline place items by it): its
     numbers are not like-for-like with those of 2026-11-22 (docs/silverware-database-formulas.md). `?pageSize=P` sets
     `silverware.database.pageSize` (playground/database.ts).

     | View | Items | At first | First draw: ms, long, nodes | Changed elsewhere | Filter key | Load more |
     | --- | --- | --- | --- | --- | --- | --- |
     | table | 1000 | 1000 | 447 (435-474), 389, 86 | 213 (210-214), 120, 10 | 192 (175-209), 92, 11 | - |
     | list | 1000 | 1000 | 418 (396-810), 162, 86 | 143 (142-277), 82, 10 | 88 (85-89), 0, 11 | - |
     | board | 1000 | 1000 | 375 (361-382), 101, 85 | 80 (78-86), 0, 8 | 52 (51-53), 0, 9 | - |
     | calendar | 1000 | 1000 | 352 (348-359), 75, 85 | 60 (44-64), 0, 8 | 14 (13-34), 0, 9 | - |
     | timeline | 1000 | 1000 | 429 (412-448), 202, 85 | 118 (114-122), 87, 8 | 54 (53-55), 0, 9 | - |
     | table | 1000 | 50 | 354 (341-362), 78, 86 | 42 (35-50), 0, 10 | 20 (19-25), 0, 11 | 81 (63-105), 0, 12 |
     | list | 1000 | 50 | 340 (339-358), 60, 87 | 46 (28-59), 0, 12 | 16 (16-19), 0, 13 | 63 (52-111), 0, 14 |
     | board | 1000 | 50 | 353 (342-357), 64, 85 | 56 (41-64), 0, 8 | 18 (18-19), 0, 9 | 66 (52-92), 0, 10 |
     | calendar | 1000 | 50 | 358 (340-370), 75, 85 | 54 (33-64), 0, 8 | 18 (14-21), 0, 9 | - |
     | timeline | 1000 | 50 | 347 (343-365), 66, 85 | 55 (47-63), 0, 8 | 15 (14-15), 0, 9 | 39 (33-49), 0, 10 |
     | table | 10000 | 10000 | 1501 (1488-1533), 3588, 86 | 2040 (2029-2050), 1158, 10 | 1480 (1477-1509), 1183, 11 | - |
     | list | 10000 | 10000 | 1105 (1098-1115), 1276, 86 | 1320 (1313-1337), 744, 10 | 847 (843-857), 567, 11 | - |
     | board | 10000 | 10000 | 739 (729-764), 618, 85 | 706 (697-729), 419, 8 | 570 (534-593), 406, 9 | - |
     | calendar | 10000 | 10000 | 570 (568-636), 297, 85 | 255 (254-265), 234, 8 | 57 (57-62), 53, 9 | - |
     | timeline | 10000 | 10000 | 1315 (1299-1360), 3336, 85 | 1082 (1067-1095), 1273, 8 | 526 (493-634), 441, 9 | - |
     | table | 10000 | 50 | 502 (486-512), 226, 86 | 177 (151-183), 153, 10 | 33 (33-36), 0, 11 | 99 (82-112), 59, 12 |
     | list | 10000 | 50 | 492 (483-553), 210, 87 | 184 (156-187), 160, 12 | 33 (29-37), 0, 13 | 96 (70-105), 0, 14 |
     | board | 10000 | 50 | 503 (491-518), 223, 85 | 188 (169-199), 160, 8 | 35 (35-38), 0, 9 | 87 (69-99), 0, 10 |
     | calendar | 10000 | 50 | 588 (570-613), 294, 85 | 260 (236-307), 238, 8 | 58 (56-61), 56, 9 | - |
     | timeline | 10000 | 50 | 521 (495-530), 223, 85 | 191 (186-197), 171, 8 | 34 (33-36), 0, 9 | 74 (52-100), 0, 10 |

     *The playground's table* (`silverware-table/ui-tests/bench.spec.ts`, its benchmark panel: 8 columns, a calculated
     column, a totals row): "shown", from the press or key to the frame painted after the table shows it (the last row
     drawn; the cell's text saved), measured in the page; "work", Silverware Table's own as the panel's log sums it
     (its "shown after" is not taken: it grows with every later entry of the action). The cell edited by a double
     click, a key, Enter.

     | Rows | Generated: shown | Generated: work | Cell edited: shown | Cell edited: work |
     | --- | --- | --- | --- | --- |
     | 1000 | 1236 (1224-1259) | 284 (281-315) | 1410 (1401-1432) | 376 (365-379) |
     | 10000 | 15875 (15727-16030) | 2786 (2776-2873) | 14670 (14058-15031) | 3840 (3367-3938) |

     *SilverBullet's database* (`silverware-database/ui-tests/sbbench.spec.ts`, 1000 items): per action its time until
     the page's content holds still (2 s for the page opened, loaded anew, and an item changed elsewhere, its page written
     through SilverBullet; 500 ms for a key typed in the name's filter and the filter kept by Enter, "Written"), the long
     tasks' sum, and the places and the views' bodies added (each a widget or a view drawn whole; a view's own update in
     place adds neither). Between runs the filter is taken off again once its write is on disk. Read: a change elsewhere
     draws nothing anew (0/0: the view updates in place; the list's least 0, one run where nothing changed in 2 s); a
     write draws one place and two bodies (the still copy, then the view); opened includes SilverBullet's own load.

     | View | Items | At first | Opened | Changed elsewhere | Filter key | Written |
     | --- | --- | --- | --- | --- | --- | --- |
     | table | 1000 | 1000 | 2008 (1962-2416), 1013, 1/1 | 378 (373-566), 522, 0/0 | 378 (376-468), 305, 0/0 | 187 (180-210), 278, 1/2 |
     | list | 1000 | 1000 | 1654 (1623-1741), 663, 1/1 | 752 (0-777), 567, 0/0 | 212 (209-285), 166, 0/0 | 120 (108-124), 148, 1/2 |
     | board | 1000 | 1000 | 1341 (1329-1386), 359, 1/1 | 193 (177-217), 79, 0/0 | 72 (71-78), 0, 0/0 | 50 (45-70), 58, 1/2 |
     | calendar | 1000 | 1000 | 1221 (1172-1232), 231, 1/1 | 145 (141-160), 0, 0/0 | 13 (12-14), 0, 0/0 | 37 (32-46), 0, 1/2 |
     | timeline | 1000 | 1000 | 1560 (1516-1599), 573, 1/1 | 304 (296-308), 147, 0/0 | 119 (115-121), 59, 0/0 | 108 (101-121), 110, 1/2 |
     | table | 1000 | 50 | 1230 (1213-1356), 182, 1/1 | 146 (135-156), 0, 0/0 | 16 (15-18), 0, 0/0 | 52 (49-61), 63, 1/2 |
     | list | 1000 | 50 | 1124 (1080-1228), 253, 1/1 | 145 (129-154), 0, 0/0 | 11 (11-17), 0, 0/0 | 38 (36-40), 0, 1/2 |
     | board | 1000 | 50 | 1244 (1091-1269), 236, 1/1 | 141 (136-143), 0, 0/0 | 11 (10-12), 0, 0/0 | 33 (33-38), 0, 1/2 |
     | calendar | 1000 | 50 | 1244 (1131-1356), 247, 1/1 | 144 (140-159), 0, 0/0 | 13 (12-16), 0, 0/0 | 39 (34-42), 0, 1/2 |
     | timeline | 1000 | 50 | 1111 (1072-1234), 182, 1/1 | 153 (137-179), 0, 0/0 | 18 (17-31), 0, 0/0 | 43 (40-43), 0, 1/2 |

     Found while measuring (not a bug of the benchmark): a filter changed again before the place is drawn anew from its
     last write compares with the block as it was, so taking off a filter just kept writes nothing and the earlier
     write lands after (timeline, 1000 items, every time: the field shows no filter, the page keeps `{"name":"1"}`;
     core/place.ts `setFilter` against `keptFilter()`). Not in *Known* yet: its test needs the write held back until the
     second change (seen only where drawing anew is slow); reported to the user, for step K.

     Left out: a board's drag's frames (a drag in Playwright moves by steps of its own, not a hand's: its frames would
     measure the steps). Before and after each conversion (step 10) these are run again on the commits before and
     after, in one session, and compared with each other, never with these.
  Stored screenshots (docs/silverware-look-compare.md, its second kind: a few
  scenes, Linux in Docker, refreshed only on purpose) only if the look and
  geometry baselines let something through.
- **Not in it**: changes of the plugins' code, but test hooks a test needs
  (none in what SilverBullet runs: the root CLAUDE.md's rule).
- **Done when**: every item above has its tests, green in parallel and
  `--repeat-each 10` for the new files; the lists left of items 2 to 4 that
  steps 3 to 5 change recorded, the rest written into the step that changes
  them (decided 2026-11-27, *Rules of this work*); the known blinks and lost focus listed here with
  their tests; the rendering costs written here.
- **On a phone, a known bug is what a person sees** (decided with the user, 2026-11-27, after three bugs marked in
  Chrome's phone emulation were not on the user's phone): the phone tests run in Chrome's emulation of a Pixel 7, the
  user's kind of phone (Android; an iPhone is not tested); there sizes and layout are trusted, timing and scrolling not.
  A phone's test acts as a person does (a tap once what it taps is drawn and still, not in the frame it shows) and
  asserts what the person sees (the focus where tapped, a list open); what a phone's emulation does beyond a desktop
  meanwhile (a part drawn again, a scroll to and fro) is not marked: it may be recorded as a measure (an annotation,
  step 10's). A desktop's redrawings stay marked as they are (the views', the menus', the toolbar's). One that rests on
  the keyboard or on the page's scrolling is asked of the user on a real phone before it is marked.
- **Emulation's, not bugs** (2026-11-27; the filter's test made a measure with a tap once the row is still, the two
  others taken out, the cell popup's and the formula list's phone
  baselines left out): Silverware Table's filter row drawn twice as it opens, its
  second 150 to 300 ms after (a field tapped at once lost its focus; the user's tap came later; `menus.spec.ts`, "a
  filter opened, its field tapped once its row is drawn", its drawings counted); a table scrolling to and fro some 20
  frames as a long cell is edited (the user's phone grew the row once); Silverware Database's Properties closing a
  formula's names as it is typed (its body's scroll anchored in the emulation, the list closed by any scroll,
  `shared/formulafield.ts` `closeOnScroll`; the user's phone kept it). The cell popup's and the formula list's baselines
  are a desktop's alone; the filter bubble's is a phone's too, its field tapped once the row is still
  (`filterRowStill`).
- **Known, recorded by tests** (agreed with the user, 2026-11-26): the test asserts the behaviour wanted and is marked
  `test.fail(true, "Known (YYYY-MM-DD): …")` just before that assertion, after what sets it up (a setup that breaks
  is an ordinary failure). The report shows it expected to fail with its reason; the fix shows as "unexpectedly
  passed", which says to take the mark and its entry here off (*Rules of this work*; what is left is step K's).
  Every mark is found by `test.fail(`, and
  `scripts/ui-test-locks.test.ts` (in `verify`) fails on one without a dated reason or whose file is not named here:
  - Silverware Icons' picker in a database's Properties dialog lies in the dialog's scroller, its bottom under the
    footer (2026-11-26; cross-plugin/ui-tests/stacking/stacking.spec.ts, "on top whole (known: …)"). Expected fixed
    by step 6, then step 7 (step 6's decision 1); neither did (the picker is no overlay of the core's stack): expected
    fixed in step K (step 7, unit 9, decision 42).
  - A database's view is drawn anew whole as its filter is typed in, and as an item changes elsewhere: every row put
    anew, none kept (2026-11-26; silverware-database/ui-tests/baselines/views.spec.ts, "(known: every row drawn
    anew)", two tests). Expected kept by the Preact conversion of the views (step 10, checkpoint C's measure).
  - Silverware Table's formula help is wider than a phone's window (478 px in Pixel 7's 412), its right part out of it
    (2026-11-27; silverware-table/ui-tests/baselines/menus.spec.ts, "a formula's help whole in the window (known:
    wider than a phone's)"). Expected placed within the window by the core's floating (step 6, then step 7); neither
    moved it: expected in step K (step 7, unit 9, decision 42).
  - Silverware Database's Properties dialog follows a change made elsewhere only as a place is drawn anew
    (`modules/properties/index.ts` `placeDrawn`; the peek has `host.onChanged` too), and a place shows a schema
    changed elsewhere without that: an open draft is not marked stale, its note says "Not saved yet" till Save, which
    then refuses and offers the conflict, nothing lost (2026-11-27;
    silverware-database/ui-tests/baselines/dialogs.spec.ts, "a draft of Properties made of properties changed
    elsewhere: told under its list before Save (known: …)"). The cause: a change made elsewhere reaches a place by
    `refresh()` and `instance.update()` (core/place.ts), which does not draw, so `placeDrawn` and the dialog's
    `follow()` never run. Being told before Save is the code's intent (modules/properties/index.ts, the comment over
    `placeDrawn`: "a change made elsewhere … its open dialog follows"), not a decision with the user
    (docs/silverware-database.md guarantees the conflict on Save alone); and `follow()`'s note then says "Save writes
    nothing", where Save offers the conflict: that text to fix with it. Should it ever pass unexpectedly: an index
    that briefly gives nothing makes `refresh()` draw. Expected told as the change comes (steps 4 and 6, then 7);
    none did: expected in step K (step 7, unit 9, decision 42).
  - Silverware Database's ⋯ › Visible properties menu is drawn anew whole as an eye in it is pressed, none of its
    rows kept (2026-11-27; silverware-database/ui-tests/baselines/dialogs.spec.ts, "an eye in Visible properties
    pressed: … (known: the menu drawn anew)"). Expected kept by the Preact conversion of the menus (step 10,
    checkpoint C's measure).
  - Silverware Database's reference search draws its list anew whole on each letter typed: none of the pages found
    kept, nothing blinks (`views/editors.ts`, `list.replaceChildren`) (2026-11-28;
    silverware-database/ui-tests/baselines/editors.spec.ts, "a reference's search typed on: … (known: its list drawn
    anew)"). Expected kept by the Preact conversion of the editors (step 10, checkpoint C's measure).
  - Silverware Tags' manager is not over the whole screen on a phone, as its settings and every plugin's dialog are:
    the style page's phone rule (`max-width: 640px`) takes `.swg-dialog` alone, and `.swg-dialog.swg-workspace` keeps
    its height of at most 760 px over it, the manager centred with the page above and below (a rule of the window's
    width, so a real phone too) (2026-11-28; silverware-tags/ui-tests/baselines/tags.spec.ts, "the manager over the
    whole screen, … (known: 760 px tall)"). Expected fixed in step K; the manager's phone baseline changes with it.
  - Silverware Toolbar's popup of every action: each action is 100% of its list wide and padded besides
    (`.swb-option`, its box `content-box`), so 16 px wider than the list, which scrolls sideways
    (2026-11-28; silverware-toolbar/ui-tests/baselines/toolbar.spec.ts, "the popup's actions within its list: …
    (known: 16 px wider)"). Expected fixed in step K (`box-sizing: border-box`); the popup's baselines change with it.
  - Silverware Table's toolbar draws its buttons anew whole as the table's view changes (Filter pressed): the bar
    kept, none of its buttons (`core/toolbar.ts` `show`: `replaceChildren`, each button made again) (2026-11-27;
    silverware-table/ui-tests/baselines/menus.spec.ts, "the toolbar's Filter pressed: … (known: its buttons drawn
    anew)"). Expected kept by the Preact conversion (step 10, checkpoint C's measure).
  - System: Reload closes a database's peek open: the modules are made anew by a load of Space Lua, the peek among
    them; what was typed in it is written once as it closes (2026-11-26;
    silverware-database/ui-tests/reload.spec.ts, "the peek kept open (known: closed)"). Expected kept once the peek's
    state is the core's (steps 6 and 10; steps 6 and 7 did not: step 10, step 7's unit 9, decision 42).
  - Silverware Layout's grid: a cell's text set bold and written (the next cell pressed, then the page below the
    grid), then set plain again the same way, leaves the next cell drawn empty: its rendering holds only its grip, its
    markdown and the page unchanged; edited, its text shows in its field, left, it is empty again (the user on a phone
    and a PC, 2026-12-01; by the mouse and by touch, the toolbar's Bold or `**` typed alike; none without the edit;
    the same at 46c1ba8c and 05d40af6, before step 5) (2026-12-01; silverware-layout/ui-tests/grid.spec.ts, "a cell's
    text set bold and then plain, … (known: drawn empty)"). The user's other report, the next cell taking no press
    after some edit of the first, not reproduced. Expected fixed in step K.

### 1. The core's skeleton (1 week)

- **Scope**: `silverware-core/` as a plugin (library page, API page at
  priority 60, style page, `src/api.ts`, `VERSION`, `CLAUDE.md`; its version
  and the changelog's first entry, which check-build needs, drafted and
  confirmed by the user as the root CLAUDE.md's *Versions* says); the gate's Lua block written into each plugin's API page
  by a script with the plugin's need, checked by check-build; the stubs of a
  refused plugin's API, the init pages doing nothing for it; `requires:` in
  every library page; the build's external and aliases; vitest, tsconfig
  `paths` and scripts/playground.mjs resolving the core to its source, a
  memory bridge for tests and the playground; scripts/deploy.mjs, the UI test
  servers, REPO.md, versions.mjs, the isolation tests (plugins import the core's
  `api.ts` only); the root CLAUDE.md's rules ("a plugin needs no other
  installed", "nothing is shared at run time", and the rule of where code
  goes: docs/silverware-core.md, *Where code goes*), its table, the prefix
  `swk-`, the scope `core`; shared/modulestate.test.ts with today's state
  listed (what moves to the core listed as "until step N", each entry leaving
  the list as its step moves it), the constants typed readonly; the core's own
  layers (host-free `src/`, `src/host/silverbullet/`) and its isolation test;
  scripts/hostisolation.test.ts (docs/silverware-core.md, *SilverBullet kept
  apart*) with today's leaks listed, each with the step that moves it
  (step 4 for the plugins' entries and shared/configpage.ts);
  scripts/pagewrites.test.ts (docs/silverware-core.md, *Storage*: SilverBullet's
  write functions named outside a binding, the writer and the editing tools)
  with today's places listed (Chart's, Layout's and the settings'
  `CONFIG_PAGE`: step 4); scripts/uiislands.test.ts (docs/silverware-preact.md,
  *Two ways, one rule*) with today's `el()` islands listed (steps 7 and 10);
  the `@since` test of the core's exports against each plugin's need.
- **Not in it**: any service. The core only loads and says its version.
- **Done when**: the module-state test fails on a new `let` at a shared/
  file's top level and the host test on a new `.sb-` selector outside a
  binding (their own unit tests), both passing on today's listed state;
  every plugin starts through the gate on the UI test servers;
  UI tests: no core, an older core (each: the notification, no plugin start,
  the API stubs' message); unit tests of the gate's script; verify green.
  Checked by hand once (written here): Library: Install of a plugin from the
  pushed branch's GitHub URI installs the core by its `../` requirement.

### 2. Preact in the core (a few days)

- **Scope**: `preact`, `preact/hooks`, `preact/jsx-runtime`,
  `@preact/signals` pinned and re-exported by the core; `.tsx` in tsconfig,
  vitest's include, every scanner of src/ (the isolation tests,
  shared/imports.test.ts, scripts/ui-test-locks.test.ts, playwright.config.ts,
  scripts/playground.mjs); the rule that only drawing layers import Preact;
  the root CLAUDE.md gets the rule of *Two ways, one rule*
  (docs/silverware-preact.md). A component of the core's own, with its test
  (`act`), proving the chain.
- **Done when**: bundles measured before and after (written here); verify and
  UI tests green.
- **Measured (2026-11-29, minified bytes / gzip, before at `f5a0aee8`)**: the core 36 / 75 before, 26 938 / 10 297
  after (Preact, its hooks and signals; the plan's estimate was about 21 kB / 8.3 kB). Every plugin's bundle is
  unchanged to the byte (none imports Preact yet): assets 270 468 / 90 635, chart 78 865 / 26 905, database
  579 542 / 191 579, editor 34 204 / 12 476, icons 14 545 / 5 855, layout 287 916 / 95 231, table 841 350 / 273 332,
  tags 184 554 / 62 526, toolbar 155 222 / 50 172, assets-docx 13 626 / 5 921, assets-pdf 5 888 / 2 677,
  assets-xlsx 20 819 / 8 941.
- **Checkpoint A**: every plugin runs on the core, nothing changed for a user.
  Stop for the user.

### 3. The formulas' registries (1 week)

- **Scope**: docs/silverware-core.md, *Services* G: the definitions and their
  reset in the core's main file; shared/formulas into
  `silverware-core-formulas.js` beside it, reading them; Silverware Table and
  Database import it statically (its public module `src/formulas.ts`, the
  isolation tests allowing it beside `api.ts`, forbidding shared/formulas);
  the plugins' `resetDefinitions` reset no formulas' definitions any more;
  `silverware.formulas.defineFunctions` / `defineSource`, the table's names
  as aliases said deprecated (P1); the library pages say so.
- **Done when**: a function defined once is calculated in a table and in a
  database (unit and UI test); the instanceof classes come from one copy (a
  test of a value made by one plugin read by the other); a user with only
  Silverware Toolbar loads no formulas' file (UI test of requests); no
  plugin's API page resets the formulas' definitions (a test reading them);
  the engine is synchronous for Table and Database as before (their tests
  unchanged).

### 4. SilverBullet bridge and events, every plugin's binding (2 to 3 weeks)

- **Scope**: the core's API page hands SilverBullet's API once (`Platform` and
  the functions beyond it); the core's Lua listens to the shared events; each
  plugin's Lua and `host/silverbullet/` slimmed to what is its own (I1);
  SilverBullet's widget menu taken off by one watcher. Every plugin gets its
  `src/host/silverbullet/`: what Chart, Toolbar, Tags, Icons, Editor and the
  viewers keep of SilverBullet in their entry files (and Tags'
  `space/silverbullet.ts`) moves there, the entry only composing; the leaks
  of *SilverBullet kept apart* move into bindings; shared/configpage.ts into
  the core's binding. Storage at the same boundary (docs/silverware-core.md,
  *Storage*): every plugin's settings through `Platform.settings`, with a
  `save` of the plugin's own block for settings that are tables (the
  toolbar's favourites), no plugin touching `Library/Config`; page writes by
  type (I7: `Platform`'s `Editor` and `Space` without `replace` and `write`,
  `DocumentWriter` to the page writer and the editing tools); Silverware Chart
  writes its block by the `codeBlocks` part (its formats' codec unchanged);
  Silverware Layout's `/grid` by the `grids` part; Silverware Database's
  conversion inserts its block by the `codeBlocks` part.
- **Done when**: no plugin's Lua hands a function the core hands; the host
  test's list holds no plugin entry, leak or shared/ file any more; tsc keeps
  `replace` and `write` from every module but the page writer and the editing
  tools; the page writes test's list holds editing tools only (the toolbar,
  editors' fields) and Silverware Tags' UI (step 10); a chart's block written while the page is
  edited elsewhere, and two charts' blocks written alike, each a UI test;
  every plugin's UI tests green, on `test:ui:sb` and `test:ui:sb:edge` too.
- **Its units** (planned 2026-11-29, as it started), each a commit or a few, pushed as the others:
  1. **The core's binding**: `silverware-core/src/host/silverbullet/`, imported by the entry alone. The core's API
     page hands SilverBullet's API once each load (`host`, the union of what the init pages hand today, each kept by
     the last load) and listens to the shared events (`editor:pageLoaded`, `editor:pageModified`, `page:index`,
     `page:deleted`, `mq:emptyQueue:indexQueue`, `system:ready`), told to the core in JS. The core makes one
     `Platform` of them (Silverware Database's binding moved: its settled index, the editor's and the index's
     events, settings saved into a block named by the caller) and the few beyond it (a widget's place, the
     commands, markdown rendered), its public API naming no SilverBullet concept. The per-window services of
     shared/silverbullet/ move into the core's binding with it (widgetmenu, navpanels, editorsample, position,
     platform, editorarea) and shared/configpage.ts; what stays there (keptkeys, links, embedimage, commands) is
     read by the plugins' bindings. Its unit tests, and a UI test of the platform in SilverBullet.
  2. **The plugins onto it, one a unit**: Database, Table, Layout, Assets (with its viewers), Chart, Tags, Toolbar,
     Editor, Icons. Each: its Lua hands only what is its own (settings' definitions, commands, widgets, its own
     events), its SilverBullet code into its `src/host/silverbullet/`, its entry only composing, its settings
     through `Platform.settings`; its entries leave scripts/hostisolation.test.ts and scripts/pagewrites.test.ts.
     The plugins' APIs handed through Lua (`silverware.icons.api`, …) stay until step 8.
  3. **Page writes by type** (I7): `DocumentWriter` apart from `Editor` and `Space`; Silverware Chart's block by the
     `codeBlocks` part (its two UI tests), Layout's `/grid` by the `grids` part, Database's conversion and Table's
     insertions through the page writer.
  4. **The suites on edge too**: `test:ui:sb:edge` beside `test:ui:sb` and `test:ui`.

### 5. Geometry and editing surfaces (1 week)

- **Scope**: D and E of the core's services; the plugins read them; the
  per-plugin watchers of SilverBullet's panels gone.
- **Done when**: one watcher of the navigator; the toolbar finds surfaces
  through the core (its UI tests over a grid's cell and the peek); the host test's
  `LEAKS` empty: Silverware Editor's two `posAtDOM` (CodeMirror's own `view.posAtDOM`, not SilverBullet's, carried
  from step 4 by the user's decision, 2026-11-30) read by the scanner as CodeMirror's or the place read otherwise.
- **Its units** (planned 2026-11-30, as it started, by a fresh agent; the user's decisions in docs/silverware-core.md,
  *Decided*, 2026-11-30), each a commit or a few, pushed as the others:
  1. **The core's test host** (the bridge's removal, item 2): a second entry, `silverware-core/src/testing.ts`
     (`silverware-core/testing`), the real `silverBulletHost()` over a SilverBullet API in memory (pages, the open
     page's text, selection and edits, settings and the configuration page, notifications recorded, events told, an
     index optional), taken from Database's hand-made API in its `src/index.test.ts`. Allowed in tests and the
     playground alone (aliases in tsconfig.json, vitest.config.ts, the playground's resolver; scripts/coreexternal.mjs
     refuses it in a bundle; coreneeds and the core's isolation test name it). Database's tests move onto it first, as
     its proof; the other plugins' with their item 3. Its unit tests; `verify`; the core's `ui-tests/`.
  2. **CodeMirror's `posAtDOM` told apart**: scripts/hostisolation.test.ts reads `.posAtDOM(` in a file importing
     `EditorView` from `@codemirror/view` as CodeMirror's; a bare one, or one elsewhere, is still a hit. `LEAKS` empty.
  3. **The page's geometry in the core** (D): `silverware-core/src/page.ts`, `@since 1.0` in api.ts: the panels over
     the page (`beside(view)`, `overPage()` measured when asked, a `changed` signal), the editor's area (`rect()`,
     `changed`, `sheetArea()`), `room` and `contentScale` as signals with their setters (the CSS variables written as
     today, one observer of the root's `style` following them whoever sets them). One DOM watcher each, started by the
     first subscriber. shared/silverbullet/navpanels.ts and editorarea.ts move into the core's binding (planned by step
     4's unit 1 and not done there: found as this step was planned). The variables' names and pure helpers stay in
     shared/. Unit tests (three subscribers, one observer) and a core UI test (the space tree opened at 600 px).
  4. **The plugins onto the geometry, one a commit**: Table (`viewBounds`, the controller), Layout (`view`, the zoom),
     Toolbar (the panels, the room), Database and Assets (the editor's and sheet's area), PDF (the zoom); the last
     removes what shared/ held of it. Each its plugin's UI tests on `test:ui:sb` and `test:ui`.
  5. **Editing surfaces in the core** (E): `silverware-core/src/surfaces.ts`: `register`, `at(node)`, `focused`,
     `markCompanion`. `focused` is always a surface: the page's editor (the binding's) or a registered one, so the
     toolbar and Assets read it and pick none of their own (Toolbar's `target()` and `owns()` go). It stays while the
     focus is (a) within the surface's DOM, (b) in a companion (`data-silverware-editor-companion`, until step 7), (c)
     in SilverBullet's command palette or filter box, where they take the focus (the binding tells them, knowing its
     DOM; first a UI scenario of today: a grid's cell, the palette, a toolbar command, its text in the cell; a command
     done in the page there is a bug, fixed by (c)). Silverware Editor registers its editors (its `surfaceOf` kept for
     plugins of before, until step 11); Toolbar and Assets ask the core, their init pages hand `editor` no more;
     Toolbar's and Layout's companions marked by the core. A new scenario: the toolbar over a database's peek. UI:
     Toolbar's surface and stacking, Layout's grid, Database's peek, Assets', Editor's, cross-plugin stacking.
  6. **Silverware Toolbar without its `Bridge`** (item 3): `Pick<Host, …>` and `Own`; bridge.ts gone; its tests and
     playground on the test host (the playground's 77 tests unchanged); its pagewrites entry gone.
  7. **The suites**: `test:ui:sb`, `test:ui:sb:edge`, `test:ui`, whole.
- **Size**: nearer two weeks than one (units 1 and 6). Silverware Table's `Bridge` in step 7 (the user, 2026-11-30).

### 6. Overlays in the core (2 to 3 weeks)

- **An overlay's surface** (the user, 2026-11-30): an overlay opened from an editing surface (step 5) is the
  surface's, by its opener, as it lies in the body: the core's `focused` stays while the focus is in it (step 5's
  rule (d)). The companion mark then goes with step 7, as the last of its writers are overlays.
- **Scope**: first, **what each key element of a part shows recorded in the rendering baselines** (decided with the
  user, 2026-11-28; *Where the work stands*), against today's code, before anything here moves a layer: in
  scripts/ui-test-baselines.ts, beside `lookOf`'s boxes, for each key element a line of whether it is seen, read
  once the look settled (`settledLook`): `covered` where the element at its box's centre (`elementFromPoint`, through
  open shadow roots as shared/shadow.ts reads them) is neither it nor inside it, naming the element over it (its tag
  and classes); `clipped` where its box is not whole within the window and within each ancestor that clips
  (`overflow` other than `visible`), with the side; else `seen`. An element hidden on purpose (`display: none`, out of
  the part's view) recorded as such, not measured. Text, as the baselines are: no screenshots (the user's choice,
  2026-11-28). Its own unit tests (an element covered, one clipped by a scrolling ancestor, one in a shadow root);
  then every baseline written anew once, in a commit of its own, its diff (the new lines alone, nothing else
  changed) shown to the user. Then what step S left for this step recorded against today's
  code (decided 2026-11-27): item 3's stackings left (Properties' own menus
  over its dialog, a filter or sort tool's menu, Silverware Table's choices
  list, cell popup, formula hint and fill tip, Silverware Layout's Move to grid
  picker, Silverware Assets' Rename and insert dialogs and upload progress, the
  settings windows), the icons' picker's states (Nothing found, a group with
  a search, a tab switched), and a database's tool menu held at the window's
  right edge (`core/placemenu.ts`' clamp to `innerWidth`, in a window narrower
  than the tool's left edge plus its menu's width). Then the rendering baselines of every dialog, menu
  and side panel (step S) checked to be in place. Then, in Preact in the core: the stack and
  its layers, dialogs, menus (from shared/popupmenu.ts), side panels (a second
  on top of the first), `useFloating`, `useKeptFocus`; the marks written by
  the host, their watchers as signals; the layers' variables set by the core
  as it starts; the frames' CSS as templates (shared/dialog.css,
  shared/sidepanel.css, by scripts/sharedstyles.mjs with each page's base).
- **Not in it**: moving the plugins onto them (step 7).
- **Done when**: the core's own tests: two plugins' overlays one over
  another (keys, focus back, press beside), a holder leaving the page,
  CodeMirror taking a block out and back.
- **Its units** (planned 2026-12-01, as it started, by an agent, within the *Scope* above; what seemed to need a
  change of plan decided below, *Decided by Claude, to confirm*), each a commit or a few, pushed as step 5's:
  1. **The baselines' seen, covered and clipped lines**: scripts/ui-test-baselines.ts `lookOf` gives each key element
     a `seen` beside its box: `seen`; `covered by <tag.classes>` (the element at its box's centre, through open
     shadow roots as shared/shadow.ts reads them, neither it nor inside it, named by the branch over it; not read for
     an element taking no pointer); `clipped <sides> by the window` or `by
     <tag.classes>` (each ancestor clipping it, `overflow` other than `visible`, past a shadow root to its host); or
     `hidden (<why>)` (`display: none`, `visibility`, `opacity: 0`, no size), not measured. Read in the page by a
     function of its own, scripts/ui-test-seen.ts, its unit tests in jsdom (scripts/ui-test-seen.test.ts: an element
     covered, one clipped by a scrolling ancestor, one in a shadow root, one hidden). Read with the look, so once it
     settled (`settledLook`). The line is compared only where the baseline holds it (scripts/ui-test-compare.ts `asKept`, taken off by unit 2), so the
     commit stays green before unit 2 writes them; an update keeps a kept baseline's numbers within the tolerance, so a rewrite shows
     the new lines alone. `npm run verify`; a baselines folder run on SilverBullet unchanged.
  2. **Every baseline written anew once**, a commit of its own: `SW_BASELINES=update npm run test:ui:sb -- --workers
     3` over the seven `*/ui-tests/baselines/` folders; the diff checked to be the new lines alone and shown to the
     user, every line not `seen` listed with its part and element; committed once so checked (the user, 2026-12-02),
     unit 1's fallback taken off with it (decision 4 below). Done (2026-12-02): 236 files, 1,578 lines added, none
     removed, every one a `seen` line (1,502 `seen`, 76 not: 20 `covered not read`, 16 hidden, 40 clipped or
     covered, all of each part's own scrollers, the window or its own lists; none covered by another plugin), the
     rest of each file unchanged; a run that checks them after, green.
  3. **What step S left for this step, recorded against today's code**, a commit per plugin: item 3's stackings left
     (`onTopAt` and `ON_TOP`, and the Esc of each, in the plugin's `ui-tests/stacking.spec.ts`): Database's
     Properties' own menus over its dialog and a filter or sort tool's menu; Table's choices list, cell popup, formula
     hint and fill tip; Layout's Move to grid picker; Assets' Rename and insert dialogs and upload progress; each
     plugin's settings window. Silverware Icons' picker's states (Nothing found, a group with a search, a tab
     switched). A database's tool menu held at the window's right edge (`core/placemenu.ts`' clamp to `innerWidth`,
     a window narrower than the tool's left edge plus its menu's width). A bug found is marked `test.fail` and listed
     in *Known*; each new test `--repeat-each 10`; the plugin's `test:ui:sb` (and `test:ui` where it runs there).
     Done (2026-12-02), a commit per plugin, in each `ui-tests/stacking.spec.ts` (Icons' in `states.spec.ts`): every
     layer named on top whole, and its Esc: Table's choices (Esc ends the cell's editing, the list with it: shown while
     the cell is edited), cell popup (Esc ends the editing: the popup is where the long cell is edited), formula help
     (Esc closes the names it offers alone, a second the help and the editing), fill tip (Esc ends the drag, nothing
     filled), settings; Database's Properties' option palette (**known**: its Esc closes the dialog too, *Known*) and a
     formula's names (closed alone), the sort's menu (closed alone, the focus back on its tool; the filter's panel lies
     in the place, in its flow, no layer: its field's Esc leaves the field), the view picker's menu in a window 300 px
     wide held at the window's right edge less 8 px, settings; Layout's Move to grid bar, mark and label (Esc gives up,
     nothing written), settings; Assets' Rename (closed alone, nothing written), the insert dialog (closed alone,
     nothing written) and the upload's progress, settings; Toolbar's and Tags' settings; Icons' picker: Nothing found
     (no icon current, Enter picks nothing), a group with a search ("Found in Arrows", that group's alone; emptied, the
     group whole), a tab switched (the search emptied and named for the set, the groups at All, the first icon current,
     the focus in the search). `onTopAt` reads a layer taking no pointer (`pointerless`: the fill's tip, the formula's
     help, Move to grid's mark and label).
  4. **The baselines of every dialog, menu and side panel checked in place**: the dialogs (shared/dialog.ts' callers,
     step 7's 17 files), the menus (shared/menu.ts', shared/popupmenu.ts', the toolbar's popup) and both side panels
     listed against the parts of `*/ui-tests/baselines/`, the list written here; one missing gets its part in its
     plugin's baselines spec, its new baseline shown to the user.
     Done (2026-12-02). **The list** (a part's name in its spec's `.baselines/` folder):
     - *Dialogs*: Assets' settings (`assets`: settings), insert dialog (insert, **new**), Rename (rename, **new**);
       Chart's settings (`chart`: settings); Database's settings (`dialogs`: settings, settingsViews), a save's
       conflict (conflict), Delete database (deleteDatabase), Properties (`overlays`: properties); Layout's page
       dialog (`layout`: settings); Table's settings, result, conditions, pivot, view, Excel export, choices and
       functions (`dialogs`: settings, result, conditions, pivot, view, excel, choices, functions); Tags' settings and
       manager (`tags`: settings, manager); Toolbar's settings (`toolbar`: settings).
     - *Menus*, shared/menu.ts: Chart's ⋯ (`chart`: menu); Database's ⋯ (`overlays`: menu; `menus`: lowMenu), view
       picker, sort, Group, Group by, Visible properties (`dialogs`: viewMenu, sortMenu, groupMenu, groupByMenu,
       shownMenu), Color by, Start, End, the name's field (`menus`: colorByMenu, startMenu, endMenu, renameField), a
       file's menu in a value's files (`editors`: fileMenu); Table's cell, column and ⋯ menus (`menus`: cellMenu,
       columnMenu, moreMenu; a row's or a column's grip opens the same menu). shared/popupmenu.ts: Assets' file menu
       (`assets`: fileMenu; a link's is the same), Layout's handle's menu (`layout`: handleMenu) and a grid's cell
       grip's menu (cellMenu, **new**; a phone's has Grid… too, a phone having no grid handle). The toolbar's popup
       (`toolbar`: popup) and Turn into's list (turnInto, **new**, a desktop's; on a phone, docked, the popup at its
       choices: turnIntoDocked, **new**).
     - *Side panels*: the database's peek (`overlays`: peek), Assets' file panel (sidePanel, **new**).
     - Not dialogs, menus or side panels, so not in the list (each recorded by step S item 3 on top whole): Assets' file
       enlarged, the toolbar's action panel (the emoji picker), the table's floating lists (their baselines are
       `menus`': choices, formulaHint, cellPopup, filterBubble). Decision 5 below.
     The six new parts are of the shared code's callers item 5 had left out on purpose (step S, its narrowing of
     2026-11-27), which step 7 now moves: 30 files, each part opened on a desktop and a phone in both themes (Turn
     into's list a desktop's, its docked choices a phone's), every element `seen` but these: the insert
     dialog's path field `hidden (display: none)` (shown as its ✎ is pressed) and, on a phone, the side panel's resize
     grip `clipped left by the window` (the panel the whole view, its grip at its left edge); and the docked choices'
     options `clipped right by div.swb-list`, as the popup's are (the known 16 px, *Known*). The side panel's body
     is recorded in the browser's serif font, a bug older than the work (*Known*). The ids Rename's and the insert
     dialog's fields point at (made afresh each run) are opaque, as the database's are. No other baseline changed.
  5. **The stack and its layers in the core** (Preact, `src/ui/`; host-free, the marks and the host's own elements
     the binding's): one stack per window, what opens on top; Esc, Tab and the keys kept from SilverBullet to the top
     one alone; a press beside the top one closes it, one on another overlay of the stack is none; the focus back
     where it was in the one under it. `sheet`, `sheetPanel`, `menu`, `dialog` ordered by their place in the stack,
     the other layers kept. The `--sw-layer-*` variables set by the core as it starts (the plugins' `applyLayers`,
     the same values, stay until step 7). The marks (`data-silverware-over-window`, `data-silverware-side-panel`)
     written by the overlay host as today, their watchers signals of the core (shared/watchmark.ts stays for the
     plugins until step 7). `@since` in api.ts; unit tests (two callers' overlays, keys, focus back, press beside).
     Done (2026-12-02): silverware-core/src/ui/stack.ts (`overlays.open`, `count`, `at`, `top`; an `Overlay`'s `close`,
     `setAside`, `onTop`, `z`), src/ui/marks.ts (`overlays.overWindow`, `overlays.sidePanel`), the binding's
     src/host/silverbullet/overlays.ts (SilverBullet's modal box and notifications), src/overlays.ts the API's object;
     unit tests src/ui/stack.test.ts (two callers' overlays, the layers' order, Esc to the top one and after the
     focused field's own, keys kept, Tab, a press beside, what is not beside, the focus back, one put aside, the marks).
     Decisions 8 to 10 below.
  6. **Dialogs** (from shared/dialog.ts): the frame and classes by the caller's base, `peek` (out of the stack
     meanwhile), `above`, `dismiss`; the frame's CSS a template, shared/dialog.css, by scripts/sharedstyles.mjs.
     Unit tests (the frame's DOM as shared/dialog.ts draws it today, compared).
     Done (2026-12-02): silverware-core/src/ui/dialog.tsx (`Dialogs`, `overlays.dialogs(doc, look)`; content a DOM node
     or Preact's children, `Content`), src/ui/mount.tsx (an overlay's root drawn in a fragment, its outer element laid
     in the stack), shared/dialog.css (registered in scripts/sharedstyles.mjs with no page: decision 2); the proof of
     the chain (src/ui/chain.tsx) gone, the dialog carrying it. Unit tests src/ui/dialog.test.tsx: the DOM of
     shared/dialog.ts' drawing and the core's compared (attributes by name), the stack, Preact's children, Esc, × and
     the backdrop with `dismiss`, `above`, `peek`, the template for a base. Decisions 11 to 13 below.
  7. **Menus** (from shared/popupmenu.ts): at an anchor, flipped at the window's edges, a sheet on a phone, submenus,
     one open across plugins, closed by a press beside or Esc; entries `MenuEntry` drawn by shared/menu.ts' markup
     (`menuslots.ts` stays). Unit tests.
     Done (2026-12-02): silverware-core/src/ui/menu.tsx (`overlays.menu`, `overlays.opensMenu`, `overlays.prefersSheet`;
     `Menu`'s `show` for a submenu, `close`), placed as shared/popupmenu.ts places (under an element, its right edge by
     the element's; a point; flipped, held in, scrolled) or as a sheet; unit tests src/ui/menu.test.tsx (the markup in
     the plugin's box on top, an entry run after the close, `closesOnRun`, one open across plugins, Esc, a press beside
     and on the anchor, ×, the places, a submenu, a companion, `opensMenu`). Decisions 14 and 15 below.
  8. **Side panels**: the frame at `page.editor.sheetArea()`, the whole view on a phone, its width dragged or keyed
     and kept by its kind, Esc and a press beside; a second on top of the first, Esc or its back takes it off; the
     frame's CSS a template, shared/sidepanel.css. Unit tests.
     Done (2026-12-02): silverware-core/src/ui/sidepanel.tsx (`overlays.openSidePanel`; `overlays.sidePanel` is unit
     5's signal), shared/sidepanel.css (registered with no page, as the dialog's); unit tests src/ui/sidepanel.test.tsx
     (the frame as Silverware Assets' panel draws it, the marks, the editor's area and the window, a phone, the width
     keyed, taken back, kept by its key, a second on top of the first, Esc and a press beside, the template). Decision
     17 below.
  9. **Floating and kept focus**: `useFloating` (views/float.ts' `liftOut` and `floatPanel` with all they do: the
     mark where it came from, back into its place while CodeMirror takes the block out, closed as its holder leaves
     the page, its origin's computed variables) and `useKeptFocus`. Unit tests.
     Done (2026-12-02): silverware-core/src/ui/float.ts (`overlays.float`, `overlays.liftOut`, `useFloating`,
     `useKeptFocus`): views/float.ts' rules made generic (what is the database's given by its caller: the variables taken
     along, its class, its mark, the place a mark is left in); over an overlay of the stack it came from. Unit tests
     src/ui/float.test.tsx (the look and keys, told as its holder leaves, over a dialog, placed under and over, in the
     flow, the mark and back beside it, gone with its content, a Preact part's and its focus). Decision 18 below.
  10. **An overlay's surface** (rule (d), the user, 2026-11-30): `surfaces.focused` stays while the focus is in an
      overlay opened from the surface, its opener its logical parent (`keeps`). Unit tests.
      Done (2026-12-02): an overlay's `opener` (src/ui/stack.ts: given, else what had the focus as it opened; a menu's
      anchor), `stack.origin(node)` following openers through overlays opened from overlays; src/surfaces.ts' `keeps`
      true where that origin is in a field, the page's text or a companion. Unit tests: src/surfaces.test.ts (a dialog
      opened from a field, a menu from the dialog, one opened from elsewhere), src/ui/stack.test.ts (openers and
      origins). Decision 19 below.
  11. **The core's own tests** (*Done when*): two plugins' overlays one over another (keys, focus back, press
      beside), a holder leaving the page, CodeMirror taking a block out and back, in silverware-core/ui-tests on
      SilverBullet, each `--repeat-each 10`.
      Done (2026-12-02): silverware-core/ui-tests/overlays.spec.ts, a probe module beside the core as two callers
      (decision 3; their frames styled by shared/dialog.css written for the probe's base): A's dialog and B's menu
      opened from it (keys typed kept from the page, the menu over the dialog, Esc to the menu alone and the focus back
      on its opener, a press in the dialog closing the menu alone, Tab kept in the dialog, Esc closing the dialog and
      the focus back in the page's text); a panel lifted from an inline expression's widget gone as the line is written
      over; a panel floated from it back beside its mark as CodeMirror takes the line out of its view, and as it comes
      back (SilverBullet 3.0.0 draws an inline expression's widget anew: the panel stays beside its mark in the old one
      until its caller ends it; a code widget kept by SilverBullet would take it back into the body). Found and fixed:
      a menu took no Esc on itself (shared/menu.ts' markup stops every key it hears). Its review: SilverBullet's
      shortcut (Control+k, the page picker) pressed in the dialog runs none, Tab checked at the wrap each way, the
      holder's widget waited for, its line written by an edit of the editor's (the cursor not taken there), and the
      way back asserted for 3.0.0 (the widget drawn anew; a SilverBullet keeping it fails the test, to check the return
      into the body then). Runs (CET), 3 workers: 3 tests 04:38 to 04:39, `--repeat-each 10` 30 passed 04:39 to 04:42;
      after the review's fixes `--repeat-each 10` 30 passed 04:48 to 04:50.
  12. **The suites whole**: `test:ui:sb`, `test:ui:sb:edge`, `test:ui`; the rendering baselines hold.
      Done (2026-12-02), 3 workers on SilverBullet, 6 on the playground, none failed or flaky, the known `test.fail`
      counted as passed, no baseline changed: `test:ui:sb` on 22d1062a 999 passed, 34 skipped (04:53 to 05:57 CET);
      after the last review's test fixes the core's folder `--repeat-each 10` 130 passed (05:57 to 06:04); on 96d1fc79
      the playground 334 passed, 722 skipped (06:06 to 06:10), `test:ui:sb:edge` 999 passed, 34 skipped (06:10 to
      07:16).
- **Steps 6 and 7 done autonomously** (the user's decision, 2026-12-02): one report at the end, not a stop per
  question; a decision or a departure from the plan is made by the agent after weighing at least two alternatives
  against the whole plan (docs/silverware-core.md, steps 7 to 11) and the code's upkeep, and recorded here as
  "decided by Claude, to confirm (2026-12-02)" with the alternatives and why. A lock, and a change of settings, the
  Space Lua API, stored markdown or a text users see, are still never made without the user: noted, left to the end,
  the rest carried on. The rewritten baselines are committed once their diff is checked to be the new lines alone
  (anything else found why: fixed, or kept out and recorded), the diff summed up in the report.
- **Decided by Claude, to confirm (2026-12-02)**, the questions found as the units were planned:
  1. *Known* expects of step 6 fixes that need a plugin on the core's overlays (the icons' picker under Properties'
     footer, the toolbar's Esc in the peek, in a grid's cell and in Turn into's list, the formula help wider than a
     phone, the chart's menu inside a menu, the peek's colour kept of its first theme, Properties told a change
     elsewhere). Weighed: (a) their expectation moved to step 7, which moves the plugins onto the overlays and whose
     *Done when* runs every plugin's UI tests (an "unexpectedly passed" there takes the mark off); (b) one plugin
     moved in step 6 to fix them, against its *Not in it* and doing step 7's work twice. **(a)**: the plan's order
     kept; the entries' "Expected" changed to step 7 as each is met there.
  2. The frames' templates (shared/dialog.css, shared/sidepanel.css) before a plugin's style page takes them (step
     7). Weighed: (a) written into the core's style page with its base `swk`: CSS shipped to every space that no
     frame uses (the core draws frames by the caller's base); (b) written in step 6, checked by their own test (the
     template written for a base, as scripts/sharedstyles.mjs does), and taken by the core's own UI tests through
     their test page's style block written from it; the plugins' pages take them in step 7; (c) written only in step
     7, leaving step 6's frames untested in a browser. **(b)**: nothing unused shipped, the frames tested where they
     are made, one template the plugins take as they move.
  3. The core's own UI tests need two callers of its overlays. Weighed: (a) two test callers on a test page under
     `Library/`, the core's bundle imported, no plugin: the core's *Done when* met within its step, its tests the
     core's alone; (b) two real plugins' overlays after step 7: the step not done until the next is. **(a)**; the
     real plugins' stackings stay cross-plugin/ui-tests/stacking's, run again in step 7.
  4. Unit 1's fallback (a baseline without the new line compared without it). Weighed: (a) taken off with unit 2's
     commit, once every baseline holds its lines, so one that loses them fails; (b) kept, generic for a key added
     later, but a baseline silently checked by less. **(a)**: a later added key brings its own fallback for its own
     rewrite. The update's keeping of numbers within the tolerance stays (a rewrite shows what changed alone).
  5. Unit 4's list beyond the plan's three kinds. Weighed: (a) the three kinds alone (shared/dialog.ts',
     shared/menu.ts' and shared/popupmenu.ts' callers, the toolbar's popup, the two side panels), Turn into's list
     added as the toolbar's other menu (step 7 moves menus onto the core's; on a phone its choices are the popup's);
     (b) every layer a plugin lays (the file enlarged, the action panel, the table's floating lists) given a baseline
     now. **(a)**: the floating lists have theirs already; the file enlarged and the action panel are neither dialog,
     menu nor side panel, and step 7 names none of them; if it moves one, that one's baseline is written first (step
     S's rule, *Rules of this work*).
  6. A layer that takes no pointer (a fill's tip, a formula's help, Move to grid's mark): `elementFromPoint` never
     finds it, so `onTopAt` read it covered. Weighed: (a) `onTopAt`'s `pointerless` option, its inline style set to
     take the pointer for the reading alone and the `style` attribute put back as it was; (b) the elements' boxes
     compared with what lies over them by z-index, which needs every stacking context read and guesses what the
     browser draws. **(a)**: the browser's own hit test, the stacking unchanged; its limit (a layer over it taking no
     pointer is still not hit) said in its comment.
  7. Unit 3's Esc where it ends more than the layer: Table's choices list and cell popup end the cell's editing with
     them. Weighed: (a) today's design, recorded as it is: the list shows while the cell is edited and the popup is
     where a long cell is edited, neither a layer opened over the editing; (b) marked known as the Properties
     palette's is. **(a)**: the code has no key of its own for either, the editor's Esc cancels (`core/editor.ts`),
     and the formula's names, a list the user opens by typing, close alone; the palette is marked, as its siblings in
     the same dialog (the icon picker, the formula's names) close alone.
  8. *Its units*, 5: "a press beside the top one closes it, a press on another overlay of the stack is no press
     beside". Weighed: (a) only the top one hears presses, a press on an overlay under it beside the top one (a menu
     over a dialog closed by a press in the dialog, the dialog staying), so no overlay under the top is closed by a
     press, as the database's peek keeps a dialog's presses today (`NOT_BESIDE`); (b) a press on any overlay of the
     stack beside none, the top one staying: a menu over a dialog would stay open as the dialog is pressed, unlike
     every menu today. **(a)**: the sentence read for the overlays under the top one; each menu as today.
  9. The layers' order by the place in the stack. Weighed: (a) each at least its own layer, over the one under it by
     1, over a sheet by its panels' step too (`sheetPanel + 1`, where a menu from the peek lies today), an inline
     z-index only where it is not its layer's own, so a lone overlay draws as its style page says (no DOM change for
     the baselines); (b) every overlay a z-index of the stack's band, `sheet + place`, an inline style always: a
     dialog under the peek's floating panels, and a style attribute on every frame. **(a)**; its limit: an overlay
     over a dialog takes `dialog + 1`, the `dragged` layer's number (what is dragged lies in the top one's own box,
     appended after it, so drawn over it alike).
  10. The marks' signals. Weighed: (a) a watcher of the document for the window's life, from the module's evaluation
      (shared/watchmark.ts', as the plugins' today; a bare read right, as page.ts' room); (b) a watcher from the first
      subscriber to the last (page.ts' panels), cheaper while nothing reads it but a bare read stale. **(a)**: the
      plugins read them bare (Silverware Layout's `sidePanelOpen` as it starts); the plugins' own watchers go in step 7,
      so the document is watched once, not more than today.
  11. An overlay's root drawn by Preact with no holder round it (the frame's DOM as shared/dialog.ts drew it: the
      backdrop a child of the body). Weighed: (a) rendered into a document fragment, its one element then laid in the
      body by the stack, drawn once at the top (only what is inside it changes); (b) a holder element made by
      `createElement` and rendered into: one more element in the DOM (every baseline of a dialog changes in step 7) and
      an entry in scripts/uiislands.test.ts' list, which only the user adds to; (c) `render` into the body: Preact
      takes a container's children as its own and would remove SilverBullet's. **(a)**.
  12. A dialog's state drawn by signals bound to its attributes (`${base}-peeking`, `aria-pressed`): @preact/signals
      draws such a binding before the next frame, not at once as shared/dialog.ts did. Weighed: (a) kept, the state
      itself (`isPeeking`, the stack's order) at once, a unit test waiting for the drawing; (b) the classes written by
      hand on the element, against the rule of no imperative change in a tree Preact draws. **(a)**: a frame is not
      seen; the UI tests wait for what they check.
  13. The frame's template (shared/dialog.css) from today's ten pages, which differ. Weighed: (a) what they share
      (Silverware Table's frame, the fullest: backdrop, box, head, titles, ×, peek, body, foot, the backdrop at the top,
      the peek's way back), each page's size, subtitle's font and body's padding left its own; (b) one page's rules
      whole, sizes too: every other plugin's dialogs would change size in step 7. **(a)**; step 7 sets each page's
      block and checks its baselines. Whether a dialog held at the top darkens the page is each page's (Silverware
      Layout's does not, Table's does), as found by the dialog's review.
  14. "A sheet on a phone" for menus. Weighed: (a) the caller asks (`sheet`), with `prefersSheet(win)` (a window 600 px
      wide at most, a coarse pointer) to ask by: today no menu of `showPopup`'s is a sheet, Silverware Toolbar docks
      its own on a phone, so step 7 moves each without a look changed unless it asks; (b) every menu a sheet on a phone
      by the core: every phone baseline of a menu changes at once in step 7, the user's decision. **(a)**; the sheet's
      class `<base>-popup-sheet` is new, its look the plugin's page's.
  15. A menu's entries and how they run. Weighed: (a) `MenuEntry` (shared/menu.ts) as the plan says, every run closing
      the menu first (shared/popupmenu.ts' rule) but an item opening a submenu and a segmented row's option that
      `keepsOpen` (new in shared/menu.ts' type, as `PopupSegmented`'s), `closesOnRun: false` for a menu its caller
      closes itself; `PopupMenu`'s sections stay the callers' until step 7 turns them into entries; (b)
      `PopupMenu` taken by the core too: two shapes of one thing in the core's API for good. **(a)**.
  16. A menu's focus given back (found by its review). Weighed: (a) the stack's rule for every menu (back to the opener
      as it closes by Esc, ×, an entry; after a press beside only where the press left it at nothing), and for a menu
      opened from a field as the press begins, wherever it is (`focusBackOnPress`, shared/popupmenu.ts' rule: a grid's cell not
      left under what was chosen); (b) shared/popupmenu.ts' rule alone (back only for a field's menu): a menu from a
      button leaves the focus at nothing as it closes, a keyboard's user lost. **(a)**: a change for menus from a
      button (the focus on it again), which step 7's UI tests check.
  17. The side panel's frame and its width's key. Weighed: (a) Silverware Assets' frame (an aside, its grip first,
      the content after it; the peek's frame moves onto it in step 7, its look changed by the user's decision) and the
      key given by the caller (`widthKey`: Assets keeps `silverware.assets.peekWidth`, the peek its own, so the width a
      user set is not lost as each moves); (b) a key made by the core from a kind's name: every user's width set
      forgotten once in step 7. **(a)**. The whole window on a phone by the window's width (600 px): new (Assets'
      panel is `min(560px, 100vw)` today, nearly the whole window there), its grip doing nothing there. Esc anywhere,
      the page's editor too, before it (Silverware Assets closes its panel by Esc in the page today). A press beside
      closes it only where the caller asks (`closesBeside`, the peek's): Assets' panel leaves the page beside it to be
      used, as today (found by its review); Assets passes `overWindow: true` in step 7, as it marks its panel today.
  18. What floats, and its mark. Weighed: (a) the caller gives what is its own (the variables taken along, its class,
      the mark left in its place, a node it makes: the core makes no element, scripts/uiislands.test.ts' rule), the core
      the rules (lifted, placed, followed, back in its place, gone); its z-index over the overlay of the stack it came
      from, else its class's layer (the database's `.swd-lifted` until step 7); (b) the core making a mark of its own
      class: an element made outside Preact, and the database's views' selector changed. **(a)**. `float` is not an
      overlay of the stack (no Esc, no press beside): what it belongs to (a field, a cell's editing) closes it; out of
      an overlay of the stack it is that overlay's while it floats (`adopt`). For step 7: the database's `liftOut`
      took `LOOK` and `swd-lifted` itself, the core's takes what its caller gives, so views/float.ts and placemenu.ts
      pass both as they move.
  19. Rule (d)'s opener. Weighed: (a) given by the caller, else what had the focus as the overlay opened (a dialog
      opened by a shortcut in a cell's field is the field's), a menu's anchor; the surface kept where the chain of
      openers ends in a field, the page's text or a companion (companions go in step 7, their writers overlays then);
      (b) only an opener given, every caller naming it: a dialog opened from a field without one would leave the field
      focused nowhere for the toolbar. **(a)**. `surfaces.at(node)` is unchanged (the surface a node is drawn in). Found by its
      review: the focus in such an overlay makes its own surface the one focused (not whichever was focused since); an
      opener no longer in the page (a field drawn anew) holds no more; SilverBullet's palette run from such an overlay
      gives the focus back to the field, not the overlay (as before, the page; keys typed in an overlay never reach
      the palette's shortcut: a phone's case alone).

### 7. The plugins onto the overlays (3 to 4 weeks)

- **Scope**: every dialog (17 files), menu (Silverware Table, Database, Chart
  through shared/menu.ts; Assets and Layout through popupmenu.ts; the toolbar's
  popup) and side panel (Assets' file panel, the peek's frame) through the
  core, their content as it is (DOM nodes); shared/dialog.ts, popupmenu.ts,
  watchmark.ts go; `NOT_BESIDE` keeps the host's elements only (since step 4 the binding's `ModuleHost.overPage`);
  `applyLayers` leaves the plugins; each style page takes the frames'
  templates in place of its hand-written frame rules (selectors unchanged);
  the two side panels' frames made one (a look change: their rendering
  baselines change, the user's decision).
- **Done when**: the rendering baselines hold (or changed by decision); every
  plugin's UI tests green in parallel.
- **Its units** (planned 2026-12-02, as it started, by an agent, within the *Scope* above; steps 6 and 7 autonomous,
  the decisions to confirm under step 6's *Decided by Claude* and below), each in its own commits, each reviewed by a
  fresh agent given its diff alone, the review's fixes reviewed again. Each unit runs the UI tests of every plugin it
  touches (`test:ui:sb`, 3 workers; `test:ui` where the plugin runs there, 6 workers), each new or changed test
  `--repeat-each 10`; a baseline that changes is rewritten only after its diff is read, in a commit of its own, each
  change explained in the unit's *Done*. The commits stay local (the session's pushes are the user's).
  1. **The marks and the layers from the core**: the plugins' watchers of the marks (Silverware Toolbar's
     `watchOverWindow` and `overWindowShown`, Silverware Layout's `watchSidePanel` and `sidePanelOpen`) read the core's
     signals (`overlays.overWindow`, `overlays.sidePanel`); shared/watchmark.ts moves into the core (src/ui/marks.ts,
     its one user then), shared/overwindow.ts and shared/sidepanel.ts keep the marks alone (the attributes, `mark…`,
     `overWindowOf`: what a plugin's own element over the window, a table in full screen, marks for good). No plugin
     calls `applyLayers` (the core sets the variables as it is evaluated, before any plugin starts); the playground's
     pages alike. Unit tests moved with what they test.
     Done (2026-12-02): Silverware Toolbar's controller and Silverware Layout's app subscribe to `overlays.overWindow`
     and `overlays.sidePanel` (told as the value changes, not as the subscription starts; ended as each stops) and read
     them bare by `peek()`; `watchMark` and `ENDED_MS` are silverware-core/src/ui/marks.ts' own, shared/watchmark.ts
     gone, shared/overwindow.ts keeping `OVER_WINDOW_ATTRIBUTE`, `markOverWindow`, `overWindowOf` and shared/sidepanel.ts
     `SIDE_PANEL_ATTRIBUTE`, `markSidePanel`; the watcher's tests moved to src/ui/marks.test.ts (both marks), shared's
     overwindow.test.ts keeping the mark and `overWindowOf`; Silverware Table's fullscreen.test.ts and Silverware
     Assets' panels.test.ts read the attribute in the document themselves. `applyLayers` moved into the core's stack
     (src/ui/stack.ts, its one caller; shared/layers.ts keeps `LAYERS` and `layerVariable`): the calls of Assets, Chart,
     Database, Layout, Table, Tags, Toolbar and of playground/database.ts and layout.ts gone (every playground page
     bundles the core's stack, checked by esbuild's metafile); Silverware Table's start.test.ts now checks that the
     variables are set as its module is evaluated (by the core it imports) and that `start` sets none. Decisions 1 to 3
     below. No baseline changed. Runs (CET): `test:ui:sb` of silverware-toolbar, silverware-layout, cross-plugin and
     silverware-core 257 passed, 2 skipped, none flaky (07:27 to 07:46); `test:ui` whole 334 passed, none flaky (07:27
     to 07:35); `test:ui:sb` of silverware-table, -database, -assets, -chart, -tags 702 passed, 32 skipped, 2 flaky
     (Database's baselines/dialogs.spec.ts:198 "deleteDatabase opened in the dark theme" on a phone, its dialog 17 px
     shorter; files.spec.ts:286 "a large image in the files' popup", its box not found in 15 s), each passing on its
     retry (07:46 to 08:31); those two `--repeat-each 10` (dialogs.spec.ts:198 runs every dialog, 450 tests) all passed
     (08:32 to 09:07). Neither reads a mark or a layer's value (a geometry and a load), so taken as races older than
     this unit, under the whole suite's load: noted for unit 9 to watch, not fixed now.
  2. **Dialogs onto the core's**, a plugin at a time (Chart, Tags, Toolbar, Layout, Assets, Database, Table): its
     `Dialogs` the core's (`overlays.dialogs(doc, look)`), its types from `silverware-core`; the DOM as before (the
     core's unit test compares it), so its baselines hold. Then its style page takes shared/dialog.css (registered in
     scripts/sharedstyles.mjs for each base the page draws a frame by) in place of its hand-written frame rules, its
     own rules beyond the frame kept (decision 13: sizes, a subtitle's font, a body's padding), a commit of its own;
     its baselines checked, any change explained or fixed. Silverware Database's Properties' option palette onto the
     stack as an overlay of its own (its Esc closes it alone: *Known*, expected here). shared/dialog.ts and its test
     go with the last caller.
     Done (2026-12-02): every plugin's dialogs the core's; shared/dialog.ts and its test gone. Chart, Tags, Toolbar,
     Layout first, each in two commits:
     its dialogs by `overlays.dialogs(doc, look)` (Chart's core/settingsdialog.ts, Tags' settings.ts and ui/dialog.ts,
     Toolbar's settings/dialog.ts, Layout's ui/pagedialog.ts; every name `@since 1.0`), then its style page taking
     shared/dialog.css in place of its hand-written frame (backdrop, box, head, titles, ×, body, foot), its own rules
     kept after the block (decision 13 of step 6): each dialog's width and height, Tags' `swg-*` variables, its
     subtitle's opacity 0.7 and title's wrapping, Layout's subtitle's wrapping and its top-right anchoring undarkened,
     every body's padding and foot, the `*` box-sizing of Tags and Layout, the phone rules. What the template's frame
     differs in (the backdrop's `height` 100vh before the view's height, `flex: none` on head and foot, the body
     `flex: 1 1 auto` where Tags' was `flex: 1`, `overscroll-behavior: contain`) moved no baseline. Tags' page draws
     frames by two bases (`swg-dialog`, `swg-settings`): decision 4. Layout's `ui/` may import the core's overlays
     alone: decision 5 (its isolation test and CLAUDE.md). No baseline changed: each plugin's baselines folder run on
     SilverBullet after each commit (Chart 10, Tags 9, Toolbar 13, Layout 12 passed each time, 09:21 to 09:45 CET).
     Runs (CET): `test:ui:sb` of silverware-chart, -tags, -toolbar, -layout and cross-plugin 323 passed, 2 skipped,
     none flaky (09:45 to 10:04); `test:ui` of silverware-tags and -toolbar 108 passed, 34 skipped, none flaky (09:45
     to 09:47). No *Known* entry passed (Tags' manager on a phone, 760 px tall, still known: its baseline as before).
     Then Assets, Database and Table alike (a first commit fixing the first half's review: the template's header, the
     variables Toolbar's and Tags' pages set twice, the 560 px comments, Layout's docs and isolation test). Assets: its
     settings window, insert dialog and Rename by `overlays.dialogs` (ui/settingswindow.ts, ui/dialoglook.ts,
     decorate.ts, host/silverbullet/index.ts), its `ui/` and decorate.ts allowed the core's overlays alone (decision 6:
     the check of both isolation tests, Layout's and Assets', now scripts/coreoverlays.ts); its page's block for
     `swa-dialog`, its width, min and max height, `*` box-sizing, subtitle's wrapping and body's padding its own.
     Database: its settings, Properties, conflict and Delete database dialogs (core/settings.ts, conflictdialog.ts,
     deletedatabase.ts, modules/properties/dialog.ts); **Properties' option palette an overlay of the stack** in its
     place under its row (decision 7: `overlays.open`, `kind: "menu"`, its button kept, closed as the dialog is drawn
     anew), so Esc closes it alone: the *Known* entry and the `test.fail` of silverware-database/ui-tests/stacking.spec.ts
     taken off, a unit test added (properties.test.ts); its page's block for `swd-settings`, the size and body's padding
     its own. Table: core/dialog.ts now `tableDialogs(doc)` (the core's, in the table's look), settings.ts by
     `overlays.dialogs`; its page's blocks for `swt-dialog` and `swt-settings` (decision 4, mark
     `shared-dialog-settings`), its own after each: the settings' 720 px height, the feature dialog's width, its
     subtitle on one line in the editor's font, the way back's motion, its room from the top, its body (a column,
     `overflow: auto`), the phone rules. shared/dialog.ts and shared/dialog.test.ts removed with the last caller: the
     core's unit test compares its drawing with what shared/dialog.ts drew, recorded before it went (two cases);
     scripts/uiislands.test.ts' entry gone. **Baselines**: one change, Database's option palette (6 files of
     properties.baselines, `optionPalette-*`): an inline `z-index` (101, the stack's over the dialog's 100) on its
     element, in its DOM (`style="z-index"`) and its look (`z-index` 101 for `auto`): the stack lays every overlay over
     the one under it; the palette is not positioned, so nothing moves. Rewritten in a commit of its own. Every other
     baseline held: each plugin's baselines folder on SilverBullet after each commit (Assets 21, Database 132 and with
     stacking.spec.ts 140, Table 70, 10:19 to 11:07 CET). Runs (CET): `test:ui:sb` of silverware-assets, -database,
     -table, cross-plugin and silverware-core 673 passed, 32 skipped, none failed or flaky (11:10 to 11:54); the palette's
     scenario `--repeat-each 10` 10 passed (11:54 to 11:56); `test:ui` whole 334 passed, none failed or flaky (11:54
     to 11:59).
     Its review's fixes (2026-12-02): a press below an open option palette lost its click (the palette went from the
     flow as the press began, what was below it moved up); Tab left the Properties dialog while it was open; both fixed
     in the core's stack (`besideOnRelease`, Tab kept in the topmost overlay asking it: decision 8, decision 7 updated);
     a color picked gives the focus back to its own option's color straight (draw() keeps an option's color by its
     option); scripts/coreoverlays.ts reads re-exports too (its unit test). Two scenarios in
     silverware-database/ui-tests/stacking.spec.ts (the press, which failed without the fix; Tab), `--repeat-each 10`
     with the palette's Esc: 30 passed (12:16 to 12:19). Runs (CET): `test:ui` whole 334 passed (12:19 to 12:23);
     `test:ui:sb` whole 1001 passed, 34 skipped, none failed or flaky (12:23 to 13:25). No baseline changed.
     Its re-review's fixes (2026-12-02): a tap below the palette lost too (its click hit again after the palette went):
     the stack closes such an overlay at the press's click (decision 8, end); a drag of an option's or a property's
     grip began with the palette open (the rows moved round it, the ghost cloned it): the dialog closes it as a grip's
     drag starts; the Tab scenario's last check from the palette's last control to the next option's grip, its edges by
     the stack's own focusable rule; scripts/coreoverlays.ts names the module alone (a `from` it or a bare import).
     Scenarios: silverware-database/ui-tests/touch.spec.ts (another option's color tapped once, failed 10 of 10
     before), stacking.spec.ts (an option dragged with the palette open), `--repeat-each 10`: the palette's three on
     the mouse and the tap 40 passed (13:33 to 13:37), the drag 10 passed (13:37 to 13:39). Runs (CET): `test:ui:sb`
     whole 1002 passed, 34 skipped, 1 flaky (13:43 to 14:46: silverware-table/ui-tests/touch.spec.ts:173, open below);
     `test:ui` whole 334 passed (14:47 to 14:51). No baseline changed.
     Its third review's fixes (2026-12-02): a press in the palette while a close waited for its click closed it under
     that press; a close done at a new press beside let the same press close the dialog under it too; the 350 ms wait
     after a press up (a mouse's drag sends a click after all; a phone's click later than it lost the tap again): the
     stack now waits for the click with no time, the next press deciding alone (decision 8, its end); `beside(event)`
     given the event the press is handled at (its contract written). Runs (CET): the core's unit tests 31 passed;
     the palette's four mouse scenarios and the tap `--repeat-each 10` 50 passed (14:57 to 15:01); `test:ui:sb` of
     silverware-database 243 passed, 30 skipped, none failed or flaky (15:02 to 15:21). The full suite not run again:
     nothing but an overlay asking `besideOnRelease` (the palette alone) sees the change.
     Its fourth review's fix (2026-12-02): after a press beside whose click never came, any click closed the palette (a
     key's on a control in it, a script's); now only the press's own click counts (`detail` over 0, landing beside
     it), a key typed ending the waiting (decision 8). Runs (CET): the core's unit tests 31 passed; the palette's
     scenarios and the tap `--repeat-each 10` 50 passed (15:26 to 15:30); `test:ui:sb` of silverware-database 243
     passed, 30 skipped, none failed or flaky (15:30 to 15:50).
     **Open for unit 9** (flaky, each passing on its retry and `--repeat-each 10`, never failing twice; not passes):
     silverware-table/ui-tests/touch.spec.ts:173 (the space tree over a table on a phone: the table's toolbar not seen
     in time; 13:43 to 14:46 run), silverware-database/ui-tests/baselines/dialogs.spec.ts:198 (deleteDatabase in the
     dark theme on a phone, its dialog 17 px shorter; unit 1's run) and silverware-database/ui-tests/files.spec.ts:286
     (a large image in the files' popup, its box not found in 15 s; unit 1's run), silverware-table/ui-tests/autofill.spec.ts:16
     (SilverBullet's own "Plug index not found while attempting to invoke mq.getQueueStats" at its start; unit 4's run) and
     silverware-database/ui-tests/database.spec.ts:419 (the network changed under the run, a module not fetched; unit
     4's run), database.spec.ts:261 (the network changed under the run; unit 6's re-review run, 12:14), silverware-layout/ui-tests/grid.spec.ts:350 (a grid's handle's drag 60 px off; unit 4's review run) and
     silverware-toolbar/ui-tests/touch.spec.ts:309 (the caret on a tap not seen in time; unit 4's review run) and touch.spec.ts:292, :288 and the new :221 (alike, a first tap's caret; unit 5's runs) and the unit test history.test.ts' row added at a table's end under a concurrent `test:ui:sb` (unit 5). A phone check, not a code change (unit 8's review): shared/keys.ts' `composing` (keyCode 229 too) now also skips Silverware Table's cell editor's Enter, Tab and Esc, its selection's typing and the Excel name's Enter, and Assets' dialogs' Enter, on an Android keyboard sending 229 for every key: check on a phone that those keys still work there.
     Taken up by unit 9 (2026-12-04): each run again, two fixed (unit 9's Done); the phone check left for the user.
     **For the user at the end**: SilverBullet's "Plug index not found while attempting to invoke
     mq.getQueueStats" may belong in scripts/silverbullet-noise.ts (not added: whether it is SilverBullet's noise is the
     user's call).
  3. **Menus of shared/popupmenu.ts onto the core's** (Silverware Assets' file menu and ⋯, Silverware Layout's
     handle's and a grid cell's grip's menus): `overlays.menu` and `overlays.opensMenu`, their `PopupMenu` sections
     made `MenuEntry` (shared/menu.ts' `menuItem`, `menuSegmented`, `menuSeparator`); shared/popupmenu.ts and its test
     go. Their baselines hold (the core places and draws as popupmenu.ts did).
     Done (2026-12-02): Silverware Assets' file menus (the "…" of an embed, the arrow after a link's text, in the page
     and in a field, a card's arrow) by `overlays.opensMenu` (ui/moremenu.ts: `menuOf`, a `MoreMenu` as the core's
     menu's options, and `opensMoreMenu`, which decorate.ts' three openers and `addMoreButton` call); Silverware Layout's
     handle's menu by `overlays.menu` (ui/handle.ts, at the handle's box, `closeMenu` the menu's `close`), a cell's grip's
     menu by `overlays.opensMenu` and the grid's own (its *Grid…*) by `overlays.menu` (grid/ui/columngrips.ts;
     `GridMenuItem` a type of its own). Sections joined by `menuSections` (shared/menu.ts, new, with a unit test:
     decision 9); a grid menu's Auto shown anew in place by the menu's `show` (decision 10). No sheet on a phone (step
     6's decision 14: none of these was one). shared/popupmenu.ts and its test removed, scripts/uiislands.test.ts'
     entry gone, the style pages' comments, silverware-assets/CLAUDE.md and silverware-layout/CLAUDE.md (the handle and
     `grid/ui/` take the core's menus, under decisions 5 and 6) made true; *Own ways found*'s row of companions no
     longer names popupmenu.ts. What changes, by the core's rules (step 6's decisions 15 and 16): one menu open across
     plugins (a cell's menu opened closes the grid's or the handle's, where two could be open before); the focus given
     back as it closes by Esc, × or an entry to what had it as it opened (the page's editor, its cursor kept; before,
     only to a field), but on a coarse pointer only to the anchor where that had it, or to the field (decision 11,
     its review's); a menu opened from within a dialog lies over it (the stack's z-index); a press on a companion of an
     editor (Silverware Toolbar's bar, a handle's box), on SilverBullet's modal box or its notifications, or in a
     `dialog` element no longer closes these menus (the stack's elements apart, where popupmenu.ts closed at any press
     outside the menu and its trigger). No baseline changed. Runs (CET): `test:ui:sb` of silverware-assets,
     -layout and cross-plugin 254 passed, 2 skipped, none failed or flaky (15:56 to 16:09); `test:ui` of
     silverware-assets and -layout 13 passed, 242 skipped (SilverBullet's alone), none flaky (15:56 to 15:57). No test
     changed or added but the unit test of `menuSections`.
     Its review's fixes (2026-12-02): on a phone a menu's choice, Esc or a press beside gave the focus back to the
     page's editor (the openers hold the press, so the editor keeps the focus as the anchor is pressed), raising the
     on-screen keyboard after every choice: the core's menu gives it back on a coarse pointer only to its anchor where
     that had it, or to the field (decision 11; a unit test in src/ui/menu.test.tsx). Scenarios: silverware-assets/
     ui-tests/align-touch.spec.ts (a handle's menu's choice on a phone, the editor focused before: not focused after;
     failed before the fix), assets.spec.ts (a link's menu's Card with a mouse: the editor focused after, its cursor
     kept), silverware-layout/ui-tests/grid-touch.spec.ts (decision 10: Grid…, Auto, the same menu open with its Min
     width row, XS written). src/ui/stack.test.ts' click of no press now followed by the press's own click beside,
     which closes the overlay, the click landing in it a press of its own. The comments of src/ui/menu.tsx and
     docs/silverware-core.md naming popupmenu.ts in the present made true. Not fixed: a cell's grip is wired with no
     signal (grid/ui/columngrips.ts, grids.ts' `addCellGrips`), so its menu stays open as its grid is drawn anew and
     acts on the grid gone; closing it then is not cheap, since the grid is drawn anew on purpose as a cell's field
     closes while its grip's menu opens (a phone's tap on the grip of the cell edited), and `cellAction` already finds
     the grid again after the cells' writes; no scenario shows a wrong write; left for unit 8 to weigh with the
     companions. Runs (CET): the three scenarios `--repeat-each 10` 30 passed (16:25 to 16:27); `test:ui` of
     silverware-assets and -layout 13 passed (16:27 to 16:28); `test:ui:sb` of silverware-assets, -layout and
     cross-plugin 257 passed (5 of them known `test.fail`), 2 skipped, none failed or flaky (16:27 to 16:41). Only
     Assets and Layout take the core's menus yet, so no other plugin's suite was run.
  4. **Menus of shared/menu.ts placed by the plugin onto the core's**, a plugin at a time: Silverware Chart's ⋯ (its
     own floating box gone: one menu to assistive technology, *Known*, expected here), Silverware Database's menus
     (core/placemenu.ts: the view picker, sort, Group, Group by, Visible properties, Color by, Start, End, a file's
     menu; held at the window's right edge as recorded in step 6, unit 3), Silverware Table's cell, column and ⋯
     menus (core/menu.ts `floatingMenu`, its host's placing). What a plugin's menus look like (their classes, a theme
     may select them) kept: the core's menu given the caller's classes where they differ, not the plugin's classes
     changed.
     Done (2026-12-02): the core's menu given what the three plugins' menus needed, generic (decisions 12 to 14):
     `classes` (the box's classes the caller's), `placement` (`side` below, above or right; `align` end, start or
     center), a box of the window as an anchor (`MenuBox`), `Menu.place(at?)`, `follows` (placed again as the page
     scrolls, closed as its anchor leaves the page), `takes` (values from the anchor's computed style), a point's menu
     leftwards where it has no room at its right, its `max-width` the style page's at most; Tab past its edges closes
     it (decision 14), as does the focus gone elsewhere; a press on a companion is beside an overlay no field opened
     (decision 18). Silverware Chart's ⋯ menu by `overlays.menu` at its bar (src/core/toolbar.ts; its own box, Esc and
     press gone; the *Known* entry and `test.fail` of one menu to assistive technology taken off). Silverware
     Database's tool menus (the view picker from its tool's left edge, the sort's, ⋯ and its submenus: Group, Group by,
     Visible properties, Color by, Start, End) by `overlays.menu` (core/placemenu.ts `toolMenu`: `swd-menu swd-lifted`,
     the place's values taken along, following its tool; liftOut, its own placing, Esc, Tab, `focusout` and press
     gone; entries closing by the core's rule, decision 15; the style page's `.swd-menu` fixed, its rules for the
     tool's box gone; silverware-database/CLAUDE.md). A file's menu in a value's files left for unit 8 (decision 17,
     *Own ways found*). Silverware Table's menus (the ⋯ and cell menus' `TableMenu`, a row's and a column's grips',
     a sheet's tab's and empty cell's) by `TableHost.floatingMenu`, now the core's (core/menu.ts: `swt-floating
     swt-menu swt-visible`), each owner told as it closes (`closed`), a submenu by `show`, placed again by `place`; the
     controller's, the grips' and the sheet's own Esc and press handling of menus gone (decision 16: a grip's menu now
     closes on a press on the table's + or a panel, as on another plugin's toolbar, and stays open on a press on
     SilverBullet's own elements, its modal box and notifications, which the stack sets apart); a column type's
     list a row's option that `keepsOpen`; `focusMenu` gone from `TableHost`; its tests' Esc dispatched at the menu
     (`closeMenu` in src/testing/page.ts), its keys at the shared menu inside the box. Also, first (re-review of unit
     3): a finger's menu gives the focus back to anything but the page's editor, the pointer read from the last press
     (decision 11 updated). **Baselines** (each rewritten in a commit of its own after its plugin's): Chart's menu's
     DOM (2 files: `role="menu"` gone from the box, its inline style `left,max-width,top` where it was
     `left,right,top`); Database's 32 DOM files (the menus' box's inline style without `bottom`, `max-height`,
     `position`, `right`, now `max-width`; the hidden holder `div.swd-menu[hidden]` gone from the tool's box in the
     calendar's, timeline's, board's, list's and table's place); Table's 6 DOM files (cell, column, ⋯: the core's box
     around the shared menu's `[role=menu]`, which held the classes before, its inline style `left,max-width,top`). No
     look or place baseline changed (a column's menu opened by a point, first placed from the point, now by a box of
     no size there, centred as before). Runs (CET): `test:ui:sb` of silverware-chart 37 passed, its menu's 2 DOM baselines failing until rewritten, then its baselines 10 passed (17:05 to 17:09),
     silverware-database 243 passed, 30 skipped (18:03 to 18:22), silverware-table 296 passed, 1 flaky (18:59 to 19:19:
     autofill.spec.ts:16, SilverBullet's own "Plug index not found … mq.getQueueStats" at its start, 10 of 10 after,
     19:19 to 19:20), `test:ui` of silverware-table 205 passed (18:59 to 19:04); the whole `test:ui:sb` first 1004
     passed, 2 failed (cross-plugin's one menu open across plugins: decision 18) (19:22 to 20:30), then cross-plugin
     14 passed (20:34 to 20:35); the whole suites at the end: `test:ui:sb` 1006 passed, 34 skipped, 1 flaky (20:35 to
     21:44: database.spec.ts:419, the network changed under the run, a module not fetched; 10 of 10 after, 21:44 to
     21:45), `test:ui` 334 passed (20:35 to 20:43). The re-review's scenarios `--repeat-each 10`: grid-touch.spec.ts:24
     and align-touch.spec.ts 40 passed (16:49 to 16:57).
     Its review's fixes (2026-12-02): a menu keeps where it was scrolled as it is placed again (a grip's menu at each
     move over a cell, the toolbar's, `follows`), Shift+Tab on the menu itself as it opened closes it, a key typed makes
     the last press no finger's, the focus to its anchor where nothing had it (decision 19), never over the host's bar
     above the editor's area, a field inside an overlay keeping it from a press on a companion (decision 19's end);
     unit tests of each (src/ui/menu.test.tsx, stack.test.ts). Scenarios: Silverware Table's menus.spec.ts (Tab and
     Shift+Tab out of the ⋯ menu, the focus back; the settings from ⋯ kept, the menu closed; a column's menu scrolled
     in a short window kept as the pointer goes over cells), sheet-tabs.spec.ts and sheet-move.spec.ts (a tab's menu,
     an empty cell's: Esc gives the board the focus), Silverware Chart's stacking.spec.ts (Tab and Shift+Tab out of
     its menu, ⋯ focused), cross-plugin stacking.spec.ts (a table's grip menu closed by a press on the toolbar; Delete
     database… from ⋯, its dialog kept; ⋯ clicked with no focus, Esc gives ⋯ the focus); a menu a field opened kept by
     a press on the toolbar stays the stack's unit test (in the page the toolbar hides as such a menu takes the focus).
     `--repeat-each 10`: `test:ui` 50 passed (22:02 to 22:03), `test:ui:sb` 80 passed (22:03 to 22:07). Runs (CET):
     `test:ui` whole 339 passed (22:13 to 22:22); `test:ui:sb` whole 1011 passed, 34 skipped, 4 flaky (22:13 to
     23:22): two the network changing under the run (Table's baselines/dialogs.spec.ts:143 on a phone, widths.spec.ts:160),
     silverware-layout/ui-tests/grid.spec.ts:350 (a grid's handle's drag, 60 px off) and
     silverware-toolbar/ui-tests/touch.spec.ts:309 (the caret on a tap not seen in time), neither touching a menu, each
     10 of 10 after (23:22 to 23:24): noted for unit 9. What three of its commits carry beyond their subjects (not
     rewritten): 292c2f70 also the stack's companion rule for a field inside an overlay and a key typed ending a
     finger's press; 6d1ba7fa also placemenu.ts' comment of the tool's box and a stray blank line gone; 3e1bd3bf also
     the board's focus after Esc from a sheet tab's and an empty cell's menu, and the ⋯ clicked with no focus (Safari)
     getting it back.
     Its re-review's fix (2026-12-02): the room a menu takes is measured from where it may start (the editor's area's
     top, under the host's bar) to the window's bottom, so a menu taller than that room scrolls, where it spilled past
     the window's bottom (its room had been the window's whole height). The stack's check of a field inside an overlay
     named for what it reads (an open shadow root or a companion: the editing surfaces import the stack).
     Its third review's fixes (2026-12-02): an anchor partly scrolled under the bar counts as in the editor's area (its
     bottom in it), so a menu following it does not jump over the bar; where the room under the bar is too short to use,
     the menu takes the window's whole height, over the bar (decision 20); flipping and the room under an anchor both
     keep the 8 px from the window's edges and the bar, as the fallbacks did; the stack's check named
     `focusInFieldInside`. The unit test with an editor's area (src/ui/menu.test.tsx) now holds cases only the bar's
     rule passes: a tall menu scrolled from under the bar (top 58, max-height 734, where the window's whole height would
     not scroll it), a menu with room over its anchor only over the bar held under it (192 px, 36 over the bar without
     the area), an anchor partly under the bar (58 px, 42 without), a room too short under the bar (the window's top, 8
     px), one at an anchor's right (58 px); a flip with room over its anchor checks the flip alone.
     Its fourth review's fixes (2026-12-02): a menu that fits whole under the bar stays there however short the room
     (decision 20 updated; a 60 px menu in a 160 px window kept at 92 px, where 16 px lay over the bar); a point at the
     area's top edge counts as in the area (50 px, scrolled in the room under the bar, 12 px over it without); the flip's
     8 px margins unit tested (a 22 px menu flipped over its anchor at 224 px, 274 without the margin; a menu over its
     anchor 4 px from the window's top held by the margin, at 92 px); silverware-core/CLAUDE.md made true.
  5. **Silverware Toolbar's popup and Turn into's list onto the stack**: laid by `overlays.open` (a `menu`), their keys,
     Esc and a press beside the stack's; their drawing their own (the popup is not a menu of entries: its actions, a
     search, docked on a phone). The toolbar's Esc while a selection shows the bar weighed against the *Known* entries
     expected here (the peek's, a grid cell's, Turn into's list).
     Done (2026-12-03): the toolbar's popup (core/popup.ts), an action's panel (core/panel.ts, the emoji picker: like
     the popup, decision 23) and Turn into's list (core/bar.ts) laid by `overlays.open` (`kind: "menu"`, `oneOpen`,
     `keeps` the bar, Esc from anywhere): their own Esc handlers and presses beside (`mousedown` on the window) gone,
     the popup's Esc in its choices going back by the stack's `escape`; their drawing and placing their own. The stack
     given `oneOpen` (one of the menus open across plugins, the core's menus passing it, `stack.closeOneOpen()` before
     the core's menu reads the focus: decision 22), so the popup opening closes another plugin's core menu (it took
     the focus out of the stack before, now into it) and the reverse. The toolbar's Esc (decision 21): an overlay of
     the stack on top over what the bar acts on takes it (`overlayOver`), the bar kept; else, pressed in the text it
     acts on, the bar hides and the Esc is its alone. The popup and panel give the focus back themselves
     (`returnFocus: null`, decision 24). Silverware Table's controller leaves keys typed in any overlay of the stack to
     it (its column selection took the popup's Esc first). The three *Known* entries expected here passed and are
     taken off with their `test.fail` (the peek's, a grid cell's, Turn into's list); silverware-toolbar/ui-tests/
     surface.spec.ts' three scenarios leaving a cell after an action press Esc twice (the bar first, the rule the
     grid cell's entry asserted). Scenarios: silverware-toolbar/ui-tests/stacking.spec.ts (the popup by its key closes
     Turn into's list and the reverse, a press beside closes the list; Esc with the bar by a selection hides it alone,
     the selection kept), cross-plugin stacking.spec.ts (a table's grip menu closed as the popup opens by its command,
     Esc then closing the popup); a unit test of `oneOpen` (src/ui/stack.test.ts). silverware-toolbar/CLAUDE.md and
     silverware-core/CLAUDE.md made true. No baseline changed. Runs (CET, 2026-12-03): `test:ui:sb` of silverware-toolbar and
     cross-plugin first 111 passed, 8 failed (the two *Known* entries passing, the cell's scenarios leaving it by one
     Esc, the settings' selection: decision 24, the new scenarios' own faults) (00:58 to 01:09), then 118 passed, 1
     failed (the table's column selection took the popup's Esc: fixed in Silverware Table's controller) (01:12 to
     01:21); `test:ui` of silverware-toolbar 80 passed (01:12 to 01:14); the new and changed scenarios `--repeat-each
     10`: `test:ui:sb` 99 passed, 1 flaky (the network changed under the run) (01:24 to 01:30), `test:ui` 60 passed
     (01:24 to 01:25). The suites whole: `test:ui` 341 passed (01:35 to 01:43); `test:ui:sb` 1012 passed, 34 skipped,
     1 failed (silverware-layout/ui-tests/grid.spec.ts:1333, a drag's selection in a cell then Esc: the toolbar's bar
     shown by it takes the first Esc now, decision 21; the scenario presses Esc twice), 5 flaky (01:35 to 02:54: three
     the network changing under the run, silverware-table/ui-tests/sheet/sheet-move.spec.ts:159 SilverBullet's own
     "Plug index not found … mq.getQueueStats", silverware-toolbar/ui-tests/touch.spec.ts:292 a tap's caret not seen in
     time, as unit 4's touch.spec.ts:309: noted for unit 9); then grid.spec.ts:1333 and touch.spec.ts:292
     `--repeat-each 10`: 19 passed, touch.spec.ts:292 flaky once more (its first tap's caret, before any toolbar's
     overlay opens) (02:54 to 02:56). The commit 1f79966b also carries the core's `oneOpen` (decision 22) and
     Silverware Table's controller leaving keys in an overlay of the stack to it, beyond its subject's toolbar scope.
     Its review's fixes (2026-12-03): the bar's Esc taken alone only in a field (a grid's cell, a peek's content, a
     field in a dialog), the page's own editor getting it as before (decision 21 updated); Turn into's list gives no
     focus back (`returnFocus: null`: a tap beside on a phone no longer focuses the text, raising the keyboard); a
     finger's scroll beside the popup, panel or list leaves them open, a tap closing them, a mouse's press as it begins
     (the stack's `besideOnRelease: "touch"`, decision 24 updated); a core menu opened from inside a `oneOpen` overlay
     leaves it open (`stack.closeOneOpen(anchor)`, an opener in it kept by `open` too); an Esc ending a composition
     left alone by the toolbar; Silverware Table leaves an Esc an overlay took (`defaultPrevented`); the stack's comment
     names no plugin. Unit tests (src/ui/stack.test.ts: a finger's press closing at its click, a scroll nothing, a
     mouse's at once; src/ui/menu.test.tsx: a menu opened from inside a `oneOpen` popup). Scenarios: the toolbar's
     stacking.spec.ts' Esc in the page's text now hides the bar and goes on to the editor (an Esc counted
     reaching its content; SilverBullet's keymap collapses no selection, as first asserted); silverware-toolbar/ui-tests/touch.spec.ts, the popup kept by a finger's scroll beside and closed by a tap
     (failing without the fix, at the scroll). Commits: 244fad54 (core), 7fc42018 (table), 7316bb49 (toolbar; its
     new Esc scenario failed `tsc` on an event's type, fixed by the next commit, a test's alone). Runs (CET,
     2026-12-03): `test:ui` of silverware-toolbar, -table, -database, -layout 304 passed (03:11 to 03:20); `test:ui:sb`
     of silverware-toolbar, cross-plugin, silverware-layout, -database, -table 790 passed, 34 skipped, 1 failed (the
     Esc scenario's collapsed selection: SilverBullet's keymap collapses none, so it now counts the Esc reaching the
     editor), 5 flaky (03:11 to 04:27: SilverBullet's "mq.getQueueStats" and "flashNotification" errors, a peek's
     Esc not closing it in database.spec.ts:1091, touch.spec.ts:288 a tap's caret); the new and changed scenarios
     `--repeat-each 10`: the new touch one first on the playground 10 passed (03:07 to 03:08; without the fix it
     failed at the scroll), `test:ui` 40 passed (04:30 to 04:32), `test:ui:sb` with database.spec.ts:1091 46 passed,
     4 flaky (04:27 to 04:34: SilverBullet's "mq.getQueueStats" twice, touch.spec.ts:221's first tap's caret,
     database.spec.ts:1091 once: its peek, color palette and Esc reach none of this unit's changes, no overlay of the
     stack and no toolbar bar being open: noted for unit 9). The suites whole: `test:ui:sb` 1018 passed, 34 skipped,
     1 flaky (04:35 to 05:53: Silverware Chart's baselines/chart.spec.ts:59, SilverBullet's "Cannot read properties of
     undefined (reading 'flashNotification')"); `test:ui` 342 passed (05:57 to 06:01). `npm run verify` of each
     commit's tree in a worktree: core's and table's 3604 passed; under the load of a run of `test:ui:sb` beside it,
     silverware-table/src/host/silverbullet/modules/history.test.ts ("keeps the editor's cursor out of the table when
     a row is added at its end") failed once each, passing alone and unloaded: a race under load older than this unit,
     noted for unit 9.
     Its re-review's fixes (2026-12-03): a pen's press beside closes as it begins, as a mouse's (it selects by a drag),
     `"touch"` a finger's alone; the popup or panel closed by a press beside shows the toolbar by the selection as it
     is then, and a selection told while the popup is open with the focus out of it (a long press's) closes it
     (decision 24); the claims that SilverBullet's editor collapses a selection by Esc made true (decision 21: its own
     keymaps, Vim's); silverware-core/CLAUDE.md tells `besideOnRelease: "touch"`; the composition checks that tested
     `keyCode` 229 too (the core's stack and menu, shared/menu.ts, the toolbar's) made one, shared/keys.ts'
     `composing` (2d124116's "one composition check" means these alone; the older checks of `isComposing` alone are
     logged in *Own ways found*). 7316bb49's `tsc`
     failure stays (the coordinator's call: no history rewritten). Unit tests (src/ui/stack.test.ts: a pen's press, a
     finger's up with no click left to the next press); a touch scenario (the popup closed by a selection made with no
     tap, the toolbar by it; made by the editor's own selection: Chrome's emulation makes no long press's). Runs (CET,
     2026-12-03): the new touch scenarios `--repeat-each 10` on the playground 20 passed (06:09); `test:ui` of
     silverware-toolbar, -layout, -database 95 passed (06:11 to 06:14); `test:ui:sb` of silverware-toolbar,
     cross-plugin, silverware-layout, -database 495 passed, 32 skipped, none failed or flaky (06:11 to 06:46); the new
     and changed scenarios `--repeat-each 10` (the touch ones, the Esc in the page's text, the table's menu closed by
     the popup's command): `test:ui:sb` 40 passed (06:46 to 06:48), `test:ui` of the Esc one 10 passed (06:48). The
     full suites not run again: the core's stack changed by the pen alone. Commits: the core's and shared/ (every
     bundle taking shared/menu.ts or keys.ts built anew; `verify` of its tree in a worktree 3604 passed), the
     toolbar's, this.
     Its third review's fixes (2026-12-03): the selection made while the popup or a panel is open compared by where it
     is in the text, the panel closed alike (decision 24); the older composition checks logged in *Own ways found*;
     shared/keys.ts' header; a blank line doubled in stack.ts. A unit test (src/core/controller.test.ts: the text
     drawn anew under the same selection keeps the popup, another place selected closes it; with the DOM's range it
     closed on the redraw); the touch scenario takes the emoji panel too. Runs (CET, 2026-12-03): `test:ui` of
     silverware-toolbar 82 passed (06:58 to 07:00), the touch scenario `--repeat-each 10` 10 passed (07:00);
     `test:ui:sb` of silverware-toolbar and cross-plugin 121 passed, none failed or flaky (06:58 to 07:06); the touch
     scenarios and the table's menu closed by the popup's command `--repeat-each 10` 30 passed (07:06 to 07:08).
     Its fourth review's nits (2026-12-03): the popup keeps the context it was opened for (set by `showActions`, none
     kept where the toolbar shows by no selection), so a stale one closes nothing; `selected()` reads the context once;
     unit tests of a panel (kept as the text is drawn anew, closed by another place), of the popup opened by its command
     with no toolbar shown, and of the same place selected in another field (closed). Runs (CET, 2026-12-03):
     `test:ui:sb` of silverware-toolbar and cross-plugin 121 passed (07:16 to 07:23); `test:ui` of silverware-toolbar
     82 passed (07:23 to 07:24).
     **For the user at the end** (library pages, user-visible text, not changed): Silverware Toolbar's page (its
     *Every action* item, after "a second **Esc** hides the toolbar") could add: "In a grid's cell or a database's
     peek, the toolbar shown by a selection takes the first **Esc** alone: a second leaves the cell or closes the
     peek." Silverware Layout's page (its *Edit a cell where it is* item, after "or press Esc (or Ctrl+Enter), and it is
     saved") could add: "(with text selected and Silverware Toolbar's bar shown by it, the first Esc hides the bar, a
     second leaves the cell)".
  6. **Side panels onto the core's**: Silverware Assets' file panel by `overlays.openSidePanel` (`overWindow: true`,
     `widthKey` its `silverware.assets.peekWidth`, the frame the core's: its own, so its baselines hold; its body's font
     with shared/sidepanel.css, *Known*), its style page taking shared/sidepanel.css. Then, **one commit of its own,
     so it can be reverted** (the user, 2026-12-02): **the side panels' frames merged**, the database's peek onto
     `openSidePanel` (`closesBeside`, its width's own key, over the window), its frame the core's (a look change: its
     baselines rewritten in a commit of their own after it, each change explained).
     Done (2026-12-03): Silverware Assets' side panel by `overlays.openSidePanel` (builtin/panels.ts: `swa-side-panel`,
     `widthKey` `silverware.assets.peekWidth`, `overWindow`, its head and body the content; its own grip, placing,
     width, Esc and marks gone), the enlarged view laid in the stack too (`overlays.open`, a `dialog`, Esc anywhere,
     its backdrop's click its own: decision 26); `builtin/` may take the core's overlays alone (decision 25, its
     isolation test). A document's reader (shared/docreader.ts, Assets DOCX's and XLSX's) lets Esc go on, so the side
     panel or the enlarged view it lies in closes (decision 27; it stopped every key, which the stack's element never
     heard: docx.spec.ts:92 and xlsx.spec.ts:128 failed). Assets' style page takes shared/sidepanel.css in place of its
     frame's rules (scripts/sharedstyles.mjs), the template giving the frame the interface's font: the *Known* entry
     of the body's serif font passed, its `test.fail` and entry taken off. Then the core's side panel given what the
     peek needs, generic (decision 28): `labelledBy`, `widthKept` (a `KeptWidth`, in place of `widthKey`), `escape`,
     `closesBeside` as a function, `returnFocus`; unit tests (src/ui/sidepanel.test.tsx). Then **the frames merged**,
     one commit (63b552c4, nothing else in it): the peek (modules/peek/panel.ts) on `overlays.openSidePanel`
     (`swd-peek`, its content in `.swd-peek-scroll`, decision 29; its width the module's setting by `widthKept`; its
     own Esc, press beside and focus back by `escape`, `closesBeside` and `returnFocus: null`; its own placing, grip,
     keys' stop, Esc and marks gone), its style page taking shared/sidepanel.css (registered for `swd-peek`; the
     scrollbar's `__scrolls__` now `.swd-peek-scroll`), the template's phone rule (no edge, no grip; decision 30),
     `.swd-peek-whole`'s rules now the phone's media query; marked `!` (a theme's `.swd-peek-whole` and `.swd-peek`'s
     scrolling gone). Tests changed by it: peek.test.ts (the width after a double click its style page's, ← from the
     panel's width, the place's max width, the focus on `.swd-peek-scroll`, the stack's peeks closed after each
     test), database.spec.ts (the default width `min(600, area)`, no longer 80% of it; the low window's scroll on
     `.swd-peek-scroll`), files.spec.ts (the thin scrollbar on `.swd-peek-scroll`). **Baselines** (each rewritten in
     a commit of its own after its code's): (1) 84d6bf68, Assets' side panel: on a desktop and a phone the frame's
     font the interface's (Inter, was Times New Roman: the *Known* entry) for the panel, its grip and its body
     (`sidePanel-desktop-dark/-light`, `sidePanel-phone-dark/-light`); on a phone the panel over the whole window (top
     0, 839 px high, was from SilverBullet's bar at 56, 783 high; its body 796, was 740) and its inline `width` the
     window's (`sidePanel-phone-dom`): step 6's decision 17. (2) 2f01e946, the merge: Assets' panel on a phone no
     edge (`border-left` 0, was 1 px), no shadow, its grip hidden (`sidePanel-phone-dark/-light`, so 412 px of
     content, was 413); the peek's DOM (`peek-desktop-dom`, `peek-phone-dom`): no `aria-modal`, no `data-item`
     nor `tabindex` on the frame (now on `.swd-peek-scroll`, which holds what the frame held), the core's inline
     `bottom`, `height`, `max-width`, `right`, `top`, `width`, no `swd-peek-whole` on a phone; its look on a desktop
     (`peek-desktop-dark/-light`): the frame no longer scrolls or pads (its `overflow`, `padding`, `gap` now
     `.swd-peek-scroll`'s), the template's shadow (-6 px, was -8), what it shows 10 px lower (147 to 157 for the
     properties: the grip in the flow had pulled it up by its negative margins, the panel's 10 px top padding now
     shows; the content's field 476 px high, was 486); on a phone (`peek-phone-dark/-light`) the peek over the whole
     window (top 0, 839 px, was 56 and 783: decision 30), so the pointer left where the item was pressed lies over
     + Add a property, not the name (their hover's colors swapped), and the icon's and color's popovers opened from it
     56 px higher (`iconPopover-phone-*`, `colorPopover-phone-*`, 145 to 89). The merge (63b552c4) and its baselines
     (2f01e946) change Silverware Assets' side panel on a phone too (the template's phone rule: no edge, no shadow, no
     grip), not the peek's alone. What else changes (its review): a press on the page no longer closes the peek while
     another overlay lies over it (Silverware Assets' side panel, a menu): the stack tells only the top one of a press
     beside it, where the peek's own listener of the document heard every press. Checked: database.spec.ts:1091 (Esc
     after the color palette closing the peek, was in *Open for unit 9*) passed 10 of 10 (08:58 to 09:00 CET): the
     peek's Esc is the stack's now, from anywhere (where the focus lies after the palette, at nothing, the peek's element
     never heard it), so it is taken off that list (its review); the toolbar over the peek (cross-plugin stacking.spec.ts:115, Esc hides
     the bar, the next closes the peek; :132, a press on the toolbar with the focus in the peek's content leaves it
     open: the stack's companion rule keeps it from the peek's `closesBeside`, its own `NOT_BESIDE` still kept for
     unit 8) 10 of 10 each; Assets' and Database's touch scenarios in the runs below. Runs (CET, 2026-12-03):
     `test:ui:sb` of silverware-assets (with -pdf, -docx, -xlsx) and cross-plugin after the panel's code: 126 passed,
     4 failed (the phone's two baselines, decision 17; docx.spec.ts:92 and xlsx.spec.ts:128, Esc stopped by the reader:
     fixed) (07:36 to 07:43); after its style: 126 passed, 4 failed (its baselines, the font) (07:48 to 07:55); its
     baselines rewritten 21 passed (07:58 to 07:59); after the merge, of silverware-database, cross-plugin,
     silverware-toolbar, silverware-editor, silverware-assets: 458 passed, 30 skipped, 11 failed (10 baselines, as
     above; database.spec.ts:1404 scrolling the frame, fixed in the merge's commit, then 3 of 3), 1 flaky (touch.spec.ts:40,
     the network changed under the run) (08:07 to 08:42); the baselines of Database and Assets rewritten 152 passed,
     1 flaky (08:45 to 08:58); the repeats above. The suites whole: `test:ui` 343 passed, none failed or flaky (09:00 to
     09:09); `test:ui:sb` 1017 passed, 34 skipped, none failed, 3 flaky, each the network changing under the run
     (Database's baselines/dialogs.spec.ts:198 the view menu in the dark theme on a desktop, Table's widths.spec.ts:37,
     Toolbar's toolbar.spec.ts:219) (09:00 to 10:10).
     Its review's fixes (2026-12-03): an Esc from anywhere (a side panel's, a menu's) is left first to a field of ours
     outside the stack where the focus is (a table's cell edited, a grid's cell's field, a lifted editor: an editable
     element in no overlay, not the host's page's editor, which the binding tells by its surfaces' side), the top one
     closed by it only where that field leaves it (as it reaches the window); before, the stack took it at the window's
     capture, the cell's editing never ended (decision 31 updated). A shortcut of SilverBullet's pressed in any overlay
     is said to do nothing there, by the stack (the binding's `keyKept`, shared/silverbullet/keptkeys.ts of the host's
     commands), told once whichever surface tells it (a mark on the event): Silverware Assets' side panel and enlarged
     view, which kept every key silently, the peek's whole frame (its grip too), every dialog and menu (decision 32).
     The core's side panel holds a width read under 320 px at 320 (it dropped it), and keeps the width shown as a drag
     or a key ends (not one past the area's room, which holds the panel narrower); its `returnFocus: null` unit test
     now proves the focus is not sent back. Scenarios: cross-plugin stacking.spec.ts (Assets' side panel open, a
     table's cell edited, then a grid's cell: Esc ends the editing, the panel kept, the next Esc closes it; both failed
     without the fix), Silverware Assets' and Database's stacking.spec.ts (Ctrl+K in the side panel, the file enlarged,
     on the peek's grip: said so). Commits: 8425b615 (the width), 4fc69cbb (the Esc), ae740c6e (the keys kept),
     3d364efe (the width kept as computed: the box's width counted its 1 px edge, so a panel reopened was 1 px wider each
     time, assets.spec.ts:933; it also carries silverware-core/CLAUDE.md's lines of the Esc and the keys kept),
     9640e780 (the toolbar's playground tells the stack its page's editor as the binding does, `silverBulletPage` of
     `silverware-core/testing`: there CodeMirror's own Esc collapsed the selection under Turn into's list); none touches
     the sources 63b552c4 changed, so it still reverts alone, its bundle rebuilt by `npm run build` to resolve the
     conflict in silverware-database/silverware-database.js (ae740c6e and later rebuilt it); the peek's own `keyKept` on
     `.swd-peek-scroll` stays, told once. 3d364efe also carries silverware-core/CLAUDE.md's lines belonging to 4fc69cbb
     and ae740c6e (history not rewritten, the coordinator's decision).
     Runs (CET, 2026-12-03): the new scenarios `--repeat-each 10` 40 passed (10:29 to 10:31); the suites whole after
     the Esc and the keys: `test:ui` 342 passed, 1 failed (the toolbar's stacking.spec.ts:35 on the playground, fixed by
     9640e780) (10:32 to 10:36), `test:ui:sb` 1023 passed, 34 skipped, 1 failed (assets.spec.ts:933, fixed by 3d364efe),
     none flaky (10:36 to 11:41); after the fixes: assets.spec.ts:933 `--repeat-each 5` 5 passed, `test:ui` of
     silverware-toolbar 82 passed (11:43 to 11:44), `test:ui` whole 343 passed (11:49 to 11:53), the width scenarios of
     Database and Assets on SilverBullet 13 passed (11:53 to 11:54).
     Its re-review's fixes (2026-12-03): the Esc left to a field outside the stack took Esc from Turn into's list over a
     grid's cell (the list takes no focus: the cell's field kept it, and its keymap left the cell): an overlay the
     focused field opened (its first opener, through overlays opened from overlays, within that field; since its third
     review by that alone) takes Esc first (decision 31, its end), the field still edited; a key a browser's own text field does itself (a word
     moved over, undone, pasted) never told as a shortcut kept from SilverBullet (decision 33); Silverware Layout's
     playground tells the stack its page's editor too; the stack's words "a field of ours" made "a field outside the
     stack (ours or not)" (decision 31). Unit tests (src/ui/stack.test.ts: a list opened from the focused field, one
     keeping it, one opened elsewhere; shared/silverbullet/keptkeys.test.ts: the text field's keys, each a command too).
     A scenario (cross-plugin stacking.spec.ts: Turn into's list over a grid's cell, Esc closes the list alone, the next
     hides the bar, the next leaves the cell; it failed without the fix). The toolbar's popup over a grid's cell takes
     the focus into its search, so its Esc is the overlay's own: no scenario of the focus back in the text with it open
     (a press there closes it). Commits: b2f3ce4c (the Esc), 5c77feca (the text field's keys; its tree failed `verify`'s
     shared/modulestate.test.ts on three module-level sets, fixed by b2139951, lists), 2b618b0f (the layout playground),
     00eab287 (an overlay is the field's only where opened from within the field: first also where the field lay in its
     opener, so a side panel opened from the page's editor counted as a table's or a grid's cell's own and took their Esc,
     the two scenarios of its review failing). Runs (CET, 2026-12-03): the list's scenario `--repeat-each 10` 10 passed
     (12:12 to 12:14); `test:ui` whole 343 passed (12:12 to 12:20); `test:ui:sb` of silverware-core, cross-plugin,
     -toolbar, -layout, -database, -assets 602 passed, 32 skipped, 2 failed (the side panel's two Esc scenarios: fixed by
     00eab287), 1 flaky (database.spec.ts:261, the network changed under the run) (12:14 to 12:57); after 00eab287 the
     three Esc scenarios `--repeat-each 10` 30 passed (12:59 to 13:01), the same folders 605 passed, 32 skipped, none
     failed or flaky (13:01 to 13:40), `test:ui` whole 343 passed (13:40 to 13:44); `verify` 3617 passed.
     Its third review's fixes (2026-12-03), ac7339b6: what an overlay keeps no longer makes it the focused field's
     (decision 31, its end); a text field's keys by the platform's and a letter by its key code, Ctrl+Insert and
     Shift+Insert off a Mac (decision 33); one predicate of a browser's own text field (shared/keys.ts `isTextField`, the
     stack's and keptkeys.ts'); the stack's comment on an overlay opened with no opener of its own; unit tests (a menu's
     shape, its anchor holding the field, opener and kept; the text keys on a Mac and off it, a non-Latin layout, a box
     ticked and an editable element still told). Runs (CET, 2026-12-03): `verify` 3619 passed; the three Esc scenarios
     `--repeat-each 10` 30 passed (13:51 to 13:55); `test:ui:sb` of silverware-core, cross-plugin, -toolbar, -layout,
     -database, -assets 605 passed, 32 skipped, none failed or flaky (13:55 to 14:36); `test:ui` whole 343 passed (13:51
     to 13:59).
     Its fourth review's fixes (2026-12-03): a1d8f3e8, an overlay opened at a companion of an editor or from its field's
     editor's host is the focused field's (decision 31, its end; a unit test with a field in a shadow root, which failed
     without it; a case pinning that an overlay opened elsewhere keeping what holds the field is not); a scenario
     (silverware-assets/ui-tests/assets.spec.ts: an image's handle menu in a grid's cell edited, Esc closes the menu
     alone, the next leaves the cell; it passes without the fix too, the menu taking the focus as it opens). 0e58a8bf,
     the text field's keys (decision 33, its fourth review's lines; Shift+Insert, named by the third review's fixes, was
     never looked up, a key with no Ctrl, Alt or Cmd: dropped). Runs (CET, 2026-12-03): `verify` 3620 passed; the
     scenario `--repeat-each 10` 10 passed (14:48 to 14:49); `test:ui:sb` of silverware-core, cross-plugin, -toolbar,
     -layout, -database, -assets 606 passed, 32 skipped, none failed or flaky (14:49 to 15:32); `test:ui` whole 343
     passed (14:48 to 14:55).
     Its fifth review's fixes (2026-12-03): 64f770fb, a Mac's dead key, Ctrl+O and Ctrl+V and the Emacs keys selecting
     with Shift taken as a text field's keys (decision 33; the test's Option key a `Dead` as browsers send it); 0e27167d,
     the handle menu's scenario waits once for Silverware Editor's CodeMirror (`editorLoaded`, scripts/ui-test-helpers.ts,
     re-exported by Assets' helpers) where it copied a retry loop of its own, the cell's field focused after the first
     Esc; the stack's comment and silverware-core/CLAUDE.md say the companion rule is any editor's companion (decision
     31). Runs (CET, 2026-12-03): `verify` 3620 passed; the scenario `--repeat-each 10` 10 passed (15:39 to 15:40);
     `test:ui:sb` of silverware-assets and -layout 225 passed, 2 skipped, none failed or flaky (15:44 to 16:01);
     `test:ui` whole 343 passed (15:44 to 15:52).
     Its sixth review's fixes (2026-12-03): `editorLoaded` says it is SilverBullet's alone and fails at once on the
     playground; keptkeys.test.ts holds a Mac's Ctrl+O and Ctrl+V not told and Ctrl+Shift+K told; decision 33 names
     Ctrl+Shift+V on a Mac left out, unverified; the list of older retry loops completed by grep. Runs (CET,
     2026-12-03): `verify` 3620 passed; the handle menu's scenario `--repeat-each 10` 10 passed (16:08).
  7. **What floats onto the core's**: Silverware Database's views/float.ts (`liftOut`, `floatPanel`) and
     core/placemenu.ts' lifting by `overlays.liftOut` and `overlays.float` (its `LOOK` and `swd-lifted` given, decision
     18); views/float.ts goes where nothing is left of it.
     Done (2026-12-03): core/placemenu.ts lifted nothing since unit 4 (its menus `overlays.menu`, `takes` the place's
     values), so what was left were the editors' panels (views/editors.ts' five `floatPanel` calls: the names offered
     under a field, a choice's, a link's, a document's and the files' panels over their cell). views/float.ts keeps the
     database's part alone (decision 34): `floatPanel` hands each to `overlays.float` with `look: PLACE_LOOK`, the
     font, `className: "swd-lifted"` (`LIFTED_CLASS`, which placemenu.ts' `classes` now reads too), `floatedClass:
     "swd-floated"` and a hidden `.swd-float-home` mark made only out of a `.swd-place` (`FLOAT_HOME_SELECTOR`, the table
     view's); its own `liftOut`, placing, following and mark handling gone (some 140 lines). Unit tests moved with what
     they test: views/float.test.ts keeps the database's wiring (in a place: in the body, both classes, the place's
     values, the mark, gone with the cell drawn anew; in the peek: no mark, not lifted), the placing cases are the core's
     (src/ui/float.test.tsx, which takes the one it lacked: no room on either side, cut to the larger). The core's
     float.ts' header, silverware-database/CLAUDE.md and docs/silverware-core.md (*Floating*) made true. No test changed
     or added but those unit tests; no baseline changed (the DOM and look the same: the core's `liftOut` writes a
     z-index only over an overlay of the stack, none of the places is in one). Runs (CET, 2026-12-03): `verify` 3616
     passed; `test:ui:sb` of silverware-database, cross-plugin and silverware-core 277 passed (8 of them known
     `test.fail`), 30 skipped, none failed or flaky (16:15 to 16:36). The playground runs none of the database's UI
     tests.
     Its review's fixes (2026-12-03): the core's float.test.tsx takes back what the database's test had that it lacked
     (the panel back in its cell unlifted as the place leaves the page, into the body again lifted as the place comes
     back and is laid out; the `over` case's left, bottom and max height; the mirror of the cut case, the room over the
     anchor the larger); the core's float.ts' header says its inline z-index over an overlay takes the place of a
     higher layer of its class (decision 34). No runtime code changed: `verify` alone.
  8. **What is left of the plugins' own ways**: the companions (Silverware Assets' insert and Rename dialogs,
     Silverware Database's peek and files editor, the core's menu's own) go where an overlay opened from the field
     is the field's (rule (d)), `surfaces.markCompanion` where one stays; `NOT_BESIDE` keeps the host's own elements
     alone; *Own ways found*'s rows of step 7 closed; every CLAUDE.md naming what went (the root's shared/ section,
     silverware-core/CLAUDE.md's "until step 7", each plugin's) made true.
     Done (2026-12-03): what a field opens is its by its opener (rule (d)), a companion only what acts on a field without
     being opened from it (Silverware Toolbar's bar, popup and panel, Silverware Layout's handle's box, by
     `surfaces.markCompanion`): decision 35. The core (b3b5615e): its menu's own companion mark gone (its anchor its
     opener), `DialogOptions.opener`, `overlays.openedFrom(node, element)` (decision 36), the comments "until step 7"
     made true (the menu over a table or a database in full screen). Silverware Database (f94ed0b7): the files' popup
     kept by what it opened through `openedFrom`, not the dialog's mark; a file's menu its own element laid in the stack
     (decision 37). (d0977d2c): the peek's `NOT_BESIDE` and `ModuleHost.overPage` gone, the stack's rule alone (decision
     38); `ModuleHost.editorArea`, `onEditorAreaChanged`, `editorAreaHost` gone (decision 39). Silverware Assets
     (33f2363a): the insert and Rename dialogs marked no more, Rename the field's by what had the focus, the insert
     dialog by the field's element; api.spec.ts' assertion of the mark taken off (planned by this unit). (4a4526dc):
     shared/sidepanel.ts' `markSidePanel` gone. (6323936b): the older `isComposing`-only checks `composing`
     (keptkeys.ts, Assets' insert and Rename dialogs, Icons' picker, Table's cell editor, selection and Excel name).
     (5169a008): the peek's own `keyKept` and `ModuleHost.keyKept` gone, the stack telling it (decision 39). A revert
     of the frames' merge (63b552c4) now takes d0977d2c, 4a4526dc and 5169a008 back first. Decision 40: a grid cell's
     grip's menu left as it is. *Own ways found*'s rows of step 7 closed. CLAUDE.md made true: the root's (sidepanel.ts,
     keptkeys.ts), silverware-core's (surfaces, menus, dialogs, `openedFrom`), Assets', Database's, Editor's; docs
     (silverware-core.md, silverware-assets*.md, silverware-database*.md). Unit tests: the stack's `openedFrom`, a
     dialog's `opener`, a menu from a shadow root unmarked (its origin its anchor), the files' popup kept by the dialog
     it opened (it fails without `openedFrom`), a file's menu on the stack (Esc, a press beside, drawn anew).
     Scenarios (ebce2ee6): silverware-assets/ui-tests/assets.spec.ts (Rename… of an image in a grid's cell edited: the
     cell kept while the dialog shows, its title written there), silverware-database/ui-tests/stacking.spec.ts (a file's
     menu in the peek's files' popup: on top, Esc closes it alone, its ⋯ focused, a press beside it closes it alone, then
     the popup, then the peek). No baseline changed. The stack's Esc rule (decisions 31 to 33) reads a companion only on
     an overlay's first opener, outside the stack: none of the marks removed counted there. Runs (CET, 2026-12-03):
     `verify` 3619 passed on each commit's tree; `test:ui` whole 343 passed (17:17 to 17:25); `test:ui:sb` whole 1026
     passed, 34 skipped, none failed or flaky (17:17 to 18:25; the known `test.fail` among them); the two new scenarios
     `--repeat-each 10` 20 passed (18:25 to 18:27). The new scenarios came after the whole runs, alone. b3b5615e's subject lacks an "is" ("a menu from a field its by its anchor"): history not rewritten.
     Its review's fixes (2026-12-03), 5fa15c1a: an overlay its owner closes as the focus leaves for somewhere gives no
     focus back (a file's menu left by Tab past Remove came back to its ⋯; decision 41); a companion is apart for a sheet
     (decision 38 revised); silverware-core/src/host/silverbullet/overlays.ts' header says `overPage` went in this unit.
     Scenarios: silverware-database/ui-tests/stacking.spec.ts (Tab past Remove: failed before the fix), cross-plugin
     stacking.spec.ts (the docked toolbar stands back while the peek shows, back once it closes). Recorded: `insertFiles`'
     opener (for the user), the Android check of `composing` (*Open for unit 9*). Runs (CET, 2026-12-03): `verify` 3620
     passed; the new and changed scenarios `--repeat-each 10`: the docked toolbar's 10 passed (18:39 to 18:40), the
     file's menu's two 20 passed (18:41 to 18:43); `test:ui:sb` of silverware-core, cross-plugin, -database, -assets,
     -toolbar 500 passed, 30 skipped, none failed or flaky (18:46 to 19:23); `test:ui` whole 343 passed (18:46 to 18:53).
  9. **The suites whole**: `test:ui:sb` (3 workers), `test:ui` (6 workers) (`test:ui:sb:edge` no more: the user's
     decision (2026-12-04): the edge suite left to CI, not run in this work); the rendering
     baselines hold or changed by a recorded decision; *Known* entries that passed taken off. Then checkpoint B.
     Done (2026-12-04): the suites whole green, no baseline changed, no *Known* entry passed; the races of *Open for
     unit 9* run again and two fixed, one unit test's race fixed; checkpoint B reached.
     The whole runs (CET): `test:ui:sb` 1030 passed, 34 skipped, none failed or flaky (2026-12-03, 19:30 to 20:38) and,
     after the fixes below, 1030 passed, 34 skipped, none failed or flaky (2026-12-04, 07:39 to 08:40); `test:ui` 343
     passed, none flaky (2026-12-03, 19:30 to 19:38; again 2026-12-04, 06:56 to 07:04); `verify` 3620 passed on each
     commit's tree. `test:ui:sb:edge`: begun after the fixes (2026-12-04, 06:56), 394 of 1064 passed, none failed, then
     stopped at 07:39 by the user's decision (the edge suite left to CI); the run of 2026-12-03 evening was cut by an
     outage. Every rendering baseline held. Every `test.fail` still failed as marked (none "unexpectedly passed"), so no
     mark was taken off; five of them were expected of steps 6 and 7 and are now expected of steps 9, 10 and K
     (decision 42, e6ccf3a1, the entries in step S's *Known* with their marks).
     *Open for unit 9*, each `--repeat-each 10` on `test:ui:sb` (2026-12-03, CET): Table's touch.spec.ts:173, its
     autofill.spec.ts:16 and sheet/sheet-move.spec.ts:159, Database's database.spec.ts:419, Layout's grid.spec.ts:350
     all passed (20:38 to 20:45), with database.spec.ts:261 and files.spec.ts:286 each flaky once (below); Database's
     baselines/dialogs.spec.ts deleteDatabase (its four parts) 40 passed (21:02 to 21:05); Toolbar's touch.spec.ts whole
     (its :221, :288, :292, :309 among it) 210 passed (21:05 to 21:17); Chart's baselines/chart.spec.ts 100 passed
     (21:19 to 21:25). Those passing 10 of 10 showed nothing to fix: the network changing under a run (the machine's,
     scripts/silverbullet.mjs) and SilverBullet's own "mq.getQueueStats" error stay what they were.
     - silverware-database/ui-tests/files.spec.ts:286 (95ced52e): its trace showed the place saying `No database
       "files"` through the test's wait: Database's helper loaded the page again while SilverBullet's first index (165
       files) still ran, and SilverBullet requeued the messages left unanswered some 11 s later, its index busy
       meanwhile, so the database's root was not read in time. The helper now waits for the first index complete
       (`loaded`) before it loads the page again. Every test of Database's goes through it (the whole run above).
     - silverware-database/ui-tests/database.spec.ts:261, "the closing fence" (95ced52e): measured in the page (a probe
       of the press's target and the lines' boxes, not committed), SilverBullet 3.0 draws the hidden closing fence with
       no height at the widget's line's bottom (widget's line 125 to 262 px, fence 262 to 262, the next line from 262):
       the press at the fence's middle is the edge of two lines, which the browser's hit test gave the next one in about
       1 of 15 runs, its caret by the block, the markdown shown. Pressed now on the widget's line's last row where the
       fence has no height (as tall, its middle as before). The step thus presses the widget's own line, near the
       widget's margin's step: a fence of no height cannot be pressed.
     After both: 40 passed (`--repeat-each 20`, 20:58 to 21:02).
     - silverware-table/src/host/silverbullet/modules/history.test.ts (599444eb, f7caeccd after its review): six runs of
       the file at once failed 1 in 18 (the text written, the cursor still in the table): the store moves the cursor as
       the page writer's `apply` resolves, after the text is written. The two cases now wait (`vi.waitFor`) for the
       text and the cursor's exact place, the cursor put at the page's start before each case (the review: the first
       case's place held before the move, and a case could see the one before's cursor). 36 runs six at once and
       `verify` passed after.
     Reviewed by a fresh agent (the three test commits): its one finding, the first case's wait, fixed in f7caeccd.
     No lock candidate: none of these rests on a machine's timing threshold. For the user (not code): the phone check of
     `composing` (*Open for unit 9*: on an Android keyboard sending keyCode 229 for every key, Table's cell editor's Enter,
     Tab and Esc, its selection's typing, the Excel name's Enter and Assets' dialogs' Enter still working), which needs
     a real phone; SilverBullet's "mq.getQueueStats" error for scripts/silverbullet-noise.ts (as unit 4 left it); older
     waits of their own met on the way and not touched (out of this unit): `selectByTouch`'s `waitForTimeout(250)`
     (silverware-toolbar/ui-tests/touch.spec.ts) and the grids' retried loads with `waitForTimeout(700)`
     (silverware-assets, -editor and -layout ui-tests/helpers.ts), beside the `toPass` loops already listed below.
     Done (2026-12-04, *Before step 8: the retry loops replaced*), and the "mq.getQueueStats" error added to the noise.
- **Decided by Claude, to confirm (2026-12-02)**, as the units were done:
  1. Where `applyLayers` goes (unit 1). Weighed: (a) kept in shared/layers.ts, no plugin calling it; (b) moved into
     the core's stack, its one caller, shared/layers.ts keeping the scale and the variables' names. **(b)**: shared/ is
     bundled into each plugin, so a function there invites a plugin's call again (and a second writer of the root's
     style); the core alone writes them, as with the room and the zoom (`page.setRoom`), and the unit's watchmark.ts
     moved alike.
  2. What Silverware Toolbar reads to stand back (unit 1). Weighed: (a) the core's signal everywhere, told and read
     bare (`overlays.overWindow.peek()`); (b) the signal for being told, a query of the document for the bare read, as
     `overWindowShown` did. **(a)**: one truth for both, and the plan's "watchers go" leaves no reader of the document
     in the plugin; its cost: as the last mark goes, the toolbar stands back up to the signal's end (some 100 ms)
     before it shows, where it showed at once before (and a mark drawn anew, gone a moment, no longer shows it
     between). The UI tests (toolbar on SilverBullet and the playground, cross-plugin) pass unchanged; no scenario pins
     the moment itself (found by the review: a scenario to add if the user keeps (a)).
  3. How a plugin's unit test checks its own mark (unit 1: Table's full screen, Assets' side panel). Weighed: (a) a
     query of the attribute in the test; (b) the core's signal, awaited past its end. **(a)**: the test is of what
     the plugin marks, now; the signal's watcher is the core's test (src/ui/marks.test.ts), and waiting its end would
     slow each test by its moment.
  4. A style page drawing dialogs' frames by two bases (unit 2: Tags' `swg-dialog` and `swg-settings`; Table's
     `swt-dialog` and `swt-settings` next). Weighed: (a) an entry of scripts/sharedstyles.mjs per base, the second
     with a mark of its own (`mark: "shared-dialog-settings"`), each block beside its base's own rules; (b) an entry's
     `base` a list, one block holding the template written for each base in turn, at one place of the page; (c) the
     template's selectors widened to several bases (`:is(…)`), which `__base__-head` and the like cannot be. **(a)**:
     each part of the page keeps its frame with its own rules as today (the smaller diff, read in order), one mark per
     block as `withSharedBlock` reads them; a second entry left without a mark of its own would write over the first,
     so shared/menustyle.test.ts fails where two entries of a page share one.
  5. Silverware Layout's `ui/` (its settings dialog) importing Silverware Core, which its isolation test kept to the
     app, the widgets' layout and the host (the page's geometry asked of its host). Weighed: (a) `ui/` may import the
     core's overlays alone (the names src/api.ts exports from src/overlays.ts: host-free, one stack per window), the
     test checking each name imported; (b) the dialogs handed to the dialog by the app (`PageDialog` given a
     `Dialogs`), `ui/` importing nothing of the core. **(a)**: the overlays are a service of the window, not of a
     host; unit 3 brings the handle's and a grid cell's menus (ui/handle.ts, grid/ui) onto `overlays.menu` too, and
     (b) would thread each through the app; the page's geometry stays the host's to give.
  6. Silverware Assets' `ui/` and `decorate.ts` (its dialogs) importing Silverware Core, which its isolation test kept to
     the host and the entry. Weighed: (a) as decision 5, the core's overlays alone, the test reading each name imported
     (one helper for both plugins, scripts/coreoverlays.ts, in place of Layout's own copy); (b) the dialogs made by the
     binding and handed down (`AssetHost` given a `Dialogs`, `SettingsWindow` given one). **(a)**: the same rule as
     Layout's, unit 3 brings Assets' file menu and ⋯ (ui/moremenu.ts, decorate.ts) onto `overlays.menu` too, which (b)
     would thread through the host as well.
  7. Silverware Database's Properties' option palette (unit 2). Weighed: (a) an overlay of the stack opened on its
     element in its place under the option's row (`overlays.open`, `kind: "menu"`, `keeps` its button, `returnFocus` it,
     closed as the dialog is drawn anew and as it closes), its DOM as before; (b) a key handler of its own (Esc
     prevented), not on the stack: a way of its own, against the plan; (c) the palette moved into the body as a menu by
     `overlays.menu` or floating: its look and place changed, its baselines too. **(a)**. Its cost: a press elsewhere in
     the dialog now closes it (a press beside the top overlay), where it stayed open before until its button or a color
     was pressed; closed as that press ends (decision 8), so a press on another option's color opens that one's at once.
     Tab stays within the dialog while it is open (decision 8's rule of Tab). The stack's inline z-index on it (101)
     changes its baselines (unit 2's *Done*). Found by the unit's review: closed as the press began, the palette went
     from the flow under the press, what lay below it moved up and the click landed elsewhere (another option's color,
     ×, Add, the next property); and Tab left the dialog for the page (the dialog was not the stack's top).
  8. The stack's rules for an overlay laid in a flow (unit 2's review). Weighed, for the press: (a) an option of the
     stack's, `besideOnRelease`, the press beside handled as it ends (`pointerup` of the same pointer; `pointercancel`
     nothing), what it is on hit before the overlay goes; (b) the palette taken out of the flow (laid over the rows,
     floating by `overlays.float`), so its going moves nothing: its look changed (the rows no longer move down to make
     room), its baselines too, and the next overlay in a flow would meet the same press again; (c) the database's own
     handling (closing it at its click): a way of its own, the stack's rule bypassed. **(a)**: generic, the stack's,
     nothing of the look changed. A press beside one asking it does not close it if given up (a touch turned into a
     scroll), as a finger scrolling the dialog leaves it open. For Tab: (a) kept within the topmost overlay not set
     aside that asks (`tabWithin`), where the focus is in it, those over it asking nothing (a menu, the palette): one
     laid in a dialog leaves the dialog its Tab, one in the body over it is its own (the focus in it is not in the
     dialog), a dialog over another keeps its own; (b) only the top one, as before: any non-modal overlay over a dialog
     lets Tab out of the dialog. **(a)**. Unit tests (src/ui/stack.test.ts) and two scenarios
     (silverware-database/ui-tests/stacking.spec.ts: another option's color pressed once with a palette open, by the
     mouse's own down and up, which failed before; Tab and Shift+Tab wrapping at the dialog's edges with it open).
     Its re-review (2026-12-02) found more, so the press's end is now the click the press sends (a window's capture
     listener: the click's target hit while the overlay was there), not the `pointerup`: a tap's click is sent after
     the finger is up and hit again then, the overlay gone, so a tap on another option's color was lost (a touch
     scenario, `.tap()` on a Pixel 7, failed 10 of 10 before). For a click that never comes, weighed (third review):
     (a) a time after the `pointerup` (350 ms, as first done): untrue for a mouse's drag (it sends a click, to what
     holds both its ends) and a phone's click later than it loses the tap again; (b) a longer time: the same, later;
     (c) no time: closed at the `pointerup` only where the press sends no click (a button not the primary one), a touch
     given up (`pointercancel`) closing nothing, and a click that never comes leaving the overlay to the next press,
     which decides alone (beside it: followed in turn, closed at its own click; in it: nothing closes, never gone under
     it; nor does a press closing it go on to close the one under it). **(c)**. `beside(event)` gets the event the press
     is handled at (its pointerdown; the click or the pointerup ending it). One press followed at a time: any new press,
     a second finger's too, ends the following of the one before. Only the press's own click counts (fourth review): a
     click no press sent (`detail` 0: a key's, a form's default button's, a script's) leaves it waiting, a click
     landing in it is no press beside it, and a key typed ends the waiting (the overlay stays). Known limits, in
     stack.ts: a right press beside may get no pointerup (the host's context menu), the overlay then waiting for the
     next press; a press of chorded buttons ends at the last one's pointerup. An overlay the press opened over it
     meanwhile (a control opening its own on pointerdown) leaves it open under it, closed with that one: a limit
     written in stack.ts, none of today's callers meets it (the palette's colors open on their click, after it
     closed). A drag beginning beside it: weighed (a) the
     dialog closing the palette as an option's or a property's grip starts its drag, before the drag measures the rows
     (its own action: it knows its drags), against (b) a rule of the stack's, the overlay closed once the pointer moves
     past a threshold, which would close it after the drag measured the rows (the rows moved under a drag going on, the
     ghost holding it); **(a)**.
  9. How a menu's sections become entries (unit 3: Assets' file menu, Layout's handle's and grid's menus). Weighed:
     (a) a helper of shared/menu.ts, `menuSections(sections)`, a separator between each two (renderMenu already draws
     none at the ends nor between two), each caller making its items `menuItem` / `menuSegmented`; (b) each caller
     joining its sections itself (three copies of one line); (c) the core's menu taking sections (`PopupMenu`'s shape)
     besides entries: two shapes of one thing in the core's API, what step 6's decision 15 refused. **(a)**: the shared
     menu's own markup is where entries are made, one helper there; unit 4's callers (Chart, Database, Table) may take it.
  10. A grid menu's choice that keeps it open (Auto, its min width next), from a cell's *Grid…* (unit 3). Weighed: (a)
     the menu shown anew in place by the core's `Menu.show` once the choice is written (its focus kept in it); (b)
     closed and opened again, as shared/popupmenu.ts' caller did (the focus back to the grip, then into the new menu).
     **(a)**: the core's way for a caller showing its menu anew (`keepsOpen`'s contract), no close and open between;
     the handle's own menu still opens anew (`shownAnew`), since it finds its widget again first (drawn anew by what
     was written), which `show` would not.
  11. Where a menu gives the focus back on a phone (unit 3's review). The openers hold the press (`mousedown`,
     `touchend` prevented: a link not followed, the editor's cursor not moved), so the anchor never takes the focus
     and the stack's default gives it back to the page's editor, whose focus raises a phone's on-screen keyboard.
     Weighed: (a) the core's menu, on a coarse pointer, gives it back only to its anchor where that had it (a button
     pressed by a key) or to the field it was opened from, else to nothing; on a fine pointer the stack's rule as
     step 6's decision 16 chose (the editor's cursor kept); (b) on every pointer a menu whose anchor never had the focus
     gives it back to nothing (shared/popupmenu.ts' rule): a desktop's editor loses its cursor after each choice, and
     decision 16 is undone for every mouse; (c) `returnFocus` through `MenuOptions`, each plugin choosing: the same
     question answered per plugin, the way of its own the plan removes. **(a)**: one rule in the core, for every
     plugin's menus (unit 4's too); its cost: a pointer's kind read by a media query (`pointer: coarse`, as
     `prefersSheet` reads it), so a touch laptop counts as a mouse, a tablet with a keyboard as a finger.
     Narrowed by unit 3's re-review (2026-12-02, in unit 4): the anchor and the anchor's field alone missed what had the
     focus elsewhere (a dialog's or a side panel's input, a field not the anchor's), which a finger's menu left at
     nothing, out of the dialog. Now nothing is given back only where the page's editor had it: what had the focus is
     not the body, in no field (an editor's shadow root, a companion) and in no overlay of the stack; anything else gets
     it back. And the pointer is the last press's (`pointerType` of the document's last `pointerdown`, a capture
     listener of the core's), the media query only where no press was seen yet (a touch laptop's mouse gives back
     to the editor, a tablet's finger does not); its limit: a menu opened by a key after a finger's press counts as a
     finger's. Weighed against (b) `pointerType` handed by `opensMenu` alone: `overlays.menu`'s callers (unit 4's,
     opening on a click) would still read the media query. A grid cell's field on a phone goes as its grip is tapped
     (the grid drawn anew on purpose, unit 3's *Done*), so its menu has no field to give the focus back to: checked as
     such (silverware-layout/ui-tests/grid-touch.spec.ts, the editor not focused after Esc), the dialog's input and a
     shadow root's field by unit tests (src/ui/menu.test.tsx, and a mouse's press on a coarse window, a finger's on a
     fine one). silverware-assets/ui-tests/align-touch.spec.ts: a file's menu closed by Esc on a phone, nothing written
     (no widget drawn anew to take the focus), the editor not focused.
  12. What a plugin's menu looks like as the core draws it (unit 4: Chart's `swc-floating swc-menu swc-visible`,
     Table's alike, Database's `swd-menu swd-lifted`, where the core's box is `<base>-popup <base>-menu`). Weighed: (a)
     `MenuOptions.classes`, the box's classes the caller's where they differ, the sheet's class still added; (b) each
     style page taking `<base>-popup` (a class of the plugin's changed, against the unit's text: a theme may select
     them); (c) the core's box given a class of its own besides the plugin's. **(a)**: nothing of a plugin's look or
     selectors changes; the DOM baselines change only by the box's inline style (the core sets `left`, `max-width`,
     `top`) and, for Chart, by `role="menu"` gone from the box (one menu to assistive technology, its *Known* entry
     taken off).
  13. Where a plugin's menu lies (unit 4: Database's view picker from its left edge, Table's row menus at their grip's
     right, its column menus centred under the grip and kept by their cell as the page scrolls, Database's following
     its tool, a sheet's tab's menu over the tab). Weighed: (a) the core's placing given what it lacks, generic:
     `placement` (`side`: below, above, right; `align`: end, start, center), an anchor that is a box of the window
     (`MenuBox`, a grip's box kept by its cell), `Menu.place(at?)` (placed again, at another anchor: a toolbar drawn
     anew), `follows` (placed again as the page scrolls, closed as its anchor leaves the page), a point's menu
     leftwards where it has no room at its right (as Table's cell menu did); (b) a callback placing the box, each
     plugin's own placing kept: the way of its own the plan removes; (c) the core's one placing for all: the view
     picker's menu moved left of its button, a row's menu under its grip, every such baseline changed. **(a)**. What
     still differs: the room kept from the window's edges is the core's 8 px (Table's was 4: a menu near an edge
     lies 4 px further in), a menu not fitting under its anchor flips over it where there is room (Table's moved up
     to fit; Database's took the side with more room and capped its height at 60% of the window, now its style page's
     `max-height: 60vh` alone), the core's `max-width` the style page's own at most (`min(...)`, so a page's `max-width`
     still holds). No look or place baseline changed (Chart, Database); Table's: see unit 4's *Done*.
  14. Tab in a menu (unit 4: Database closed its menu as Tab left its first or last control, the focus back on its
     tool). Weighed: (a) the core's menu closes so for every plugin (the focus back by the stack's rule); (b) the
     database's own handler on the core's box: a way of its own. **(a)**: a menu in the body has no next control in
     the page, Tab out of it went to SilverBullet's or nothing with the menu left open; Assets', Layout's, Chart's and
     Table's menus now close alike (a change for them, none of their scenarios Tabbed out of a menu).
  15. How a database menu's entry closes it (unit 4). Its own wrapper ran the entry, then closed the menu where the
     entry showed nothing in its place; on the core's stack that closed what the entry opened over the menu (Delete
     database…'s dialog: closing an overlay closes those over it). Weighed: (a) the core's rule, the menu closed
     before the entry runs but for an item marked `submenu` (the database's builders mark every submenu,
     shared/menuslots.ts); (b) the menu closed alone, those over it left (a new rule of the stack's for one caller).
     **(a)**: the rule every other plugin's menus follow; the eyes in Visible properties and Group are the list's own
     buttons, no entry, so the menu stays as they are pressed.
  16. Silverware Table's menus' owners (unit 4: the ⋯ and cell menus' `TableMenu`, the grips', a sheet's tab's and
     empty cell's). Weighed: (a) each owner keeps its state, told by the menu's `closed` whichever way it closes (Esc,
     ×, a press beside: the core's), a submenu by `show`, its placing by `place`; the controller's and the modules'
     own Esc and press handling of menus gone; (b) the menus' state moved into the controller, one for all: a larger
     change of the table's core, for step 10's Preact conversion to weigh. **(a)**. What changes: a press on a table's
     other controls (the +, a panel) now closes a menu (the core's press beside), where the grips' menu stayed; the
     toolbar (the ⋯ menu's), the grips (their menus') and a sheet's tabs (a tab's menu's) are kept (`keeps`), as
     before; the focus goes back as a menu closes to what had it as it opened (the editor, or the board), where Table
     gave it to the editor only after Esc or × with the focus in the menu.
  17. Silverware Database's file menu in a value's files (views/fileseditor.ts, listed in unit 4's text): not
     shared/menu.ts' but its own list of buttons (`.swd-files-menu`, `role="menu"`), laid in the files' popup, its Esc
     and press its own within the popup. Weighed: (a) left for unit 8 with the files editor (a companion of the
     cell's editing there: rule (d)); (b) onto `overlays.menu` now: its look changed (the shared menu's markup), its
     baselines with it. **(a)**: unit 4 keeps every plugin's look; the popup's own overlay is unit 8's.
  18. One menu open across plugins with a press on Silverware Toolbar or its popup (unit 4: cross-plugin/ui-tests/
     stacking/stacking.spec.ts' two scenarios failed once the database's menus were the core's: its own `focusout`
     and press beside had closed them). Weighed: (a) the stack's companion rule narrowed, a press on a companion (the
     toolbar's bar) not beside only an overlay of a field's (opened, through overlays opened from overlays, from a
     field or a companion), and the core's menu closed as the focus goes elsewhere (not into its anchor, what it keeps,
     an overlay of the stack, or for a field's menu a companion); (b) the scenarios changed to the stack's rule of unit
     3 (a database's menu left open under the toolbar's popup and as Bold is pressed); (c) the database's own
     `focusout` kept on the core's box: a way of its own. **(a)**: rule (d)'s companions are a field's tools, a menu
     from the page's ⋯ is no field's; it gives Assets' and Layout's menus in the page back what shared/popupmenu.ts did
     (closed by a press on the toolbar), unit 3's *Done* listing that change, now undone for those not a field's. Until
     unit 5 lays the toolbar's popup on the stack, the focus rule is what closes a menu as the popup opens. (Unit 5 did: now the stack's `oneOpen`, decision 22.)
  19. Where a menu gives the focus back when nothing had it as it opened (unit 4's review: Database's ⋯ always took the
     focus back after its menu closed by a key; a click on a button focuses it in Chromium but not in Safari, so on
     Safari the core gave it back to nothing). Weighed: (a) the core's menu gives it to its anchor where nothing (none,
     the body) had it and Tab reaches the anchor (a button, a field, a link or `tabindex`, not `tabindex="-1"`: Silverware
     Table's toolbar keeps the focus in the page and its ⋯ is out of Tab's way); (b) every button anchor always, as the
     database did: a desktop's editor would lose its cursor to a menu's button (step 6's decision 16 undone); (c) left as
     the stack's rule (back to nothing on Safari: a keyboard's user lost). **(a)**: a scenario (cross-plugin
     stacking.spec.ts: ⋯ clicked with no focus, Esc gives it to ⋯); Database's unit test no longer focuses ⋯ first.
     Also by the review: the menu itself focused as it opens counts as before its first control (Shift+Tab closes it,
     where the focus fell through to what lay before it in the body); a key typed makes the last press no finger's (a
     menu opened by a key after a tap gives the focus back to the page's editor); where a menu was scrolled is kept as
     it is placed again (by its cell, its anchor, the page scrolled), its top as it shows other content; a menu is never
     laid over the host's bar above its editor's area where its anchor is in that area (`page.editor.rect()`); and the
     stack's companion rule (decision 18) also keeps an overlay holding the focus in a field inside it (the database's
     peek, once on the stack in unit 6: the toolbar acts on its editor).
  20. A menu where the room under the host's bar is too short (unit 4's third review: a window made short by an on-screen
     keyboard in landscape, or a pinch zoom, left a room of zero or less under SilverBullet's bar, an invalid
     max-height and a menu spilling at its full height). Weighed: (a) where the menu does not fit whole under the bar
     (its height measured before any max-height) and the room there is under a least room (120 px), the bar's rule
     gives way, the menu laid from the window's seen top with its whole height as its room, over the bar; a menu that
     fits under the bar stays there however short the room (its fourth review), covering its anchor where it fits on
     neither side of it, as any menu held in the window does; (b) the bar's rule kept, the menu given
     a room of no less than a few px: a menu no one can use; (c) the menu as a sheet there: a look no caller asked for
     (step 6's decision 14). **(a)**: covering the bar beats an unusable menu; 120 px is a judgement, the room below
     which scrolling a menu taller than it is no longer worth keeping the bar clear. Unit tested (src/ui/menu.test.tsx).
  21. Silverware Toolbar's Esc while a selection shows the bar (unit 5, against the *Known* entries of the peek, a grid's
     cell and Turn into's list). Weighed: (a) the controller yields Esc to an overlay of the stack on top over the text
     the bar acts on (none holding the field focused: Turn into's list, another plugin's menu or side panel, a dialog),
     and where it hides the bar, pressed in a field it acts on (a grid's cell, a peek's content, a field in a dialog),
     takes it alone (`preventDefault`, stopped at the window); in the page's own editor the Esc goes on as before (its
     review: SilverBullet's editor has keymaps of its own, Vim's leaving its mode by Esc, which a toolbar's Esc taken
     there would break; SilverBullet's own keymap leaves the selection as it is, so the bar hides and the selection
     stays); (b) the bar itself an overlay of the stack: a bar shown always or while
     writing is no overlay, a press beside would close it, and every other overlay's order would meet it; (c) left as
     it was, the entries known. **(a)**: the bar stays a control over the text, Esc closing the top thing alone where a
     field's own Esc would end the field. Its cost: in a field, the first Esc hides the bar and a second leaves the
     cell or closes the peek (the library pages' text for the user, unit 5's *Done*); an overlay asking Esc from
     anywhere (Silverware Assets' side panel) takes it before the bar, which then stays; an Esc pressed elsewhere
     (SilverBullet's palette) still hides the bar and goes on as before; an Esc ending an input method's composition is
     the composition's.
  22. One menu open across plugins with the toolbar's popup on the stack (unit 5: until then the popup took the focus
     out of the stack, closing a core menu by its focus rule; in the stack it no longer does). Weighed: (a) an option of
     the stack's, `oneOpen`: one asking it closes the top one asking it too as it opens, before the focus is read; the
     core's menus, the popup, the panel and Turn into's list ask it; (b) every `kind: "menu"` overlay so: the stack's
     own unit tests lay menus over menus, and Database's option palette is one, a rule for all where only menus of
     entries and popups mean it; (c) the toolbar closing the top overlay itself: a way of its own. **(a)**. The core's
     menu now closes the one open by `stack.closeOneOpen(anchor)` (any asking it, a popup too), where it closed only a
     core menu on top; not one its anchor is in, nor does `open` close one its `opener` is in (its review: a menu
     opened from inside a popup).
  23. Silverware Toolbar's panel of an action (the emoji picker), not named in unit 5's text. Weighed: (a) onto the
     stack with the popup (it is shown where the popup is, closed alike); (b) left for unit 8: its own Esc and press
     beside kept a while, one toolbar overlay on the stack and one not. **(a)**: the same few lines as the popup's.
  24. The popup's and panel's focus back and Esc (unit 5). The stack gives the focus back to what had it as an overlay
     opened; the popup's settings icon opens Silverware Toolbar's settings over it, whose Esc then gave the focus back
     to SilverBullet's editor, which read the page's selection left in the closed dialog and lost its own (the
     settings' scenario, on SilverBullet only). Weighed: (a) `returnFocus: null`, the controller giving it back where
     it acts (`focusEditor`: the field focused, or the page's editor), as before; (b) the stack's rule, the scenario
     changed: a selection lost after the settings; (c) the settings opened a task later: no cause. **(a)**. And Esc from
     anywhere (`escapeAnywhere`, as a core menu): the popup shown by a command run from SilverBullet's palette, the
     focus may be back in the text, where Esc closed nothing. Turn into's list gives no focus back either (it never takes
     it; given back to the text, a tap beside on a phone would raise the keyboard, decision 11's concern). A press
     beside (its review: a finger scrolling the text beside the docked popup, the keyboard up, must leave it open):
     weighed (a) a stack option closing on a finger's press as its tap ends (`besideOnRelease: "touch"`: a touch
     followed to its click, a scroll given up closing nothing; a mouse's and a pen's as they begin, a pen selecting by a
     drag as a mouse does (its re-review), so the bar sees the selection that press makes); (b) `besideOnRelease: true` for every pointer: a mouse's press into the text would
     make its selection with the popup still open, which the toolbar ignores while it is; (c) the stack ignoring a
     finger's press beside until it moves no further, its own timing: a way of judging a scroll the browser already
     tells by `pointercancel`. **(a)**, for the popup, the panel and Turn into's list. A selection a press beside made
     while the popup was open (a finger's, closing it only at its click; a long press selecting a word sends none),
     which the controller ignores while the popup is open (its re-review): weighed (a) the popup or panel closed by a
     press beside tells its owner so (`closed(beside)`), which shows the toolbar by the selection as it is then
     (`again`), and a selection told while the popup is open, not the one the bar is shown by, with the focus out of the
     popup closes it and shows the toolbar by it; (b) the selection read again however the popup closes: Esc and
     another menu opened (Turn into's list closing it) would redraw the bar, closing that list; (c) the popup kept open
     through the long press, the toolbar shown by the new selection under it: a popup acting on a selection other than
     the one it opened for. **(a)**. Unit tests of the stack (a pen's press closing at once; a finger's press up with no
     click leaving it to the next press); a touch scenario (silverware-toolbar/ui-tests/touch.spec.ts) makes the long
     press's selection by the editor's own (Chrome's emulation makes no long press's selection). Its third review: the
     selection compared by where it is in the text (the context's from and to and the field the toolbar was shown by,
     read anew), not by the DOM's range, which a line drawn anew moves; the panel closed alike (else left over the
     toolbar drawn anew by the new selection). Weighed against closing only where a press began since the popup
     opened: a selection made by the keys with the focus back in the text (a tablet's keyboard) would be missed, and
     the playground makes no long press to test it. Untested: a real long press leaving the focus in the popup's search
     (iOS Safari may): the selection is followed then at the next press, which closes the popup.
  25. Silverware Assets' `builtin/` (its side panel's and enlarged view's actions, registered "as anyone's") importing
     Silverware Core (unit 6). Weighed: (a) its overlays alone, as `ui/` and `decorate.ts` (decision 6), the isolation
     test reading each name: any plugin's action may import the core, every plugin's; (b) `ActionContext` given an
     `openSidePanel` (shared/assets.ts): a member of the API's contract for one caller, the core's options mirrored
     there; (c) the panel made by the host and handed down: threaded as decision 6 refused. **(a)**. `ActionContext.sheetArea`
     stays in the contract (another plugin's action may place by it), no longer read by Assets' own (*Own ways found*).
  26. Silverware Assets' enlarged view (unit 6, not named by the unit). Its own Esc (the document's capture) and the
     side panel's on the stack: the stack hears Esc at the window's capture first, so with a file enlarged over the
     side panel the panel under it closed and the enlarged view stayed. Weighed: (a) the enlarged view laid in the
     stack (`overlays.open`, `kind: "dialog"`, `escapeAnywhere`, `beside: "none"`: its backdrop is its own, a click
     on it closing it), so Esc closes the top one alone; (b) left for unit 8: the order wrong meanwhile. **(a)**: a
     few lines; a unit test (panels.test.ts: one over the other, Esc twice).
  27. A document's reader stopping every key (shared/docreader.ts: SilverBullet's editor around it moves no cursor).
     In the core's side panel the stack's element never heard Esc (Silverware Assets had taken it at the document).
     Weighed: (a) the reader lets Esc go on (in the page SilverBullet's editor gets it, as from a widget's button);
     (b) the stack hearing Esc in the capture phase at its overlays: before a field inside (an editor's own Esc, a
     select's), against the stack's rule "after what has the focus there". **(a)**.
  28. What of the peek the core's side panel takes (unit 6). The unit names "`closesBeside`, its width's own key".
     Weighed, for the width: (a) the caller's store (`widthKept`: read as it opens, kept as set), the peek's module
     setting `silverware.database.modules.peek.width` as before; (b) a key of the device (`widthKey`
     `silverware.database.peekWidth`): a setting users have (its dialog, Library/Config) dropped, which this work may
     not change. **(a)**. For Esc, a press beside and the focus back: (a) the caller's where it asks (`escape`,
     `closesBeside` a function, `returnFocus`), the peek keeping its rules (a body not written keeps it open; a press
     beside closes it once over, where no item was shown meanwhile and it was no drag; the focus back to its opener
     drawn anew, none on a phone); (b) the stack's (`besideOnRelease`, closed at the click): a drag's click and an item
     shown by the press would close it, a body not written lost. **(a)**: generic options; the peek's `NOT_BESIDE` stays
     inside its handler until unit 8 (the stack decides first what is beside it). `labelledBy` for its name's field
     (its label changes with the item shown).
  29. Where the peek scrolls in the core's frame (unit 6). Its frame scrolled itself, its grip a sticky element of no
     size in its flow. Weighed: (a) what it shows in a box of its own (`.swd-peek-scroll`), the frame the template's
     (the grip absolute at its edge, as Assets'); (b) the frame scrolling still, the template's grip overridden by the
     peek's sticky rules: one frame in name only. **(a)**: a theme's rules on `.swd-peek`'s scrolling and padding
     move to `.swd-peek-scroll` (the merge marked `!`).
  30. The peek on a phone and in a narrow window (unit 6). It was the whole editor's area (under SilverBullet's bar)
     where the area was under 720 px, else at most 80% of it. Weighed: (a) the core's rule, the whole window where it
     is 600 px wide at most (over SilverBullet's bar), else its width at most the area's; the template's phone rule
     (no edge, no shadow, no grip) for both panels, the peek's ← in place of × and its padding by the same media query;
     (b) the core given the peek's 720 px and 80% as options: two rules for one frame. **(a)**: the frames merged by the
     user's decision; a window 600 to 720 px wide now shows the peek beside a strip of the page.
  31. The peek's Esc from anywhere (the core's side panels', step 6's decision 17). It closed only by an Esc in it;
     now also from the page's editor or nothing (database.spec.ts:1091: after the color palette the focus was at
     nothing). Kept: the peek focuses itself as it opens, and the stack leaves the host's prompt and `dialog` elements
     their own Esc. Updated by its review: Esc from anywhere is left first to a field outside the stack (ours or not:
     SilverBullet's mini editors and its hidden keeper field too: that they leave Esc to the window, the top one closing
     as before, is not verified) where the focus is (decision 31's limit before: a table's cell edited beside Silverware Assets' side panel never ended by Esc,
     the stack taking it at the window's capture). Weighed: (a) the stack leaves it to an editable element in no overlay
     and not the host's page's editor (the binding tells which is the page's by its surfaces' side), closing the top one
     only where that field leaves it unprevented to the window; (b) the stack asking the editing surfaces (src/surfaces.ts)
     which field is focused: a table's cell's input is no surface, and the surfaces import the stack. **(a)**. Narrowed
     by its re-review: not where the top one is the field's (its first opener, through overlays opened from overlays,
     within the field: Silverware Toolbar's Turn into's list over a grid's cell, which takes no focus), which takes the
     Esc first as an overlay in the stack would; weighed against (b) the toolbar's overlays asking it by an option of
     their own: one rule for any field's overlay (a table's cell with a menu over it alike). Its third review: what it
     `keeps` no longer counts (the core's menus keep their anchor, which may hold a field, so one opened from around a
     field took Esc from it, where its opener alone left it to the field; no overlay needs it: Turn into's list, the
     toolbar's popup and the bar's panel are opened with the field focused, their opener the field; a panel opened from
     the popup has the popup's search for its opener, in the stack, and so the field the popup was opened from). Its
     fourth review: an overlay opened at a companion of an editor (Silverware Layout's handle's menu at its box in a
     grid's cell, the box marked a companion of the cell's field) or from the field's editor's host (its content drawn
     anew keeps the host) is the field's too, as `fieldsOwn` reads a companion (any editor's companion, not only the
     focused field's: the stack knows no editing surface, which imports it, and a companion shows for the field edited
     or hovered, what it opens taking the focus as it opens or opened by the field focused; its fifth review weighed
     tying it to the core's `surfaces.focused`: a circular import for a case no caller meets); the core's menus take
     the focus as they open and close as it goes into the field, so the handle's menu itself never met it (its
     scenario pins the outcome, the unit test the rule). An overlay opened with no opener of its own takes what had the
     focus as its opener, so one a script opens while a field merely has the focus counts as that field's (written in
     stack.ts).
  32. SilverBullet's shortcuts pressed in an overlay (its review: Silverware Assets' side panel and enlarged view on the
     stack kept every key silently, the peek told them only in what it shows). Weighed: (a) the stack tells every key
     kept in an overlay through its host's side (`keyKept`: the binding's shared/silverbullet/keptkeys.ts over the host's
     commands and notifications), once whichever surface tells it (keptKeys marks the event: each bundle has its own
     copy); (b) each plugin wiring keptkeys.ts on its overlays (Assets as the peek): the same in several places, dialogs
     and menus left silent. **(a)**: one place for every overlay (every dialog and menu now says so too); the peek's
     own call stays (63b552c4 reverts alone, its bundle rebuilt), told once.
  33. A key kept in an overlay that a browser's own text field does itself (its re-review: in a dialog's or a menu's
     input, a word moved over or taken out, a line's end, select all, copy, cut, paste, undo, redo prevent nothing, so
     one that is also a command of SilverBullet's was told though it worked). By the platform's keys (its third review):
     on a Mac Option with an arrow, Backspace or Delete, Cmd with an arrow or Backspace and with a, c, v, x, z; elsewhere
     Ctrl with an arrow, Home, End, Backspace, Delete or Insert and with a, c, v, x, z, y; a letter by its key code where
     the key typed is no Latin letter, as `keyMatches` takes it (Ctrl+ф on a Russian layout; Dvorak with Cmd as QWERTY
     types the letter itself); Alt with an arrow off a Mac is the browser's Back or Forward, so Navigate: Back on
     Alt-ArrowLeft is still told there. Its fourth review: Shift with a letter only where it does something (Z done
     again; V off a Mac, pasted plain), Ctrl/Cmd+Shift+A told; on a Mac Option with a key typing a sign and Ctrl's Emacs
     letters of a text field (a, e, k, d, h, f, b, n, p, t, y) covered; its fifth review: Option's dead keys (Option+e,
     an accent's start: `Dead`), Ctrl+O and Ctrl+V on a Mac, and with Shift the Emacs letters moving the caret (a, e, b,
     f, n, p: selecting as they go); Shift+Insert dropped (a key with no Ctrl, Alt or
     Cmd is never looked up). Left as they are: a read-only field's keys and a date's or a time's input (counted as text
     fields). Left out, unverified: Ctrl+Shift+V on a Mac (a page down selecting, as Cocoa's text fields may bind it). Which element is a browser's own text field is
     one predicate, shared/keys.ts' `isTextField`, the stack's fields and keptkeys.ts alike. Weighed: (a) keptkeys.ts leaves such keys alone where the key was typed in an input of text
     or a text area (every surface telling through it, the stack too); (b) the stack alone skipping them: the peek's and
     the readers' own calls would still tell them; (c) the fields preventing what they do: a browser's own editing cannot
     be told. **(a)**: an editor's own field (CodeMirror, contenteditable) keeps telling, its keymaps preventing what they
     take.
  34. What is left of Silverware Database's views/float.ts once its rules are the core's (unit 7). Weighed: (a) the file
     kept as the database's part alone, no rule of floating in it: `floatPanel(panel, anchor, at)` handing the editors'
     panels to `overlays.float` with the database's look (`PLACE_LOOK`, the font), classes (`swd-lifted` as
     `LIFTED_CLASS`, `swd-floated`) and mark (`.swd-float-home`, made only out of a `.swd-place`: what the peek lays is in
     the body already), and `FLOAT_HOME_SELECTOR` for the table view; (b) the file gone, `overlays.float` called in
     views/editors.ts with those options written there, `PLACE_LOOK` and the lifted class moved to another file of
     views/ (core/ may not be imported by views/ but for its types, so not core/placemenu.ts, its other user) and
     `FLOAT_HOME_SELECTOR` exported by editors.ts. **(a)**: what the database gives the core's floating is one thing,
     read in one place by its three users (editors.ts' five panels, the table view's mark, core/placemenu.ts' menus'
     class and look), a file of some 40 lines with no rule of the core's left in it; (b) would scatter it over two files
     for no gain. `liftOut` is no longer the database's (it was views/float.ts' own; core/placemenu.ts lifted nothing
     since unit 4, its menus the core's). What the core's floating does beyond the old (`liftOut` over the stack's
     overlay it came from) reaches none of the database's panels: they are lifted only out of a place in the page, in no
     overlay of the stack. Were a place ever laid in a sheet, the inline z-index (the sheet's + 1) would take the place
     of `.swd-floated`'s own layer (the sheet's panels', higher): written in the core's float.ts, left until a caller
     meets it (its review).
  35. What stays a companion of an editor (unit 8: Silverware Assets' insert and Rename dialogs, the core's menus marked
     themselves, as the peek's `NOT_BESIDE` and the files' popup read the mark). Weighed: (a) a companion is only what acts
     on a field without being opened from it (Silverware Toolbar's bar, popup and panel, Silverware Layout's handle's box,
     each by `surfaces.markCompanion`); what a field opens is its by its opener, rule (d): the core's menus by their anchor
     (their own mark gone), Assets' Rename by what had the focus as it opened (the menu gives the field the focus back
     before its entry runs), its insert dialog by an opener its binding gives (the field's element: it opens after
     reading two settings, the focus maybe moved by then), a new generic `DialogOptions.opener`; (b) the dialogs still
     marked, through `surfaces.markCompanion`: Assets' `ui/` may take the core's overlays alone (decision 6), and a mark
     keeps any field focused, not the one it was opened from; (c) the toolbar's popup and panel by rule (d) too: opened
     by a command from SilverBullet's palette they have no field for opener, which the mark covers. **(a)**. The stack's
     Esc rule (decisions 31 to 33) reads a companion only on an overlay's first opener, outside the stack, so neither
     the dialogs' marks nor the menus' ever counted there; `focusInFieldInside` and `fieldsOwn` find the field by the
     opener as before. What changes: a press in an Assets dialog opened from a field closes a core menu opened from that
     dialog (the dialog was a companion: such a press was not beside a field's menu); the textarea stand-in's blur
     (shared/editor.ts' default `keeps`, the mark alone) no longer kept by a core menu at an anchor marked a companion,
     none of which opens without Silverware Editor.
  36. What keeps Silverware Database's files' popup open under the upload dialog it opened (unit 8; it read the dialog's
     companion mark). Weighed: (a) a query of the core's, `overlays.openedFrom(node, element)`: whether a node is in an
     overlay opened from within the element, through overlays opened from overlays, the element in an overlay itself or
     not (the popup in the peek: `stack.origin` would go past it to the peek's opener), asked as the focus leaves the
     popup and as a press comes; (b) `overlays.at(node).opener` walked by the database: the stack's chain copied into a
     plugin; (c) the popup itself an overlay of the stack: one of the five editors' panels (decision 34) alone on it, its
     Esc (put aside) and press beside (written) through the stack's options, a larger change for no case met. **(a)**.
  37. Silverware Database's file's menu in a value's files (decision 17, left for this unit). Weighed: (a) its own element
     laid in the stack where it is drawn (`overlays.open`, `kind: "menu"`, `oneOpen`, `keeps`, `opener` and `returnFocus`
     its ⋯, `focusBackOnPress` so a press in the popup, whose buttons take no focus, leaves it in the popup), its look
     and placing its own, as Silverware Toolbar's popup (decisions 23, 24); the stack takes the element out as it closes,
     so it is put back hidden in its row; closed as the focus leaves it and as its row is drawn anew (the stack would keep
     an element gone); (b) `overlays.menu`: the shared menu's markup, its look and baselines changed (a theme may select
     `.swd-files-menu`). **(a)**. What changes: in the peek a press beside it closes it alone (the stack tells the top
     one), where the peek closed with it; Tab past its last item or Shift+Tab to its ⋯ closes it; opening it closes
     another plugin's menu open (one open across plugins); its own Esc and press handling gone.
  38. The peek's `NOT_BESIDE` (unit 8's text: it "keeps the host's own elements alone"). The stack already sets apart, before
     it tells the peek: SilverBullet's modal box and notifications (its binding's `ownsNode`, the selector of
     `ModuleHost.overPage`), `dialog` elements, every other overlay (only the top one hears a press: the core's dialogs,
     the toolbar's popup and panel, Assets' enlarged view), and a companion where the focus is in a field inside the peek
     (decisions 18, 19). `NOT_BESIDE` and `overPage` gone, the stack's rule alone (d0977d2c). Revised by the unit's review
     (the coordinator's call, 2026-12-03; decided by Claude, to confirm): `NOT_BESIDE` kept every companion apart, the
     stack only where the focus was in a field inside the peek, so a press on Silverware Toolbar's bar with the focus on
     the peek's name or at nothing would have closed it. Weighed: (a) the stack's `besideTop` takes a companion apart for
     any `kind: "sheet"` overlay too (a side panel lies beside the page, the bar's chrome over both): generic, Assets' side
     panel alike (it closes on no press beside anyway); (b) the peek's own check of the mark kept: the way of its own the
     unit removes; (c) as d0977d2c left it, the press closing the peek. **(a)** (5fa15c1a; a unit test in
     src/ui/stack.test.ts: a sheet kept by a press on a companion, the focus in it or at nothing, closed by one on the
     page). Found while writing its scenario: Silverware Toolbar shown always, docked, stands back while the peek shows
     (the peek is over the window, `overWindow`), so the bar is not there to press with the focus outside a field of the
     peek; the scenario pins that instead (cross-plugin stacking.spec.ts: the docked bar gone while the peek shows, the
     focus on its name, back once it closes), and (a) guards a sheet not over the window and a bar shown by other means.
     A known, accepted consequence: Silverware Layout's handle's box is a companion too, so a press on a grid cell
     widget's handle in the page no longer closes an open peek (rare: a cell edited while the peek is open).
  39. What was left so the frames' merge (63b552c4) reverts alone (unit 6): `ModuleHost.editorArea`, `onEditorAreaChanged`,
     `editorAreaHost`, `markSidePanel`, and the peek's own `keyKept` on `.swd-peek-scroll` (`ModuleHost.keyKept`, told
     once beside the stack's). Weighed: (a) removed now, each part in a commit of its own (d0977d2c, 4a4526dc, 5169a008),
     a revert of the merge then reverting those first; (b) left until the user confirms the merge (checkpoint B) or step
     11. **(a)**: the unit's text and *Own ways found* hand them here, and the revert is still a few commits.
     `ActionContext.sheetArea` (shared/assets.ts) and `AssetHost.sheetArea` kept: Silverware Assets' API to another
     plugin's action (decision 25), public; no plugin of ours reads it now (for the user).
  40. A grid cell's grip's menu left open as its grid is drawn anew (unit 3's review, left here to weigh with the
     companions). Weighed: (a) as it is: `cellAction` finds the grid again after the cells' writes, no scenario shows a
     wrong write, and a phone's tap on the grip of the cell edited draws the grid anew on purpose as the menu opens;
     (b) closed as its grip leaves the page (the core's menu's `follows`): closes the menu that tap just opened; (c) the
     grid drawn keeping the grip's element: a change of Silverware Layout's drawing beyond this unit. **(a)**, for step
     11 to look at again; nothing of it is a companion (the grip's menu is the cell's by its anchor, rule (d)).
  41. An overlay its owner closes as the focus leaves it (unit 8's review: a file's menu closed at its `focusout`, Tab past
     Remove, the focus came back to its ⋯; the core's menus close at their `focusout` too). During a `focusout` the
     document's focus is at nothing, so the stack's rule gave the focus back. Weighed: (a) the stack follows where the
     focus is going while a `focusout` is told (its `relatedTarget`, by a window capture listener, ended as it arrives or a
     task later) and takes that for where the focus is as an overlay closes then: none given back where it goes
     somewhere, the rule as before where it goes nowhere; (b) each owner closing a task later, once the focus settled:
     every owner's own timing, the menu open meanwhile; (c) an option of `close` giving no focus back: each owner reading
     `relatedTarget` itself. **(a)**: generic, the core's menus alike (5fa15c1a). A scenario
     (silverware-database/ui-tests/stacking.spec.ts: Tab past Remove, the menu gone, + Add files… focused) failed before
     the fix; the unit test in src/ui/stack.test.ts passes without it too (jsdom ends the focus where it was asked), so
     the scenario is the proof. Known and kept as before: the focus leaving for nothing (the window blurred) still gives
     the focus back to what had it as the overlay opened (a file's menu: its ⋯).
  42. *Known* entries step 7 was expected to fix that still fail at its end (unit 9: none "unexpectedly passed"):
     Silverware Icons' picker under Properties' footer, Silverware Table's formula help wider than a phone, Properties
     told a change made elsewhere, the peek's colour kept of its first theme, System: Reload closing the peek. Weighed:
     (a) each fixed now: a plugin's part moved onto `overlays.float` (the picker, the formula help), the peek's look
     and Properties' events reworked, beyond unit 9's scope (the suites whole) and into steps 9, 10 and K's work;
     (b) their "Expected" moved to where the plan now does that work, the marks kept: the picker, the formula help and
     Properties to step K, the peek's colour to step 9 (I, the page's look read again as a theme changes), Reload to
     step 10; (c) the marks left naming step 6. **(b)**: the plan's order kept, each mark's reason true (step 6's
     decision 1 had moved them to step 7 alike), the entries and their marks changed in one commit.
- **For the user at the end (unit 6)**, user-visible texts not changed:
  - silverware-database/silverware-database.md:125, "(on a phone or a narrow window, over the whole page)" could read
    "(on a phone, a window 600 px wide at most, over the whole window)".
  - The peek's Width setting's hint (silverware-database/src/modules/peek/index.ts:11), "at most most of the editor's
    area" could read "at most the editor's area".
  - Silverware Database's changelog, its breaking line at its release, drafted: "**Breaking:** the peek is Silverware
    Core's side panel, as Silverware Assets' file panel is: a theme's rules for `.swd-peek-whole` no longer apply (on a
    phone, a window 600 px wide at most, the peek covers the whole window); what the peek shows scrolls in
    `.swd-peek-scroll`, which now has its padding, so rules for `.swd-peek`'s scrolling or padding move there; its edge's
    color is `--button-border-color` (was `--swd-line`); its left edge (`.swd-peek-resize`) is placed over the edge and
    shows a line in the accent's color while pointed at or focused; `tabindex` and `data-item` are on `.swd-peek-scroll`,
    and the peek has no `aria-modal`." Silverware Assets' changelog: "The side panel's text is in the interface's font,
    and on a phone it covers the whole window, without an edge."
  - (unit 8) `ActionContext.sheetArea` (shared/assets.ts) and `AssetHost.sheetArea`: no plugin of ours reads them since
    unit 6; they are Silverware Assets' API to another plugin's action, so removing them is the user's call (decision 39).
  - (unit 8) A revert of the frames' merge (63b552c4), if wanted, now takes d0977d2c, 4a4526dc and 5169a008 back first
    (decision 39).
  - (unit 8) A press on Silverware Toolbar's bar never closes the peek (decision 38 revised); the bar shown always,
    docked, stands back while the peek shows.
  - (unit 8's review) Silverware Assets' `insertFiles` (shared/assets.ts) could take an optional opener, the element the
    dialog is opened from: today it takes whatever has the focus (silverware-assets/src/host/silverbullet/index.ts
    `uploadFiles`), which a caller cannot choose, so Silverware Database's files' popup stays open only because its
    button had the focus as it asked (views/fileseditor.ts' `openedFrom`). An API change, so left for the user (or step
    11).
  - Retry loops of their own (a click retried within `expect(async () => …).toPass(…)` while Silverware Editor's
    CodeMirror loads, which it does when the browser is idle: a field opened before is a plain text area), older than
    this work, to replace by one wait for what really makes the first click land, `editorLoaded(page)`
    (scripts/ui-test-helpers.ts, made by unit 6's fifth review: the CodeMirror file's request ended, then the module
    imported, so evaluated; SilverBullet only). Every `toPass` of the UI tests read (grep, 2026-12-03), these are such:
    silverware-assets/ui-tests/assets.spec.ts:475 and :507; silverware-layout/ui-tests/grid.spec.ts:982, :1431, :1457,
    :1483 and :1549; silverware-database/ui-tests/database.spec.ts:1149, :1183, :1209, :1234, :1265, :1286 and :1320,
    baselines/dialogs.spec.ts:22 and baselines/overlays.spec.ts:33; silverware-editor/ui-tests/hosts.spec.ts:34 and
    :48, reload.spec.ts:22, look/surfaces.spec.ts:450; silverware-toolbar/ui-tests/surface.spec.ts:31, :66, :105 and
    :148, touch.spec.ts:548; cross-plugin/ui-tests/stacking/stacking.spec.ts:92 and :270. The others wait for no
    editor (look/surfaces.spec.ts:363 a look settled, Database's baselines/menus.spec.ts:83 a scroll, Tags' helpers.ts
    an index, Table's bench.spec.ts).
    Done (2026-12-04, *Before step 8: the retry loops replaced*): every one of these replaced by `editorLoaded(page)`.
  - shared/silverbullet/keptkeys.ts changed (a key told once whichever surface tells it; a text field's keys never told)
    reaches Silverware Database, Layout, Assets DOCX and XLSX: an older bundle of one of them with a new core tells a key
    the stack tells too twice, so their releases go with the core's.
- **Checkpoint B**: one stack across plugins. Stop for the user. Reached (2026-12-04, unit 9): `test:ui:sb` and
  `test:ui` whole green; stopped for the user.
- **The user's answers at checkpoint B (2026-12-04)**:
  - Every decision "decided by Claude, to confirm (2026-12-02)" is confirmed: step 6's 1 to 19 and step 7's 1 to 42,
    among them Tab closing every menu (14), the side panels over the whole window on a phone (30), a theme's rules
    moved to `.swd-peek-scroll` (29, a breaking line in the database's changelog), the kept keys told in every overlay
    (32, 33), a press on a companion closing no side panel (38), a grid cell's grip's menu left open (40, weighed
    again in step 11) and the *Known* entries moved to steps 9, 10 and K (42).
  - The texts drafted for the user (the library pages' sentences, the changelogs' lines) are accepted, written with
    the release.
  - **Releases**: once every step is done, every plugin is released at once, all of them, not one by one. The
    commits are squashed before that release, at the user's word, not before; until then the history stays as it
    is (commits failing `tsc` or `verify` alone and inexact subjects included).
  - Assets' `ActionContext.sheetArea` and `AssetHost.sheetArea` kept until step 11 weighs the API; an opener for
    Assets' `insertFiles` weighed in step 11.
  - SilverBullet's "mq.getQueueStats" error goes into scripts/silverbullet-noise.ts.
  - The retry loops of the UI tests (`toPass` while Silverware Editor's CodeMirror loads, the `waitForTimeout` pauses
    in the helpers and Silverware Toolbar's `selectByTouch`) replaced before step 8.
  - The stack's rules written as one decision table and the code made to follow it: in step 11.
  - (After the check by hand's fix D, 2026-12-04) In step 11 too: the stack makes every overlay's element focusable
    (`tabindex="-1"` where it has none) as it opens, so a press inside on what takes no focus keeps the focus and the
    keys in it for any overlay, a plugin's own drawn one too, not only the side panel's frame and Assets' enlarged
    view as now; the DOM baselines of the overlays without one rewritten for it.
  - The phone check by hand (sb-local, `Test/Step 7`) by the user.
- **Before step 8: the retry loops replaced (2026-12-04)**, as the user decided at checkpoint B:
  - The `toPass` loops retrying a click while Silverware Editor's CodeMirror loads (the 27 listed in step 7's *Left
    for later*): each now waits once for `editorLoaded(page)` (the CodeMirror file's request ended, then the module
    imported, so evaluated: a field made after it is CodeMirror's), then presses once and expects the field. The
    helpers of Database, Toolbar and the plugins together re-export it. Two of Layout's (grid.spec.ts' grip's Move
    right and a cell written with the image kept) waited for any field, not CodeMirror's: replaced alike; if one turns
    flaky, look for the grid drawn anew under the press (the review's note), not for the editor.
  - The grids' `waitForTimeout(700)` and reloads (Assets', Editor's and Layout's `gridsDrawn`, three copies): measured
    first (a probe in the helpers, not committed, 2026-12-04, 10:12 to 10:23, 204 passed): in 112 calls the grid was
    there at the first look every time, never drawn anew nor counted otherwise in the 700 ms, Space Lua loaded and the
    first index complete each time. The page loaded (`loaded`) already reaches that state (SilverBullet 3.0.0 makes its
    widgets ready after its scripts, and builds the editor's state anew after its first index). Now one `gridsDrawn` in
    scripts/ui-test-helpers.ts, re-exported: the grids' count waited for, no reload, no pause; SilverBullet only.
  - Silverware Toolbar's `selectByTouch` `waitForTimeout(250)`: it stood for the selection settling (the toolbar's
    `SETTLE_MS`, 200 ms after the selection), after which the bar is drawn anew (`Bar.dock` replacing its lines), which
    would end a gesture begun before. Now the bar's drawing itself is waited for: a `MutationObserver` on the bar's
    children, set in the same task that makes the selection (a drawing for the tap's caret still to come reads the
    selection and draws nothing). Not a machine-timing threshold, so no lock candidate.
  - SilverBullet's "Plug index not found while attempting to invoke mq.getQueueStats" in scripts/silverbullet-noise.ts:
    its index plug's progress timer asking for the queue's stats while its plugs are loaded again (3.0.0's
    plugs/index/queue.ts, client/plugos/system.ts). The review: the same timer calls `editor.showProgress` and
    `hideProgress`, which could fail alike; not added until seen.
  - Met on the way: Toolbar's surface.spec.ts "Upload file puts the file into the cell" uploaded `photo.png` beside its
    page and left it, so a second run in a worker's space got `photo-N.png` (7 of 10 failed under `--repeat-each`; a
    whole run runs it once per space, so never seen). The file is now taken away after the test, once its page is
    closed (`removeAfterTest`, the fixture's teardown).
  - Still open, not of this change: Toolbar's touch.spec.ts first tap's caret not seen (*Open for unit 9*: :224 and :285
    each flaky once in 260 runs, 10:26 to 11:22): in the trace the tap came some 370 ms after SilverBullet logged
    "Initial index complete, reloading editor state", the caret left at the page's start.
  - Runs (CET): touched tests `--repeat-each 10` on `test:ui:sb` (10:26 to 11:22) 771 passed, 2 flaky (above), 7 failed
    (the upload, above); after its fix surface.spec.ts whole 50 passed (11:24 to 11:27); Database's dialogs baselines
    of the peek (iconPopover, colorPopover) 80 passed (11:27 to 11:33); Toolbar's touch.spec.ts `--repeat-each 10` on
    `test:ui` 200 passed, 20 skipped (10:26 to 10:30). Whole `test:ui:sb` 1030 passed, 34 skipped, none failed or
    flaky (11:53 to 12:55); whole `test:ui` 343 passed (12:55 to 12:59). After the review's fixes: surface.spec.ts:54 `--repeat-each 10` 10 passed (13:00 to 13:01); Layout's, Editor's and Assets'
    grid suites (every `gridsDrawn` caller) 204 passed, 2 skipped (13:00 to 13:12).
  - Reviewed by a fresh agent (the diff alone): the waits found right; fixed: the upload removed while SilverBullet had
    the space open (now after the page is closed), `gridsDrawn`'s wait for `scriptsLoaded` (already true after
    `loaded`, and never false again: taken out, the playground refused at once), a stale line in
    docs/silverware-assets-split.md. No lock candidate.
- **The user's check by hand after step 7 (2026-12-04)**, on a phone and a PC in sb-local (`Test/Scénáře kroku 7`);
  read against the code and its history (none a regression of steps 6 and 7), the user's answers:
  - **Fixed before step 8** (*Before step 8: the check by hand's fixes*), each with a scenario:
    - (D) Silverware Assets' side panel and enlarged view keep no key once pressed inside (the focus goes to the
      body, the core's `<aside>` not focusable): decisions 32 and 33 met there too.
    - (A) Silverware Assets' image menu in an edited grid's cell under Silverware Layout's grip (a press in the
      menu's corner hits the grip), its cause not found in the code (the menu's layer 60 over the control's 50):
      reproduced by a scenario first. Its first fix (the handle hidden while such a menu shows) withdrawn by the user
      (2026-12-04), replaced by A2: the grip kept clear of the widget's own controls (the "…" pressed at all on a phone).
    - (F) The peek's name: Esc with the name changed sets it back and keeps the peek open, the next Esc closes it;
      unchanged, Esc closes it (the user's decision: Esc cancels, as the value editors' Esc).
    - (H1) Silverware Table's cell revealed after a write counts the docked bar's room (`page.room`).
    - (H2) Silverware Table's keyboard keeper (touch-keyboard.ts): Enter in it no longer moves the focus into
      SilverBullet's page title (to be confirmed on a real phone).
  - **Step 11** (an *Own ways found* row): SilverBullet scrolls to its editor's cursor as a field of ours takes the
    focus or the keyboard shows (B, H3: a grid's cell, a database's field), Silverware Table's `TouchKeyboard`
    countering it for tables alone; and a touch in a table blurs only SilverBullet's editor, another plugin's
    field keeping the focus (H4). Into the core's SilverBullet binding, for every field of `surfaces`.
  - **Kept as they are**: a selected cell on a phone starts no editing by typing, a tap selects, a second edits
    (H5, the user's decision; a sentence for Silverware Table's library page drafted for the user); a full image
    not pressable, a preview is (C, by design, the user may raise it later); the peek closed by a press beside
    (E, as before); a select's and a date's pickers closed by a scroll (G, the browser's own).
- **Before step 8: the check by hand's fixes (2026-12-04)**, the five of *Fixed before step 8*, each cause measured first
  (probes on `test:ui:sb`, not committed, 14:25 to 14:38):
  - (D) Silverware Assets' side panel and enlarged view: a press on the file (a picture takes no focus) left the focus on
    the page's body, outside the overlay's element where the stack keeps its keys, so SilverBullet ran its shortcuts.
    The core's side panel frame (`aside`, src/ui/sidepanel.tsx) is focusable (`tabindex="-1"`, as a dialog's box of the
    core's is; no ring: shared/sidepanel.css), and so is the enlarged view's box (silverware-assets/src/builtin/panels.ts,
    its `role="dialog"` box, as the core's dialog's). Decided by Claude, to confirm: weighed (a) the stack making every
    dialog's or sheet's element focusable as it is opened: the core's dialogs' backdrops too, every dialog's DOM baseline
    changed for nothing (their box is focusable already); (b) the stack following a press in an overlay and keeping the
    keys typed while the focus is at nothing after it: a state of its own beside the focus, every key at the body
    read; (c) the frame focusable where the stack's caller draws it: the core's side panel for every side panel, Assets'
    enlarged view, laid by `overlays.open`, its own box as the core's dialog box. **(c)**: the platform's own rule (a
    press focuses the nearest focusable), no state, the fewest baselines changed. Scenarios
    (silverware-assets/ui-tests/stacking.spec.ts, one per view): the file pressed, the focus in the frame, Ctrl+K runs
    nothing and is told once; both failed before the fix (the focus on the body). Baselines, a commit of their own: the
    side panel's and the peek's DOM (desktop, phone) gain `tabindex="-1"` on the `aside`, nothing else.
  - (A) **Withdrawn by the user (2026-12-04), its decision with it; replaced by A2 below** (reverted by `git revert`
    of 5becd8eb and e46e8d88 in one commit, its two scenarios with it: neither pins what A2 holds).
    Silverware Assets' image menu in an edited grid's cell and Silverware Layout's grip: measured (1200x800 and
    900x600, images 200 to 400 px wide and 300x700; a phone, Pixel 7), the menu (`.swa-popup`, in the body, z-index 60)
    is over the grip (`.swl-handle`, in the body, 50) everywhere they meet: no stacking context, no inline z-index. The
    real cause: the grip stays shown while the file's menu is open, inside the image at its right edge, which is the
    menu's right edge too (the menu placed by its anchor's right edge, the "…" at the image's top right), so it lies
    under the menu's right edge; a tall image puts it by the menu's bottom right (300x700: the grip's visible end just
    under the menu's corner; the menu's rounded corner pixel hit the grip, `elementFromPoint`), and on a phone the
    grip's target for a finger (`::before`, 12 px past each side of the bar) reaches past the menu's edge, where a
    tap's touch adjustment may pick it. Fixed in Silverware Layout (layout's handle, src/ui/handle.ts): the handle stands
    back while the top overlay was opened from within its widget (`overlays.openedFrom` through overlays opened from
    overlays, Silverware Core's `overlays.top` followed), shown again as the pointer comes back once it closed. Decided
    by Claude, to confirm: weighed (a) that; (b) Assets' menu placed clear of the grip: Assets would know Layout's
    grip; (c) the grip's finger target cut: the rounded corner left. **(a)**: generic (a table's menu from within a
    table alike), Layout's own. Scenarios: stacking.spec.ts (desktop: the grip hidden while the menu shows, nothing of
    it at the menu's corners nor 4 px past its right edge) and align-touch.spec.ts (a phone: the bar for the file's menu
    gone while it shows); both failed before the fix (the grip visible). Its review: not for a side panel (a sheet:
    Assets' file panel, a database's peek, opened from a widget too), which lies beside the page left to be used, the
    widget's handle (and a grid's grip) shown there as before.
  - (A2) The user, on a phone (Pixel 7 emulated, sb-local): an image of its default size (240x160) in an edited grid's
    cell, a tap on its "…" opened Silverware Layout's handle menu, never the file's: the file's menu not reachable on a
    phone. Measured: the "…" at [230,180,26,22], the handle's box at [244,196,12,120]; `elementFromPoint` at the "…"'s
    middle and bottom rows gave `.swl-handle-bar`. **The cause** (older than steps 6 and 7: the bar inside the widget in
    a room since f6df0833, 2026-11-16; the finger's target since 96dc36cc, 2026-11-12): in a room the bar lies inside
    the widget, 4 px from its right edge, centred on its height (120 px of an image 160 tall: from 20 px under its
    top), and on a coarse pointer its `::before` reaches 12 px past each side and 6 px above; the "…" (4 px from the
    top right, 22 px tall) lies in that column, so the bar's box covered its bottom 6 px, its finger target two thirds of
    it, and as the handle is in the body over the field (the control layer, the "…" in the field's shadow root) a tap
    there pressed the bar. On a desktop the bar's box covered the "…"'s bottom rows alike (any image under about 150 px
    tall more of it); a click at its middle missed it. Fixed generically: a widget marks the controls it lays over
    itself `data-silverware-widget-control` (`shared/widgetcontrols.ts`, `markWidgetControl`; Silverware Assets' "…"),
    and Layout's handle places its bar in the longest part of its span that the marked controls of its widget (not of a
    widget inside it) in the bar's column leave, 2 px round each and on a touch screen a finger's room as well (the
    bar's `::before`: 12 px across, 6 px above and below; `longestFree`, `widgetControlBoxes`), the bar no taller than
    that part; where less than 16 px is left (a widget a little taller than the "…"), the span as before. Layout knows
    no asset; a bar beside a widget with a mouse is not moved (its column clear of the "…"). **Decided by Claude, to confirm (2026-12-04)**: weighed (a) the
    grip's hit box cut to the bar plus a smaller margin and the bar kept out of a fixed top corner of every widget:
    Layout's own, no mark, but the corner's size would be a guess of Assets' button (its place, its size, a label above
    moving it down) and every widget's bar shortened for a control only files have; the bar's own box still over a
    short image's "…"; (b) a mark of the widget's controls in shared/, the bar kept clear of what is marked: exact for
    any widget's control wherever it lies (top, middle, bottom: the longest part left), nothing changed for a widget
    without one, one attribute named in shared/ as the over-window and takes-files marks are; (c) the bar left where it
    is and a press on it handed to a marked control under it: two targets at one point, a finger never sure which.
    **(b)**. The "…" has a box while unseen (opacity 0 until pointed at on a desktop), so the bar's place does not jump
    as it shows. Scenarios: align-touch.spec.ts (a phone: the "…" tapped at its middle opens the file's menu, not the
    bar's; then the bar tapped opens its own) and stacking.spec.ts (a desktop: none of nine points of the "…" under the
    grip, a click opens the file's menu); both failed without the fix (the phone's file menu never shown; the desktop's
    one point of the nine on the grip), 22:56 CET. No baseline changed. Reviewed twice by a fresh agent (the diff
    alone): fixed: a short widget's bar hanging below it over the "…" (the span as before under 16 px left), the bar
    beside a widget moved with a mouse (the finger's room on a touch screen alone), controls of a widget inside it
    counted (its own alone), the desktop scenario reading the grip before the image settled (its 240x160 box waited
    for). Left: one attribute query per placement (cheap). Runs (CET): the two scenarios `--repeat-each 10` on
    `test:ui:sb` (3 workers) 20 passed (22:56 to 22:58), again after the review's fixes 20 passed (23:02 to 23:03);
    the layout, assets and cross-plugin folders on `test:ui:sb` 251 passed (two of them known `test.fail`), 2
    skipped, none failed or flaky (23:26 to 23:39); whole `test:ui` (6 workers) 344 passed, 749 skipped (the
    SilverBullet-only ones), none failed (23:39 to 23:43).
  - (F) The peek's name: Esc with the name changed from the one last written or drawn sets it back and prevents its
    default (the stack leaves it, the peek kept); unchanged, the peek closes as before (modules/peek/panel.ts). The value
    set by script fires no `change` as the field is left, so nothing is renamed (the scenario reads the pages). What it
    is set back to follows the renames (`settle`: a written name; an empty one, a refused one and one whose write failed
    set back to the item's latest name, its review). Unit tests
    (peek.test.ts: set back, kept open, nothing renamed, the next Esc closing; set back to the name last written) and a
    scenario (database.spec.ts), which failed before the fix (the peek closed).
  - (H2) Silverware Table's keyboard keeper: `enterkeyhint="done"`, and Enter typed in it is prevented, the keeper let
    go of (blurred) and the keeping ended (core/touch-keyboard.ts). Decided by Claude, to confirm (its review): weighed
    (a) any key letting it go, as the item was first written: an Android keyboard tells nearly every letter as a key
    (229), so a letter typed between two cells' fields would drop the keyboard the keeper keeps up; (b) Enter alone
    (not while composing), a letter going into the hidden field as before. **(b)**. A unit test
    (touch-keyboard.test.ts: done; a letter keeps it, Enter lets it go) and a scenario (touch.spec.ts: the keeper
    focused, Enter prevented, the focus at nothing), which fails without the fix by its `enterkeyhint` alone (a
    desktop's Chromium never moves the focus on Enter). Android's Next moving the focus into SilverBullet's page title is
    not emulated: **to be confirmed on a real phone by the user**.
  - (H1) **Not fixed: not reproduced** (the triage's cause not found). Measured on a Pixel 7 (`test:ui:sb`, touch,
    14:35 to 14:38), the toolbar docked at the bottom (the touch default, shown always): CodeMirror's scroller ends at
    the bar's top (794 of 839 px; 749 with SilverBullet's keyboard bar under it), because Silverware Toolbar pads
    `#sb-editor` by the same room (`--swb-docked-bottom`), so both reveal paths (`scrollIntoView` in the scroller,
    `viewBounds` of the scroller) already keep a cell clear of the bar; after Enter the next cell was edited at 200 px
    (SilverBullet's scroll to its cursor, B/H3), never under the bar, frame by frame for 1.5 s. With SilverBullet's
    view pinned shorter (`--sb-viewport-height`, as the keyboard does), the same. Counting `page.room` in
    `viewBounds` would change nothing measured, so no scenario fails without it; nothing written. **For the user**: the
    geometry on the real phone as it happens (the scroller's, the bar's and the cell's boxes, `--sw-room-bottom`, the
    visual viewport), to find what differs from the emulation.
  - Runs (CET): each new scenario `--repeat-each 10` on `test:ui:sb` (3 workers): D 20 passed (14:47 to 14:48), A 20
    passed (14:56 to 14:57), F 10 passed (15:01 to 15:02), H2 10 passed (15:05 to 15:06); H2 on `test:ui` (6 workers)
    10 passed (15:05). Assets' and Database's overlay baselines (14:43 to 14:46): the four DOM baselines above, written
    anew (14:51), and one of the timeline failing by SilverBullet's `ERR_NETWORK_CHANGED` fetching the Journal's pages
    (not ours, once). Assets' folder whole 99 passed (15:09 to 15:14). After the review's fixes the four scenarios
    `--repeat-each 10` on `test:ui:sb` 40 passed (15:15 to 15:18), H2's on `test:ui` 10 passed (15:18). Whole
    `test:ui:sb` 1036 passed, 34 skipped, none failed or flaky (15:20 to 16:22); whole `test:ui` 344 passed (16:22 to
    16:26).
  - Reviewed by a fresh agent (the diff alone): fixed: the keeper let go on any key (now Enter alone, above), the
    handle hidden while a side panel opened from its widget shows (side panels left out), the peek's emptied name set
    back to the name it was drawn with (now its latest) and a rename failing by an error leaving what was typed as
    settled (set back, the error still thrown). Found fine: Esc's order in the peek (the field's listener before the
    stack's, which leaves a prevented Esc), the frames' `tabindex="-1"` adding no Tab stop, the handle's own menu not
    hiding it. The three review fixes are commits of their own, `verify` run once on the three together (each plugin's
    files apart).

- **Before step 8: SilverBullet's scroll to its cursor countered in the core (2026-12-04)**, the *Own ways found* row
  "SilverBullet's binding in the core" (B, H3, H4), done now by the user's decision (2026-12-04), in the core, one
  countermeasure for every plugin:
  - **The cause** (diagnosed read-only on an emulated Pixel 7 against sb-local, SilverBullet 3.0.0; its edge alike):
    SilverBullet's keyboard bar (`client/components/keyboard_bar.tsx`) takes its editor for focused while
    `contentDOM.contains(document.activeElement)`, read at each `focusin` and `focusout` reaching the document (bubbling),
    so a field in a widget inside its content (a table's cell, a grid's cell, a database's value) counts; while it sees a
    keyboard (an on-screen one measured, `keyboardInset >= 40`, or `hardwareKeyboard`: any real key, an Enter or an arrow,
    typed while none is measured, set for the session; over plain http, the user's, no VirtualKeyboard API and the layout
    resized: none is ever measured, so the first Enter sets it) each time `editing` turns true it dispatches CodeMirror's
    `scrollIntoView` of its own cursor. The page jumped to that cursor as a field took the focus, CodeMirror took the
    widget out of the page in the same measure, the field with it (no `focusout`), what was typed lost. Not caused by H2.
  - **The fix**: the core's binding stops the `focusin` of a focus in a widget of ours at the widget, bubbling
    (`silverware-core/src/host/silverbullet/focuskept.ts`, `keepFocusFromHost`, added by `keepWidget` beside the widget
    menu's keeping, so every widget marked by `ownWidget`: Silverware Table's tables, Database's places, Layout's grids,
    Chart's charts), and its `focusout` only where the focus stays in the widget (the window left: another app, the
    notifications' shade; else SilverBullet would read its editor focused then). SilverBullet's listener at the document
    is not told, so its editor is not focused for it: no scroll to its cursor, and no markup bar (whose buttons act on the
    page's text) over a field of ours (a change users see: the bar no longer shows while a field of ours has the focus).
    Every capture listener (Silverware Core's surfaces and stack, an editor's waiting blur, Silverware Tags' workspace,
    SilverBullet's object previews) and the widget's own still see it; a `focusout` leaving the widget goes on
    (SilverBullet reads the focus at nothing then, not focused). CodeMirror follows `focus` and `blur`, which do not
    bubble, and registers no `focusin`. In SilverBullet's client the keyboard bar's are the only bubbling focus listeners
    at the document (checked by the reviewer). Silverware Toolbar's `focusin`/`focusout` listeners at the document, the
    only bubbling ones of ours, are now capture ones: its `onFocus` acts on a focus in the page's text or a surface (a
    grid's cell's editor), which is in a widget. Not moved onto the core's `surfaces.focused`: that signal does not tell
    the page's text from a plain input of a widget (counted as the page's) and does not change as the page's text is
    focused again.
  - **Weighed** (decided by Claude, to confirm, 2026-12-04): (a) the `focusin` kept from SilverBullet at our widgets
    (chosen): SilverBullet's own reading of the focus fed what is true of its editor, before anything scrolls, one listener
    pair per widget, nothing of SilverBullet's patched; (b) SilverBullet's scroll undone after it (Table's way,
    `TouchKeyboard`'s hold): too late, CodeMirror takes the widget out in the same measure, before any scroll event (the
    diagnosis), and each plugin would need its own; (c) CodeMirror's `scrollIntoView` filtered (a transaction filter
    appended to SilverBullet's editor state, or its `dispatch` wrapped): SilverBullet's internals, its state made anew with
    every page; (d) the `hardwareKeyboard` latch kept from being set (its keydown listener is a capture one at the
    document: only stopping keys before every listener, which breaks every shortcut) and over https the measured keyboard
    sets `editing` anyway; (e) one listener on SilverBullet's `contentDOM` in place of one per widget: the same effect, but
    SilverBullet's element found and found again as it draws its editor anew; the widget's own is kept as the plugin marks
    it. Only our widgets, never SilverBullet's own (its object previews' fields keep its behaviour). The registry
    `surfaces` was not the place: it holds Silverware Editor's editors alone, a table's cell and a database's value are
    plain inputs.
  - **H4** fell out of Table's side, not the core's: the browser moves no focus under a touch in a table because Silverware
    Table takes its presses itself, so another plugin's field kept the focus (and the keyboard). A blur of whatever is
    focused under any touch in any widget of ours, in the core, would break widgets that keep their field's focus on
    purpose (a grid's controls, a database's buttons acting on its field). So Table's touch takes the focus from the rest
    of the page (SilverBullet's text as before, now another plugin's field in a widget too), never from a cell's field of
    a table, what lies over the page (an overlay of the core's stack, the table's own floating parts) or its keeper.
  - **What of Silverware Table's workaround went**: the hold (`HOLD_MS`, the `scroll` listener bringing the cell back
    after a scroll that was not the user's, `editorOpened`, the user's touch, wheel and mousedown ending it) and its unit
    test of SilverBullet's scroll. Kept, as the table's own (core/touch-keyboard.ts, its header rewritten): the touch
    taking the focus, the focus not handed back to SilverBullet's editor after a touch, the edited cell revealed as the
    view resizes (what SilverBullet does for its own cursor, a field's own job: the table's knows its held header), the
    keeper between two cells' fields. Also: the tables are marked as ours (`tableFound`) whatever modules are on
    (`tablesAdded` returned early where no module watched tables added: with themes and full screen off, none marked),
    and those drawn before Silverware Table started, found by its first scan (a unit test each).
  - **Left** (for the user): a grid's or a database's field is not revealed as the on-screen keyboard shrinks the view
    over https (SilverBullet's scroll went to its cursor instead, never to the field: nothing lost by the fix); over http
    the browser resizes the page and reveals the focused field itself. A reveal of the focused field for every plugin
    could be the core's later, the table keeping its own.
  - **Scenarios** (each failed without the fix: the field gone as the widget left the page):
    silverware-table/ui-tests/touch.spec.ts (a key typed in the page's text, then a cell edited and Enter, then another:
    the page in place, both written; a stand-in VirtualKeyboard rising as the first cell is edited), silverware-layout's
    grid-touch.spec.ts (a grid's cell), silverware-database's touch.spec.ts (a text value), and for H4
    cross-plugin/ui-tests/stacking/focus-touch.spec.ts (a database's value, then a tap on a table's cell: the field left,
    the value saved in the item's page, the cell selected; failed without Table's change; and a grid's cell, then a tap
    on a table's cell of the same page: the grid's text written, the cell selected). Helpers shared in
    scripts/ui-test-helpers.ts: `hostCursorAtTheEnd`, `hostSeesHardwareKeyboard`, `hostKeyboardHidden` (SilverBullet's own
    Hide keyboard), `standInVirtualKeyboard`, `scrollPage`, `followPageScroll`. Unit tests: focuskept.test.ts (four);
    controller.test.ts (another plugin's field in a widget blurred by a touch on a table, one in an overlay kept; a table
    drawn before Silverware Table started marked as ours).
  - **Reviews** (fresh reviewers given the diff alone, three rounds): the first found the window-left `focusout` read by
    SilverBullet as its editor focused (now stopped where the focus stays in the widget), the tables found by the first
    scan unmarked (now marked), the toolbar's bubbling listeners (now capture); the second found Table's blur too wide (a
    dialog's field in the body blurred: now only the rest of the page, never an overlay or the table's floating parts) and
    asked for a grid-then-table scenario (added); the third found the H4 scenario's "written" checked on the cell's early
    display alone (now the item's page read as saved), nothing else that matters.
  - **Runs**: `npm run build && npm run verify` (3633 unit tests); the new scenarios ten times each on SilverBullet
    (`--repeat-each 10`, 3 workers: 60 passed, 00:40 to 00:44 CET; the H4 file again after the third review: 20 passed,
    00:49 to 00:50); the whole `test:ui:sb` of the folders touched (table, layout, database, toolbar, cross-plugin; 3 workers)
    812 passed, 34 skipped, none failed or flaky (00:54 to 01:44; the known `test.fail` ones among the passed); the
    whole `test:ui` (6 workers) 344 passed, 755 skipped (01:44 to 01:48). A first run of `test:ui:sb` (00:50) was
    stopped at 00:54 as a second of the same target was started over it by mistake (a relayed note said the first had
    ended): both stopped with their servers, the clean run above started alone. Each commit's tree built and verified
    alone (a worktree), 3633 unit tests each.
  - **To confirm by the user**: the choice above, and the change users see: SilverBullet's keyboard bar (its markup
    buttons) no longer shows on a phone while a field of ours (a table's cell, a grid's cell, a database's value) has
    the focus.
  - Commits: `fix(toolbar): follow the focus in capture, …` (d1b2e510), `fix(core): keep the focus in a widget of ours
    from silverbullet, …` (fdcfec54), `fix(table): drop the hold against silverbullet's scroll, …` (5a401670).

### 8. The registry of the plugins' APIs (1 week)

- **Scope**: first, what step S left for this step recorded against today's
  code (decided 2026-11-27): Silverware Table's `onWrite` listeners reset by a
  reload (one listener after it), and Silverware Layout's providers registered
  again by a reload (one handle on a table, a chart, a database and a file).
  Then F; Silverware Icons, Editor, Assets, Layout, Table's `tables` and
  `onWrite` offered and taken through it; the Lua handovers `*.api` removed
  (P3: breaking, the user decides the release).
- **Done when**: no plugin reads another's API from Lua, and the Lua bridges
  that handed `*.api` are deleted, not left unused; a plugin offered late (its
  page loading after) is taken as it comes, and an offer after a Space Lua
  reload replaces the first (unit tests); the library pages and the
  changelog drafts say what breaks and what to do; the major that removes the
  handovers removes the table's formulas aliases with them (P1), the user
  deciding its release.

#### Step 8 as done (2026-12-05, autonomous: the user asleep, the decisions below to confirm)

**Units**
1. Step S's leftovers recorded (fd263f9f): a reload's effect on Table's write listeners and Layout's providers.
2. The registry (75b2682d): `services` in the core (src/services.ts), `startWith` (shared/services.ts),
   `silverware.core.services` in the core's API page (removed on 2026-12-05 by the user's decision: the registry is
   internal, see *After step 9: the public way to extend Silverware*), the problems told at -1000.
3. Every plugin onto it, the handovers removed (P3, one `!` commit: the contracts are entangled, no plugin builds with
   half of them): Icons, Editor, Layout, Assets offer; Table offers `TABLE` (`tables`, `onWrite`); Toolbar offers
   `TOOLBAR` (other plugins' actions); Toolbar, Layout, Assets, Chart, Database, Assets PDF, DOCX and XLSX take through
   `startWith` or `whenOffered`; the Lua bridges and `*_VERSION` constants gone; check-build's `validateOwnApi`
   refuses a page whose Lua reads another plugin's API. UI scenarios: silverware-core/ui-tests/services.spec.ts (a Lua
   service offered late and anew, a JS extension taking icons, a required service missing, an incompatible version, a
   refused Assets), Silverware Icons' specs through a JS extension (`takeIcons`, its helpers).
4. P1: `silverware.table.defineFunctions` and `defineSource` removed (`silverware.formulas.*` the one way; the table's
   unit and UI tests call those), their API page's Lua, stubs and the bundle's exports with them.

**Decisions to confirm (decided by Claude, 2026-12-05)**
- Our plugins import `services` from the core statically; an extension takes `silverware.core.services` (the same
  object). **Not confirmed**: the user decided otherwise (2026-12-05): the registry is internal between our plugins,
  `silverware.core.services` removed, an extension goes through each plugin's `define…` functions.
- The keys and types live in each contract file of shared/ (`ICONS` in shared/icons.ts, …), version `1.0` each.
- Offers last for the window (a module is evaluated once), takings for one load of Space Lua: cleared by the core's
  API page's first block (`silverBulletLoading`), each plugin taking again as it starts. So a Lua taking must be at
  priority 60 or under; a Lua taker of a Lua offer is first given the offer of the load before, then the new one
  (services.spec's greeter: 3 takings over a reload, not 2).
- An uninstalled plugin's offer stays until the page is reloaded (a module is never unloaded); the messages already
  say "reload the page".
- Silverware Toolbar's actions of other plugins became a service (`TOOLBAR`): Assets' and Layout's init pages
  called `silverware.toolbar.defineActions` from Lua, another plugin's Space Lua API. Definitions typed `unknown`,
  checked as a user's custom ones; kept by who defined them; a clash between two plugins reported.
- Chart's write listeners are taken off as it starts again; Table keeps offered listeners apart from Lua's
  `onWrite`, not reset by a reload (each plugin takes its own off).
- `validateOwnApi` replaces `validateOthersTaken` (no plugin's Lua reads another's API).
- A Lua taker's rejected promise is logged, as a JS taker's throw.
- The viewers' `requires:` (Silverware Assets) left as a draft below; today they tell the user it is needed.

**Reviews**: a fresh reviewer given the diff of units 2 and 3 (2026-12-05) found no correctness bug; its findings
fixed: CLAUDE.md files and the core plan's F and P3 stale (rewritten), a toolbar action clash between plugins no longer
reported (reported again), a Lua taker's rejection not contained (caught). Its note that the API pages' first paragraph
still names `silverware.<x>.api` is left for the user (user-visible text): drafted below. A second fresh review (the
committed unit 3 and P1, 2026-12-05) found no blocking bug; fixed: of two plugins' toolbar actions of one name the
plugin that defined first always won (now the one defined last), a user's custom action of a plugin's name not told
(told both ways, the user's counting), a start again as a service comes later not handing its promise to the core
(`startWith` gives it back: a failure logged, not unhandled), two toolbar starts at once could keep the earlier one's
controller (the later start counts), Chart's write listeners kept for the window as its controller is, stale lines in
silverware-core/src/formulas/CLAUDE.md and docs/silverware-toolbar.md. Left as is: a clash among our plugins' own
toolbar actions goes to the console, not to the user (a bug of ours, not the user's to act on).

**Runs (CET)**
- services.spec and the icons specs `--repeat-each 10` against SilverBullet: 50 passed (02:39 to 02:42).
- The affected folders against SilverBullet (3 workers): 92 passed (02:45 to 02:52).
- verify: 3650 unit tests passed (3651 after the second review's fixes).
- The icons specs `--repeat-each 10` against SilverBullet: 30 passed (03:02 to 03:04); the table specs P1 touched
  (reload, sources, choices): 20 passed (03:04 to 03:06).
- The whole suites at 688dd4e6 (two runs before were cut off by the machine's outages, not by a test): `test:ui:sb`
  (3 workers) 1051 passed, 2 flaky, 34 skipped (09:48 to 10:50); `test:ui` (6 workers) 344 passed, 766 skipped
  (10:57 to 11:01).
- The two flaky, each run again: silverware-chart/ui-tests/chart.spec.ts:337 (a pie's Series picked in the settings:
  the chart drawn with Cost, the page's text keeping `revenue`) failed 2 of 10 at 688dd4e6; then 1 of 20 at 75b2682d
  (before unit 3, a worktree) and 1 of 20 at 688dd4e6: a race older than step 8, at the same rate, not fixed here. Its
  trace: one save of the page (the type's write), then SilverBullet's "Initial index complete, reloading editor state",
  no save of the settings' write; to look at with step K or the user. silverware-database/ui-tests/database.spec.ts:19
  (a database whose root page the index has later) passed 10 of 10 run again (10:50 to 10:52): not brought out.

**For the user**: the drafts (changelogs, the API pages' prose, `requires:`) below, rewritten on 2026-12-05 for the
user's decisions (*After step 9: the public way to extend Silverware*); docs/silverware-core-extensions.md, the public
`define…` functions and the registry, internal, for our plugins' authors.

##### Drafts for the user: what breaks and what to do (step 8)

Nothing below is in a library page, an API page's prose or a changelog: the texts and the release are the user's (every
plugin released together at the end). Each plugin's number is the user's too; MAJOR where its Space Lua API lost
something.

**Changelog entries (drafted; rewritten 2026-12-05: the registry is internal, no entry names it)**

- **Silverware Icons**: **Breaking:** `silverware.icons.api` is gone: it was for the other Silverware plugins, which
  now share it among themselves. Your own sets of icons stay `silverware.icons.defineSets`. Update every Silverware
  plugin together (Library: Update All).
- **Silverware Editor**: **Breaking:** `silverware.editor.api` is gone: the other Silverware plugins share the editors
  among themselves. Update every Silverware plugin together.
- **Silverware Layout**: **Breaking:** `silverware.layout.api` is gone: the other Silverware plugins share it among
  themselves. Update every Silverware plugin together.
- **Silverware Assets**: **Breaking:** `silverware.assets.api` is gone. Define your own types of file and actions on
  files with `silverware.assets.defineTypes` and `silverware.assets.defineActions` (see *Your own types and actions*).
  Update every Silverware plugin together, Silverware Assets PDF, DOCX and XLSX with it.
- **Silverware Table**: **Breaking:** `silverware.table.defineFunctions` and `silverware.table.defineSource` are gone:
  use `silverware.formulas.defineFunctions` and `silverware.formulas.defineSource`, which take the same definitions.
  `silverware.table.tables` and `silverware.table.onWrite` stay.
- **Silverware Toolbar**: The other Silverware plugins add their buttons among themselves; your own
  `silverware.toolbar.defineActions` is as before.
- **Silverware Chart, Database**: Share the other plugins' APIs through Silverware Core; update every Silverware plugin
  together.
- **Silverware Assets PDF, DOCX, XLSX**: Define their type of file through `silverware.assets.defineTypes`, as your own
  script can; say so where Silverware Assets is not installed. Update every Silverware plugin together.
- **Silverware Core**: The Silverware plugins share their APIs among themselves through Silverware Core; one a plugin
  needs that is missing, or of a version that does not fit, is told with what to do.

**The API pages' prose (their first paragraph; the code blocks are changed already)**

- silverware-icons-api.md: "The Space Lua API of [Silverware Icons](silverware-icons.md): `silverware.icons.defineSets`
  (sets of icons of your own). It is loaded before your scripts and before the other plugins start, so they can use
  it. It is installed with the library."
- silverware-editor-api.md: "[Silverware Editor](silverware-editor.md) gives the other Silverware plugins their
  markdown editors; it has no Space Lua API of its own. This page loads it before
  your scripts and before the other plugins start. It is installed with the library."
- silverware-layout-api.md: "[Silverware Layout](silverware-layout.md) lays out the other Silverware plugins' widgets,
  which they register with it; it has no Space Lua API of its own. This page loads it before your scripts
  and before the other plugins start. It is installed with the library."
- silverware-assets-api.md (2026-12-05): "The Space Lua API of [Silverware Assets](silverware-assets.md):
  `silverware.assets.defineTypes` and `silverware.assets.defineActions` (your own types of file and actions on files).
  It is loaded before your scripts and before the other plugins start, so they can call it. It is installed with the
  library; see its page for how each is used."
- The core's library page: no section on the services (internal, the user's decision 2026-12-05). Optionally a
  line under *Your own functions and sources*: "Each Silverware plugin has functions of its own like these
  (`silverware.<plugin>.define…`), described in its page: your own column types, views, toolbar actions, icons, types
  of file and more."
- silverware-table-api.md's first paragraph: drop "`silverware.table.defineFunctions`, " and "`silverware.table.defineSource`
  (a table of the space formulas read as \@name, from a query; it and `defineFunctions` deprecated,
  `silverware.formulas.defineFunctions` and `defineSource` of [Silverware Core](silverware-core-api.md) in their
  place), "; say instead "(your own functions and sources of the space are Silverware Core's,
  `silverware.formulas.defineFunctions` and `defineSource`)".
- The core's library page (silverware-core.md, line 37): "`silverware.table.defineFunctions` and
  `silverware.table.defineSource` are their old names: they still work, but are deprecated and will be removed in a
  later major version." becomes "`silverware.table.defineFunctions` and `silverware.table.defineSource`, their old
  names, are gone: call these instead."
- Silverware Table's library page: the lines saying `silverware.table.defineFunctions` and `defineSource` are deprecated
  aliases go (they are gone).

**`requires:` (the user's decision)**: Silverware Assets PDF, DOCX and XLSX need Silverware Assets but `requires:` only
the core. Adding `../silverware-assets/silverware-assets.md` to their `requires:` would install it with them; without
it, they now say it is needed.

**`requires:` at the release (the user's decision, 2026-12-05: written with the release, not now)**: each viewer's
library page (silverware-assets-pdf.md, -docx.md, -xlsx.md) gets the line `- ../silverware-assets/silverware-assets.md`
under `requires:`, after the core's:

```yaml
requires:
- ../silverware-core/silverware-core.md
- ../silverware-assets/silverware-assets.md
```

(scripts/coregate.test.ts' "each library page requires the core" reads the core's line alone, by `^…$` with the `m`
flag: the second line leaves it passing; to check at the release.)

**Silverware Assets' library page: a section drafted (2026-12-05), after *Files of Silverware Database***

> ## Your own types and actions
>
> A kind of file Silverware Assets does not know can be drawn your way, and a file's menu can have actions of your own.
> Both are JavaScript files of your space, given to Silverware Assets by a script:
>
> ```lua
> silverware.assets.defineTypes(js.importFromSpace("Library/me/types.js"))
> silverware.assets.defineActions(js.importFromSpace("Library/me/actions.js"))
> ```
>
> ```js
> export default [
>   {
>     name: "notes",
>     label: "Notes",
>     match: { kind: ["file"], ext: ["notes"] },
>     icon: "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'>…</svg>",
>     views: {
>       preview: (context) => {
>         const box = document.createElement("div");
>         box.textContent = context.asset.path;
>         return box;
>       },
>     },
>   },
> ];
> ```
>
> A type has a `name`, what it takes (`match`: `kind` (`file`, `web`), and `ext`, a `mime` or a `test(asset)`), an
> `icon` (an image's address, or SVG text, which follows the theme's colour) and the views it draws itself (`preview`,
> `full`: each given the file, the room it has and a `signal` ending what it started, and giving an element, or nothing
> for Silverware Assets to draw the file as it does); also `label` (its name in the settings) and `document` (drawn in
> a box of the height the settings give, as a PDF). A type of a built-in one's name replaces it (`image`, `video`,
> `audio`, `pdf`…).
>
> ```js
> export default [
>   {
>     name: "openNotes",
>     label: "Open in my notes app",
>     fits: (asset) => asset.kind === "file" && asset.path.endsWith(".notes"),
>     run: (context) => context.open("notes://" + context.asset.path),
>   },
> ];
> ```
>
> An action has a `name`, a `label`, `fits(asset)` (whether it is offered for a file) and `run(context)` (given the
> file, `open(url)` for a new tab and `render(view, container)` drawing it in a box of yours); `group: "file"` puts it
> with the file's own actions (copies, a download) instead of the ways of opening it, `gesture: false` keeps it in the
> menu alone (not offered for a click in the settings). One of a built-in action's name replaces it.
>
> Types and actions are defined while SilverBullet loads Space Lua (a script of a priority above -900; the default, 0, is
> fine); a change of the file shows after reloading the page.
> A mistake in a definition is shown in a notification, the others are defined. Silverware Assets PDF, DOCX and XLSX
> are defined the same way.

(To decide with the user: the built-in types' and actions' names listed in full, as the settings' rows show them.)

**The viewers' init pages' prose (their first paragraph; the code blocks are changed already, 2026-12-05)**: "What
starts [Silverware Assets PDF](silverware-assets-pdf.md) in SilverBullet: the JavaScript loaded, its type of file
given to Silverware Assets' `silverware.assets.defineTypes`, as your own script would. It is installed with the
library." (DOCX and XLSX alike.)

### 9. The settled index and the page's look (1 week)

- **Scope**: H and I; Silverware Tags and Table read the settled index.
- **Done when**: one sample of the look per load (test); the database's index
  tests green from the core.

#### Step 9 as done (2026-12-05, autonomous: the decisions below to confirm)

**Units**
1. H, the settled index (3125ba5f): Silverware Database's host/silverbullet/settledindex.ts moved into the core's
   binding (silverware-core/src/host/silverbullet/settledindex.ts); the core's host's `platform.index` is it, one per
   window: a tag's objects read while SilverBullet's index queue is empty and kept, the last such reading answering
   while a page is half indexed; each change told early and again whole. The host's `indexIdle` and `onIndexSettled`
   gone (no plugin read them but Database's copy), the settled index's "no queue known" branch with them (the host
   answers idle where no queue is handed over). Database's platform takes the host's index as it is. Silverware Table
   follows the whole changes alone (its pages read for formulas, its `${…}` cells). Silverware Tags reads its tags
   through it, and its wait for its writes in the index (`indexCaughtUp`) reads them again as the index tells a page
   taken in whole (`Space.onIndexed`), not every 300 ms; its 10 s cap kept. Unit tests: every plugin reading the
   index whole (silverbullet.test.ts), Tags' wait woken by a whole change and capped (core.test.ts, index.test.ts);
   the database's index tests green from the core (settledindex.test.ts moved, platform.test.ts).
2. I, the page's look (1c87b33b): `host.look` (`PageLook`, silverware-core/src/look.ts; SilverBullet's side
   src/host/silverbullet/look.ts, from shared/silverbullet/editorsample.ts): `editor()`, `text()`, `at(place)`,
   `onChanged`; the sample (`LOOK_SAMPLE`, from shared/editorlook.ts, gone) rendered once a load of Space Lua, read
   where each asks; one watcher of the document (the root's theme attributes, the head's styles, a resize drawing the
   text otherwise). Database's peek (its field's look, its text's, set again as the look changes), Layout's grids and
   Chart (its own `watchTheme` gone) follow it; none samples the page itself. Test: "samples the look once a load,
   however many ask" (look.test.ts). The *Known* entry "the peek's colour kept light after the theme is switched"
   passes now: its `test.fail` taken off (overlays.spec.ts), its entry removed.
3. Review fixes (6b54c817, bba6f893, 40724286, 964fb64b): the tags read again at once as the queue empties; a tag
   named as a deleted page no longer left out (a page's own object, its tag `page` or no `page` key, told by its name;
   any other object, a data block's tag whose ref is its name too, by its page); a failed reading again caught, its changes kept and told at the next reading while the queue
   is empty; two readings of one tag at once, the later kept; a style's text written again as it was (Silverware
   Table's hidden header tags) no change of the look; a resize compared with the text as last told.

**Own ways removed**: Database's settled index (the core's now), its `fieldLook` and `editorLook` sampling,
shared/editorlook.ts, shared/silverbullet/editorsample.ts, Layout's own sample rendered once a page, Chart's
`watchTheme`, Tags' 300 ms poll of the index. Left: Database's store's own hold of a page it wrote (no timers, a rule
of its own over the whole changes).

**Decisions to confirm (decided by Claude, 2026-12-05)**
- `Host.indexIdle` and `onIndexSettled` removed outright (the core unreleased; no plugin but Database's copy read
  them).
- The settled index reads again every tag ever asked for at each emptying with changes (Database's `db`, `task`,
  `page`, Tags' `tag`, `table`): at once, in parallel. Each `objects()` asks whether the queue is idle (one Lua call).
- Silverware Table follows only the whole changes. Its setting `expressions.refreshDelay` (an extra wait after them)
  was proposed dropped; **the user decided (2026-12-05): dropped with its code** (done after step 9, below).
- Tags' poll replaced by `Space.onIndexed` with the 10 s cap kept.
- The look's sample rendered once a load (Layout's was once a page shown; the sample does not depend on the page).
- `PageLook.onChanged` plain listeners, not a signal as the plan said: a signal in the core's look.ts would make it a
  layer that draws (scripts/preactlayers.ts), and its first call on subscribing was not wanted.
- The watcher's scope: the root's `data-sb-scheme` and `data-theme`, the head's styles and style sheets added, taken
  out or their text changed, a resize changing the text's font, size, line height or colour; not the root's style
  (other plugins' variables). A resize changing only the headings is read anew as asked (the fingerprint has the
  window's width) but tells no follower.
- The fingerprint holds the theme attributes, the style sheets counted, the window's width, the content's class and
  style, its computed text, column and content scale.
- Chart redraws on the core's look changes (before, `data-theme` alone); Layout's grids follow a theme or a style
  changed too.
- The peek's field's look (a task's box, a hashtag) still read once an item is shown, not again as the theme changes
  (its text's look is).
- The look's content is read at `#sb-main .cm-editor .cm-content` (before `.cm-content`, the same element in
  SilverBullet).
- A failed reading again of the index is logged (console.warn), not told to the user.

**Reviews** (a fresh agent each, given the diff alone): unit 1: no correctness bug; the tags read again one after
another (now at once), the comment's wrap, stale lines in docs (fixed); a deletion waking Tags' wait for one read
again (left: harmless). Unit 2: the head's watcher told by the title written as each page opens (fixed: styles alone),
a resize's change of the headings missed by the cache (the width in the fingerprint), the peek keeping properties gone
(taken off), a test proving less than its name (a style's text changed), stale docs (fixed); re-reviewed: fixed, the
`relList` nit fixed. The step's whole diff: a tag named as a deleted page left out of Tags' catalog, a style's text
written alike telling every follower (charts redrawn), a failed reading again losing its changes unhandled, the first
resize always telling, two readings of a tag out of order (all fixed, bba6f893); its re-review: a page with a key
`page` in its frontmatter taken for an object of another page, the changes put back never told where no emptying
comes, the resize's baseline (fixed, 40724286); its re-review: a data block's tag (its ref its name) taken for a
page's own object (fixed, 964fb64b: told by its tag `page` alone); its re-review, checked against SilverBullet's
plugs/index: nothing left. Left, a risk older than this step now reaching Table and
Tags: a queue not yet idle as `mq:emptyQueue:indexQueue` is told leaves the changes to the next emptying or reading
(Database had it since 2026-11-08).

**Runs (CET)**
- verify: 3657 unit tests passed (unit 2), 3660 after the review fixes.
- The affected folders against SilverBullet (3 workers; chart, database, editor, layout, tags, table's formulas and
  reload): 493 passed, 1 flaky, 32 skipped (11:29 to 12:00).
- The flaky one, silverware-database/ui-tests/baselines/dialogs.spec.ts:195 (the conflict opened: the header stays
  "Status", not "Phase", after the page is written elsewhere), `--repeat-each 10`: 2 of 40 failed on the step's tree
  (12:02 to 12:06), 3 of 40 at 3125ba5f (12:06 to 12:10), 5 of 40 at a44b85c2, before step 9 (a worktree, 12:10 to
  12:14): a race older than step 9, not fixed here (to look at with step K or the user).
- The peek's theme test (its `test.fail` taken off) `--repeat-each 10`: 10 passed (12:25 to 12:26).
- The whole suites at 964fb64b: `test:ui:sb` (3 workers) 1053 passed, 34 skipped, none failed or flaky (12:34 to
  13:36); `test:ui` (6 workers) 344 passed, 766 skipped (13:37 to 13:41).

**Drafts for the user (nothing changed in a library page)**
- Silverware Table's `refreshDelay`: dropped (the user, 2026-12-05; see *After step 9: Table's refresh delay
  dropped*). Its changelog line at the release: "**Breaking:** the setting *Delay before refreshing (ms)*
  (`silverware.table.expressions.refreshDelay`) is gone: cells with `${…}` reading the index refresh as soon as the
  page is indexed. A value set in your configuration is ignored; remove it at will."
- Changelog lines (every plugin released together at the end): Silverware Core: "The plugins read SilverBullet's
  index only once it has a page whole, and sample the page's look once." Silverware Database: "The peek follows the
  theme when it is switched while the peek is open." Silverware Chart and Layout: "Follow a theme or style change of
  the page." Silverware Tags: "Waits for its changes in the index without polling."

### After step 9: two looks the user found on a phone (2026-12-05)

The user, on a real phone in sb-local (`Test/Scénáře kroku 7`): (a) Silverware Layout's bar no longer centred on a
tall image in a grid's cell; (b) Silverware Assets' "…" in a grid's cell a few px higher than outside a grid, over
the image's top edge.

- **(a) The cause: A2 itself (646ba80c), a regression.** It placed the bar centred in the longest part of its span
  that the marked controls leave, wherever they lay, so a tall image's bar went down by half the "…"'s room even
  where a centred bar met nothing (240x300: 14 px lower with a mouse, 17 px on a phone). **The fix**: the bar centred
  on the widget as before A2; only where the centred bar (with the controls' 2 px and, on a touch screen, a finger's
  room) meets a marked control is it moved, the least it must be within the longest part they leave, no taller than
  that part; centred as before where none is left (`shared/widgetcontrols.ts` `placedClear`, read by
  silverware-layout/src/ui/handle.ts). Commit 6dc1e162.
- **(b) The cause: older than A2, and not the grid's.** Measured on `test:ui:sb` (desktop and Pixel 7, the editor's
  font 18px): the "…" of a preview with its label above stood 1.1 px over the picture's top edge in the page, in a
  grid's cell and in the cell edited alike; a full file's (no label) 4 px under it everywhere. The user's image in the
  grid was a preview with its label, the one outside a full file (sb-local's `views.default` is `full`), hence "in a
  grid". The rule moving the "…" under a label (`top: calc(1.275em + 2px + 4px)`, c87f6a16, 2026-11-14) counted the
  label's height in ems of the "…"'s own font, which 06ab1573 (2026-11-16) fixed at a control's 14px: right only at
  a 14px text, 1.275 x (font - 14) px too high above it. **The fix** (silverware-assets-style.md): the label's height
  read where the label is, as a length (a registered `<length>` property, `--swa-label-above-height`, as Layout's
  task box reads `--swl-task-column`), the "…" and the mark of a failed render placed by it. A registered property in
  the document applies in the editor's shadow root too (the cell edited). Commit 69ab61ff.
- **Scenarios** (silverware-assets/ui-tests/, exact boxes): assets.spec.ts and align-touch.spec.ts each (a) a
  240x300 image in a cell edited, the handle's box at 90 px under its top, 120 tall (centred); a 240x160 one, moved to
  28 px with a mouse, 34 px on a phone (the least clear of the "…"), 120 tall; (b) `previewMoresAtCorner` (helpers.ts):
  the "…" 4 px in from the picture's top right for a full file and a preview in the page, a preview in a grid's
  cell and in the cell edited. All six failed without the fixes (a: 14, 6, 17 and 3 px off; b: -1.1 px), 13:47 CET.
  Unit tests of `placedClear` (shared/widgetcontrols.test.ts). No baseline changed.
- **Decided by Claude, to confirm**: (a) moved within A2's longest free part, not the nearest part it fits in (the
  bar starts centred, so nearly always the same; the user's wording "still inside the free part"); the bar's height
  kept where the free part holds it (A2 stretched it to the part, up to 120). (b) a registered CSS property rather
  than the label's height given by code or the "…" moved into a box with the picture (DOM and baselines changed).
- Reviewed by a fresh agent (the diff alone): no bug; fixed: the insets read once (now polled), the page's frames
  told from the grid's by order alone (now `:not(.swl-grid *)`), unit tests for a bar taller than its span, several
  controls and a tie; the scenario shared by both spec files. Re-reviewed: nothing new.
- Runs (CET): the six scenarios `--repeat-each 10` on `test:ui:sb` (3 workers): 40 of 60 passed (13:48 to 13:51), the
  20 failing (b's two) by their titles: a `"…"` at a title's start made the test's folder name hold two spaces, which
  the grid's file link did not find (renamed; 20 passed, 13:52 to 13:53); after the review's fixes 60 passed (13:56 to
  14:00). verify 3665 passed (14:00 to 14:02). The layout, assets and cross-plugin folders on `test:ui:sb` 264 passed,
  2 skipped, none failed or flaky (14:02 to 14:16); `test:ui` for layout and assets 13 passed, 243 skipped (the
  SilverBullet-only ones) (14:16 to 14:17). Deployed to sb-local.
- Screenshots (`test:ui:sb`, a gradient image; before: the bundles of 5e07bbcc, after: the fixes):
  /home/svc-dev/sw-runs/grip-shots/{before,after}-{desktop,phone}-{grid-tall,grid-preview,outside-preview,outside-full}.png.

### After step 9: the public way to extend Silverware (2026-12-05)

**The user's decisions (2026-12-05)**
1. Public extension of Silverware from outside goes only through each plugin's `silverware.<plugin>.define…` functions
   of Space Lua (Table's, Database's, Toolbar's, Icons', Tags', Chart's, the formulas'), documented, checked, under
   semver. The services registry and the core's JS stay internal between our plugins: undocumented for outsiders, no
   guarantee, nothing done to block someone reading the code.
2. `silverware.core.services` removed from the core's Space Lua API.
3. `silverware.assets.defineTypes` and `silverware.assets.defineActions` added, on the registry's `types.register` and
   `actions.register`, modelled on the other define functions.
4. Our viewers (Silverware Assets PDF, DOCX, XLSX) define their types through them, the living example of an outside
   extension; their `requires:` Silverware Assets written at the release (drafted in step 8's drafts).
5. `validateOwnApi`: a plugin's pages may call another's `define…` functions, nothing else of its API.
6. docs/silverware-core-extensions.md rewritten: the registry internal, the public `define…` points listed.
7. The release drafts updated (step 8's *Drafts for the user*).

**Done**
- `silverware.core.services` gone from silverware-core-api.md (its comments, services.ts' and api.ts' with it); the
  core's services.spec and Silverware Icons' `takeIcons` take the registry from the core's module
  (`js.importFromSpace("Library/damesene/silverware-core.js").services`), as a plugin's JS imports it (819593b7).
- Silverware Assets (91e9fa64): `silverware.assets.defineTypes` and `defineActions` in its API page (the gate's stubs
  written for them by scripts/coregate.mjs), `resetDefinitions` as the page loads and `definitionsDone` at -900;
  `core/defined.ts` (`LuaDefinitions`): definitions given as one, a list, a module's `default` or a Lua table's items,
  checked by the registry's `validateAssetType` / `validateAssetAction` before they are registered, a mistake returned
  for the API page's notification; made anew each load: one given again as the same object kept as it is (no file drawn
  anew), another of its name replacing the one before (taken off first, so what it replaced comes back where it goes),
  one defined twice in one load told, those not given again taken off as the load ends. `validateOwnApi` lets a page
  call, hand on or check for another plugin's `define…` functions; one defined or set over another's, or anything else
  of its API, still refused (scripts/coregate.test.ts). Unit tests: core/defined.test.ts. UI scenario:
  silverware-assets/ui-tests/define.spec.ts (a script under Library/ defining a type, which draws its file's preview,
  and an action in its menu, run; a wrong type told; System: Reload: both again, once each, the mistake told again).
  `withLibrary` (a test's files under Library/) and `recordNotifications` moved into scripts/ui-test-helpers.ts from
  cross-plugin's and the core's helpers.
- The viewers (58050a02): their JS gives `types()` (made once a window, the same objects each load), their init pages
  call `silverware.assets.defineTypes` with it and tell the user, as the core's services did, "<viewer> needs
  Silverware Assets (not installed, or not started): install it with Library: Install, then reload the page" where
  it is missing or refused by its gate (`pcall`: its stubs refuse). services.spec: the older-API test now for the
  database alone (the viewers take no service), and a new test "Silverware Assets not installed: the viewers say so".
- Docs: docs/silverware-core-extensions.md, docs/silverware-core.md (F, the decisions), docs/silverware-viewers.md,
  the CLAUDE.md files (core, assets, the viewers'), step 8's drafts (changelogs without the registry, the API pages'
  prose, Assets' library page section *Your own types and actions*, the viewers' init pages' prose, `requires:`).

**New notification texts (to confirm, the user's)**
- `Silverware Assets: types of file not defined: <why, each>` (e.g. "the type notes matches no kind of asset"; the
  registry's own wording of a type's or an action's problem, as before).
- `Silverware Assets: actions on files not defined: <why, each>`.
- `Silverware Assets: types of file defined again (the last definition counts): <names>`, and the same for actions on
  files (two definitions of a name in one call; one of another call, a user's script over a viewer's type, replaces it
  quietly, the later counting).
- `nothing was given to define` as the why where the definitions are nil (a module not found).
- The two lines joined by ". " as Silverware Toolbar's are; the viewers' "needs Silverware Assets" text unchanged.

**Decided by Claude, to confirm**
- No `!` on the commit removing `silverware.core.services`: it came in step 8, unreleased (the core's 1.0.0 had none),
  so no space has it.
- The definitions of the load before are kept until this load gives them again or ends (a block at -900, before the
  core's problems at -1000), not taken off as the load begins: a type given alike is never taken off, so no file is
  drawn anew by a reload. A script of a priority under -900 defining a type still defines it; only the taking off of
  the load before's is done by then.
- "Defined again" told within one call alone (the review's finding: a user's own `pdf` over Silverware Assets PDF's
  told as an error at every load); across calls the later counts quietly (by priority, then page name).
- No version handshake for the viewers (the review's finding: they took `ASSETS` 1.0 with its check before): a
  `define…` function's definitions stay within the plugin's major, the viewers `requires:` Silverware Assets from their
  release, said in docs/silverware-core-extensions.md. A viewer meeting an older Silverware Assets without `defineTypes`
  says "not installed, or not started".
- The problems are returned and shown by the API page as a plain error notification, as Silverware Toolbar's, not
  with the calling pages and buttons as Silverware Table's.
- Definitions taken: one, a list, a module's `default`, a Lua table's items; no function given helpers (Assets has
  none to give).
- The gate's exception also lets a page check a define function is there (`silverware.x and silverware.x.defineY`);
  `silverware.x` alone stays refused, so the viewers cannot tell a missing Silverware Assets from an older one without
  `defineTypes`: both told "not installed, or not started" (the plugins are released together).
- The viewers tell a missing or refused Silverware Assets from their init page block, at its load, not at -1000 as the
  services did; the text the same.
- The API pages' and the viewers' init pages' first paragraphs left as they were (user-visible prose): drafted.
- `withLibrary`, `recordNotifications` and `waitForIndex` moved into scripts/ui-test-helpers.ts (a new suite builds on
  it, not a copy).

**Runs (CET)**
- define.spec `--repeat-each 10` on `test:ui:sb` (3 workers): 10 passed (14:37 to 14:38); after the review's fixes,
  10 passed (15:03 to 15:04) and again after the re-review's (15:07 to 15:08). services.spec's three Assets tests
  `--repeat-each 10`: 30 passed (14:44 to 14:46).
- verify after each code commit: 3665, 3672, 3671, 3671 unit tests passed.
- The assets, viewers, cross-plugin and core folders on `test:ui:sb` (3 workers): 169 passed, none failed or flaky
  (15:10 to 15:19).
- The whole suites at 3157e913: `test:ui:sb` (3 workers) 1061 passed, 34 skipped, none failed or flaky (15:19 to
  16:22); `test:ui` (6 workers) 344 passed, 774 skipped (16:22 to 16:26). Deployed to sb-local.

**Found, left for the user**: a System: Reload draws a defined type's preview anew though the registry did not change
(probed: no change event, Space Lua's definitions kept as the same objects), while an image's frame is kept across a
reload; older than this change, a cost on reload only. So the UI scenario checks the type and the action after the
load's end, and "kept, no file drawn anew for it" rests on core/defined.test.ts. A test page under `Library/` written as
the space opens may be missed by Space Lua's first load (the index not having it yet): define.spec waits for it in the
index and reloads Space Lua, as the database's helpers do (cross-plugin's formulas spec does not; it has passed so far).

**Reviews**: a fresh reviewer given the diff of the three code commits found no blocking bug (it checked SilverBullet's
runtime: a JS function called from Lua converts its arguments, not its return value, so `types()`'s objects come back
the same). Fixed (2d068ee8, 3157e913): "defined again" across calls told as an error (now within one call), the UI test proving
less than its title (it now waits for its pages in the index and the load's end), a stale test comment, a note on
`types()` keeping its first host; re-reviewed: the load count waited for exactly (now at least one load), a blank
line. Left for the user: the viewers' version check (above), the API page's first
paragraph still naming `silverware.assets.api` (user-visible prose, drafted), the viewers' message for a refused
Silverware Assets ("install it", kept as before: the behaviour unchanged), a script under priority -900 defining a
type drawn anew at each load (in the library page draft: define at a priority above -900).

### After step 9: its benchmark (2026-12-05)

Step 9 (3125ba5f to 5e07bbcc) moved the settled index and the page's look into the core's host, reaching Silverware
Database and Table; its agent ran no benchmark. Run afterwards in one session, step S item 6's way: the commit before
step 9 (a44b85c2, a worktree with this branch's `node_modules` linked: `package-lock.json` is the same) and HEAD
(964d6ad4: step 9 with the later fixes, the two phone looks and the public way to extend, which change the core's
services and a helper of shared/ Layout reads, not the database's nor the table's code). Each benchmark base then head, one run at a time, nothing else running,
`--workers 1`, `SW_BENCH=1`; one warm-up left out, then the median (least-most) of 5, in ms. The bench specs are the
same file on both commits. Machine: the Intel i3-9100 of item 6, Linux, 8 GB; Playwright 1.65.1's Chromium headless
(159.0.8154.6); SilverBullet 3.0.0 (Docker, `3.0.0-slim`), one server (`SW_SB_WORKERS=1`) on both. Started 16:28 CET,
ended 17:50 CET (table 16:28 to 16:46, the playground's database 16:46 to 17:23, SilverBullet's 17:23 to 17:50); logs
/home/svc-dev/sw-runs/bench9-*.log.

Each cell: before step 9 / HEAD, the difference of the medians (and in per cent). A cell would be marked `**` where
the two least-most ranges do not overlap: none is.

*The playground's table* (`silverware-table/ui-tests/bench.spec.ts`, `npm run test:ui`):

| Rows | Generated: shown | Generated: work | Cell edited: shown | Cell edited: work |
| --- | --- | --- | --- | --- |
| 1000 | 1267 (1252-1274) / 1258 (1251-1262), -9 (-1%) | 295 (284-313) / 286 (281-290), -9 (-3%) | 1438 (1427-1453) / 1440 (1430-1458), +2 (+0%) | 375 (372-384) / 375 (370-378), +0 (+0%) |
| 10000 | 16098 (15927-16319) / 15908 (13364-15952), -190 (-1%) | 2781 (2770-2800) / 2774 (2762-2812), -7 (+0%) | 14597 (14112-15197) / 14969 (14648-15032), +372 (+3%) | 3844 (3823-4164) / 3859 (3834-3883), +15 (+0%) |

*The playground's database* (`silverware-database/ui-tests/bench.spec.ts`, `npm run test:ui`, `?big=N&pageSize=P`; the time until the page holds still 500 ms):

| View | Items | At first | First draw | Changed elsewhere | Filter key | Load more |
| --- | --- | --- | --- | --- | --- | --- |
| table | 1000 | 1000 | 501 (491-506) / 503 (500-523), +2 (+0%) | 212 (210-214) / 213 (210-216), +1 (+0%) | 208 (178-216) / 182 (180-199), -26 (-12%) | - |
| list | 1000 | 1000 | 462 (446-532) / 455 (450-471), -7 (-2%) | 142 (141-144) / 144 (142-151), +2 (+1%) | 89 (85-93) / 87 (83-89), -2 (-2%) | - |
| board | 1000 | 1000 | 428 (426-451) / 419 (415-439), -9 (-2%) | 77 (77-78) / 79 (77-82), +2 (+3%) | 53 (51-57) / 53 (51-54), +0 (+0%) | - |
| calendar | 1000 | 1000 | 411 (398-416) / 398 (383-446), -13 (-3%) | 56 (34-62) / 58 (39-93), +2 (+4%) | 10 (9-14) / 9 (9-12), -1 (-10%) | - |
| timeline | 1000 | 1000 | 478 (475-498) / 490 (473-494), +12 (+3%) | 116 (113-119) / 116 (115-123), +0 (+0%) | 55 (53-58) / 53 (53-55), -2 (-4%) | - |
| table | 1000 | 50 | 403 (381-423) / 417 (393-424), +14 (+3%) | 44 (33-49) / 47 (40-65), +3 (+7%) | 20 (19-24) / 21 (19-26), +1 (+5%) | 85 (59-98) / 65 (59-100), -20 (-24%) |
| list | 1000 | 50 | 398 (393-427) / 403 (383-406), +5 (+1%) | 45 (31-50) / 55 (49-69), +10 (+22%) | 17 (16-24) / 17 (14-21), +0 (+0%) | 61 (42-80) / 54 (46-76), -7 (-11%) |
| board | 1000 | 50 | 416 (393-440) / 424 (420-435), +8 (+2%) | 41 (41-58) / 51 (42-68), +10 (+24%) | 20 (17-25) / 18 (18-25), -2 (-10%) | 66 (54-75) / 64 (52-99), -2 (-3%) |
| calendar | 1000 | 50 | 415 (399-424) / 404 (383-419), -11 (-3%) | 57 (48-62) / 36 (25-56), -21 (-37%) | 9 (9-13) / 9 (9-15), +0 (+0%) | - |
| timeline | 1000 | 50 | 415 (385-422) / 407 (394-421), -8 (-2%) | 60 (48-65) / 63 (56-70), +3 (+5%) | 15 (15-17) / 15 (15-33), +0 (+0%) | 45 (38-75) / 50 (36-85), +5 (+11%) |
| table | 10000 | 10000 | 1543 (1534-1586) / 1608 (1560-1621), +65 (+4%) | 2036 (2030-2077) / 2054 (2047-2062), +18 (+1%) | 1477 (1417-1519) / 1437 (1414-1506), -40 (-3%) | - |
| list | 10000 | 10000 | 1169 (1160-1182) / 1156 (1154-1181), -13 (-1%) | 1336 (1325-1351) / 1345 (1328-1375), +9 (+1%) | 860 (853-906) / 854 (846-879), -6 (-1%) | - |
| board | 10000 | 10000 | 796 (774-840) / 790 (776-806), -6 (-1%) | 695 (686-699) / 699 (679-704), +4 (+1%) | 582 (548-586) / 549 (533-589), -33 (-6%) | - |
| calendar | 10000 | 10000 | 579 (561-645) / 559 (549-579), -20 (-3%) | 200 (193-205) / 202 (191-212), +2 (+1%) | 30 (30-32) / 30 (30-32), +0 (+0%) | - |
| timeline | 10000 | 10000 | 1369 (1322-1375) / 1365 (1351-1374), -4 (+0%) | 1075 (1072-1085) / 1088 (1082-1105), +13 (+1%) | 516 (511-619) / 522 (512-615), +6 (+1%) | - |
| table | 10000 | 50 | 546 (539-609) / 541 (537-558), -5 (-1%) | 166 (151-182) / 171 (167-182), +5 (+3%) | 33 (33-36) / 33 (33-35), +0 (+0%) | 95 (85-98) / 94 (85-105), -1 (-1%) |
| list | 10000 | 50 | 551 (535-566) / 549 (547-571), -2 (+0%) | 185 (183-196) / 172 (158-190), -13 (-7%) | 32 (30-34) / 31 (30-38), -1 (-3%) | 88 (62-112) / 89 (66-105), +1 (+1%) |
| board | 10000 | 50 | 550 (534-582) / 569 (555-573), +19 (+3%) | 182 (173-189) / 179 (171-199), -3 (-2%) | 37 (35-55) / 36 (35-40), -1 (-3%) | 77 (75-115) / 81 (80-91), +4 (+5%) |
| calendar | 10000 | 50 | 571 (556-625) / 561 (541-568), -10 (-2%) | 200 (197-202) / 200 (175-203), +0 (+0%) | 31 (30-45) / 31 (30-33), +0 (+0%) | - |
| timeline | 10000 | 50 | 569 (562-598) / 577 (565-602), +8 (+1%) | 192 (181-207) / 194 (188-202), +2 (+1%) | 35 (34-37) / 34 (33-35), -1 (-3%) | 84 (75-115) / 60 (58-94), -24 (-29%) |

*SilverBullet's database* (`silverware-database/ui-tests/sbbench.spec.ts`, `npm run test:ui:sb`, 1000 items):

| View | Items | At first | Opened | Changed elsewhere | Filter key | Written |
| --- | --- | --- | --- | --- | --- | --- |
| table | 1000 | 1000 | 1993 (1894-2090) / 2006 (1966-2418), +13 (+1%) | 378 (377-382) / 370 (369-394), -8 (-2%) | 376 (372-401) / 375 (374-413), -1 (+0%) | 193 (180-203) / 192 (179-203), -1 (-1%) |
| list | 1000 | 1000 | 1620 (1613-1670) / 1663 (1597-1717), +43 (+3%) | 733 (722-752) / 737 (725-753), +4 (+1%) | 209 (208-216) / 209 (206-215), +0 (+0%) | 113 (109-125) / 118 (110-149), +5 (+4%) |
| board | 1000 | 1000 | 1383 (1352-1410) / 1315 (1272-1488), -68 (-5%) | 191 (185-221) / 197 (184-201), +6 (+3%) | 74 (72-79) / 76 (75-80), +2 (+3%) | 45 (43-51) / 47 (46-67), +2 (+4%) |
| calendar | 1000 | 1000 | 1249 (1144-1335) / 1252 (1167-1336), +3 (+0%) | 0 (0-156) / 149 (0-160), +149 (+0%) | 25 (10-29) / 11 (8-38), -14 (-56%) | 28 (19-36) / 35 (20-41), +7 (+25%) |
| timeline | 1000 | 1000 | 1518 (1499-1561) / 1505 (1474-1733), -13 (-1%) | 304 (300-402) / 298 (295-322), -6 (-2%) | 116 (113-122) / 115 (113-117), -1 (-1%) | 107 (95-111) / 108 (98-122), +1 (+1%) |
| table | 1000 | 50 | 1208 (1097-1332) / 1243 (1111-1254), +35 (+3%) | 151 (130-204) / 148 (135-198), -3 (-2%) | 15 (14-23) / 16 (15-29), +1 (+7%) | 49 (47-74) / 49 (48-52), +0 (+0%) |
| list | 1000 | 50 | 1234 (1225-1379) / 1235 (1147-1384), +1 (+0%) | 151 (0-154) / 152 (0-157), +1 (+1%) | 11 (11-33) / 12 (11-56), +1 (+9%) | 39 (38-44) / 38 (32-44), -1 (-3%) |
| board | 1000 | 50 | 1308 (1281-1370) / 1245 (1234-1387), -63 (-5%) | 136 (0-153) / 140 (134-157), +4 (+3%) | 23 (11-33) / 11 (10-12), -12 (-52%) | 38 (36-45) / 38 (33-42), +0 (+0%) |
| calendar | 1000 | 50 | 1261 (1139-1305) / 1238 (1157-1272), -23 (-2%) | 149 (0-153) / 148 (0-160), -1 (-1%) | 9 (9-44) / 11 (8-31), +2 (+22%) | 34 (29-38) / 35 (30-73), +1 (+3%) |
| timeline | 1000 | 50 | 1251 (1231-1285) / 1247 (1223-1295), -4 (+0%) | 162 (151-183) / 165 (152-173), +3 (+2%) | 18 (17-18) / 17 (17-19), -1 (-6%) | 44 (42-46) / 42 (36-47), -2 (-5%) |

**Read**: no change beyond noise. Every time's least-most range overlaps between the two commits, in every table; the
nodes added and removed (the playground) and the places and views' bodies drawn (SilverBullet: 1/1 opened, 0/0 changed
elsewhere and a filter key, 1/2 written) are the same number in every cell. The long tasks' sums differ beyond their
ranges in three cells only, each by about 1% (the playground's database at 10,000 items: the list's and the board's
first draw, the timeline changed elsewhere, +7 to +11 ms), too small to read as a cost. The larger percentages are
small times or bimodal runs: a calendar changed elsewhere in SilverBullet is 0 in the runs where nothing changes within
2 s, else about 150 (its median falls on either side: 0 before, 149 after); the filter keys and Load more under 100 ms
move by one frame's jitter. Expected: the table and the database read the settled index through the core's host now
instead of their own copies, the same reading as before (one per window instead of one per plugin), and the look is
sampled once a load; none of it is on the path of a draw. The playground database's first draws are some 10% above item 6's
of 2026-11-28 on both commits alike (another session; not compared, as item 6 says).

**Decided with the user (2026-12-05)**: at the end of step 10, both benchmarks (the playground's and SilverBullet's,
as above) are run on the commit just before step 10 and on step 10's last commit, in one session, giving a whole-step
comparison (beside the per-conversion ones item 6 names). Written into step 10's scope.

### After step 9: Table's refresh delay dropped (2026-12-05)

- **The user's decision (2026-12-05)**: Silverware Table's `expressions.refreshDelay` dropped with its code. It was
  a wait for SilverBullet's indexers after `page:index`; since step 9 the table is told once the page's index is
  whole (the core's settled index), so the wait only delayed the `${…}` cells' new values. Not to be confused with
  lazy saving's `modules.lazy.delay` (edits kept in memory and written together), which stays.
- **Done**: the setting gone from the init page's `config.define`, `SETTINGS` (bridge.ts), the settings dialog's
  General tab and the library page; `Expressions` (host/silverbullet/modules/expressions.ts) refreshes the `${…}`
  cells as the page is told indexed, one refresh after another (an older one's values never written over a newer
  one's). The settings dialog's DOM baselines (desktop, phone) lose its group "Cells with Lua expressions", nothing
  else. A breaking change of settings (`!`): a value a space holds is ignored (the schema's top level takes other
  keys). The changelog line is drafted in step 9's drafts.
- **Scenario** (no test covered the refresh before): silverware-table/ui-tests/formulas.spec.ts, a `${…}` cell
  counting the rows of a hashtag of its own, a row given the hashtag: the cell shows the count one higher. Failed with
  the refresh taken out (expected 2, received 1).
- **Review** (a fresh reviewer, the diff alone): the scenario's wait for the index now waits for this test's own page
  (by its name), not any page with "Pear"; refreshes chained (the timer had merged them); `Controller.pageIndexed`'s
  comment says what tells it; the runbook's draft resolved.
- **Runs (CET)**: verify 3671 (20:30 to 20:33); the scenario `--repeat-each 10` on SilverBullet 10 passed (20:33);
  formulas and the dialogs' baselines on SilverBullet 45 passed (20:36 to 20:38), on the playground 6 passed (the
  rest SilverBullet only); after the review's fixes: verify 3671 (20:41 to 20:43), the scenario `--repeat-each 10`
  10 passed (20:43 to 20:44), formulas, sources, choices and the dialogs' baselines on SilverBullet 61 passed
  (20:44 to 20:48).

### 10. Preact conversions (10 to 14 weeks)

- **Scope**: docs/silverware-preact.md, *Steps* 2 to 7, in order: the
  database's state layers (still `el()`), the table's conditions dialog, the
  board; **checkpoint C** (stop for the user: the drag tests `--repeat-each 10`,
  hand-kept state gone, `update(snapshot)` decided); then the database's other
  views, place, peek, Properties, editors and helpers (P2); then the toolbar's
  settings, the tags workspace (its page changes planned by Silverware Tags'
  modules alone, the UI calling them: *Storage*, the page writes test's last
  entries but the editing tools gone), every other island
  (docs/silverware-preact.md, *Steps* 7). Each part its own commits, its
  rendering baselines (step S) checked in place first. At the end of the step
  both benchmarks (step S, item 6) are run on the commit just before step 10
  and on step 10's last commit, in one session, giving a whole-step comparison
  (decided with the user, 2026-12-05).
- **Done when**: each part: its rendering baselines hold and its recorded
  blinks are gone, its hand-kept state gone, its tests green in parallel; the
  UI islands test's list holds decorations of SilverBullet's DOM only.

### K. The known bugs fixed (as long as what is left takes)

- **Scope**: every test still marked `test.fail(true, "Known …")` (found by
  `test.fail(`; listed in step S's *Known*): the behaviour fixed where it
  belongs (a module's bug in the module, the root CLAUDE.md's rule), the mark
  and its *Known* entry taken off in the same commit, one bug a commit. A fix
  that changes what a space has (settings, the Space Lua API, a theme's
  selectors, stored markdown) or the behaviour a user sees beyond the bug is
  the user's decision: stop and ask. A bug whose fix the work shows is out of
  this branch's reach is the user's to keep or drop, with why written here.
- **Before each fix**, the behaviour the test asserts is checked again, not
  taken from it: a test marked failing has never passed, so what it asserts
  was written as the right behaviour when the bug was found and nothing has
  tested that claim. Read against the plugins' user docs (library pages), the
  plans' decisions, what the same action does on the other surfaces (the page,
  a grid's cell, a peek, a dialog) and the platform's convention (an Esc closes
  the top layer alone, the focus back where it was); where the test asks for
  less or other than that, or where it is unsure, the test is corrected first
  and shown to the user, never the code bent to it. A fix that makes its test
  pass but changes another test's result is a change of behaviour: stop and
  ask.
- **A phone's bug**: marked only as *Known*'s rule says (what a person sees;
  one resting on the keyboard or the page's scrolling checked on a real phone
  first).
- **Not in it**: new features; bugs no test records (each gets its test and
  mark first, then is fixed here).
- **Done when**: no `test.fail(` in any `ui-tests/`, step S's *Known* empty;
  the tests that held them green in parallel, `--repeat-each 10`.

### 11. Cleanup and release

- **Scope**: CLAUDE.md files say what the code now is (the plans' content that
  became code moves there, as each CLAUDE.md says what is, not what is to be
  built; the root CLAUDE.md gets the rules of *Where code goes*, *SilverBullet
  kept apart* and *Storage*: the two kinds of plugins and their abstraction);
  shared/ modules left unused removed; the lists of the module-state, host
  and page writes tests hold only what is each plugin's own by design or an
  editing tool; the overlays' content takes a vnode alone (I2: the DOM node's
  path removed); docs/ui-without-framework.md marked replaced; the
  playground's pages show the overlays of two plugins together; the core's
  library page tells a user what the gate's message means; the releases
  drafted (docs/silverware-core.md, *Releases*) and proposed to the user.
  Every row of *Own ways found* refactored, and every plugin's interfaces and its use of the core's API looked at
  whole and judged (what a new plugin would need, what is still a plugin's own that is the core's), the findings
  given to the user.
- **Done when**: the four tests' lists hold only entries marked "by design"
  (each plugin's own state, decorations of SilverBullet's DOM, editing tools);
  nothing imports a removed module; no deprecated alias left without its
  removal decided; every CLAUDE.md read against the code (each section's
  files exist, nothing it names is gone); verify, the UI tests on the
  release (edge: the user's decision (2026-12-04): the edge suite left to CI, not run in this work), and the safety net (step S) green, no known bug marked
  (step K).

## Apart from this branch

- Silverware Assets' settings window draws its select and its previews' folder field in the browser's own look
  (`.swa-settings-select`, `.swa-settings-folder` set only `font`: grey, an inset border, in dark too), where the other
  plugins' dialogs give theirs the dialog's colours (found by step S's baselines, 2026-11-28). Its look to match.

- The library pages say that offline needs `config.set("sync.documents", true)`
  (docs/silverware-core.md, probe 5): true today, on `main`, released with the
  plugins' next releases.
- Silverware Table's filter bubble (the conditions under a filter's field) has no ×: on a phone it is hard to close
  (the user, 2026-11-27, trying the filter on a real phone). A close button of its own, as the menus' title has; not
  in this branch's steps.
- Silverware Table's column width cannot be set on a phone (the user, 2026-11-27, on a real phone): the width handle
  is a pointer's drag at a header's edge; a touch way to set it is to be made. Not in this branch's steps.
