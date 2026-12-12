# Maintainability review: branch `silverware-core` (2026-12-09)

Status: done (2026-12-09)

Superseded by maintainability review 2 (2026-12-11), which checked each finding below again (resolved, partly, not, obsolete) and reviewed the code and the documentation anew: docs/silverware-core-work.md, *Maintainability review 2: the documentation*.

Static analysis only (git, grep, wc, reading code). No build or test was run, so nothing here says the tests pass.

## 0. What was compared, and a correction to the brief

| Label | Commit | Note |
| --- | --- | --- |
| MAIN | `009c4f66` (`main` today, 2026-11-26) | no `silverware-core/` at all |
| BEFORE | `a44b85c2` (2026-12-05) | **not on `main`**: it is 351 commits into the `silverware-core` branch; the core (9,427 prod lines) and the plugins' move onto it already exist here |
| MID | `3e2890f5` | 25 commits after BEFORE, before the Preact conversion (step 10) |
| HEAD | `54814b56` (2026-12-09) | 242 commits after BEFORE, 593 after MAIN; a docs-only commit `7f9bdba2` landed during the review and is not counted |

The brief calls `a44b85c2` "main before the refactoring". It is not: `git merge-base --is-ancestor a44b85c2 main` fails and `main` has no core. So BEFORE→HEAD measures steps 9 to 11 (settled index and look moved into the core, the Preact conversion, bridges removed), not the whole refactoring. Where it matters I give MAIN too.

The BEFORE→HEAD range is not a pure refactoring: of 177 non-docs commits, 102 are `fix`, 5 `feat`, 1 `perf`, 42 `refactor`, 17 `test`. Size and test growth therefore mix refactoring with features (database filter helpers, table touch widths and folded toolbar, icons picker virtual scroll, assets `defineTypes`/`defineActions`).

Counting rules: non-blank lines of `.ts/.tsx/.mjs/.js/.css` tracked by git; built bundles `silverware-*/silverware-*.js`, generated icon data and `node_modules` excluded. "prod" = not `*.test.*`, not `ui-tests/`, not `testing/`, not `scripts/`/`playground/`. Library pages (`.md` with Lua and CSS) are counted apart. Script: `count.sh`, `dom.sh`, `state.sh`, `dup.sh` in the session scratchpad (not kept).

## 1. Size

Totals (non-blank lines):

| | MAIN | BEFORE | MID | HEAD | BEFORE→HEAD |
| --- | ---: | ---: | ---: | ---: | ---: |
| production TS/CSS | 98,198 | 101,587 | 102,332 | 109,279 | +7,692 (+7.6%) |
| unit tests | 40,716 | 46,412 | 47,158 | 48,726 | +2,314 |
| UI tests (Playwright) | 16,620 | 22,313 | 22,772 | 25,788 | +3,475 |
| test tooling, scripts, playground | 4,290 | 6,004 | 6,116 | 6,288 | +284 |
| library/code pages (.md, no CHANGELOG/CLAUDE) | 23,040 | 23,818 | 23,864 | 24,344 | +526 |
| docs/ (all lines) | | 15,049 | | 20,221 | +5,172 |
| CLAUDE.md files (words) | | 41,813 | | 46,060 | +4,247 |

Per folder, production (unit / UI) BEFORE → HEAD:

| Folder | prod | unit | UI |
| --- | --- | --- | --- |
| shared | 9,191 → 9,801 | 3,466 → 3,798 | |
| silverware-core | 9,427 → 10,343 | 3,898 → 4,650 | 558 → 548 |
| silverware-table | 33,727 → 34,646 | 17,014 → 17,207 | 5,538 → 6,788 |
| silverware-database | 17,503 → 20,893 (+19%) | 9,625 → 10,513 | 4,032 → 4,670 |
| silverware-toolbar | 7,561 → 7,920 | 2,176 → 2,212 | 2,348 → 2,385 |
| silverware-layout | 7,600 → 7,793 | 3,168 → 3,187 | 3,793 → 4,037 |
| silverware-assets | 6,071 → 6,587 | 2,854 → 3,001 | 2,090 → 2,543 |
| silverware-chart | 3,648 → 3,735 | 1,054 → 1,047 | 727 → 800 |
| silverware-tags | 3,369 → 3,769 (+12%) | 605 → 635 | 829 → 854 |
| silverware-editor | 1,367 → 1,379 | 629 → 625 | 736 → 736 |
| silverware-icons | 704 → 943 (+34%, virtual scroll) | 283 → 283 | 318 → 678 |
| assets-xlsx / -docx / -pdf | 715/413/291 → 750/436/284 | | |

