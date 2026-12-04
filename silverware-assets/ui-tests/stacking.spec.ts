// What Silverware Assets lays over a page's files (docs/silverware-core-work.md, step S, item 3): a file's menu, the
// side panel and a file enlarged opened from it, and (step 6's first task) Rename…, the insert dialog, the upload's
// progress and the settings, each on top whole (what the document has at its middle and corners, not visibility
// alone), Esc closing the top one alone.
import { ASSETS_SETTINGS, cursorAfter, editorLoaded, expect, gridsDrawn, insertDialog, ON_TOP, onTopAt, runCommand, test } from "./helpers.ts";

// A pixel of PNG
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

test("a file's menu, the side panel and the file enlarged from it, each on top whole; Esc closes each alone", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/a.png|A||{ view: preview }]]\n\nAfter\n` }, "Page", { "a.png": PNG });
  const preview = page.locator("#sb-main [data-swa-type='image'][data-swa-view='preview']");
  const menu = page.locator(".swa-popup");
  const open = async (label: string) => {
    await preview.hover();
    await preview.locator(".swa-more").click();
    await expect(menu).toBeVisible();
    if (label) await menu.locator(".swa-menu-item", { hasText: label }).click();
  };
  await open("");
  expect(await onTopAt(menu)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await open("Open in side panel");
  const panel = page.locator(".swa-side-panel");
  // (Its title the file's alt text)
  await expect(panel.locator(".swa-panel-title")).toHaveText("A");
  expect(await onTopAt(panel)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await open("Open enlarged");
  const enlarged = page.locator(".swa-enlarged");
  await expect(enlarged).toBeVisible();
  // (The file's box: `.swa-enlarged` is the backdrop over the whole window)
  expect(await onTopAt(enlarged.locator(".swa-enlarged-box"))).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(enlarged).toHaveCount(0);
  await expect(preview).toBeVisible();
});

test("a shortcut of SilverBullet's pressed in the side panel and in the file enlarged: it does nothing there, said so", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/a.png|A||{ view: preview }]]\n\nAfter\n` }, "Page", { "a.png": PNG });
  const preview = page.locator("#sb-main [data-swa-type='image'][data-swa-view='preview']");
  const notifications = page.locator(".sb-notifications");
  for (const [label, frame] of [["Open in side panel", ".swa-side-panel"], ["Open enlarged", ".swa-enlarged"]] as const) {
    await preview.hover();
    await preview.locator(".swa-more").click();
    await page.locator(".swa-popup .swa-menu-item", { hasText: label }).click();
    await page.locator(`${frame} .swa-panel-close`).focus();
    await page.keyboard.press("Control+k");
    await expect(notifications).toContainText("Navigate: Page Picker doesn't work here");
    await expect(page.locator(".sb-modal-box")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.locator(frame)).toHaveCount(0);
  }
});

for (const [label, frame] of [["Open in side panel", ".swa-side-panel"], ["Open enlarged", ".swa-enlarged"]] as const) {
  test(`a shortcut of SilverBullet's pressed after a press on the file (${label}): the focus kept there, the shortcut does nothing, said once`, async ({ page, space }) => {
    await space.open({ Page: `# Page\n\n![[${space.folder}/a.png|A||{ view: preview }]]\n\nAfter\n` }, "Page", { "a.png": PNG });
    const preview = page.locator("#sb-main [data-swa-type='image'][data-swa-view='preview']");
    await preview.hover();
    await preview.locator(".swa-more").click();
    await page.locator(".swa-popup .swa-menu-item", { hasText: label }).click();
    // A press on the file itself, which takes no focus: the focus stays in what shows it, not on the page's body
    await page.locator(`${frame} .swa-panel-body img`).click();
    await expect.poll(() => page.evaluate((selector) => !!document.activeElement?.closest(selector), frame)).toBe(true);
    await page.keyboard.press("Control+k");
    await expect(page.locator(".sb-notifications").getByText("Navigate: Page Picker doesn't work here")).toHaveCount(1);
    await expect(page.locator(".sb-modal-box")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.locator(frame)).toHaveCount(0);
  });
}

