// On a touch screen (the "touch" project: a phone's viewport, touch events)
import type { Locator, Page } from "@playwright/test";
import { barAction, barButton, cell, center, expect, followPageScroll, header, heldThenSwiped, laidAboveWindowBottom, hostCursorAtTheEnd, hostKeyboardHidden, hostSeesHardwareKeyboard, longPress, markdown, menu, menuTitle, notification, reload, rendersAnew, runSilverBulletCommand, scrollPage, scrollPageBy, settled, standInVirtualKeyboard, startingOn, swipe, table, tableIcon, tap, target, test, windowResizedBy, shownBar } from "./helpers.ts";

test.describe("Touch", () => {
  test("a long press on a cell opens its menu", async ({ page }) => {
    await longPress(page, cell(page, 2, 0));
    await expect(menuTitle(page)).toHaveText(/^Cell: Name, row 2/);
  });

  test("a tap on cells selected opens their menu; a tap selects one cell", async ({ page }) => {
    await tap(page, cell(page, 1, 0));
    await expect(page.locator("[data-swt-selected]")).toHaveCount(1);
    await page.keyboard.press("Shift+ArrowDown");
    await expect(page.locator("[data-swt-selected]")).toHaveCount(2);
    await tap(page, cell(page, 1, 0));
    await expect(menuTitle(page)).toHaveText("2 cells");
    await expect(menu(page)).toHaveCount(1);
  });

  test("a tap on a choice of the list while typing a formula inserts it, the editor staying open", async ({ page }) => {
    // Select mode: the first tap selects the cell, the second edits it
    await tap(page, cell(page, 1, 3));
    await tap(page, cell(page, 1, 3));
    const field = page.getByTestId("swt-cell-editor");
    await expect(field).toBeFocused();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("=su");
    const sum = page.locator("[data-testid='swt-formula-choice']", { has: page.locator("code", { hasText: /^SUM$/ }) });
    await expect(sum).toBeVisible();
    await tap(page, sum);
    await expect(field).toHaveValue("=SUM(");
    await expect(field).toBeFocused();
  });

  test("Enter on the last row adds a row and edits it, the focus never let go of on the way: the keyboard stays", async ({ page }) => {
    const rows = await table(page).locator("tr[data-swt-row]").count();
    const last = cell(page, rows, 1);
    await tap(page, last);
    await tap(page, last);
    const field = page.getByTestId("swt-cell-editor");
    await expect(field).toBeFocused();
    // Whether the focus ever went nowhere (to the page's body: the keyboard would go)
    await page.evaluate(() => {
      (window as unknown as { lost: number }).lost = 0;
      document.addEventListener("focusout", (e) => {
        if (!(e as FocusEvent).relatedTarget) (window as unknown as { lost: number }).lost++;
      });
    });
    await page.keyboard.press("Control+a");
    await page.keyboard.type("7");
    await page.keyboard.press("Enter");
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(rows + 1);
    await expect(page.getByTestId("swt-cell-editor")).toBeFocused();
    expect(await page.evaluate(() => (window as unknown as { lost: number }).lost)).toBe(0);
  });

  test("Enter in the field keeping the keyboard up between two cells' fields: a done key (Android's next went to SilverBullet's page title), nothing done, the focus let go of", async ({ page }) => {
    const first = cell(page, 1, 1);
    await tap(page, first);
    await tap(page, first);
    await expect(page.getByTestId("swt-cell-editor")).toBeFocused();
    await page.keyboard.type("7");
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("swt-cell-editor")).toBeFocused();
    // The keeper (put in the page as the first cell's field went): focused, as it is while no cell's field has come
    const keeper = page.locator("body > input[aria-hidden='true']");
    await expect(keeper).toHaveAttribute("enterkeyhint", "done");
    await keeper.evaluate((field: HTMLInputElement) => {
      field.focus();
      document.addEventListener("keydown", (event) => void ((window as unknown as { enter: boolean }).enter = event.defaultPrevented));
    });
    await page.keyboard.press("Enter");
    expect(await page.evaluate(() => (window as unknown as { enter: boolean }).enter)).toBe(true);
    await expect(keeper).not.toBeFocused();
    // (On a phone Android's next moved the focus into the page's title: confirmed on a real phone by hand)
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  });

  test("a cell edited, another tapped (only selected): saved, and the keyboard goes as it is written, not kept for a field that never comes", startingOn("# Test\n\n| Name | Score |\n|---|---|\n| Pear | 10 |\n| Fig | 60 |\n\nAfter\n"), async ({ page }) => {
    await tap(page, cell(page, 1, 0));
    await tap(page, cell(page, 1, 0));
    await expect(page.getByTestId("swt-cell-editor")).toBeFocused();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("Apple");
    await rendersAnew(page, () => tap(page, cell(page, 2, 1)));
    await settled(page);
    expect(await markdown(page)).toContain("| Apple |");
    await expect(cell(page, 2, 1)).toHaveAttribute("data-swt-selected");
    await expect(page.getByTestId("swt-cell-editor")).toHaveCount(0);
    // Read at once: the keeper let go of only after its wait (3 s) would still have the focus here, the keyboard up
    expect(await page.evaluate(() => document.activeElement?.matches("body > input[aria-hidden='true']") ?? false)).toBe(false);
  });

  test("Edit mode: a cell edited, another tapped: saved, that cell edited, the focus never let go of on the way: the keyboard stays", startingOn("# Test\n\n| Name | Score |\n|---|---|\n| Pear | 10 |\n| Fig | 60 |\n\nAfter\n"), async ({ page }) => {
    await page.evaluate(() => localStorage.setItem("silverware.table.editMode", "on"));
    await reload(page);
    await tap(page, cell(page, 1, 0));
    const field = page.getByTestId("swt-cell-editor");
    await expect(field).toBeFocused();
    await page.evaluate(() => {
      (window as unknown as { lost: number }).lost = 0;
      document.addEventListener("focusout", (e) => {
        if (!(e as FocusEvent).relatedTarget) (window as unknown as { lost: number }).lost++;
      });
    });
    await page.keyboard.press("Control+a");
    await page.keyboard.type("Apple");
    await rendersAnew(page, () => tap(page, cell(page, 2, 1)));
    await expect(field).toBeFocused();
    await expect(field).toHaveValue("60");
    expect(await markdown(page)).toContain("| Apple |");
    expect(await page.evaluate(() => (window as unknown as { lost: number }).lost)).toBe(0);
  });

  test("Edit mode, the sheet view: a cell edited, the empty cell under the table tapped: saved, that cell edited, the focus never let go of on the way", startingOn("# Test\n\n| Item | Qty |\n|---|---|\n| Pear | 3 |\n| <meta core.table core.name='a' sheet.name='Plan' sheet.at='A1'> |\n"), async ({ page }) => {
    await page.evaluate(() => localStorage.setItem("silverware.table.editMode", "on"));
    await reload(page);
    await tap(page, cell(page, 1, 0));
    await page.keyboard.press("Escape");
    await (await tableIcon(page, "Sheet view")).click();
    const a = page.locator("[data-testid='swt-sheet-board'] [data-testid='swt-table']", { hasText: "Pear" });
    await expect(a).toBeVisible();
    await tap(page, a.locator("tr[data-swt-row='1'] > td").nth(1));
    const field = page.getByTestId("swt-cell-editor");
    await expect(field).toBeFocused();
    await page.evaluate(() => {
      (window as unknown as { lost: number }).lost = 0;
      document.addEventListener("focusout", (e) => {
        if (!(e as FocusEvent).relatedTarget) (window as unknown as { lost: number }).lost++;
      });
    });
    await page.keyboard.press("Control+a");
    await page.keyboard.type("7");
    // The empty cell under the table's first column: its field opens once the edit is saved
    const box = (await a.locator("tr[data-swt-row='1'] > td").nth(0).boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height * 1.5);
    await expect(page.locator("[data-testid='swt-sheet-cell'] [data-testid='swt-cell-editor']")).toBeFocused();
    await expect.poll(() => markdown(page)).toMatch(/\| Pear \| 7 +\|/);
    expect(await page.evaluate(() => (window as unknown as { lost: number }).lost)).toBe(0);
  });

  test("the selection's handles show after a touch, the fill handle does not", async ({ page }) => {
    await tap(page, cell(page, 2, 1));
    await expect(page.getByTestId("swt-select-start").or(page.getByTestId("swt-select-end")).first()).toBeVisible();
    await expect(page.getByTestId("swt-fill-handle")).toBeHidden();
  });

  // Rows enough that the last shown is below the filter's bubble (on a phone it is as wide as the table)
  const FILTER_PAGE = ["# Test", "", "| Item | Status |", "|---|---|", "| Pear | open |", "| Fig | done |", "| Kiwi | open |", "| Plum | open |", "| Lime | open |", "| Date | open |", ""].join("\n");
  test("a cell tapped while a field of the filter row is typed in: the field leaves the focus, its bubble goes, the filter stored", startingOn(FILTER_PAGE), async ({ page }) => {
    const shown = page.locator(".sb-table-widget[data-testid=swt-table] tr[data-swt-row]:not([data-swt-hidden]) > td:first-child");
    await barAction(page, "Filter");
    const field = page.locator("[data-testid='swt-filter-row'] input[data-testid='swt-filter']").nth(1);
    await tap(page, field);
    await expect(field).toBeFocused();
    await page.keyboard.type("=open");
    await expect(shown).toHaveText(["Pear", "Kiwi", "Plum", "Lime", "Date"]);
    await expect(page.getByTestId("swt-filter-bubble").filter({ visible: true })).toBeVisible();
    await rendersAnew(page, () => tap(page, cell(page, 6, 0)));
    // No filter field has the focus (the field checked may be the table's rendered anew)
    await expect(page.locator("input[data-testid='swt-filter']:focus")).toHaveCount(0);
    await expect(page.getByTestId("swt-filter-bubble").filter({ visible: true })).toHaveCount(0);
    await expect(cell(page, 6, 0)).toHaveAttribute("data-swt-selected");
    await expect(shown).toHaveText(["Pear", "Kiwi", "Plum", "Lime", "Date"]);
    expect(await markdown(page)).toContain("filters.-c-status.condition='=open'");
  });
});

