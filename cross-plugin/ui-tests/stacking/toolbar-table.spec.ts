// Silverware Toolbar over Silverware Table's cell edited (a mouse; toolbar-table-touch.spec.ts for a finger): the cell's
// field is an editing surface of Silverware Core's, so the toolbar reads and writes it, never the page's text under it.
import type { Page } from "@playwright/test";
import { expect, runSilverBulletCommand, test } from "../helpers.ts";

// A pixel of PNG
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const TABLE = "| Name | Qty |\n|---|---|\n| Pear | 1 |\n| Fig | 2 |\n";
const PAGE = `# Page\n\nSome words here\n\n${TABLE}\nAfter\n`;

/** The page's text, as SilverBullet's editor has it */
const pageText = (page: Page) => page.evaluate(() => (window as unknown as { client: { editorView: { state: { doc: { toString(): string } } } } }).client.editorView.state.doc.toString());

const bar = (page: Page) => page.getByRole("toolbar", { name: "Format the selection" });
const barButton = (page: Page, action: string) => bar(page).locator(`[data-swb-action="${action}"]`);
const popup = (page: Page) => page.getByRole("dialog", { name: "Every action" });
const firstCell = (page: Page) => page.locator(".sb-table-widget[data-testid='swt-table'] tr[data-swt-row]").first().locator("td").first();

/** The table's first cell edited (select mode: a click selects it, the next edits it), its text selected */
async function editFirstCell(page: Page) {
  // (The page's own selection first, by a double click on a word: what a toolbar acting on the page would make bold)
  await page.locator(".cm-line", { hasText: "Some words here" }).getByText("Some words here").dblclick();
  await firstCell(page).click();
  await firstCell(page).click();
  const field = page.getByTestId("swt-cell-editor");
  await expect(field).toBeFocused();
  await field.press("Control+a");
  return field;
}

test("a table's cell edited: the toolbar by the selection in its field, Bold written in the field, not the page", async ({ page, space }) => {
  await space.open({ Page: PAGE }, "Page");
  const field = await editFirstCell(page);
  await barButton(page, "formats.bold").click();
  await expect(field).toHaveValue("**Pear**");
  await expect(field).toBeFocused();
  // Nothing in the page until the cell is saved; then the cell's text written into the table
  expect(await pageText(page)).toBe(PAGE);
  await field.press("Enter");
  await expect.poll(() => pageText(page)).toContain("| **Pear** |");
  expect(await pageText(page)).toContain("Some words here");
});

test("a table's cell edited, the toolbar shown by its selection: the first Esc hides the toolbar alone, the next cancels the edit", async ({ page, space }) => {
  await space.open({ Page: PAGE }, "Page");
  const field = await editFirstCell(page);
  await expect(bar(page)).toBeVisible();
  await field.press("x");
  await field.press("Control+a");
  await expect(bar(page)).toBeVisible();
  // As over a grid's cell: Esc pressed in a field the toolbar acts on is the toolbar's alone
  await page.keyboard.press("Escape");
  await expect(bar(page)).toHaveCount(0);
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("x");
  await page.keyboard.press("Escape");
  await expect(field).toHaveCount(0);
  await expect(firstCell(page)).toHaveText("Pear");
  expect(await pageText(page)).toBe(PAGE);
});

test("a table's cell edited: the popup's search taking the focus keeps the cell edited, Italic written in it; Turn into off there", async ({ page, space }) => {
  await space.open({ Page: PAGE }, "Page");
  const field = await editFirstCell(page);
  await page.keyboard.press("Control+Shift+Q");
  await expect(popup(page)).toBeVisible();
  // A cell holds one line of inline text: no block format
  await popup(page).getByTestId("swb-search-field").fill("heading 1");
  await expect(popup(page).locator('[data-swb-action="formats.heading1"]')).toHaveAttribute("aria-disabled", "true");
  await popup(page).getByTestId("swb-search-field").fill("italic");
  await popup(page).locator('[data-swb-action="formats.italic"]').click();
  await expect(field).toHaveValue("_Pear_");
  await expect(field).toBeFocused();
  expect(await pageText(page)).toBe(PAGE);
  await field.press("Enter");
  await expect.poll(() => pageText(page)).toContain("| _Pear_ |");
  expect(await pageText(page)).toContain("Some words here");
});

