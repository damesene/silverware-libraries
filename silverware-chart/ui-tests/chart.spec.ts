import { embedOf, expectWidgetMenuKept } from "../../scripts/silverbullet-widgetmenu.ts";
import { charts, expect, savedText, test } from "./helpers.ts";

const SALES = `| Month | Revenue | Cost |
|---|--:|--:|
| Oct | 120 | 80 |
| Nov | 140 | 85 |
| <meta core.table core.name='sales'> |
`;

test("draws Mermaid charts with Chart.js, and leaves other diagrams alone", async ({ page, open }) => {
  await open(`# Charts

\`\`\`mermaid
xychart-beta
  x-axis ["a", "b"]
  bar "one" [1, 2]
  line "two" [3, 4]
\`\`\`

\`\`\`mermaid
pie title Pets
  "Dogs" : 3
  "Cats" : 1
%% chart.type: doughnut
\`\`\`

\`\`\`mermaid
flowchart LR
  A --> B
\`\`\`
`);
  await expect.poll(() => charts(page)).toEqual([
    { type: "bar", labels: ["a", "b"], data: [[1, 2], [3, 4]] },
    { type: "doughnut", labels: ["Dogs", "Cats"], data: [[3, 1]] },
  ]);
  // No Mermaid library in the tests' space: the flowchart shows as code (below the charts, scrolled into the editor's view)
  await page.locator(".cm-scroller").evaluate((scroller) => scroller.scrollTo(0, scroller.scrollHeight));
  await expect(page.getByTestId("swc-code")).toContainText("flowchart LR");
});

test("leaves what is no chart to what drew Mermaid before it, Space Lua loaded again and again", async ({ page, open }) => {
  await open("# Charts\n\n```mermaid\npie\n  \"a\" : 1\n```\n\n```mermaid\nflowchart LR\n  A --> B\n```\n");
  await expect.poll(() => charts(page)).toEqual([{ type: "pie", labels: ["a"], data: [[1]] }]);
  await expect(page.getByTestId("swc-code")).toContainText("flowchart LR");
  // A library drawing mermaid, as SilverBullet's Mermaid does, of priority 0: before the chart's init page. Written
  // through SilverBullet, then Space Lua loaded (once for the library, twice more), and the flowchart changed, so its
  // widget is drawn by what the last load defined
  const library = `\`\`\`space-lua
codeWidget.define {
  language = "mermaid",
  render = function(body)
    return widget.new { html = "<b class='ui-mermaid'>mermaid</b>", display = "block" }
  end,
}
\`\`\`
`;
  await page.evaluate(async (text) => {
    const system = (window as unknown as { client: { clientSystem: { localSyscall(name: string, args: unknown[]): Promise<unknown> } } }).client.clientSystem;
    await system.localSyscall("space.writePage", ["Library/UiChart/Mermaid", text]);
    for (let i = 0; i < 3; i++) await system.localSyscall("system.loadScripts", []);
    const at = ((await system.localSyscall("editor.getText", [])) as string).indexOf("A --> B");
    await system.localSyscall("editor.replaceRange", [at, at + "A --> B".length, "A --> C"]);
  }, library);
  // The chart's widget never took itself for what drew before it: the flowchart is the library's, the chart still ours
  await expect(page.locator(".ui-mermaid")).toHaveCount(1);
  await expect(page.getByTestId("swc-code")).toHaveCount(0);
  await expect.poll(() => charts(page)).toEqual([{ type: "pie", labels: ["a"], data: [[1]] }]);
});

test("says why it cannot draw a chart", async ({ page, open }) => {
  await open('# Chart\n\n```mermaid\npie\n  "a" : 1\n%% chart.type: sunburst\n```\n');
  await expect(page.getByTestId("swc-problem")).toHaveText('Silverware Chart: no chart type "sunburst"');
});

const block = (source: string, values: string) => `\`\`\`mermaid
xychart-beta
  x-axis ["Oct", "Nov"]
  bar "revenue" [${values}]
%% chart.source: ${source}
%% chart.labels: month
%% chart.series: revenue
\`\`\``;

