// The editor's font size (docs/archive/silverware-layout-font-size.md), in SilverBullet: the setting from the settings
// dialog, Font zoom by Ctrl + scroll and Ctrl+0, its label, this device's zoom kept across a reload and Reset.
import type { Page } from "@playwright/test";
import { boxOf, expect, LAYOUT_SETTINGS, reloadSpaceLua, runCommand, test } from "./helpers.ts";

const PAGE = "# Page\n\nSome text to zoom.\n";
// SilverBullet's theme's font size
const THEME = 18;

const fontSize = (page: Page) => page.evaluate(() => Math.round(parseFloat(getComputedStyle(document.querySelector("#sb-main .cm-editor")!).fontSize)));
const label = (page: Page) => page.getByTestId("swl-zoom-label");

/** Ctrl + a wheel's notches over the page's text (up: away, larger) */
async function zoom(page: Page, notches: number): Promise<void> {
  const text = await boxOf(page.locator(".cm-line", { hasText: "Some text to zoom." }));
  await page.mouse.move(text.x + 20, text.y + text.height / 2);
  await page.keyboard.down("Control");
  for (let i = 0; i < Math.abs(notches); i++) await page.mouse.wheel(0, notches > 0 ? -100 : 100);
  await page.keyboard.up("Control");
}

test("the label above a bar another plugin docks at the window's bottom (the room it takes, Silverware Core's page.room)", async ({ page, space }) => {
  await space.open({ Page: PAGE }, "Page");
  // A bar 80 px high docked at the bottom, as Silverware Toolbar tells its room
  await page.evaluate(() => document.documentElement.style.setProperty("--sw-room-bottom", "80px"));
  await zoom(page, 1);
  await expect(label(page)).toBeVisible();
  const box = await boxOf(label(page));
  const view = page.viewportSize()!;
  expect(box.y + box.height).toBeLessThanOrEqual(view.height - 80);
});

test("Ctrl + scroll over the page: a pixel a step, its label naming the size and the default; Ctrl+0 the default again", async ({ page, space }) => {
  await space.open({ Page: PAGE }, "Page");
  await runCommand(page, LAYOUT_SETTINGS);
  await page.keyboard.press("Escape");
  expect(await fontSize(page)).toBe(THEME);
  await zoom(page, 2);
  await expect.poll(() => fontSize(page)).toBe(THEME + 2);
  await expect(label(page)).toHaveText(`Font size ${THEME + 2} px`);
  await zoom(page, -2);
  await expect.poll(() => fontSize(page)).toBe(THEME);
  await expect(label(page)).toHaveText(`Font size ${THEME} px · default`);
  // Gone a moment after the last step
  await expect(label(page)).toBeHidden({ timeout: 3000 });
  await zoom(page, 3);
  await expect.poll(() => fontSize(page)).toBe(THEME + 3);
  await page.locator(".cm-line", { hasText: "Some text to zoom." }).click();
  await page.keyboard.press("Control+0");
  await expect.poll(() => fontSize(page)).toBe(THEME);
  await expect(label(page)).toHaveText(`Font size ${THEME} px · default`);
  // The text as it was: Ctrl+0 typed nothing
  await expect(page.locator(".cm-line", { hasText: "Some text to zoom." })).toHaveText("Some text to zoom.");
});