The Preact conversion made code longer, not shorter. Files converted in step 10 (MID → HEAD, non-blank): database Properties dialog 1,205 → 1,715 (+42%), timeline 538 → 781, calendar 394 → 526, database table view 228 → 465 (+104%), toolbar settings 1,511 → 1,743, tags workspace 667 → 832, layout page dialog 858 → 974, table pivot dialog 407 → 592, chart settings 243 → 333, icons picker 291 → 530 (feature included). Part is JSX formatting, part is the hand-kept painting described below. Database alone: 9,712 prod lines added, 6,023 deleted in MID→HEAD.

Removed: 905 lines of per-plugin `bridge.ts`/`bridgeof.ts` (assets, chart, layout, table 431, tags). Entry/binding files did not shrink in return: database binding 781 → 907, assets 444 → 473, table 418 → 419, toolbar 251 → 251.

Bundles: 6,938 KB → 7,020 KB in total; core 80 → 95 KB, database 466 → 504 KB. Preact is one copy in the core (verified: `scripts/coreexternal.mjs`, `api.ts` re-exports).

Comment density is high: 24,111 comment lines in production (about 22%), written in an idiosyncratic register ("a cell's edit taken only to its own grid drawn anew, by the text"). Thorough, but heavy to read for a newcomer.

## 2. Hand-kept state

| Production metric | MAIN | BEFORE | HEAD |
| --- | ---: | ---: | ---: |
| top-level `let` | 84 | 100 | 106 |
| top-level `const x = new Map/Set/WeakMap/[]/{}` | 104 | 112 | 120 |
| mutable `private` class fields | 276 | 282 | 306 |
| classes | 131 | 131 | 145 |
| flag-like fields/lets (`busy`, `pending`, `painting`, `again`, `skip`, `lock`, …) | 49 | 50 | 56 |
| `setTimeout`/`requestAnimationFrame`/`queueMicrotask` | 122 | 126 | 132 |
| `globalThis` slots and casts | 25 | 27 | 27 |

Hand-kept state did **not** decrease; every metric grew slightly. The UI conversion moved rendering to Preact but kept state in owner classes and closures, not in components or signals:

- Across 79 production `.tsx` files: `useState`/`useReducer` 19, `useSignal`/`useComputed` 0, `signal()` 5, `useEffect` 49, `useRef` 38; but **255 manual `paint()`/`draw()` calls** and 113 `querySelector` calls. 24 classes live in `.tsx` files.
- Dominant pattern: `shared/dialogparts.tsx` `openPainted` (19 dialogs use it) holds the state outside Preact and calls `render()` into 2 or 3 roots on every `paint()`, with its own reentrancy flags (`painting`, `again`). Per file: database Properties dialog 39 `paint()` + 24 `querySelector`, peek panel 21 + 14, tags workspace 19 + 7, toolbar settings 16 + 10, assets insert dialog 14. Focus is put back by querying the rendered DOM by `data-*` hooks (`[data-swb-item="…"] [data-swb-slot="…"]`).
- This is deliberate ("drawn at once … so every caller and unit test finds it drawn after the call", dialogparts.tsx header; database CLAUDE.md "functions without hooks … a component each would cost thousands"), but the result is Preact used as a synchronous template engine: forgetting a `paint()` after a mutation is a silent stale-UI bug, the class the conversion should have removed.
- Signals are used where it counts most: the database's data per database (`core/data.ts`, one signal per database for every place). That is a real improvement over per-place reads.
- `data-*` attributes moved from imperative writes (92 → 41 `dataset.x =`/`setAttribute("data-…")`) into JSX (109 `data-…={}`), mostly as hooks for queries and tests, not as state.
- Module state in `shared/` is listed and justified (`shared/modulestate.test.ts`, 9 entries), and singletons in each plugin's entry are kept on `globalThis` under keys (`__silverwareTable`, `__silverwareChart`, `__silverwareTags`, `__silverwareToolbar`, `…Events`, `…Functions`, `…WriteListeners`): 8 such keys, hand-managed across Space Lua reloads.

