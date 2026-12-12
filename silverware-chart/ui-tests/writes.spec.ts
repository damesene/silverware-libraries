// A chart's block as it is written (docs/silverware-core-work.md, step S, item 4: recorded against today's code before
// its UI is rewritten): a change made on one of two blocks alike written into that one alone (shared/placed.ts, by the
// widget's place), the settings saved with nothing changed writing nothing (a block following a table too), the
// settings changed written whole (on the second of two blocks alike into it alone), two blocks alike following one
// table both written by a cell's edit; a block written while the page was edited elsewhere (found by its text), and one
// changed since its settings were opened left alone, said (the page writer's codeBlocks part, step 4 unit 3).
import { charts, expect, savedText, test } from "./helpers.ts";

const BLOCK = '```mermaid\nxychart-beta\n  x-axis ["a", "b"]\n  bar "one" [1, 2]\n```\n';
const SALES = "| Month | Revenue | Cost |\n|---|--:|--:|\n| Oct | 120 | 80 |\n| Nov | 140 | 85 |\n| <meta core.table core.name='sales'> |\n";
/** A block of the table named sales, its values as written */
const FOLLOWING = (values: string) => `\`\`\`mermaid\nxychart-beta\n  x-axis ["Oct", "Nov"]\n  bar "revenue" [${values}]\n%% chart.source: sales\n%% chart.labels: month\n%% chart.series: revenue\n\`\`\`\n`;

/** A chart's menu opened from its toolbar (`index`: which chart) */
async function chartMenu(page: import("@playwright/test").Page, index: number): Promise<void> {
  await page.getByTestId("swc-chart").nth(index).hover({ position: { x: 200, y: 100 } });
  await page.getByTestId("swc-bar").filter({ visible: true }).getByRole("button", { name: "Chart menu" }).click();
}

test("of two blocks alike, the type picked on the second is written into the second alone", async ({ page, open }) => {
  const text = `# Twins\n\n${BLOCK}\nBetween\n\n${BLOCK}\nAfter\n`;
  await open(text);
  await expect.poll(() => charts(page)).toHaveLength(2);
  await chartMenu(page, 1);
  await page.getByTestId("swc-menu-item").filter({ hasText: "Type" }).click();
  await page.getByTestId("swc-menu-tile").filter({ hasText: /^Line/ }).click();
  await expect.poll(() => savedText(page)).toBe(`# Twins\n\n${BLOCK}\nBetween\n\n${BLOCK.replace('  bar "one"', '  line "one"')}\nAfter\n`);
  await expect.poll(async () => (await charts(page)).map((one) => one.type)).toEqual(["bar", "line"]);
});

