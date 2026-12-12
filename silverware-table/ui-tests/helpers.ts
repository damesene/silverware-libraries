/// <reference types="node" />
// What the interaction tests share: the page a test starts on opened (its own,
// `startingOn`, else the sample page), its tables and cells, the page's markdown,
// waiting for a table rendered anew, and gestures Playwright has no single call for.
//
// The tests run against one of two targets (SW_TARGET, set by playwright.config.ts):
// - playground (npm run test:ui): the page that mocks SilverBullet. It bundles
//   silverware-table/src and keeps its page in localStorage only: each test's
//   browser context starts from its page, put there before the playground loads.
// - silverbullet (npm run test:ui:sb): a real SilverBullet with the committed
//   silverware-table.js deployed (scripts/silverbullet.mjs). Each test gets a
//   page of its own in its worker's space, its start page written into it:
//   each worker has a server of its own, as settings are a space's.
// The tests do not know which: what differs is here (opening the page, writing
// and reading its markdown, settings, loading the page anew). A test that only
// makes sense in the playground is tagged @playground, and skipped against
// SilverBullet.
import { readFileSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test as base, expect, type Locator, type Page } from "@playwright/test";
import { loaded, watchReloads } from "../../scripts/silverbullet-loaded.ts";
import { silverbulletServer } from "../../scripts/silverbullet-servers.ts";
import { LONG_PRESS_MS } from "../src/core/press.ts";

import {
  boxOf,
  expectNoPageErrorsYet,
  followPageScroll,
  gatherPageErrors,
  hostCursorAtTheEnd,
  hostKeyboardHidden,
  hostSeesHardwareKeyboard,
  listedByServer,
  ON_TOP,
  onPhone,
  onTopAt,
  press,
  reloadSpaceLua,
  runSilverBulletCommand,
  scrollPage,
  laidAboveWindowBottom,
  scrollPageBy,
  standInVirtualKeyboard,
  swipe,
  windowResizedBy,
} from "../../scripts/ui-test-helpers.ts";
import { answerConfirm as answerConfirmOn } from "../../scripts/ui-test-helpers.ts";
import { silverBulletsOwnError } from "../../scripts/silverbullet-noise.ts";

export { boxOf, expectNoPageErrorsYet, followPageScroll, hostCursorAtTheEnd, hostKeyboardHidden, hostSeesHardwareKeyboard, ON_TOP, onPhone, onTopAt, press, reloadSpaceLua, laidAboveWindowBottom, runSilverBulletCommand, scrollPage, scrollPageBy, standInVirtualKeyboard, swipe, windowResizedBy };

export { expect };

export type Target = "playground" | "silverbullet";

export const target: Target = process.env.SW_TARGET === "silverbullet" ? "silverbullet" : "playground";

const sample = readFileSync(join(import.meta.dirname, "../../playground/sample.md"), "utf8");

/** The SilverBullet server of the test running: its worker's (scripts/silverbullet.mjs makes its space) */
const server = () => silverbulletServer(test.info().parallelIndex, process.env.SW_SB_SPACE ?? "");

/** Where the test pages are in the space, each a page of its own */
const TEST_FOLDER = "UiTests";

/** A page in the space holding the settings a test starts with (`withSettings`) */
// Under Library/: SilverBullet after 2.12.1 runs space-lua only there
const SETTINGS_PAGE = `Library/${TEST_FOLDER}/Settings`;

/** The page of the space's sources, as `defineSources` and `withSources` write them */
const SOURCES_PAGE = `Library/${TEST_FOLDER}/SourcesScript`;


type Setting = string | number | boolean;

/** The SilverBullet client of the page, as SilverBullet's own end-to-end tests reach it */
type Client = {
  editorView: {
    state: { doc: { length: number; toString(): string; lineAt(pos: number): { text: string } }; selection: { main: { head: number } } };
    dispatch(spec: { changes?: { from: number; to: number; insert: string }; selection?: { anchor: number } }): void;
  };
  ui: { viewState: { unsavedChanges: boolean } };
  clientSystem: { localSyscall(name: string, args: unknown[]): Promise<unknown> };
  widgetsReady?: Promise<unknown>;
};

