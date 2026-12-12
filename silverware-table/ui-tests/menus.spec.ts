import type { Page } from "@playwright/test";
import { answerConfirm, cell, center, columnCells, drag, expect, header, hoverCell, markdown, menu, menuTitle, rendersAnew, setPage, startingOn, table, test, shownBar } from "./helpers.ts";

test("one menu at a time: a column's menu open, the ⋯ menu closes it, and the reverse", async ({ page }) => {
  // The column's menu: a right click on its header
  await header(page, 1).click({ button: "right" });
  await expect(menu(page)).toHaveCount(1);
  await expect(menuTitle(page)).toContainText("Column");
  await hoverCell(page, cell(page, 1, 0));
  await shownBar(page).locator("button[aria-label='More']").click();
  await expect(menu(page)).toHaveCount(1);
  await expect(menuTitle(page)).toContainText("Table");
  await header(page, 1).click({ button: "right" });
  await expect(menu(page)).toHaveCount(1);
  await expect(menuTitle(page)).toContainText("Column");
});

test("Copy as Markdown in the ⋯ menu: the table as plain markdown in the clipboard, no hidden tags", async ({ page }) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await setPage(page, "# Test\n\n| Item | Qty |\n|---|--:|\n| **Pear** | 3 <meta formulas.f='=1+2'> |\n| <meta core.table core.name='fruit'> |\n");
  await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(1);
  await hoverCell(page, cell(page, 1, 0));
  await shownBar(page).locator("button[aria-label='More']").click();
  await menu(page).getByTestId("swt-menu-item").filter({ hasText: "Copy as Markdown" }).click();
  // (The system's clipboard on Windows gives its line breaks as CRLF)
  await expect.poll(() => page.evaluate(async () => (await navigator.clipboard.readText()).replaceAll("\r\n", "\n"))).toBe("| Item | Qty |\n|---|---:|\n| **Pear** | 3 |\n");
});

test.describe("Toolbar and menus", () => {
  test("the toolbar shows over the table hovered; its ⋯ menu has the core's items and closes with Esc", async ({ page }) => {
    await hoverCell(page, cell(page, 2, 1));
    await expect(shownBar(page)).toBeVisible();
    await page.locator("[data-testid='swt-bar'] button[aria-label='More']").click();
    const items = menu(page).getByTestId("swt-menu-item");
    await expect(items.filter({ hasText: "Format table" })).toHaveCount(1);
    await expect(items.filter({ hasText: "Edit markdown" })).toHaveCount(1);
    await expect(items.filter({ hasText: "Silverware Table settings…" })).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(menu(page)).toHaveCount(0);
  });

  test("the settings dialog is of one height whatever its tab shows, 720px where the window has room", async ({ page }) => {
    await hoverCell(page, cell(page, 2, 1));
    await page.locator("[data-testid='swt-bar'] button[aria-label='More']").click();
    await menu(page).getByTestId("swt-menu-item").filter({ hasText: "Silverware Table settings…" }).click();
    const dialog = page.getByRole("dialog", { name: "Silverware Table settings" });
    const tabs = dialog.getByRole("tab");
    const heights: number[] = [];
    for (let i = 0; i < (await tabs.count()); i++) {
      await tabs.nth(i).click();
      heights.push(Math.round((await dialog.boundingBox())!.height));
    }
    // (The test's window: 800px high, the dialog 720px)
    expect(new Set(heights)).toEqual(new Set([720]));
  });

  test("a right click opens the cell's menu; a press elsewhere closes it", async ({ page }) => {
    await cell(page, 2, 1).click({ button: "right" });
    await expect(menuTitle(page)).toHaveText("Cell: Qty, row 2");
    await page.mouse.click(5, 5);
    await expect(menu(page)).toHaveCount(0);
  });

  test("a header's menu asked for while a cell is edited opens on the table rendered anew", async ({ page }) => {
    await cell(page, 1, 0).dblclick();
    await page.keyboard.type("x");
    // The right click saves the edit: the table is rendered anew under the menu
    await rendersAnew(page, () => header(page, 1).click({ button: "right" }));
    await expect(menuTitle(page)).toHaveText("Column: Qty");
    await expect(menu(page)).toHaveCount(1);
    expect(await markdown(page)).toMatch(/\| Pearx +\| +3 \|/);
    // Its items act on the table as it is now
    await menu(page).locator('[data-testid="swt-segment"][aria-label="Sort descending"]').click();
    await expect(columnCells(page, 1)).toHaveText(["24", "10", "7", "3", "2", "1"]);
  });
});

