/// <reference types="node" />
// What the database's interaction tests share. A database is drawn by
// SilverBullet's code widget, which the playground has not: these tests run
// against a real SilverBullet only (npm run test:ui:sb), the committed
// silverware-database.js deployed, and are skipped on the playground. A
// test's pages are written into its worker's space (UiDatabase/<test>/…) with
// two views of its own (defined by Space Lua, as a user's are), opened, and
// removed after.
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test as base, expect, type Page, type Locator } from "@playwright/test";
import {
  boxOf,
  commandDefined,
  editorLoaded,
  expectNoPageErrorsYet,
  followPageScroll,
  hostCursorAtTheEnd,
  hostKeyboardHidden,
  hostSeesHardwareKeyboard,
  ON_TOP,
  onPhone,
  onTopAt,
  pageErrors,
  press,
  reloadSpaceLua,
  scrollPage,
} from "../../scripts/ui-test-helpers.ts";

export { boxOf, editorLoaded, expectNoPageErrorsYet, followPageScroll, hostCursorAtTheEnd, hostKeyboardHidden, hostSeesHardwareKeyboard, ON_TOP, onPhone, onTopAt, press, reloadSpaceLua, scrollPage };
import { configFile, silverbulletServer } from "../../scripts/silverbullet-servers.ts";
import { loaded, watchReloads } from "../../scripts/silverbullet-loaded.ts";

export { expect };

export const onSilverBullet = process.env.SW_TARGET === "silverbullet";
const server = () => silverbulletServer(test.info().parallelIndex, process.env.SW_SB_SPACE ?? "");
const FOLDER = "UiDatabase";

/** The views the tests define (a function given HELPERS, as a definition may be): the items' names with a button adding one, and how many items there are */
const VIEWS = `export default (HELPERS) => [
  {
    name: "names",
    label: "Names",
    icon: "N",
    render(host, element) {
      const draw = () => {
        const add = Object.assign(document.createElement("button"), { textContent: "Add", className: "test-add" });
        add.addEventListener("click", () => void host.create({ name: "Added " + Date.now() }));
        element.replaceChildren(...host.items.map((item) => Object.assign(document.createElement("div"), { textContent: item.name, className: "test-item" })), add);
      };
      draw();
      return { update: draw };
    },
  },
  {
    name: "count",
    label: "Count",
    icon: "#",
    render(host, element) {
      element.replaceChildren(Object.assign(document.createElement("p"), { textContent: host.items.length + " of " + host.total, className: "test-count", title: "helpers: " + typeof HELPERS.editValue }));
    },
  },
];
`;

/** The types the tests define (given HELPERS): stars for a number from 1 to 5, and one whose text always fails */
const TYPES = `export default (HELPERS) => [
  {
    name: "stars",
    label: "Stars",
    validate: (value) => (HELPERS.isEmpty(value) || (Number.isInteger(value) && value >= 1 && value <= 5) ? undefined : "1 to 5"),
    text: (value) => (Number.isInteger(value) && value >= 1 && value <= 5 ? "★".repeat(value) : HELPERS.keptText(value)),
    parse: (text) => (text.trim() === "" ? { value: null } : /^[1-5]$/.test(text.trim()) ? { value: Number(text.trim()) } : { problem: "1 to 5" }),
  },
  {
    name: "broken",
    label: "Broken",
    validate: () => undefined,
    text: () => {
      throw new Error("no text");
    },
    parse: (text) => ({ value: text }),
  },
];
`;

/** A database's root page, of the version the store writes */
export const root = (id: string, name: string) =>
  `---\ntags: [db-root]\n_database:\n  id: ${id}\n  name: ${name}\n  version: 1\n  properties:\n    status: { type: select, label: Status, options: [Todo, Done] }\n---\n`;

/** An item's page */
export const item = (status: string, rank: string) => `---\ntags: [db]\nstatus: ${status}\n_database:\n  rank: ${rank}\n---\n`;

export type Space = {
  /** The folder of this test's pages in the space (`UiDatabase/<test>`) */
  readonly folder: string;
  /** Pages written (by their names under the folder), and files beside them (a name with its extension), the page `open` of them opened, the test's views defined */
  open(pages: Readonly<Record<string, string>>, open: string, files?: Readonly<Record<string, Uint8Array | string>>): Promise<void>;
  /** A page's text as saved (its name under the folder); undefined where there is none */
  saved(name: string): Promise<string | undefined>;
  /** The space's configuration page as saved (the settings dialog writes it; put back as it was after the test) */
  config(): Promise<string | undefined>;
  /** Whether a file is in the space (its name under the folder, with its extension) */
  hasFile(name: string): boolean;
};

/**
 * Tests get `page` and `space`: an error in the page fails the test.
 * SilverBullet indexes a space as it first loads, before its Space Lua runs:
 * the page is loaded again once, so the test's views are defined.
 */