test.describe("Touch: the selection's handles", () => {
  // What a finger takes at each handle's middle: the handle itself, not the header held over the rows nor nothing past
  // the table's box (a theme's header opaque, a table's box clipped as a card)
  const takenAtHandles = (page: Page) =>
    page.evaluate(() =>
      [...document.querySelectorAll("[data-testid='swt-select-start'], [data-testid='swt-select-end']")].map((handle) => {
        const r = handle.getBoundingClientRect();
        return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === handle;
      }),
    );

  test("on the first row under the header and on a whole row, each handle taken where it shows", startingOn("# Test\n\n| Header A | Header B |\n|---|---|\n| Cell A | Cell B |\n\nAfter\n"), async ({ page }) => {
    await tap(page, cell(page, 1, 0));
    await expect(page.getByTestId("swt-select-start").or(page.getByTestId("swt-select-end"))).toHaveCount(2);
    await expect.poll(() => takenAtHandles(page)).toEqual([true, true]);
    // The whole row: its corners, and handles in its middle, inside the table at its bottom edge
    await page.keyboard.press("Shift+ArrowRight");
    await expect(page.locator("[data-swt-selected]")).toHaveCount(2);
    await expect(page.getByTestId("swt-select-start").or(page.getByTestId("swt-select-end")).and(page.locator("[data-swt-at-mid]"))).toHaveCount(2);
    await expect.poll(() => takenAtHandles(page)).toEqual([true, true, true, true]);
  });
});