test("after System: Reload a notch still a pixel, Ctrl+0 the default (no listener twice); this device's zoom kept", async ({ page, space }) => {
  await space.open({ Page: PAGE }, "Page");
  await runCommand(page, LAYOUT_SETTINGS);
  await expect(page.getByTestId("swl-dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("swl-dialog")).toHaveCount(0);
  await zoom(page, 1);
  await expect.poll(() => fontSize(page)).toBe(THEME + 1);
  await reloadSpaceLua(page);
  // (Started again: its dialog shown by its command and closed, nothing left over the editor)
  await runCommand(page, LAYOUT_SETTINGS);
  await expect(page.getByTestId("swl-dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("swl-dialog")).toHaveCount(0);
  await expect.poll(() => fontSize(page)).toBe(THEME + 1);
  await zoom(page, 1);
  await expect(label(page)).toHaveText(`Font size ${THEME + 2} px`);
  // (Settled: the label gone after the last step, the size one pixel more, not two)
  await expect(label(page)).toBeHidden({ timeout: 3000 });
  expect(await fontSize(page)).toBe(THEME + 2);
  await page.locator(".cm-line", { hasText: "Some text to zoom." }).click();
  await page.keyboard.press("Control+0");
  await expect.poll(() => fontSize(page)).toBe(THEME);
  await expect(page.locator(".cm-line", { hasText: "Some text to zoom." })).toHaveText("Some text to zoom.");
});

test("this device's zoom kept across a reload, shown in the dialog, taken off by Reset", async ({ page, space }) => {
  await space.open({ Page: PAGE }, "Page");
  await runCommand(page, LAYOUT_SETTINGS);
  await page.keyboard.press("Escape");
  await zoom(page, 2);
  await expect.poll(() => fontSize(page)).toBe(THEME + 2);
  await page.reload();
  await runCommand(page, LAYOUT_SETTINGS);
  await expect.poll(() => fontSize(page)).toBe(THEME + 2);
  const dialog = page.getByTestId("swl-dialog");
  await dialog.getByRole("tab", { name: "Font" }).click();
  await expect(dialog.getByRole("spinbutton", { name: "This device's font size in px" })).toHaveValue(`${THEME + 2}`);
  await dialog.getByRole("button", { name: "Use the size of all pages" }).click();
  await expect.poll(() => fontSize(page)).toBe(THEME);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  expect(await fontSize(page)).toBe(THEME);
  expect(await page.evaluate(() => localStorage.getItem("silverware.layout.fontZoom"))).toBeNull();
});

test("this device's zoom set by its slider in the dialog (as on a phone, which has no Ctrl + scroll); a slider held, the dialog all but gone, the slider alone shown", async ({ page, space }) => {
  await space.open({ Page: PAGE }, "Page");
  await runCommand(page, LAYOUT_SETTINGS);
  const dialog = page.getByTestId("swl-dialog");
  await dialog.getByRole("tab", { name: "Font" }).click();
  const value = dialog.getByRole("spinbutton", { name: "This device's font size in px" });
  // The size of all pages followed: the field empty, that size its placeholder
  await expect(value).toHaveValue("");
  await expect(value).toHaveAttribute("placeholder", `${THEME}`);
  const slider = dialog.getByRole("slider", { name: "This device's font size", exact: true });
  // Pressed: the dialog clear but for the slider held
  const box = await boxOf(slider);
  await page.mouse.move(box.x + 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(dialog).toHaveCSS("visibility", "hidden");
  expect(await dialog.evaluate((d) => getComputedStyle(d).visibility)).toBe("hidden");
  expect(await slider.evaluate((s) => getComputedStyle(s).visibility)).toBe("visible");
  await page.mouse.up();
  await expect(dialog).toHaveCSS("visibility", "visible");
  // Moved to 24: shown at once, kept for this device on Save
  await slider.evaluate((s: HTMLInputElement) => {
    s.value = "24";
    s.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await expect(value).toHaveValue("24");
  await expect.poll(() => fontSize(page)).toBe(24);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem("silverware.layout.fontZoom"))).toBe("24");
  expect(await space.config()).not.toContain("fontSize");
});

test("with the settings dialog open, Ctrl + scroll over the page zooms as its This device row: shown at once, kept on Save", async ({ page, space }) => {
  await space.open({ Page: PAGE }, "Page");
  await runCommand(page, LAYOUT_SETTINGS);
  const dialog = page.getByTestId("swl-dialog");
  await dialog.getByRole("tab", { name: "Font" }).click();
  await zoom(page, 2);
  await expect.poll(() => fontSize(page)).toBe(THEME + 2);
  await expect(dialog.getByRole("spinbutton", { name: "This device's font size in px" })).toHaveValue(`${THEME + 2}`);
  await expect(label(page)).toHaveText(`Font size ${THEME + 2} px`);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem("silverware.layout.fontZoom"))).toBe(`${THEME + 2}`);
  expect(await fontSize(page)).toBe(THEME + 2);
});

test("the font size for every page set in the dialog, shown at once, saved into Library/Config; the zoom's default then", async ({ page, space }) => {
  await space.open({ Page: PAGE }, "Page");
  await runCommand(page, LAYOUT_SETTINGS);
  const dialog = page.getByTestId("swl-dialog");
  await dialog.getByRole("tab", { name: "Font" }).click();
  const row = dialog.getByTestId("swl-dialog-font-row");
  await expect(row.getByTestId("swl-dialog-row-note")).not.toBeEmpty();
  await expect(row.getByTestId("swl-dialog-row-note")).toHaveText("Uses your theme's size");
  await row.getByTestId("swl-dialog-amount").fill("22");
  await expect(row.getByTestId("swl-dialog-row-note")).toBeEmpty();
  await expect.poll(() => fontSize(page)).toBe(22);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await space.config()) ?? "").toContain('config.set("silverware.layout.fontSize", "22px")');
  expect(await fontSize(page)).toBe(22);
  // A step up and back: 22 the default
  await zoom(page, 1);
  await expect.poll(() => fontSize(page)).toBe(23);
  await zoom(page, -1);
  await expect(label(page)).toHaveText("Font size 22 px · default");
});

test("Font zoom off: Ctrl + scroll leaves the font, and the browser's zoom, alone", async ({ page, space }) => {
  await space.open({ Page: PAGE }, "Page");
  await runCommand(page, LAYOUT_SETTINGS);
  const dialog = page.getByTestId("swl-dialog");
  await dialog.getByRole("tab", { name: "Font" }).click();
  await dialog.getByRole("checkbox", { name: "Ctrl + scroll zooms the text" }).uncheck();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await space.config()) ?? "").toContain('config.set("silverware.layout.fontZoom.enabled", false)');
  await page.evaluate(() => {
    (window as unknown as { held: boolean[] }).held = [];
    document.addEventListener("wheel", (e) => (window as unknown as { held: boolean[] }).held.push(e.defaultPrevented), { passive: true });
  });
  await zoom(page, 2);
  await page.waitForTimeout(200);
  expect(await fontSize(page)).toBe(THEME);
  await expect(label(page)).toBeHidden();
  expect(await page.evaluate(() => (window as unknown as { held: boolean[] }).held)).toEqual([false, false]);
});

test("a task's box grows with the font, as SilverBullet draws it at its own size", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n- [ ] Some text to zoom.\n" }, "Page");
  await runCommand(page, LAYOUT_SETTINGS);
  // (Open before Esc, gone after: an Esc the dialog had no focus for yet goes to the editor, the dialog left over the page)
  await expect(page.getByTestId("swl-dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("swl-dialog")).toBeHidden();
  // (SilverBullet draws a task's box anew with any change of its editor: the one there now, none for a moment polled again)
  const checkbox = page.locator("#sb-main .cm-editor input[type=checkbox]");
  const box = async () => (await checkbox.boundingBox())?.width ?? Number.NaN;
  const theme = (await boxOf(checkbox)).width;
  // A step up: the box in proportion to the font (as SilverBullet draws it at 18 px, a step larger)
  await zoom(page, 1);
  await expect.poll(() => fontSize(page)).toBe(THEME + 1);
  await expect.poll(async () => Math.round(await box())).toBe(Math.round((theme * (THEME + 1)) / THEME));
  await zoom(page, 17);
  await expect.poll(() => fontSize(page)).toBe(THEME * 2);
  await expect.poll(async () => Math.round(await box())).toBe(Math.round(theme * 2));
});
