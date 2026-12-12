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
  const menu = page.getByTestId("swa-popup");
  const open = async (label: string) => {
    await preview.hover();
    await preview.getByTestId("swa-more").click();
    await expect(menu).toBeVisible();
    if (label) await menu.getByTestId("swa-menu-item").filter({ hasText: label }).click();
  };
  await open("");
  expect(await onTopAt(menu)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await open("Open in side panel");
  const panel = page.getByTestId("swa-side-panel");
  // (Its title the file's alt text)
  await expect(panel.getByTestId("swa-panel-title")).toHaveText("A");
  expect(await onTopAt(panel)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await open("Open enlarged");
  const enlarged = page.getByTestId("swa-enlarged");
  await expect(enlarged).toBeVisible();
  // (The file's box: the enlarged view's own element is the backdrop over the whole window)
  expect(await onTopAt(enlarged.getByTestId("swa-enlarged-box"))).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(enlarged).toHaveCount(0);
  await expect(preview).toBeVisible();
});

test("a shortcut of SilverBullet's pressed in the side panel and in the file enlarged: it does nothing there, said so", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/a.png|A||{ view: preview }]]\n\nAfter\n` }, "Page", { "a.png": PNG });
  const preview = page.locator("#sb-main [data-swa-type='image'][data-swa-view='preview']");
  const notifications = page.locator(".sb-notifications");
  for (const [label, frame] of [["Open in side panel", "[data-testid='swa-side-panel']"], ["Open enlarged", "[data-testid='swa-enlarged']"]] as const) {
    await preview.hover();
    await preview.getByTestId("swa-more").click();
    await page.locator("[data-testid='swa-popup'] [data-testid='swa-menu-item']", { hasText: label }).click();
    await page.locator(`${frame} [data-testid="swa-panel-close"]`).focus();
    await page.keyboard.press("Control+k");
    await expect(notifications).toContainText("Navigate: Page Picker doesn't work here");
    await expect(page.locator(".sb-modal-box")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.locator(frame)).toHaveCount(0);
  }
});

for (const [label, frame] of [["Open in side panel", "[data-testid='swa-side-panel']"], ["Open enlarged", "[data-testid='swa-enlarged']"]] as const) {
  test(`a shortcut of SilverBullet's pressed after a press on the file (${label}): the focus kept there, the shortcut does nothing, said once`, async ({ page, space }) => {
    await space.open({ Page: `# Page\n\n![[${space.folder}/a.png|A||{ view: preview }]]\n\nAfter\n` }, "Page", { "a.png": PNG });
    const preview = page.locator("#sb-main [data-swa-type='image'][data-swa-view='preview']");
    await preview.hover();
    await preview.getByTestId("swa-more").click();
    await page.locator("[data-testid='swa-popup'] [data-testid='swa-menu-item']", { hasText: label }).click();
    // A press on the file itself, which takes no focus: the focus stays in what shows it, not on the page's body
    await page.locator(`${frame} [data-testid="swa-panel-body"] img`).click();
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
  await preview.getByTestId("swa-more").click();
  await page.locator("[data-testid='swa-popup'] [data-testid='swa-menu-item']", { hasText: "Rename…" }).click();
  const dialog = page.getByRole("dialog", { name: "Rename", exact: true });
  await expect(dialog).toBeVisible();
  expect(await onTopAt(dialog)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(preview).toBeVisible();
  expect(await space.saved("Page")).toBe(text);
});

test("an image's … in a grid's cell edited, Silverware Layout's grip inside the image at its right edge: none of the … under the grip, a click on it opens the file's menu", async ({ page, space }) => {
  // (Of the size a picture is drawn at by default, 240x160: the grip, centred on it, reached up over the "…")
  await space.open({ Page: `# Page\n\n<grid>\n<cell>\n\nText\n\n![[${space.folder}/a.png|A|240x160|{ view: full }]]\n\n</cell>\n<cell>\n\nRight\n\n</cell>\n</grid>\n` }, "Page", { "a.png": PNG });
  await gridsDrawn(page);
  const field = page.locator("#sb-main [data-testid='swl-grid-editor']");
  await editorLoaded(page);
  await page.locator("#sb-main [data-testid='swl-grid-cell']").first().getByText("Text").click();
  await expect(field.locator(".cm-content")).toBeVisible();
  const image = field.locator("[data-testid='swe-embed'] [data-swa-type='image']");
  // (At its size before the pointer comes: the grip is placed as the pointer moves, not as the image settles)
  await expect.poll(async () => {
    const box = await image.boundingBox();
    return box && [Math.round(box.width), Math.round(box.height)];
  }).toEqual([240, 160]);
  await image.hover();
  await expect(page.getByTestId("swl-handle")).toBeVisible();
  const more = image.getByTestId("swa-more");
  await expect(more).toBeVisible();
  // What the document has over the "…", at a grid of its points: never the grip
  const hits = await more.evaluate((button) => {
    const rect = button.getBoundingClientRect();
    const points: [number, number][] = [];
    for (const fy of [0.1, 0.5, 0.9]) for (const fx of [0.1, 0.5, 0.9]) points.push([rect.left + rect.width * fx, rect.top + rect.height * fy]);
    return points.filter(([x, y]) => !!document.elementFromPoint(x, y)?.closest("[data-testid='swl-handle']")).length;
  });
  expect(hits).toBe(0);
  await more.click();
  await expect(page.getByTestId("swa-popup")).toBeVisible();
  await expect(page.getByTestId("swl-popup")).toHaveCount(0);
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
  const progress = page.getByRole("group", { name: "Files being uploaded" });
  await expect(progress.getByTestId("swa-upload-progress-row")).toHaveAttribute("data-swa-upload", "uploading");
  expect(await onTopAt(progress)).toEqual(ON_TOP);
  release();
  await expect(progress.getByTestId("swa-upload-progress-head")).toHaveText("Uploaded");
  await expect.poll(() => space.saved("Page")).toContain("![[");
});

test("the settings on top whole; Esc closes them", async ({ page, space }) => {
  await space.open({ Page: "# Page\n" }, "Page");
  await runCommand(page, ASSETS_SETTINGS);
  const settings = page.getByRole("dialog", { name: "Silverware Assets", exact: true });
  await expect(settings.locator('[role="tab"][aria-selected="true"]')).toBeVisible();
  expect(await onTopAt(settings)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(settings).toHaveCount(0);
});