// A whole row's or column's selection keeps its corners, which make it a range of cells, and adds the handles in the
// middle of its edges (rings, not dots), which grow or shrink it by whole rows (columns); the whole table, corners only
test.describe("Touch: a whole row's or column's selection", () => {
  const PAGE = "# Test\n\n| Name | Qty | Note |\n|---|---|---|\n| Pear | 3 | ripe |\n| Fig | 2 | dried |\n| Kiwi | 5 | green |\n| Plum | 1 | sour |\n| Lime | 4 | tart |\n\nAfter\n";
  const corners = (page: Page) => page.getByTestId("swt-select-start").or(page.getByTestId("swt-select-end")).and(page.locator(":not([data-swt-mid])"));
  const mids = (page: Page) => page.getByTestId("swt-select-start").or(page.getByTestId("swt-select-end")).and(page.locator("[data-swt-mid]"));
  const selected = (page: Page) => table(page).locator("[data-swt-selected]");
  /** The middle of an element, and whether a finger there takes it */
  const fingerOn = (target: Locator) =>
    target.evaluate((element) => {
      const r = element.getBoundingClientRect();
      const x = r.x + r.width / 2;
      const y = r.y + r.height / 2;
      return { x, y, taken: document.elementFromPoint(x, y) === element };
    });
  /** A handle dragged by a finger from its middle to a cell's */
  const dragTo = async (page: Page, handle: Locator, to: Locator) => {
    const from = await fingerOn(handle);
    expect(from.taken).toBe(true);
    const box = (await to.boundingBox())!;
    await swipe(page, from.x, from.y, box.x + box.width / 2, box.y + box.height / 2);
  };
  // A column (row) selected whole by its grip, as a user does: a cell tapped, then the grip shown for it
  const selectColumn = async (page: Page, column: number) => {
    await tap(page, cell(page, 1, column));
    await tap(page, page.getByTestId("swt-grip-column").filter({ visible: true }));
    await expect(selected(page)).toHaveCount(6);
  };
  const selectRow = async (page: Page, row: number, columns = 3) => {
    await tap(page, cell(page, row, 0));
    await tap(page, page.getByTestId("swt-grip").filter({ visible: true }));
    await expect(selected(page)).toHaveCount(columns);
  };

  test("a whole column: its corners and the handles in the middle of its sides, each a finger takes, told apart by their look", startingOn(PAGE), async ({ page }) => {
    await selectColumn(page, 1);
    await expect(corners(page)).toHaveCount(2);
    await expect(mids(page)).toHaveCount(2);
    // The corners at the header's top left and the last cell's bottom right; the middle ones on the column's sides
    await expect(header(page, 1).locator("[data-testid='swt-select-start']:not([data-swt-mid])")).toHaveCount(1);
    await expect(cell(page, 5, 1).locator("[data-testid='swt-select-end']:not([data-swt-mid])")).toHaveCount(1);
    await expect(mids(page).and(page.locator("[data-swt-at-mid]"))).toHaveCount(2);
    for (const handle of await page.getByTestId("swt-select-start").or(page.getByTestId("swt-select-end")).all()) expect((await fingerOn(handle)).taken).toBe(true);
    // A ring, not a dot: its middle is not filled as a corner's is
    const fill = (handle: Locator) => handle.evaluate((element) => getComputedStyle(element, "::after").backgroundColor);
    expect(await fill(mids(page).first())).not.toBe(await fill(corners(page).first()));
  });

  test("a whole column's corner dragged: a range of cells, no handles in the middle", startingOn(PAGE), async ({ page }) => {
    await selectColumn(page, 1);
    await dragTo(page, corners(page).nth(1), cell(page, 3, 2));
    // The header to the third row, columns Qty and Note
    await expect(selected(page)).toHaveCount(8);
    await expect(cell(page, 4, 1)).not.toHaveAttribute("data-swt-selected");
    await expect(mids(page)).toHaveCount(0);
    await expect(corners(page)).toHaveCount(2);
    await expect(cell(page, 3, 2).getByTestId("swt-select-end")).toHaveCount(1);
  });

  test("a whole column's handle in the middle dragged: whole columns added", startingOn(PAGE), async ({ page }) => {
    await selectColumn(page, 1);
    await dragTo(page, mids(page).and(page.getByTestId("swt-select-end")), cell(page, 2, 2));
    await expect(selected(page)).toHaveCount(12);
    await expect(cell(page, 5, 2)).toHaveAttribute("data-swt-selected");
    await expect(header(page, 2)).toHaveAttribute("data-swt-selected");
    await expect(mids(page)).toHaveCount(2);
  });

  test("a whole row: its corners and the handles in the middle of its top and bottom; a corner dragged, a range of cells", startingOn(PAGE), async ({ page }) => {
    await selectRow(page, 2);
    await expect(corners(page)).toHaveCount(2);
    await expect(mids(page)).toHaveCount(2);
    for (const handle of await page.getByTestId("swt-select-start").or(page.getByTestId("swt-select-end")).all()) expect((await fingerOn(handle)).taken).toBe(true);
    await dragTo(page, corners(page).nth(1), cell(page, 4, 1));
    // Rows 2 to 4, the first two columns
    await expect(selected(page)).toHaveCount(6);
    await expect(cell(page, 2, 2)).not.toHaveAttribute("data-swt-selected");
    await expect(mids(page)).toHaveCount(0);
  });

  test("a whole row's handle in the middle dragged: whole rows added", startingOn(PAGE), async ({ page }) => {
    await selectRow(page, 2);
    await dragTo(page, mids(page).and(page.getByTestId("swt-select-end")), cell(page, 4, 0));
    await expect(selected(page)).toHaveCount(9);
    await expect(cell(page, 4, 2)).toHaveAttribute("data-swt-selected");
    await expect(mids(page)).toHaveCount(2);
  });

  test("the whole table: its corners alone", startingOn(PAGE), async ({ page }) => {
    await tap(page, header(page, 0).getByTestId("swt-head-name"));
    await expect(header(page, 0)).toHaveAttribute("data-swt-selected");
    for (let i = 0; i < 2; i++) await page.keyboard.press("Shift+ArrowRight");
    for (let i = 0; i < 5; i++) await page.keyboard.press("Shift+ArrowDown");
    await expect(selected(page)).toHaveCount(18);
    await expect(corners(page)).toHaveCount(2);
    await expect(mids(page)).toHaveCount(0);
    await expect(header(page, 0).getByTestId("swt-select-start")).toHaveCount(1);
    await expect(cell(page, 5, 2).getByTestId("swt-select-end")).toHaveCount(1);
  });

  test("a tap in a whole column's or row's selection opens its menu", startingOn(PAGE), async ({ page }) => {
    await selectColumn(page, 1);
    // (Where a finger takes the cell, not a handle)
    expect((await fingerOn(cell(page, 1, 1).getByTestId("swt-cell-content"))).taken).toBe(true);
    await tap(page, cell(page, 1, 1).getByTestId("swt-cell-content"));
    await expect(menu(page)).toHaveCount(1);
    await expect(menuTitle(page)).toHaveText(/Qty/);
    await page.keyboard.press("Escape");
    await expect(menu(page)).toHaveCount(0);
    await selectRow(page, 3);
    expect((await fingerOn(cell(page, 3, 0).getByTestId("swt-cell-content"))).taken).toBe(true);
    await tap(page, cell(page, 3, 0).getByTestId("swt-cell-content"));
    await expect(menu(page)).toHaveCount(1);
    await expect(menuTitle(page)).toHaveText(/[Rr]ow/);
  });

  // A tap without movement on a ring opens the menu as a tap in the selection does; a drag starts as the finger moves
  // (the user's decision, 2026-12-10, step 10's overview items 176 and 219)
  test("a tap on a whole column's or row's ring opens its menu, nothing selected anew", startingOn(PAGE), async ({ page }) => {
    await selectColumn(page, 1);
    await expect(mids(page)).toHaveCount(2);
    await tap(page, mids(page).first());
    await expect(menu(page)).toHaveCount(1);
    await expect(menuTitle(page)).toHaveText(/Qty/);
    await expect(selected(page)).toHaveCount(6);
    await page.keyboard.press("Escape");
    await expect(menu(page)).toHaveCount(0);
    await selectRow(page, 3);
    await expect(mids(page)).toHaveCount(2);
    await tap(page, mids(page).nth(1));
    await expect(menu(page)).toHaveCount(1);
    await expect(menuTitle(page)).toHaveText(/[Rr]ow/);
    await expect(selected(page)).toHaveCount(3);
  });

  const WIDE = `# Test\n\n| ${Array.from({ length: 8 }, (_, i) => `Column number ${i + 1}`).join(" | ")} |\n|${"---|".repeat(8)}\n${[1, 2, 3].map((r) => `| ${Array.from({ length: 8 }, (_, i) => `a longer value ${r}.${i + 1}`).join(" | ")} |`).join("\n")}\n\nAfter\n`;
  test("a wide table scrolled sideways: a whole row's handles in the middle of what shows of it, its corners at its ends", startingOn(WIDE), async ({ page }) => {
    const box = page.locator('.sb-table-widget[data-testid="swt-table"]');
    await selectRow(page, 2, 8);
    await box.evaluate((element) => void (element.scrollLeft = 300));
    // The middle of what shows of the table's box
    const middle = () =>
      box.evaluate((element) => {
        const r = element.getBoundingClientRect();
        return (Math.max(r.left, 0) + Math.min(r.right, innerWidth)) / 2;
      });
    const midX = async () => (await fingerOn(mids(page).first())).x;
    await expect.poll(async () => Math.abs((await midX()) - (await middle()))).toBeLessThanOrEqual(2);
    expect(Math.abs((await fingerOn(mids(page).nth(1))).x - (await middle()))).toBeLessThanOrEqual(2);
    for (const handle of await mids(page).all()) expect((await fingerOn(handle)).taken).toBe(true);
    await expect(cell(page, 2, 0).getByTestId("swt-select-start")).toHaveCount(1);
    await expect(cell(page, 2, 7).getByTestId("swt-select-end")).toHaveCount(1);
  });

  // The same table, its first column pinned: what shows of the row scrolls beside it
  const PINNED = WIDE.replace("\n\nAfter\n", "\n| <meta core.table core.pin-left='1'> |\n\nAfter\n");
  test("a wide table with a pinned column scrolled sideways: a whole row's handles in the middle of what scrolls, clear of the pinned column", startingOn(PINNED), async ({ page }) => {
    const box = page.locator('.sb-table-widget[data-testid="swt-table"]');
    await expect(cell(page, 2, 0)).toHaveAttribute("data-swt-pin", "left");
    await selectRow(page, 2, 8);
    await box.evaluate((element) => void (element.scrollLeft = 300));
    // Between the pinned column's right and the box's, a ring's half clear of the pinned column
    const middle = () =>
      page.evaluate(() => {
        const r = document.querySelector('.sb-table-widget[data-testid="swt-table"]')!.getBoundingClientRect();
        const pinned = document.querySelector(".sb-table-widget[data-testid=swt-table] tr:first-child > [data-swt-pin='left']")!.getBoundingClientRect();
        return (Math.max(pinned.right + 20, 0) + Math.min(r.right, innerWidth)) / 2;
      });
    await expect.poll(async () => Math.abs((await fingerOn(mids(page).first())).x - (await middle()))).toBeLessThanOrEqual(2);
    for (const handle of await mids(page).all()) expect((await fingerOn(handle)).taken).toBe(true);
  });

  test("a whole column's header keeps its width handle, apart from the handles in the middle; dragged, the width stored", startingOn(PAGE), async ({ page }) => {
    await selectColumn(page, 1);
    const width = header(page, 1).getByTestId("swt-col-resize");
    await expect(width).toBeVisible();
    const at = await fingerOn(width);
    expect(at.taken).toBe(true);
    for (const handle of await mids(page).all()) expect((await fingerOn(handle)).taken).toBe(true);
    const before = (await header(page, 1).boundingBox())!.width;
    await rendersAnew(page, () => swipe(page, at.x, at.y, at.x + 30, at.y));
    await expect.poll(() => markdown(page)).toMatch(/widths\.-c-qty\.size='\d+'/);
    const stored = (await markdown(page)).match(/widths\.-c-qty\.size='(\d+)'/)![1]!;
    expect(Math.abs(Number(stored) - (before + 30))).toBeLessThanOrEqual(2);
  });
});

