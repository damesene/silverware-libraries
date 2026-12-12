// SilverBullet's System: Reload (docs/silverware-core-work.md, step S, item 2): Space Lua loaded again runs the
// init page again, which makes a new controller and stops the one before. After it a chart put in is drawn as before,
// once, and a chart drawn before has one toolbar (the old controller's stopped).
import { appendToPage, charts, expect, reloadSpaceLua, savedText, test } from "./helpers.ts";

const CHART = '```mermaid\nxychart-beta\n  x-axis ["a", "b"]\n  bar "one" [1, 2]\n```\n';

test("after System: Reload a chart put in is drawn once, the one before kept with one toolbar", async ({ page, open }) => {
  await open(`# Charts\n\n${CHART}`);
  await expect.poll(async () => (await charts(page)).length).toBe(1);
  await reloadSpaceLua(page);
  await appendToPage(page, `\nAgain\n\n${CHART.replace('"one"', '"two"')}`);
  await expect.poll(async () => (await charts(page)).length).toBe(2);
  const canvases = page.locator("#sb-main canvas");
  await expect(canvases).toHaveCount(2);
  await canvases.first().hover();
  await expect(page.getByTestId("swc-bar").filter({ visible: true })).toHaveCount(1);
});

// Step S's case left for step 8 (docs/silverware-core-work.md): Silverware Chart takes Silverware Table's write listener
// (`onWrite`) again as Space Lua loads again, the one of before gone with it. After it a cell's edit still writes the
// chart's numbers into its block, with the table's.
const SALES = "| Month | Revenue |\n|---|--:|\n| Oct | 120 |\n| Nov | 140 |\n| <meta core.table core.name='sales'> |\n";
const block = (values: string) => `\`\`\`mermaid\nxychart-beta\n  x-axis ["Oct", "Nov"]\n  bar "revenue" [${values}]\n%% chart.source: sales\n%% chart.labels: month\n%% chart.series: revenue\n\`\`\``;

test("after System: Reload a cell's edit writes the chart's numbers in the table's edit, once", async ({ page, open }) => {
  await open(`# Sales\n\n${SALES}\n${block("120, 140")}\n`);
  await expect.poll(() => charts(page)).toEqual([{ type: "bar", labels: ["Oct", "Nov"], data: [[120, 140]] }]);
  // Edit mode (a click edits the cell), as the table's tests set it
  await page.evaluate(() => localStorage.setItem("silverware.table.editMode", "on"));
  await page.reload();
  await expect.poll(() => charts(page)).toHaveLength(1);
  await reloadSpaceLua(page);
  await page.locator(".sb-table-widget td", { hasText: /^120$/ }).click();
  await page.keyboard.press("Control+A");
  await page.keyboard.type("300");
  await page.keyboard.press("Enter");
  await expect.poll(() => savedText(page)).toContain(block("300, 140"));
  expect(await savedText(page)).toMatch(/\| Oct +\| +300 \|/);
  await expect.poll(() => charts(page)).toEqual([{ type: "bar", labels: ["Oct", "Nov"], data: [[300, 140]] }]);
});
