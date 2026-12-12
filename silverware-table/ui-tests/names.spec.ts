// The toolbar's row of names: what holds the table (its sheet) and the table, each after its icon button
import { boxOf, cell, closeNotification, expect, hoverCell, markdown, menu, notification, setPage, shownBar, startingOn, table, tableIcon, test, withSettings } from "./helpers.ts";
import { ONE_ROW } from "./pages.ts";

const name = (page: import("@playwright/test").Page, slot: "container" | "table") => shownBar(page).locator(`[data-testid="swt-bar-name-${slot}"] [data-testid="swt-bar-name"]`);

test.describe("Names in the ⋯ menu", () => {
  test("the ⋯ menu: the table's name its title, centered as every menu's; its views as items, its sheet in a row as a column's type", startingOn(ONE_ROW), async ({ page }) => {
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(1);
    await hoverCell(page, cell(page, 1, 0));
    // Not in the toolbar (the setting's default), nor their icons: the menu has them
    await expect(shownBar(page).locator("[data-testid='swt-bar-names']")).toHaveCount(0);
    await expect(shownBar(page).locator('button[aria-label="Sheet view"]')).toHaveCount(0);
    await expect(shownBar(page).locator('button[aria-label="Full screen"]')).toHaveCount(0);
    await shownBar(page).locator("button[aria-label='More']").click();
    const menu = page.getByTestId("swt-popup");
    const title = menu.getByTestId("swt-menu-title-text");
    await expect(title).toHaveText("Table");
    // Centered: as far from the menu's left edge as from its right one, the pencil and the × aside
    const m = (await boxOf(menu));
    const t = (await boxOf(title));
    expect(Math.abs(t.x + t.width / 2 - (m.x + m.width / 2))).toBeLessThan(24);
    await expect(menu.getByTestId("swt-menu-item").first()).toHaveText("Full screen");
    await expect(menu.getByTestId("swt-menu-item").nth(1)).toHaveText("Sheet view");
    const sheet = menu.getByTestId("swt-menu-segmented").filter({ has: page.getByRole("group", { name: /^Sheet\b/ }) });
    await expect(sheet.getByTestId("swt-menu-label")).toHaveText("Sheet");
    await expect(sheet.getByTestId("swt-segment").nth(1)).toHaveAttribute("aria-disabled", "true");
    await page.locator("[data-testid='swt-popup'] [data-testid='swt-menu-rename']").click();
    const field = page.locator("[data-testid='swt-popup'] [data-testid='swt-menu-name']");
    await expect(field).toBeFocused();
    await field.fill("fruit");
    await page.keyboard.press("Enter");
    await expect.poll(() => markdown(page)).toContain("<meta core.table core.name='fruit'>");
  });
});

test("by default the toolbar shows the names while Shift alone is held", async ({ page }) => {
  await hoverCell(page, cell(page, 1, 0));
  const names = shownBar(page).locator("[data-testid='swt-bar-names']");
  await expect(names).toHaveCount(0);
  await page.keyboard.down("Shift");
  await expect(names).toBeVisible();
  await expect(shownBar(page).locator('[data-testid="swt-bar-name-container"] button[aria-label="Sheet view"]')).toBeVisible();
  await page.keyboard.up("Shift");
  await expect(names).toHaveCount(0);
});

test("the setting in the (styled) settings dialog, from a table's ⋯ menu, offers never, always and Shift, Shift chosen", async ({ page }) => {
  await hoverCell(page, cell(page, 1, 0));
  await shownBar(page).locator("button[aria-label='More']").click();
  await menu(page).getByTestId("swt-menu-item").filter({ hasText: "Silverware Table settings…" }).click();
  const backdrop = page.getByTestId("swt-settings-backdrop");
  expect(await backdrop.evaluate((b) => getComputedStyle(b).position)).toBe("fixed");
  const select = page.getByTestId("swt-settings-row").filter({ hasText: "Names in the toolbar" }).locator("select");
  await expect(select.locator("option")).toHaveText(["Never", "Always", "While Shift is held"]);
  await expect(select).toHaveValue("shift");
});

