// Rendering baselines of what Silverware Tags lays over the page (docs/silverware-core-work.md, step S, item 5): its
// settings dialog (the command "Silverware Tags: Settings", src/settings.ts) and its manager (the command "Silverware
// Tags: Manager", the window by tag); each opened in its theme on a desktop and a phone, its DOM, its look and its
// place in the window (scripts/ui-test-baselines.ts `recordParts`; written anew only by SW_BASELINES=update). Against
// SilverBullet alone, on the sample's pages (helpers.ts: playground/tags-sample.ts, whose tags, counts and page
// names the manager shows: a change of the sample changes this baseline).
import type { Locator, Page } from "@playwright/test";
import { PHONE, type Part, recordParts } from "../../../scripts/ui-test-baselines.ts";
import { command, expect, expectNoPageErrorsYet, onSilverBullet, openManager, test } from "../helpers.ts";

test.skip(!onSilverBullet, "baselines are SilverBullet's (the playground draws otherwise)");

type Args = { page: Page };

// SilverBullet's interface's font, which the dialogs take
const FONT = "Inter";

const PARTS: Readonly<Record<string, Part<Args>>> = {
  settings: {
    open: async ({ page }): Promise<Locator> => {
      await command(page, "Silverware Tags: Settings");
      const settings = page.getByTestId("swg-settings");
      await expect(settings.getByTestId("swg-settings-save")).toBeDisabled();
      return settings;
    },
    // (Its first tab's, General: the other panel hidden. A knob is its switch's track, on and off; its dot, a ::after,
    // is not read)
    parts: { dialog: "", title: '[data-testid="swg-settings-title"]', subtitle: '[data-testid="swg-settings-subtitle"]', close: '[data-testid="swg-settings-close"]', tab: '[role="tab"][aria-selected="false"]', selected: '[role="tab"][aria-selected="true"]', card: '[role="tabpanel"]:not([hidden]) [data-testid="swg-settings-card"]', row: '[role="tabpanel"]:not([hidden]) [data-testid="swg-settings-row"]', name: '[role="tabpanel"]:not([hidden]) [data-testid="swg-settings-name"]', hint: '[role="tabpanel"]:not([hidden]) [data-testid="swg-settings-hint"]', switch: '[role="tabpanel"]:not([hidden]) [data-testid="swg-settings-switch"]', knob: '[role="tabpanel"]:not([hidden]) [data-testid="swg-settings-knob"]', knobOff: '[role="tabpanel"]:not([hidden]) input:not(:checked) + [data-testid="swg-settings-knob"]', select: '[role="tabpanel"]:not([hidden]) select', note: '[data-testid="swg-settings-note"]', save: '[data-testid="swg-settings-save"]', cancel: '[data-testid="swg-settings-cancel"]' },
    font: FONT,
    place: () => ({}),
  },
  manager: {
    open: ({ page }) => openManager(page, "todo"),
    // (By tag, its first tag chosen, #active, with #todo waited for listed: the tree, the chosen tag's name, actions
    // and pages; the foot's buttons. On a phone #project's toggle is scrolled out of the list's view, its style still
    // read)
    parts: { window: "", title: "[data-testid='swg-dialog-title']", close: "[data-testid='swg-dialog-close']", view: '[role="tab"][aria-selected="false"]', viewOn: '[role="tab"][aria-selected="true"]', search: "[data-testid='swg-search']", row: '[data-testid="swg-tag-item"][aria-selected="false"] > [data-testid="swg-tag-row"]', chosen: '[data-testid="swg-tag-item"][aria-selected="true"] > [data-testid="swg-tag-row"]', name: '[data-testid="swg-tag-item"][aria-selected="true"] [data-testid="swg-tag-name"]', count: "[data-testid='swg-count']", toggle: "button[data-testid='swg-tree-toggle']", field: "[data-testid='swg-name-field']", uses: "[data-testid='swg-detail-uses']", action: '[data-testid="swg-actions"] [data-testid="swg-button"]', danger: '[data-testid="swg-actions"] [data-testid="swg-danger"]', page: "[data-testid='swg-page-link']", foot: "[data-testid='swg-dialog-foot'] [data-testid='swg-button']" },
    font: FONT,
    place: () => ({}),
  },
};

recordParts(test, (title, body) => test(title, ({ page }) => body({ page })), PARTS);

test.describe("on a phone", () => {
  test.use(PHONE);

  test("the manager over the whole screen, as its settings and every plugin's dialog", async ({ page }) => {
    const window = await openManager(page, "todo");
    const box = (await window.boundingBox())!;
    const view = page.viewportSize()!;
    expectNoPageErrorsYet(page);
    expect([Math.round(box.y), Math.round(box.height)]).toEqual([0, view.height]);
  });
});
