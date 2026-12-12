// The picker's states (docs/silverware-core-work.md, step S, item 4, left for step 6 and recorded against today's code
// before the picker moves onto the core's overlays): nothing found, a group with a search, a tab switched.
import { expect, picker, shownValues, test } from "./helpers.ts";

test.describe("The picker's states @playground", () => {
  test("nothing found: a line saying so, no icon current, no name; Enter picks nothing; a search finding again shows its icons", async ({ page }) => {
    const field = picker(page).getByRole("textbox");
    await expect(field).toBeFocused();
    const before = await page.locator("#value").textContent();
    await field.fill("qqxqqxqq");
    await expect(picker(page).getByRole("listbox")).toHaveText("Nothing found");
    await expect(picker(page).getByTestId("swi-none")).toHaveText("Nothing found");
    await expect(picker(page).getByRole("listbox").getByRole("option")).toHaveCount(0);
    await expect(picker(page).getByTestId("swi-section")).toHaveCount(0);
    await expect(picker(page).getByTestId("swi-name")).toHaveText("");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(page.locator("#value")).toHaveText(before ?? "");
    await field.fill("house");
    await expect(picker(page).getByTestId("swi-section")).toHaveText("Found");
    await expect(picker(page).getByRole("listbox").getByRole("option", { selected: true })).toHaveCount(1);
  });

  test("a group with a search: found in that group alone, the section saying so; the search emptied shows the group whole, still chosen", async ({ page }) => {
    const select = picker(page).getByRole("combobox", { name: "Group" });
    await select.selectOption({ label: "Arrows" });
    await expect(picker(page).getByTestId("swi-section")).toHaveText("Arrows");
    const arrows = new Set(await shownValues(page));
    const field = picker(page).getByRole("textbox");
    await field.fill("up");
    await expect(picker(page).getByTestId("swi-section")).toHaveText("Found in Arrows");
    const found = await shownValues(page);
    expect(found).toContain("lucide:arrow-up");
    expect(found.every((value) => arrows.has(value))).toBe(true);
    // (A name of another group alone: none of the group's)
    await field.fill("house");
    await expect(picker(page).getByTestId("swi-none")).toHaveText("Nothing found");
    await field.fill("");
    await expect(picker(page).getByTestId("swi-section")).toHaveText("Arrows");
    expect(await select.evaluate((one: HTMLSelectElement) => one.selectedOptions[0]?.text)).toBe("Arrows");
    expect(new Set(await shownValues(page))).toEqual(arrows);
  });

  test("a tab switched: its search emptied and named for the set, its groups all, its first icon current; the tab switched back the same, the focus in the search", async ({ page }) => {
    const field = picker(page).getByRole("textbox");
    const select = picker(page).getByRole("combobox", { name: "Group" });
    await select.selectOption({ label: "Arrows" });
    await field.fill("up");
    await expect(picker(page).getByTestId("swi-section")).toHaveText("Found in Arrows");
    await picker(page).locator('[role="tab"][data-swi-set="emoji"]').click();
    await expect(picker(page).getByRole("tab", { selected: true })).toHaveText("Emoji");
    await expect(field).toHaveValue("");
    await expect(field).toHaveAttribute("placeholder", "Search emoji");
    await expect(field).toBeFocused();
    // Emoji's groups a row, All chosen; Lucide's dropdown gone
    await expect(select).toHaveCount(0);
    await expect(picker(page).getByRole("radio")).toHaveCount(10);
    await expect(picker(page).getByRole("radio", { checked: true })).toHaveAttribute("aria-label", "All");
    await expect(picker(page).getByRole("listbox").getByRole("option").first()).toHaveAttribute("aria-selected", "true");
    await picker(page).locator('[role="tab"][data-swi-set="lucide"]').click();
    await expect(field).toHaveValue("");
    await expect(field).toHaveAttribute("placeholder", "Search icons");
    await expect(field).toBeFocused();
    await expect(select).toHaveValue("");
    await expect(picker(page).getByRole("radio")).toHaveCount(0);
    expect((await shownValues(page)).length).toBeGreaterThan(2000);
    await expect(picker(page).getByRole("listbox").getByRole("option").first()).toHaveAttribute("aria-selected", "true");
  });
});
