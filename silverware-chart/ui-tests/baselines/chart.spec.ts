// Rendering baselines of what Silverware Chart lays over its chart (docs/silverware-core-work.md, step S, item 5): its
// toolbar's menu (⋯) and its settings dialog; each opened in its theme on a desktop and a phone as a user there opens
// it (the chart hovered, or tapped: Chrome sends a tap's mousemove, which shows the toolbar), its DOM, its look and its
// place in the window (the menu's against its ⋯ too) (scripts/ui-test-baselines.ts `recordParts`; written anew only by
// SW_BASELINES=update). Against SilverBullet alone, as every chart test.
import type { Locator, Page } from "@playwright/test";
import { keptThrough, type Part, recordParts } from "../../../scripts/ui-test-baselines.ts";
import { boxOf, expectNoPageErrorsYet, onPhone, press } from "../../../scripts/ui-test-helpers.ts";
import { charts, expect, test } from "../helpers.ts";

type Args = { page: Page; open: (text: string) => Promise<void> };

// SilverBullet's interface's font, which the menu and the dialog take (`--ui-font`)
const FONT = "Inter";
// A chart of two series and two labels, text after it
const CHART = '# Sales\n\n```mermaid\nxychart-beta\n  x-axis ["a", "b"]\n  bar "one" [1, 2]\n  line "two" [3, 4]\n```\n\nAfter\n';

/** The chart's ⋯ menu opened, as a user there opens it: the chart hovered or tapped, then ⋯ pressed; given */
async function menuOpen({ page, open }: Args): Promise<Locator> {
  await open(CHART);
  await expect.poll(async () => (await charts(page)).length).toBe(1);
  const chart = page.getByTestId("swc-chart").first();
  const box = await boxOf(chart);
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  if (await onPhone(page)) await page.touchscreen.tap(x, y);
  else await page.mouse.move(x, y);
  const more = page.getByTestId("swc-bar").filter({ visible: true }).getByRole("button", { name: "Chart menu" });
  await press(page, more);
  const menu = page.getByTestId("swc-popup");
  await expect(menu.getByTestId("swc-menu-item")).not.toHaveCount(0);
  return menu;
}

/** The chart's settings dialog opened from its menu, at its first tab (General); given */
async function settingsOpen(args: Args): Promise<Locator> {
  const menu = await menuOpen(args);
  await press(args.page, menu.getByTestId("swc-menu-item").filter({ hasText: "Settings" }));
  const dialog = args.page.getByRole("dialog", { name: "Chart settings" });
  await expect(dialog.getByRole("tab", { selected: true })).toHaveText("General");
  return dialog;
}

const PARTS: Readonly<Record<string, Part<Args>>> = {
  menu: {
    open: (args) => menuOpen(args),
    parts: { menu: "", title: '[data-testid="swc-menu-title"]', close: '[data-testid="swc-menu-close"]', item: '[data-testid="swc-menu-item"]', label: '[data-testid="swc-menu-item"] [data-testid="swc-menu-label"]' },
    font: FONT,
    place: ({ page }) => ({ anchor: page.getByTestId("swc-bar").filter({ visible: true }).getByRole("button", { name: "Chart menu" }) }),
  },
  settings: {
    open: (args) => settingsOpen(args),
    // (Its first panel's, General: the others hidden. The knob is the switch's track; its dot, a ::after, is not read)
    parts: { dialog: "", title: '[data-testid="swc-settings-title"]', close: '[data-testid="swc-settings-close"]', tab: '[role="tab"][aria-selected="false"]', selected: '[role="tab"][aria-selected="true"]', card: '[role="tabpanel"]:not([hidden]) [data-testid="swc-settings-card"]', row: '[role="tabpanel"]:not([hidden]) [data-testid="swc-settings-row"]', name: '[role="tabpanel"]:not([hidden]) [data-testid="swc-settings-name"]', hint: '[role="tabpanel"]:not([hidden]) [data-testid="swc-settings-hint"]', field: '[role="tabpanel"]:not([hidden]) input[type="text"]', select: '[role="tabpanel"]:not([hidden]) select', switch: '[role="tabpanel"]:not([hidden]) [data-testid="swc-settings-switch"]', knob: '[role="tabpanel"]:not([hidden]) [data-testid="swc-settings-knob"]', note: '[data-testid="swc-settings-note"]', save: '[data-testid="swc-settings-save"]', cancel: '[data-testid="swc-settings-cancel"]' },
    font: FONT,
    place: () => ({}),
  },
};

recordParts(test, (title, body) => test(title, ({ page, open }) => body({ page, open })), PARTS);

test("a switch in the chart's settings turned on: its rows the same nodes, nothing put back", async ({ page, open }) => {
  const dialog = await settingsOpen({ page, open });
  const stacked = dialog.getByTestId("swc-settings-row").filter({ hasText: "Stacked" }).locator('input[role="switch"]');
  const kept = await keptThrough(dialog, '[role="tabpanel"]:not([hidden]) [data-testid="swc-settings-row"]', '[data-testid="swc-settings-name"]', () => press(page, stacked), async () => {
    await expect(stacked).toBeChecked();
  });
  test.info().annotations.push({ type: "kept", description: JSON.stringify(kept) });
  expect(kept).toEqual({ root: "kept", kept: ["Height", "Horizontal", "Legend", "Smooth lines", "Stacked", "Title"], anew: [], blinked: 0 });
});

test("the chart's menu one menu to assistive technology: no menu inside a menu", async ({ page, open }) => {
  const menu = await menuOpen({ page, open });
  expectNoPageErrorsYet(page);
  expect(await menu.evaluate((box) => (box.getAttribute("role") === "menu" ? 1 : 0) + box.querySelectorAll('[role="menu"]').length)).toBe(1);
});