## 3. Manual DOM operations

Production, BEFORE → HEAD:

| Operation | BEFORE | HEAD |
| --- | ---: | ---: |
| `el(` calls | 1,182 | 120 |
| `createElement(NS)` | 178 | 112 |
| `append/appendChild/insertBefore/replaceChildren/…` | 668 | 241 |
| `innerHTML/textContent =` | 192 | 44 |
| `classList.add/remove/toggle` | 326 | 201 |
| `setAttribute/removeAttribute/toggleAttribute` | 312 | 146 |
| **sum** | **2,858** | **864 (-70%)** |
| `addEventListener` / `removeEventListener` | 625 / 122 | 320 / 133 |
| `querySelector*` | 344 | 294 |
| production `.tsx` files (non-blank lines) | 4 | 79 (24,569) |

Verified: `scripts/uiislands.test.ts` at MID listed about 37 "until step 10" islands (whole `silverware-tags/src/`, `silverware-toolbar/src/`, `silverware-database/src/`, 9 `shared/` parts, every dialog); at HEAD all 67 entries are "decoration" or "by design", and the test fails on any new `el()`/`createElement` file not listed. Tags (0 el, 0 append) and toolbar (0 el, 5 append) are fully converted; database down from 463 to 9 `el(`.

What remains imperative is mostly legitimate (DOM put into SilverBullet's rendered tables, embeds, CodeMirror), but large: Silverware Table keeps 56 `createElement`, 98 appends, 137 `classList`, 43 `el(` across 21 allowed files; Layout 45 `setAttribute`, 20 `classList`. The add/remove listener ratio improved a lot (625:122 → 320:133), which lowers leak risk.

## 4. Duplication

Identical non-trivial lines (over 50 chars, comments and imports aside) present in at least two plugin folders: MAIN 177, BEFORE 196, HEAD 154 (-21%). Clusters still at HEAD:

1. **Space Lua `define*` readers**: `definitionsOf(value, problems)`, the `default` export unwrapping, `NAME_RE` checks, "the definitions failed" messages. Copies in `silverware-assets/src/core/defined.ts`, `silverware-chart/src/custom.ts`, `silverware-tags/src/custom.ts`, `silverware-toolbar/src/actions.ts`, `silverware-toolbar/src/formats/custom.ts` (880 lines together), plus kin in `silverware-table/src/columntypes/custom.ts`, `autofill/custom.ts`, `silverware-core/src/formulas/custom.ts`. `isObject` itself is defined 6 times.
2. **Entry/singleton boilerplate**: `GLOBAL_KEY`/`EVENTS_KEY` slot on `globalThis`, the previous controller stopped, `commandNames`/`runCommand`/`slashCommandNames`: `runCommand` in 6 entries, `held[EVENTS_KEY]?.()` in 5, `startWith(services, …)` in 6, `export function start(` in 7. Table repeats the same 2-line cast 11 times in `silverware-table/src/host/silverbullet/api.ts`.
3. **Module frameworks**: each plugin has its own (`Command`, `ModuleHost`, `hostFor`, `createModules(settings, hostFor)`, `MODULE_NAMES`, `MODULE_DESCRIPTIONS`, `PATHS.module`, module rows in the settings dialog): identical lines in chart, tags and toolbar; different shapes in table (`core/feature.ts`, `modulehost.ts`) and database (`core/module.ts`). The core offers no module host.
4. **Settings dialog plumbing**: `changed()` diff, `save`, `reload`, `confirm: ui.ask ? … : globalThis.confirm` (5 copies: assets ×2, layout ×2, tags).
5. **Viewers' preview cache** (`kept`, `KEPT`, `stored.anew`): docx, pdf, xlsx identical.
6. **Inline SVG icons** in layout, tags, toolbar despite Silverware Icons.
7. `openPainted` call shape repeated in 5 plugins (acceptable: it is the shared helper being used).

What was de-duplicated: the bridges (905 lines), the settled index and the page's look (now the core's host, steps 9), shared Preact parts (`MenuView`, `TabBar`, `SettingRow`, `SuggestList`, `FormulaField`, `DiffRuns`, filter help shared by Table and Database).

