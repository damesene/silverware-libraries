// Rendering baselines of what Silverware Assets lays over the page (docs/silverware-core-work.md, step S, item 5): its
// settings window (the command "Silverware Assets: Settings", src/ui/settingswindow.ts) and a file's menu (its "…"),
// and (step 6's fourth unit, before step 7 moves them) Rename…, the insert dialog (File: Upload, a file picked) and the
// side panel; each opened in its theme on a desktop and a phone as a user there opens it, its DOM, its look and its place (the
// window's in the window, the menu's against its "…" too) (scripts/ui-test-baselines.ts `recordParts`; written anew only
// by SW_BASELINES=update). The file is an image shown as a preview; its "…" shows as the pointer is over it, always
// on a touch screen. The Files tab lists the types the test space's plugins register (Assets PDF, DOCX, XLSX): one
// installed or renamed there changes this baseline.
import type { Locator, Page } from "@playwright/test";
import { type Part, recordParts } from "../../../scripts/ui-test-baselines.ts";
import { expectNoPageErrorsYet, onPhone, press } from "../../../scripts/ui-test-helpers.ts";
import { ASSETS_SETTINGS, cursorAfter, expect, insertDialog, insertRows, PIXEL_PNG, runCommand, type Space, test, uploadReplaced } from "../helpers.ts";

type Args = { page: Page; space: Space };

// SilverBullet's interface's font, which the window and the menu take
const FONT = "Inter";

/** A page of an image shown as a preview, opened; its frame given */
async function previewShown(page: Page, space: Space): Promise<Locator> {
  await space.open({ Page: `# Page\n\n![[${space.folder}/a.png|A||{ view: preview }]]\n\nAfter\n` }, "Page", { "a.png": PIXEL_PNG });
  const preview = page.locator("#sb-main [data-swa-type='image'][data-swa-view='preview']");
  await expect(preview).toBeVisible();
  return preview;
}

/** The image's menu opened from its "…", as a user there opens it; given */
async function menuShown(page: Page, space: Space): Promise<Locator> {
  const preview = await previewShown(page, space);
  // (The pointer over the file shows its "…"; a finger has none, the "…" always shown)
  if (!(await onPhone(page))) await preview.hover();
  await press(page, preview.getByTestId("swa-more"));
  const menu = page.getByTestId("swa-popup");
  await expect(menu.getByTestId("swa-menu-item").filter({ hasText: "Open enlarged" })).toBeVisible();
  return menu;
}

