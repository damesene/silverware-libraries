// Silverware Assets XLSX in SilverBullet, with Silverware Assets: a workbook's preview its first sheet's first cells,
// shown full a reader of every sheet as a spreadsheet shows it (in the page and in Assets' side panel), a file it cannot
// read said so.
import { expect, test, xlsxOf } from "./helpers.ts";

/** Two sheets: Budget (a bold, filled title over two columns, numbers in formats, a formula, its first row frozen), Notes */
const BUDGET = () =>
  xlsxOf((workbook) => {
    const budget = workbook.addWorksheet("Budget", { views: [{ state: "frozen", ySplit: 1 }] });
    budget.getColumn(1).width = 20;
    budget.getColumn(2).width = 12;
    budget.mergeCells("A1:B1");
    const title = budget.getCell("A1");
    title.value = "Monthly budget";
    title.font = { bold: true, color: { argb: "FFFFFFFF" } };
    title.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F4E79" } };
    title.alignment = { horizontal: "center" };
    const rows: [string, number][] = [
      ["Rent", 1200],
      ["Food", 345.5],
    ];
    rows.forEach(([name, amount], index) => {
      budget.getCell(index + 2, 1).value = name;
      const cell = budget.getCell(index + 2, 2);
      cell.value = amount;
      cell.numFmt = "#,##0.00";
    });
    budget.getCell("A4").value = "Total";
    budget.getCell("B4").value = { formula: "SUM(B2:B3)", result: 1545.5 };
    budget.getCell("B4").numFmt = "#,##0.00";
    budget.getCell("A5").value = "Saved";
    budget.getCell("B5").value = 0.125;
    budget.getCell("B5").numFmt = "0.0%";
    for (let row = 6; row <= 60; row++) budget.getCell(row, 1).value = `Line ${row}`;
    workbook.addWorksheet("Notes").getCell("A1").value = "Written on the second sheet";
  });

test("a workbook's preview is its first sheet's first cells, drawn small in a preview's room; its click the preview's", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/budget.xlsx|||{ view: preview }]]\n\nAfter\n` }, "Page", { "budget.xlsx": await BUDGET() });
  const preview = page.locator("#sb-main [data-swa-type='xlsx'][data-swa-view='preview']");
  const sheet = preview.locator("[data-testid='swa-xlsx-preview'][data-swa-xlsx-state='sheet'] table");
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText("Monthly budget");
  await expect(sheet).toContainText("1,200.00");
  // No letters or numbers in a preview; as high as a preview (160 px by default)
  await expect(sheet.locator("th")).toHaveCount(0);
  // A cell's weight its own: the bold title, the first column's plain cells not as SilverBullet's first column (600)
  await expect(sheet.getByRole("cell", { name: "Monthly budget" })).toHaveCSS("font-weight", "700");
  await expect(sheet.getByRole("cell", { name: "Rent" })).toHaveCSS("font-weight", "400");
  expect(Math.round((await preview.getByTestId("swa-xlsx-preview").boundingBox())!.height)).toBe(160);
  await page.evaluate(() => {
    const opened: string[] = [];
    (window as unknown as { opened: string[] }).opened = opened;
    window.open = ((url?: string | URL) => {
      opened.push(String(url));
      return null;
    }) as typeof window.open;
  });
  await preview.getByTestId("swa-xlsx-preview").click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { opened: string[] }).opened.join(" "))).toContain("budget.xlsx");
});

test("a workbook's preview grows with the content's scale (files zoomed with the font: 150 %) at once, nothing drawn again", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/budget.xlsx|||{ view: preview }]]\n\nAfter\n` }, "Page", { "budget.xlsx": await BUDGET() });
  const preview = page.locator("#sb-main [data-swa-type='xlsx'][data-swa-view='preview'] [data-testid='swa-xlsx-preview']");
  const sheet = preview.getByRole("table");
  await expect(sheet).toBeVisible();
  expect(Math.round((await preview.boundingBox())!.height)).toBe(160);
  const cellWidth = (await sheet.locator("td").first().boundingBox())!.width;
  // (A frame later, nothing drawn again: its sizes CSS following the scale, as an image's)
  const nextFrame = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  await page.evaluate(() => document.documentElement.style.setProperty("--sw-content-scale", "1.5"));
  await nextFrame();
  expect(Math.round((await preview.boundingBox())!.height)).toBe(240);
  // (Its cells drawn larger too, as its zoom follows the scale)
  expect(Math.abs((await sheet.locator("td").first().boundingBox())!.width - cellWidth * 1.5)).toBeLessThan(2);
  await page.evaluate(() => document.documentElement.style.removeProperty("--sw-content-scale"));
});