// The page a test starts on, where it is not the sample page: its annotation's (`startingOn`), which names the page by
// its first line and a hash of its text, the text itself kept here (a report shows an annotation's description whole)
const START_PAGE = "start-page";
const startPages = new Map<string, string>();
// The playground's page as it keeps it, its first load in a test told apart from a reload (sessionStorage stays across one)
const PLAYGROUND_TEXT = "silverwarePlayground.text";
const PLAYGROUND_STARTED = "silverwareUiTests.started";
const PLAYGROUND_SETTINGS = "silverwarePlayground.settings";

/**
 * A test (or a describe's tests) opened on a page of its own, `test("…", startingOn(PAGE), async …)`: it starts there,
 * as SilverBullet opens a page, the sample page never drawn first. Its pages, a few lines each with what it tests, kept
 * in ./pages.ts where tests share them. Opened as `setPage` leaves a page: the focus on nothing, in SilverBullet the
 * cursor at its end. Without it, the sample page, for the tests that use its tables.
 *
 * An annotation rather than a fixture's option (`test.use`): an option is set for a file or a describe only, and most of
 * these pages are a single test's. The spec files are loaded in every worker that runs their tests, so the page is
 * known where its test runs
 */
export const startingOn = (text: string) => {
  const label = `${text.split("\n", 1)[0]!.slice(0, 40)} (#${hashOf(text)})`;
  if (startPages.has(label) && startPages.get(label) !== text) throw new Error(`Two start pages named alike: ${label}`);
  startPages.set(label, text);
  return { annotation: { type: START_PAGE, description: label } };
};

// Settings and sources a test starts with (`withSettings`, `withSources`): annotations too, the sources' script kept here
// by its label as a start page is
const START_SETTINGS = "start-settings";
const START_SOURCES = "start-sources";
const startSources = new Map<string, string>();

/**
 * A test (or a describe's tests) started with Silverware Table's settings given: written before the page first loads,
 * by `config.set` in a page of the space (a describe's given first, a test's over them). With a start page: `startsWith`
 */
export const withSettings = (values: Record<string, Setting>) => ({ annotation: [{ type: START_SETTINGS, description: JSON.stringify(values) }] });

/** A test (or a describe's tests) started with the space's sources as `defineSources` defines them, before the page first loads */
export const withSources = (script = SAMPLE_SOURCES) => {
  const label = `${script.split("\n").find((line) => line.includes("defineSource"))?.trim().slice(0, 60)} (#${hashOf(script)})`;
  startSources.set(label, script);
  return { annotation: [{ type: START_SOURCES, description: label }] };
};

/** What a test starts with, put together: `test("…", startsWith(startingOn(PAGE), withSettings({ … })), …)` */
export const startsWith = (...details: { annotation: { type: string; description?: string } | { type: string; description?: string }[] }[]) => ({
  annotation: details.flatMap((one) => (Array.isArray(one.annotation) ? one.annotation : [one.annotation])),
});

/** A short hash of a text, FNV-1a's 32 bits in hex: a start page told apart in a report */
function hashOf(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return (hash >>> 0).toString(16).padStart(8, "0");
}

/**
 * Tests get `page` open on the sample page, Silverware Table on its tables (on their own page where they start on one:
 * `startingOn`). An error in the page (thrown or logged) fails the test; a test that fails
 * gets what the browser's console said, attached to its report.
 */
