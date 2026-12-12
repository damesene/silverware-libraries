// A file aligned on a phone (the "touch" project, against SilverBullet): the pane too narrow for Silverware Layout to
// lay widths out, the bar beside a file is for its menu alone.
import { editorLoaded, expect, gridsDrawn, handleAgainst, imageInCellEdited, previewMoresAtCorner, PIXEL_PNG, test } from "./helpers.ts";

test("on a phone a tap on a file shows its bar for its menu alone: aligned right from it, no width to drag or take off", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\nText above.\n\n![[${space.folder}/a.png|Photo|120]]\n\nText under.\n` }, "Page", { "a.png": PIXEL_PNG });
  const image = page.locator("#sb-main [data-swa-type='image']");
  await expect(image).toBeVisible();
  // A finger put on it (SilverBullet 2.12.1 opens the file as a tap on an image ends, its main does not: the touch
  // alone, which is what shows the bar)
  await image.dispatchEvent("pointerdown", { pointerType: "touch", isPrimary: true, bubbles: true });
  const bar = page.getByRole("button", { name: /^Where the widget stands/ });
  await expect(bar).toBeVisible();
  await bar.tap();
  await expect(page.getByTestId("swl-popup")).toBeVisible();
  await expect(page.locator("[data-testid='swl-popup'] [data-testid='swl-menu-item']", { hasText: "Width" })).toHaveCount(0);
  await page.locator("[data-testid='swl-popup'] [data-testid='swl-segment'][title='Right']").tap();
  await expect.poll(() => space.saved("Page")).toContain(`![[${space.folder}/a.png|Photo|120|{ align: right }]]`);
  // At the text's right edge
  const content = page.locator("#sb-main .cm-content");
  const textRight = await content.evaluate((one) => one.getBoundingClientRect().right - parseFloat(getComputedStyle(one).paddingRight));
  await expect.poll(async () => {
    const now = (await image.boundingBox())!;
    return Math.round(now.x + now.width);
  }).toBe(Math.round(textRight));
});

test("on a phone a choice in a file's bar's menu leaves the page's editor unfocused, though it had the focus (no keyboard raised)", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\nText above.\n\n![[${space.folder}/a.png|Photo|120]]\n\nText under.\n` }, "Page", { "a.png": PIXEL_PNG });
  const content = page.locator("#sb-main .cm-content");
  await content.getByText("Text above.").tap();
  await expect(content).toBeFocused();
  const image = page.locator("#sb-main [data-swa-type='image']");
  await expect(image).toBeVisible();
  await image.dispatchEvent("pointerdown", { pointerType: "touch", isPrimary: true, bubbles: true });
  await page.getByRole("button", { name: /^Where the widget stands/ }).tap();
  await page.locator("[data-testid='swl-popup'] [data-testid='swl-segment'][title='Right']").tap();
  await expect.poll(() => space.saved("Page")).toContain(`![[${space.folder}/a.png|Photo|120|{ align: right }]]`);
  await expect(page.getByTestId("swl-popup")).toHaveCount(0);
  await expect(content).not.toBeFocused();
});

test("on a phone a file's bar's menu closed by Esc writes nothing and leaves the page's editor unfocused, though it had the focus", async ({ page, space }) => {
  const text = `# Page\n\nText above.\n\n![[${space.folder}/a.png|Photo|120]]\n\nText under.\n`;
  await space.open({ Page: text }, "Page", { "a.png": PIXEL_PNG });
  const content = page.locator("#sb-main .cm-content");
  await content.getByText("Text above.").tap();
  await expect(content).toBeFocused();
  const image = page.locator("#sb-main [data-swa-type='image']");
  await expect(image).toBeVisible();
  await image.dispatchEvent("pointerdown", { pointerType: "touch", isPrimary: true, bubbles: true });
  await page.getByRole("button", { name: /^Where the widget stands/ }).tap();
  await expect(page.getByTestId("swl-popup")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("swl-popup")).toHaveCount(0);
  // (Nothing written, so no widget drawn anew to take the focus: the menu itself left it at nothing)
  await expect(content).not.toBeFocused();
  expect(await space.saved("Page")).toBe(text);
});

