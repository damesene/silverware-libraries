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
import { reloadSpaceLua } from "../../scripts/ui-test-helpers.ts";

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
        await expect(picker(page).locator(".swi-item").first()).toBeVisible();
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
export const picker = (page: Page): Locator => page.locator("#picker .swi-picker");

/** The values of the icons shown, in order */
export function shownValues(page: Page): Promise<string[]> {
  return picker(page).locator(".swi-item").evaluateAll((items) => items.map((item) => (item as HTMLElement).dataset.swiValue ?? ""));
}

/**
 * Files written under the space's real Library/ (`Library/UiIcons/<name>`, where SilverBullet runs Space Lua), removed
 * after the test; Space Lua loaded again to take a new block (`reloadSpaceLua`)
 */
export async function inLibrary(files: Readonly<Record<string, string>>): Promise<void> {
  for (const [name, text] of Object.entries(files)) {
    const path = join(server().space, "Library", FOLDER, name);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, text);
  }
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
      return api?.[call]!(...args);
    },
    { call, args },
  );
}
