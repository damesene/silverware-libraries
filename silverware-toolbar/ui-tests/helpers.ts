/// <reference types="node" />
// What the toolbar's interaction tests share: the toolbar's sample page opened,
// its text, a selection or the caret set in it, the toolbar and the popup.
//
// Against one of two targets (SW_TARGET, set by playwright.config.ts), as the
// table's tests (silverware-table/ui-tests/helpers.ts):
// - playground: the toolbar playground (a CodeMirror editor of markdown, as
//   SilverBullet's; its page starts from the sample in each test's browser
//   context, its settings the playground's store).
// - silverbullet: a real SilverBullet with the committed silverware-toolbar.js
//   deployed: each test a page of its own in its worker's space, the sample
//   written into it; SilverBullet's editor is the same CodeMirror
//   (`client.editorView`). The settings dialog saves into the space's Library/Config
//   page, which is put back once the test is done.
import { readFileSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test as base, expect, type Locator, type Page } from "@playwright/test";
import { loaded, watchReloads } from "../../scripts/silverbullet-loaded.ts";
import { configFile, silverbulletServer } from "../../scripts/silverbullet-servers.ts";
import { SETTINGS_STORE } from "../../playground/toolbar-store.ts";
import { withConfigSettings } from "../../silverware-core/src/host/silverbullet/configpage.ts";
import { OWN_MARKER } from "../src/config.ts";
import type { Favorites } from "../src/core/favorites.ts";
import { SETTINGS_VERSION } from "../src/migrations/index.ts";

import { answerConfirm as answerConfirmOn, boxOf, editorLoaded, expectNoPageErrorsYet, ON_TOP, onTopAt, pageErrors, reloadSpaceLua } from "../../scripts/ui-test-helpers.ts";

export { boxOf, editorLoaded, expectNoPageErrorsYet, ON_TOP, onTopAt, reloadSpaceLua };

export { expect };

const target = process.env.SW_TARGET === "silverbullet" ? "silverbullet" : "playground";
/** Whether the tests run against a real SilverBullet (else the playground) */
export const onSilverBullet = target === "silverbullet";
const sample = readFileSync(join(import.meta.dirname, "../../playground/toolbar-sample.md"), "utf8");
const server = () => silverbulletServer(test.info().parallelIndex, process.env.SW_SB_SPACE ?? "");

type View = {
  state: { doc: { toString(): string }; selection: { main: { from: number; to: number } } };
  dispatch(spec: unknown): void;
  focus(): void;
};

/**
 * The favourites the tests start with (`favorites`, an option; null: the
 * toolbar's own defaults, as undefined is the option's default to Playwright),
 * so a test of how they work does not hang on what the defaults are: two rows,
 * Turn into over the formats, … ending them; by finger the same (Touch's own
 * the same too, off)
 */
export const TEST_FAVORITES: Favorites = [
  [{ id: "actions.turnInto", show: "label" }],
  [{ id: "formats.bold" }, { id: "formats.italic" }, { id: "formats.code" }, { type: "separator" }, { id: "formats.link" }, { id: "formats.highlight" }, { type: "separator" }, { id: "actions.more" }],
];

// The settings that give a test its favourites, by path (the playground's store, SilverBullet's Library/Config), in the
// model's version now (else migrated as the toolbar starts: migrations/)
const favoriteSettings = (favorites: Favorites) => ({
  // The same rows for a mouse (by the selection, after selecting text) and a finger (docked at the bottom while
  // writing), as the defaults show them
  "silverware.toolbar.toolbars": [
    { name: "Test", useFor: ["click"], placement: "selection", show: "selection", rows: favorites },
    { name: "Test touch", useFor: ["touch"], placement: "bottom", show: "writing", rows: favorites },
  ],
  "silverware.toolbar.version": SETTINGS_VERSION,
});