// Silverware Core's menus (step 7, unit 4): Tab out of a menu closes it, an entry's dialog stays, a menu scrolled stays
// scrolled as it is placed again
test.describe("Menus as Silverware Core's", () => {
  /** What has the focus now, marked so it is found again */
  const markFocused = (page: Page) => page.evaluate(() => document.activeElement?.setAttribute("data-test-focused", ""));
  const markedFocused = (page: Page) => page.evaluate(() => !!document.activeElement?.hasAttribute("data-test-focused"));

  test("Tab past the ⋯ menu's last control closes it, and Shift+Tab as it opened; the focus back where it was", async ({ page }) => {
    await cell(page, 1, 0).click();
    await markFocused(page);
    await hoverCell(page, cell(page, 1, 0));
    await shownBar(page).locator("button[aria-label='More']").click();
    await expect(menu(page)).toHaveCount(1);
    await menu(page).getByTestId("swt-menu-item").last().focus();
    await page.keyboard.press("Tab");
    await expect(menu(page)).toHaveCount(0);
    expect(await markedFocused(page)).toBe(true);
    await hoverCell(page, cell(page, 1, 0));
    await shownBar(page).locator("button[aria-label='More']").click();
    await expect(menu(page)).toHaveCount(1);
    await page.keyboard.press("Shift+Tab");
    await expect(menu(page)).toHaveCount(0);
    expect(await markedFocused(page)).toBe(true);
  });

  test("an entry opening a dialog: the menu closed first, the dialog stays", async ({ page }) => {
    await hoverCell(page, cell(page, 2, 1));
    await page.locator("[data-testid='swt-bar'] button[aria-label='More']").click();
    await menu(page).getByTestId("swt-menu-item").filter({ hasText: "Silverware Table settings…" }).click();
    await expect(page.getByRole("dialog", { name: "Silverware Table settings" })).toBeVisible();
    await expect(menu(page)).toHaveCount(0);
    // (Still there once the click is done with: nothing of the menu's closing took it)
    await expect(page.getByRole("dialog", { name: "Silverware Table settings" })).toBeVisible();
  });

  test("the settings opened over a selected cell, pressed in and closed by Cancel: the cell still selected, typing edits it", async ({ page }) => {
    await cell(page, 2, 1).click();
    await expect(cell(page, 2, 1)).toHaveAttribute("data-swt-selected");
    const before = await markdown(page);
    await hoverCell(page, cell(page, 2, 1));
    await shownBar(page).locator("button[aria-label='More']").click();
    await menu(page).getByTestId("swt-menu-item").filter({ hasText: "Silverware Table settings…" }).click();
    const settings = page.getByRole("dialog", { name: "Silverware Table settings" });
    await expect(settings).toBeVisible();
    // A press in the dialog is not a press beside the table: the selection stays as with Esc
    await settings.getByTestId("swt-settings-cancel").click();
    await expect(settings).toHaveCount(0);
    await expect(cell(page, 2, 1)).toHaveAttribute("data-swt-selected");
    await page.keyboard.type("Q");
    await expect(page.getByTestId("swt-cell-editor")).toBeFocused();
    expect(await markdown(page)).toBe(before);
  });

  test("a column's menu scrolled in a short window stays scrolled as the pointer goes on over the cells", async ({ page }) => {
    await page.setViewportSize({ width: 1000, height: 320 });
    await header(page, 1).click({ button: "right" });
    await expect(menuTitle(page)).toContainText("Column");
    const box = menu(page);
    await expect.poll(() => box.evaluate((one) => one.scrollHeight > one.clientHeight)).toBe(true);
    await box.evaluate((one) => void (one.scrollTop = 60));
    // (Each move over a cell places the menu again by its cell)
    await hoverCell(page, cell(page, 1, 0));
    await hoverCell(page, cell(page, 2, 0));
    await expect.poll(() => box.evaluate((one) => one.scrollTop)).toBe(60);
  });
});

