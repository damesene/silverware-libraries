// On a phone (the "touch" project: a Pixel 7), Silverware Toolbar docked over Silverware Table's cell edited: Bold
// tapped in the docked bar writes in the cell's field, never in the page's text under it (the user's phone made the
// page's word bold, 2026-12-05). The cell's field is an editing surface of Silverware Core's.
import type { Page } from "@playwright/test";
import { expect, test } from "../helpers.ts";

const TABLE = "| Name | Qty |\n|---|---|\n| Pear | 1 |\n| Fig | 2 |\n";
const PAGE = `# Page\n\nSome words here\n\n${TABLE}\nAfter\n`;

/** The page's text, as SilverBullet's editor has it */
const pageText = (page: Page) => page.evaluate(() => (window as unknown as { client: { editorView: { state: { doc: { toString(): string } } } } }).client.editorView.state.doc.toString());

const bar = (page: Page) => page.getByRole("toolbar", { name: "Format the selection" });
const firstCell = (page: Page) => page.locator(".sb-table-widget[data-testid='swt-table'] tr[data-swt-row]").first().locator("td").first();

test("a table's cell edited, Bold tapped in the docked bar: written in the cell's field, not the page; Turn into off there", async ({ page, space }) => {
  await space.open({ Page: PAGE }, "Page");
  // The caret in the page's text first, on a word: what a toolbar acting on the page would make bold
  await page.locator(".cm-line", { hasText: "Some words here" }).getByText("Some words here").tap({ position: { x: 20, y: 5 } });
  await expect(bar(page)).toBeVisible();
  // Select mode: the first tap selects the cell, the second edits it
  await firstCell(page).tap();
  await firstCell(page).tap();
  const field = page.getByTestId("swt-cell-editor");
  await expect(field).toBeFocused();
  await field.press("Control+a");
  // A cell holds one line of inline text: no block format
  await expect(bar(page).locator('[data-swb-action="actions.turnInto"]')).toBeDisabled();
  // (The docked bar's first gesture button: a tap is Bold)
  await bar(page).getByTestId("swb-gesture").first().tap();
  await expect(field).toHaveValue("**Pear**");
  await expect(field).toBeFocused();
  // Nothing in the page until the cell is saved; then the cell's text written into the table
  expect(await pageText(page)).toBe(PAGE);
  await field.press("Enter");
  await expect.poll(() => pageText(page)).toContain("| **Pear** |");
  expect(await pageText(page)).toContain("Some words here");
});
