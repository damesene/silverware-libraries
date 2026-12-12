// The picker's list drawn in view alone (docs/archive/silverware-icons-picker-speed.md): a set's thousands of icons listed, a
// few rows of them drawn; the keys across rows out of view, the mouse, the search, a set switched and those used last
// as before.
import type { Locator, Page } from "@playwright/test";
import { expect, picker, rowsCoverView, shownValues, test } from "./helpers.ts";

const list = (page: Page) => picker(page).getByRole("listbox");

/** Whether an element lies wholly within the list's box as seen */
async function inList(page: Page, element: Locator): Promise<boolean> {
  const box = (await list(page).boundingBox())!;
  const at = (await element.boundingBox())!;
  return at.y >= box.y - 1 && at.y + at.height <= box.y + box.height + 1;
}

/** The list scrolled to `top` (px), its rows there drawn as it tells its scroll */
async function scrollList(page: Page, top: number | "end"): Promise<void> {
  await list(page).evaluate(async (element, top) => {
    const to = top === "end" ? element.scrollHeight - element.clientHeight : top;
    if (Math.abs(element.scrollTop - to) < 1) return;
    const scrolled = new Promise((done) => element.addEventListener("scroll", done, { once: true }));
    element.scrollTop = to;
    await scrolled;
  }, top);
}

