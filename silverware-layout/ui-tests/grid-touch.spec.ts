// A grid's cell edited on a phone (the "touch" project: Pixel 7), against SilverBullet: a tap in a cell, a tap back in
// the page's text, the page's editor taking the typing again.
import type { Page } from "@playwright/test";
import { boxOf, cellField, expect, fieldState, focusedFieldAndSeen, followPageScroll, gridsDrawn, hostCursorAtTheEnd, hostKeyboardHidden, hostSeesHardwareKeyboard, laidAboveWindowBottom, runCommand, scrollPage, scrollPageBy, standInKeyboardDown, standInKeyboardRisen, standInVirtualKeyboard, STAND_IN_KEYBOARD, test, windowResizedBy } from "./helpers.ts";

test("a tap in a cell edits it, a tap back in the page's text leaves it and writes it, the page's editor taking the typing where tapped", async ({ page, space }) => {
  const text = "# Page\n\n<grid>\n<cell>\n\nLeft text\n\n</cell>\n<cell>\n\nRight text\n\n</cell>\n</grid>\n\nAfter\n";
  await space.open({ Page: text }, "Page");
  await gridsDrawn(page);
  await page.locator("#sb-main [data-testid='swl-grid-cell']").first().tap();
  await expect(cellField(page)).toBeVisible();
  // Something written in the cell: the grid drawn anew as it is left (SilverBullet set its editor's selection again
  // then, the one before the tap where the page's editor had not read the tap's yet: the cursor went back)
  await page.keyboard.press("Control+End");
  await page.keyboard.type("X");
  await page.locator("#sb-main .cm-line", { hasText: "After" }).tap();
  await expect(cellField(page)).toHaveCount(0);
  await expect.poll(() => space.saved("Page")).toContain("<cell>\n\nLeft textX\n\n</cell>");
  // (Taken where the tap put the cursor: at the line's end, the line tapped past its text)
  await page.keyboard.press("End");
  await page.keyboard.type("typed");
  await expect.poll(() => space.saved("Page")).toContain("\nAftertyped\n");
});

test("a grid's cell grips shown on a phone while the grid has the focus (a tap in it), gone as a tap in the page's text takes it; a grip's tap its cell's menu, the grid's own by its Grid… (no handle beside a grid as wide as the screen)", async ({ page, space }) => {
  const text = "# Page\n\n<grid>\n<cell>\n\nLeft text\n\n</cell>\n<cell>\n\nRight text\n\n</cell>\n</grid>\n\nAfter\n";
  await space.open({ Page: text }, "Page");
  await gridsDrawn(page);
  // (The cell tapped into, edited: its own grip, kept while its field is open)
  const grip = page.locator("#sb-main [data-testid='swl-grid-cell']").first().getByTestId("swl-grid-cell-grip");
  await expect(grip).toHaveCSS("opacity", "0");
  await page.locator("#sb-main [data-testid='swl-grid-cell']").first().tap();
  await expect(cellField(page)).toBeVisible();
  await expect(grip).toHaveCSS("opacity", "1");
  await grip.tap();
  const items = page.locator("[data-testid='swl-popup'] [data-testid='swl-menu-item']");
  await expect(items.first()).toHaveText("Edit markdown (Alt+click)");
  await expect(items.last()).toHaveText("Delete cell…");
  await expect(items.filter({ hasText: "Grid…" })).toHaveCount(1);
  await page.keyboard.press("Escape");
  // (The cell's field had the focus as its grip was tapped, and went with it, the grid drawn anew: the focus is given
  // back to nothing, not to the page's editor, whose focus would raise the on-screen keyboard)
  await expect(page.getByTestId("swl-popup")).toHaveCount(0);
  await expect(cellField(page)).toHaveCount(0);
  await expect(page.locator("#sb-main .cm-content")).not.toBeFocused();
  await page.locator("#sb-main .cm-line", { hasText: "After" }).tap();
  await expect(cellField(page)).toHaveCount(0);
  await expect(grip).toHaveCSS("opacity", "0");
});