const PARTS: Readonly<Record<string, Part<Args>>> = {
  settings: {
    open: async ({ page, space }) => {
      await space.open({ Page: "# Page\n" }, "Page");
      await runCommand(page, ASSETS_SETTINGS);
      const dialog = page.getByRole("dialog", { name: "Silverware Assets", exact: true });
      await expect(dialog.locator('[role="tab"][aria-selected="true"]')).toBeVisible();
      return dialog;
    },
    // (Its first tab's: the other panels hidden. Its folder field and button lie below the body's view, scrolled out,
    // their style still read)
    parts: { dialog: "", title: "[data-testid='swa-dialog-title']", close: "[data-testid='swa-dialog-close']", tab: '[role="tab"][aria-selected="false"]', selected: '[role="tab"][aria-selected="true"]', panel: '[role="tabpanel"]:not([hidden])', body: "[data-testid='swa-dialog-body']", intro: '[role="tabpanel"]:not([hidden]) [data-testid="swa-settings-intro"]', heading: '[role="tabpanel"]:not([hidden]) [data-testid="swa-settings-heading"]', select: '[role="tabpanel"]:not([hidden]) [data-testid="swa-settings-select"]', check: '[role="tabpanel"]:not([hidden]) [data-testid="swa-settings-check"]', typeRow: '[role="tabpanel"]:not([hidden]) [data-testid="swa-type-head"]', field: '[role="tabpanel"]:not([hidden]) [data-testid="swa-settings-folder"]', button: '[role="tabpanel"]:not([hidden]) [data-testid="swa-settings-button"]', note: "[data-testid='swa-dialog-note']", save: "[data-testid='swa-dialog-save']", cancel: "[data-testid='swa-dialog-cancel']" },
    font: FONT,
    place: () => ({}),
  },
  fileMenu: {
    open: ({ page, space }) => menuShown(page, space),
    parts: { menu: "", title: "[data-testid='swa-menu-title']", close: "[data-testid='swa-menu-close']", item: "[data-testid='swa-menu-item']", label: "[data-testid='swa-menu-item'] [data-testid='swa-menu-label']", row: "[data-testid='swa-menu-segmented']", segment: '[data-testid="swa-segment"][aria-checked="false"]', segmentOn: '[data-testid="swa-segment"][aria-checked="true"]', separator: "[role='separator']", danger: "[data-testid='swa-menu-item'][data-swa-danger]" },
    font: FONT,
    place: ({ page }) => ({ anchor: page.locator("#sb-main [data-swa-type='image'] [data-testid='swa-more']") }),
  },
  rename: {
    open: async ({ page, space }) => {
      await menuShown(page, space);
      await press(page, page.locator("[data-testid='swa-popup'] [data-testid='swa-menu-item']", { hasText: "Rename…" }));
      const dialog = page.getByRole("dialog", { name: "Rename", exact: true });
      await expect(dialog.getByLabel("Title", { exact: true })).toHaveValue("A");
      return dialog;
    },
    parts: { dialog: "", title: "[data-testid='swa-dialog-title']", close: "[data-testid='swa-dialog-close']", label: "[data-testid='swa-rename-label']", field: "[data-testid='swa-rename-field']", line: "[data-testid='swa-rename-line']", fromTitle: "[data-testid='swa-rename-from-title']", clear: "[data-testid='swa-rename-clear']", note: "[data-testid='swa-rename-note']", save: "[data-testid='swa-dialog-save']", cancel: "[data-testid='swa-dialog-cancel']" },
    font: FONT,
    place: () => ({}),
  },
  insert: {
    open: async ({ page, space }) => {
      await space.open({ Page: "# Page\n\nHere\n" }, "Page");
      await cursorAfter(page, "Here");
      await uploadReplaced(page);
      await runCommand(page, "File: Upload");
      const dialog = insertDialog(page);
      await expect(dialog).toBeVisible();
      const chooser = page.waitForEvent("filechooser");
      await press(page, dialog.getByRole("button", { name: "Browse…" }));
      await (await chooser).setFiles([{ name: "photo.png", mimeType: "image/png", buffer: PIXEL_PNG }]);
      await expect(insertRows(page)).toHaveCount(1);
      // (Its sample drawn: the image loaded)
      const sample = insertRows(page).first().locator("[data-testid='swa-insert-sample'] img");
      await expect(sample).toHaveCount(1);
      await expect.poll(() => sample.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
      return dialog;
    },
    parts: { dialog: "", title: "[data-testid='swa-dialog-title']", close: "[data-testid='swa-dialog-close']", row: "[data-testid='swa-insert-row']", sample: "[data-testid='swa-insert-sample']", name: "[data-testid='swa-insert-name']", path: "[data-testid='swa-insert-path']", choice: '[data-testid="swa-insert-row"] [data-testid="swa-insert-choice"][aria-checked="false"]', chosen: '[data-testid="swa-insert-row"] [data-testid="swa-insert-choice"][aria-checked="true"]', note: "[data-testid='swa-dialog-note']", save: "[data-testid='swa-dialog-save']", cancel: "[data-testid='swa-dialog-cancel']" },
    font: FONT,
    place: () => ({}),
  },
  sidePanel: {
    open: async ({ page, space }) => {
      await menuShown(page, space);
      await press(page, page.locator("[data-testid='swa-popup'] [data-testid='swa-menu-item']", { hasText: "Open in side panel" }));
      const panel = page.getByTestId("swa-side-panel");
      await expect(panel.getByTestId("swa-panel-title")).toHaveText("A");
      await expect(panel.locator("[data-testid='swa-panel-body'] img")).toBeVisible();
      return panel;
    },
    parts: { panel: "", head: "[data-testid='swa-panel-head']", title: "[data-testid='swa-panel-title']", button: "[data-testid='swa-panel-button']", close: "[data-testid='swa-panel-close']", body: "[data-testid='swa-panel-body']", resize: "[data-testid='swa-side-panel-resize']" },
    font: FONT,
    place: () => ({}),
  },
};

// (The test's folder replaced: Rename's and the insert dialog's files show it. The ids a field points at, made afresh in each run,
// opaque)
recordParts(test, (title, body) => test(title, ({ page, space }) => body({ page, space })), PARTS, { opaque: ["aria-describedby"], replace: ({ space }) => ({ [space.folder]: "<folder>" }) });

test("the side panel's body in the interface's font, as its head", async ({ page, space }) => {
  const panel = await PARTS.sidePanel!.open({ page, space });
  const fonts = await panel.evaluate((element) => ({ head: getComputedStyle(element.querySelector("[data-testid='swa-panel-head']")!).fontFamily, body: getComputedStyle(element.querySelector("[data-testid='swa-panel-body']")!).fontFamily }));
  test.info().annotations.push({ type: "fonts", description: JSON.stringify(fonts) });
  expectNoPageErrorsYet(page);
  expect(fonts.body).toBe(fonts.head);
});
