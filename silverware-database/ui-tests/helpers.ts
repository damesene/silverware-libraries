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
  editorLoaded,
  expectNoPageErrorsYet,
  focusedFieldAndSeen,
  followPageScroll,
  hostCursorAtTheEnd,
  hostKeyboardHidden,
  hostSeesHardwareKeyboard,
  laidAboveWindowBottom,
  listedByServer,
  ON_TOP,
  onPhone,
  onTopAt,
  pageErrors,
  press,
  reloadSpaceLua,
  scrollPage,
  standInKeyboardDown,
  standInKeyboardRisen,
  standInVirtualKeyboard,
  typeByOnScreenKeyboard,
  waitForIndex,
} from "../../scripts/ui-test-helpers.ts";

export { boxOf, editorLoaded, expectNoPageErrorsYet, focusedFieldAndSeen, followPageScroll, hostCursorAtTheEnd, hostKeyboardHidden, hostSeesHardwareKeyboard, laidAboveWindowBottom, ON_TOP, onPhone, onTopAt, press, reloadSpaceLua, scrollPage, standInKeyboardDown, standInKeyboardRisen, standInVirtualKeyboard, typeByOnScreenKeyboard, waitForIndex };
import { configFile, silverbulletServer } from "../../scripts/silverbullet-servers.ts";
import { loaded, watchReloads } from "../../scripts/silverbullet-loaded.ts";

export { expect };

export const onSilverBullet = process.env.SW_TARGET === "silverbullet";
const server = () => silverbulletServer(test.info().parallelIndex, process.env.SW_SB_SPACE ?? "");
const FOLDER = "UiDatabase";