## 5. Coupling

- **Plugins import only the core's public modules.** Every cross-folder import from `silverware-*/src` is `silverware-core` (62 imports) or `silverware-core/formulas` (50); no relative import into another plugin or into `silverware-core/src`, and `shared/` imports no plugin. Enforced by 14 `isolation.test.ts` files and `scripts/hostisolation.test.ts`, `coreneeds.test.ts`, `coregate.test.ts`, `preactlayers.test.ts`.
- **Plugin-to-plugin** only through services keyed by contract files in `shared/` (`ICONS`, `EDITOR`, `LAYOUT`, `ASSETS`, `TABLE`, `TOOLBAR`): 7 `services.offer`, 6 `startWith`, 2 `whenOffered`. Clean.
- **Breadth of dependence on the core** (distinct core symbols imported): table 131, database 35, layout 11, assets 9, toolbar 9, chart 7, tags 6, editor 4, viewers and icons 1 to 2. The core's public surface is about 108 names in `api.ts` (about half are Preact re-exports) plus **153 in `formulas.ts`**. Table is welded to the formulas API: any change there is a core release with a version gate for every plugin.
- **SilverBullet coupling** is confined to `host/silverbullet/` folders and `shared/silverbullet/` (regex-based check in `scripts/hostisolation.test.ts`; entries may import their own binding). The core's binding is 1,452 prod lines; each plugin's `src/host.ts` is now a `Pick<Host, …>` of 10 to 22 lines: a clear, narrow seam.
- **Globals**: 8 `globalThis` keys (section 2) and Lua globals `silverware.*`/`silverware_internal.*`; `silverware.core.services` was removed from the Space Lua API (commit `refactor(core): remove silverware.core.services…`).
- **Hidden coupling** remains through DOM markers read across plugins (`data-silverware-over-window`, `-side-panel`, `-takes-files`, `-widget-control`, CSS variables `--sw-room-*`, `--sw-content-scale`), by design and documented, but untyped.

## 6. Test coverage

| | MAIN | BEFORE | HEAD |
| --- | ---: | ---: | ---: |
| unit test files | 318 | 356 | 367 |
| unit cases (`it`/`test`) | 2,890 | 3,234 | 3,351 |
| UI spec files | 67 | 117 | 128 |
| UI cases | 735 | 978 | 1,125 |
| rendering baseline files | | | 398 |

Per plugin, unit cases BEFORE → HEAD: table 1,207 → 1,215, database 621 → 654, shared 313 → 335, core 247 → 290, layout 221 → 220, assets 163 → 171, toolbar 168 → 170, chart 72 → 72, tags 49 → 51, icons 19 → 19. UI: table 317 → 383, database 147 → 166, assets 79 → 96, icons 18 → 34, others +0 to +9; cross-plugin 33.

