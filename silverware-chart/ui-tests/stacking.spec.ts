// What Silverware Chart lays over its chart (docs/silverware-core-work.md, step S, item 3): its toolbar, its menu, its
// settings dialog, each on top whole (what the document has at its middle and corners, not visibility alone), Esc
// closing the top one alone.
import { charts, expect, ON_TOP, onTopAt, savedText, test } from "./helpers.ts";

const CHART = '# Sales\n\n```mermaid\nxychart-beta\n  x-axis ["a", "b"]\n  bar "one" [1, 2]\n```\n\nAfter\n';

test("a chart's toolbar, its menu and its settings dialog each on top whole; Esc closes the menu alone, the dialog alone", async ({ page, open }) => {
  await open(CHART);
  await expect.poll(async () => (await charts(page)).length).toBe(1);
  await page.getByTestId("swc-chart").first().hover({ position: { x: 200, y: 100 } });
  const bar = page.getByTestId("swc-bar").filter({ visible: true });
  await expect(bar).toBeVisible();
  expect(await onTopAt(bar)).toEqual(ON_TOP);
  await bar.getByRole("button", { name: "Chart menu" }).click();
  const menu = page.getByTestId("swc-popup").filter({ has: page.getByTestId("swc-menu-item") });
  await expect(menu).toBeVisible();
  expect(await onTopAt(menu)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  // (Its toolbar still over the chart: the menu's Esc its own)
  await expect(bar).toBeVisible();
  // The settings dialog from the menu: on top, Esc closing it alone
  await page.getByTestId("swc-chart").first().hover({ position: { x: 200, y: 100 } });
  await page.getByTestId("swc-bar").filter({ visible: true }).getByRole("button", { name: "Chart menu" }).click();
  await page.getByTestId("swc-menu-item").filter({ hasText: "Settings" }).click();
  const dialog = page.getByRole("dialog", { name: "Chart settings" });
  await expect(dialog).toBeVisible();
  expect(await onTopAt(dialog)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  // (The chart drawn, its block's markdown not shown)
  await expect(page.getByTestId("swc-chart")).toHaveCount(1);
  expect(await charts(page)).toHaveLength(1);
});

test("a chart's menu closed by Tab past its last control, and by Shift+Tab as it opened; the focus back on ⋯, which opens it again by its keys", async ({ page, open }) => {
  await open(CHART);
  await expect.poll(async () => (await charts(page)).length).toBe(1);
  await page.getByTestId("swc-chart").first().hover({ position: { x: 200, y: 100 } });
  const more = page.getByTestId("swc-bar").filter({ visible: true }).getByRole("button", { name: "Chart menu" });
  const menu = page.getByTestId("swc-popup").filter({ has: page.getByTestId("swc-menu-item") });
  await more.click();
  await expect(menu).toBeVisible();
  await menu.getByTestId("swc-menu-item").last().focus();
  await page.keyboard.press("Tab");
  await expect(menu).toHaveCount(0);
  await expect(more).toBeFocused();
  await more.click();
  await expect(menu).toBeVisible();
  await page.keyboard.press("Shift+Tab");
  await expect(menu).toHaveCount(0);
  await expect(more).toBeFocused();
  // ⋯ focused opens the menu by Enter, and by Space (not taken by SilverBullet for its editor)
  await page.keyboard.press("Enter");
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(more).toBeFocused();
  await page.keyboard.press(" ");
  await expect(menu).toBeVisible();
});

test("a type picked from the keyboard: the chart drawn anew so, the focus still on ⋯ over it; Enter opens its menu again", async ({ page, open }) => {
  await open(CHART);
  await expect.poll(async () => (await charts(page)).length).toBe(1);
  await page.getByTestId("swc-chart").first().hover({ position: { x: 200, y: 100 } });
  const more = page.getByTestId("swc-bar").filter({ visible: true }).getByRole("button", { name: "Chart menu" });
  const menu = page.getByTestId("swc-popup").filter({ has: page.locator('[data-testid="swc-menu-item"], [data-testid="swc-menu-tile"]') });
  await more.click();
  await page.getByTestId("swc-menu-item").filter({ hasText: "Type" }).click();
  await expect(page.getByRole("menuitemradio", { checked: true })).toBeFocused();
  // (Line: the fourth)
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("swc-menu-tile").filter({ hasText: /^Line$/ })).toBeFocused();
  // (The pointer away from the chart: the bar kept by the focus alone)
  await page.mouse.move(5, 5);
  await page.keyboard.press("Enter");
  await expect(menu).toHaveCount(0);
  await expect.poll(async () => (await charts(page)).map((chart) => chart.type)).toEqual(["line"]);
  // (Its block written, the chart drawn anew: the bar over the new one, ⋯ keeping the focus)
  await expect(more).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(menu).toBeVisible();
});

test("the settings saved from the keys, the bar hidden meanwhile: the focus back on ⋯ over the chart drawn anew, Enter opens its menu", async ({ page, open }) => {
  await open(CHART);
  await expect.poll(async () => (await charts(page)).length).toBe(1);
  await page.getByTestId("swc-chart").first().hover({ position: { x: 200, y: 100 } });
  const more = page.getByTestId("swc-bar").filter({ visible: true }).getByRole("button", { name: "Chart menu" });
  await more.click();
  await page.getByTestId("swc-menu-item").filter({ hasText: "Settings" }).click();
  const dialog = page.getByRole("dialog", { name: "Chart settings" });
  await expect(dialog).toBeVisible();
  // (The pointer away from the chart: its bar hidden under the dialog)
  await page.mouse.move(5, 5);
  await expect(page.getByTestId("swc-bar").filter({ visible: true })).toHaveCount(0);
  await dialog.locator("input[type=text]").first().fill("Hello");
  // (Saved from the keys: closed by a press, the focus is the press's)
  await dialog.getByRole("button", { name: "Save" }).focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(more).toBeFocused();
  await expect.poll(() => savedText(page)).toContain('title "Hello"');
  await expect(more).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("swc-popup").getByTestId("swc-menu-item").first()).toBeVisible();
});

test("the menu used by the mouse (a type picked, the settings cancelled): the bar goes as the pointer leaves the chart", async ({ page, open }) => {
  await open(CHART);
  await expect.poll(async () => (await charts(page)).length).toBe(1);
  const chart = page.getByTestId("swc-chart").first();
  const bar = page.getByTestId("swc-bar").filter({ visible: true });
  await chart.hover({ position: { x: 200, y: 100 } });
  await bar.getByRole("button", { name: "Chart menu" }).click();
  await page.getByTestId("swc-menu-item").filter({ hasText: "Type" }).click();
  await page.getByTestId("swc-menu-tile").filter({ hasText: /^Line$/ }).click();
  await expect.poll(async () => (await charts(page)).map((one) => one.type)).toEqual(["line"]);
  await page.mouse.move(5, 5);
  await expect(bar).toHaveCount(0);
  await chart.hover({ position: { x: 200, y: 100 } });
  await bar.getByRole("button", { name: "Chart menu" }).click();
  await page.getByTestId("swc-menu-item").filter({ hasText: "Settings" }).click();
  const dialog = page.getByRole("dialog", { name: "Chart settings" });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  await page.mouse.move(5, 5);
  await expect(bar).toHaveCount(0);
});