/** The views the tests define (a function given HELPERS, as views are given): the items' names with a button adding one, and how many items there are */
const VIEWS = `export default ({ h }) => [
  {
    name: "names",
    label: "Names",
    icon: "N",
    component: ({ host }) =>
      h("div", null,
        host.items.value.map((item) => h("div", { key: item.key, class: "test-item" }, item.name)),
        h("button", { type: "button", class: "test-add", onClick: () => void host.create({ name: "Added " + Date.now() }) }, "Add")),
  },
  {
    name: "count",
    label: "Count",
    icon: "#",
    component: ({ host }) => h("p", { class: "test-count", title: "helpers: " + typeof h }, host.items.value.length + " of " + host.total.value),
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
// A value's editor of any kind (each its own test id), what a test reads as "an editor open there"
const EDITOR_KINDS = ["swd-editor", "swd-editor-typed", "swd-editor-choices", "swd-editor-link", "swd-editor-documents", "swd-editor-files", "swd-link-address", "swd-link-text"];
export const anyEditor = (scope: Page | Locator): Locator => scope.locator(EDITOR_KINDS.map((id) => `[data-testid="${id}"]`).join(", "));

export const root = (id: string, name: string) =>
  `---\ntags: [db-root]\n_database:\n  id: ${id}\n  name: ${name}\n  version: 1\n  properties:\n    status: { type: select, label: Status, options: [Todo, Done] }\n---\n`;

/** An item's page */
export const item = (status: string, rank: string) => `---\ntags: [db]\nstatus: ${status}\n_database:\n  rank: ${rank}\n---\n`;

export type Space = {
  /** The folder of this test's pages in the space (`UiDatabase/<test>`) */
  readonly folder: string;
  /**
   * Pages written (by their names under the folder), and files beside them (a name with its extension: `views.js` the
   * test's own views in place of the suite's), pages under `Library/` (by their names under its folder: their
   * `space-lua` run), the page `open` of them opened, the test's views defined
   */
  open(pages: Readonly<Record<string, string>>, open: string, files?: Readonly<Record<string, Uint8Array | string>>, library?: Readonly<Record<string, string>>): Promise<void>;
  /** A page's text as saved (its name under the folder); undefined where there is none */
  saved(name: string): Promise<string | undefined>;
  /** The space's configuration page as saved (the settings dialog writes it; put back as it was after the test) */
  config(): Promise<string | undefined>;
  /** Whether a file is in the space (its name under the folder, with its extension) */
  hasFile(name: string): boolean;
};

// The errors a test expects in its page (a view of its own failing on purpose, logged by Silverware Database), by page
const expectedErrors = new WeakMap<Page, RegExp>();

/**
 * A page written as by another client (SilverBullet's own `space.writePage`, in the page): what the database learns of
 * by the index, as of a change made elsewhere. `name` the page's whole name
 */
export async function writtenElsewhere(page: Page, name: string, text: string): Promise<void> {
  type Client = { clientSystem: { localSyscall(name: string, args: unknown[]): Promise<unknown> } };
  await page.evaluate(([name, text]) => (window as unknown as { client: Client }).client.clientSystem.localSyscall("space.writePage", [name, text]).then(() => undefined), [name, text] as const);
}

/** An error the test causes on purpose (a view of its own failing, which Silverware Database logs): not a failure of it */
export function expectPageErrors(page: Page, matching: RegExp): void {
  expectedErrors.set(page, matching);
}

/**
 * Tests get `page` and `space`: an error in the page fails the test, but those it expects (`expectPageErrors`).
 */
export const test = base.extend<{ space: Space }>({
  page: async ({ page }, use) => {
    test.skip(!onSilverBullet, "a database is drawn by SilverBullet's code widget: tested against SilverBullet only");
    const errors = pageErrors(page);
    try {
      await use(page);
      expect(
        errors.filter((one) => !expectedErrors.get(page)?.test(one)),
        "errors in the page",
      ).toEqual([]);
    } finally {
      await page.close();
    }
  },
  space: async ({ page }, use) => {
    const folder = `${FOLDER}/${test.info().title.replace(/[^\w ]/g, "").slice(0, 40).trim()}`;
    const path = (name: string) => join(server().space, folder, `${name}.md`);
    const configPath = configFile(server().space);
    const configBefore = existsSync(configPath) ? await readFile(configPath, "utf8") : undefined;
    await use({
      folder,
      open: async (pages, open, files = {}, library = {}) => {
        // Every file the test has, by its path in the space: written, then listed by the server before the page opens
        const written: Record<string, string | Uint8Array> = {
          [`${folder}/views.js`]: VIEWS,
          [`${folder}/types.js`]: TYPES,
          // Under Library/: SilverBullet after 2.12.1 runs space-lua only there
          [`Library/${folder}/Views.md`]: `# Views\n\n\`\`\`space-lua\nsilverware.database.defineViews(js.importFromSpace("${folder}/views.js"))\nsilverware.database.defineTypes(js.importFromSpace("${folder}/types.js"))\n\`\`\`\n`,
          ...Object.fromEntries(Object.entries(pages).map(([name, text]) => [`${folder}/${name}.md`, text])),
          ...Object.fromEntries(Object.entries(files).map(([name, content]) => [`${folder}/${name}`, content])),
          ...Object.fromEntries(Object.entries(library).map(([name, text]) => [`Library/${folder}/${name}.md`, text])),
        };
        for (const [name, content] of Object.entries(written)) {
          const file = join(server().space, name);
          await mkdir(dirname(file), { recursive: true });
          await writeFile(file, content);
        }
        // (SilverBullet 3.0 loads the Library pages the server lists as the client starts, the views' and types' script
        // among them: one load has them, once the server lists them)
        await listedByServer(server(), Object.keys(written));
        await watchReloads(page);
        await page.goto(`http://127.0.0.1:${server().port}/${folder}/${open}`);
        await page.waitForFunction(() => !!(window as unknown as { client?: { editorView?: unknown } }).client?.editorView);
        // (The page loaded whole: what SilverBullet draws again once its first index is complete drawn by then)
        await loaded(page);
        // Each database's place drawn: SilverBullet after 2.12.1 renders its widgets anew as they are ready, each place's
        // element empty until its data is read (a test measuring it meanwhile found a block of no height, its lines bare)
        await expect(page.locator("[data-testid='swd-place']:empty")).toHaveCount(0);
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

export { editorText } from "../../scripts/ui-test-helpers.ts";

export { runCommand } from "../../scripts/ui-test-helpers.ts";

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

export { fieldReady } from "../../scripts/ui-test-helpers.ts";

/** The editor's caret put at the page's end */
export async function caretAtEnd(page: Page): Promise<void> {
  await page.evaluate(() => {
    const view = (window as unknown as { client: { editorView: { state: { doc: { length: number } }; dispatch(spec: unknown): void } } }).client.editorView;
    view.dispatch({ selection: { anchor: view.state.doc.length } });
  });
}

