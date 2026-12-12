// An image in a grid's cell and in the page, as the user's page on a phone had it (2026-12-08: a picture embedded
// with a size of SilverBullet's, `|300x700`): its card as wide as the same card outside the grid, its preview of the
// picture's own shape, and no full picture drawn before the view chosen, as the page is loaded or a view chosen.
// Shared by gridimage.spec.ts (a mouse) and gridimage-touch.spec.ts (a finger, a phone's narrow pane).
import { editorLoaded, expect, gridsDrawn, png, type Space } from "./helpers.ts";
import type { Locator, Page } from "@playwright/test";

// The user's picture: 240 × 160, embedded at 300 × 700 (SilverBullet's size, which a full view draws)
const PICTURE = png(240, 160);
const SIZE = "300x700";

/** The page: the picture in a grid's first cell (text above it, as the user's) and the same picture under the grid */
async function openPage(page: Page, space: Space, view: "card" | "preview" | "full" = "full"): Promise<void> {
  const embed = `![[${space.folder}/s.png|A|${SIZE}|{ view: ${view} }]]`;
  await space.open({ Page: `# Page\n\n<grid>\n<cell>\n\nText\n\n${embed}\n\n</cell>\n<cell>\n\nRight\n\n</cell>\n</grid>\n\n${embed}\n` }, "Page", { "s.png": PICTURE });
  await gridsDrawn(page);
  await editorLoaded(page);
}

const inCell = (page: Page) => page.locator("#sb-main [data-testid='swl-grid-cell'] [data-swa-type='image']");
const inPage = (page: Page) => page.locator("#sb-main .cm-content [data-swa-type='image']:not([data-testid='swl-grid'] *)");
const inField = (page: Page) => page.locator("#sb-main [data-testid='swl-grid-editor'] [data-testid='swe-embed'] [data-swa-type='image']");

/** The first cell edited (a click, or a tap) */
async function editCell(page: Page, touch: boolean): Promise<void> {
  const text = page.locator("#sb-main [data-testid='swl-grid-cell']").first().getByText("Text");
  await (touch ? text.tap() : text.click());
  await expect(page.locator("#sb-main [data-testid='swl-grid-editor'] .cm-content")).toBeVisible();
}

/** A view chosen in a file's menu ("Card", "Preview", "Full"): opened by its "…", a card's by the arrow after its name */
async function choose(page: Page, frame: Locator, view: string, touch: boolean): Promise<void> {
  const card = (await frame.getAttribute("data-swa-view")) === "card";
  const opener = frame.locator(card ? "[data-testid='swa-card-marker']" : "[data-testid='swa-more']");
  if (touch) await opener.tap();
  else {
    await frame.hover();
    await opener.click();
  }
  const segment = page.locator(`[data-testid="swa-popup"] [data-testid="swa-segment"][aria-label^="${view}"]`);
  await (touch ? segment.tap() : segment.click());
}

/** A frame's width (px, whole) */
const widthOf = async (frame: Locator) => Math.round((await frame.boundingBox())!.width);

/** (1) The card in the grid's cell, edited and not, as wide as the same card outside the grid */
export async function cardAsOutside(page: Page, space: Space, touch: boolean): Promise<void> {
  await openPage(page, space, "card");
  const [cell, outside] = [inCell(page), inPage(page)];
  await expect(cell).toHaveAttribute("data-swa-view", "card");
  await expect(outside).toHaveAttribute("data-swa-view", "card");
  const width = await widthOf(outside);
  // (A card holds its icon, its name and its arrow: more than a picture's room of none)
  expect(width).toBeGreaterThan(40);
  await expect.poll(() => widthOf(cell)).toBe(width);
  await editCell(page, touch);
  await expect(inField(page)).toHaveAttribute("data-swa-view", "card");
  await expect.poll(() => widthOf(inField(page))).toBe(width);
}

/** How a picture is drawn: its box's shape, its file's, how much of its frame is left empty under it and over it (px, whole) */
function drawn(frame: Locator) {
  return frame.evaluate((element) => {
    const medium = element.querySelector<HTMLImageElement>("img[data-testid='swa-medium']")!;
    const box = medium.getBoundingClientRect();
    const outer = element.getBoundingClientRect();
    // (Over it its label's line, where it has one; the "…" lies over the picture)
    const above = [...element.children].filter((child) => !child.contains(medium) && !child.matches("[data-testid='swa-more']") && child.getBoundingClientRect().height > 0);
    const top = Math.max(outer.top, ...above.map((child) => child.getBoundingClientRect().bottom));
    return {
      // The box's shape against the file's, to a hundredth
      shape: Math.round((box.width / box.height) * 100) / 100,
      file: Math.round((medium.naturalWidth / medium.naturalHeight) * 100) / 100,
      // Under the picture, and between it and its label (a label's own margin, 2 px, apart): none
      empty: Math.round(outer.bottom - box.bottom) + Math.max(0, Math.round(box.top - top) - 2),
    };
  });
}

/**
 * (2) Full switched to a preview in the cell edited (there to full and to a preview again), the cell left, then in the
 * page, then the cell's by its menu (to full and a preview again): the picture's own shape, no room left empty, each (the
 * cell edited first: see `noFullBefore`)
 */
