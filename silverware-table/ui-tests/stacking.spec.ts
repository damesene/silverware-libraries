// What Silverware Table lays over its tables (docs/silverware-core-work.md, step S, item 3): its toolbar, its menu, the
// + inserting a row, a dialog opened from the menu, a table over the whole window, and (step 6's first task) a choice
// column's choices, a cell's popup, a formula's help, the fill's tip and the settings, each on top whole (what the
// document has at its middle and corners, not visibility alone), Esc closing the top one alone.
import { barAction, bodyRows, boxOf, cell, drag, editCell, expect, hoverCell, markdown, menu, ON_TOP, onTopAt, press, startingOn, table, tableIcon, test, shownBar } from "./helpers.ts";

// A column of choices; a cell's text too long for its column (its popup offered); a small table of numbers
const CHOICES = startingOn(`# Choices\n\n| Task | Status #choice-status |\n|---|---|\n| A | done |\n| B | open |\n| <meta core.table columntypes.choice.status='["open","in progress","done"]'> |\n`);
const LONG = startingOn(`# Long\n\n| Name | Note |\n|---|---|\n| Pear | ${"A note that goes on and on, much longer than the column it is in. ".repeat(4).trim()} |\n`);
const FRUIT = startingOn("# Fruit\n\n| Name | Qty | Note |\n|---|--:|---|\n| Pear | 3 | |\n| Fig | 5 | |\n| Kiwi | 8 | |\n");