test("Shift pressed over a table with a long name: the names beside the icons, the toolbar where it is without them", startingOn("# Test\n\n| Item | Qty |\n|---|---|\n| Pear | 3 |\n| <meta core.table core.name='averyveryverylongtablenameindeed'> |\n"), async ({ page }) => {
  await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(1);
  await hoverCell(page, cell(page, 1, 0));
  const bar = shownBar(page);
  const before = (await boxOf(bar));
  await page.keyboard.down("Shift");
  await expect(bar.getByTestId("swt-bar-names")).toBeVisible();
  // (Placed in the next frame: the names and the bar's main part measured until they are laid out, not once as Shift
  // comes, which was before the names' width was taken into account now and then)
  await expect.poll(async () => (await boxOf(bar)).y).toBe(before.y);
  await expect
    .poll(async () => {
      const names = await boxOf(bar.getByTestId("swt-bar-names"));
      const main = await boxOf(bar.getByTestId("swt-bar-main"));
      return names.y === main.y && names.x + names.width <= main.x && Math.abs(main.x + main.width - (before.x + before.width)) < 1;
    })
    .toBe(true);
});

test("long names in the ⋯ menu are cut, whole in their tooltips, the table's in the title", startingOn("# Test\n\n| Item | Qty |\n|---|---|\n| Pear | 3 |\n| <meta core.table core.name='QuarterlyRevenueByRegionAndProductLine' sheet.name='Sheet1withaverylongnameindeed' sheet.at='A1'> |\n"), async ({ page }) => {
  await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(1);
  await hoverCell(page, cell(page, 1, 0));
  await shownBar(page).locator("button[aria-label='More']").click();
  const title = page.locator("[data-testid='swt-popup'] [data-testid='swt-menu-title-text']");
  await expect(title).toHaveText("QuarterlyRevenueByRegionAndProductLine");
  await expect(title).toHaveAttribute("title", "QuarterlyRevenueByRegionAndProductLine");
  const sheet = page.getByTestId("swt-popup").getByTestId("swt-menu-segmented").filter({ has: page.getByRole("group", { name: /^Sheet\b/ }) }).getByTestId("swt-menu-label");
  await expect(sheet).toHaveCount(1);
  expect(await sheet.evaluate((b) => b.scrollWidth > b.clientWidth)).toBe(true);
  expect(await sheet.getAttribute("title")).toContain("Sheet1withaverylongnameindeed");
  // The title cut too: the menu as wide as its items (a name longer than any of them)
  expect(await title.evaluate((s) => s.scrollWidth > s.clientWidth)).toBe(true);
});

