// What Silverware Toolbar lays over the page (docs/silverware-core-work.md, step S, item 3): its bar by a selection,
// Turn into's list, the popup of every action, an action's panel, and (step 6's first task) the settings, each on top
// whole (what the document has at its middle and corners, not visibility alone), Esc closing the top one alone. Over
// other plugins' surfaces: cross-plugin/ui-tests/stacking.
import { bar, barButton, expect, ON_TOP, onTopAt, popup, select, selected, test } from "./helpers.ts";

test("its bar and the popup of every action, each on top whole; Esc closes the popup alone, the bar kept", async ({ page }) => {
  await select(page, "Plain paragraph one.\nPlain paragraph two");
  await expect(bar(page)).toBeVisible();
  expect(await onTopAt(bar(page))).toEqual(ON_TOP);
  await barButton(page, "actions.more").click();
  await expect(popup(page)).toBeVisible();
  expect(await onTopAt(popup(page))).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(popup(page)).toHaveCount(0);
  // (The selection kept: the bar stays by it, not shown a moment before a late hide)
  await expect.poll(() => selected(page)).toBe("Plain paragraph one.\nPlain paragraph two");
  await expect(bar(page)).toBeVisible();
});

test("an action's panel (the emoji picker) on top whole; Esc closes it alone, the selection and the bar kept", async ({ page }) => {
  await select(page, "some text");
  await barButton(page, "actions.more").click();
  await popup(page).getByRole("combobox", { name: "Search actions" }).fill("emoji");
  await page.keyboard.press("Enter");
  const panel = page.getByTestId("swb-panel").filter({ visible: true });
  await expect(panel.getByTestId("swi-field")).toBeFocused();
  expect(await onTopAt(panel)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect.poll(() => selected(page)).toBe("some text");
  await expect(bar(page)).toBeVisible();
});

test("Turn into's list on top whole; Esc closes it alone, the bar and the selection kept", async ({ page }) => {
  await select(page, "Plain paragraph one.\nPlain paragraph two");
  await barButton(page, "actions.turnInto").click();
  const list = page.getByTestId("swb-menu");
  await expect(list).toBeVisible();
  expect(await onTopAt(list)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  // (The state settled, not one read: the selection still held, then the bar by it)
  await expect.poll(() => selected(page)).toBe("Plain paragraph one.\nPlain paragraph two");
  await expect(bar(page)).toBeVisible();
});

test("one menu open: the popup of every action shown by its key closes Turn into's list, the list opened closes the popup; a press beside closes it", async ({ page }) => {
  await select(page, "Plain paragraph one.\nPlain paragraph two");
  const list = page.getByTestId("swb-menu");
  await barButton(page, "actions.turnInto").click();
  await expect(list).toBeVisible();
  // (The focus kept in the text: the key is the editor's command)
  await page.keyboard.press("Control+Shift+Q");
  await expect(popup(page)).toBeVisible();
  await expect(list).toHaveCount(0);
  await expect(popup(page).getByRole("combobox", { name: "Search actions" })).toBeFocused();
  // Turn into pressed while the popup is open: its list alone, the focus back in the text
  await barButton(page, "actions.turnInto").click();
  await expect(list).toBeVisible();
  await expect(popup(page)).toHaveCount(0);
  await expect(page.locator(".cm-content")).toBeFocused();
  // A press beside the list, in the page's text: the list gone
  await page.locator(".cm-line", { hasText: "some text" }).click();
  await expect(list).toHaveCount(0);
});

test("Esc with the bar shown by a selection in the page's text hides it, the Esc going on to the editor (its own keymaps': Vim's)", async ({ page }) => {
  await select(page, "Plain paragraph one.\nPlain paragraph two");
  await expect(bar(page)).toBeVisible();
  // (What reaches the editor's content: its keymap hears it there)
  await page.locator(".cm-content").evaluate((content) => {
    const w = window as unknown as { swTestEscapes: number };
    w.swTestEscapes = 0;
    content.addEventListener("keydown", (event) => void ((event as KeyboardEvent).key === "Escape" && w.swTestEscapes++));
  });
  await page.keyboard.press("Escape");
  await expect(bar(page)).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { swTestEscapes: number }).swTestEscapes)).toBe(1);
  await expect(page.locator(".cm-content")).toBeFocused();
});

test("the settings on top whole; Esc closes them, the selection kept", async ({ page }) => {
  await select(page, "some text");
  await barButton(page, "actions.more").click();
  await popup(page).getByRole("combobox", { name: "Search actions" }).fill("settings");
  await popup(page).locator('[data-testid="swb-popup-tool"][data-swb-action="actions.settings"]').click();
  const settings = page.getByRole("dialog", { name: "Silverware Toolbar settings" });
  await expect(settings.locator('[role="tab"][aria-selected="true"]')).toBeVisible();
  expect(await onTopAt(settings)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(settings).toHaveCount(0);
  await expect.poll(() => selected(page)).toBe("some text");
});