test("a workbook's preview kept in the space as HTML once drawn, shown from there", async ({ page, space }) => {
  await space.open({ Page: `# Page

![[${space.folder}/budget.xlsx|||{ view: preview }]]
` }, "Page", { "budget.xlsx": await BUDGET() });
  const sheet = page.locator("#sb-main [data-swa-type='xlsx'] [data-testid='swa-xlsx-preview'][data-swa-xlsx-state='sheet'] table");
  await expect(sheet).toContainText("Monthly budget");
  await expect.poll(() => space.kept("budget.xlsx.html")).toContain("Monthly budget");
  const kept = (await space.kept("budget.xlsx.html"))!;
  await space.writeKept("budget.xlsx.html", kept.replace("Monthly budget", "Kept budget"));
  await page.reload();
  await expect(sheet).toContainText("Kept budget");
  await expect(sheet).toContainText("1,200.00");
  // Kept in the form of before (its looks inline, which the sheet's rules override): drawn anew from the workbook
  await space.writeKept("budget.xlsx.html", kept.replace("Monthly budget", "Old budget").replace(/ data-swa-xlsx-form="\d+"/, ""));
  await page.reload();
  await expect(sheet).toContainText("Monthly budget");
});

test("a workbook shown full is a reader of its sheets as a spreadsheet shows them: formats, a merged title, the frozen row held, its tabs, zoom", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/budget.xlsx|Budget||{ view: full }]]\n\nAfter\n` }, "Page", { "budget.xlsx": await BUDGET() });
  const reader = page.locator("#sb-main [data-swa-type='xlsx'] [data-testid='swa-xlsx-reader'][data-swa-xlsx-state='sheet']");
  await expect(reader).toBeVisible();
  expect(Math.round((await reader.boundingBox())!.height)).toBe(480);
  const sheet = reader.getByRole("table");
  // The letters and numbers, the merged and filled title, numbers by their formats at the right, a formula's result
  await expect(sheet.getByTestId("swa-xlsx-sheet-letters").locator("th")).toHaveText(["", "A", "B"]);
  const title = sheet.locator("td", { hasText: "Monthly budget" });
  await expect(title).toHaveAttribute("colspan", "2");
  await expect(title).toHaveCSS("background-color", "rgb(31, 78, 121)");
  await expect(title).toHaveCSS("font-weight", "700");
  await expect(sheet.locator("td", { hasText: "345.50" })).toHaveCSS("text-align", "right");
  await expect(sheet.locator("td", { hasText: "1,545.50" })).toHaveCount(1);
  await expect(sheet.locator("td", { hasText: "12.5%" })).toHaveCount(1);
  // The frozen first row held as the sheet scrolls, under the letters
  await expect(sheet).toHaveAttribute("data-swa-xlsx-held", "");
  const scroller = reader.getByTestId("swa-xlsx-reader-scroll");
  await scroller.evaluate((one) => (one.scrollTop = 400));
  // (A letter's cell: the row of them moves, its cells are held)
  const letters = (await sheet.getByTestId("swa-xlsx-sheet-letters").locator("th").nth(1).boundingBox())!;
  expect(Math.abs((await title.boundingBox())!.y - (letters.y + letters.height))).toBeLessThan(2);
  // Its number with it, over the numbers' column scrolled under it
  const number = sheet.getByTestId("swa-xlsx-sheet-number").filter({ hasText: /^1$/ });
  expect(Math.abs((await number.boundingBox())!.y - (letters.y + letters.height))).toBeLessThan(2);
  // Its tabs: the second sheet shown by its tab
  await expect(reader.getByTestId("swa-xlsx-reader-tab")).toHaveText(["Budget", "Notes"]);
  await expect(reader.getByTestId("swa-xlsx-reader-tab").filter({ hasText: "Budget" })).toHaveAttribute("aria-pressed", "true");
  await reader.getByTestId("swa-xlsx-reader-tab").filter({ hasText: "Notes" }).click();
  await expect(sheet).toContainText("Written on the second sheet");
  // Zoomed in: wider
  const before = (await sheet.boundingBox())!.width;
  await reader.getByRole("button", { name: "Zoom in" }).click();
  await expect.poll(async () => Math.round(((await sheet.boundingBox())!.width / before) * 100)).toBe(125);
});

test("a workbook in the side panel is the reader filling it", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/budget.xlsx|Budget||{ view: preview }]]\n\nAfter\n` }, "Page", { "budget.xlsx": await BUDGET() });
  const preview = page.locator("#sb-main [data-swa-type='xlsx']");
  await expect(preview.locator("[data-testid='swa-xlsx-preview'][data-swa-xlsx-state='sheet']")).toBeVisible();
  await preview.hover();
  await preview.getByTestId("swa-more").click();
  await page.getByRole("menu").getByRole("menuitem", { name: "Open in side panel" }).click();
  const panel = page.getByTestId("swa-side-panel");
  const reader = panel.locator("[data-testid='swa-xlsx-reader'][data-swa-xlsx-state='sheet']");
  await expect(reader.getByRole("table")).toContainText("Monthly budget");
  const body = (await panel.getByTestId("swa-panel-body").boundingBox())!;
  expect((await reader.boundingBox())!.height).toBeGreaterThan(body.height - 30);
  // A shortcut of SilverBullet's pressed in the reader (its zoom's button focused): it does nothing there, said so
  await reader.getByRole("button", { name: "Fit the width" }).click();
  await page.keyboard.press("Control+k");
  await expect(page.locator(".sb-notifications")).toContainText("Navigate: Page Picker doesn't work here");
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
});