// (The toolbarNames setting on from the start: these test the bar with the names shown, not a change of the setting)
test.describe("Names in the toolbar", withSettings({ "silverware.table.toolbarNames": "always" }), () => {
  test("a table without a name nor a sheet shows both muted; typed into their fields, it is named and put on a sheet", startingOn(ONE_ROW), async ({ page }) => {
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(1);
    await hoverCell(page, cell(page, 1, 0));
    await expect(name(page, "table")).toHaveText("Table");
    await expect(name(page, "table")).toHaveAttribute("data-swt-muted");
    await expect(name(page, "container")).toHaveText("No sheet");
    await expect(name(page, "container")).toHaveAttribute("data-swt-muted");
    // The table's name: its field opens at once
    await name(page, "table").click();
    const field = page.locator("[data-testid='swt-popup'] [data-testid='swt-menu-name']");
    await expect(field).toBeFocused();
    await field.fill("fruit");
    await page.keyboard.press("Enter");
    await expect.poll(() => markdown(page)).toContain("<meta core.table core.name='fruit'>");
    await hoverCell(page, cell(page, 1, 0));
    await expect(name(page, "table")).toHaveText("fruit");
    await expect(name(page, "table")).not.toHaveAttribute("data-swt-muted");
    // The sheet's: a new one
    await name(page, "container").click();
    await expect(field).toBeFocused();
    await field.fill("Plan");
    await page.keyboard.press("Enter");
    await expect.poll(() => markdown(page)).toContain("<meta core.table core.name='fruit' sheet.name='Plan' sheet.at='A1'>");
    await hoverCell(page, cell(page, 1, 0));
    await expect(name(page, "container")).toHaveText("Plan");
    // Empty: off the sheet, its name kept
    await name(page, "container").click();
    await field.fill("");
    await page.keyboard.press("Enter");
    await expect.poll(() => markdown(page)).toContain("<meta core.table core.name='fruit'>");
    expect(await markdown(page)).not.toContain("sheet=");
  });

  test("over a table narrower than the toolbar on the sheet: no name wraps, nothing is cut off, the names above", startingOn("# Test\n\n| Name | Qty |\n|---|--:|\n| Apple | 10 |\n| Plum | 6 |\n| Pear | 3 |\n| Total | 19 |\n| <meta core.table core.pin-bottom='1'> |\n"), async ({ page }) => {
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(4);
    await hoverCell(page, cell(page, 1, 0));
    await (await tableIcon(page, "Sheet view")).click();
    const drawn = page.locator("[data-testid='swt-sheet-board'] [data-testid='swt-table']");
    await expect(drawn).toHaveCount(1);
    // Sorted (a chip in the toolbar): the toolbar wider than the table
    const head = drawn.locator("thead tr > *").nth(1);
    await head.hover();
    await head.getByTestId("swt-sort").click();
    await drawn.locator("tr[data-swt-row='1'] > td").first().hover();
    const bar = shownBar(page);
    await expect(bar.getByTestId("swt-chip")).toBeVisible();
    // Each row on one line, its own height
    for (const button of await bar.getByTestId("swt-bar-name").all()) expect((await boxOf(button)).height).toBeLessThan(23);
    // The names above the rest (they do not fit beside it), the whole toolbar in the window
    const names = (await boxOf(bar.getByTestId("swt-bar-names")));
    const main = (await boxOf(bar.getByTestId("swt-bar-main")));
    expect(names.y + names.height).toBeLessThanOrEqual(main.y + 1);
    expect(Math.min(names.x, main.x)).toBeGreaterThanOrEqual(0);
    const chip = (await boxOf(bar.getByTestId("swt-chip")));
    expect(chip.x).toBeGreaterThanOrEqual(0);
  });

  test("the icons before the names open the sheet view and the full screen", async ({ page }) => {
    await hoverCell(page, cell(page, 1, 0));
    await page.locator('[data-testid="swt-bar-name-container"] button[aria-label="Sheet view"]').click();
    await expect(page.getByTestId("swt-sheet-board")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("swt-sheet-board")).toHaveCount(0);
    await hoverCell(page, cell(page, 1, 0));
    await page.locator('[data-testid="swt-bar-name-table"] button[aria-label="Full screen"]').click();
    await expect(table(page)).toHaveAttribute("data-swt-fullscreen");
  });

  test("a table of a sheet view moved to another sheet by its name: the view shows that sheet", startingOn("# Test\n\n| Item | Qty |\n|---|---|\n| Pear | 3 |\n| <meta core.table core.name='a' sheet.name='Plan' sheet.at='A1'> |\n\n| City |\n|---|\n| Brno |\n| <meta core.table core.name='b' sheet.name='Plan' sheet.at='D1'> |\n"), async ({ page }) => {
    await expect(table(page, 1).locator("tr[data-swt-row]")).toHaveCount(1);
    await hoverCell(page, cell(page, 1, 0));
    await (await tableIcon(page, "Sheet view")).click();
    const drawn = page.locator("[data-testid='swt-sheet-board'] [data-testid='swt-table']");
    await expect(drawn).toHaveCount(2);
    // b's sheet named Other: b moves there (its place kept, free there), the view follows it
    await drawn.nth(1).locator("tr[data-swt-row='1'] > td").first().hover();
    await name(page, "container").click();
    await page.locator("[data-testid='swt-popup'] [data-testid='swt-menu-name']").fill("Other");
    await page.keyboard.press("Enter");
    await expect.poll(() => markdown(page)).toContain("<meta core.table core.name='b' sheet.name='Other' sheet.at='D1'>");
    await expect(drawn).toHaveCount(1);
    await expect(drawn.first()).toContainText("Brno");
  });
});