- The UI rewrite of tags, toolbar, chart and icons came with 0 to 2 new unit cases each; their safety net is the UI suite. 32 of 79 `.tsx` modules are imported by no unit test, among them `silverware-tags/src/ui/workspace.tsx` (878 lines), `silverware-table/src/features/pivotdialog.tsx` (607), `silverware-toolbar/src/core/bar.tsx` (497), `silverware-database/src/views/fileseditor.tsx` (482), `choicesdialog.tsx` (479), `views/builtin/board.tsx` (357), `shared/formulafield.tsx` (267). No component testing library is used; 21 `.test.tsx` files render with Preact directly.
- **Tests reach internals heavily.** UI tests: 11,953 class-selector uses (1,258 distinct `.swX-…` classes) against 291 role/text/label queries, and 686 `page.evaluate`/`waitForFunction` calls (574 at BEFORE). Unit tests: 2,250 `querySelector` calls. Any markup change touches many tests; the 398 baseline files make that explicit but also costly.
- Architecture is tested as code: about 2,100 lines of meta tests (isolation, islands, module state, layers, gates, locks, "seen" UI tests). This is the strongest guard against regressions of structure, but it is regex over source text (`scripts/sourcecode.ts` `codeOf`), so it can be fooled and needs care when syntax changes.
- 272 `vi.waitFor` in unit tests (217 before): many tests are asynchronous by nature; the repository's own rule against pauses is followed (no `setTimeout` waits spotted in the samples read).

## 7. Extensibility

**A new dialog or panel in an existing plugin**
- BEFORE (el() era): one `.ts` file building DOM with `el()`, state in the class, listeners by hand; shared el()-facing wrappers (`shared/menu.ts`, `tabs.ts`, `controls.ts`).
- HEAD: a `.tsx` file, `openPainted(this.dialogs.open, { base, body, foot })`, state as fields of the owner, `paint()` after every change, shared components (`SettingRow`, `Switch`, `Segments`, `TabBar`, `SuggestList`, `FormulaField`), the frame's CSS through `scripts/sharedstyles.mjs` entries. Less DOM code, clearer markup, same discipline on state. A new `el()` file fails `uiislands.test.ts` unless justified, which keeps the rule from eroding.

**A new feature reaching another plugin**: a contract file in `shared/` (key and types), `services.offer` in the provider, `startWith` in the consumer, plus the consumer's `Own` type. More ceremony than an import, but explicit and version-gated.

**A new plugin**
- MAIN: folder with library page, `-init.md`, `-api.md`, `-style.md`, `CHANGELOG.md`, `CLAUDE.md`, `src/`, `ui-tests/helpers.ts`; listed in `scripts/build.mjs`, `scripts/deploy.mjs`, `scripts/sharedstyles.mjs`, `REPO.md`.
- HEAD: the same files plus `src/host.ts` (`Pick<Host, …>`), `src/isolation.test.ts`, the core gate block in `-api.md` (generated), `requires:` the core; listed in `scripts/libraries.mjs` (one list, replaces two), `scripts/coregate.mjs` (minimum core version), `scripts/sharedstyles.mjs` (one entry per shared template used), `REPO.md`. Boilerplate to copy by hand: the entry's `start`/`init`/`startOn`, its `globalThis` slot, `commandNames`/`runCommand`, a module framework, a `define*` reader. No template or generator exists. Net: a little more to write, much less to get wrong (gates, isolation, styles are checked).

## 8. Risks and debts; what got clearly better

Risks and debts introduced or kept:

1. **Imperative Preact** (section 2): 255 manual repaint calls, focus restored by `querySelector` on data hooks, reentrancy flags in `openPainted`. A missed `paint()` is a silent bug; the conversion cost +14% to +104% lines per converted file without removing hand-kept state.
2. **"Still copy" workarounds** for SilverBullet's widget lifecycle: `views/preactview.tsx` `destroy` clones its DOM back in after unmounting; places kept inert, revived after 60 s or 10 min (`backInPage`, `forgotten`). Necessary for the host, but subtle and time-based.
3. **Core surface and versioning**: 153 formula exports in a separately-versioned core mean that formula work in Table is now a core release, gated for every plugin. The plan to release all at once mitigates it today, not later.
4. **Large single files**: toolbar settings 1,824 lines, database Properties dialog 1,789, peek 1,224, layout page dialog 1,028, database binding 907.
5. **Tests bound to markup**: about 12,000 class selectors and 686 evaluates in UI tests; markup changes are expensive.
6. **Documentation load and drift**: 46,000 words of CLAUDE.md, 20,000 lines of docs. Drift found: root `CLAUDE.md` still says `shared/editor.ts` keeps `surfaceOf` "until step 11", but it was removed from `shared/` (only a local field of that name remains in `silverware-assets/src/host/silverbullet/insert.ts`).
7. **Scope mixing**: 102 fixes and 5 features ride in the same 242 commits as the refactoring, so a reviewer cannot isolate behaviour changes of the refactoring from intended ones.
8. Hand-kept state grew slightly (top-level `let` 100 → 106, mutable private fields 282 → 306, timers 126 → 132).