test("a table's cell edited: Upload file puts the file into the cell, the cell kept edited through the files' dialog", async ({ page, space }) => {
  await space.open({ Page: PAGE }, "Page");
  const field = await editFirstCell(page);
  await field.press("End");
  await page.keyboard.press("Control+Shift+Q");
  await expect(popup(page)).toBeVisible();
  await popup(page).getByTestId("swb-search-field").fill("upload file");
  const chooser = page.waitForEvent("filechooser");
  await popup(page).locator('[data-swb-action="actions.assetsUploadFile"]').click();
  const dialog = page.getByRole("dialog", { name: /^Insert files?$/ });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Browse…" }).click();
  await (await chooser).setFiles({ name: "photo.png", mimeType: "image/png", buffer: Buffer.from(PNG, "base64") });
  await expect(dialog.getByTestId("swa-insert-path")).toHaveValue(/photo.*\.png$/);
  const path = await dialog.getByTestId("swa-insert-path").inputValue();
  await dialog.getByRole("button", { name: "Insert" }).click();
  await expect(dialog).toHaveCount(0);
  // Into the cell's field, still edited and focused, nothing in the page until it is saved
  await expect.poll(() => field.inputValue()).toContain(`![[${path}`);
  expect(await field.inputValue()).toMatch(/^Pear/);
  await expect(field).toBeFocused();
  expect(await pageText(page)).toBe(PAGE);
  await field.press("Enter");
  await expect.poll(() => pageText(page)).toContain(`![[${path}`);
  expect(await pageText(page)).toContain("Some words here");
});

test("a table's sheet view, the toolbar docked at the bottom shown over it as a cell is edited: the sheet's tabs stand clear of it, at the window's bottom before", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n| Name | Qty |\n|---|---|\n| Pear | 1 |\n| <meta core.table core.name='a' sheet.name='Plan' sheet.at='A1'> |\n` }, "Page");
  expect(await runSilverBulletCommand(page, "Silverware Toolbar: Settings")).toBe(true);
  const settings = page.getByRole("dialog", { name: "Silverware Toolbar settings", exact: true });
  await settings.locator('[data-swb-tab="toolbars"]').click();
  await settings.getByRole("combobox", { name: "When" }).selectOption("always");
  await settings.getByRole("combobox", { name: "Where" }).selectOption("bottom");
  await settings.getByTestId("swb-settings-save").click();
  await expect(settings).toHaveCount(0);
  await firstCell(page).hover();
  await expect(page.getByTestId("swt-bar").filter({ has: page.getByRole("button", { name: "More", exact: true }) })).toBeVisible();
  const inBar = page.getByTestId("swt-bar").filter({ has: page.getByRole("button", { name: "More", exact: true }) }).locator('button[aria-label="Sheet view"]');
  if (await inBar.count()) await inBar.click();
  else {
    await page.getByTestId("swt-bar").filter({ has: page.getByRole("button", { name: "More", exact: true }) }).locator("button[aria-label='More']").click();
    await page.locator("[data-testid='swt-popup'] [data-testid='swt-menu-item']").filter({ hasText: /^Sheet view$/ }).click();
  }
  const drawn = page.locator("[data-testid='swt-sheet-board'] [data-testid='swt-table']");
  await expect(drawn).toHaveCount(1);
  const tabs = page.getByTestId("swt-sheet-tabs").filter({ visible: true });
  const bottom = page.viewportSize()!.height;
  await expect.poll(async () => Math.round((await tabs.boundingBox())!.y + (await tabs.boundingBox())!.height)).toBe(bottom);
  // A cell edited: the toolbar shows over the sheet, at the window's bottom
  await drawn.locator("tr[data-swt-row='1'] > td").first().dblclick();
  await expect(drawn.getByTestId("swt-cell-editor")).toBeFocused();
  const docked = page.getByRole("toolbar", { name: "Format the selection" }).filter({ has: page.getByTestId("swb-dock-line") });
  await expect(docked).toBeVisible();
  // (The bar's top read with the tabs' bottom each time: its rows may still be filling)
  await expect.poll(async () => Math.round((await tabs.boundingBox())!.y + (await tabs.boundingBox())!.height) - Math.round((await docked.boundingBox())!.y)).toBeLessThanOrEqual(0);
  // The tabs seen, not under the bar
  const box = (await tabs.boundingBox())!;
  expect(await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest("[data-testid='swt-sheet-tabs']"), { x: box.x + 40, y: box.y + box.height / 2 })).toBe(true);
});

// Docked at the top, the toolbar shown over the sheet lies at the window's top, the board clear below it (the user's
// decision, 2026-12-10, step 10's overview item 7): before, it docked at SilverBullet's editor's top, over the board's
// letters and its table's first rows
test("a table's sheet view, the toolbar docked at the top shown over it as a cell is edited: at the window's top, the board's letters and table below it", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n| Name | Qty |\n|---|---|\n| Pear | 1 |\n| <meta core.table core.name='a' sheet.name='Plan' sheet.at='A1'> |\n` }, "Page");
  expect(await runSilverBulletCommand(page, "Silverware Toolbar: Settings")).toBe(true);
  const settings = page.getByRole("dialog", { name: "Silverware Toolbar settings", exact: true });
  await settings.locator('[data-swb-tab="toolbars"]').click();
  await settings.getByRole("combobox", { name: "When" }).selectOption("always");
  await settings.getByRole("combobox", { name: "Where" }).selectOption("top");
  await settings.getByTestId("swb-settings-save").click();
  await expect(settings).toHaveCount(0);
  await firstCell(page).hover();
  const tableBar = page.getByTestId("swt-bar").filter({ has: page.getByRole("button", { name: "More", exact: true }) });
  await expect(tableBar).toBeVisible();
  const inBar = tableBar.locator('button[aria-label="Sheet view"]');
  if (await inBar.count()) await inBar.click();
  else {
    await tableBar.locator("button[aria-label='More']").click();
    await page.locator("[data-testid='swt-popup'] [data-testid='swt-menu-item']").filter({ hasText: /^Sheet view$/ }).click();
  }
  const board = page.getByTestId("swt-sheet-board");
  const drawn = board.getByTestId("swt-table");
  await expect(drawn).toHaveCount(1);
  // A cell edited: the toolbar shows over the sheet, at the window's top, the board below it
  const cell = drawn.locator("tr[data-swt-row='1'] > td").first();
  await cell.dblclick();
  await expect(drawn.getByTestId("swt-cell-editor")).toBeFocused();
  const docked = page.getByRole("toolbar", { name: "Format the selection" }).filter({ has: page.getByTestId("swb-dock-line") });
  await expect(docked).toBeVisible();
  await expect.poll(async () => Math.round((await docked.boundingBox())!.y)).toBe(0);
  // (The board's top read with the bar's bottom each time: its rows may still be filling)
  await expect.poll(async () => Math.round((await board.boundingBox())!.y) - Math.round((await docked.boundingBox())!.y + (await docked.boundingBox())!.height)).toBeGreaterThanOrEqual(0);
  // The cell edited seen, not under the bar
  const edited = (await cell.boundingBox())!;
  expect(await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest("[data-testid='swt-sheet-board']"), { x: edited.x + 10, y: edited.y + edited.height / 2 })).toBe(true);
});