/** Tests get `page` with the toolbar's sample open and the favourites asked for; an error in the page (thrown or logged) fails the test */
export const test = base.extend<{ favorites: Favorites | null }>({
  favorites: [TEST_FAVORITES, { option: true }],
  // Against SilverBullet, its worker's server
  baseURL: async ({ baseURL }, use) => {
    await use(target === "silverbullet" ? `http://127.0.0.1:${server().port}/` : baseURL);
  },
  page: async ({ page, favorites, hasTouch }, use, testInfo) => {
    // A mouse's tests on a machine without touch, whatever this one has: a touchscreen or a pen makes Chromium report
    // touch points (navigator.maxTouchPoints 10 on a Windows machine with a digitizer), and the toolbar then offers
    // what a finger needs (src/index.ts) as on a phone. A phone emulated (the touch project, a baseline's phone) keeps
    // its touch
    if (!hasTouch) await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "maxTouchPoints", { get: () => 0 }));
    // (A 404 allowed among them: a file's preview kept in the space looked for by Silverware Assets, as Assets' own
    // tests allow)
    const errors = pageErrors(page);
    const name = `UiToolbar/${testInfo.testId}`;
    const config = configFile(server().space);
    try {
      if (target === "silverbullet") {
        const path = join(server().space, `${name}.md`);
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, sample);
        // The favourites in the toolbar's own block, the rest in the Configuration Manager's: as the settings save them
        if (favorites) {
          const { "silverware.toolbar.version": version, ...tables } = favoriteSettings(favorites);
          await writeFile(config, withConfigSettings(withConfigSettings("", tables, OWN_MARKER), { "silverware.toolbar.version": version }));
        }
        await watchReloads(page);
        await page.goto(`/${name}`);
      } else {
        // In the playground's store before it starts, unless a test saved its own meanwhile (a reload)
        if (favorites)
          await page.addInitScript(
            ({ key, values }) => {
              if (!localStorage.getItem(key)) localStorage.setItem(key, values);
            },
            { key: SETTINGS_STORE, values: JSON.stringify(favoriteSettings(favorites)) },
          );
        await page.goto("/toolbar.html");
      }
      await ready(page);
      await use(page);
      expect(errors, "errors in the page").toEqual([]);
    } finally {
      if (target === "silverbullet") {
        // Closed first, so the page saves nothing after it is gone; the settings a test saved go with it
        await page.close();
        await rm(join(server().space, `${name}.md`), { force: true });
        for (const path of putIntoSpace.splice(0)) await rm(join(server().space, path), { force: true });
        await writeFile(config, "");
      }
    }
  },
});

// Files a test put into its worker's space (an upload, by their paths in the space), taken away after it
const putIntoSpace: string[] = [];

/**
 * A file a test puts into its worker's space (an upload, by its path in the space) taken away after the test, once its
 * page is closed (never while SilverBullet has the space open): the space is the worker's for the whole run, and a file
 * left there is found by the next test uploading one of that name (another name given then, `photo-1.png`)
 */
export function removeAfterTest(path: string): void {
  putIntoSpace.push(path);
}

/** Waits for the page's editor: in SilverBullet its client and widgets too */
export async function ready(page: Page): Promise<void> {
  await expect(page.locator(".cm-content")).toBeVisible();
  await page.waitForFunction(() => {
    const w = window as unknown as { playgroundView?: unknown; client?: { editorView?: unknown } };
    return !!(w.playgroundView ?? w.client?.editorView);
  });
  if (target === "silverbullet") await loaded(page);
}

/** The page's text */
export const text = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const w = window as unknown as { playgroundView?: View; client?: { editorView: View } };
    return (w.playgroundView ?? w.client!.editorView).state.doc.toString();
  });

/** The editor's selection, as the text it holds */
export const selected = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const w = window as unknown as { playgroundView?: View; client?: { editorView: View } };
    const view = w.playgroundView ?? w.client!.editorView;
    const { from, to } = view.state.selection.main;
    return view.state.doc.toString().slice(from, to);
  });

/** Selects text of the page, as the keyboard would (the editor focused): from `needle`'s start, `length` characters (its own length by default) */
export async function select(page: Page, needle: string, length = needle.length, occurrence = 0): Promise<void> {
  await ready(page);
  await page.evaluate(
    ([needle, length, occurrence]) => {
      const w = window as unknown as { playgroundView?: View; client?: { editorView: View } };
      const view = w.playgroundView ?? w.client!.editorView;
      const doc = view.state.doc.toString();
      let from = -1;
      for (let i = 0; i <= occurrence; i++) from = doc.indexOf(needle, from + 1);
      if (from < 0) throw new Error(`not in the page: ${needle}`);
      view.focus();
      view.dispatch({ selection: { anchor: from, head: from + length } });
    },
    [needle, length, occurrence] as const,
  );
}