test.describe("What a table lays over itself", () => {
  test("its toolbar and its menu on top whole; Esc closes the menu alone", async ({ page }) => {
    await expect(table(page)).toBeVisible();
    await hoverCell(page, cell(page, 1, 1));
    const bar = shownBar(page);
    await expect(bar).toBeVisible();
    expect(await onTopAt(bar)).toEqual(ON_TOP);
    await bar.getByRole("button", { name: "More", exact: true }).click();
    await expect(menu(page)).toBeVisible();
    expect(await onTopAt(menu(page))).toEqual(ON_TOP);
    await page.keyboard.press("Escape");
    await expect(menu(page)).toHaveCount(0);
    await expect(table(page)).toBeVisible();
  });

  test("the + under the last row on top whole", async ({ page }) => {
    const last = bodyRows(page).last().locator("td").first();
    await last.click();
    await hoverCell(page, last);
    const box = await boxOf(last);
    await page.mouse.move(box.x - 13, box.y + box.height + 1, { steps: 4 });
    const plus = page.getByTestId("swt-insert").filter({ visible: true });
    await expect(plus).toHaveCount(1);
    // (Round: its corners read past its rounding)
    expect(await onTopAt(plus)).toEqual(ON_TOP);
  });

  test("a dialog from its menu on top whole; Esc closes it alone, the table kept", async ({ page }) => {
    await hoverCell(page, cell(page, 1, 1));
    await (await tableIcon(page, "Insert pivot table…")).click();
    const dialog = page.getByRole("dialog", { name: "Pivot table", exact: true });
    await expect(dialog).toBeVisible();
    expect(await onTopAt(dialog)).toEqual(ON_TOP);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(table(page)).toBeVisible();
  });

  test("over the whole window: the table on top whole, its toolbar and menu over it; Esc closes the menu alone, then the full screen", async ({ page }) => {
    await hoverCell(page, cell(page, 1, 0));
    await (await tableIcon(page, "Full screen")).click();
    await expect(table(page)).toHaveAttribute("data-silverware-over-window");
    expect(await onTopAt(table(page))).toEqual(ON_TOP);
    await hoverCell(page, cell(page, 1, 1));
    const bar = shownBar(page);
    await expect(bar).toBeVisible();
    expect(await onTopAt(bar)).toEqual(ON_TOP);
    await bar.getByRole("button", { name: "More", exact: true }).click();
    await expect(menu(page)).toBeVisible();
    expect(await onTopAt(menu(page))).toEqual(ON_TOP);
    await page.keyboard.press("Escape");
    await expect(menu(page)).toHaveCount(0);
    // (Still over the window: the menu's Esc its own)
    await expect(table(page)).toHaveAttribute("data-silverware-over-window");
    await page.keyboard.press("Escape");
    await expect(table(page)).not.toHaveAttribute("data-silverware-over-window");
  });

  test("a choice column's choices (shown while its cell is edited) on top whole; Esc ends the editing, the list with it, its text as it was", CHOICES, async ({ page }) => {
    await expect(bodyRows(page)).toHaveCount(2);
    await editCell(page, cell(page, 1, 1));
    const list = page.getByTestId("swt-choices");
    await expect(list.getByTestId("swt-choice")).toHaveText(["open", "in progress", "done"]);
    expect(await onTopAt(list)).toEqual(ON_TOP);
    await page.keyboard.press("Escape");
    await expect(list).toBeHidden();
    await expect(page.getByTestId("swt-cell-editor")).toHaveCount(0);
    await expect(cell(page, 1, 1)).toHaveText("done");
  });

  test("a cell's popup over its long text on top whole; Esc closes it and the cell's editing (the popup is where the cell is edited), its text as it was", LONG, async ({ page }) => {
    await expect(bodyRows(page)).toHaveCount(1);
    await editCell(page, cell(page, 1, 1));
    const expand = page.getByTestId("swt-expand").filter({ visible: true });
    await expect(expand).toBeVisible();
    await press(page, expand);
    const popup = page.getByTestId("swt-cell-popup");
    await expect(popup).toBeVisible();
    expect(await onTopAt(popup)).toEqual(ON_TOP);
    await page.keyboard.press("Escape");
    await expect(popup).toBeHidden();
    await expect(page.getByTestId("swt-cell-editor")).toHaveCount(0);
    await expect(cell(page, 1, 1)).toHaveText(/^A note that goes on and on/);
  });

  test("a formula's help on top whole; Esc closes the names it offers alone, the cell still edited, then the help and the editing, nothing written", FRUIT, async ({ page }) => {
    await expect(bodyRows(page)).toHaveCount(3);
    const before = await markdown(page);
    await editCell(page, cell(page, 1, 2));
    await page.keyboard.type("=SU");
    const hint = page.getByTestId("swt-formula-hint");
    await expect(hint.getByTestId("swt-formula-choice").first()).toHaveText(/^SUBSTITUTE/);
    // (It takes no pointer but for its names and fx: read as one that takes it)
    expect(await onTopAt(hint, 3, { pointerless: true })).toEqual(ON_TOP);
    await page.keyboard.press("Escape");
    await expect(hint.getByTestId("swt-formula-choices")).toHaveCount(0);
    await expect(hint).toBeVisible();
    await expect(page.getByTestId("swt-cell-editor")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(hint).toBeHidden();
    await expect(page.getByTestId("swt-cell-editor")).toHaveCount(0);
    expect(await markdown(page)).toBe(before);
  });

  test("the fill's tip by the pointer while the fill handle is dragged on top whole; Esc ends the drag, the tip gone", FRUIT, async ({ page }) => {
    await expect(bodyRows(page)).toHaveCount(3);
    const before = await markdown(page);
    await press(page, cell(page, 1, 1));
    await drag(page, page.getByTestId("swt-fill-handle"), cell(page, 3, 1), { release: false });
    const tip = page.getByTestId("swt-fill-tip");
    await expect(tip).toBeVisible();
    // (It takes no pointer: read as one that takes it)
    expect(await onTopAt(tip, 3, { pointerless: true })).toEqual(ON_TOP);
    await page.keyboard.press("Escape");
    // (Before the button is let go, which would end the drag too)
    await expect(tip).toBeHidden();
    await expect(page.getByTestId("swt-fill-edge")).toHaveCount(0);
    await page.mouse.up();
    // (Nothing filled: a fill let go would write Qty into the rows under)
    expect(await markdown(page)).toBe(before);
  });

  test("the settings on top whole; Esc closes them", FRUIT, async ({ page }) => {
    await expect(bodyRows(page)).toHaveCount(3);
    await barAction(page, "Silverware Table settings…");
    const settings = page.getByRole("dialog", { name: "Silverware Table settings" });
    await expect(settings).toBeVisible();
    expect(await onTopAt(settings)).toEqual(ON_TOP);
    await page.keyboard.press("Escape");
    await expect(settings).toHaveCount(0);
    await expect(table(page)).toBeVisible();
  });
});
