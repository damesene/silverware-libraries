// Rendering baselines of what Silverware Toolbar lays over the page (docs/silverware-core-work.md, step S, item 5): the
// popup of every action (its bar's "…") and its settings dialog (opened from that popup, as a user opens it), and (step
// 6's fourth unit, before step 7 moves it) Turn into's list (on a phone, docked, the popup at its choices); each in
// its theme on a desktop and a phone as a user there opens it (text selected: on a desktop the bar by the selection,
// on a phone docked at the bottom), its DOM, its look and its place (the popup's against its "…", the dialog's in the
// window) (scripts/ui-test-baselines.ts `recordParts`; written anew only by SW_BASELINES=update). The bar holds the
// tests' favourites (helpers.ts `TEST_FAVORITES`); the popup lists the other installed plugins' actions too (Assets',
// Layout's), so a change of theirs changes this baseline. Against SilverBullet alone, as every baseline.
import type { Locator, Page } from "@playwright/test";
import { type Part, recordParts } from "../../../scripts/ui-test-baselines.ts";
import { onPhone, press } from "../../../scripts/ui-test-helpers.ts";
import { bar, barButton, docked, expect, expectNoPageErrorsYet, lineBox, onSilverBullet, popup, select, test } from "../helpers.ts";

test.skip(!onSilverBullet, "baselines are SilverBullet's (the playground draws otherwise)");

type Args = { page: Page };

// SilverBullet's interface's font, which the popup and the dialog take
const FONT = "Inter";

/** The bar shown for "some text" selected as a user there selects it (on a phone docked and settled) */
async function barShown(page: Page): Promise<void> {
  if (await onPhone(page)) {
    // (A tap in the text first: the editor a finger's, the bar docked at the bottom for it)
    const line = await lineBox(page, "in this page");
    await page.touchscreen.tap(line.x + 4, line.y + line.height / 2);
    await select(page, "some text");
    await expect(docked(page)).toBeVisible();
    // (Drawn anew once the selection settles, SETTLE_MS after the keys: tapped once its "…" is the same node for 30
    // frames, as a person taps what they see)
    await barButton(page, "actions.more").evaluate(async (first) => {
      let button: Element | null = first;
      for (let still = 0, frames = 0; still < 30; frames++) {
        if (frames > 600) throw new Error("The docked bar never settled");
        await new Promise((done) => requestAnimationFrame(done));
        const now = document.querySelector('[role="toolbar"][aria-label="Format the selection"] [data-swb-action="actions.more"]');
        still = now !== null && now === button ? still + 1 : 0;
        button = now;
      }
    });
  } else {
    await select(page, "some text");
    await expect(bar(page)).toBeVisible();
  }
}

/** The popup of every action open, from the bar shown for "some text" selected; given */
async function popupOpen(page: Page): Promise<Locator> {
  await barShown(page);
  await press(page, barButton(page, "actions.more"));
  await expect(popup(page).getByRole("combobox", { name: "Search actions" })).toBeVisible();
  // (Its other plugins' actions drawn in Silverware Icons' set, loaded as first asked for)
  await expect(popup(page).getByRole("option").first()).toBeVisible();
  await expect(popup(page).locator('[data-swi-state="pending"]')).toHaveCount(0);
  return popup(page);
}