test("draws a named table and the table above, follows them and writes their numbers with a cell's edit", async ({ page, open }) => {
  await open(`# Sales\n\n${SALES}\n${block("sales", "120, 140")}\n\n${block("above", "120, 140")}\n`);
  await expect.poll(() => charts(page)).toEqual([
    { type: "bar", labels: ["Oct", "Nov"], data: [[120, 140]] },
    { type: "bar", labels: ["Oct", "Nov"], data: [[120, 140]] },
  ]);
  await expect(page.getByTestId("swc-stale")).toHaveCount(0);
  // Edit mode (a click edits the cell), as the table's tests set it
  await page.evaluate(() => localStorage.setItem("silverware.table.editMode", "on"));
  await page.reload();
  await expect.poll(() => charts(page)).toHaveLength(2);
  // (The first row: Enter on the last one adds a row)
  await page.locator(".sb-table-widget td", { hasText: /^120$/ }).click();
  await page.keyboard.press("Control+A");
  await page.keyboard.type("300");
  await page.keyboard.press("Enter");
  await expect.poll(() => charts(page)).toEqual([
    { type: "bar", labels: ["Oct", "Nov"], data: [[300, 140]] },
    { type: "bar", labels: ["Oct", "Nov"], data: [[300, 140]] },
  ]);
  // Both blocks written in the table's edit (Silverware Table's onWrite)
  await expect.poll(() => savedText(page)).toContain(`${block("sales", "300, 140")}\n\n${block("above", "300, 140")}`);
});

test("says a block's numbers are behind its table, and writes them on request", async ({ page, open }) => {
  await open(`# Sales\n\n${SALES}\n${block("#Sales", "1, 2")}\n`);
  await expect.poll(() => charts(page)).toEqual([{ type: "bar", labels: ["Oct", "Nov"], data: [[120, 140]] }]);
  await page.getByTestId("swc-stale").click();
  await expect.poll(() => savedText(page)).toContain(block("#Sales", "120, 140"));
  await expect(page.getByTestId("swc-stale")).toHaveCount(0);
});

test("follows a column renamed with Silverware Table", async ({ page, open }) => {
  await open(`# Sales\n\n${SALES}\n${block("sales", "120, 140")}\n`);
  await expect.poll(() => charts(page)).toHaveLength(1);
  await page.evaluate(() => localStorage.setItem("silverware.table.editMode", "on"));
  await page.reload();
  await expect.poll(() => charts(page)).toHaveLength(1);
  // The header renamed in its cell
  await page.locator(".sb-table-widget tr").first().locator("td, th").nth(1).click();
  await page.keyboard.press("Control+A");
  await page.keyboard.type("Income");
  await page.keyboard.press("Enter");
  await expect.poll(() => savedText(page)).toContain("%% chart.series: Income");
  await expect.poll(() => charts(page)).toEqual([{ type: "bar", labels: ["Oct", "Nov"], data: [[120, 140]] }]);
});

test("offers the table's columns where a reference finds none, one picked written into the block", async ({ page, open }) => {
  await open(`# Sales\n\n${SALES}\n${block("above", "120, 140").replace("chart.series: revenue", "chart.series: income")}\n`);
  await expect(page.getByTestId("swc-problem")).toContainText("the table above has no column income");
  await page.getByTestId("swc-choice").filter({ hasText: "Revenue" }).click();
  await expect.poll(() => savedText(page)).toContain("%% chart.series: Revenue");
  await expect.poll(() => charts(page)).toEqual([{ type: "bar", labels: ["Oct", "Nov"], data: [[120, 140]] }]);
});

/** The chart's ⋯ menu opened (the toolbar shown by hovering the chart) */
async function chartMenu(page: import("@playwright/test").Page, index = 0): Promise<void> {
  const chart = page.getByTestId("swc-chart").nth(index);
  await chart.hover({ position: { x: 200, y: 100 } });
  await page.getByTestId("swc-bar").filter({ visible: true }).getByRole("button", { name: "Chart menu" }).click();
}

test("the menu's Type gallery writes the type picked", async ({ page, open }) => {
  await open(`# Sales\n\n${block("above", "120, 140")}\n`.replace("%% chart.source: above\n%% chart.labels: month\n%% chart.series: revenue\n", ""));
  await expect.poll(() => charts(page)).toHaveLength(1);
  await chartMenu(page);
  await page.getByTestId("swc-menu-item").filter({ hasText: "Type" }).click();
  await page.getByTestId("swc-menu-tile").filter({ hasText: "Stacked bar" }).click();
  await expect.poll(() => savedText(page)).toContain("%% chart.stacked: true");
  await chartMenu(page);
  await page.getByTestId("swc-menu-item").filter({ hasText: "Type" }).click();
  await expect(page.getByRole("menuitemradio", { checked: true })).toHaveText("Stacked bar");
  await page.getByTestId("swc-menu-tile").filter({ hasText: "Doughnut" }).click();
  await expect.poll(() => savedText(page)).toContain("%% chart.type: doughnut");
  await expect.poll(async () => (await charts(page))[0]?.type).toBe("doughnut");
});