test("Rename… from a file's menu on top whole; Esc closes it alone, nothing written", async ({ page, space }) => {
  const text = `# Page\n\n![[${space.folder}/a.png|A||{ view: preview }]]\n\nAfter\n`;
  await space.open({ Page: text }, "Page", { "a.png": PNG });
  const preview = page.locator("#sb-main [data-swa-type='image'][data-swa-view='preview']");
  await preview.hover();
  await preview.locator(".swa-more").click();
  await page.locator(".swa-popup .swa-menu-item", { hasText: "Rename…" }).click();
  const dialog = page.locator(".swa-rename-window");
  await expect(dialog).toBeVisible();
  expect(await onTopAt(dialog)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(preview).toBeVisible();
  expect(await space.saved("Page")).toBe(text);
});

test("an image's menu in a grid's cell edited, Silverware Layout's grip inside the image at its right edge: the grip gone while the menu shows, none of the menu's corners or its right edge pressing it", async ({ page, space }) => {
  // (Tall: the grip, centred on the image, lies by the menu's bottom right, the menu's right edge the image's)
  await space.open({ Page: `# Page\n\n<grid>\n<cell>\n\nText\n\n![[${space.folder}/a.png|A|300x700]]\n\n</cell>\n<cell>\n\nRight\n\n</cell>\n</grid>\n` }, "Page", { "a.png": PNG });
  await gridsDrawn(page);
  const field = page.locator("#sb-main .swl-grid-editor");
  await editorLoaded(page);
  await page.locator("#sb-main .swl-grid-cell").first().getByText("Text").click();
  await expect(field.locator(".cm-content")).toBeVisible();
  const image = field.locator(".swe-embed [data-swa-type='image']");
  await image.hover();
  const grip = page.locator(".swl-handle");
  await expect(grip).toBeVisible();
  await image.locator(".swa-more").click();
  const menu = page.locator(".swa-popup");
  await expect(menu).toBeVisible();
  await expect(grip).toBeHidden();
  // What the document has at the menu's corners (its rounded ones too) and just past its right edge, a finger's reach
  const hits = await menu.evaluate((box) => {
    const rect = box.getBoundingClientRect();
    const points: [number, number][] = [
      [rect.left + 1, rect.top + 1],
      [rect.right - 1, rect.top + 1],
      [rect.left + 1, rect.bottom - 1],
      [rect.right - 1, rect.bottom - 1],
    ];
    for (let y = rect.top; y < rect.bottom; y += 4) points.push([rect.right + 4, y]);
    return points.filter(([x, y]) => !!document.elementFromPoint(x, y)?.closest(".swl-handle")).length;
  });
  expect(hits).toBe(0);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  // (Back as the pointer comes to the image again)
  await image.hover({ position: { x: 20, y: 300 } });
  await expect(grip).toBeVisible();
});

test("the insert dialog of a file pasted, then the upload's progress, each on top whole; the dialog's Esc closes it alone, nothing written", async ({ page, space }) => {
  const text = "# Page\n\nBefore\n\nAfter\n";
  await space.open({ Page: text }, "Page");
  await cursorAfter(page, "Before");
  // (The file's write held till the progress is read: an upload over a slow network)
  let release!: () => void;
  const held = new Promise<void>((done) => (release = done));
  await page.route(/\/\.fs\/.*\.png$/, async (route) => {
    if (route.request().method() === "PUT") await held;
    await route.continue();
  });
  const paste = () =>
    page.locator("#sb-main .cm-content").evaluate((element, png) => {
      const data = new DataTransfer();
      data.items.add(new File([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], "a.png", { type: "image/png" }));
      element.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true, composed: true }));
    }, PNG.toString("base64"));
  await paste();
  await expect(insertDialog(page)).toBeVisible();
  expect(await onTopAt(insertDialog(page))).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(insertDialog(page)).toHaveCount(0);
  expect(await space.saved("Page")).toBe(text);
  // Pasted again and inserted: the progress at the window's bottom right while the file is written
  await cursorAfter(page, "Before");
  await paste();
  await expect(insertDialog(page)).toBeVisible();
  await insertDialog(page).getByRole("button", { name: "Insert" }).click();
  const progress = page.locator(".swa-upload-progress");
  await expect(progress.locator(".swa-upload-progress-row")).toHaveAttribute("data-swa-upload", "uploading");
  expect(await onTopAt(progress)).toEqual(ON_TOP);
  release();
  await expect(progress.locator(".swa-upload-progress-head")).toHaveText("Uploaded");
  await expect.poll(() => space.saved("Page")).toContain("![[");
});

test("the settings on top whole; Esc closes them", async ({ page, space }) => {
  await space.open({ Page: "# Page\n" }, "Page");
  await runCommand(page, ASSETS_SETTINGS);
  const settings = page.locator(".swa-dialog");
  await expect(settings.locator('[role="tab"][aria-selected="true"]')).toBeVisible();
  expect(await onTopAt(settings)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(settings).toHaveCount(0);
});