test.describe("Touch: column widths", () => {
  const PAGE = "# Test\n\n| Name | Qty | Note |\n|---|---|---|\n| Pear | 3 | ripe |\n| Fig | 2 | dried |\n\nAfter\n";
  // Where the page and the table's box are scrolled: a drag of a handle scrolls neither
  const scrolled = (page: Page) =>
    page.evaluate(() => {
      const box = document.querySelector<HTMLElement>('.sb-table-widget[data-testid="swt-table"]');
      return [document.querySelector<HTMLElement>("#sb-main .cm-scroller")?.scrollTop ?? scrollY, box?.scrollLeft ?? 0];
    });
  /** The middle of what shows of an element, and whether a finger there takes it */
  const fingerOn = async (target: Locator) =>
    target.evaluate((element) => {
      const r = element.getBoundingClientRect();
      const x = r.x + r.width / 2;
      const y = r.y + r.height / 2;
      return { x, y, width: r.width, height: r.height, taken: document.elementFromPoint(x, y) === element };
    });
  // A tap on a header's name (its middle may be its sort button, shown on a touch screen)
  const tapHeader = (page: Page, column: number) => tap(page, header(page, column).getByTestId("swt-head-name"));

  test("a header tapped shows its edge's handle, a finger wide; dragged, the column's width is stored, the next column giving it, the page not scrolled", startingOn(PAGE), async ({ page }) => {
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(2);
    const before = await Promise.all([0, 1, 2].map(async (column) => (await header(page, column).boundingBox())!.width));
    await tapHeader(page, 0);
    await expect(header(page, 0)).toHaveAttribute("data-swt-selected");
    const handle = header(page, 0).getByTestId("swt-col-resize");
    await expect(handle).toBeVisible();
    const at = await fingerOn(handle);
    expect(at.taken).toBe(true);
    expect(at.width).toBeGreaterThanOrEqual(40);
    expect(at.height).toBeGreaterThanOrEqual(40);
    // Only the header selected has one a finger takes
    expect((await fingerOn(header(page, 1).getByTestId("swt-col-resize"))).taken).toBe(false);
    // A tap on it, a finger's shake within it: nothing written, the header still selected, no editor, no menu
    await swipe(page, at.x, at.y, at.x + 6, at.y);
    await settled(page);
    expect(await markdown(page)).not.toContain("widths.");
    await expect(header(page, 0)).toHaveAttribute("data-swt-selected");
    await expect(page.getByTestId("swt-cell-editor")).toHaveCount(0);
    await expect(menu(page)).toHaveCount(0);
    const scroll = await scrolled(page);
    await rendersAnew(page, () => swipe(page, at.x, at.y, at.x + 30, at.y));
    await expect.poll(() => markdown(page)).toMatch(/widths\.-c-name\.size='\d+' widths\.-c-qty\.size='\d+' widths\.-c-note\.size='\d+'/);
    const stored = (await markdown(page)).match(/widths\.-c-name\.size='(\d+)'/)![1]!;
    expect(Math.abs(Number(stored) - (before[0]! + 30))).toBeLessThanOrEqual(2);
    expect(await scrolled(page)).toEqual(scroll);
    // Nothing else came of the press: no cell edited, no menu
    await expect(page.getByTestId("swt-cell-editor")).toHaveCount(0);
    await expect(menu(page)).toHaveCount(0);
  });

  test("a double tap on the handle fits the column to its content", startingOn("# Test\n\n| Name | Qty |\n|---|---|\n| A rather long pear name | 3 |\n| <meta core.table widths.-c-name.size='80' widths.-c-qty.size='280' widths.box='360'> |\n\nAfter\n"), async ({ page }) => {
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(1);
    await tapHeader(page, 0);
    const handle = header(page, 0).getByTestId("swt-col-resize");
    await expect(handle).toBeVisible();
    const at = await fingerOn(handle);
    await rendersAnew(page, async () => {
      await page.touchscreen.tap(at.x, at.y);
      await page.touchscreen.tap(at.x, at.y);
    });
    await expect.poll(() => markdown(page)).not.toContain("widths.-c-name.size='80'");
    const fitted = Number((await markdown(page)).match(/widths\.-c-name\.size='(\d+)'/)![1]);
    expect(fitted).toBeGreaterThan(100);
    await expect(page.getByTestId("swt-cell-editor")).toHaveCount(0);
    await expect(menu(page)).toHaveCount(0);
  });

  test("a finger held still on the handle past a long press, then dragged: the width set, no column menu opened", startingOn(PAGE), async ({ page }) => {
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(2);
    await tapHeader(page, 0);
    const handle = header(page, 0).getByTestId("swt-col-resize");
    await expect(handle).toBeVisible();
    const at = await fingerOn(handle);
    await rendersAnew(page, () => heldThenSwiped(page, at.x, at.y, 30));
    await expect.poll(() => markdown(page)).toMatch(/widths\.-c-name\.size='\d+'/);
    await expect(menu(page)).toHaveCount(0);
  });

  // A second finger touching down on the table while the first drags the handle (a palm, a pinch begun): the width
  // follows the first finger alone, whichever is lifted first
  for (const lifted of ["second", "first"] as const) {
    test(`a second finger on the table during the handle's drag, the ${lifted} lifted first: the width follows the first finger alone`, startingOn(PAGE), async ({ page }) => {
      await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(2);
      const before = (await header(page, 0).boundingBox())!.width;
      await tapHeader(page, 0);
      const handle = header(page, 0).getByTestId("swt-col-resize");
      await expect(handle).toBeVisible();
      const at = await fingerOn(handle);
      const other = await center(cell(page, 2, 2));
      const first = (by: number) => ({ id: 1, x: at.x + by, y: at.y });
      const second = (by: number) => ({ id: 2, x: other.x + by, y: other.y });
      await rendersAnew(page, async () => {
        const cdp = await page.context().newCDPSession(page);
        const touch = (type: "touchStart" | "touchMove" | "touchEnd", touchPoints: { id: number; x: number; y: number }[]) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
        await touch("touchStart", [first(0)]);
        for (let i = 1; i <= 5; i++) await touch("touchMove", [first(4 * i)]);
        await touch("touchStart", [first(20), second(0)]);
        for (let i = 1; i <= 5; i++) await touch("touchMove", [first(20), second(10 * i)]);
        // (A touchEnd of CDP's names the points let go)
        if (lifted === "second") {
          await touch("touchEnd", [second(50)]);
          for (let i = 1; i <= 5; i++) await touch("touchMove", [first(20 + 4 * i)]);
        } else {
          await touch("touchEnd", [first(20)]);
          for (let i = 1; i <= 5; i++) await touch("touchMove", [second(50 + 10 * i)]);
        }
        await touch("touchEnd", []);
        await cdp.detach();
      });
      await expect.poll(() => markdown(page)).toMatch(/widths\.-c-name\.size='\d+'/);
      const stored = Number((await markdown(page)).match(/widths\.-c-name\.size='(\d+)'/)![1]);
      expect(Math.abs(stored - (before + (lifted === "second" ? 40 : 20)))).toBeLessThanOrEqual(2);
      await expect(page.getByTestId("swt-cell-editor")).toHaveCount(0);
      await expect(menu(page)).toHaveCount(0);
    });
  }

  test("a tap on a header still selects it, and a long press gives its column's menu", startingOn(PAGE), async ({ page }) => {
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(2);
    await tapHeader(page, 1);
    await expect(header(page, 1)).toHaveAttribute("data-swt-selected");
    await expect(page.locator("[data-swt-selected]")).toHaveCount(1);
    await expect(page.getByTestId("swt-cell-editor")).toHaveCount(0);
    await longPress(page, header(page, 1));
    await expect(menuTitle(page)).toHaveText("Column: Qty");
  });

  test("in the sheet view: a cell tapped shows its column's letter's edge, a finger wide; dragged, the sheet's column width is stored, the board not scrolled; a double tap makes it automatic", startingOn("# Test\n\n| Item | Qty |\n|---|---|\n| Pear | 3 |\n| <meta core.table core.name='a' sheet.name='Plan' sheet.at='A1'> |\n"), async ({ page }) => {
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(1);
    await tap(page, cell(page, 1, 0));
    await (await tableIcon(page, "Sheet view")).click();
    const a = page.locator("[data-testid='swt-sheet-board'] [data-testid='swt-table']", { hasText: "Pear" });
    await expect(a).toBeVisible();
    // (Not the cell selected in the page, which a tap would edit): column B
    await tap(page, a.locator("tr[data-swt-row='1'] > td").nth(1));
    const letter = page.locator("[data-testid='swt-sheet-letters'] > span:not([hidden])", { hasText: /^B$/ });
    const edge = letter.getByTestId("swt-sheet-width");
    await expect(edge).toBeVisible();
    const at = await fingerOn(edge);
    expect(at.taken).toBe(true);
    expect(at.width).toBeGreaterThanOrEqual(40);
    expect(at.height).toBeGreaterThanOrEqual(40);
    // Only the selection's column has one
    await expect(page.locator("[data-testid='swt-sheet-letters'] > span:not([hidden]) > [data-testid='swt-sheet-width']:visible")).toHaveCount(1);
    const board = page.getByTestId("swt-sheet-board");
    const scroll = await board.evaluate((b) => [b.scrollLeft, b.scrollTop]);
    const width = Math.round((await letter.boundingBox())!.width);
    await swipe(page, at.x, at.y, at.x + 60, at.y);
    await expect.poll(() => markdown(page)).toMatch(/sheet\.width\.B='\d+'/);
    // (A pixel either way: a touch's point is whole pixels, the letter's left may not be)
    expect(Math.abs(Number((await markdown(page)).match(/sheet\.width\.B='(\d+)'/)![1]) - (width + 60))).toBeLessThanOrEqual(1);
    expect(await board.evaluate((b) => [b.scrollLeft, b.scrollTop])).toEqual(scroll);
    // A double tap: automatic again
    const again = await fingerOn(edge);
    await page.touchscreen.tap(again.x, again.y);
    await page.touchscreen.tap(again.x, again.y);
    await expect.poll(() => markdown(page)).not.toContain("sheet.width.B=");
    // The selection moved to column A: its letter's edge alone shows
    await tap(page, a.locator("tr[data-swt-row='1'] > td").nth(0));
    await expect(page.locator("[data-testid='swt-sheet-letters'] > span:not([hidden]) > [data-testid='swt-sheet-width']:visible")).toHaveCount(1);
    await expect(page.locator("[data-testid='swt-sheet-letters'] > span:not([hidden])", { hasText: /^A$/ }).getByTestId("swt-sheet-width")).toBeVisible();
  });
});

