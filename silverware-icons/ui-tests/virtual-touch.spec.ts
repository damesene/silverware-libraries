// The picker's list drawn in view alone, by a finger (docs/archive/silverware-icons-picker-speed.md): the list swiped to its
// end, its last rows drawn there; an icon tapped there picked, and first among those used last as it opens again.
import { swipe } from "../../scripts/ui-test-helpers.ts";
import { expect, picker, rowsCoverView, shownValues, test } from "./helpers.ts";

test.describe("The picker's list drawn in view, by touch @playground", () => {
  test("swiped to its end: its last icons drawn; one tapped there picked, Used last first as the picker opens again", async ({ page }) => {
    const all = await shownValues(page);
    const list = picker(page).getByRole("listbox");
    const box = (await list.boundingBox())!;
    const atEnd = () => list.evaluate((element) => element.scrollTop + element.clientHeight >= element.scrollHeight - 1);
    // Swiped up by a finger, the list's height less a little each time, until its end (as many swipes as its height
    // takes, and as many again at most)
    const swipes = 2 * Math.ceil((await list.evaluate((element) => element.scrollHeight)) / (box.height - 40));
    const x = box.x + box.width / 2;
    for (let n = 0; n < swipes && !(await atEnd()); n++) await swipe(page, x, box.y + box.height - 10, x, box.y + 30);
    expect(await atEnd()).toBe(true);
    const last = picker(page).locator(`[role="option"][data-swi-value="${all.at(-1)}"]`);
    await expect(last).toBeVisible();
    await last.tap();
    await expect(page.locator("#value")).toContainText(all.at(-1)!);
    // Opened again (the playground opens it anew as its box is told of a change)
    await page.locator("#emoji-only").dispatchEvent("change");
    await expect(picker(page).getByTestId("swi-section").first()).toHaveText("Used last");
    expect((await shownValues(page))[0]).toBe(all.at(-1));
  });
});

test.describe("A set switched by a finger, on a phone's tall list @playground", () => {
  test("Icons and Emoji tapped in turn, nothing else done: every row in the list's view drawn each time", async ({ page }) => {
    // (A tall panel's list, as a phone's sheet gives it: taller than the style page's 280 px)
    await picker(page)
      .getByRole("listbox")
      .evaluate((list) => (list.style.maxHeight = "560px"));
    await expect.poll(() => rowsCoverView(page)).toMatchObject({ covered: true });
    // (The first switch loads Emoji's data over the network, across frames; the case is the switches after it, from memory)
    for (const [name, first] of [
      ["emoji", "Smileys & emotion"],
      ["lucide", "Icons"],
      ["emoji", "Smileys & emotion"],
      ["lucide", "Icons"],
    ] as const) {
      await picker(page).locator(`[role="tab"][data-swi-set="${name}"]`).tap();
      await expect(picker(page).getByTestId("swi-section").first()).toHaveText(first);
      await expect.poll(() => rowsCoverView(page), { message: `${name}: the rows drawn reach the view's bottom` }).toMatchObject({ covered: true });
    }
  });
});