export const test = base.extend<{ space: Space }>({
  page: async ({ page }, use) => {
    test.skip(!onSilverBullet, "a database is drawn by SilverBullet's code widget: tested against SilverBullet only");
    const errors = pageErrors(page);
    try {
      await use(page);
      expect(errors, "errors in the page").toEqual([]);
    } finally {
      await page.close();
    }
  },
  space: async ({ page }, use) => {
    const folder = `${FOLDER}/${test.info().title.replace(/[^\w ]/g, "").slice(0, 40).trim()}`;
    const path = (name: string) => join(server().space, folder, `${name}.md`);
    const configPath = configFile(server().space);
    const scriptPath = join(server().space, "Library", folder, "Views.md");
    const configBefore = existsSync(configPath) ? await readFile(configPath, "utf8") : undefined;
    await use({
      folder,
      open: async (pages, open, files = {}) => {
        const views = join(server().space, folder, "views.js");
        await mkdir(dirname(views), { recursive: true });
        await writeFile(views, VIEWS);
        await writeFile(join(server().space, folder, "types.js"), TYPES);
        const lua = `\`\`\`space-lua\nsilverware.database.defineViews(js.importFromSpace("${folder}/views.js"))\nsilverware.database.defineTypes(js.importFromSpace("${folder}/types.js"))\n\`\`\`\n`;
        // Under Library/: SilverBullet after 2.12.1 runs space-lua only there
        await mkdir(dirname(scriptPath), { recursive: true });
        await writeFile(scriptPath, `# Views\n\n${lua}`);
        for (const [name, text] of Object.entries(pages)) {
          await mkdir(dirname(path(name)), { recursive: true });
          await writeFile(path(name), text);
        }
        for (const [name, content] of Object.entries(files)) {
          const file = join(server().space, folder, name);
          await mkdir(dirname(file), { recursive: true });
          await writeFile(file, content);
        }
        await watchReloads(page);
        await page.goto(`http://127.0.0.1:${server().port}/${folder}/${open}`);
        await page.waitForFunction(() => !!(window as unknown as { client?: { editorView?: unknown } }).client?.editorView);
        // Once the index has the views' Space Lua block: loaded again, it runs. Its first index complete first: loaded
        // again while it indexes, SilverBullet keeps the pages queued then unanswered and indexes them again once their
        // time runs out (its queue's ack timeout, some 10 s later), its index busy meanwhile, so a database whose root
        // page was not indexed as its block was drawn said "No database" past a test's waits
        await loaded(page);
        await waitForIndex(page, "space-lua", `Library/${folder}/Views@`);
        await page.reload();
        await page.waitForFunction(() => !!(window as unknown as { client?: { editorView?: unknown } }).client?.editorView);
        // (The page loaded whole: what SilverBullet draws again once its index is complete drawn by then)
        await loaded(page);
        // Each database's place drawn: SilverBullet after 2.12.1 renders its widgets anew as they are ready, each place's
        // element empty until its data is read (a test measuring it meanwhile found a block of no height, its lines bare)
        await expect(page.locator(".swd-place:empty")).toHaveCount(0);
      },
      saved: async (name) => (existsSync(path(name)) ? (await readFile(path(name), "utf8")).replace(/\r\n/g, "\n") : undefined),
      config: async () => (existsSync(configPath) ? (await readFile(configPath, "utf8")).replace(/\r\n/g, "\n") : undefined),
      hasFile: (name) => existsSync(join(server().space, folder, name)),
    });
    // (The page closed first: an open client would take Library/Config written under it for a change of its own)
    await page.close();
    await rm(join(server().space, folder), { recursive: true, force: true });
    await rm(join(server().space, "Library", folder), { recursive: true, force: true });
    if (configBefore === undefined) await rm(configPath, { force: true });
    else await writeFile(configPath, configBefore);
  },
});

/** The page open's text, as its editor has it */
export function editorText(page: Page): Promise<string> {
  return page.evaluate(() => (window as unknown as { client: { editorView: { state: { doc: { toString(): string } } } } }).client.editorView.state.doc.toString());
}

/** A command run as the palette would, once Space Lua has defined it (it loads after the page) */
export async function runCommand(page: Page, name: string): Promise<void> {
  type Client = { runCommandByName(name: string): Promise<void> };
  await commandDefined(page, name);
  await page.evaluate((command) => void (window as unknown as { client: Client }).client.runCommandByName(command), name);
}

/** Waits until the index has an object of `tag` holding `text` (its page's name, a block's ref): asked of the index itself, not of Space Lua, which loads after the page */
export async function waitForIndex(page: Page, tag: string, text: string): Promise<void> {
  type Client = { clientSystem: { localSyscall(name: string, args: unknown[]): Promise<unknown> } };
  await expect
    .poll(async () => {
      const found = await page.evaluate((one) => (window as unknown as { client: Client }).client.clientSystem.localSyscall("index.queryLuaObjects", [one, {}]), tag);
      return Array.isArray(found) && found.some((object) => JSON.stringify(object).includes(text));
    })
    .toBe(true);
}

/**
 * A markdown field's text, whoever draws it: the stand-in's `<textarea>`, or Silverware Editor's editor where it is
 * installed (the tests' spaces have every plugin: its state in its shadow root)
 */
export function fieldText(field: Locator): Promise<string> {
  return field.evaluate((root: HTMLElement) => {
    if (root instanceof HTMLTextAreaElement) return root.value;
    // (Its state's text: its lines show the markdown otherwise, marks hidden, a task's checkbox)
    const content = (root.shadowRoot ?? root).querySelector(".cm-content") as (Element & { cmTile?: { view?: { state: { doc: { toString(): string } } } } }) | null;
    const text = content?.cmTile?.view?.state.doc.toString();
    if (text === undefined) throw new Error("no editor's state in the field");
    return text;
  });
}

/** Whether a markdown field takes typing: not read only, its content read (`data-reading` gone) */
export async function fieldReady(field: Locator): Promise<boolean> {
  return field.evaluate((root: HTMLElement) => root.dataset.reading === undefined && !(root instanceof HTMLTextAreaElement && root.readOnly));
}

/** The editor's caret put at the page's end */
export async function caretAtEnd(page: Page): Promise<void> {
  await page.evaluate(() => {
    const view = (window as unknown as { client: { editorView: { state: { doc: { length: number } }; dispatch(spec: unknown): void } } }).client.editorView;
    view.dispatch({ selection: { anchor: view.state.doc.length } });
  });
}