test.describe("Touch: moving a table on the sheet", () => {
  test("a tap on a table's cell shows its move handle; Move table… in the cell's menu, then a tap, moves it", startingOn("# Test\n\n| Item | Qty |\n|---|---|\n| Pear | 3 |\n| <meta core.table core.name='a' sheet.name='Plan' sheet.at='A1'> |\n\n| City |\n|---|\n| Brno |\n| <meta core.table core.name='b' sheet.name='Plan' sheet.at='D1'> |\n"), async ({ page }) => {
    await expect(table(page, 1).locator("tr[data-swt-row]")).toHaveCount(1);
    await tap(page, cell(page, 1, 0));
    await (await tableIcon(page, "Sheet view")).click();
    const a = page.locator("[data-testid='swt-sheet-board'] [data-testid='swt-table']", { hasText: "Pear" });
    await expect(a).toBeVisible();
    // (Not the cell selected in the page, which a tap would edit)
    const first = a.locator("tr[data-swt-row='1'] > td").nth(1);
    await tap(page, first);
    await expect(page.getByTestId("swt-sheet-grab").filter({ visible: true })).toBeVisible();
    await longPress(page, first);
    await tap(page, page.locator("[data-testid='swt-popup'] [data-testid='swt-menu-item']", { hasText: "Move table…" }));
    // Four rows under a's last row, in its second column: B6
    const box = (await first.boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height * 4.5);
    await expect.poll(() => markdown(page)).toContain("<meta core.table core.name='a' sheet.name='Plan' sheet.at='B6'>");
  });

  test("a table alone (on no sheet): a tap on its cell shows its move handle; Move table…, then a tap, puts it on a new sheet there", startingOn("# Test\n\n| Item | Qty |\n|---|---|\n| Pear | 3 |\n"), async ({ page }) => {
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(1);
    await tap(page, cell(page, 1, 0));
    await (await tableIcon(page, "Sheet view")).click();
    const a = page.locator("[data-testid='swt-sheet-board'] [data-testid='swt-table']", { hasText: "Pear" });
    await expect(a).toBeVisible();
    const first = a.locator("tr[data-swt-row='1'] > td").nth(1);
    await tap(page, first);
    await expect(page.getByTestId("swt-sheet-grab").filter({ visible: true })).toBeVisible();
    await longPress(page, first);
    await tap(page, page.locator("[data-testid='swt-popup'] [data-testid='swt-menu-item']", { hasText: "Move table…" }));
    // Four rows under its last row, in its second column: B6
    const box = (await first.boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height * 4.5);
    await expect.poll(() => markdown(page)).toMatch(/\| Pear +\| 3 +\|\n\| <meta core.table core.name='table1' sheet.name='Sheet1' sheet.at='B6'> \|/);
    await expect(notification(page, "the table is on the sheet Sheet1 now")).toBeVisible();
    await expect(page.locator("[data-testid='swt-sheet-tabs'] [data-testid='swt-sheet-tab']")).toHaveText(["Sheet1"]);
  });

  test("a long press on an empty cell of the sheet opens its menu: Add table here", startingOn("# Test\n\n| Item | Qty |\n|---|---|\n| Pear | 3 |\n| <meta core.table core.name='a' sheet.name='Plan' sheet.at='A1'> |\n\n| Code |\n|---|\n| X1 |\n"), async ({ page }) => {
    await expect(table(page, 1).locator("tr[data-swt-row]")).toHaveCount(1);
    await tap(page, cell(page, 1, 0));
    await (await tableIcon(page, "Sheet view")).click();
    const a = page.locator("[data-testid='swt-sheet-board'] [data-testid='swt-table']", { hasText: "Pear" });
    await expect(a).toBeVisible();
    // Three rows under a's last row, in its first column: A6
    const box = (await a.locator("tr[data-swt-row='1'] > td").first().boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height * 3.5);
    const empty = page.getByTestId("swt-sheet-cell");
    await expect(empty).toBeVisible();
    await longPress(page, empty);
    await expect(menuTitle(page)).toHaveText("Cell A5");
    await tap(page, page.locator("[data-testid='swt-popup'] [data-testid='swt-menu-item']", { hasText: "Add table here" }));
    await tap(page, page.locator("[data-testid='swt-popup'] [data-testid='swt-menu-item']", { hasText: "Code" }));
    await expect.poll(() => markdown(page)).toMatch(/<meta core.table core.name='\w+' sheet.name='Plan' sheet.at='A5'>/);
    await expect(page.getByTestId("swt-cell-editor")).toHaveCount(0);
  });
});