/** Puts the caret in the page's text (the editor focused): `offset` characters after `needle`'s start (negative: before its end) */
export async function caret(page: Page, needle: string, offset: number): Promise<void> {
  await ready(page);
  await page.evaluate(
    ([needle, offset]) => {
      const w = window as unknown as { playgroundView?: View; client?: { editorView: View } };
      const view = w.playgroundView ?? w.client!.editorView;
      const from = view.state.doc.toString().indexOf(needle);
      if (from < 0) throw new Error(`not in the page: ${needle}`);
      const at = offset < 0 ? from + needle.length + offset : from + offset;
      view.focus();
      view.dispatch({ selection: { anchor: at } });
    },
    [needle, offset] as const,
  );
}

/** Runs `action`, which asks a question to confirm, and answers it (`yes`: OK; scripts/ui-test-helpers.ts) */
export const answerConfirm = (page: Page, yes: boolean, action: () => Promise<void>): Promise<string> => answerConfirmOn(page, target === "silverbullet", yes, action);

/** Where a line of the page's text is on screen, once the editor shows it (boundingBox alone does not wait) */
export async function lineBox(page: Page, hasText: string): Promise<{ x: number; y: number; width: number; height: number }> {
  const line = page.locator(".cm-line", { hasText });
  await expect(line).toBeVisible();
  return (await line.boundingBox())!;
}

export const bar = (page: Page): Locator => page.getByRole("toolbar", { name: "Format the selection" });
export const barButton = (page: Page, action: string): Locator => bar(page).locator(`[data-swb-action="${action}"]`);
export const popup = (page: Page): Locator => page.getByRole("dialog", { name: "Every action" });
export const gestureButton = (page: Page): Locator => bar(page).getByTestId("swb-gesture");
/** The toolbar docked at an edge: its rows drawn as lines (shown alone: the toolbar shown and docked) */
export const docked = (page: Page): Locator => bar(page).getByTestId("swb-dock-line").first();
/** The toolbar floating by the selection: its rows drawn as rows (shown alone: the toolbar shown and not docked) */
export const floating = (page: Page): Locator => bar(page).getByTestId("swb-row").first();

/**
 * A gesture button added at the end of the second row through the settings
 * dialog, as a user adds one (Add, Gesture button, its actions searched: a
 * swipe left out takes None, the first offered), and saved; the text selected
 * again after
 */
export async function addGesture(page: Page, tap: string, up: string | undefined, down?: string, needle = "some text"): Promise<void> {
  await select(page, needle);
  await barButton(page, "actions.more").click();
  await popup(page).getByRole("combobox", { name: "Search actions" }).fill("settings");
  await popup(page).locator('[data-testid="swb-popup-tool"][data-swb-action="actions.settings"]').click();
  const dialog = page.getByRole("dialog", { name: "Silverware Toolbar settings" });
  await dialog.locator('[data-swb-tab="toolbars"]').click();
  await dialog.locator('[data-swb-row="1"] [data-testid="swb-settings-add"]').click();
  const field = dialog.getByTestId("swb-settings-pick-field");
  await field.fill("gesture");
  await page.keyboard.press("Enter");
  await expect(field).toHaveAttribute("placeholder", "Search an action for Click");
  await field.fill(tap);
  await page.keyboard.press("Enter");
  for (const [slot, name] of [["Swipe up", up], ["Swipe down", down]] as const) {
    await expect(field).toHaveAttribute("placeholder", `Search an action for ${slot}`);
    await field.fill(name ?? "");
    await page.keyboard.press("Enter");
  }
  await expect(field).toHaveCount(0);
  await dialog.getByTestId("swb-settings-save").click();
  await expect(dialog).toHaveCount(0);
  await select(page, needle);
  await expect(gestureButton(page)).toBeVisible();
}