export const test = base.extend({
  // Against SilverBullet, its worker's server
  baseURL: async ({ baseURL }, use) => {
    await use(target === "silverbullet" ? `http://127.0.0.1:${server().port}/` : baseURL);
  },
  page: async ({ page }, use, testInfo) => {
    const errors: string[] = [];
    // (Read by `expectNoPageErrorsYet` too, before a known bug's mark)
    gatherPageErrors(page, errors);
    const log: string[] = [];
    page.on("pageerror", (e) => {
      log.push(`[pageerror] ${e.message}`);
      // (Read by its stack: SilverBullet's own, as it starts, thrown in its client alone)
      if (target === "silverbullet" && silverBulletsOwnError(e.stack ?? e.message)) return;
      errors.push(e.message);
    });
    page.on("console", (m) => {
      // (Where from: a failed load's message names no file)
      log.push(`[${m.type()}] ${m.text()}${m.location().url ? ` (${m.location().url})` : ""}`);
      if (m.type() !== "error") return;
      // (SilverBullet's own errors, none of Silverware Table's: scripts/silverbullet-noise.ts)
      if (target === "silverbullet" && silverBulletsOwnError(m.text())) return;
      errors.push(m.text());
    });
    const name = `${TEST_FOLDER}/${testInfo.testId}`;
    // (The innermost one: a test's over its describe's)
    const label = testInfo.annotations.findLast((one) => one.type === START_PAGE)?.description;
    const start = label === undefined ? sample : startPages.get(label);
    if (start === undefined) throw new Error(`No start page named ${label}`);
    // (A describe's first, a test's over them, in the order they are given)
    const settings: Record<string, Setting> = Object.assign({}, ...testInfo.annotations.filter((one) => one.type === START_SETTINGS).map((one) => JSON.parse(one.description!)));
    const sourcesLabel = testInfo.annotations.findLast((one) => one.type === START_SOURCES)?.description;
    const sources = sourcesLabel === undefined ? undefined : startSources.get(sourcesLabel);
    if (sourcesLabel !== undefined && sources === undefined) throw new Error(`No start sources named ${sourcesLabel}`);
    let failed = false;
    try {
      if (target === "silverbullet") {
        await watchReloads(page);
        await writePage(name, start);
        const library: Record<string, string> = Object.keys(settings).length ? { [SETTINGS_PAGE]: settingsScript(settings) } : {};
        if (sources !== undefined) {
          library[SOURCES_PAGE] = sources;
          otherPagesOf.set(page, [SOURCES_PAGE]);
        }
        for (const [one, text] of Object.entries(library)) await writePage(one, text);
        // (Space Lua loads the Library pages the server lists as the client starts: listed first, `listedByServer`)
        if (Object.keys(settings).length || sources !== undefined) {
          await listedByServer(server(), Object.keys(library).map((one) => `${one}.md`));
        }
        await page.goto(`/${name}`);
      } else {
        // The page put where the playground keeps its text before it loads, once: a reload later keeps what it holds then
        // (The settings, where the test starts with some)
        await page.addInitScript(
          ([key, started, text, settingsKey, settings]) => {
            if (sessionStorage.getItem(started)) return;
            sessionStorage.setItem(started, "1");
            localStorage.setItem(key, text);
            if (settings) localStorage.setItem(settingsKey, JSON.stringify({ "silverware.table.metadata": true, ...JSON.parse(settings) }));
          },
          [PLAYGROUND_TEXT, PLAYGROUND_STARTED, start, PLAYGROUND_SETTINGS, Object.keys(settings).length ? JSON.stringify(settings) : ""] as const,
        );
        await page.goto("/");
      }
      await ready(page);
      // A page of its own left as `setPage` leaves one: the cursor at its end (SilverBullet), the focus on nothing
      if (start !== sample) await leftAsSet(page);
      await use(page);
      expect(errors, "errors in the page").toEqual([]);
    } catch (e) {
      failed = true;
      throw e;
    } finally {
      if ((failed || testInfo.status !== testInfo.expectedStatus) && log.length) {
        await testInfo.attach("browser console", { body: log.join("\n"), contentType: "text/plain" });
      }
      if (target === "silverbullet") {
        // Closed first, so the page saves nothing after it is gone
        await page.close();
        await rm(join(server().space, `${name}.md`), { force: true });
        await rm(join(server().space, `${SETTINGS_PAGE}.md`), { force: true });
        for (const other of otherPagesOf.get(page) ?? []) await rm(join(server().space, `${other}.md`), { force: true });
        for (const file of otherFilesOf.get(page) ?? []) await rm(join(server().space, file), { force: true });
      }
    }
  },
});

