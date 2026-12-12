// On a phone (the "touch" project: a Pixel 7), the focus between two plugins' widgets: a touch in a table takes the
// focus from another plugin's field (Silverware Table takes its presses itself, so the browser moves no focus for
// them: the field kept it, with the keyboard up and the page scrolled back to it).
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { silverbulletServer } from "../../../scripts/silverbullet-servers.ts";
import { expect, gridsDrawn, root, type Space, test } from "../helpers.ts";

/** A page of the test's as saved in the space (its name under the test's folder); undefined where there is none */
const saved = (space: Space, name: string) => readFile(join(silverbulletServer(test.info().parallelIndex, process.env.SW_SB_SPACE ?? "").space, space.folder, `${name}.md`), "utf8").then((text) => text.replace(/\r\n/g, "\n"), () => undefined);

/** The page's text, as SilverBullet's editor has it */
const pageText = (page: Page) => page.evaluate(() => (window as unknown as { client: { editorView: { state: { doc: { toString(): string } } } } }).client.editorView.state.doc.toString());

test("a database's value edited, then a tap on a table's cell: the database's field left (what was typed written), the table's cell selected", async ({ page, space }) => {
  const item = "---\ntags: [db]\n_database:\n  rank: a0\n---\n";
  const block = "```silverware-database\nid: tasks\nview: table\n```\n";
  const table = "| Name | Qty |\n|---|---|\n| Pear | 1 |\n| Fig | 2 |\n";
  await space.open({ Page: `# Page\n\n${block}\n${table}\nAfter\n`, "Page/db-tasks": root("tasks", "Tasks", "    note: { type: text, label: Note }"), "Page/db-tasks/Fix login": item }, "Page");
  const note = page.locator("[data-testid='swd-table'] tbody tr", { hasText: "Fix login" }).locator('td[data-key="note"]');
  await note.tap();
  const field = note.locator("input");
  await expect(field).toBeFocused();
  await page.keyboard.type("Call back");
  const cell = page.locator(".sb-table-widget[data-testid='swt-table'] tr[data-swt-row]").first().locator("td").first();
  await cell.tap();
  await expect(page.locator(".sb-table-widget[data-testid='swt-table'] [data-swt-selected]")).toHaveCount(1);
  await expect(note.locator("input")).toHaveCount(0);
  await expect(note).toHaveText("Call back");
  await expect.poll(() => saved(space, "Page/db-tasks/Fix login")).toMatch(/note: "?Call back"?/);
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
});

test("a grid's cell edited, then a tap on a table's cell of the same page: the cell's field left (what was typed written), the table's cell selected", async ({ page, space }) => {
  const table = "| Name | Qty |\n|---|---|\n| Pear | 1 |\n| Fig | 2 |\n";
  await space.open({ Page: `# Page\n\n<grid>\n<cell>\n\nLeft text\n\n</cell>\n<cell>\n\nRight text\n\n</cell>\n</grid>\n\n${table}\nAfter\n` }, "Page");
  await gridsDrawn(page);
  await page.locator("#sb-main [data-testid='swl-grid-cell']").first().tap();
  const field = page.locator("#sb-main [data-testid='swl-grid-editor']");
  await expect(field).toBeVisible();
  await expect.poll(() => field.evaluate((element) => element.contains(document.activeElement) || element === document.activeElement || !!element.shadowRoot?.activeElement)).toBe(true);
  await page.keyboard.press("Control+End");
  await page.keyboard.type("X");
  await page.locator(".sb-table-widget[data-testid='swt-table'] tr[data-swt-row]").first().locator("td").first().tap();
  await expect(field).toHaveCount(0);
  await expect.poll(() => pageText(page)).toContain("<cell>\n\nLeft textX\n\n</cell>");
  await expect(page.locator(".sb-table-widget[data-testid='swt-table'] [data-swt-selected]")).toHaveCount(1);
});
