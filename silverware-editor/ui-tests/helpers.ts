/// <reference types="node" />
// What Silverware Editor's interaction tests share. Its editor is no surface of its own: it is used in Silverware
// Layout's grid cells and Silverware Database's peek, so these tests run against a real SilverBullet only (npm run
// test:ui:sb, every plugin deployed in the test servers' spaces) and are skipped on the playground. A test's pages are
// written into its worker's space (UiEditor/<test> <id>/<name>), the first opened, and removed after; Library/Config is put back as
// it was (scripts/ui-test-helpers.ts `withSpace`, the page's errors by its `pageErrors`).
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test as base, expect, type Locator, type Page } from "@playwright/test";
import { silverbulletServer } from "../../scripts/silverbullet-servers.ts";
import { editorLoaded, gridsDrawn, pageErrors, reloadSpaceLua, type Space as SharedSpace, withSpace } from "../../scripts/ui-test-helpers.ts";

export { editorLoaded, expect, gridsDrawn, reloadSpaceLua };

export const onSilverBullet = process.env.SW_TARGET === "silverbullet";
const server = () => silverbulletServer(test.info().parallelIndex, process.env.SW_SB_SPACE ?? "");

/** A test's pages (scripts/ui-test-helpers.ts `withSpace`), and a page's text as saved */
export type Space = SharedSpace & {
  /** A page's text as saved (its name under the folder); undefined where there is none */
  saved(name: string): Promise<string | undefined>;
};

/** Tests get `page` and `space`: an error in the page fails the test */
export const test = base.extend<{ space: Space }>({
  page: async ({ page }, use) => {
    test.skip(!onSilverBullet, "Silverware Editor's surfaces are other plugins' in SilverBullet: tested against SilverBullet only");
    // (SilverBullet's own gesture of two fingers prevents the default in a passive listener of the window, which Chrome
    // logs: client/editor_ui.tsx)
    const errors = pageErrors(page, /Unable to preventDefault inside passive event listener/);
    try {
      await use(page);
      expect(errors, "errors in the page").toEqual([]);
    } finally {
      await page.close();
    }
  },
  space: ({ page }, use) =>
    withSpace(page, "UiEditor", ["Silverware Layout: Settings", "Silverware Database: Settings"], (space) => {
      const path = (name: string) => join(server().space, space.folder, `${name}.md`);
      return use({ ...space, saved: async (name) => (existsSync(path(name)) ? (await readFile(path(name), "utf8")).replace(/\r\n/g, "\n") : undefined) });
    }),
});

/** A grid's cell's field as it is edited (Silverware Editor's editor, its element marked by the grid) */
export const cellField = (page: Page): Locator => page.locator("#sb-main").getByTestId("swl-grid-editor");

/** A database's peek's content field */
export const peekField = (page: Page): Locator => page.getByTestId("swd-peek").getByTestId("swd-peek-body");

/** A database's root page, of the version the store writes */
export const root = (id: string, name: string) =>
  `---\ntags: [db-root]\n_database:\n  id: ${id}\n  name: ${name}\n  version: 1\n  properties:\n    status: { type: select, label: Status, options: [Todo, Done] }\n---\n`;

/** A database's item's page */
export const item = (status: string, rank: string) => `---\ntags: [db]\nstatus: ${status}\n_database:\n  rank: ${rank}\n---\n`;

export { fieldReady } from "../../scripts/ui-test-helpers.ts";
