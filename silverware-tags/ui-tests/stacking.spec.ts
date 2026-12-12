// What Silverware Tags lays over the page (docs/silverware-core-work.md, step S, item 3): the tags' manager, and (step
// 6's first task) its settings, on top whole (what the document has at its middle and corners, not visibility alone),
// Esc closing each.
import { command, expect, ON_TOP, onTopAt, openManager, test } from "./helpers.ts";

test("the manager on top whole; Esc closes it", async ({ page }) => {
  // (The manager's window is the dialog itself)
  const window = await openManager(page, "todo");
  await expect(window).toHaveAttribute("role", "dialog");
  expect(await onTopAt(window)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Tags", exact: true })).toHaveCount(0);
});

test("the settings on top whole; Esc closes them", async ({ page }) => {
  await command(page, "Silverware Tags: Settings");
  const settings = page.getByTestId("swg-settings");
  await expect(settings.getByTestId("swg-settings-save")).toBeDisabled();
  expect(await onTopAt(settings)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(settings).toHaveCount(0);
});