// Docked at either edge over a sheet, the toolbar lies across the window, as the sheet does (the user's bug, 2026-12-10):
// before, docked at the bottom it kept the editor's left and right edges, moved right by SilverBullet's space tree
// beside the page, which the sheet covers
for (const edge of ["bottom", "top"] as const) {
  test(`a table's sheet view, SilverBullet's space tree open, the toolbar docked at the ${edge} shown over it as a cell is edited: across the sheet, not moved by the tree`, async ({ page, space }) => {
    await space.open({ Page: `# Page\n\n| Name | Qty |\n|---|---|\n| Pear | 1 |\n| <meta core.table core.name='a' sheet.name='Plan' sheet.at='A1'> |\n` }, "Page");
    expect(await runSilverBulletCommand(page, "Navigate: Tree")).toBe(true);
    await expect(page.locator(".sb-nav-root")).toBeVisible();
    // (The tree beside the page: the editor moved right by it)
    await expect.poll(async () => Math.round((await page.locator("#sb-editor").boundingBox())!.x)).toBeGreaterThan(0);
    expect(await runSilverBulletCommand(page, "Silverware Toolbar: Settings")).toBe(true);
    const settings = page.getByRole("dialog", { name: "Silverware Toolbar settings", exact: true });
    await settings.locator('[data-swb-tab="toolbars"]').click();
    await settings.getByRole("combobox", { name: "When" }).selectOption("always");
    await settings.getByRole("combobox", { name: "Where" }).selectOption(edge);
    await settings.getByTestId("swb-settings-save").click();
    await expect(settings).toHaveCount(0);
    await firstCell(page).hover();
    const tableBar = page.getByTestId("swt-bar").filter({ has: page.getByRole("button", { name: "More", exact: true }) });
    await expect(tableBar).toBeVisible();
    const inBar = tableBar.locator('button[aria-label="Sheet view"]');
    if (await inBar.count()) await inBar.click();
    else {
      await tableBar.locator("button[aria-label='More']").click();
      await page.locator("[data-testid='swt-popup'] [data-testid='swt-menu-item']").filter({ hasText: /^Sheet view$/ }).click();
    }
    const board = page.getByTestId("swt-sheet-board");
    const drawn = board.getByTestId("swt-table");
    await expect(drawn).toHaveCount(1);
    await drawn.locator("tr[data-swt-row='1'] > td").first().dblclick();
    await expect(drawn.getByTestId("swt-cell-editor")).toBeFocused();
    const docked = page.getByRole("toolbar", { name: "Format the selection" }).filter({ has: page.getByTestId("swb-dock-line") });
    await expect(docked).toBeVisible();
    // Its line from the board's left edge to its right one (the sheet's: the window's), not the editor's
    const sheet = (await board.boundingBox())!;
    await expect.poll(async () => Math.round((await docked.boundingBox())!.x)).toBe(Math.round(sheet.x));
    await expect.poll(async () => Math.round((await docked.boundingBox())!.width)).toBe(Math.round(sheet.width));
  });
}