Clearly better:

1. Imperative DOM operations down 70% (2,858 → 864); `el()` calls 1,182 → 120; every remaining `el()` file justified and enforced by a test.
2. One copy of Preact per window, one overlay stack, one page-geometry watcher, one settled index, one look sampler, one formulas engine: the core is the single owner of per-window state, and plugins reach it only through `api.ts`/`formulas.ts`.
3. Per-plugin bridges (905 lines) gone; each plugin's dependence on the host is a typed `Pick<Host, …>` of a few lines, so plugins run on the core's test host in unit tests.
4. Listener hygiene (add:remove 5:1 → 2.4:1).
5. Plugin list centralized (`scripts/libraries.mjs`), version gates generated and checked.
6. Architecture rules are executable (14 isolation tests plus about a dozen meta tests).
7. More UI scenarios (+147) and unit cases (+117), and rendering baselines.

## Verdict per dimension

| Dimension | Verdict | Why |
| --- | --- | --- |
| Size | worse (slightly) | +7.6% production in 4 days; converted UI files grew; part is features |
| Hand-kept state | unchanged to slightly worse | moved from DOM into owner classes; no reduction; signals only for database data |
| Manual DOM | much better | -70% operations, rule enforced |
| Duplication | better (modest) | -21% duplicated lines; bridges gone; `define*` readers, entries, module frameworks still copied |
| Coupling | better | only public core imports, typed services, SilverBullet confined to bindings; but table bound to 153 formula exports |
| Tests | mixed | more scenarios and strong meta tests; converted UIs have little unit coverage; UI tests bound to classes |
| Extensibility | better (modest) | clearer seams and shared components; still no plugin skeleton, much boilerplate |
| Overall | **mixed, leaning better** | architecture and DOM hygiene improved for real; state management and size did not |

## Top 5 recommendations (by value)

1. **Move dialog and panel state into Preact** (signals or `useReducer` per dialog) and retire `paint()`: start with the files with the most repaint calls (database Properties 39, tags workspace 19, peek 21, toolbar settings 16, assets insert 14). Keep `openPainted` only as the frame; replace `querySelector` focus restoring with refs. This is the debt the conversion left.
2. **Extract a shared `define*` reader** (`shared/defined.ts`: `definitionsOf`, `isObject`, name check, problem messages) and a **plugin entry helper** (`shared/entry.ts`: window slot across reloads, events re-bound, command list/run). Removes about 1,000 lines over 8 copies and the 8 hand-named `globalThis` keys.
3. **Unit-test the converted components** that have none (tags workspace, pivot and choices dialogs, toolbar bar, files editor, board, formula field), and make new UI tests prefer roles and labels over `.swX-` classes.
4. **Split the largest files** (toolbar settings 1,824, database Properties 1,789, peek 1,224, layout page dialog 1,028, database binding 907) along their tabs or sections.
5. **Narrow and freeze the formulas API** (153 exports) before release, or version it apart, so Table's formula work does not force core releases; and fix CLAUDE.md drift (`surfaceOf`) with a check that names in CLAUDE.md exist in code.

## Surprising

- `a44b85c2` is not on `main`; the core already existed there. The true pre-refactoring baseline is `009c4f66`.
- The Preact conversion made the converted files longer (up to 2x) and left state exactly as hand-kept as before: 0 `useSignal`, 19 `useState` in 79 `.tsx` files, 255 manual repaints.
- Table, the biggest plugin (34,646 lines), is still mostly imperative by design (only 8 of its 213 files are `.tsx`).
- The amount of guard-rail code (about 2,100 lines of meta tests) and agent guidance (46,000 words of CLAUDE.md) is unusually high; it keeps the architecture honest but is itself a maintenance cost.
