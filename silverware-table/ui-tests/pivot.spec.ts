import { cell, drag, expect, hoverCell, markdown, notification, rendersAnew, setOtherPage, setPage, startingOn, table, tableIcon, test, shownBar } from "./helpers.ts";

const PAGE = `# Pivots

| Region | Revenue |
|---|--:|
| East | 100 |
| West | 50 |
| East | 20 |
| <meta core.table core.name='orders'> |

| Region | Sum of Revenue |
|---|--:|
| East | 0 |
| <meta core.table pivot.source='orders' pivot.rows='region' pivot.values='SUM([revenue])'> |
`;

test.describe("Pivot tables", startingOn(PAGE), () => {
  test("a pivot says what it is at a glance: Pivot of its source in its tab, beside its source's name", async ({ page }) => {
    await expect(cell(page, 1, 0, 1)).toHaveText("East");
    await page.mouse.move(2, 2);
    const tabs = page.getByTestId("swt-table-label").filter({ visible: true });
    // Its body as written is not what its source makes: out of date, said in its tab
    await expect(tabs).toHaveText(["orders", "Pivot of orders · Out of date"]);
    await expect(tabs.nth(1).locator("[data-testid='swt-table-badge'] svg")).toHaveCount(2);
    await expect(tabs.nth(1).locator("[data-testid='swt-table-badge'][data-swt-attention]")).toHaveText("Out of date");
    // Refreshed: no longer
    await hoverCell(page, cell(page, 1, 0, 1));
    await rendersAnew(page, () => shownBar(page).locator('button[aria-label="Refresh pivot"]').click(), 1);
    await page.mouse.move(2, 2);
    await expect(tabs).toHaveText(["orders", "Pivot of orders"]);
    // Hovered: its toolbar instead
    await hoverCell(page, cell(page, 1, 0, 1));
    await expect(tabs).toHaveText(["orders"]);
  });

  test("a pivot's cells and lines are not moved: its grips a menu only, no edge to drag its cells by", async ({ page }) => {
    await hoverCell(page, cell(page, 1, 0, 1));
    await rendersAnew(page, () => shownBar(page).locator('button[aria-label="Refresh pivot"]').click(), 1);
    await expect(cell(page, 1, 1, 1)).toHaveText("120");
    const before = await markdown(page);
    // Its grips: no drag (nothing moves, nothing written)
    await hoverCell(page, cell(page, 1, 0, 1));
    const grip = page.getByTestId("swt-grip").filter({ visible: true });
    await expect(grip).toHaveAttribute("data-swt-no-drag");
    await expect(page.getByTestId("swt-grip-column").filter({ visible: true })).toHaveAttribute("data-swt-no-drag");
    await drag(page, grip, cell(page, 2, 0, 1));
    expect(await markdown(page)).toBe(before);
    // Its cells selected: no edge to drag them by; its source's have one
    await page.keyboard.press("Escape");
    await cell(page, 1, 1, 1).click();
    await expect(page.getByTestId("swt-select-edge")).toHaveCount(0);
    await cell(page, 1, 1).click();
    await expect(page.getByTestId("swt-select-edge").first()).toBeAttached();
  });

  test("Refresh calculates a pivot, an edit of its source writes it anew, its cells are not edited by hand", async ({ page }) => {
    // Out of date as written: its Refresh asks to be used
    await hoverCell(page, cell(page, 1, 0, 1));
    const refresh = shownBar(page).locator('button[aria-label="Refresh pivot"]');
    await expect(refresh).toHaveAttribute("data-swt-attention");
    await rendersAnew(page, () => refresh.click(), 1);
    expect(await markdown(page)).toContain("| East   |            120 |\n| West   |             50 |\n| Total  |            170 |");
    // An edit of the source: the pivot written anew with it
    await cell(page, 2, 1).dblclick();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("80");
    await rendersAnew(page, () => page.keyboard.press("Enter"), 1);
    await expect(table(page, 1).locator("tr").nth(2)).toContainText("80");
    expect(await markdown(page)).toContain("| Total  |            200 |");
    // A cell of the pivot: no editor, said why, its settings open instead
    await cell(page, 1, 1, 1).dblclick();
    await expect(page.getByTestId("swt-cell-editor")).toHaveCount(0);
    await expect(notification(page, /is a pivot of orders/)).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Pivot table", exact: true })).toBeVisible();
  });
});

