// Silverware Chart's charts laid out by Silverware Layout, in SilverBullet: the chart's provider keeps the width in the
// chart's model, which the Mermaid format writes as a comment of the block (`%% layout.width: 1100`).
import { boxOf, chartWidget, expect, test, textWidthOf } from "./helpers.ts";

const LOREM = "Quisque placerat sollicitudin leo, quis sollicitudin dui pretium in. Donec vulputate a turpis at convallis.";
const CHART = "```mermaid\nxychart-beta\n  x-axis [a, b, c]\n  bar [3, 5, 2]\n```";
const PAGE = `# Chart\n\n${LOREM}\n\n${CHART}\n\n${LOREM}\n`;
// Lines enough between two blocks alike that the first is out of the page (CodeMirror keeps what is far from view out)
const FAR = Array.from({ length: 160 }, (_, i) => `Line ${i + 1} between.`).join("\n\n");

test("of two charts written alike far apart, the second widened with the first out of the page: its width written into the second", async ({ page, space }) => {
  await space.open({ Page: `# Chart\n\n${CHART}\n\n${FAR}\n\n${CHART}\n\n${LOREM}\n` }, "Page");
  // (Scrolled to its end, and waited for it: the filler's first line gone from the page, its last shown)
  await page.evaluate(() => document.querySelector(".cm-scroller")!.scrollTo(0, 1e9));
  await expect(page.locator(".cm-line", { hasText: /^Line 1 between\.$/ })).toHaveCount(0);
  await expect(page.locator(".cm-line", { hasText: "Line 160 between." })).toBeVisible();
  await expect(page.locator('[data-testid="swc-chart"] canvas')).toHaveCount(1);
  const b = await boxOf(chartWidget(page));
  await page.mouse.move(b.x + 40, b.y + b.height / 2);
  const bar = page.getByTestId("swl-handle-bar");
  await expect(bar).toBeVisible();
  const at = await boxOf(bar);
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.down();
  await page.mouse.move(at.x + 150, at.y + at.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => (await space.saved("Page")) ?? "").toMatch(/\n%% layout\.width: \d+\n```\n\nQuisque/);
  expect((await space.saved("Page"))!.indexOf("layout.width")).toBeGreaterThan((await space.saved("Page"))!.indexOf("Line 160"));
});

test.use({ viewport: { width: 1600, height: 900 } });

test("a chart widened by its handle: the width a comment of its block, drawn anew at it with no frame at the text's width, a double click taking it off", async ({ page, space }) => {
  await page.addInitScript(() => {
    const widths: number[] = ((window as unknown as { swlWidths: number[] }).swlWidths = []);
    const tick = () => {
      const widget = document.querySelector('[data-testid="swc-widget"]');
      if (widget) widths.push(Math.round(widget.getBoundingClientRect().width));
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await space.open({ Page: PAGE }, "Page");
  const widget = chartWidget(page);
  await expect(widget.locator("canvas")).toBeVisible();
  const TEXT = await textWidthOf(page, widget);

  const b = await boxOf(widget);
  await page.mouse.move(b.x + 40, b.y + b.height / 2);
  const bar = page.getByTestId("swl-handle-bar");
  await expect(bar).toBeVisible();
  const at = await boxOf(bar);
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.down();
  await page.mouse.move(at.x + 80, at.y + at.height / 2, { steps: 5 });
  await page.mouse.move(at.x + 150, at.y + at.height / 2, { steps: 5 });
  await expect.poll(async () => Math.round((await widget.boundingBox())?.width ?? Number.NaN)).toBeGreaterThan(TEXT + 250);
  const from = await page.evaluate(() => (window as unknown as { swlWidths: number[] }).swlWidths.length);
  await page.mouse.up();

  await expect.poll(async () => (await space.saved("Page")) ?? "").toMatch(/\n%% layout\.width: (\d+)\n```/);
  const width = Number(/\n%% layout\.width: (\d+)\n```/.exec((await space.saved("Page"))!)![1]);
  expect(width).toBeGreaterThan(TEXT + 250);
  await expect.poll(async () => Math.round((await chartWidget(page).boundingBox())?.width ?? Number.NaN)).toBe(width);
  // Chart.js draws the chart as wide as its box
  await expect.poll(async () => Math.round((await page.locator('[data-testid="swc-chart"] canvas').boundingBox())?.width ?? Number.NaN)).toBeGreaterThan(TEXT + 200);
  await page.waitForTimeout(300);
  const after = await page.evaluate((i) => (window as unknown as { swlWidths: number[] }).swlWidths.slice(i), from);
  expect(after.filter((w) => w === TEXT)).toEqual([]);

  const again = await boxOf(chartWidget(page));
  await page.mouse.move(again.x + 40, again.y + again.height / 2);
  await expect(bar).toBeVisible();
  const at2 = await boxOf(bar);
  await page.mouse.dblclick(at2.x + at2.width / 2, at2.y + at2.height / 2);
  await expect.poll(async () => (await space.saved("Page")) ?? "").not.toContain("layout.width");
  // (The block as the Mermaid format writes it, as any write of the chart: its labels quoted)
  expect(await space.saved("Page")).toContain('xychart-beta\n  x-axis ["a", "b", "c"]\n  bar [3, 5, 2]\n```');
  await expect.poll(async () => Math.round((await chartWidget(page).boundingBox())?.width ?? Number.NaN)).toBe(TEXT);
});

/** The size of a chart's tick labels, as Chart.js draws them (its own registry) */
const tickSize = (page: import("@playwright/test").Page) =>
  page.evaluate(async () => {
    const url = "/.fs/Library/damesene/silverware-chart-chartjs.js";
    const { Chart } = (await import(url)) as {
      Chart: { getChart(canvas: HTMLCanvasElement): { options: { scales: { x: { ticks: { font: { size: number } } } } } } | undefined };
    };
    return Chart.getChart(document.querySelector<HTMLCanvasElement>('[data-testid="swc-chart"] canvas')!)?.options.scales.x.ticks.font.size;
  });

test("a chart's text in proportion to the page's: Chart.js's 12 px at SilverBullet's 18, larger with the font zoomed", async ({ page, space }) => {
  await space.open({ Page: PAGE }, "Page");
  await expect(page.locator('[data-testid="swc-chart"] canvas')).toBeVisible();
  await expect.poll(() => tickSize(page)).toBe(12);
  // Font zoom: Ctrl + scroll over the page's text, 9 steps up (27 px)
  const text = await boxOf(page.locator(".cm-line", { hasText: "Quisque placerat" }).first());
  await page.mouse.move(text.x + 20, text.y + text.height / 2);
  await page.keyboard.down("Control");
  for (let i = 0; i < 9; i++) await page.mouse.wheel(0, -100);
  await page.keyboard.up("Control");
  await expect.poll(() => tickSize(page)).toBe(18);
});

test("a chart after Space Lua is loaded again without the page's widgets drawn anew: drawn anew by the chart's new start, its toolbar shown and its width saved", async ({ page, space }) => {
  await space.open({ Page: PAGE }, "Page");
  await expect(page.locator('[data-testid="swc-chart"] canvas')).toBeVisible();
  const before = await page.getByTestId("swc-chart").elementHandle();
  // SilverBullet's own reload of the scripts alone (`system.loadScripts`, as a script may run it), the widgets kept
  await page.evaluate(async () => {
    const system = (window as unknown as { client: { clientSystem: { localSyscall(name: string, args: unknown[]): Promise<unknown> } } }).client.clientSystem;
    await system.localSyscall("system.loadScripts", []).catch(() => system.localSyscall("system.loadSpaceScripts", []));
  });
  await expect.poll(() => before!.evaluate((box) => box.isConnected)).toBe(false);
  await expect(page.locator('[data-testid="swc-chart"] canvas')).toBeVisible();

  const b = await boxOf(chartWidget(page));
  await page.mouse.move(b.x + 40, b.y + b.height / 2);
  // (Its toolbar the new start's, shown as it is hovered)
  await expect(page.getByTestId("swc-bar").filter({ visible: true })).toHaveCount(1);
  const bar = page.getByTestId("swl-handle-bar");
  await expect(bar).toBeVisible();
  const at = await boxOf(bar);
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.down();
  await page.mouse.move(at.x + 150, at.y + at.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => (await space.saved("Page")) ?? "").toMatch(/\n%% layout\.width: \d+\n```/);
});
