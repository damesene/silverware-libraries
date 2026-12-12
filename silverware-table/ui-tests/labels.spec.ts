// A named table's tab with its name at its top right corner (the tableLabels module), in the page and on the sheet
import type { Locator, Page } from "@playwright/test";
import { cell, expect, hoverCell, openPage, setOtherPage, setPage, settled, stableBox, table, tableIcon, target, test, shownBar } from "./helpers.ts";

const filler = (lines: number) => Array.from({ length: lines }, (_, i) => `Line ${i + 1}.`).join("\n\n");
// Text above the tables for the page to scroll, not so much that SilverBullet's editor leaves them out of
// the document (it puts only the blocks within about 1000px of the view in it); room to scroll below them
const PAGE =
  `# Test\n\n${filler(8)}\n\n| Item | Qty |\n|---|---|\n| Pear | 3 |\n| <meta core.table core.name='fruit' sheet.name='Plan' sheet.at='A1'> |\n\n` +
  `| City |\n|---|\n| Brno |\n\n| Code |\n|---|\n| X1 |\n| <meta core.table core.name='codes' sheet.name='Plan' sheet.at='A4'> |\n\n${filler(20)}\n`;

const label = (page: Page, name: string): Locator => page.locator("[data-testid=swt-table-label]:visible", { hasText: new RegExp(`^${name}$`) });
const labels = (page: Page): Locator => page.getByTestId("swt-table-label").filter({ visible: true });

/** Whether the tab's bottom right corner is on the header's top right one (within a pixel: placed in whole pixels), and above it */
async function onCorner(tab: Locator, of: Locator): Promise<{ x: boolean; y: boolean; inside: boolean }> {
  const box = (await tab.boundingBox())!;
  const at = (await of.locator("table tr").first().boundingBox())!;
  const inside = await tab.evaluate((e) => e.hasAttribute("data-swt-inside"));
  return { x: Math.abs(box.x + box.width - (at.x + at.width)) <= 1, y: Math.abs((inside ? box.y : box.y + box.height) - at.y) <= 1, inside };
}
const ON = { x: true, y: true, inside: false };

/**
 * As onCorner, for a table of the page whose header may be held at the view's top (no room above it there, the user's
 * decision of 2026-12-07): the tab above the header where it fits below the view's top, else inside its corner
 */
async function onCornerAsRoomAllows(tab: Locator, of: Locator): Promise<{ x: boolean; y: boolean; asRoomAllows: boolean }> {
  const at = await onCorner(tab, of);
  const box = (await tab.boundingBox())!;
  const head = (await of.locator("table tr").first().boundingBox())!;
  const view = await of.page().evaluate(() => document.querySelector(".cm-scroller")!.getBoundingClientRect().top);
  // (Inside: no room above the header below the view's top; above: the tab below the view's top. A pixel either way:
  // the module places in whole pixels against its own view)
  return { x: at.x, y: at.y, asRoomAllows: at.inside ? head.y - box.height < view + 1 : box.y >= view - 1 };
}
const AS_ROOM_ALLOWS = { x: true, y: true, asRoomAllows: true };

async function open(page: Page): Promise<void> {
  await setPage(page, PAGE);
  await expect(table(page, 2).locator("tr[data-swt-row]")).toHaveCount(1);
  await page.mouse.move(2, 2);
}