/** A database of ten text properties and an item (Fix login) of a long content: its peek taller than the window */
export function longItemPages(): Record<string, string> {
  const properties = Array.from({ length: 10 }, (_, at) => `    p${at}: { type: text, label: Property ${at} }`).join("\n");
  const content = Array.from({ length: 60 }, (_, at) => `Line ${at} of the content.`).join("\n\n");
  return {
    Page: "# Page\n\n```silverware-database\nid: tasks\nview: list\n```\n",
    "Page/db-tasks": `---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n${properties}\n---\n`,
    "Page/db-tasks/Fix login": `${item("Todo", "a0")}${content}\n`,
  };
}

/** The peek's places the scenarios scroll it to: its top, its rows under its top held there, its middle, its end */
export async function peekScrollPlaces(page: Page): Promise<number[]> {
  return page.evaluate(() => {
    const scroll = document.querySelector<HTMLElement>("[data-testid='swd-peek-scroll']")!;
    const top = document.querySelector("[data-testid='swd-peek-top']")!.getBoundingClientRect();
    const rows = document.querySelector("[data-testid='swd-peek-props-box']")!.getBoundingClientRect();
    const most = scroll.scrollHeight - scroll.clientHeight;
    // (Its rows' top laid half way down its top: rows under it, rows still in view)
    const underTop = Math.round(scroll.scrollTop + rows.top - (top.top + top.height / 2));
    return [0, underTop, Math.round(most / 2), most];
  });
}

/**
 * The peek scrolled to a place, read there: the properties' grips its top held there overlaps (each by its property's
 * key), those of them seen past it (what is drawn where the top overlaps a grip differs as the grip is hidden: each grip
 * drawn as hovered first, as a phone always shows it), and its content's box against its text (Silverware Editor's
 * content, in its shadow root), with its ground
 */
export async function peekScrolledTo(page: Page, place: number) {
  const read = await page.evaluate((to) => {
    const scroll = document.querySelector<HTMLElement>("[data-testid='swd-peek-scroll']")!;
    scroll.scrollTop = to;
    const held = document.querySelector("[data-testid='swd-peek-top']")!.getBoundingClientRect();
    // (Each grip's part the top overlaps, within the window)
    const under = [...document.querySelectorAll<HTMLElement>("[data-testid='swd-peek-grip']")].flatMap((grip) => {
      const box = grip.getBoundingClientRect();
      const y = Math.max(box.top, held.top, 0);
      const bottom = Math.min(box.bottom, held.bottom);
      if (bottom - y < 2) return [];
      const clip = { x: Math.floor(box.left), y: Math.floor(y), width: Math.ceil(box.width), height: Math.floor(bottom - y) };
      return [{ key: grip.closest<HTMLElement>("[data-testid='swd-peek-row']")!.dataset.property!, clip }];
    });
    const body = document.querySelector<HTMLElement>("[data-testid='swd-peek-body']")!;
    const box = body.getBoundingClientRect();
    const text = (body.shadowRoot ?? body).querySelector(".cm-content")!.getBoundingClientRect();
    return {
      under,
      content: { top: Math.round(box.top), bottom: Math.round(box.bottom) },
      text: { top: Math.round(text.top), bottom: Math.round(text.bottom) },
      ground: getComputedStyle(body).backgroundColor,
    };
  }, place);
  const shown = await page.addStyleTag({ content: "[data-testid='swd-peek-grip'] { opacity: 0.7 !important; }" });
  const drawn = [];
  for (const { clip } of read.under) drawn.push(await page.screenshot({ clip, caret: "hide", animations: "disabled" }));
  const hidden = await page.addStyleTag({ content: "[data-testid='swd-peek-grip'] { visibility: hidden !important; }" });
  const gripsPastTop: string[] = [];
  for (const [at, { key, clip }] of read.under.entries()) {
    if (!(await page.screenshot({ clip, caret: "hide", animations: "disabled" })).equals(drawn[at]!)) gripsPastTop.push(key);
  }
  await Promise.all([shown, hidden].map((tag) => tag.evaluate((element) => (element as Element).remove())));
  return { gripsUnderTop: read.under.length, gripsPastTop, content: read.content, text: read.text, ground: read.ground };
}