/** The page left as `setPage` leaves it: in SilverBullet the cursor at its end (in a table it would show its markdown), the focus on nothing */
async function leftAsSet(page: Page): Promise<void> {
  if (target === "silverbullet") {
    await page.evaluate(() => {
      const view = (window as unknown as { client: Client }).client.editorView;
      view.dispatch({ selection: { anchor: view.state.doc.length } });
    });
  }
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
}

/** Writes a page into SilverBullet's space, as an edit outside SilverBullet would */
async function writePage(name: string, text: string): Promise<void> {
  const path = join(server().space, `${name}.md`);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text);
}

/**
 * Waits for the page loaded: in SilverBullet its editor and widgets, then (both) its first table enhanced, where it has
 * one. In SilverBullet, opened or loaded anew on a page starting with a table, its cursor put at the page's end, as
 * `setPage` puts it: where SilverBullet puts it, at its start, it is in that table, which shows its markdown, not the
 * table (on any other page left there: at the end of a long page the editor scrolls its first tables out of view)
 */
async function ready(page: Page): Promise<void> {
  if (target === "silverbullet") {
    await expect(page.locator("#sb-editor .cm-editor")).toBeVisible();
    await page.waitForFunction(() => !!(window as unknown as { client?: Client }).client);
    await loaded(page);
    await page.evaluate(() => {
      const view = (window as unknown as { client: Client }).client.editorView;
      const text = view.state.doc.toString();
      if (/^\s*\|/.test(text.split("\n", 1)[0]!)) view.dispatch({ selection: { anchor: text.length } });
    });
  } else await expect(page.locator("#source")).toBeAttached();
  if (/^\s*\|/m.test(await markdown(page))) await expect(table(page)).toBeVisible();
}

/**
 * Makes the page's markdown `text`, as typed over the whole page, and leaves
 * the focus nowhere: the tables are rendered from it, as after any edit
 */
export async function setPage(page: Page, text: string): Promise<void> {
  if (target === "silverbullet") {
    await page.evaluate((text) => {
      const view = (window as unknown as { client: Client }).client.editorView;
      // The cursor at the end: in a table it would show the table's markdown, not the table
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, selection: { anchor: text.length } });
    }, text);
  } else {
    await page.evaluate((text) => {
      const source = document.querySelector<HTMLTextAreaElement>("#source")!;
      source.value = text;
      source.dispatchEvent(new Event("input", { bubbles: true }));
    }, text);
  }
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
}

/** Changes the first `search` in the page's markdown to `replacement`, as another client (or a formula elsewhere) would */
export async function replaceInPage(page: Page, search: string, replacement: string): Promise<void> {
  const text = await markdown(page);
  const at = text.indexOf(search);
  if (at < 0) throw new Error(`"${search}" is not in the page`);
  if (target === "silverbullet") {
    await page.evaluate(
      ({ at, length, replacement }) =>
        (window as unknown as { client: Client }).client.editorView.dispatch({ changes: { from: at, to: at + length, insert: replacement } }),
      { at, length: search.length, replacement },
    );
  } else {
    await page.evaluate(
      ({ at, length, replacement }) => {
        const source = document.querySelector<HTMLTextAreaElement>("#source")!;
        source.value = source.value.slice(0, at) + replacement + source.value.slice(at + length);
        source.dispatchEvent(new Event("input", { bubbles: true }));
      },
      { at, length: search.length, replacement },
    );
  }
}

/** Loads the page anew (what was written saved first), Silverware Table on its tables again */
export async function reload(page: Page): Promise<void> {
  if (target === "silverbullet") {
    await expect.poll(() => page.evaluate(() => (window as unknown as { client: Client }).client.ui.viewState.unsavedChanges)).toBe(false);
  }
  await page.reload();
  await ready(page);
}

/** The settings' page's text: a space-lua block setting each (`config.set`) */
function settingsScript(settings: Record<string, Setting>): string {
  const lines = Object.entries(settings).map(([key, value]) => `config.set(${JSON.stringify(key)}, ${JSON.stringify(value)})`);
  return `\`\`\`space-lua\n${lines.join("\n")}\n\`\`\`\n`;
}

