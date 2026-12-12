// Silverware Assets DOCX in SilverBullet, with Silverware Assets: a Word document's preview its first page drawn smaller,
// shown full a reader of the whole document (in the page and in Assets' side panel), a file it cannot read said so.
import { docxOf, expect, test } from "./helpers.ts";

const PAGES = [["The first page's words."], ["The second page's words."]];

test("a document's preview is its first page drawn smaller, as high as a preview, its frame as wide; its click the preview's", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/doc.docx|||{ view: preview }]]\n\nAfter\n` }, "Page", { "doc.docx": await docxOf(PAGES) });
  const preview = page.locator("#sb-main [data-swa-type='docx'][data-swa-view='preview']");
  const shown = preview.locator("[data-testid='swa-docx-preview'][data-swa-docx-state='page'] [data-testid='swa-docx-preview-page']");
  await expect(shown).toBeVisible();
  await expect(shown.getByTestId("swa-docx-page")).toHaveCount(1);
  await expect(shown.getByTestId("swa-docx-page")).toContainText("The first page's words.");
  // A US Letter page (8.5 × 11 in) 160 px high, its frame as wide
  const box = (await shown.boundingBox())!;
  expect(Math.round(box.height)).toBe(160);
  expect(Math.abs(box.width / box.height - 8.5 / 11)).toBeLessThan(0.02);
  // (Once decorated: SilverBullet after 2.12.1 may draw the embed's content again after its first drawing, decorated again then)
  await expect.poll(async () => Math.round((await preview.boundingBox())!.width)).toBe(Math.round(box.width));
  await page.evaluate(() => {
    const opened: string[] = [];
    (window as unknown as { opened: string[] }).opened = opened;
    window.open = ((url?: string | URL) => {
      opened.push(String(url));
      return null;
    }) as typeof window.open;
  });
  await shown.click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { opened: string[] }).opened.join(" "))).toContain("doc.docx");
});

test("a document's preview grows with the content's scale (files zoomed with the font: 150 %) at once, nothing drawn again", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/doc.docx|||{ view: preview }]]\n\nAfter\n` }, "Page", { "doc.docx": await docxOf(PAGES) });
  const shown = page.locator("#sb-main [data-swa-type='docx'][data-swa-view='preview'] [data-testid='swa-docx-preview'][data-swa-docx-state='page'] [data-testid='swa-docx-preview-page']");
  await expect(shown).toBeVisible();
  expect(Math.round((await shown.boundingBox())!.height)).toBe(160);
  // (As Silverware Layout sets it where the files zoom with the font: Silverware Core's page.setContentScale)
  // (A frame later, nothing drawn again: its sizes CSS following the scale, as an image's)
  const nextFrame = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  const drawn = await shown.elementHandle();
  await page.evaluate(() => document.documentElement.style.setProperty("--sw-content-scale", "1.5"));
  await nextFrame();
  expect(Math.round((await shown.boundingBox())!.height)).toBe(240);
  // (The same page, not one drawn anew)
  expect(await shown.evaluate((now, before) => now === before, drawn)).toBe(true);
  await page.evaluate(() => document.documentElement.style.removeProperty("--sw-content-scale"));
  await nextFrame();
  expect(Math.round((await shown.boundingBox())!.height)).toBe(160);
});

test("a document's preview kept in the space as HTML once drawn, shown from there made safe", async ({ page, space }) => {
  await space.open({ Page: `# Page

![[${space.folder}/doc.docx|||{ view: preview }]]
` }, "Page", { "doc.docx": await docxOf(PAGES) });
  const preview = page.locator("#sb-main [data-swa-type='docx'][data-swa-view='preview']");
  await expect(preview.locator("[data-testid='swa-docx-preview'][data-swa-docx-state='page'] [data-testid='swa-docx-page']")).toContainText("The first page's words.");
  await expect.poll(() => space.kept("doc.docx.html")).toContain("The first page's words.");
  // What is kept shown after, made safe as it is read (anyone who can write the space can write it)
  const kept = (await space.kept("doc.docx.html"))!;
  await space.writeKept("doc.docx.html", kept.replace("The first page's words.", 'Kept words.<img src="x" onerror="window.ran = 1">'));
  await page.reload();
  const section = preview.locator("[data-testid='swa-docx-preview'][data-swa-docx-state='page'] [data-testid='swa-docx-page']");
  await expect(section).toContainText("Kept words.");
  await expect(section.locator("img")).not.toHaveAttribute("onerror");
  expect(await page.evaluate(() => (window as unknown as { ran?: number }).ran)).toBeUndefined();
});