test("a grid's menu on a phone (by a cell's Grid…) whole in the window, its rows of choices within it (eight columns' buttons on lines of their own); a tap on a column's count sets it", async ({ page, space }) => {
  const text = "# Page\n\n<grid columns=\"auto\">\n<cell>\n\nLeft text\n\n</cell>\n<cell>\n\nRight text\n\n</cell>\n</grid>\n\nAfter\n";
  await space.open({ Page: text }, "Page");
  await gridsDrawn(page);
  await page.locator("#sb-main [data-testid='swl-grid-cell']").first().tap();
  await expect(cellField(page)).toBeVisible();
  await page.locator("#sb-main [data-testid='swl-grid-cell']").first().getByTestId("swl-grid-cell-grip").tap();
  await page.locator("[data-testid='swl-popup'] [data-testid='swl-menu-item']", { hasText: "Grid…" }).tap();
  const menu = page.getByTestId("swl-popup");
  await expect(menu.getByTestId("swl-menu-segmented").filter({ hasText: "Min width" })).toBeVisible();
  const outside = await menu.evaluate((popup) => {
    const box = popup.getBoundingClientRect();
    const out: string[] = [];
    if (box.left < 0 || box.right > window.innerWidth) out.push(`the menu ${box.left}..${box.right} of ${window.innerWidth}`);
    for (const button of popup.querySelectorAll("[data-testid='swl-segment']")) {
      const one = button.getBoundingClientRect();
      if (one.left < box.left || one.right > box.right) out.push(`${button.textContent} ${one.left}..${one.right}`);
    }
    return out;
  });
  expect(outside).toEqual([]);
  await menu.getByTestId("swl-menu-segmented").filter({ hasText: "Columns" }).getByTestId("swl-segment").filter({ hasText: /^3$/ }).tap();
  await expect.poll(() => space.saved("Page")).toContain('<grid columns="3">');
});

test("a grid's menu on a phone (by a cell's Grid…): Auto tapped keeps the same menu open, its Min width row shown then; XS tapped there written with it", async ({ page, space }) => {
  const text = "# Page\n\n<grid columns=\"2\">\n<cell>\n\nLeft text\n\n</cell>\n<cell>\n\nRight text\n\n</cell>\n</grid>\n\nAfter\n";
  await space.open({ Page: text }, "Page");
  await gridsDrawn(page);
  await page.locator("#sb-main [data-testid='swl-grid-cell']").first().tap();
  await expect(cellField(page)).toBeVisible();
  await page.locator("#sb-main [data-testid='swl-grid-cell']").first().getByTestId("swl-grid-cell-grip").tap();
  await page.locator("[data-testid='swl-popup'] [data-testid='swl-menu-item']", { hasText: "Grid…" }).tap();
  const menu = page.getByTestId("swl-popup");
  await expect(menu.getByTestId("swl-menu-segmented").filter({ hasText: "Min width" })).toHaveCount(0);
  // (The menu's element marked: the same one shown anew, not another opened in its place)
  await menu.evaluate((one) => (one.dataset.test = "first"));
  await menu.getByTestId("swl-menu-segmented").filter({ hasText: "Columns" }).getByTestId("swl-segment").filter({ hasText: /^Auto$/ }).tap();
  await expect.poll(() => space.saved("Page")).toContain('<grid columns="auto">');
  await expect(menu.getByTestId("swl-menu-segmented").filter({ hasText: "Min width" })).toBeVisible();
  await expect(menu).toHaveCount(1);
  await expect(menu).toHaveAttribute("data-test", "first");
  await menu.getByTestId("swl-menu-segmented").filter({ hasText: "Min width" }).getByTestId("swl-segment").filter({ hasText: /^XS$/ }).tap();
  await expect.poll(() => space.saved("Page")).toContain('<grid columns="auto" min-width="xs">');
  await expect(menu).toHaveCount(0);
});