// The playground's sources (playground/playground.ts: kept in step with it), as a script defines them in SilverBullet
export const SAMPLE_SOURCES = [
  "```space-lua",
  "local function tasks()",
  "  return {",
  '    { name = "Write the plan", page = "Projects/Atlas", due = "2025-11-10", done = true, tags = { "planning" } },',
  '    { name = "Review the budget", page = "Projects/Atlas", due = "2025-11-14", done = false, tags = { "money", "review" } },',
  '    { name = "Call the printer", page = "Projects/Beacon", due = "2025-11-12", done = false },',
  '    { name = "Order paper", page = "Projects/Beacon", due = "2025-11-20", done = false, tags = { "money" } },',
  '    { name = "Send the invoice", page = "Projects/Comet", due = "2025-11-08", done = true, tags = { "money" } },',
  "  }",
  "end",
  'silverware.formulas.defineSource({ name = "tasks", columns = { "name", "page", "due", "done", "tags" }, data = tasks })',
  'silverware.formulas.defineSource({ name = "projects", data = function() return { "Atlas", "Beacon", "Comet" } end })',
  "```",
  "",
].join("\n");

/**
 * The sources of the space the tests read (silverware.formulas.defineSource): the
 * playground's are fixed in its code (tasks, projects), SilverBullet's defined
 * by `script` (a page's space-lua block; by default the playground's, alike), written and loaded
 */
export async function defineSources(page: Page, script = SAMPLE_SOURCES): Promise<void> {
  if (target !== "silverbullet") return;
  await setOtherPage(page, SOURCES_PAGE, script);
  await reload(page);
}

/**
 * Writes another page of the space (what formulas and pivots read of other
 * pages): in the playground into its store of pages, in SilverBullet into
 * the space, indexed, gone after the test
 */
export async function setOtherPage(page: Page, name: string, text: string): Promise<void> {
  if (target === "silverbullet") {
    otherPagesOf.set(page, [...(otherPagesOf.get(page) ?? []), name]);
    // There before SilverBullet writes it: it reads a page before writing it, a missing one a 404 in the console (as the settings' page)
    await writePage(name, "");
    await page.evaluate(
      async ({ name, text }) => {
        const { client } = window as unknown as { client: Client };
        const syscall = (call: string, ...args: unknown[]) => client.clientSystem.localSyscall(call, args);
        await syscall("space.writePage", name, text);
        await syscall("mq.send", "indexQueue", `${name}.md`);
        await syscall("mq.awaitEmptyQueue", "indexQueue");
      },
      { name, text },
    );
  } else {
    await page.evaluate(
      ({ name, text }) => {
        const pages = JSON.parse(localStorage.getItem("silverwarePlayground.pages") ?? "{}");
        localStorage.setItem("silverwarePlayground.pages", JSON.stringify({ ...pages, [name]: text }));
      },
      { name, text },
    );
  }
}
const otherPagesOf = new WeakMap<Page, string[]>();

/**
 * Writes a file of the space that is no page (a script's JS module, `Library/…/functions.js`), gone after the test:
 * SilverBullet only, before a page's block imports it (a file new to it, read as imported)
 */
export async function setOtherFile(page: Page, path: string, text: string): Promise<void> {
  if (target !== "silverbullet") return;
  otherFilesOf.set(page, [...(otherFilesOf.get(page) ?? []), path]);
  const at = join(server().space, path);
  await mkdir(dirname(at), { recursive: true });
  await writeFile(at, text);
}
const otherFilesOf = new WeakMap<Page, string[]>();

/** A table enhanced by Silverware Table, by its place on the page (0: Fruit) */
export const table = (page: Page, index = 0): Locator => page.locator('.sb-table-widget[data-testid="swt-table"]').nth(index);

/** A body cell by its row in the markdown (1 the first under the header) and its column */
export const cell = (page: Page, row: number, column: number, index = 0): Locator =>
  table(page, index).locator(`tr[data-swt-row="${row}"] > td`).nth(column);

/** A header cell */
export const header = (page: Page, column: number, index = 0): Locator => table(page, index).locator("table tr").first().locator("th, td").nth(column);

