/// <reference types="node" />
// What the cross-plugin interaction tests share: the plugins together in one SilverBullet, what one lays over another's
// (docs/silverware-core-work.md, step S). Every plugin is deployed in the test servers' spaces, so these run against a
// real SilverBullet only and are skipped on the playground. A test's pages are written into its worker's space
// (UiCross/<test>/<name>), the first opened, and removed after; Library/Config is put back as it was.
import { test as base, expect, type Page } from "@playwright/test";
import { editorLoaded, expectNoPageErrorsYet, gridsDrawn, ON_TOP, onTopAt, overWindowEnded, pageErrors, runSilverBulletCommand, type Space, withLibrary, withSpace } from "../../scripts/ui-test-helpers.ts";

export { editorLoaded, expect, expectNoPageErrorsYet, gridsDrawn, ON_TOP, onTopAt, overWindowEnded, runSilverBulletCommand, type Space };

export const onSilverBullet = process.env.SW_TARGET === "silverbullet";

// The plugins started: a command of each that defines one (Silverware Chart, Editor, Icons and the viewers define none,
// loaded in the same load of Space Lua)
const STARTED = ["Silverware Assets: Settings", "Silverware Database: Settings", "Silverware Layout: Settings", "Silverware Table: Settings", "Silverware Tags: Manager", "Silverware Toolbar: Settings"];

/**
 * Tests get `page`, `space` and `library`: an error in the page fails the test
 */
export const test = base.extend<{ space: Space; library: (files: Readonly<Record<string, string>>) => Promise<string> }>({
  // (On `library`: its files removed once the page is closed, never while a client has the space open)
  page: async ({ page, library }, use) => {
    void library;
    test.skip(!onSilverBullet, "the plugins together are SilverBullet's: tested against SilverBullet only");
    const errors = pageErrors(page);
    try {
      await use(page);
      expect(errors, "errors in the page").toEqual([]);
    } finally {
      await page.close();
    }
  },
  space: async ({ page }, use) => withSpace(page, "UiCross", STARTED, use),
  /** Files of the test's own under `Library/UiCross/<test's id>/`, Space Lua loading them as it starts (`withLibrary`) */
  library: async ({}, use) => withLibrary("UiCross", use),
});

/** A database's root page, of the version the store writes, its properties' lines given (`    key: { … }`) */
export const root = (id: string, name: string, properties: string) => `---\ntags: [db-root]\n_database:\n  id: ${id}\n  name: ${name}\n  version: 1\n  properties:\n${properties}\n---\n`;

/** An entry of a menu of Silverware Database's by its label */
export const chooseIn = (page: Page, label: string) => page.locator("[data-testid='swd-popup'] [data-testid='swd-menu-item']").filter({ has: page.locator("[data-testid='swd-menu-label']", { hasText: new RegExp(`^${label}$`) }) }).first();
