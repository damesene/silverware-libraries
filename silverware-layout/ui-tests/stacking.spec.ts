// What Silverware Layout lays over its grids (docs/silverware-core-work.md, step S, item 3): a cell's grip and its
// menu, the grid's handle and its menu, and (step 6's first task) Move to grid's picker and the settings, each on top
// whole (what the document has at its middle and corners, not visibility alone), Esc closing the top one alone.
import { boxOf, expect, gridsDrawn, LAYOUT_SETTINGS, ON_TOP, onTopAt, runCommand, test } from "./helpers.ts";

const GRID = "<grid>\n<cell>\n\nLeft text\n\n</cell>\n<cell>\n\nRight text\n\n</cell>\n</grid>\n";

test("a grid's cell grip and the grid's handle, each with its menu, on top whole; Esc closes a menu alone, the grid kept", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n${GRID}\nAfter\n` }, "Page");
  await gridsDrawn(page);
  const cell = page.locator("#sb-main [data-testid='swl-grid-cell']").first();
  await cell.hover();
  const grip = cell.getByTestId("swl-grid-cell-grip");
  await expect(grip).toBeVisible();
  expect(await onTopAt(grip, 1)).toEqual(ON_TOP);
  await grip.click();
  const menu = page.getByTestId("swl-popup");
  await expect(menu.getByTestId("swl-menu-item").first()).toBeVisible();
  expect(await onTopAt(menu)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(page.locator("#sb-main").getByTestId("swl-grid")).toHaveCount(1);
  // The grid's handle beside it and its menu: on top whole, Esc closing the menu alone
  await page.locator("#sb-main [data-testid='swl-grid']").first().hover();
  const handle = page.getByTestId("swl-handle-bar");
  await expect(handle).toBeVisible();
  expect(await onTopAt(handle, 1)).toEqual(ON_TOP);
  await handle.click();
  await expect(menu.getByTestId("swl-menu-item").first()).toBeVisible();
  expect(await onTopAt(menu)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(page.locator("#sb-main").getByTestId("swl-grid")).toHaveCount(1);
});

test("Move to grid: its bar, and the mark and label following the pointer, each on top whole; Esc gives up, the grid kept", async ({ page, space }) => {
  const text = `# Page\n\n${GRID}\nMoved\n\nAfter\n`;
  await space.open({ Page: text }, "Page");
  await gridsDrawn(page);
  // (The page's selection over the paragraph moved)
  await page.evaluate(() => {
    const view = (window as unknown as { client: { editorView: { state: { doc: { toString(): string } }; dispatch(spec: unknown): void } } }).client.editorView;
    const at = view.state.doc.toString().indexOf("Moved");
    view.dispatch({ selection: { anchor: at, head: at + "Moved".length } });
  });
  await runCommand(page, "Silverware Layout: Move to grid");
  const bar = page.getByTestId("swl-pick-bar");
  await expect(bar).toContainText("or in a cell to add it there");
  expect(await onTopAt(bar)).toEqual(ON_TOP);
  const first = page.locator("#sb-main [data-testid='swl-grid-cell']").first();
  const cell = await boxOf(first);
  await page.mouse.move(cell.x + cell.width / 2, cell.y + cell.height - 2);
  const mark = page.getByTestId("swl-pick-mark");
  await expect(mark).toHaveAttribute("data-swl-pick", "inside");
  const label = page.getByTestId("swl-pick-label");
  await expect(label).toHaveText("Into this cell");
  // (Neither takes the pointer: read as ones that take it; the mark a line, read 1 px in)
  expect(await onTopAt(mark, 1, { pointerless: true })).toEqual(ON_TOP);
  expect(await onTopAt(label, 3, { pointerless: true })).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(bar).toHaveCount(0);
  await expect(page.locator(":root[data-swl-picking]")).toHaveCount(0);
  await expect(page.locator("#sb-main").getByTestId("swl-grid")).toHaveCount(1);
  expect(await space.saved("Page")).toBe(text);
});

test("the settings on top whole; Esc closes them", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n${GRID}\nAfter\n` }, "Page");
  await runCommand(page, LAYOUT_SETTINGS);
  const settings = page.getByTestId("swl-dialog");
  await expect(settings.locator('[role="tab"][aria-selected="true"]')).toHaveText("Page");
  expect(await onTopAt(settings)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(settings).toHaveCount(0);
});