/** The body rows of a table shown */
export const bodyRows = (page: Page, index = 0): Locator => table(page, index).locator("tr[data-swt-row]");

/** A column's body cells as shown */
export const columnCells = (page: Page, column: number, index = 0): Locator => bodyRows(page, index).locator(`> td:nth-child(${column + 1})`);

/** The page's markdown, as its editor has it (SilverBullet's, or the playground's) */
/** Each cell's marks as its looks give them (`data-swt-look`: `cf-fill type-invalid`; none, ""), in order */
export const looksOf = (cells: Locator): Promise<string[]> => cells.evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.swtLook ?? ""));

export const markdown = (page: Page): Promise<string> =>
  target === "silverbullet"
    ? page.evaluate(() => (window as unknown as { client: Client }).client.editorView.state.doc.toString())
    : page.locator("#source").inputValue();

/** The line of the page's text the editor's cursor is on (in the playground, its textarea's) */
export async function cursorLine(page: Page): Promise<string> {
  if (target === "silverbullet") {
    return page.evaluate(() => {
      const view = (window as unknown as { client: Client }).client.editorView;
      return view.state.doc.lineAt(view.state.selection.main.head).text;
    });
  }
  return page.evaluate(() => {
    const source = document.querySelector<HTMLTextAreaElement>("#source")!;
    const start = source.value.lastIndexOf("\n", source.selectionStart - 1) + 1;
    const end = source.value.indexOf("\n", source.selectionStart);
    return source.value.slice(start, end < 0 ? undefined : end);
  });
}

/** A notification shown (SilverBullet's flash notification, or the playground's) with this text */
export const notification = (page: Page, hasText: string | RegExp): Locator =>
  page.locator(target === "silverbullet" ? ".sb-notifications > div" : "#flash > div", { hasText });

/** Closes a notification that stays until closed: SilverBullet's by its ×, the playground's by a click on it */
export async function closeNotification(note: Locator): Promise<void> {
  await (target === "silverbullet" ? note.locator(".sb-notification-dismiss") : note).click();
}

/** Runs `action`, which asks a question to confirm, answers it (`yes`: OK) and gives the question (scripts/ui-test-helpers.ts) */
export const answerConfirm = (page: Page, yes: boolean, action: () => Promise<void>): Promise<string> => answerConfirmOn(page, target === "silverbullet", yes, action);

/** Opens another page of the space as following a link does, from the page open (SilverBullet only: the playground has one page) */
export async function openPage(page: Page, name: string): Promise<void> {
  if (target !== "silverbullet") throw new Error("openPage: SilverBullet only");
  await page.evaluate((name) => (window as unknown as { client: { navigate(ref: { path: string }): Promise<void> } }).client.navigate({ path: `${name}.md` }), name);
  await expect(page).toHaveURL(new RegExp(`/${encodeURI(name)}$`));
}

/**
 * Runs a command by its name and gives SilverBullet's picker it opens (`editor.filterBox`: a dialog of
 * options, one picked by Enter); SilverBullet only, where the init page's Lua defines commands
 */
export async function pickerOfCommand(page: Page, name: string): Promise<Locator> {
  if (target !== "silverbullet") throw new Error("pickerOfCommand: SilverBullet only");
  // Not awaited: the command waits for the picker's answer. What it does after (the page picked opened) the test checks
  // on screen; under load the command may still run as the test ends, its page closed under it, which is no failure
  void page
    .evaluate((name) => (window as unknown as { client: { runCommandByName(name: string): Promise<void> } }).client.runCommandByName(name), name)
    .catch(() => undefined);
  const picker = page.locator("dialog.sb-modal-box");
  await expect(picker).toBeVisible();
  return picker;
}

/** Checks that the editor's navigation was asked to open a page (the playground only says it would) */
export async function expectNavigatedTo(page: Page, name: string): Promise<void> {
  if (target === "silverbullet") await expect(page).toHaveURL(new RegExp(`/${encodeURI(name)}$`));
  else await expect(notification(page, `would open ${name}`)).toBeVisible();
}

/** The open menu (Silverware Table's own: the toolbar's, a cell's, a grip's) */
export const menu = (page: Page): Locator => page.getByTestId("swt-popup");