export async function previewOfItsShape(page: Page, space: Space, touch: boolean): Promise<void> {
  await openPage(page, space);
  await editCell(page, touch);
  const field = inField(page);
  await expect(field).toHaveAttribute("data-swa-view", "full");
  for (const view of ["Preview", "Full", "Preview"]) {
    await choose(page, field, view, touch);
    await expect(field).toHaveAttribute("data-swa-view", view.toLowerCase());
  }
  await expect.poll(() => drawn(field)).toEqual({ shape: 1.5, file: 1.5, empty: 0 });
  await page.keyboard.press("Escape");
  await expect(page.locator("#sb-main [data-testid='swl-grid-editor']")).toHaveCount(0);
  await expect.poll(() => space.saved("Page")).toContain(`<cell>\n\nText\n\n![[${space.folder}/s.png|A|${SIZE}]]`);
  await expect(inCell(page)).toHaveAttribute("data-swa-view", "preview");
  await expect.poll(() => drawn(inCell(page))).toEqual({ shape: 1.5, file: 1.5, empty: 0 });
  const outside = inPage(page);
  await expect(outside).toHaveAttribute("data-swa-view", "full");
  await choose(page, outside, "Preview", touch);
  await expect(outside).toHaveAttribute("data-swa-view", "preview");
  await expect.poll(() => drawn(outside)).toEqual({ shape: 1.5, file: 1.5, empty: 0 });
  // The cell's by its menu, full and a preview again (the grid drawn anew by each write)
  for (const view of ["Full", "Preview"]) {
    await choose(page, inCell(page), view, touch);
    await expect(inCell(page)).toHaveAttribute("data-swa-view", view.toLowerCase());
  }
  await expect.poll(() => drawn(inCell(page))).toEqual({ shape: 1.5, file: 1.5, empty: 0 });
}

/**
 * Every frame the page paints, each picture of the file shown that is not a preview noted (a card hides its picture):
 * the full picture drawn before the view chosen. Read before the frame is painted (an animation frame's callback);
 * recorded from the page's start
 */
async function recordFullDrawn(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { swTestFullDrawn: string[] }).swTestFullDrawn = seen;
    const look = () => {
      for (const image of document.querySelectorAll<HTMLImageElement>("#sb-main img[src*='s.png']")) {
        const box = image.getBoundingClientRect();
        if (!box.width || !box.height || getComputedStyle(image).visibility === "hidden") continue;
        if (image.closest("[data-swa-view='preview']")) continue;
        const where = image.closest("[data-testid='swl-grid-editor']") ? "field" : image.closest("[data-testid='swl-grid']") ? "cell" : "page";
        seen.push(`${where} ${Math.round(box.width)}x${Math.round(box.height)} as ${image.closest("[data-swa-view]")?.getAttribute("data-swa-view") ?? "undecorated"}`);
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
}

const fullDrawn = (page: Page) => page.evaluate(() => (window as unknown as { swTestFullDrawn: string[] }).swTestFullDrawn.splice(0));

/**
 * (3) Cards loaded; the cell edited, its card switched to a preview there and the cell left (the grid drawn anew with
 * it); then the page's and the cell's switched in their menus (the page's to a preview, the cell's back to a card):
 * never a full picture; then the cell edited at once after its menu's write (the grid perhaps not drawn anew yet), its
 * card switched to a preview there again: written (a race the grid lost before, step 10 (e) batch 2)
 */
export async function noFullBefore(page: Page, space: Space, touch: boolean): Promise<void> {
  await recordFullDrawn(page);
  await openPage(page, space, "card");
  await expect(inCell(page)).toHaveAttribute("data-swa-view", "card");
  await expect(inPage(page)).toHaveAttribute("data-swa-view", "card");
  await editCell(page, touch);
  const field = inField(page);
  await expect(field).toHaveAttribute("data-swa-view", "card");
  await choose(page, field, "Preview", touch);
  await expect(field).toHaveAttribute("data-swa-view", "preview");
  // Left (Escape), the cell written: the grid drawn anew with its preview
  await page.keyboard.press("Escape");
  await expect(page.locator("#sb-main [data-testid='swl-grid-editor']")).toHaveCount(0);
  await expect.poll(() => space.saved("Page")).toContain(`<cell>\n\nText\n\n![[${space.folder}/s.png|A|${SIZE}]]`);
  await expect(inCell(page)).toHaveAttribute("data-swa-view", "preview");
  for (const [frame, view] of [[inPage(page), "Preview"], [inCell(page), "Card"]] as const) {
    await choose(page, frame, view, touch);
    await expect(frame).toHaveAttribute("data-swa-view", view.toLowerCase());
  }
  expect(await fullDrawn(page)).toEqual([]);
  await editCell(page, touch);
  await expect(field).toHaveAttribute("data-swa-view", "card");
  await choose(page, field, "Preview", touch);
  await expect(field).toHaveAttribute("data-swa-view", "preview");
  await page.keyboard.press("Escape");
  await expect(page.locator("#sb-main [data-testid='swl-grid-editor']")).toHaveCount(0);
  await expect.poll(() => space.saved("Page")).toContain(`<cell>\n\nText\n\n![[${space.folder}/s.png|A|${SIZE}]]`);
}
