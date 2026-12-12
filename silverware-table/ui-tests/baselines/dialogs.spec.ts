// Rendering baselines of Silverware Table's dialogs (docs/silverware-core-work.md, step S, item 5): its settings, a
// column's conditional formatting and choices, a pivot, a view and the functions offered to it, a result of several
// values, Export to Excel; each opened in its theme on a desktop and a phone, the way a user there opens it (a hover,
// a right click and clicks; a tap, a long press and taps), its DOM, its look and its place in the window
// (scripts/ui-test-baselines.ts `recordParts`; written anew only by SW_BASELINES=update). Each starts on a page of its
// own (`startingOn`), not the shared sample. Against SilverBullet alone, as every baseline.
import type { Locator, Page } from "@playwright/test";
import { keptThrough, type Part, recordParts } from "../../../scripts/ui-test-baselines.ts";
import { barAction, bodyRows, cell, expect, header, menu, menuOf, onPhone, press, startingOn, table, target, test } from "../helpers.ts";

test.skip(target !== "silverbullet", "baselines are SilverBullet's (the playground draws otherwise)");

type Args = { page: Page };

// What a dialog of the shared frame shows: its box, title, close, and its foot's buttons; its font SilverBullet's
// interface's
const FRAME = { dialog: "", title: "h2", close: "[data-testid='swt-dialog-close']", primary: "[data-testid='swt-dialog-foot'] [data-testid='swt-dialog-primary']", button: "[data-testid='swt-dialog-foot'] [data-testid='swt-dialog-button']" };
const FONT = "Inter";

// The pages the dialogs start on: two small named tables (a pivot's or a view's sources), a column of scores, a
// column of choices, a result of several values (its formula written), a table to export
const FRUIT = startingOn("# Dialogs\n\n| Name | Qty |\n|---|--:|\n| Pear | 3 |\n| Fig | 5 |\n| <meta core.table core.name='fruit'> |\n\n| Town | People |\n|---|--:|\n| Brno | 400 |\n| <meta core.table core.name='towns'> |\n");
const SCORES = startingOn("| Item | Score |\n|---|---|\n| Pear | 10 |\n| Fig | 60 |\n| Kiwi | 90 |\n");
const CHOICES = startingOn(`| Task | Status #choice-status |\n|---|---|\n| A | done |\n| B | open |\n| <meta core.table columntypes.choice.status='["open","in progress","done"]'> |\n`);
const SPILL = startingOn("| Tag | List |\n|---|---|\n| b | \\#SPILL! <meta formulas.f='=SORT(UNIQUE([tag]))'> |\n| a | |\n| b | |\n");
const SHOP = startingOn("# Shop\n\n| Fruit | Qty |\n|---|--:|\n| Pear | 3 |\n| Apple | 10 |\n| <meta core.table core.name='shop'> |\n");

/** The dialog of this class shown, given */
async function shown(page: Page, selector: string): Promise<Locator> {
  const dialog = page.locator(selector);
  await expect(dialog).toBeVisible();
  return dialog;
}

const PARTS: Readonly<Record<string, Part<Args>>> = {
  settings: {
    details: FRUIT,
    open: async ({ page }) => {
      await expect(bodyRows(page)).toHaveCount(2);
      await barAction(page, "Silverware Table settings…");
      return shown(page, "[data-testid='swt-settings']");
    },
    // (Its frame's own buttons)
    parts: { dialog: "", title: "h2", close: "[data-testid='swt-settings-close']", tab: "[role='tab']", save: "[data-testid='swt-settings-save']", cancel: "[data-testid='swt-settings-cancel']" },
    font: FONT,
    place: () => ({}),
  },
  conditions: {
    details: SCORES,
    open: async ({ page }) => {
      await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(3);
      await menuOf(page, header(page, 1));
      await press(page, menu(page).getByTestId("swt-menu-item").filter({ hasText: /^Conditional formatting/ }));
      await press(page, menu(page).getByTestId("swt-menu-item").filter({ hasText: "Greater than…" }));
      return shown(page, "[role='dialog'][aria-label='Conditional formatting']");
    },
    parts: FRAME,
    font: FONT,
    place: () => ({}),
  },
  choices: {
    details: CHOICES,
    open: async ({ page }) => {
      await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(2);
      await menuOf(page, header(page, 1));
      await press(page, menu(page).getByTitle("Edit the column's choices"));
      return shown(page, "[role='dialog'][aria-label='Choices']");
    },
    parts: FRAME,
    font: FONT,
    place: () => ({}),
  },
  pivot: {
    details: FRUIT,
    open: async ({ page }) => {
      await expect(bodyRows(page)).toHaveCount(2);
      await barAction(page, "Insert pivot table…");
      return shown(page, "[role='dialog'][aria-label='Pivot table']");
    },
    parts: { ...FRAME, preview: "[data-testid='swt-pivot-table']" },
    font: FONT,
    place: () => ({}),
  },
  view: {
    details: FRUIT,
    open: async ({ page }) => {
      await expect(bodyRows(page)).toHaveCount(2);
      await barAction(page, "Insert view…");
      return shown(page, "[role='dialog'][aria-label='View']");
    },
    parts: { ...FRAME, field: 'input[aria-label="Formula"]' },
    font: FONT,
    place: () => ({}),
  },
  functions: {
    details: FRUIT,
    open: async ({ page }) => {
      await expect(bodyRows(page)).toHaveCount(2);
      await barAction(page, "Insert view…");
      const view = await shown(page, "[role='dialog'][aria-label='View']");
      await view.locator('input[aria-label="Formula"]').fill("=");
      await press(page, view.locator('button[aria-label="Functions"]'));
      return shown(page, "[role='dialog'][aria-label='Functions']");
    },
    parts: FRAME,
    font: FONT,
    place: () => ({}),
  },
  result: {
    details: SPILL,
    open: async ({ page }) => {
      await expect(cell(page, 2, 0)).toHaveText("a");
      // Over the window: on a desktop by its ⤢ on the cell hovered; on a phone, which hovers nothing, from the cell's
      // menu (a long press), Show result
      if (await onPhone(page)) {
        await menuOf(page, cell(page, 1, 1));
        await press(page, menu(page).getByTestId("swt-menu-item").filter({ hasText: /^Show result/ }));
      } else {
        await cell(page, 1, 1).hover();
        await page.getByTestId("swt-result-button").click();
      }
      return shown(page, "[role='dialog'][aria-label='Result']");
    },
    // (Nothing to save: its close alone)
    parts: { dialog: "", title: "h2", close: "[data-testid='swt-dialog-close']", size: "[data-testid='swt-result-size']" },
    font: FONT,
    place: () => ({}),
  },
  excel: {
    details: SHOP,
    open: async ({ page }) => {
      await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(2);
      await barAction(page, "Export to Excel…");
      return shown(page, "[role='dialog'][aria-label='Export to Excel']");
    },
    // (Its Download in its body, not its foot)
    parts: { ...FRAME, primary: "[data-testid='swt-excel-option'] [data-testid='swt-dialog-primary']" },
    font: FONT,
    place: () => ({}),
  },
};