test("the menu's Data draws a table picked at once; the settings' Data and Series take only some rows and columns", async ({ page, open }) => {
  await open(`# Sales\n\n${SALES}\n\`\`\`mermaid\nxychart-beta\n  x-axis ["a"]\n  bar [1]\n\`\`\`\n`);
  await expect.poll(() => charts(page)).toHaveLength(1);
  await chartMenu(page);
  await page.getByTestId("swc-menu-item").filter({ hasText: "Data" }).click();
  await page.getByTestId("swc-menu-item").filter({ hasText: "Table above" }).click();
  // Drawn at once: its text column the labels, its columns of numbers the values; the settings open at Data
  await expect.poll(() => savedText(page)).toContain("%% chart.source: above\n%% chart.labels: Month\n%% chart.series: Revenue, Cost");
  const dialog = page.getByRole("dialog", { name: "Chart settings" });
  await expect(dialog.getByRole("tab", { selected: true })).toHaveText("Data");
  // The rows where Revenue > 130, of Revenue alone
  await dialog.getByTestId("swc-settings-add").click();
  const condition = dialog.getByTestId("swc-settings-condition");
  await condition.locator("select").first().selectOption("Revenue");
  await condition.locator("select").nth(1).selectOption(">");
  await condition.locator("input").fill("130");
  await dialog.getByRole("tab", { name: "Series" }).click();
  await dialog.getByTestId("swc-settings-item").filter({ hasText: "Cost" }).getByRole("switch").click();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect.poll(() => savedText(page)).toContain("%% chart.series: Revenue\n%% chart.where: Revenue > 130");
  await expect.poll(() => charts(page)).toEqual([{ type: "bar", labels: ["Nov"], data: [[140]] }]);
});

test("the menu's Edit source shows the block's markdown", async ({ page, open }) => {
  await open(`# Sales\n\n${block("above", "120, 140")}\n`.replace("%% chart.source: above\n%% chart.labels: month\n%% chart.series: revenue\n", ""));
  await expect.poll(() => charts(page)).toHaveLength(1);
  await chartMenu(page);
  await page.getByTestId("swc-menu-item").filter({ hasText: "Edit source" }).click();
  await expect(page.getByTestId("swc-chart")).toHaveCount(0);
  await expect(page.locator(".cm-content")).toContainText("xychart-beta");
});

const CHART_OF_SALES = '```mermaid\nxychart-beta\n  x-axis ["Oct", "Nov"]\n  bar "Revenue" [120, 140]\n  bar "Cost" [80, 85]\n%% chart.source: above\n%% chart.labels: Month\n%% chart.series: Revenue, Cost\n```';

test("Insert chart lists the page's tables, the chart put under the one picked", async ({ page, open }) => {
  await open(`# Sales\n\n| A | B |\n|---|--:|\n| x | 1 |\n\nBetween.\n\n${SALES}\nAfter.\n`);
  await expect(page.locator(".sb-table-widget")).toHaveCount(2);
  // The command run as SilverBullet's palette runs it (once its Space Lua has defined it)
  const name = "Silverware Chart: Insert chart";
  await page.waitForFunction(
    (name) => {
      const c = (window as unknown as { client?: { ui?: { viewState?: { commands?: Map<string, unknown> } }; clientSystem?: { commandHook?: { buildAllCommands?(): Map<string, unknown> } } } }).client;
      return !!(c?.ui?.viewState?.commands?.has(name) || c?.clientSystem?.commandHook?.buildAllCommands?.().has(name));
    },
    name,
    { timeout: 30_000 },
  );
  await page.evaluate((name) => void (window as unknown as { client: { runCommandByName(name: string): Promise<void> } }).client.runCommandByName(name), name);
  // SilverBullet's own picker: the tables by their columns, the second picked
  const picker = page.locator(".sb-modal-box").filter({ hasText: "Chart of which table?" });
  await expect(picker).toContainText("sales (Month, Revenue, Cost) under Sales");
  await picker.locator("input").fill("Revenue");
  // (Picked once the list shows that table alone)
  await expect(picker).not.toContainText("(A, B)");
  await page.keyboard.press("Enter");
  // Named with Silverware Table: drawn by its name
  await expect.poll(() => savedText(page)).toContain(`<meta core.table core.name='sales'> |\n\n${CHART_OF_SALES.replace("source: above", "source: sales")}\n\nAfter.`);
});