test.describe("A table name two tables of the page have", () => {
  test("shows in red in the toolbar of each, the setting aside; said at the top until closed", async ({ page }) => {
    const prices = "| Item | Price |\n|---|---|\n| Pear | 3 |\n| <meta core.table core.name='prices'> |\n";
    await setPage(page, `# Test\n\n${prices}\n${prices}`);
    const note = notification(page, "2 tables on this page are named prices");
    await expect(note).toBeVisible();
    // Under the top bar, and still there after the time another notification goes
    expect((await boxOf(note)).y).toBeLessThan(200);
    await page.waitForTimeout(3500);
    await expect(note).toBeVisible();
    for (const index of [0, 1]) {
      await hoverCell(page, table(page, index).locator("tr[data-swt-row='1'] > td").first());
      await expect(name(page, "table")).toHaveText("prices");
      await expect(name(page, "table")).toHaveAttribute("data-swt-attention");
    }
    await closeNotification(note);
    await expect(note).toHaveCount(0);
  });
});

test.describe("Removing a name", () => {
  test("Remove from sheet under the sheet's name field; none under the table's (an empty name removes it)", startingOn("# Test\n\n| Item | Qty |\n|---|---|\n| Pear | 3 |\n| <meta core.table core.name='prices' sheet.name='Plan' sheet.at='A1'> |\n"), async ({ page }) => {
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(1);
    await hoverCell(page, cell(page, 1, 0));
    await shownBar(page).locator("button[aria-label='More']").click();
    await page.getByTestId("swt-popup").getByTestId("swt-menu-segmented").filter({ has: page.getByRole("group", { name: /^Sheet\b/ }) }).getByTestId("swt-segment").first().click();
    await page.locator("[data-testid='swt-popup'] [data-testid='swt-menu-name-clear']", { hasText: "Remove from sheet" }).click();
    await expect.poll(() => markdown(page)).toContain("| <meta core.table core.name='prices'> |");
    await hoverCell(page, cell(page, 1, 0));
    await shownBar(page).locator("button[aria-label='More']").click();
    await page.locator("[data-testid='swt-popup'] [data-testid='swt-menu-rename']").click();
    await expect(page.locator("[data-testid='swt-popup'] [data-testid='swt-menu-name']")).toBeFocused();
    await expect(page.locator("[data-testid='swt-popup'] [data-testid='swt-menu-name-clear']")).toHaveCount(0);
  });
});

test.describe("The sheet's × in the ⋯ menu", () => {
  test("the × in the sheet's row takes the table off it; disabled on none", startingOn("# Test\n\n| Item | Qty |\n|---|---|\n| Pear | 3 |\n| <meta core.table core.name='prices' sheet.name='Plan' sheet.at='A1'> |\n"), async ({ page }) => {
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(1);
    await hoverCell(page, cell(page, 1, 0));
    await shownBar(page).locator("button[aria-label='More']").click();
    await expect(page.getByTestId("swt-popup").getByTestId("swt-menu-segmented").filter({ has: page.getByRole("group", { name: /^Sheet\b/ }) }).getByTestId("swt-menu-label")).toHaveText("Sheet: Plan");
    const x = page.getByTestId("swt-popup").getByTestId("swt-menu-segmented").filter({ has: page.getByRole("group", { name: /^Sheet\b/ }) }).getByTestId("swt-segment").nth(1);
    await expect(x).toHaveAttribute("aria-label", "Remove from sheet");
    await x.click();
    await expect.poll(() => markdown(page)).toContain("| <meta core.table core.name='prices'> |");
    await expect(page.getByTestId("swt-popup")).toHaveCount(0);
    await hoverCell(page, cell(page, 1, 0));
    await shownBar(page).locator("button[aria-label='More']").click();
    await expect(page.getByTestId("swt-popup").getByTestId("swt-menu-segmented").filter({ has: page.getByRole("group", { name: /^Sheet\b/ }) }).getByTestId("swt-menu-label")).toHaveText("Sheet");
    await expect(page.getByTestId("swt-popup").getByTestId("swt-menu-segmented").filter({ has: page.getByRole("group", { name: /^Sheet\b/ }) }).getByTestId("swt-segment").nth(1)).toHaveAttribute("aria-disabled", "true");
  });
});