test("a document shown full is a reader of its pages in a box of the embed's height, fitted to its width, the page in view said, zoomed", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/doc.docx|Doc||{ view: full }]]\n\nAfter\n` }, "Page", { "doc.docx": await docxOf(PAGES) });
  const reader = page.locator("#sb-main [data-swa-type='docx'] [data-testid='swa-docx-reader'][data-swa-docx-state='pages']");
  await expect(reader).toBeVisible();
  expect(Math.round((await reader.boundingBox())!.height)).toBe(480);
  const pages = reader.getByTestId("swa-docx-page");
  await expect(pages).toHaveCount(2);
  await expect(pages.nth(0)).toContainText("The first page's words.");
  await expect(pages.nth(1)).toContainText("The second page's words.");
  await expect(reader.getByTestId("swa-docx-reader-label")).toHaveText("1 / 2");
  // Fitted: a page as wide as the reader less its room round it
  const scroller = (await reader.getByTestId("swa-docx-reader-scroll").boundingBox())!;
  const first = (await pages.nth(0).boundingBox())!;
  expect(first.width).toBeGreaterThan(scroller.width - 60);
  expect(first.width).toBeLessThanOrEqual(scroller.width);
  // Zoomed in: wider; scrolled to the end: the second page said
  await reader.getByRole("button", { name: "Zoom in" }).click();
  await expect(reader.getByRole("button", { name: "Fit the width" })).toHaveText("125%");
  await expect.poll(async () => Math.round(((await pages.nth(0).boundingBox())!.width / first.width) * 100)).toBe(125);
  await reader.getByTestId("swa-docx-reader-scroll").evaluate((one) => (one.scrollTop = one.scrollHeight));
  await expect(reader.getByTestId("swa-docx-reader-label")).toHaveText("2 / 2");
});

test("a document in the side panel is the reader filling it", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/doc.docx|Doc||{ view: preview }]]\n\nAfter\n` }, "Page", { "doc.docx": await docxOf(PAGES) });
  const preview = page.locator("#sb-main [data-swa-type='docx']");
  await expect(preview.locator("[data-testid='swa-docx-preview'][data-swa-docx-state='page']")).toBeVisible();
  await preview.hover();
  await preview.getByTestId("swa-more").click();
  await page.getByRole("menu").getByRole("menuitem", { name: "Open in side panel" }).click();
  const panel = page.getByTestId("swa-side-panel");
  const reader = panel.locator("[data-testid='swa-docx-reader'][data-swa-docx-state='pages']");
  await expect(reader.getByTestId("swa-docx-page").first()).toContainText("The first page's words.");
  const body = (await panel.getByTestId("swa-panel-body").boundingBox())!;
  expect((await reader.boundingBox())!.height).toBeGreaterThan(body.height - 30);
  // A shortcut of SilverBullet's pressed in the reader (its zoom's button focused): it does nothing there, said so
  await reader.getByRole("button", { name: "Fit the width" }).click();
  await page.keyboard.press("Control+k");
  await expect(page.locator(".sb-notifications")).toContainText("Navigate: Page Picker doesn't work here");
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
});