test("/chart puts a chart at the cursor, of a table picked", async ({ page, open }) => {
  await open(`# Sales\n\n${SALES}\nAfter.\n\nHere\n`);
  await expect(page.locator(".sb-table-widget")).toBeVisible();
  // The slash command as SilverBullet's completion runs it (its hook's, once the init page's Space Lua has
  // defined it), the cursor at the end of the page: typing /chart and taking the completion was flaky, as
  // CodeMirror's list waits on all its sources
  type Client = { editorView: { state: { doc: { length: number } }; dispatch(t: unknown): void; focus(): void }; clientSystem?: { slashCommandHook?: { slashCommands: { name: string; run?(): unknown }[] } } };
  await page.waitForFunction(() => !!(window as unknown as { client?: Client }).client?.clientSystem?.slashCommandHook?.slashCommands.some((c) => c.name === "chart"), null, { timeout: 30_000 });
  await page.evaluate(() => {
    const client = (window as unknown as { client: Client }).client;
    client.editorView.focus();
    client.editorView.dispatch({ selection: { anchor: client.editorView.state.doc.length } });
    void client.clientSystem!.slashCommandHook!.slashCommands.find((c) => c.name === "chart")!.run!();
  });
  const picker = page.locator(".sb-modal-box").filter({ hasText: "Chart of which table?" });
  await expect(picker).toContainText("Table above");
  await picker.locator("input").fill("Table above");
  await expect(picker).not.toContainText("example");
  await page.keyboard.press("Enter");
  await expect.poll(() => savedText(page)).toContain(`Here\n\n${CHART_OF_SALES}`);
});

test("SilverBullet's own controls of a chart's block are left out; Reload draws the chart anew", async ({ page, open }) => {
  await open(`# Sales\n\n${block("above", "120, 140")}\n`.replace("%% chart.source: above\n%% chart.labels: month\n%% chart.series: revenue\n", ""));
  await expect.poll(() => charts(page)).toHaveLength(1);
  const chart = page.getByTestId("swc-chart").first();
  await chart.hover({ position: { x: 200, y: 100 } });
  // (SilverBullet's widget menu and the block's Copy button are there, not shown)
  await expect(page.locator("#sb-main .cm-line").filter({ has: page.getByTestId("swc-chart") }).locator(".sb-widget-menu-bar")).toBeHidden();
  await expect(page.locator("#sb-main .cm-line").filter({ has: page.getByTestId("swc-chart") }).locator(".sb-code-copy-button")).toBeHidden();
  // The band above the chart, where its toolbar is, shows it too; away from both it goes
  await page.mouse.move(0, 0);
  await expect(page.getByTestId("swc-bar").filter({ visible: true })).toHaveCount(0);
  const box = (await chart.boundingBox())!;
  await page.mouse.move(box.x + 20, box.y - 12);
  await expect(page.getByTestId("swc-bar").filter({ visible: true })).toHaveCount(1);
  await chartMenu(page);
  await page.getByTestId("swc-menu-item").filter({ hasText: "Reload" }).click();
  await expect.poll(() => charts(page)).toEqual([{ type: "bar", labels: ["Oct", "Nov"], data: [[120, 140]] }]);
});

test("the toolbar stays on its chart as the text above it grows", async ({ page, open }) => {
  await open(`# Sales\n\nText above.\n\n${block("above", "120, 140")}\n`.replace("%% chart.source: above\n%% chart.labels: month\n%% chart.series: revenue\n", ""));
  await expect.poll(() => charts(page)).toHaveLength(1);
  const chart = page.getByTestId("swc-chart").first();
  await chart.hover({ position: { x: 200, y: 100 } });
  const bar = page.getByTestId("swc-bar").filter({ visible: true });
  await expect(bar).toHaveCount(1);
  // Lines typed above the chart (the pointer still): the chart moves down, its toolbar with it
  await page.evaluate(() => {
    const view = (window as unknown as { client: { editorView: { state: { doc: { toString(): string } }; dispatch(t: unknown): void } } }).client.editorView;
    const at = view.state.doc.toString().indexOf("Text above.") + "Text above.".length;
    view.dispatch({ changes: { from: at, insert: "\n\nMore.\n\nAnd more." } });
  });
  await expect
    .poll(async () => {
      const [b, c] = [await bar.boundingBox(), await chart.boundingBox()];
      return b && c ? Math.round(c.y - (b.y + b.height)) : undefined;
    })
    .toBe(4);
});

