// Filters: the filter row's fields and the bubble under the one typed in, a column's filter on its own under its header
import type { Page } from "@playwright/test";
import { barButton, bodyRows, cell, center, drag, expect, header, hoverCell, markdown, menu, rendersAnew, setPage, startingOn, test } from "./helpers.ts";

const PAGE = ["| Item | Status |", "|---|---|", "| Pear | open |", "| Fig | done |", "| Kiwi | open |", "| Plum | blocked |", ""].join("\n");

async function load(page: Page): Promise<void> {
  await setPage(page, PAGE);
  await expect(bodyRows(page)).toHaveCount(4);
}

// The rows shown (those a filter hides stay in the document, hidden)
const items = (page: Page) => page.locator(".sb-table-widget[data-testid=swt-table] tr[data-swt-row]:not([data-swt-hidden]) > td:first-child");
const bubble = (page: Page) => page.getByTestId("swt-filter-bubble").filter({ visible: true });

test.describe("Filters", () => {
  test("typed into the filter row, the rows follow each key, the field keeps the focus, the bubble under it ticks values", async ({ page }) => {
    await load(page);
    await hoverCell(page, header(page, 0));
    await (await barButton(page, "Filter")).click();
    const field = page.locator("[data-testid='swt-filter-row'] input[data-testid='swt-filter']").nth(1);
    await field.click();
    await page.keyboard.type("op");
    await expect(items(page)).toHaveText(["Pear", "Kiwi"]);
    // The view applied after each key left the field where it was, focused
    await expect(field).toBeFocused();
    await expect(field).toHaveValue("op");
    // Under the field: what it understands and the column's values to tick
    await expect(bubble(page)).toBeVisible();
    const fieldBox = (await field.boundingBox())!;
    expect((await bubble(page).boundingBox())!.y).toBeGreaterThan(fieldBox.y + fieldBox.height - 1);
    await bubble(page).getByTestId("swt-filter-value").filter({ hasText: "done" }).locator("input").check();
    await expect(field).toHaveValue("=done");
    await expect(items(page)).toHaveText(["Fig"]);
    await expect(field).toBeFocused();
    // Left: the bubble goes, the filter stays; the header marks its column
    await page.mouse.click(5, 5);
    await expect(bubble(page)).toHaveCount(0);
    await expect(items(page)).toHaveText(["Fig"]);
    await expect(header(page, 1)).toHaveAttribute("data-swt-filtered");
  });

  test("a column's filter from its menu: a field under its header, nothing moved in the table", async ({ page }) => {
    await load(page);
    await header(page, 1).click({ button: "right" });
    await menu(page).locator('[data-testid="swt-segment"][aria-label="Filter this column"]').click();
    const field = page.locator("[data-testid='swt-filter-popover-head'] input[data-testid='swt-filter']");
    await expect(field).toBeFocused();
    const head = (await header(page, 1).boundingBox())!;
    const opened = (await bubble(page).boundingBox())!;
    expect(opened.y).toBeGreaterThan(head.y + head.height - 1);
    await page.keyboard.type("=open");
    await expect(items(page)).toHaveText(["Pear", "Kiwi"]);
    // The view applied as it filtered left the bubble where it was under its header (the header may have moved: rows hidden)
    const headNow = (await header(page, 1).boundingBox())!;
    expect(Math.abs((await bubble(page).boundingBox())!.x - headNow.x - (opened.x - head.x))).toBeLessThan(1);
    await expect(page.getByTestId("swt-filter-row")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(bubble(page)).toHaveCount(0);
    await expect(items(page)).toHaveText(["Pear", "Kiwi"]);
  });

  test("a cell selected while a field of the filter row is typed in: the field leaves the focus, its bubble goes, the filter stored", startingOn(PAGE), async ({ page }) => {
    await hoverCell(page, header(page, 0));
    await (await barButton(page, "Filter")).click();
    const field = page.locator("[data-testid='swt-filter-row'] input[data-testid='swt-filter']").nth(1);
    await field.click();
    await page.keyboard.type("=open");
    await expect(items(page)).toHaveText(["Pear", "Kiwi"]);
    await expect(bubble(page)).toBeVisible();
    // A press that selects a cell (select mode) takes the focus from the field, as one anywhere else would
    await rendersAnew(page, () => cell(page, 1, 0).click());
    // No filter field has the focus (the field checked may be the table's rendered anew)
    await expect(page.locator("input[data-testid='swt-filter']:focus")).toHaveCount(0);
    await expect(bubble(page)).toHaveCount(0);
    await expect(cell(page, 1, 0)).toHaveAttribute("data-swt-selected");
    await expect(items(page)).toHaveText(["Pear", "Kiwi"]);
    expect(await markdown(page)).toContain("filters.-c-status.condition='=open'");
  });

  test("a cell selected while a column's filter under its header is typed in: the filter closes and is stored", startingOn(PAGE), async ({ page }) => {
    await header(page, 1).click({ button: "right" });
    await menu(page).locator('[data-testid="swt-segment"][aria-label="Filter this column"]').click();
    const field = page.locator("[data-testid='swt-filter-popover-head'] input[data-testid='swt-filter']");
    await expect(field).toBeFocused();
    await page.keyboard.type("=open");
    await expect(items(page)).toHaveText(["Pear", "Kiwi"]);
    await rendersAnew(page, () => cell(page, 1, 0).click());
    await expect(field).toHaveCount(0);
    await expect(page.locator("input[data-testid='swt-filter']:focus")).toHaveCount(0);
    await expect(bubble(page)).toHaveCount(0);
    await expect(cell(page, 1, 0)).toHaveAttribute("data-swt-selected");
    await expect(items(page)).toHaveText(["Pear", "Kiwi"]);
    expect(await markdown(page)).toContain("filters.-c-status.condition='=open'");
  });

  test("cells selected by a drag while a field of the filter row is typed in: the filter stored as the press leaves the field, the drag selecting on", startingOn(PAGE), async ({ page }) => {
    await hoverCell(page, header(page, 0));
    await (await barButton(page, "Filter")).click();
    await page.locator("[data-testid='swt-filter-row'] input[data-testid='swt-filter']").nth(1).click();
    await page.keyboard.type("=open");
    await expect(items(page)).toHaveText(["Pear", "Kiwi"]);
    // The press leaves the field and its blur writes the filter while the button is still held
    await rendersAnew(page, () => drag(page, cell(page, 1, 0), cell(page, 3, 1), { release: false }));
    // Over the last cell of the table rendered anew, then let go
    const end = await center(cell(page, 3, 1));
    await page.mouse.move(end.x, end.y, { steps: 4 });
    await page.mouse.up();
    await expect(page.locator("[data-swt-selected]")).toHaveCount(4);
    await expect(page.locator("input[data-testid='swt-filter']:focus")).toHaveCount(0);
    expect(await markdown(page)).toContain("filters.-c-status.condition='=open'");
  });
});
