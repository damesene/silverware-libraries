// Rendering baselines of what Silverware Database's Properties opens over its list (docs/silverware-core-work.md, step
// S, item 5): an option's palette, a property's icon picker, and the names offered as a formula is typed
// (shared/formulafield.tsx); each opened in its theme on a desktop and a phone as a user there opens it, its DOM, its
// look and its place against what it opened from (scripts/ui-test-baselines.ts `recordParts`; written anew only by
// SW_BASELINES=update). The dialog itself is overlays.spec.ts'.
import type { Locator, Page } from "@playwright/test";
import { type Part, recordParts } from "../../../scripts/ui-test-baselines.ts";
import { expect, press, type Space, test } from "../helpers.ts";
import { type Args, DOM, FONT, ICON_POP, iconFound, propertiesOpen } from "./parts.ts";

/** Properties opened from ⋯, Status's details shown, given */
async function statusDetails(page: Page, space: Space): Promise<Locator> {
  await propertiesOpen(page, space);
  const status = page.locator('[data-property="status"]');
  await press(page, status.getByTestId("swd-prop-head"));
  await expect(status.getByTestId("swd-option")).toHaveCount(2);
  return status;
}

/** A formula property added in Properties and "=UPP" typed in its field: UPPER offered */
async function formulaTyped(page: Page, space: Space): Promise<void> {
  await propertiesOpen(page, space);
  await page.getByTestId("swd-property-new-label").fill("Shout");
  await page.getByTestId("swd-property-new-type").selectOption("formula");
  await press(page, page.getByTestId("swd-property-add"));
  const field = page.locator('[data-focus="formula"]');
  await expect(field).toBeFocused();
  await field.pressSequentially("=UPP");
  await expect(page.locator("[aria-selected='true']")).toContainText("UPPER");
}

const PARTS: Readonly<Record<string, Part<Args>>> = {
  optionPalette: {
    open: async ({ page, space }) => {
      const status = await statusDetails(page, space);
      const color = status.locator('[data-testid="swd-option-color"][data-option="Todo"]');
      await press(page, color);
      await expect(color).toHaveAttribute("aria-expanded", "true");
      const palette = status.locator("[data-testid='swd-option-palette']:not([hidden])");
      await expect(palette.getByTestId("swd-option-auto")).toHaveAttribute("aria-pressed", "true");
      return palette;
    },
    parts: { palette: "", swatch: "[data-testid='swd-option-swatch']", auto: "[data-testid='swd-option-auto']", own: "[data-testid='swd-option-own']" },
    font: FONT,
    place: ({ page }) => ({ anchor: page.locator('[data-property="status"] [data-testid="swd-option-color"][data-option="Todo"]') }),
  },
  propertyIcon: {
    open: async ({ page, space }) => {
      const status = await statusDetails(page, space);
      await press(page, status.getByTestId("swd-property-icon"));
      const pop = page.locator('[data-testid="swd-pop"][aria-label="Icon"]');
      await iconFound(pop);
      return pop;
    },
    parts: ICON_POP,
    font: FONT,
    place: ({ page }) => ({ anchor: page.locator('[data-property="status"] [data-testid="swd-property-icon"]') }),
  },
  formulaChoices: {
    open: async ({ page, space }) => {
      await formulaTyped(page, space);
      const choices = page.getByTestId("swd-formulafield-choices");
      await expect(choices).toBeVisible();
      return choices;
    },
    // (A desktop's alone: in Chrome's phone emulation the dialog's body moves as a formula is typed and the list closes
    // with it; the user's phone keeps it, docs/silverware-core-work.md *Known*'s rule)
    devices: ["desktop"],
    parts: { list: "", choice: "[data-testid='swd-formulafield-choice']", active: "[aria-selected='true']", name: "[data-testid='swd-formulafield-choice-name']", kind: "[data-testid='swd-formulafield-choice-kind']" },
    font: FONT,
    place: ({ page }) => ({ anchor: page.locator('[data-focus="formula"]') }),
  },
};

recordParts(test, (title, body) => test(title, ({ page, space }) => body({ page, space })), PARTS, DOM);