export const menuTitle = (page: Page): Locator => menu(page).getByTestId("swt-menu-title");

/**
 * Runs `action`, which writes the table, and waits until the table is
 * rendered anew and enhanced: its <table> marked before is gone, the new one
 * has its rows numbered. What is checked after it is the new rendering's, not
 * the one the write replaced.
 */
export async function rendersAnew(page: Page, action: () => Promise<unknown>, index = 0): Promise<void> {
  await markTable(page, index);
  await action();
  await expect(page.locator("table[data-test-old]")).toHaveCount(0);
  await expect(table(page, index).locator("table:not([data-test-old]) tr[data-swt-row]").first()).toBeAttached();
}

/**
 * Lets what an action started finish (a write, a table rendered anew: a few
 * frames), so a check that nothing happened is not made before it would have
 */
export async function settled(page: Page): Promise<void> {
  for (let i = 0; i < 3; i++) await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
}

/** Marks a table's <table> as rendered now: `table[data-test-old]` is gone once it is rendered anew */
export async function markTable(page: Page, index = 0): Promise<void> {
  await table(page, index).locator("table").evaluate((t) => t.setAttribute("data-test-old", ""));
}


/**
 * Where an element rests: its box the same before and after two frames (what
 * a frame after a change places is placed: a tab moved after a scroll, a
 * sheet's tables put on its grid), so a point taken from it is still where it
 * was when the pointer gets there; waited for, never a time
 */
export async function stableBox(target: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  let box: { x: number; y: number; width: number; height: number } | null = null;
  await expect
    .poll(async () => {
      const before = await target.boundingBox();
      await target.page().evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      box = await target.boundingBox();
      return before !== null && box !== null && before.x === box.x && before.y === box.y && before.width === box.width && before.height === box.height;
    })
    .toBe(true);
  return box!;
}

/** An element's centre, once laid out (`boxOf`: drawn anew meanwhile, as the toolbar's buttons are as it is placed, it has none for a moment) */
export async function center(target: Locator): Promise<{ x: number; y: number }> {
  const box = await boxOf(target);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/**
 * A mouse drag from an element (its centre) to an element or a point, in
 * steps (Silverware Table follows the moves); `release` false: the button stays
 * down, for checks while dragging (then Esc or page.mouse.up())
 */
export async function drag(page: Page, from: Locator, to: Locator | { x: number; y: number }, { release = true } = {}): Promise<void> {
  const a = await center(from);
  const b = "x" in to ? to : await center(to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 8 });
  if (release) await page.mouse.up();
}

/** The pointer on a cell, and the grips there (the grips follow the cell hovered) */
/**
 * A table's icon by its name (Sheet view, Full screen), its toolbar shown:
 * in the toolbar's row of names (the toolbarNames setting), else in its ⋯
 * menu (the table's before its title, the sheet's in its first row), opened for it
 */
export async function tableIcon(page: Page, label: string): Promise<Locator> {
  const inBar = shownBar(page).locator(`button[aria-label="${label}"]`);
  if (await inBar.count()) return barButton(page, label);
  if (!(await page.getByTestId("swt-popup").count())) await shownBar(page).locator("button[aria-label='More']").click();
  return page.locator("[data-testid='swt-popup'] [data-testid='swt-menu-item']").filter({ hasText: new RegExp(`^${label}$`) });
}

/** The table's toolbar shown: its ⋯ there to reach (folded over a header, the rest of it hidden till then) */
export const shownBar = (page: Page): Locator => page.getByTestId("swt-bar").filter({ has: page.getByRole("button", { name: "More", exact: true }) });

/**
 * A button of the table's toolbar shown, as a user reaches it: where the toolbar is folded to its ⋯ over a header with
 * no room above it (held at the view's top, a table at the page's top), unfolded first by the ⋯ hovered, or tapped on a
 * phone
 */