test("Move to grid on a phone: a tap shows where (cells one under another: a line across), a second tap on it moves the text there", async ({ page, space }) => {
  const text = "# Page\n\n<grid>\n<cell>\n\nLeft text\n\n</cell>\n<cell>\n\nRight text\n\n</cell>\n</grid>\n\nAfter\n";
  await space.open({ Page: text }, "Page");
  await gridsDrawn(page);
  await page.evaluate(() => {
    const view = (window as unknown as { client: { editorView: { state: { doc: { toString(): string } }; dispatch(spec: unknown): void } } }).client.editorView;
    const at = view.state.doc.toString().indexOf("After");
    view.dispatch({ selection: { anchor: at, head: at + 5 } });
  });
  void runCommand(page, "Silverware Layout: Move to grid");
  await expect(page.getByTestId("swl-pick-bar")).toContainText("Tap again to confirm");
  const second = await boxOf(page.locator("#sb-main [data-testid='swl-grid-cell']").nth(1));
  await page.touchscreen.tap(second.x + second.width / 2, second.y + 4);
  await expect(page.getByTestId("swl-pick-mark")).toHaveAttribute("data-swl-pick", "between-rows");
  await expect(page.getByTestId("swl-pick-label")).toHaveText("New cell");
  expect(await space.saved("Page")).toBe(text);
  await page.touchscreen.tap(second.x + second.width / 2, second.y + 4);
  await expect.poll(() => space.saved("Page")).toBe("# Page\n\n<grid>\n<cell>\n\nLeft text\n\n</cell>\n<cell>\n\nAfter\n\n</cell>\n<cell>\n\nRight text\n\n</cell>\n</grid>\n");
  await expect(cellField(page)).toHaveCount(0);
});

test("a cell edited with SilverBullet's cursor far down the page and a key once typed there (over http, no keyboard measured): the page keeps its place, what is typed written (SilverBullet scrolled to its cursor as the cell's field took the focus, the grid taken out of the page with it)", async ({ page, space }) => {
  const lines = Array.from({ length: 40 }, (_, i) => `Line ${i + 1} of the text under the grid.`).join("\n\n");
  await space.open({ Page: `# Page\n\n<grid>\n<cell>\n\nLeft text\n\n</cell>\n<cell>\n\nRight text\n\n</cell>\n</grid>\n\n${lines}\n` }, "Page");
  await gridsDrawn(page);
  await hostCursorAtTheEnd(page, "Line 40 of");
  await hostSeesHardwareKeyboard(page);
  await hostKeyboardHidden(page);
  await scrollPage(page, "start");
  const cell = page.locator("#sb-main [data-testid='swl-grid-cell']").first();
  await expect(cell).toBeInViewport();
  const scroll = await followPageScroll(page);
  await cell.tap();
  await expect(cellField(page)).toBeVisible();
  await expect.poll(async () => (await fieldState(page)).focused).toBe(true);
  await page.keyboard.press("Control+End");
  await page.keyboard.type("X");
  // Left by a tap on the page's heading, in view: written
  await page.locator("#sb-main .cm-line", { hasText: "Page" }).first().tap();
  await expect(cellField(page)).toHaveCount(0);
  await expect.poll(() => space.saved("Page")).toContain("<cell>\n\nLeft textX\n\n</cell>");
  expect(await scroll.moved()).toBeLessThan(100);
});

// Over https Chromium tells the on-screen keyboard by its VirtualKeyboard API: SilverBullet has it lie over the page and
// pins its layout above it, so nothing reveals a field it covers but Silverware Core (silverware-core/src/reveal.ts)
const AROUND = (where: string) => Array.from({ length: 20 }, (_, i) => `Line ${i + 1} of the text ${where} the grid.`).join("\n\n");
/** SilverBullet's scroller scrolled down to where the grid comes into CodeMirror's view (drawn only there) */
const towardsTheGrid = (page: Page) => page.evaluate(() => void (document.querySelector<HTMLElement>("#sb-main .cm-scroller")!.scrollTop = 600));
const GRID_PAGE = `# Page\n\n${AROUND("above")}\n\n<grid>\n<cell>\n\nLeft text\n\n</cell>\n<cell>\n\nRight text\n\n</cell>\n</grid>\n\n${AROUND("under")}\n`;

