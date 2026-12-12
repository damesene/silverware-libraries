// The emoji module's picker: Silverware Icons' (its emoji alone), opened from the list of every action, the emoji loaded
// from its set's file beside its bundle
import { bar, barButton, expect, popup, select, test, text } from "./helpers.ts";

test.describe("The emoji picker", () => {
  test("opened from the list of every action: typed, found by its name; Enter writes it over the selection, the picker gone", async ({ page }) => {
    await select(page, "some text");
    await barButton(page, "actions.more").click();
    // Not the emoji themselves in the list: the picker
    await popup(page).getByRole("combobox", { name: "Search actions" }).fill("thumbs");
    await expect(popup(page).getByRole("option")).toHaveCount(0);
    await popup(page).getByRole("combobox", { name: "Search actions" }).fill("emoji");
    await page.keyboard.press("Enter");
    const panel = page.getByTestId("swb-panel").filter({ visible: true });
    await expect(panel.getByRole("listbox").getByRole("option").first()).toBeVisible();
    await expect(panel.getByTestId("swi-field")).toBeFocused();
    // Under the toolbar, which stays
    await expect(bar(page)).toBeVisible();
    await page.keyboard.type("thumb");
    await expect(panel.getByRole("listbox").getByRole("option").first()).toHaveText("👍");
    await expect(panel.getByTestId("swi-name")).toHaveText("thumbs up");
    await page.keyboard.press("Enter");
    await expect(panel).toHaveCount(0);
    await expect.poll(() => text(page)).toContain("Select 👍 in this page");
  });

  test("… while it is open: the popup in its place, the picker gone", async ({ page }) => {
    await select(page, "some text");
    await barButton(page, "actions.more").click();
    await popup(page).getByRole("combobox", { name: "Search actions" }).fill("emoji");
    await page.keyboard.press("Enter");
    const panel = page.getByTestId("swb-panel").filter({ visible: true });
    await expect(panel.getByRole("listbox").getByRole("option").first()).toBeVisible();
    await barButton(page, "actions.more").click();
    await expect(popup(page)).toBeVisible();
    await expect(panel).toHaveCount(0);
    await expect(popup(page).getByRole("combobox", { name: "Search actions" })).toBeFocused();
  });

  test("its groups over the search filter it: one group's emoji alone, All again every group", async ({ page }) => {
    await select(page, "some text");
    await barButton(page, "actions.more").click();
    await popup(page).getByRole("combobox", { name: "Search actions" }).fill("emoji");
    await page.keyboard.press("Enter");
    const panel = page.getByTestId("swb-panel").filter({ visible: true });
    const tabs = panel.getByRole("radiogroup", { name: "Groups" }).getByRole("radio");
    await expect(tabs.first()).toHaveText("All");
    await expect(tabs.first()).toHaveAttribute("aria-checked", "true");
    // Over the search
    expect((await tabs.first().boundingBox())!.y).toBeLessThan((await panel.getByTestId("swi-field").boundingBox())!.y);
    await panel.getByRole("radio", { name: "Food & drink", exact: true }).click();
    await expect(panel.getByTestId("swi-section")).toHaveText(["Food & drink"]);
    await expect(panel.getByTestId("swi-field")).toBeFocused();
    await tabs.first().click();
    // Every group again, from the first (the list drawn in view alone: its first rows)
    await expect(panel.getByTestId("swi-section").first()).toHaveText("Smileys & emotion");
  });

  test("Esc closes it, nothing written", async ({ page }) => {
    await select(page, "some text");
    const before = await text(page);
    await barButton(page, "actions.more").click();
    await popup(page).getByRole("combobox", { name: "Search actions" }).fill("emoji");
    await page.keyboard.press("Enter");
    const panel = page.getByTestId("swb-panel").filter({ visible: true });
    await expect(panel.getByRole("listbox").getByRole("option").first()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await expect(bar(page)).toBeVisible();
    expect(await text(page)).toBe(before);
  });
});
