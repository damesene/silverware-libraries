// A table's theme as it is drawn: its colors where SilverBullet paints a table's cells otherwise
import type { Locator, Page } from "@playwright/test";
import { setTheme } from "../../scripts/ui-test-baselines.ts";
import { editCell, expect, paintedAt, stableBox, startingOn, startsWith, table, target, test, withSettings } from "./helpers.ts";

// Six rows, the striped ones among them
const SIX_ROWS = `# Test\n\n| Name | Qty |\n|---|---|\n${Array.from({ length: 6 }, (_, i) => `| Row ${i + 1} | ${i * 3} |`).join("\n")}\n\nAfter\n`;

/**
 * The color the screen shows in a cell, its fill as drawn: at its middle's height (away from a theme's lines between
 * rows), within its left padding (away from its text and from a line between columns); read where the cell rests (the
 * page may still move it just after it is drawn)
 */
async function fillOf(page: Page, cell: Locator): Promise<string> {
  const box = await stableBox(cell);
  const shot = await page.screenshot({ clip: { x: box.x + 4, y: box.y + box.height / 2, width: 2, height: 2 } });
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [image.width, image.height];
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    return Array.from(context.getImageData(0, 0, 1, 1).data.slice(0, 3)).join(",");
  }, shot.toString("base64"));
}

// (On a page of its own: one set after another's table showed, the test waited on that table, slate too, and hovered
// where its row was before the page's own was drawn)
test("the row under the pointer in a theme's tint, apart from the striped rows and the plain ones alike", startsWith(startingOn(SIX_ROWS), withSettings({ "silverware.table.modules.themes.theme": "slate" })), async ({ page }) => {
  await expect(table(page)).toHaveAttribute("data-swt-theme", "slate");
  const cellOf = (row: number) => table(page).locator(`tr[data-swt-row="${row}"] > td`).nth(1);
  // (The pointer away: no row under it)
  await page.mouse.move(1, 1);
  await expect(table(page).locator("tr:hover")).toHaveCount(0);
  const [plain, striped] = [await fillOf(page, cellOf(1)), await fillOf(page, cellOf(2))];
  expect(plain).not.toBe(striped);
  for (const row of [1, 2]) {
    // (The pointer onto the cell where it rests: moved by the page as the pointer goes, it hovered another row)
    const box = await stableBox(cellOf(row));
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect(table(page).locator(`tr[data-swt-row="${row}"]:hover`)).toHaveCount(1);
    const hovered = await fillOf(page, cellOf(row));
    expect(hovered, `row ${row} under the pointer`).not.toBe(plain);
    expect(hovered, `row ${row} under the pointer`).not.toBe(striped);
  }
});

// Text selected in a cell's field stands apart from the cell edited's tint, in the light and the dark look, filled by a
// conditional format or not (the user's bug, 2026-12-10: in the dark look the selection was barely seen, its color
// almost the cell's)
const SPACED = (meta: string) => `# Test\n\n| Name | Qty |\n|---|---|\n| a${" ".repeat(12)}b | 60 |\n| Row 2 | 2 |\n${meta}\nAfter\n`;
const FILLED = (fill: string) => `| <meta core.table conditions.-c-name.rules='[{"when":["formula",{"formula":"[@Qty] &gt; 50"}],"format":"${fill}"}]'> |\n`;
for (const [look, fill] of [["light", ""], ["dark", ""], ["light", "yellowFill"], ["dark", "blueFill"]] as const) {
  test(`a cell edited, its text selected: the selection apart from the cell's tint (${look}${fill ? `, ${fill}` : ""})`, startingOn(SPACED(fill ? FILLED(fill) : "")), async ({ page }) => {
    test.skip(target !== "silverbullet", "SilverBullet's look, its selection's rule and dark theme: SilverBullet only");
    await setTheme(page, look);
    const cellTarget = table(page).locator("tr[data-swt-row]").first().locator("td").first();
    await editCell(page, cellTarget);
    const field = page.getByTestId("swt-cell-editor");
    await field.press("Control+a");
    const box = await stableBox(field);
    const y = box.y + box.height / 2;
    // The cell's tint (its padding, left of the field) and the selection's (among the spaces selected, no glyph there)
    const tint = await paintedAt(page, box.x - 2, y);
    const selected = await paintedAt(page, box.x + Math.min(box.width / 2, 40), y);
    const [a, b] = [tint, selected].map((c) => c.split(",").map(Number));
    const distance = Math.hypot(a![0]! - b![0]!, a![1]! - b![1]!, a![2]! - b![2]!);
    expect(distance, `${tint} against ${selected}`).toBeGreaterThan(40);
  });
}