test("on a phone an image's … in a grid's cell edited opens the file's menu at a tap, the bar for the menu beside it kept clear of it and still opening its own", async ({ page, space }) => {
  // (Of the size a picture is drawn at by default, 240x160: the bar, centred on it inside its right edge, met the "…")
  await space.open({ Page: `# Page\n\n<grid>\n<cell>\n\nText\n\n![[${space.folder}/a.png|Photo|240x160|{ view: full }]]\n\n</cell>\n<cell>\n\nRight\n\n</cell>\n</grid>\n` }, "Page", { "a.png": PIXEL_PNG });
  await gridsDrawn(page);
  const field = page.locator("#sb-main [data-testid='swl-grid-editor']");
  await editorLoaded(page);
  await page.locator("#sb-main [data-testid='swl-grid-cell']").first().getByText("Text").tap();
  await expect(field.locator(".cm-content")).toBeVisible();
  const image = field.locator("[data-testid='swe-embed'] [data-swa-type='image']");
  await expect(image).toBeVisible();
  // (A finger on it shows its bar, as on a file in the page)
  await image.dispatchEvent("pointerdown", { pointerType: "touch", isPrimary: true, bubbles: true, composed: true });
  const bar = page.getByRole("button", { name: /^Where the widget stands/ });
  await expect(bar).toBeVisible();
  // A tap at the "…"'s middle: the file's menu, not the bar's
  const more = (await image.getByTestId("swa-more").boundingBox())!;
  await page.touchscreen.tap(more.x + more.width / 2, more.y + more.height / 2);
  await expect(page.getByTestId("swa-popup")).toBeVisible();
  await expect(page.getByTestId("swl-popup")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("swa-popup")).toHaveCount(0);
  // The bar still a finger's: a tap on it opens its own menu
  await image.dispatchEvent("pointerdown", { pointerType: "touch", isPrimary: true, bubbles: true, composed: true });
  await bar.tap();
  await expect(page.getByTestId("swl-popup")).toBeVisible();
  await expect(page.getByTestId("swa-popup")).toHaveCount(0);
});

test("on a phone a preview's menu button at its picture's top right below its label, in the page, in a grid's cell and in the cell edited, as a full file's", async ({ page, space }) => {
  // (Its label's line is the text's size, the "…" a control's own 14px: the "…" stood over the picture's top edge)
  await previewMoresAtCorner(page, space, true);
});

test("on a phone an image in a grid's cell edited, tall enough: its bar for the menu centred on it beside its \"…\", as on any widget", async ({ page, space }) => {
  const image = await imageInCellEdited(page, space, "240x300", true);
  await image.dispatchEvent("pointerdown", { pointerType: "touch", isPrimary: true, bubbles: true, composed: true });
  await expect(page.getByRole("button", { name: /^Where the widget stands/ })).toBeVisible();
  // (300 tall: the 120 px bar from 90 px under its top, clear of the "…" and a finger's room under it, to 34 px)
  await expect.poll(() => handleAgainst(page, image, 90)).toEqual([0, 120]);
});

test("on a phone an image in a grid's cell edited, its centred bar meeting its \"…\": moved down the least it must be, a finger's room under it", async ({ page, space }) => {
  const image = await imageInCellEdited(page, space, "240x160", true);
  await image.dispatchEvent("pointerdown", { pointerType: "touch", isPrimary: true, bubbles: true, composed: true });
  await expect(page.getByRole("button", { name: /^Where the widget stands/ })).toBeVisible();
  // (160 tall: centred from 20 px, within the "…"'s 26 px and a finger's 6 and 2 under it; moved to 34 px, its height kept)
  await expect.poll(() => handleAgainst(page, image, 34)).toEqual([0, 120]);
});
