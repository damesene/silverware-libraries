// Silverware Icons: the picker (its sets as tabs, a set's groups, the search, the keys, those used last) and an icon
// drawn as the plugins draw it; against SilverBullet, its API taken through Silverware Core's services
import { expect, icons, onSilverBullet, picker, shownValues, takeIcons, test } from "./helpers.ts";

test.describe("The picker @playground", () => {
  test("Lucide's icons in one grid, its 43 categories a dropdown; one picked drawn in the text's color, as the plugins draw it", async ({ page }) => {
    const tabs = picker(page).getByRole("tab");
    await expect(tabs).toHaveText(["Icons", "Emoji"]);
    await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
    expect((await shownValues(page)).length).toBeGreaterThan(2000);
    const select = picker(page).getByRole("combobox", { name: "Group" });
    await expect(select.locator("option")).toHaveCount(44);
    await select.selectOption({ label: "Arrows" });
    await expect(picker(page).getByTestId("swi-section")).toHaveText("Arrows");
    expect(await shownValues(page)).toContain("lucide:arrow-up");
    await picker(page).locator('[data-swi-value="lucide:arrow-up"]').click();
    await expect(page.locator("#value")).toHaveText("lucide:arrow-up (Arrow up)");
    // In a button that is on: the accent's color, the icon's lines in it
    const on = page.locator(".sample.button.on svg");
    const color = await page.locator(".sample.button.on").evaluate((b) => getComputedStyle(b).color);
    expect(await on.evaluate((svg) => getComputedStyle(svg).stroke)).toBe(color);
  });

  test("the search by name and keyword, ↓ and arrows into the icons, Enter picks; used last first after", async ({ page }) => {
    const field = picker(page).getByRole("textbox");
    await expect(field).toBeFocused();
    await field.fill("building");
    expect(await shownValues(page)).toContain("lucide:house");
    await field.fill("house");
    // (↓ a row down, → the next: the one marked current is picked)
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowRight");
    const current = picker(page).getByRole("listbox").getByRole("option", { selected: true });
    const second = (await current.getAttribute("data-swi-value"))!;
    expect(second).not.toBe((await shownValues(page))[0]);
    await page.keyboard.press("Enter");
    await expect(page.locator("#value")).toContainText(second);
    await field.fill("");
    await expect(picker(page).getByTestId("swi-section").first()).toHaveText("Used last");
    expect((await shownValues(page))[0]).toBe(second);
  });

  test("emoji: their groups a row of their icons over the search, the tab used last open again; emoji only, no tabs", async ({ page }) => {
    await picker(page).locator('[role="tab"][data-swi-set="emoji"]').click();
    const groups = picker(page).getByRole("radio");
    await expect(groups).toHaveCount(10);
    await expect(picker(page).getByRole("combobox", { name: "Group" })).toHaveCount(0);
    await groups.nth(5).click();
    await expect(picker(page).getByTestId("swi-section")).toHaveText("Travel & places");
    // By the keys: the group checked the one stop of Tab, the arrows another (round)
    await expect(groups.nth(5)).toHaveAttribute("tabindex", "0");
    await expect(groups.nth(4)).toHaveAttribute("tabindex", "-1");
    await groups.nth(5).focus();
    await page.keyboard.press("ArrowLeft");
    await expect(groups.nth(4)).toBeFocused();
    await expect(groups.nth(4)).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("ArrowRight");
    await expect(groups.nth(5)).toHaveAttribute("aria-checked", "true");
    await expect(picker(page).getByTestId("swi-section")).toHaveText("Travel & places");
    await groups.nth(0).focus();
    await page.keyboard.press("ArrowLeft");
    await expect(groups.nth(9)).toBeFocused();
    await groups.nth(5).click();
    await picker(page).getByRole("listbox").getByRole("option").first().click();
    await expect(page.locator("#value")).not.toContainText(":");
    await page.reload();
    await expect(picker(page).getByRole("tab", { selected: true })).toHaveText("Emoji");
    await page.locator("#emoji-only").check();
    await expect(picker(page).getByRole("tab")).toHaveCount(0);
    await expect(picker(page).getByRole("radio")).toHaveCount(10);
  });
});

test.describe("The API in SilverBullet", () => {
  test("taken through Silverware Core's services, as an extension takes it: an icon's label, a set's icon drawn once its set is in", async ({ page, open }) => {
    test.skip(!onSilverBullet, "the services are SilverBullet's core's");
    await takeIcons();
    await open("# Icons\n");
    await expect.poll(() => icons(page, "text", "lucide:house")).toBe("House");
    await expect.poll(() => icons(page, "markup", "lucide:home", "x")).toContain('data-swi-state="drawn"');
  });
});