test.describe("Table labels", () => {
  test("another page opened, one without tables: the tabs of the page left go", async ({ page }) => {
    await open(page);
    await expect(label(page, "fruit")).toBeVisible();
    const other = "# Other\n\nNo tables here.\n";
    if (target === "silverbullet") {
      await setOtherPage(page, "UiTests/NoTables", other);
      await openPage(page, "UiTests/NoTables");
    } else await setPage(page, other);
    await expect(labels(page)).toHaveCount(0);
  });

  test("a long table scrolled: the tab goes along with its header held at the view's top, above it where there is room, else in its corner", async ({ page }) => {
    const rows = Array.from({ length: 30 }, (_, i) => `| R${i} | ${i} |`).join("\n");
    await setPage(page, `# T\n\nText.\n\n| Name | Qty |\n|---|---|\n${rows}\n| <meta core.table core.name='long'> |\n\nMore.\n`);
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(30);
    await page.mouse.move(2, 2);
    for (const top of [0, 80, 200, 500]) {
      await page.evaluate((top) => (document.querySelector(".cm-scroller")!.scrollTop = top), top);
      await expect.poll(() => onCornerAsRoomAllows(label(page, "long"), table(page))).toEqual(AS_ROOM_ALLOWS);
    }
  });

  test("a table wider than its box, scrolled sideways in it: the tab at the box's right edge, not the table's", async ({ page }) => {
    const columns = Array.from({ length: 14 }, (_, i) => `A rather long column ${i + 1}`);
    const row = (cells: string[]) => `| ${cells.join(" | ")} |`;
    await setPage(page, `# T\n\n${row(columns)}\n${row(columns.map(() => "---"))}\n${row(columns.map((_, i) => String(i)))}\n| <meta core.table core.name='wide'> |\n`);
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(1);
    await page.mouse.move(2, 2);
    const widget = table(page);
    expect(await widget.evaluate((w) => w.scrollWidth > w.clientWidth)).toBe(true);
    const edge = () => widget.evaluate((w) => Math.round(w.getBoundingClientRect().left + w.clientLeft + w.clientWidth));
    const right = async () => {
      const box = (await label(page, "wide").boundingBox())!;
      return Math.round(box.x + box.width);
    };
    await expect.poll(async () => Math.abs((await right()) - (await edge()))).toBeLessThanOrEqual(1);
    await widget.evaluate((w) => (w.scrollLeft = 200));
    await expect.poll(async () => Math.abs((await right()) - (await edge()))).toBeLessThanOrEqual(1);
  });

  test("a named table shows its name at its top right corner, an unnamed one none; hovered, its toolbar shows instead", async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      const scroller = document.querySelector(".cm-scroller")!;
      const t = document.querySelector('.sb-table-widget[data-testid="swt-table"]')!;
      scroller.scrollTop += t.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 120;
    });
    await expect(labels(page)).toHaveText(["fruit", "codes"]);
    // (Placed the frame after the scroll: waited for, as the page's other scrolls are)
    await expect.poll(() => onCorner(label(page, "fruit"), table(page, 0))).toEqual(ON);
    await hoverCell(page, cell(page, 1, 0));
    await expect(labels(page)).toHaveText(["codes"]);
    await page.mouse.move(2, 2);
    await expect(label(page, "fruit")).toHaveCount(1);
    await expect(labels(page)).toHaveCount(2);
  });

  test("just above its header, where its tab is, the table is hovered: its toolbar shows, the tab back once the pointer leaves", async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      const scroller = document.querySelector(".cm-scroller")!;
      const t = document.querySelector('.sb-table-widget[data-testid="swt-table"]')!;
      scroller.scrollTop += t.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 120;
    });
    const tab = label(page, "fruit");
    await expect(tab).toHaveCount(1);
    // (Measured once placed after the scroll and resting: a point taken before it moved was beside the table)
    await expect.poll(() => onCorner(tab, table(page, 0))).toEqual(ON);
    const box = await stableBox(tab);
    const head = await stableBox(table(page, 0).locator("table tr").first());
    const bar = shownBar(page);
    // Over the tab, then elsewhere where it was and along the header's width: the table stays hovered, no tab
    for (const [x, y] of [
      [box.x + box.width / 2, box.y + box.height / 2],
      [box.x + 2, box.y + 2],
      [head.x + 4, head.y - 4],
    ] as const) {
      await page.mouse.move(x, y);
      await expect(bar).toHaveCount(1);
      // (Still so once what the move started is done: hovered, not shown for a moment)
      await settled(page);
      await expect(bar).toHaveCount(1);
      await expect(labels(page)).toHaveText(["codes"]);
    }
    // Further above: not the table's any more
    await page.mouse.move(head.x + 4, head.y - 40);
    await expect(bar).toHaveCount(0);
    await expect(tab).toHaveCount(1);
    await expect(labels(page)).toHaveCount(2);
  });

  test("scrolling the page: the tab stays on its table's corner, and on its header held; it goes with the header", async ({ page }) => {
    await open(page);
    const scroll = (by: number) =>
      page.evaluate((by) => {
        const scroller = document.querySelector(".cm-scroller")!;
        const t = document.querySelector('.sb-table-widget[data-testid="swt-table"]')!;
        scroller.scrollTop += t.getBoundingClientRect().top - scroller.getBoundingClientRect().top - by;
      }, by);
    for (const by of [300, 200, 80]) {
      await scroll(by);
      await expect.poll(() => onCorner(label(page, "fruit"), table(page, 0))).toEqual(ON);
    }
    // Its top above the view's: on its header held at the view's top, in its corner (no room above it there)
    await scroll(-20);
    await expect.poll(() => onCorner(label(page, "fruit"), table(page, 0))).toEqual({ x: true, y: true, inside: true });
    // Scrolled past: the header gone, the tab too
    await scroll(-400);
    await expect(label(page, "fruit")).toHaveCount(0);
  });

  test("on the sheet: each named table's tab, over the columns' letters for one on the first row; it follows the board's scroll", async ({ page }) => {
    await open(page);
    await hoverCell(page, cell(page, 1, 0));
    await (await tableIcon(page, "Sheet view")).click();
    const drawn = page.locator("[data-testid='swt-sheet-board'] [data-testid='swt-table']");
    await expect(drawn).toHaveCount(2);
    await page.mouse.move(2, 2);
    await expect(labels(page)).toHaveText(["fruit", "codes"]);
    const first = drawn.filter({ hasText: "Pear" });
    expect(await onCorner(label(page, "fruit"), first)).toEqual(ON);
    // The board scrolled down a little: the tabs move with their tables
    await page.evaluate(() => (document.querySelector("[data-testid='swt-sheet-board']")!.scrollTop = 20));
    const second = drawn.filter({ hasText: "X1" });
    await expect.poll(() => onCorner(label(page, "codes"), second)).toEqual(ON);
    // The first table's top scrolled out of the grid: its tab on its header, held at the board's top
    await expect.poll(() => onCorner(label(page, "fruit"), first)).toEqual(ON);
  });
});