test("the settings saved with nothing changed write nothing, a change after them written alone", async ({ page, open }) => {
  const text = `# Sales\n\n${BLOCK}\nAfter\n`;
  await open(text);
  await expect.poll(() => charts(page)).toHaveLength(1);
  await chartMenu(page, 0);
  await page.getByTestId("swc-menu-item").filter({ hasText: "Settings" }).click();
  const dialog = page.getByRole("dialog", { name: "Chart settings" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);
  // (Then a change that is written for sure: its page holds that change alone, so whatever the save wrote, even late,
  // would be in it too)
  await chartMenu(page, 0);
  await page.getByTestId("swc-menu-item").filter({ hasText: "Type" }).click();
  await page.getByTestId("swc-menu-tile").filter({ hasText: /^Line/ }).click();
  await expect.poll(() => savedText(page)).toBe(text.replace('  bar "one"', '  line "one"'));
});

test("a block following a table, its settings saved unchanged: nothing written, its data as they were", async ({ page, open }) => {
  const text = `# Sales\n\n${SALES}\n${FOLLOWING("120, 140")}\nAfter\n`;
  await open(text);
  await expect.poll(() => charts(page)).toHaveLength(1);
  await chartMenu(page, 0);
  await page.getByTestId("swc-menu-item").filter({ hasText: "Settings" }).click();
  const dialog = page.getByRole("dialog", { name: "Chart settings" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);
  // (Then a change written for sure, alone in the page with it)
  await chartMenu(page, 0);
  await page.getByTestId("swc-menu-item").filter({ hasText: "Type" }).click();
  await page.getByTestId("swc-menu-tile").filter({ hasText: /^Line/ }).click();
  await expect.poll(() => savedText(page)).toBe(text.replace('  bar "revenue"', '  line "revenue"'));
});

test("two blocks alike following one table: a cell's edit writes its numbers into both", async ({ page, open }) => {
  await open(`# Sales\n\n${SALES}\n${FOLLOWING("120, 140")}\nBetween\n\n${FOLLOWING("120, 140")}\nAfter\n`);
  await expect.poll(() => charts(page)).toHaveLength(2);
  // Edit mode (a click edits the cell), as the table's tests set it
  await page.evaluate(() => localStorage.setItem("silverware.table.editMode", "on"));
  await page.reload();
  await expect.poll(() => charts(page)).toHaveLength(2);
  await page.locator(".sb-table-widget td", { hasText: /^120$/ }).click();
  await page.keyboard.press("Control+A");
  await page.keyboard.type("300");
  await page.keyboard.press("Enter");
  // (The table written by Silverware Table: its columns padded to the header's widths, numbers to the right)
  const edited = "| Month | Revenue | Cost |\n| ----- | ------: | ---: |\n| Oct   |     300 |   80 |\n| Nov   |     140 |   85 |\n| <meta core.table core.name='sales'> |\n";
  await expect.poll(() => savedText(page)).toBe(`# Sales\n\n${edited}\n${FOLLOWING("300, 140")}\nBetween\n\n${FOLLOWING("300, 140")}\nAfter\n`);
});

// BLOCK as the settings changed write it: the title in Mermaid's own line, Stacked in a comment of ours
const CHANGED = '```mermaid\nxychart-beta\n  title "Totals"\n  x-axis ["a", "b"]\n  bar "one" [1, 2]\n%% chart.stacked: true\n```\n';

/** The settings of a chart (`index`) changed as a user changes them: a title typed, Stacked turned on, saved */
async function settingsChanged(page: import("@playwright/test").Page, index: number): Promise<void> {
  await chartMenu(page, index);
  await page.getByTestId("swc-menu-item").filter({ hasText: "Settings" }).click();
  const dialog = page.getByRole("dialog", { name: "Chart settings" });
  await expect(dialog).toBeVisible();
  // (General's rows, by their names)
  const row = (name: string) => dialog.getByRole("tabpanel").getByTestId("swc-settings-row").filter({ has: page.getByTestId("swc-settings-name").filter({ hasText: new RegExp(`^${name}$`) }) });
  await row("Title").locator("input").fill("Totals");
  await row("Stacked").locator('input[role="switch"]').check();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);
}

test("the settings changed and saved: the block written whole with them, the page else as it was", async ({ page, open }) => {
  const text = `# Sales\n\n${BLOCK}\nAfter\n`;
  await open(text);
  await expect.poll(() => charts(page)).toHaveLength(1);
  await settingsChanged(page, 0);
  await expect.poll(() => savedText(page)).toBe(`# Sales\n\n${CHANGED}\nAfter\n`);
});

test("of two blocks alike, the settings changed on the second are written into the second alone", async ({ page, open }) => {
  const text = `# Twins\n\n${BLOCK}\nBetween\n\n${BLOCK}\nAfter\n`;
  await open(text);
  await expect.poll(() => charts(page)).toHaveLength(2);
  await settingsChanged(page, 1);
  await expect.poll(() => savedText(page)).toBe(`# Twins\n\n${BLOCK}\nBetween\n\n${CHANGED}\nAfter\n`);
});

/** The page's text edited as another hand edits it, not through a chart: `from` replaced by `to` (its first place) */
async function editedElsewhere(page: import("@playwright/test").Page, from: string, to: string): Promise<void> {
  await page.evaluate(
    async ([from, to]) => {
      const system = (window as unknown as { client: { clientSystem: { localSyscall(name: string, args: unknown[]): Promise<unknown> } } }).client.clientSystem;
      const at = ((await system.localSyscall("editor.getText", [])) as string).indexOf(from);
      await system.localSyscall("editor.replaceRange", [at, at + from.length, to]);
    },
    [from, to] as const,
  );
}

test("a chart's block written while the page was edited elsewhere: its block found by its text, the edit kept", async ({ page, open }) => {
  const text = `# Sales\n\n${BLOCK}\nAfter\n`;
  await open(text);
  await expect.poll(() => charts(page)).toHaveLength(1);
  await chartMenu(page, 0);
  await page.getByTestId("swc-menu-item").filter({ hasText: "Type" }).click();
  // (The menu open, the page edited above the block: the block is not where the chart read it)
  await editedElsewhere(page, "# Sales\n", "# Sales\n\nTyped meanwhile.\n");
  await page.getByTestId("swc-menu-tile").filter({ hasText: /^Line/ }).click();
  await expect.poll(() => savedText(page)).toBe(`# Sales\n\nTyped meanwhile.\n\n${BLOCK.replace('  bar "one"', '  line "one"')}\nAfter\n`);
});

test("a chart's block changed since its settings were opened: nothing written, said", async ({ page, open }) => {
  const text = `# Sales\n\n${BLOCK}\nAfter\n`;
  await open(text);
  await expect.poll(() => charts(page)).toHaveLength(1);
  await chartMenu(page, 0);
  await page.getByTestId("swc-menu-item").filter({ hasText: "Settings" }).click();
  const dialog = page.getByRole("dialog", { name: "Chart settings" });
  await expect(dialog).toBeVisible();
  await editedElsewhere(page, "[1, 2]", "[1, 3]");
  const changed = `# Sales\n\n${BLOCK.replace("[1, 2]", "[1, 3]")}\nAfter\n`;
  await expect.poll(() => savedText(page)).toBe(changed);
  const row = (name: string) => dialog.getByRole("tabpanel").getByTestId("swc-settings-row").filter({ has: page.getByTestId("swc-settings-name").filter({ hasText: new RegExp(`^${name}$`) }) });
  await row("Title").locator("input").fill("Totals");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.locator(".sb-notifications > div", { hasText: "nothing was written" })).toBeVisible();
  expect(await savedText(page)).toBe(changed);
});