test.describe("Touch: a dialog taller than the screen", () => {
  // What a dialog must show on a phone: within the window, its Save in view, what does not fit scrolling in its body
  async function fitsTheScreen(page: Page, dialog: Locator): Promise<void> {
    const view = page.viewportSize()!;
    const box = (await dialog.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(view.height + 1);
    expect(box.x + box.width).toBeLessThanOrEqual(view.width + 1);
    await expect(dialog.getByTestId("swt-dialog-primary")).toBeInViewport();
    const body = dialog.getByTestId("swt-dialog-body");
    const scrolls = await body.evaluate((b) => b.scrollHeight > b.clientHeight);
    expect(scrolls).toBe(true);
    await body.evaluate((b) => (b.scrollTop = b.scrollHeight));
    expect(await body.evaluate((b) => b.scrollTop)).toBeGreaterThan(0);
  }

  const RULES = Array.from({ length: 8 }, (_, i) => `{"pattern":"word${i}","style":{"fill":"green"}}`).join(",");
  test("the rules of conditional formatting: a rule of many keywords edited, Save in view, the rest scrolled to", startingOn(`| Item | Status |\n|---|---|\n| Pear | word1 |\n| Fig | word2 |\n| <meta core.table conditions.-c-status.rules='[{"format":["byPattern",{"rows":[${RULES}]}]}]'> |\n`), async ({ page }) => {
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(2);
    await tap(page, cell(page, 1, 0));
    // (Its icon in the toolbar of a table with rules, the bar shown once placed)
    await tap(page, await barButton(page, "Conditional formatting"));
    const dialog = page.getByRole("dialog", { name: "Conditional formatting", exact: true });
    await expect(dialog).toBeVisible();
    await tap(page, dialog.getByTestId("swt-cf-summary").first());
    await expect(dialog.getByTestId("swt-cf-list-row")).toHaveCount(8);
    await fitsTheScreen(page, dialog);
  });

  const ORDERS = Array.from({ length: 30 }, (_, i) => `| R${i} | ${i} |`).join("\n");
  test("a pivot's settings with its preview: Save in view, the rest scrolled to", startingOn(`| Region | Revenue |\n|---|--:|\n${ORDERS}\n| <meta core.table core.name='orders'> |\n\n| Region | Sum of Revenue |\n|---|--:|\n| R0 | 0 |\n| <meta core.table pivot.source='orders' pivot.rows='region' pivot.values='SUM([revenue])'> |\n`), async ({ page }) => {
    // (SilverBullet's editor draws the lines near the view alone: the pivot, under thirty rows, drawn once they are
    // scrolled through)
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(30);
    await cell(page, 30, 0).scrollIntoViewIfNeeded();
    await expect(table(page, 1).locator("tr[data-swt-row]")).toHaveCount(1);
    await cell(page, 1, 0, 1).scrollIntoViewIfNeeded();
    await tap(page, cell(page, 1, 0, 1));
    await tap(page, shownBar(page).locator('button[aria-label="Pivot settings…"]'));
    const dialog = page.getByRole("dialog", { name: "Pivot table", exact: true });
    await expect(dialog.getByTestId("swt-pivot-table")).toBeVisible();
    await fitsTheScreen(page, dialog);
  });
});

// The user's decision (2026-12-07): over a header held at the view's top the toolbar shows only its ⋯, a tap unfolds the
// whole bar in the same place (opening nothing else), a press elsewhere folds it
test.describe("Touch: the toolbar over a held header", () => {
  const HELD_PAGE = `# Test\n\nText above.\n\n| Name | Quantity of goods |\n|---|---|\n${Array.from({ length: 60 }, (_, i) => `| Row ${i + 1} | ${i * 3} |`).join("\n")}\n\nText below.\n`;
  test("only its ⋯ shows; a tap unfolds the bar, no menu opened; a tap elsewhere folds it; unfolded, its ⋯ menu's command works", startingOn(HELD_PAGE), async ({ page }) => {
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(60);
    await table(page).evaluate((w) => {
      const scroller = document.querySelector(".cm-scroller")!;
      scroller.scrollTop += w.getBoundingClientRect().top - scroller.getBoundingClientRect().top + 300;
    });
    await expect(table(page).locator("thead")).toHaveAttribute("data-swt-stuck");
    const view = await page.locator(".cm-scroller").evaluate((s) => s.getBoundingClientRect().top);
    await expect.poll(async () => Math.round((await table(page).locator("thead").boundingBox())!.y - view)).toBe(0);
    const head = (await table(page).locator("thead").boundingBox())!;
    // A cell under the header tapped: the table's toolbar, folded over the header
    await page.touchscreen.tap(head.x + 30, head.y + head.height + 40);
    const bar = shownBar(page);
    const more = bar.getByRole("button", { name: "More", exact: true });
    const others = bar.locator("button:not(button[aria-label='More'])");
    const seen = () => others.evaluateAll((all) => all.filter((b) => getComputedStyle(b).visibility !== "hidden").length);
    await expect(more).toBeVisible();
    expect(await others.count()).toBeGreaterThan(0);
    await expect.poll(seen).toBe(0);
    const folded = (await more.boundingBox())!;
    expect(folded.x + folded.width).toBeGreaterThan(head.x + head.width - 30);
    expect(folded.y + folded.height).toBeLessThanOrEqual(head.y + head.height + 0.5);
    // Tapped: the whole bar, its ⋯ where it was, no menu
    await tap(page, more);
    await expect.poll(seen).toBe(await others.count());
    expect(await more.boundingBox()).toEqual(folded);
    await settled(page);
    await expect(menu(page)).toHaveCount(0);
    // A tap elsewhere (a cell): folded
    await page.touchscreen.tap(head.x + 30, head.y + head.height + 80);
    await expect(more).toBeVisible();
    await expect.poll(seen).toBe(0);
    // Unfolded again, its ⋯ menu's Format table
    await tap(page, more);
    await expect.poll(seen).toBe(await others.count());
    await tap(page, more);
    const format = menu(page).getByTestId("swt-menu-item").filter({ hasText: /^Format table$/ });
    await expect(format).toBeVisible();
    await tap(page, format);
    await expect.poll(() => markdown(page)).toContain("| Name   | Quantity of goods |");
  });
});

// A named table's tab hidden while its toolbar shows over it, folded to its ⋯ or not (the user's decision, 2026-12-08)
test.describe("Touch: a named table's tab hidden while its toolbar shows over a held header", () => {
  const NAMED_PAGE = `# Test\n\nText above.\n\n| Name | Quantity of goods |\n|---|---|\n${Array.from({ length: 60 }, (_, i) => `| Row ${i + 1} | ${i * 3} |`).join("\n")}\n| <meta core.table core.name='table1'> |\n\nText below.\n\n${Array.from({ length: 40 }, (_, i) => `Line ${i + 1}`).join("\n\n")}\n`;
  test("the tab in the header's corner; a cell tapped, the folded ⋯ and no tab; the ⋯ tapped, unfolded, none; the table scrolled away and back, the bar gone, the tab back", startingOn(NAMED_PAGE), async ({ page }) => {
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(60);
    const hold = () =>
      table(page).evaluate((w) => {
        const scroller = document.querySelector(".cm-scroller")!;
        scroller.scrollTop += w.getBoundingClientRect().top - scroller.getBoundingClientRect().top + 300;
      });
    await hold();
    await expect(table(page).locator("thead")).toHaveAttribute("data-swt-stuck");
    const view = await page.locator(".cm-scroller").evaluate((s) => s.getBoundingClientRect().top);
    await expect.poll(async () => Math.round((await table(page).locator("thead").boundingBox())!.y - view)).toBe(0);
    const tab = page.getByTestId("swt-table-label").filter({ visible: true });
    await expect(tab).toHaveText("table1");
    const head = (await table(page).locator("thead").boundingBox())!;
    await page.touchscreen.tap(head.x + 30, head.y + head.height + 40);
    const bar = shownBar(page);
    const more = bar.getByRole("button", { name: "More", exact: true });
    const others = bar.locator("button:not(button[aria-label='More'])");
    const seen = () => others.evaluateAll((all) => all.filter((b) => getComputedStyle(b).visibility !== "hidden").length);
    await expect(more).toBeVisible();
    await expect.poll(seen).toBe(0);
    const folded = (await more.boundingBox())!;
    expect(folded.x + folded.width).toBeGreaterThan(head.x + head.width - 30);
    // No tab (still so once what the tap started is done)
    await expect(tab).toHaveCount(0);
    await settled(page);
    await expect(tab).toHaveCount(0);
    // Tapped: the whole bar, the ⋯ where it was, no tab
    await tap(page, more);
    await expect.poll(seen).toBe(await others.count());
    expect(await more.boundingBox()).toEqual(folded);
    await settled(page);
    await expect(tab).toHaveCount(0);
    // A tap on another cell: folded, still no tab
    await page.touchscreen.tap(head.x + 30, head.y + head.height + 80);
    await expect.poll(seen).toBe(0);
    await settled(page);
    await expect(tab).toHaveCount(0);
    // The page scrolled on, the table out of view above it: the bar gone; back, the header held again: the tab back, no bar
    // (on a phone the table is as wide as the page: no tap beside it)
    await table(page).evaluate((w) => {
      const scroller = document.querySelector(".cm-scroller")!;
      scroller.scrollTop += w.getBoundingClientRect().bottom - scroller.getBoundingClientRect().top + 50;
    });
    await expect(bar).toHaveCount(0);
    await hold();
    await expect(table(page).locator("thead")).toHaveAttribute("data-swt-stuck");
    await expect(tab).toHaveText("table1");
    await settled(page);
    await expect(bar).toHaveCount(0);
  });
});

test.describe("SilverBullet's space tree over the page", () => {
  test("opened over a table on a phone: the table's toolbar and grips, where the tree then lies, gone from over it, none taking a tap meant for the tree; closed, the toolbar and grips back", startingOn("# Test\n\n| Header A | Header B |\n|---|---|\n| Cell A | Cell B |\n| Cell C | Cell D |\n\nAfter\n"), async ({ page }) => {
    test.skip(target !== "silverbullet", "SilverBullet's own panel");
    await tap(page, cell(page, 1, 0));
    const shown = page.getByTestId("swt-bar").or(page.getByTestId("swt-grip")).or(page.getByTestId("swt-grip-column")).filter({ visible: true });
    await expect(shownBar(page)).toBeVisible();
    await expect(page.getByTestId("swt-grip").or(page.getByTestId("swt-grip-column")).filter({ visible: true }).first()).toBeVisible();
    const boxesOf = () => shown.evaluateAll((all) => all.map((one) => one.getBoundingClientRect()).map((r) => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom })));
    const before = await boxesOf();
    expect(await runSilverBulletCommand(page, "Navigate: Tree")).toBe(true);
    const tree = page.locator(".sb-nav-root");
    await expect(tree).toBeVisible();
    const panel = (await tree.boundingBox())!;
    const over = (boxes: readonly { left: number; right: number; top: number; bottom: number }[]) =>
      boxes.filter((r) => r.left < panel.x + panel.width && r.right > panel.x && r.top < panel.y + panel.height && r.bottom > panel.y).length;
    // (Where the tree lies now the controls were: else this test tests nothing)
    expect(over(before)).toBeGreaterThan(0);
    // Nothing of the table's floating over the tree: each control shown lies beside it
    await expect.poll(async () => over(await boxesOf())).toBe(0);
    // Closed by its own ×: the toolbar back over its table
    await tap(page, tree.getByRole("button", { name: "Close", exact: true }));
    await expect(tree).toBeHidden();
    await expect(shownBar(page)).toBeVisible();
    await expect(page.getByTestId("swt-grip").or(page.getByTestId("swt-grip-column")).filter({ visible: true }).first()).toBeVisible();
  });
});

