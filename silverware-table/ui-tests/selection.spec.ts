import { cell, drag, expect, header, markdown, markTable, settled, startingOn, test, withSettings } from "./helpers.ts";

test.describe("Selecting cells", () => {
  test("a drag selects the cells, with a band on each side of the edge to drag them by", async ({ page }) => {
    await drag(page, cell(page, 1, 1), cell(page, 3, 2));
    await expect(page.locator("[data-swt-selected]")).toHaveCount(6);
    // One band per side of each cell on the edge: 2 top, 2 bottom, 3 left, 3 right
    await expect(page.getByTestId("swt-select-edge")).toHaveCount(10);
    await page.keyboard.press("Shift+ArrowDown");
    await expect(page.locator("[data-swt-selected]")).toHaveCount(8);
  });

  test("Ctrl held over cells selected shows the move cursor, as in a cell editor; let go, the pointer is as before", async ({ page }) => {
    await cell(page, 1, 1).click();
    await expect(page.locator("[data-swt-selected]")).toHaveCount(1);
    await cell(page, 2, 1).hover();
    await page.keyboard.down("Control");
    await expect(cell(page, 2, 1)).toHaveAttribute("data-swt-navigating-here");
    expect(await cell(page, 2, 1).evaluate((c) => getComputedStyle(c).cursor)).toBe("move");
    await page.keyboard.up("Control");
    await expect(cell(page, 2, 1)).not.toHaveAttribute("data-swt-navigating-here");
  });

  test("Tab and Shift+Tab move the cell selected along its row and on to the next, as in a cell editor", async ({ page }) => {
    const last = cell(page, 1, 3);
    await last.click();
    await expect(last).toHaveAttribute("data-swt-selected");
    await page.keyboard.press("Tab");
    await expect(cell(page, 2, 0)).toHaveAttribute("data-swt-selected");
    await page.keyboard.press("Shift+Tab");
    await expect(last).toHaveAttribute("data-swt-selected");
    await expect(page.getByTestId("swt-cell-editor")).toHaveCount(0);
  });

  test("Ctrl+Enter on a cell selected adds a row under it, edited in the same column, as in a cell editor", async ({ page }) => {
    const rows = page.locator(".sb-table-widget table").first().locator("tbody tr[data-swt-row]");
    // The sample's rows, waited for (a count read at once may come before they are rendered)
    const count = 6;
    await expect(rows).toHaveCount(count);
    await cell(page, 2, 1).click();
    await expect(page.getByTestId("swt-cell-editor")).toHaveCount(0);
    await page.keyboard.press("Control+Enter");
    await expect(rows).toHaveCount(count + 1);
    const field = page.getByTestId("swt-cell-editor");
    await expect(field).toBeFocused();
    expect(await field.evaluate((f) => [(f.closest("tr") as HTMLTableRowElement).dataset.swtRow, (f.closest("td") as HTMLTableCellElement).cellIndex])).toEqual(["3", 1]);
  });

  test("Enter in the last row's cell editor adds a row under it, edited in the same column", async ({ page }) => {
    const rows = page.locator(".sb-table-widget table").first().locator("tbody tr[data-swt-row]");
    // The sample's rows, waited for (a count read at once may come before they are rendered)
    const count = 6;
    await expect(rows).toHaveCount(count);
    const lastCell = rows.last().locator("td").nth(1);
    await lastCell.dblclick();
    await expect(page.getByTestId("swt-cell-editor")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(rows).toHaveCount(count + 1);
    await expect(page.getByTestId("swt-cell-editor")).toBeFocused();
    expect(await page.getByTestId("swt-cell-editor").evaluate((f) => (f.closest("tr") as HTMLTableRowElement).dataset.swtRow)).toBe(String(count + 1));
  });

  test("Enter in the last row's cell editor with moveDownOnly only saves, the cell left selected", withSettings({ "silverware.table.editor.enterKey": "moveDownOnly" }), async ({ page }) => {
    const rows = page.locator(".sb-table-widget table").first().locator("tbody tr[data-swt-row]");
    const count = 6;
    await expect(rows).toHaveCount(count);
    await rows.last().locator("td").nth(1).dblclick();
    await expect(page.getByTestId("swt-cell-editor")).toBeFocused();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("Last");
    // A key typed at once, before the table is rendered anew, goes into no page's text; once rendered the cell is
    // selected, not edited, and typing edits it
    const last = rows.last().locator("td").nth(1);
    const editor = page.getByTestId("swt-cell-editor");
    const js = async () => (await markdown(page)).split("j").length;
    const before = await js();
    await page.keyboard.press("Enter");
    await page.keyboard.press("j");
    await expect.poll(() => markdown(page)).toContain("Last");
    // (Rendered before the key came, the cell was selected and the key edits it: dropped, the cell selected again)
    await expect.poll(async () => (await editor.count()) > 0 || /swt-selected/.test((await last.getAttribute("class")) ?? "")).toBe(true);
    if (await editor.count()) await page.keyboard.press("Escape");
    await expect(rows).toHaveCount(count);
    await expect(last).toHaveAttribute("data-swt-selected");
    expect(await js()).toBe(before);
    await page.keyboard.press("k");
    await expect(editor).toHaveValue("k");
    await page.keyboard.press("Escape");
  });

  test("copied cells are outlined until Esc", async ({ page }) => {
    await drag(page, cell(page, 1, 1), cell(page, 3, 2));
    await page.keyboard.press("Control+c");
    // A piece in each cell on the area's edge (all six), the corners with both sides
    await expect(page.getByTestId("swt-cut-edge")).toHaveCount(6);
    await expect(page.locator("[data-testid='swt-cut-edge'][data-swt-sides~='top'][data-swt-sides~='left']")).toHaveCount(1);
    await expect(page.locator("[data-testid='swt-cut-edge'][data-swt-sides~='bottom'][data-swt-sides~='right']")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("swt-cut-edge")).toHaveCount(0);
  });

  test("cells dragged by their edge show where they go, and Esc leaves them where they are", async ({ page }) => {
    const before = await markdown(page);
    await cell(page, 1, 1).click();
    await drag(page, page.locator("[data-testid='swt-select-edge'][data-swt-sides~='right']").first(), cell(page, 2, 3), { release: false });
    await expect(page.getByTestId("swt-move-edge")).toHaveCount(1);
    // Its address as formulas name it, by the pointer
    await expect(page.getByTestId("swt-move-tip").filter({ visible: true })).toHaveText("D2");
    await markTable(page);
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await expect(page.getByTestId("swt-move-edge")).toHaveCount(0);
    await settled(page);
    await expect(page.locator("table[data-test-old]")).toHaveCount(1);
    expect(await markdown(page)).toBe(before);
  });
});

test.describe("The selection after deleting", () => {
  const PAGE = "# Test\n\n| A | B |\n|---|---|\n| 1 | x |\n| 2 | y |\n| 3 | z |\n";

  test("rows deleted with Delete: the row that came up is selected whole, the keyboard going on from there", startingOn(PAGE), async ({ page }) => {
    await expect(cell(page, 3, 1)).toHaveText("z");
    await drag(page, cell(page, 2, 0), cell(page, 2, 1));
    await page.keyboard.press("Delete");
    await expect.poll(() => markdown(page)).toMatch(/\| 1 +\| x +\|\n\| +\| +\|\n/);
    await expect(cell(page, 2, 0)).toHaveText("");
    await page.keyboard.press("Delete");
    await expect.poll(() => markdown(page)).not.toContain("| 2 |");
    // Row 2 is now 3's, selected whole
    await expect(cell(page, 2, 0)).toHaveText("3");
    await expect(page.locator("[data-swt-selected]")).toHaveCount(2);
    await expect(cell(page, 2, 0)).toHaveAttribute("data-swt-selected");
    // (One cell selected from there: the row above's)
    await page.keyboard.press("ArrowUp");
    await expect(page.locator('tr[data-swt-row="1"] > td[data-swt-selected]')).toHaveCount(1);
    await expect(page.locator("[data-swt-selected]")).toHaveCount(1);
  });

  test("the last row deleted: the row above it, now last, is selected whole", startingOn(PAGE), async ({ page }) => {
    await expect(cell(page, 3, 1)).toHaveText("z");
    await drag(page, cell(page, 3, 0), cell(page, 3, 1));
    await page.keyboard.press("Delete");
    await expect(cell(page, 3, 0)).toHaveText("");
    await page.keyboard.press("Delete");
    await expect.poll(() => markdown(page)).not.toContain("| 3 |");
    await expect(page.locator('tr[data-swt-row="2"] > td[data-swt-selected]')).toHaveCount(2);
  });

  test("a column deleted: the column that came left is selected whole", startingOn("# Test\n\n| A | B | C |\n|---|---|---|\n| 1 | | x |\n| 2 | | y |\n"), async ({ page }) => {
    await expect(cell(page, 2, 2)).toHaveText("y");
    await drag(page, header(page, 1), cell(page, 2, 1));
    await page.keyboard.press("Delete");
    await expect.poll(() => markdown(page)).not.toContain("| B |");
    await expect(header(page, 1)).toHaveText(/C/);
    await expect(page.locator("[data-swt-selected]")).toHaveCount(3);
    await expect(cell(page, 1, 1)).toHaveAttribute("data-swt-selected");
  });
});