test("the toolbar and its menu go with the chart as the page scrolls", async ({ page, open }) => {
  const plain = block("above", "120, 140").replace("%% chart.source: above\n%% chart.labels: month\n%% chart.series: revenue\n", "");
  await open(`# Sales\n\n${"Text above.\n\n".repeat(12)}${plain}\n\n${"Text below.\n\n".repeat(40)}`);
  await expect.poll(() => charts(page)).toHaveLength(1);
  const chart = page.getByTestId("swc-chart").first();
  await chart.scrollIntoViewIfNeeded();
  await chartMenu(page);
  const bar = page.getByTestId("swc-bar").filter({ visible: true });
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  // Each one's place against the chart's top
  const offsets = async () => {
    const [c, b, m] = [await chart.boundingBox(), await bar.boundingBox(), await menu.boundingBox()];
    return c && b && m ? [Math.round(b.y - c.y), Math.round(m.y - c.y)] : undefined;
  };
  const before = await offsets();
  const chartTop = (await chart.boundingBox())!.y;
  // The page's scroller scrolled by a script (no pointer moved, nothing pressed)
  await page.locator(".cm-scroller").evaluate((scroller) => scroller.scrollBy(0, 60));
  await expect.poll(async () => Math.round((await chart.boundingBox())!.y)).toBe(Math.round(chartTop - 60));
  await expect.poll(offsets).toEqual(before);
  await expect(menu).toBeVisible();
});

/**
 * A write of a chart's (`action`), and the chart drawn anew from it: its widget is rendered again as its block's text
 * changes, and a menu opened on the one before closed with it
 */
async function chartRendersAnew(page: import("@playwright/test").Page, action: () => Promise<unknown>): Promise<void> {
  await page.getByTestId("swc-chart").first().evaluate((chart) => chart.setAttribute("data-test-old", ""));
  await action();
  await expect(page.locator("[data-testid='swc-chart'][data-test-old]")).toHaveCount(0);
  await expect(page.getByTestId("swc-chart").locator("canvas").first()).toBeVisible();
}

/** The chart's settings dialog opened from its menu */
async function chartSettings(page: import("@playwright/test").Page): Promise<import("@playwright/test").Locator> {
  await chartMenu(page);
  await page.getByTestId("swc-menu-item").filter({ hasText: "Settings" }).click();
  const dialog = page.getByRole("dialog", { name: "Chart settings" });
  await expect(dialog).toBeVisible();
  return dialog;
}

test("a type picked draws every series so; the settings draw one as a line over the bars, another as steps", async ({ page, open }) => {
  await open('# Mixed\n\n```mermaid\nxychart-beta\n  x-axis ["a", "b"]\n  bar "one" [1, 2]\n  line "two" [3, 4]\n```\n');
  await expect.poll(() => charts(page)).toHaveLength(1);
  await chartMenu(page);
  await page.getByTestId("swc-menu-item").filter({ hasText: "Type" }).click();
  // (Each write's chart drawn anew before its menu is opened again: one opened on the chart before closed with it)
  await chartRendersAnew(page, () => page.getByTestId("swc-menu-tile").filter({ hasText: /^Line/ }).click());
  await expect.poll(() => savedText(page)).toContain('  line "one" [1, 2]\n  line "two" [3, 4]\n```');
  let dialog = await chartSettings(page);
  await dialog.getByRole("tab", { name: "Series" }).click();
  await dialog.getByTestId("swc-settings-item").locator("select").first().selectOption("bar");
  await chartRendersAnew(page, () => dialog.getByRole("button", { name: "Save" }).click());
  await expect.poll(() => savedText(page)).toContain('  bar "one" [1, 2]\n  line "two" [3, 4]\n%% chart.type: line\n```');
  // Steps, which Mermaid has no word for: a line there, its kind said in chart.kinds; smooth lines on General
  dialog = await chartSettings(page);
  await dialog.getByTestId("swc-settings-row").filter({ hasText: "Smooth lines" }).locator("input").check();
  await dialog.getByRole("tab", { name: "Series" }).click();
  await dialog.getByTestId("swc-settings-item").locator("select").nth(1).selectOption("step");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect.poll(() => savedText(page)).toContain('  bar "one" [1, 2]\n  line "two" [3, 4]\n%% chart.type: line\n%% chart.kinds: bar, step\n%% chart.smooth: true\n```');
});