// SilverBullet scrolled its editor to its own cursor as a cell's field took the focus, wherever that cursor was (here
// the page's end), and CodeMirror took the table out of the page with the field and what was typed in it: Silverware
// Core's binding keeps the focus in a widget of ours from SilverBullet (silverware-core/src/host/silverbullet/focuskept.ts)
test.describe("SilverBullet's scroll to its cursor as a cell's field takes the focus", () => {
  const LINES = Array.from({ length: 40 }, (_, i) => `Line ${i + 1} of the text under the table.`).join("\n\n");
  const PAGE = `# Test\n\n| Name | Qty |\n|---|---|\n| Pear | 1 |\n| Fig | 2 |\n| Plum | 3 |\n\n${LINES}\n`;

  /** A cell edited by two taps (select mode), its text typed over, Enter: written */
  async function edit(page: Page, at: Locator, text: string): Promise<void> {
    await tap(page, at);
    await tap(page, at);
    await expect(page.getByTestId("swt-cell-editor")).toBeFocused();
    await page.keyboard.press("Control+a");
    await page.keyboard.type(text);
    await page.keyboard.press("Enter");
  }

  /** The page at its start, its table in view, SilverBullet's cursor out of view at its end */
  async function atTheTable(page: Page): Promise<void> {
    await scrollPage(page, "start");
    await expect(cell(page, 3, 1)).toBeInViewport();
    await expect(page.locator("#sb-main .cm-line", { hasText: "Line 40 of" })).not.toBeInViewport();
  }

  test("a key once typed in the page's text (over http, no keyboard measured): a cell edited and Enter, then another cell, the page keeping its place and both edits held", startingOn(PAGE), async ({ page }) => {
    test.skip(target !== "silverbullet", "SilverBullet's own scroll");
    await hostCursorAtTheEnd(page, "Line 40 of");
    await hostSeesHardwareKeyboard(page);
    await hostKeyboardHidden(page);
    await atTheTable(page);
    const scroll = await followPageScroll(page);
    await edit(page, cell(page, 1, 1), "7");
    await expect.poll(() => markdown(page)).toMatch(/\| Pear +\| 7 +\|/);
    await expect(page.getByTestId("swt-cell-editor")).toBeFocused();
    await edit(page, cell(page, 3, 0), "Kiwi");
    await expect.poll(() => markdown(page)).toMatch(/\| Kiwi +\| 3 +\|/);
    expect(await scroll.moved()).toBeLessThan(100);
    await expect(cell(page, 3, 0)).toBeInViewport();
  });

  test("an on-screen keyboard rising as the first cell is edited (over https: the VirtualKeyboard API): the page keeping its place and the edit held", startingOn(PAGE), async ({ page }) => {
    test.skip(target !== "silverbullet", "SilverBullet's own scroll");
    await standInVirtualKeyboard(page);
    await reload(page);
    // (SilverBullet focuses its editor as it opens the page: the keyboard up)
    await hostKeyboardHidden(page);
    await hostCursorAtTheEnd(page, "Line 40 of");
    await hostKeyboardHidden(page);
    await atTheTable(page);
    const scroll = await followPageScroll(page);
    await edit(page, cell(page, 2, 1), "8");
    await expect.poll(() => markdown(page)).toMatch(/\| Fig +\| 8 +\|/);
    await expect(page.getByTestId("swt-cell-editor")).toBeFocused();
    expect(await scroll.moved()).toBeLessThan(100);
  });

  test("a cell edited, the page scrolled away from it by the user, the window resized as a phone's address bar shows and goes: the page stays where the user scrolled it", startingOn(PAGE), async ({ page }) => {
    test.skip(target !== "silverbullet", "SilverBullet's scroller");
    await atTheTable(page);
    await tap(page, cell(page, 2, 1));
    await tap(page, cell(page, 2, 1));
    const field = page.getByTestId("swt-cell-editor");
    await expect(field).toBeFocused();
    // (Out of view above, still in CodeMirror's: the field kept)
    await scrollPageBy(page, 500);
    await expect(field).not.toBeInViewport();
    const scroll = await followPageScroll(page);
    await windowResizedBy(page, 56);
    await windowResizedBy(page, -56);
    expect(await scroll.moved()).toBe(0);
    await expect(field).toBeFocused();
  });

  // (Text above the table too: room to scroll it down to the window's bottom)
  const LOW_PAGE = `# Test\n\n${LINES.replaceAll("under", "above").split("\n\n").slice(0, 12).join("\n\n")}\n\n| Name | Qty |\n|---|---|\n| Pear | 1 |\n| Fig | 2 |\n| Plum | 3 |\n\n${LINES}\n`;

  test("a cell edited low in the window, the window shortened as a phone's address bar shows over it: the page stays where it is (no keyboard rose)", startingOn(LOW_PAGE), async ({ page }) => {
    test.skip(target !== "silverbullet", "SilverBullet's scroller");
    // (The cell up from under SilverBullet's bar to be tapped, with room left to scroll it back down)
    await scrollPageBy(page, 200);
    await tap(page, cell(page, 2, 1));
    await tap(page, cell(page, 2, 1));
    const field = page.getByTestId("swt-cell-editor");
    await expect(field).toBeFocused();
    // Its bottom 50 px over the window's (over SilverBullet's bar at its bottom): under the 56 px an address bar takes
    const height = (await field.boundingBox())!.height;
    await laidAboveWindowBottom(field, height + 50);
    await expect(field).toBeInViewport({ ratio: 1 });
    const scroll = await followPageScroll(page);
    await windowResizedBy(page, 56);
    expect(await scroll.moved()).toBe(0);
    // (Covered by it now, partly: the page left so)
    await expect(field).not.toBeInViewport({ ratio: 1 });
    await windowResizedBy(page, -56);
    await expect(field).toBeFocused();
  });
});