test("a workbook in the side panel lives with the panel: still read as its preview is drawn anew in its frame meanwhile", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/budget.xlsx|Budget||{ view: preview }]]\n\nAfter\n` }, "Page", { "budget.xlsx": await BUDGET() });
  const preview = page.locator("#sb-main [data-swa-type='xlsx']");
  await expect(preview.locator("[data-testid='swa-xlsx-preview'][data-swa-xlsx-state='sheet']")).toBeVisible();
  // (The workbook's bytes held from now on: a large file on a slow network; SilverBullet asking of its facts answered)
  let release!: () => void;
  const held = new Promise<void>((done) => (release = done));
  await page.route(/\/budget\.xlsx(\?.*)?$/, async (route) => {
    if (route.request().method() === "GET" && !(await route.request().allHeaders())["x-get-meta"]) await held;
    await route.continue();
  });
  // Its preview made anew from its menu (Regenerate preview): the workbook read again, held. (Its "…" at its top right,
  // under the side panel once that is open: opened by its key)
  const regenerate = async () => {
    await preview.getByTestId("swa-more").focus();
    await page.keyboard.press("Enter");
    await page.getByRole("menu").getByRole("menuitem", { name: "Regenerate preview" }).click();
  };
  await regenerate();
  await expect(preview.locator("[data-testid='swa-xlsx-preview'][data-swa-xlsx-state='reading']")).toBeVisible();
  // Shown in the side panel meanwhile: its reader opening, waiting for the same read
  await preview.hover();
  await preview.getByTestId("swa-more").click();
  await page.getByRole("menu").getByRole("menuitem", { name: "Open in side panel" }).click();
  const panel = page.getByTestId("swa-side-panel");
  await expect(panel.locator("[data-testid='swa-xlsx-reader'][data-swa-xlsx-state='opening']")).toBeVisible();
  // Its preview made anew again: drawn anew in the frame the panel was opened from (as the page's files are when the
  // settings are saved, or SilverBullet draws an embed's content again in its widget)
  await preview.getByTestId("swa-xlsx-preview").evaluate((one) => one.setAttribute("data-drawn-before", ""));
  await regenerate();
  await expect(page.locator("#sb-main [data-testid='swa-xlsx-preview'][data-drawn-before]")).toHaveCount(0);
  await expect(preview.getByTestId("swa-xlsx-preview")).toBeVisible();
  // The workbook read at last: the panel's reader shows it
  release();
  const reader = panel.locator("[data-testid='swa-xlsx-reader'][data-swa-xlsx-state='sheet']");
  await expect(reader.getByRole("table")).toContainText("Monthly budget");
});

test("a workbook's reader in the side panel ends its read as the panel closes: nothing drawn in it once the read comes", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/budget.xlsx|Budget||{ view: preview }]]\n\nAfter\n` }, "Page", { "budget.xlsx": await BUDGET() });
  const preview = page.locator("#sb-main [data-swa-type='xlsx']");
  await expect(preview.locator("[data-testid='swa-xlsx-preview'][data-swa-xlsx-state='sheet']")).toBeVisible();
  // (The workbook's bytes held from now on, as above)
  let release!: () => void;
  const held = new Promise<void>((done) => (release = done));
  await page.route(/\/budget\.xlsx(\?.*)?$/, async (route) => {
    if (route.request().method() === "GET" && !(await route.request().allHeaders())["x-get-meta"]) await held;
    await route.continue();
  });
  // Its preview made anew (the workbook read again, held), then shown in the side panel, its reader waiting for that read
  await preview.hover();
  await preview.getByTestId("swa-more").click();
  await page.getByRole("menu").getByRole("menuitem", { name: "Regenerate preview" }).click();
  await expect(preview.locator("[data-testid='swa-xlsx-preview'][data-swa-xlsx-state='reading']")).toBeVisible();
  await preview.getByTestId("swa-more").focus();
  await page.keyboard.press("Enter");
  await page.getByRole("menu").getByRole("menuitem", { name: "Open in side panel" }).click();
  const panel = page.getByTestId("swa-side-panel");
  const opening = panel.locator("[data-testid='swa-xlsx-reader'][data-swa-xlsx-state='opening']");
  await expect(opening).toBeVisible();
  const reader = (await opening.elementHandle())!;
  // The panel closed, then the read comes: the preview drawn from it, the closed panel's reader left as it was
  await panel.getByRole("button", { name: "Close" }).click();
  await expect(panel).toHaveCount(0);
  release();
  await expect(preview.locator("[data-testid='swa-xlsx-preview'][data-swa-xlsx-state='sheet']")).toBeVisible();
  expect(await reader.getAttribute("data-swa-xlsx-state")).toBe("opening");
  expect(await reader.evaluate((one) => one.querySelector("table"))).toBeNull();
});

test("a file ExcelJS cannot read: its preview its icon and name, its reader saying so", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/bad.xlsx|||{ view: preview }]]\n\n![[${space.folder}/bad.xlsx|Bad||{ view: full }]]\n` }, "Page", { "bad.xlsx": "not a workbook" });
  const [preview, full] = [page.locator("#sb-main [data-swa-type='xlsx'][data-swa-view='preview']"), page.locator("#sb-main [data-swa-type='xlsx'][data-swa-view='full']")];
  await expect(preview.locator("[data-testid='swa-xlsx-preview'][data-swa-xlsx-state='failed'] [data-testid='swa-xlsx-preview-name']")).toHaveText("bad.xlsx");
  await expect(full.locator("[data-testid='swa-xlsx-reader'][data-swa-xlsx-state='failed'] [data-testid='swa-xlsx-reader-failed']")).toContainText("This workbook cannot be shown here");
});