recordParts(test, (title, body, details) => test(title, details, ({ page }) => body({ page })), PARTS);

test("a height typed in the settings: its rows and fields the same nodes", FRUIT, async ({ page }) => {
  const dialog = await PARTS.settings!.open({ page });
  const field = dialog.locator('[data-swt-setting="silverware.table.maxHeight"] input');
  await press(page, field);
  const before = await field.elementHandle();
  // (Rows by their names: a module's row has no data-swt-setting)
  const kept = await keptThrough(dialog, "[data-testid='swt-settings-row']", "[data-testid='swt-settings-name']", () => field.pressSequentially("300"), async () => {
    await expect(field).toHaveValue(/300$/);
  });
  test.info().annotations.push({ type: "kept", description: JSON.stringify(kept) });
  expect(kept).toMatchObject({ root: "kept", anew: [], blinked: 0 });
  expect(kept.kept).toContain("Maximum table height (px)");
  // The field typed in the same node, still focused
  expect(await before!.evaluate((one) => one.isConnected)).toBe(true);
  await expect(field).toBeFocused();
});

// The conditional formatting's rules drawn by Preact (docs/silverware-preact.md, its step 4): a value typed and a format
// picked leave every line and field in place (the elements a user may focus, each by its `data-focus`), the field typed in
// still focused
test("a rule's value typed in the conditional formatting: its line and fields the same nodes", SCORES, async ({ page }) => {
  const dialog = await PARTS.conditions!.open({ page });
  const value = dialog.getByLabel("Value", { exact: true });
  await press(page, value);
  await page.keyboard.press("ControlOrMeta+a");
  const kept = await keptThrough(dialog.getByTestId("swt-cf-list"), "[data-focus]", "@data-focus", () => value.pressSequentially("50"), async () => {
    await expect(dialog.locator("[data-testid='swt-cf-preview'] > [data-testid='swt-cf-description']")).toHaveText("Formats 2 of 3 cells");
    await expect(dialog.getByTestId("swt-cf-when")).toHaveText("Greater than: 50");
  });
  test.info().annotations.push({ type: "kept", description: JSON.stringify(kept) });
  expect(kept).toMatchObject({ root: "kept", anew: [], blinked: 0 });
  expect(kept.kept).toContain("rule 0 summary");
  await expect(value).toBeFocused();
});

test("a rule's format picked in the conditional formatting: its line and fields the same nodes", SCORES, async ({ page }) => {
  const dialog = await PARTS.conditions!.open({ page });
  const format = dialog.getByLabel("Format", { exact: true });
  const kept = await keptThrough(dialog.getByTestId("swt-cf-list"), "[data-focus]", "@data-focus", async () => void (await format.selectOption("bold")), async () => {
    await expect(dialog.getByTestId("swt-cf-format")).toHaveText("Bold text");
    await expect(dialog.getByTestId("swt-cf-preview-cell").first()).toHaveAttribute("data-swt-look", /(^| )cf-text( |$)/);
  });
  test.info().annotations.push({ type: "kept", description: JSON.stringify(kept) });
  expect(kept).toMatchObject({ root: "kept", anew: [], blinked: 0 });
  expect(kept.kept).toContain("rule 0 format");
});

// The pivot's form drawn by Preact (step 10 (h)): a choice picked leaves every field and button in place (each by its
// `data-focus`), as a pick changes the fields alone
test("a pivot's value function picked: its rows and fields the same nodes", FRUIT, async ({ page }) => {
  const dialog = await PARTS.pivot!.open({ page });
  const fn = dialog.getByLabel("Value 1 function", { exact: true });
  const before = await fn.inputValue();
  const other = await fn.locator("option").evaluateAll((options, was) => options.map((one) => (one as HTMLOptionElement).value).find((value) => value !== was)!, before);
  const kept = await keptThrough(dialog.getByTestId("swt-pivot-form"), "[data-focus]", "@data-focus", async () => void (await fn.selectOption(other)), async () => {
    await expect(fn).toHaveValue(other);
  });
  test.info().annotations.push({ type: "kept", description: JSON.stringify(kept) });
  expect(kept).toMatchObject({ root: "kept", anew: [], blinked: 0 });
  expect(kept.kept).toContain("Value 1 function");
});