test("the settings show what the chart's type has: a pie no axes, its slices' colors", async ({ page, open }) => {
  await open('# Pets\n\n```mermaid\npie title Pets\n  "Dogs" : 3\n  "Cats" : 1\n```\n');
  await expect.poll(() => charts(page)).toHaveLength(1);
  const dialog = await chartSettings(page);
  await expect(dialog.getByRole("tab")).toHaveText(["General", "Slices"]);
  await dialog.getByRole("tab", { name: "Slices" }).click();
  await expect(dialog.getByTestId("swc-settings-item-name")).toHaveText(["Dogs", "Cats"]);
  // Esc closes it, nothing written
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("a pie of a table of several columns draws one, not stale, the one picked on Series", async ({ page, open }) => {
  await open(`# Sales\n\n${SALES}\n${block("sales", "120, 140")}\n`);
  await expect.poll(() => charts(page)).toHaveLength(1);
  await chartMenu(page);
  await page.getByTestId("swc-menu-item").filter({ hasText: "Type" }).click();
  await page.getByTestId("swc-menu-tile").filter({ hasText: /^Pie/ }).click();
  await expect.poll(() => charts(page)).toEqual([{ type: "pie", labels: ["Oct", "Nov"], data: [[120, 140]] }]);
  await expect(page.getByTestId("swc-stale")).toHaveCount(0);
  const dialog = await chartSettings(page);
  await dialog.getByRole("tab", { name: "Series" }).click();
  const cost = dialog.getByTestId("swc-settings-item").filter({ hasText: "Cost" }).locator("input[type=radio]");
  await cost.check();
  await expect(dialog.getByTestId("swc-settings-item").filter({ hasText: "Revenue" }).locator("input[type=radio]")).not.toBeChecked();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect.poll(() => charts(page)).toEqual([{ type: "pie", labels: ["Oct", "Nov"], data: [[80, 85]] }]);
  await expect.poll(() => savedText(page)).toContain("%% chart.series: Cost");
  await expect(page.getByTestId("swc-stale")).toHaveCount(0);
});

test("a chart under what another plugin shows over the window (a table in full screen) shows no toolbar there", async ({ page, open }) => {
  await open("# Chart\n\n```mermaid\nxychart-beta\n  x-axis [a, b]\n  bar [1, 2]\n```\n");
  const canvas = page.getByTestId("swc-chart").locator("canvas");
  await expect(canvas).toBeVisible();
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
  const bar = page.getByTestId("swc-bar").filter({ visible: true });
  await expect(bar).toHaveCount(1);
  await page.mouse.move(10, 10);
  await expect(bar).toHaveCount(0);
  // Laid over the whole window, marked as the plugins mark what they show over it (shared/overwindow.ts)
  await page.evaluate(() => {
    const over = document.createElement("div");
    over.setAttribute("data-silverware-over-window", "");
    over.style.cssText = "position: fixed; inset: 0; z-index: 1000; background: rgba(0, 0, 0, 0.05)";
    document.body.append(over);
  });
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
  await page.waitForTimeout(300);
  await expect(bar).toHaveCount(0);
});

test("SilverBullet's ⋮ beside a widget (its edge): kept from a chart, shown beside a widget not ours (shared/silverbullet/widgetmenu.ts)", async ({ page, open }) => {
  // (Its own library page embedded, under the chart: a page every test's space has, long, the chart drawn above it)
  await open(`# Charts\n\n\`\`\`mermaid\nxychart-beta\n  x-axis ["a", "b"]\n  bar "one" [1, 2]\n\`\`\`\n\nBetween\n\n${embedOf("Library/damesene/silverware-chart")}\n`);
  await expect.poll(() => charts(page)).toHaveLength(1);
  await expectWidgetMenuKept(page, page.locator("#sb-main [data-sb-widget-menu]").first(), "Embed", page.getByTestId("swc-chart").first());
});