export async function barButton(page: Page, label: string): Promise<Locator> {
  const bar = shownBar(page);
  const more = bar.getByRole("button", { name: "More", exact: true });
  await expect(more).toBeVisible();
  if (await bar.evaluate((b) => b.hasAttribute("data-swt-folded") && !b.hasAttribute("data-swt-unfolded"))) {
    if (await onPhone(page)) await tap(page, more);
    else await more.hover();
  }
  const button = bar.locator(`button[aria-label="${label}"]`);
  await expect(button).toBeVisible();
  return button;
}

export async function hoverCell(page: Page, target: Locator): Promise<void> {
  await target.hover();
  await expect(page.getByTestId("swt-grip").or(page.getByTestId("swt-grip-column")).filter({ visible: true }).first()).toBeVisible();
}

/** A touch held still on an element past the core's long press, through Chrome's touch events */
export async function longPress(page: Page, target: Locator, at?: { readonly x: number; readonly y: number }): Promise<void> {
  // (At its centre, or at a point of it: `at` from its top left)
  const { x, y } = at ? await boxOf(target).then((box) => ({ x: box.x + at.x, y: box.y + at.y })) : await center(target);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  // Time is what a long press is: held a little past the threshold
  await page.waitForTimeout(LONG_PRESS_MS + 250);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

/**
 * A touch held still at a point past the core's long press, then moved sideways by `by` px and lifted, through
 * Chrome's touch events (a drag started late: what a long press would open must not come)
 */
export async function heldThenSwiped(page: Page, x: number, y: number, by: number): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  // Time is what a long press is: held a little past the threshold
  await page.waitForTimeout(LONG_PRESS_MS + 250);
  for (let i = 1; i <= 10; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + (by * i) / 10, y }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

/** A tap on an element */
export async function tap(page: Page, target: Locator): Promise<void> {
  const { x, y } = await center(target);
  await page.touchscreen.tap(x, y);
}

// As a user on each device presses (the baselines open their parts so: a desktop hovers, right-clicks and clicks, a
// phone taps and long-presses; `onPhone` and `press` shared, scripts/ui-test-helpers.ts)

/** The table's toolbar shown on a cell: by a hover, by a tap on a phone */
export async function barOn(page: Page, target: Locator): Promise<Locator> {
  if (await onPhone(page)) await tap(page, target);
  else await hoverCell(page, target);
  const bar = shownBar(page);
  await expect(bar).toBeVisible();
  return bar;
}

/** An action of the toolbar: its icon where it is there, else its entry in the ⋯ menu */
export async function barAction(page: Page, label: string): Promise<void> {
  const bar = await barOn(page, cell(page, 1, 0));
  const icon = bar.locator(`button[aria-label="${label}"]`);
  if (await icon.count()) return press(page, icon);
  await press(page, bar.getByRole("button", { name: "More", exact: true }));
  await press(page, menu(page).getByTestId("swt-menu-item").filter({ hasText: new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`) }).first());
}

/** A column's or a cell's menu, as a user opens it: a right click, a long press on a phone */
export async function menuOf(page: Page, target: Locator): Promise<void> {
  // (Pressed at a point near its top left: a menu opens at the press, so its place against the element holds whatever
  // the element's size)
  if (await onPhone(page)) await longPress(page, target, PRESS_AT);
  else await target.click({ button: "right", position: PRESS_AT });
  await expect(menu(page)).toBeVisible();
}

/** Where `menuOf` presses an element: near its top left, clear of a cell's grips at its edges */
const PRESS_AT = { x: 24, y: 12 } as const;

/** A cell edited as a user starts it: selected by a press, then Enter; on a phone, which has no Enter to press, a second tap */
export async function editCell(page: Page, target: Locator): Promise<void> {
  await press(page, target);
  if (await onPhone(page)) await press(page, target);
  else await page.keyboard.press("Enter");
  await expect(page.getByTestId("swt-cell-editor")).toBeFocused();
}

/** The color painted at a point of the page, as the screen shows it (what a rule of more weight hid is not there) */
export async function paintedAt(page: Page, x: number, y: number): Promise<string> {
  const shot = (await page.screenshot({ clip: { x: Math.round(x), y: Math.round(y), width: 1, height: 1 } })).toString("base64");
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    return Array.from(ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)).join(",");
  }, shot);
}