test.describe("Grips", () => {
  const rowGrip = (page: Page) => page.locator("[data-testid='swt-grip']:not([data-testid='swt-grip-column'])");

  test("a row's grip selects the row, a second click opens its menu", async ({ page }) => {
    await hoverCell(page, cell(page, 2, 1));
    await rowGrip(page).click();
    await expect(table(page).locator("[data-swt-selected]")).toHaveCount(4);
    await rowGrip(page).click();
    await expect(menuTitle(page)).toHaveText("Row 2");
  });

  /** The first row dragged by its grip to the bottom edge of the third */
  async function dragFirstRowDown(page: Page, release = true): Promise<void> {
    await hoverCell(page, cell(page, 1, 1));
    const grip = await center(rowGrip(page));
    const third = (await cell(page, 3, 1).boundingBox())!;
    await drag(page, rowGrip(page), { x: grip.x, y: third.y + third.height - 2 }, { release });
  }

  test("a row dragged by its grip moves in the markdown", async ({ page }) => {
    await rendersAnew(page, () => dragFirstRowDown(page));
    await expect(columnCells(page, 0)).toHaveText(["apple", "Fig", "Pear", "Banana", "Kiwi", "Šípek"]);
    expect(await markdown(page)).toMatch(/\| Fig[^\n]*\n\| Pear/);
  });

  test("a row dragged in a table scrolled sideways keeps the table where it is scrolled", async ({ page }) => {
    const widget = table(page);
    // Wider than its box (style set here: no table of the sample is): once the
    // layout is followed (a scroll), the box scrolls sideways, not clipped as one that fits
    await widget.evaluate((w) => {
      w.style.maxWidth = "250px";
      w.querySelector("table")!.style.minWidth = "600px";
      w.ownerDocument.defaultView!.dispatchEvent(new Event("scroll"));
    });
    await expect(widget).not.toHaveAttribute("data-swt-sticky-native");
    await widget.evaluate((w) => (w.scrollLeft = 60));
    await expect.poll(() => widget.evaluate((w) => w.scrollLeft)).toBe(60);
    // While dragging: the row grip is near the box's left edge, which scrolls nothing sideways.
    // (Once let go, the table rendered anew has not the style set here: its scroll is not checked.)
    await dragFirstRowDown(page, false);
    expect(await widget.evaluate((w) => w.scrollLeft)).toBe(60);
    await page.keyboard.press("Escape");
    await page.mouse.up();
  });
});

test("Remove metadata in a cell's menu asks, then takes off that cell's hidden tags only", startingOn("# Test\n\n| Item | Qty |\n|---|---|\n| Pear <meta core.n='pear'> | 3 <meta formulas.f='=1+2'> |\n"), async ({ page }) => {
  await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(1);
  await cell(page, 1, 1).click({ button: "right" });
  const item = menu(page).getByTestId("swt-menu-item").filter({ hasText: "Remove metadata" });
  // Last, with deleting
  await expect(menu(page).getByTestId("swt-menu-item").last()).toHaveText("Remove metadata");
  const asked = await answerConfirm(page, true, () => item.click());
  // (The playground's tables are formatted as they are written: autoFormat)
  await expect.poll(() => markdown(page)).not.toContain("formulas.f");
  expect(await markdown(page)).toMatch(/\| Pear <meta core\.n='pear'> \| 3 +\|/);
  expect(asked).toBe("Remove the metadata of this cell, what Formulas (1 cell) keeps in it? Cells keep their text, a formula's cell its result. Ctrl+Z brings it back.");
});

test("Delete table, last in the ⋯ menu, asks and takes the table out of the page; No keeps it", startingOn("# Test\n\n| Item | Qty |\n|---|---|\n| Pear | 3 |\n\nBetween.\n\n| City |\n|---|\n| Brno |\n"), async ({ page }) => {
  await expect(table(page, 1).locator("tr[data-swt-row]")).toHaveCount(1);
  const deleteFirst = (yes: boolean) =>
    answerConfirm(page, yes, async () => {
      await hoverCell(page, cell(page, 1, 0));
      await shownBar(page).locator("button[aria-label='More']").click();
      const items = page.locator("[data-testid='swt-popup'] [data-testid='swt-menu-item']");
      await expect(items.last()).toHaveText("Delete table");
      await items.last().click();
    });
  await deleteFirst(false);
  expect(await markdown(page)).toContain("| Pear | 3 |");
  const asked = await deleteFirst(true);
  await expect.poll(() => markdown(page)).toBe("# Test\n\nBetween.\n\n| City |\n|---|\n| Brno |\n");
  expect(asked).toBe("Delete the table (1 row) from the page? Ctrl+Z brings it back.");
  // The toolbar and menu of the table deleted do not stay
  await expect(page.getByTestId("swt-popup")).toHaveCount(0);
});