test.describe("The pivot dialog", startingOn(PAGE), () => {
  test("Insert pivot table… shows the pivot as its fields change and writes it under its source", async ({ page }) => {
    // (The page it starts on: its pivot shown, the source the table before it)
    await expect(cell(page, 1, 0)).toHaveText("East");
    await hoverCell(page, cell(page, 1, 0));
    await (await tableIcon(page, "Insert pivot table…")).click();
    const dialog = page.getByRole("dialog", { name: "Pivot table", exact: true });
    await expect(dialog.locator("[data-testid='swt-pivot-table'] tr").nth(1)).toHaveText(/East\s*120/);
    await dialog.locator('select[aria-label="Value 1 function"]').selectOption("MAX");
    await expect(dialog.locator("[data-testid='swt-pivot-table'] tr").nth(1)).toHaveText(/East\s*100/);
    await dialog.getByTestId("swt-dialog-primary").click();
    await expect(dialog).toHaveCount(0);
    await expect.poll(() => markdown(page)).toContain("pivot.values='MAX([Revenue])'");
  });

  test("Another page… makes a pivot of that page's table, Refresh reading it anew", async ({ page }) => {
    await setOtherPage(page, "Sales data", "| Region | Revenue |\n|---|--:|\n| East | 100 |\n| West | 50 |\n| East | 20 |\n| <meta core.table core.name='orders'> |\n");
    await setPage(page, "# Pivots\n\n| Note |\n|---|\n| Sales by region |\n");
    await expect(cell(page, 1, 0)).toHaveText("Sales by region");
    await hoverCell(page, cell(page, 1, 0));
    await (await tableIcon(page, "Insert pivot table…")).click();
    const dialog = page.getByRole("dialog", { name: "Pivot table", exact: true });
    await dialog.locator('select[aria-label="Source"]').selectOption({ label: "Another page…" });
    await expect(dialog.getByTestId("swt-pivot-info")).toContainText("On another page");
    await dialog.locator('input[aria-label="Source page"]').fill("Sales data");
    await dialog.locator('input[aria-label="Source page"]').press("Tab");
    await expect(dialog.locator('select[aria-label="Source table"]')).toHaveValue("orders");
    await dialog.locator('select[aria-label="Row 1 column"]').selectOption("Region");
    await dialog.locator('select[aria-label="Value 1 column"]').selectOption("Revenue");
    // (The fields started from this page's table: a count of its texts)
    await dialog.locator('select[aria-label="Value 1 function"]').selectOption("SUM");
    await expect(dialog.locator("[data-testid='swt-pivot-table'] tr").nth(1)).toHaveText(/East\s*120/);
    await dialog.getByTestId("swt-dialog-primary").click();
    await expect.poll(() => markdown(page)).toContain("pivot.source='[[Sales data]]orders'");
    await expect(cell(page, 1, 1, 1)).toHaveText("120");
    // That page changed: Refresh reads it anew
    await setOtherPage(page, "Sales data", "| Region | Revenue |\n|---|--:|\n| East | 300 |\n| West | 50 |\n| <meta core.table core.name='orders'> |\n");
    await hoverCell(page, cell(page, 1, 0, 1));
    await rendersAnew(page, () => shownBar(page).locator('button[aria-label="Refresh pivot"]').click(), 1);
    await expect(cell(page, 1, 1, 1)).toHaveText("300");
  });

  test("Pivot settings… shows a value as its share of the total, as a percentage", async ({ page }) => {
    await hoverCell(page, cell(page, 1, 0, 1));
    // (An icon of a pivot's toolbar, the bar shown once placed)
    await shownBar(page).locator('button[aria-label="Pivot settings…"]').click();
    const dialog = page.getByRole("dialog", { name: "Pivot table", exact: true });
    await dialog.locator('select[aria-label="Value 1 shown"]').selectOption("total");
    await expect(dialog.locator("[data-testid='swt-pivot-table'] tr").nth(1)).toHaveText(/East\s*0\.7059/);
    await rendersAnew(page, () => dialog.getByTestId("swt-dialog-primary").click(), 1);
    expect(await markdown(page)).toContain("pivot.values='SHARE(SUM([revenue]))'");
    // The column's type shows the fraction written as a percentage
    await expect(cell(page, 1, 1, 1)).toHaveText(/70[.,]6\s?%/);
  });
});