test("a document in the side panel lives with the panel: its preview drawn anew in its frame, then scrolled away and back, it still zooms and fits its width", async ({ page, space }) => {
  const lines = Array.from({ length: 300 }, (_, i) => `Line ${i + 1}`).join("\n\n");
  await space.open({ Page: `# Page\n\n![[${space.folder}/doc.docx|Doc||{ view: preview }]]\n\n${lines}\n` }, "Page", { "doc.docx": await docxOf(PAGES) });
  const preview = page.locator("#sb-main [data-swa-type='docx']");
  const previewShown = preview.locator("[data-testid='swa-docx-preview'][data-swa-docx-state='page']");
  await expect(previewShown).toBeVisible();
  await preview.hover();
  await preview.getByTestId("swa-more").click();
  await page.getByRole("menu").getByRole("menuitem", { name: "Open in side panel" }).click();
  const panel = page.getByTestId("swa-side-panel");
  const reader = panel.locator("[data-testid='swa-docx-reader'][data-swa-docx-state='pages']");
  await expect(reader.getByTestId("swa-docx-page").first()).toContainText("The first page's words.");
  const drawnBefore = page.locator("#sb-main [data-testid='swa-docx-preview'][data-drawn-before]");
  // Its preview made anew from its menu (Regenerate preview): drawn anew in the frame the panel was opened from, as the
  // page's files are when the settings are saved, or SilverBullet draws an embed's content again in its widget
  await previewShown.evaluate((one) => one.setAttribute("data-drawn-before", ""));
  await preview.hover();
  await preview.getByTestId("swa-more").click();
  await page.getByRole("menu").getByRole("menuitem", { name: "Regenerate preview" }).click();
  await expect(drawnBefore).toHaveCount(0);
  await expect(previewShown).toBeVisible();
  // Then scrolled far out of the editor (CodeMirror takes its widget away) and back: drawn anew in a widget of its own
  await previewShown.evaluate((one) => one.setAttribute("data-drawn-before", ""));
  const scroller = page.locator("#sb-main .cm-scroller");
  await scroller.evaluate((one) => one.scrollTo(0, one.scrollHeight));
  await expect(page.locator("#sb-main").getByTestId("swa-docx-preview")).toHaveCount(0);
  await scroller.evaluate((one) => one.scrollTo(0, 0));
  await expect(previewShown).toBeVisible();
  await expect(drawnBefore).toHaveCount(0);
  // The reader in the panel as it was, its document shown, its zoom still drawn as it is asked
  await expect(reader.getByTestId("swa-docx-page").first()).toContainText("The first page's words.");
  const fit = reader.getByRole("button", { name: "Fit the width" });
  await reader.getByRole("button", { name: "Zoom out" }).click();
  await expect(fit).toHaveText("75%");
  await reader.getByRole("button", { name: "Zoom out" }).click();
  await expect(fit).toHaveText("50%");
  // The panel made wider (its grip's arrow keys): the reader's pages fitted to its new width, as it still watches its size
  const wrapper = reader.getByTestId("swa-docx-wrapper");
  const zoomed = () => wrapper.evaluate((one) => Number((one as HTMLElement).style.zoom));
  const before = await zoomed();
  await panel.getByRole("separator", { name: "The panel's width" }).focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowLeft");
  await expect.poll(zoomed).toBeGreaterThan(before);
});

test("a file docx-preview cannot read: its preview its icon and name, its reader saying so", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/bad.docx|||{ view: preview }]]\n\n![[${space.folder}/bad.docx|Bad||{ view: full }]]\n` }, "Page", { "bad.docx": "not a document" });
  const [preview, full] = [page.locator("#sb-main [data-swa-type='docx'][data-swa-view='preview']"), page.locator("#sb-main [data-swa-type='docx'][data-swa-view='full']")];
  await expect(preview.locator("[data-testid='swa-docx-preview'][data-swa-docx-state='failed'] [data-testid='swa-docx-preview-name']")).toHaveText("bad.docx");
  await expect(full.locator("[data-testid='swa-docx-reader'][data-swa-docx-state='failed'] [data-testid='swa-docx-reader-failed']")).toContainText("This document cannot be shown here");
});