const PARTS: Readonly<Record<string, Part<Args>>> = {
  popup: {
    open: ({ page }) => popupOpen(page),
    parts: { popup: "", search: "[data-testid='swb-search']", field: "[data-testid='swb-search-field']", tool: "[data-testid='swb-popup-tool']", group: "[data-testid='swb-group']", option: '[role="option"]:not([aria-selected="true"])', current: '[role="option"][aria-selected="true"]', icon: "[data-testid='swb-option'] [data-testid='swb-icon']", label: "[data-testid='swb-option'] [data-testid='swb-label']" },
    font: FONT,
    place: ({ page }) => ({ anchor: barButton(page, "actions.more") }),
  },
  settings: {
    open: async ({ page }) => {
      const tools = await popupOpen(page);
      await tools.getByTestId("swb-search-field").fill("settings");
      await press(page, tools.locator('[data-testid="swb-popup-tool"][data-swb-action="actions.settings"]'));
      const dialog = page.getByRole("dialog", { name: "Silverware Toolbar settings" });
      await expect(dialog.locator('[role="tab"][aria-selected="true"]')).toBeVisible();
      return dialog;
    },
    // (Its first tab's, General: a card of advice (on a desktop SilverBullet's own toolbar by the selection, on a phone
    // its keyboard bar: a SilverBullet without either changes this baseline), the key, a switch's track on; the other
    // panels hidden)
    parts: { dialog: "", title: "[data-testid='swb-settings-title']", subtitle: "[data-testid='swb-settings-subtitle']", close: "[data-testid='swb-settings-close']", tab: '[role="tab"][aria-selected="false"]', selected: '[role="tab"][aria-selected="true"]', card: "[role='tabpanel']:not([hidden]) [data-testid='swb-settings-card']:not([data-testid='swb-settings-advice'])", advice: "[role='tabpanel']:not([hidden]) [data-testid='swb-settings-advice']", adviceButton: "[role='tabpanel']:not([hidden]) [data-testid='swb-settings-advice-button']", row: "[role='tabpanel']:not([hidden]) [data-testid='swb-settings-card']:not([data-testid='swb-settings-advice']) [data-testid='swb-settings-row']", name: "[role='tabpanel']:not([hidden]) [data-testid='swb-settings-name']", hint: "[role='tabpanel']:not([hidden]) [data-testid='swb-settings-hint']", key: "[role='tabpanel']:not([hidden]) [data-testid='swb-settings-key']", switch: "[role='tabpanel']:not([hidden]) [data-testid='swb-settings-switch']", knob: "[role='tabpanel']:not([hidden]) [data-testid='swb-settings-knob']", note: "[data-testid='swb-settings-note']", save: "[data-testid='swb-settings-save']", cancel: "[data-testid='swb-settings-cancel']" },
    font: FONT,
    place: () => ({}),
  },
  turnInto: {
    // (A desktop's alone: on a phone the bar is docked and Turn into's choices are shown in the popup, turnIntoDocked)
    devices: ["desktop"],
    open: async ({ page }) => {
      await select(page, "some text");
      await expect(bar(page)).toBeVisible();
      await press(page, barButton(page, "actions.turnInto"));
      const list = page.getByTestId("swb-menu");
      await expect(list.getByTestId("swb-menu-item").first()).toBeVisible();
      return list;
    },
    parts: { list: "", item: '[data-testid="swb-menu-item"][aria-checked="false"]', checked: '[data-testid="swb-menu-item"][aria-checked="true"]', icon: "[data-testid='swb-menu-item'] [data-testid='swb-icon']", label: "[data-testid='swb-menu-item'] [data-testid='swb-label']" },
    font: FONT,
    place: ({ page }) => ({ anchor: barButton(page, "actions.turnInto") }),
  },
  turnIntoDocked: {
    devices: ["phone"],
    open: async ({ page }) => {
      await barShown(page);
      await press(page, barButton(page, "actions.turnInto"));
      await expect(popup(page).getByRole("option").first()).toBeVisible();
      await expect(popup(page).locator('[data-swi-state="pending"]')).toHaveCount(0);
      return popup(page);
    },
    parts: { popup: "", option: '[role="option"]:not([aria-selected="true"])', current: '[role="option"][aria-selected="true"]', icon: "[data-testid='swb-option'] [data-testid='swb-icon']", label: "[data-testid='swb-option'] [data-testid='swb-label']" },
    font: FONT,
    place: ({ page }) => ({ anchor: barButton(page, "actions.turnInto") }),
  },
};

recordParts(test, (title, body) => test(title, ({ page }) => body({ page })), PARTS);

test("the popup's actions within its list: none wider, nothing to scroll sideways", async ({ page }) => {
  const list = (await popupOpen(page)).getByTestId("swb-list");
  await expect(list.getByRole("option").first()).toBeVisible();
  const sizes = await list.evaluate((l) => ({ scroll: l.scrollWidth, client: l.clientWidth }));
  expectNoPageErrorsYet(page);
  expect(sizes.scroll).toBe(sizes.client);
});