test.describe("The picker's list drawn in view @playground", () => {
  test("Lucide's icons all listed, a few rows of them drawn; ↓ past those in view: the current one scrolled into view, the field naming it", async ({ page }) => {
    const all = await shownValues(page);
    expect(all.length).toBeGreaterThan(2000);
    const drawn = await picker(page).getByRole("listbox").getByRole("option").count();
    expect(drawn).toBeGreaterThan(0);
    expect(drawn).toBeLessThan(400);
    const field = picker(page).getByRole("textbox");
    await expect(field).toBeFocused();
    // (As many a row as its first row holds: ↓ goes a row down)
    const perRow = await picker(page)
      .getByTestId("swi-grid")
      .first()
      .evaluate((grid) => grid.children.length);
    for (let n = 0; n < 30; n++) await page.keyboard.press("ArrowDown");
    const current = picker(page).getByRole("listbox").getByRole("option", { selected: true });
    await expect(current).toHaveAttribute("data-swi-value", all[30 * perRow]!);
    expect(await inList(page, current)).toBe(true);
    await expect(field).toHaveAttribute("aria-activedescendant", (await current.getAttribute("id"))!);
    await expect(picker(page).getByTestId("swi-name")).toHaveText((await current.getAttribute("title"))!);
    // Back up past the top of the view: the first row's icon current, in view again
    for (let n = 0; n < 30; n++) await page.keyboard.press("ArrowUp");
    await expect(current).toHaveAttribute("data-swi-value", all[0]!);
    expect(await inList(page, current)).toBe(true);
    await page.keyboard.press("Enter");
    await expect(page.locator("#value")).toContainText(all[0]!);
  });

  test("the panel narrowed: fewer icons a row, the current one still in view and named, the last icon still listed last", async ({ page }) => {
    const all = await shownValues(page);
    const field = picker(page).getByRole("textbox");
    for (let n = 0; n < 40; n++) await page.keyboard.press("ArrowDown");
    const current = picker(page).getByRole("listbox").getByRole("option", { selected: true });
    const value = (await current.getAttribute("data-swi-value"))!;
    const perRow = () =>
      picker(page)
        .getByTestId("swi-grid")
        .first()
        .evaluate((grid) => grid.children.length);
    const before = await perRow();
    await page.locator("#picker").evaluate((panel) => (panel.style.width = "220px"));
    await expect.poll(perRow).toBeLessThan(before);
    await expect(current).toHaveAttribute("data-swi-value", value);
    expect(await inList(page, current)).toBe(true);
    await expect(field).toHaveAttribute("aria-activedescendant", (await current.getAttribute("id"))!);
    expect(await shownValues(page)).toEqual(all);
  });

  test("the mouse: the list scrolled to its end, its last icon drawn there; pointed at, named; clicked, picked", async ({ page }) => {
    const all = await shownValues(page);
    await scrollList(page, "end");
    const last = picker(page).locator(`[role="option"][data-swi-value="${all.at(-1)}"]`);
    await expect(last).toBeVisible();
    expect(await inList(page, last)).toBe(true);
    await last.hover();
    await expect(last).toHaveAttribute("aria-selected", "true");
    await expect(picker(page).getByTestId("swi-name")).toHaveText((await last.getAttribute("title"))!);
    // (The current one drawn by the pointer: the list does not move under it)
    const scrolled = await list(page).evaluate((element) => element.scrollTop);
    await last.click();
    await expect(page.locator("#value")).toContainText(all.at(-1)!);
    expect(await list(page).evaluate((element) => element.scrollTop)).toBe(scrolled);
  });

  test("the search: what it finds listed from the top, its first current; Enter picks the current one even scrolled out of view", async ({ page }) => {
    await scrollList(page, "end");
    const field = picker(page).getByRole("textbox");
    await field.fill("a");
    await expect(picker(page).getByTestId("swi-section").first()).toHaveText("Found");
    expect(await list(page).evaluate((element) => element.scrollTop)).toBe(0);
    const found = await shownValues(page);
    expect(found.length).toBeGreaterThan(500);
    const current = picker(page).getByRole("listbox").getByRole("option", { selected: true });
    await expect(current).toHaveAttribute("data-swi-value", found[0]!);
    await page.keyboard.press("ArrowDown");
    const value = (await current.getAttribute("data-swi-value"))!;
    // Scrolled away by the wheel: the current one no longer drawn, Enter picks it all the same
    await scrollList(page, "end");
    await expect(current).toHaveCount(0);
    await page.keyboard.press("Enter");
    await expect(page.locator("#value")).toContainText(value);
  });

  test("a set switched: emoji listed by their groups from the first, the last emoji drawn at the end; back, Lucide's from the top", async ({ page }) => {
    await scrollList(page, "end");
    await picker(page).locator('[role="tab"][data-swi-set="emoji"]').click();
    await expect(picker(page).getByTestId("swi-section").first()).toHaveText("Smileys & emotion");
    expect(await list(page).evaluate((element) => element.scrollTop)).toBe(0);
    const emoji = await shownValues(page);
    expect(emoji.length).toBeGreaterThan(1500);
    await scrollList(page, "end");
    await expect(picker(page).locator(`[role="option"][data-swi-value="${emoji.at(-1)}"]`)).toBeVisible();
    await picker(page).locator('[role="tab"][data-swi-set="lucide"]').click();
    await expect(picker(page).getByRole("listbox").getByRole("option").first()).toHaveAttribute("aria-selected", "true");
    expect(await list(page).evaluate((element) => element.scrollTop)).toBe(0);
  });

  test("a set switched and back, nothing else done: every row in the list's view drawn each time", async ({ page }) => {
    // (Each set's data loaded once, then from memory: the set drawn in the same task as its tab pressed. The first switch
    // loads Emoji's over the network, across frames, which the list's observer followed even before: the case is the
    // switches after it)
    for (const [name, first] of [
      ["emoji", "Smileys & emotion"],
      ["lucide", "Icons"],
      ["emoji", "Smileys & emotion"],
      ["lucide", "Icons"],
    ] as const) {
      await picker(page).locator(`[role="tab"][data-swi-set="${name}"]`).click();
      await expect(picker(page).getByTestId("swi-section").first()).toHaveText(first);
      await expect.poll(() => rowsCoverView(page), { message: `${name}: the rows drawn reach the view's bottom` }).toMatchObject({ covered: true });
    }
  });

  test("a search found nothing and was cleared within one frame: every row in the list's view drawn", async ({ page }) => {
    await expect.poll(() => rowsCoverView(page)).toMatchObject({ covered: true });
    // (Two keys' input in one task: the list's box low and tall again before the next frame)
    await picker(page)
      .getByRole("textbox")
      .evaluate(async (field: HTMLInputElement) => {
        field.value = "zzzzzz";
        field.dispatchEvent(new Event("input", { bubbles: true }));
        // (Nothing found, drawn by the microtasks after the input, within the same task: else the list's box never went
        // low and the test would prove nothing)
        const none = () => field.closest('[data-testid="swi-picker"]')!.querySelector('[data-testid="swi-none"]');
        for (let turn = 0; turn < 20 && !none(); turn++) await Promise.resolve();
        if (!none()) throw new Error("the search found something");
        field.value = "";
        field.dispatchEvent(new Event("input", { bubbles: true }));
      });
    await expect(picker(page).getByTestId("swi-section").first()).toHaveText("Icons");
    await expect.poll(() => rowsCoverView(page)).toMatchObject({ covered: true });
  });

  test("an icon far down picked by the mouse: Used last first as the picker opens again, the set's own after it", async ({ page }) => {
    const all = await shownValues(page);
    await scrollList(page, "end");
    await picker(page).locator(`[role="option"][data-swi-value="${all.at(-2)}"]`).click();
    await expect(page.locator("#value")).toContainText(all.at(-2)!);
    // Opened again (the playground opens it anew as its box is told of a change)
    await page.locator("#emoji-only").dispatchEvent("change");
    await expect(picker(page).getByTestId("swi-section").first()).toHaveText("Used last");
    const again = await shownValues(page);
    expect(again[0]).toBe(all.at(-2));
    expect(again.slice(1)).toEqual(all);
  });
});
