/// <reference types="node" />
// What Silverware Icons' interaction tests share. On the playground its page
// (icons.html): the picker in a panel, as a plugin opens it, and the icon
// picked drawn as the plugins draw it. Against SilverBullet (the committed
// silverware-icons.js deployed) a page of its worker's space, written for the
// test (UiIcons/<name>) and removed after: the API page's API from Space Lua.
// The picker in a plugin's own place is tested by that plugin's tests.
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test as base, expect, type Locator, type Page } from "@playwright/test";
import { silverbulletServer } from "../../scripts/silverbullet-servers.ts";
import { silverBulletsOwnError } from "../../scripts/silverbullet-noise.ts";
import { listedByServer, reloadSpaceLua } from "../../scripts/ui-test-helpers.ts";

export { expect, reloadSpaceLua };

export const onSilverBullet = process.env.SW_TARGET === "silverbullet";
const server = () => silverbulletServer(test.info().parallelIndex, process.env.SW_SB_SPACE ?? "");
const FOLDER = "UiIcons";

/**
 * Tests get `page` (on the playground its page open, the browser's storage of
 * before cleared) and `open(text)` (against SilverBullet: a page of that text
 * opened); an error in the page fails the test
 */
export const test = base.extend<{ open: (text: string) => Promise<void> }>({
  page: async ({ page }, use) => {
    const errors: string[] = [];
    // (Read by its stack: SilverBullet's own, as it starts, thrown in its client alone)
    page.on("pageerror", (e) => void (silverBulletsOwnError(e.stack ?? e.message) || errors.push(e.message)));
    page.on("console", (m) => {
      // (SilverBullet answers what it looks for and does not find with a 404, which the page logs)
      if (m.type() === "error" && !/404/.test(m.text()) && !silverBulletsOwnError(m.text())) errors.push(m.text());
    });
    try {
      if (!onSilverBullet) {
        await page.goto("icons.html");
        await page.evaluate(() => localStorage.clear());
        await page.reload();
        await expect(picker(page).getByRole("listbox").getByRole("option").first()).toBeVisible();
      }
      await use(page);
      expect(errors, "errors in the page").toEqual([]);
    } finally {
      await page.close();
      if (onSilverBullet) {
        await rm(join(server().space, FOLDER), { recursive: true, force: true });
        // (A test's own files of Space Lua, under the real Library/: `inLibrary`)
        await rm(join(server().space, "Library", FOLDER), { recursive: true, force: true });
      }
    }
  },
  open: async ({ page }, use) => {
    await use(async (text) => {
      const name = `${FOLDER}/${test.info().title.replace(/[^\w ]/g, "").slice(0, 40).trim()}`;
      const path = join(server().space, `${name}.md`);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, text);
      await page.goto(`http://127.0.0.1:${server().port}/${name}`);
    });
  },
});

/** The playground's picker */
export const picker = (page: Page): Locator => page.locator("#picker").getByTestId("swi-picker");

/**
 * The values of the icons listed, in order: the list drawn in view alone (its rows round its scroll), read through as it
 * is scrolled down a view at a time, each icon by its place (its id's number), then scrolled back where it was
 */
export function shownValues(page: Page): Promise<string[]> {
  return picker(page)
    .getByRole("listbox")
    .evaluate(async (list) => {
      const found = new Map<number, string>();
      const read = () => {
        for (const item of list.querySelectorAll<HTMLElement>('[role="option"]')) found.set(Number(/-(\d+)$/.exec(item.id)?.[1]), item.dataset.swiValue ?? "");
      };
      // (Its rows there drawn as it tells its scroll)
      const scrollTo = async (top: number) => {
        if (Math.abs(list.scrollTop - top) < 1) return;
        const scrolled = new Promise((done) => list.addEventListener("scroll", done, { once: true }));
        list.scrollTop = top;
        await scrolled;
      };
      const was = list.scrollTop;
      await scrollTo(0);
      read();
      while (list.scrollTop + list.clientHeight < list.scrollHeight - 1) {
        const before = list.scrollTop;
        await scrollTo(Math.min(list.scrollTop + list.clientHeight, list.scrollHeight - list.clientHeight));
        read();
        // (Held where it is: at its end)
        if (list.scrollTop <= before) break;
      }
      await scrollTo(was);
      return [...found].sort(([a], [b]) => a - b).map(([, value]) => value);
    });
}

/**
 * Whether the rows drawn reach the bottom of the list's view (or the rows' end, where they end above it): the rows
 * counted against the list's height as laid out now, with what each says for a failure's message
 */
export function rowsCoverView(page: Page): Promise<{ covered: boolean; rows: number; drawnTo: number; needed: number }> {
  return picker(page)
    .getByRole("listbox")
    .evaluate((list) => {
      const rows = list.querySelector<HTMLElement>('[data-testid="swi-rows"]');
      if (!rows) return { covered: false, rows: 0, drawnTo: 0, needed: list.clientHeight };
      // (All in the page's coordinates as drawn, then from the rows' top: the drawn rows' bottom, the view's, at most the rows' end)
      const at = rows.getBoundingClientRect();
      const drawnTo = Math.max(0, ...[...rows.children].map((row) => row.getBoundingClientRect().bottom - at.top));
      const viewBottom = list.getBoundingClientRect().top + list.clientTop + list.clientHeight;
      const needed = Math.min(at.height, viewBottom - at.top);
      return { covered: drawnTo >= needed - 1, rows: rows.children.length, drawnTo, needed };
    });
}

/**
 * Files written under the space's real Library/ (`Library/UiIcons/<name>`, where SilverBullet runs Space Lua), removed
 * after the test; Space Lua loaded again to take a new block (`reloadSpaceLua`). Each waits until the server lists it as
 * written: Space Lua, loading as the page opens, takes only what the server lists then (a script written a moment
 * before was not run, and the API it hands a test never came)
 */
export async function inLibrary(files: Readonly<Record<string, string>>): Promise<void> {
  for (const [name, text] of Object.entries(files)) {
    const path = join(server().space, "Library", FOLDER, name);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, text);
  }
  await listedByServer(server(), Object.keys(files).map((name) => `Library/${FOLDER}/${name}`));
}

/**
 * A script of the space taking Silverware Icons' API as a plugin of ours does (Silverware Core's services, internal, handed
 * to its JS by its Lua from the core's module), keeping it on the window for a test to call (`icons`): its files written under the space's Library/
 */
export async function takeIcons(): Promise<void> {
  await inLibrary({
    "take-icons.js": 'export function start(services) {\n  services.whenOffered({ name: "icons", version: "1.0", title: "Silverware Icons" }, { by: "UI test" }, (icons) => {\n    window.uiIcons = icons;\n  });\n}\n',
    "TakeIcons.md": '```space-lua\nif js and js.window then\n  js.importFromSpace("Library/UiIcons/take-icons.js").start(js.importFromSpace("Library/damesene/silverware-core.js").services)\nend\n```\n',
  });
}

/** Silverware Icons' API as the extension took it (`takeIcons`), one of its functions called: its result, none before it took it */
export function icons(page: Page, call: "text" | "markup", ...args: string[]): Promise<string | undefined> {
  return page.evaluate(
    ({ call, args }) => {
      const api = (window as unknown as { uiIcons?: Record<string, (...args: string[]) => string> }).uiIcons;
      return api?.[call]?.(...args);
    },
    { call, args },
  );
}