test("an on-screen keyboard rising over a cell edited low in the window (over https): the page scrolled just enough for the cell's field to be seen above it, what is typed written", async ({ page, space }) => {
  await standInVirtualKeyboard(page);
  await space.open({ Page: GRID_PAGE }, "Page");
  // (SilverBullet focuses its editor as it opens the page: the keyboard up, the grid under it out of CodeMirror's view)
  await hostKeyboardHidden(page);
  await standInKeyboardDown(page);
  await towardsTheGrid(page);
  await gridsDrawn(page);
  const cell = page.locator("#sb-main [data-testid='swl-grid-cell']").first();
  // Where the keyboard will lie: its top 300 px over the window's bottom
  await laidAboveWindowBottom(cell, 120);
  await expect(cell).toBeInViewport();
  await cell.tap();
  await expect(cellField(page)).toBeVisible();
  await expect.poll(async () => (await fieldState(page)).focused).toBe(true);
  await standInKeyboardRisen(page);
  const seen = await focusedFieldAndSeen(page);
  expect(seen.bottom).toBeLessThanOrEqual(seen.seenBottom);
  expect(seen.top).toBeGreaterThanOrEqual(seen.seenTop);
  // (Just enough: its bottom a small margin over the keyboard)
  expect(seen.seenBottom - seen.bottom).toBeLessThan(20);
  await page.keyboard.press("Control+End");
  await page.keyboard.type("X");
  await page.locator("#sb-main .cm-line", { hasText: "Line 20 of the text above" }).tap();
  await expect(cellField(page)).toHaveCount(0);
  await expect.poll(() => space.saved("Page")).toContain("<cell>\n\nLeft textX\n\n</cell>");
});

test("an on-screen keyboard rising under a cell edited high in the window (over https): the page not scrolled", async ({ page, space }) => {
  await standInVirtualKeyboard(page);
  await space.open({ Page: GRID_PAGE }, "Page");
  await hostKeyboardHidden(page);
  await standInKeyboardDown(page);
  await towardsTheGrid(page);
  await gridsDrawn(page);
  const cell = page.locator("#sb-main [data-testid='swl-grid-cell']").first();
  // (Its top well over where the keyboard's will be, under SilverBullet's top bar)
  await laidAboveWindowBottom(cell, STAND_IN_KEYBOARD + 250);
  await expect(cell).toBeInViewport();
  const scroll = await followPageScroll(page);
  await cell.tap();
  await expect(cellField(page)).toBeVisible();
  await expect.poll(async () => (await fieldState(page)).focused).toBe(true);
  await standInKeyboardRisen(page);
  const seen = await focusedFieldAndSeen(page);
  expect(seen.bottom).toBeLessThanOrEqual(seen.seenBottom);
  expect(await scroll.moved()).toBe(0);
});

test("a cell edited, the page scrolled away from it by the user, the window resized as a phone's address bar shows and goes (over http, no keyboard measured): the page stays where the user scrolled it", async ({ page, space }) => {
  await space.open({ Page: GRID_PAGE }, "Page");
  await towardsTheGrid(page);
  await gridsDrawn(page);
  const cell = page.locator("#sb-main [data-testid='swl-grid-cell']").first();
  await expect(cell).toBeInViewport();
  await cell.tap();
  await expect(cellField(page)).toBeVisible();
  await expect.poll(async () => (await fieldState(page)).focused).toBe(true);
  // (Out of view above, still in CodeMirror's: the field kept)
  await scrollPageBy(page, 700);
  await expect(cellField(page)).not.toBeInViewport();
  const scroll = await followPageScroll(page);
  await windowResizedBy(page, 56);
  await windowResizedBy(page, -56);
  expect(await scroll.moved()).toBe(0);
  expect((await fieldState(page)).focused).toBe(true);
});

test("a cell edited low in the window, the window shortened as a phone's address bar shows over it (over http): the page stays where it is (no keyboard rose)", async ({ page, space }) => {
  await space.open({ Page: GRID_PAGE }, "Page");
  await towardsTheGrid(page);
  await gridsDrawn(page);
  const cell = page.locator("#sb-main [data-testid='swl-grid-cell']").first();
  await cell.tap();
  await expect(cellField(page)).toBeVisible();
  await expect.poll(async () => (await fieldState(page)).focused).toBe(true);
  // Its bottom 50 px over the window's (over SilverBullet's bar at its bottom): under the 56 px an address bar takes
  const height = (await boxOf(cellField(page))).height;
  await laidAboveWindowBottom(cellField(page), height + 50);
  await expect(cellField(page)).toBeInViewport({ ratio: 1 });
  const scroll = await followPageScroll(page);
  await windowResizedBy(page, 56);
  expect(await scroll.moved()).toBe(0);
  // (Covered by it now, partly: the page left so)
  await expect(cellField(page)).not.toBeInViewport({ ratio: 1 });
  await windowResizedBy(page, -56);
  expect((await fieldState(page)).focused).toBe(true);
});
