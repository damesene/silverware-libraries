// Embedded files (docs/silverware-assets.md) as a user works with them in SilverBullet, in a page and in Silverware
// Layout's grid (shared/rendered.ts, where the two meet): the "…" menu writing a
// view into the embed it is on (the same file in a grid and outside it apart), a file SilverBullet cannot draw as a card,
// a width dragged (in the page, and within a grid's cell), a PDF and a zip in a cell, a link's icon, the settings'
// card fields and a click shown in the side panel.
import type { Locator } from "@playwright/test";
import { ASSETS_SETTINGS, cursorAfter, editorLoaded, expect, gridsDrawn, handleAgainst, imageInCellEdited, MOVED_PREVIEWS, LAYOUT_SETTINGS, previewMoresAtCorner, PIXEL_PNG, runCommand, test } from "./helpers.ts";

const cell = (text: string) => `<cell>\n\n${text}\n\n</cell>`;
// What shows a PDF in its frame, whoever draws it: the browser's viewer (Silverware Assets' own type), or Silverware
// PDF's preview where that library is installed beside it (the tests' spaces have every plugin)
const PDF_SHOWN = ":is(object:visible, [data-testid='swa-pdf'], [data-testid='swa-pdf-preview'])";
const grid = (...cells: string[]) => `<grid>\n${cells.map(cell).join("\n")}\n</grid>\n`;

/** A way of showing it in the open menu's "Show as" row (Link, Card, Preview, Full), by its name */
const showAs = (page: import("@playwright/test").Page, name: string) => page.locator(`[data-testid="swa-popup"] [data-testid="swa-segment"][aria-label^="${name}"]`);

/** A view chosen in a medium's "…" menu, in its "Show as" row */
async function choose(page: import("@playwright/test").Page, frame: import("@playwright/test").Locator, view: string): Promise<void> {
  await frame.hover();
  await frame.getByTestId("swa-more").click();
  await showAs(page, view).click();
}

test("the same image at a long page's top and end, the top scrolled away: a view chosen at the end written to the end's embed", async ({ page, space }) => {
  const image = `![[${space.folder}/photo.png|Photo|120]]`;
  const filler = Array.from({ length: 200 }, (_, i) => `Line ${i + 1} of the page.`).join("\n\n");
  await space.open({ Page: `# Page\n\nTop:\n\n${image}\n\n${filler}\n\nThe end:\n\n${image}\n\nAfter it.\n` }, "Page", { "photo.png": PIXEL_PNG });
  await page.locator(".cm-scroller").evaluate((scroller) => scroller.scrollTo(0, scroller.scrollHeight));
  const last = page.locator("#sb-main [data-swa-type]").last();
  await expect(last).toBeVisible();
  // (The top's widget not drawn: the editor draws what is in view)
  await expect(page.locator("#sb-main [data-swa-type]")).toHaveCount(1);
  await choose(page, last, "Card");
  await expect.poll(() => space.saved("Page")).toBe(`# Page\n\nTop:\n\n${image}\n\n${filler}\n\nThe end:\n\n![[${space.folder}/photo.png|Photo|120|{ view: card }]]\n\nAfter it.\n`);
});

// What Silverware Assets takes of SilverBullet's editor (shared/silverbullet/position.ts): a SilverBullet changing it fails here, by name
test("SilverBullet's editor gives a widget's position: editor.posAtDOM, an embed's start, a link within it", async ({ page, space }) => {
  // (The same file twice, its embeds' texts apart: SilverBullet 2.12.1 draws one text's medium in one of its widgets alone)
  const image = (alt: string) => `![[${space.folder}/photo.png|${alt}]]`;
  const link = `[[${space.folder}/doc.pdf]]`;
  await space.open({ Page: `# Page\n\n${image("A")}\n\nSee ${link} here.\n\n${image("B")}\n` }, "Page", { "photo.png": PIXEL_PNG, "doc.pdf": "%PDF-1.4\n" });
  await expect(page.locator("#sb-main [data-swa-type]")).toHaveCount(2);
  await expect(page.locator("#sb-main [data-swa-link]")).toHaveCount(1);
  const found = await page.evaluate(async () => {
    const client = (window as unknown as { client: { editorView: { state: { doc: { toString(): string } } }; clientSystem: { localSyscall(name: string, args: unknown[]): Promise<number> } } }).client;
    // (The call the init page hands over: SilverBullet's public editor.posAtDOM)
    const posAtDOM = (node: Element) => client.clientSystem.localSyscall("editor.posAtDOM", [node]);
    const top = (element: Element) => {
      let at = element;
      while (at.parentElement && !at.parentElement.matches(".cm-content")) at = at.parentElement;
      return at;
    };
    return {
      text: client.editorView.state.doc.toString(),
      embeds: await Promise.all([...document.querySelectorAll("#sb-main [data-swa-type]")].map((frame) => posAtDOM(top(frame)))),
      link: await posAtDOM(document.querySelector("#sb-main [data-swa-link]")!),
    };
  });
  expect(found.embeds).toEqual([found.text.indexOf(image("A")), found.text.indexOf(image("B"))]);
  const linkAt = found.text.indexOf(link);
  expect(found.link).toBeGreaterThanOrEqual(linkAt);
  expect(found.link).toBeLessThan(linkAt + link.length);
});

test("the same image outside a grid and in it: a view chosen in the grid written to the grid's embed alone, shown at once", async ({ page, space }) => {
  const image = `![[${space.folder}/photo.png|Photo|120|{ view: full }]]`;
  await space.open({ Page: `# Page\n\n${image}\n\n${grid(image, "Right")}` }, "Page", { "photo.png": PIXEL_PNG });
  await gridsDrawn(page);
  const inGrid = page.locator("#sb-main [data-testid='swl-grid'] [data-swa-type]").first();
  await expect(inGrid).toHaveAttribute("data-swa-view", "full");
  await choose(page, inGrid, "Card");
  const written = `![[${space.folder}/photo.png|Photo|120|{ view: card }]]`;
  await expect.poll(() => space.saved("Page")).toBe(`# Page\n\n${image}\n\n${grid(written, "Right")}`);
  await expect(page.locator("#sb-main [data-testid='swl-grid'] [data-swa-type]").first()).toHaveAttribute("data-swa-view", "card");
  await expect(page.locator("#sb-main [data-swa-type]:not([data-testid='swl-grid'] *)").first()).toHaveAttribute("data-swa-view", "full");
  // Then the one outside the grid: written to its own embed, as the page is now (its text no longer the grid's; a
  // preview the settings' own, its view written as none)
  await choose(page, page.locator("#sb-main [data-swa-type]:not([data-testid='swl-grid'] *)").first(), "Preview");
  await expect.poll(() => space.saved("Page")).toBe(`# Page\n\n![[${space.folder}/photo.png|Photo|120]]\n\n${grid(written, "Right")}`);
});

test("an image shown full has the pointer's cursor, as a preview has, a video shown full its own", async ({ page, space }) => {
  const f = space.folder;
  await space.open(
    { Page: `# Page\n\n![[${f}/photo.png|Photo|200|{ view: full }]]\n\n![[${f}/photo.png|Small|80]]\n\n![[${f}/clip.mp4||200|{ view: full }]]\n\nAfter\n` },
    "Page",
    { "photo.png": PIXEL_PNG, "clip.mp4": "not a video" },
  );
  const cursor = (locator: Locator) => locator.evaluate((element) => getComputedStyle(element).cursor);
  const full = page.locator("#sb-main [data-swa-type='image'][data-swa-view='full'] img");
  const preview = page.locator("#sb-main [data-swa-type='image'][data-swa-view='preview'] img");
  const video = page.locator("#sb-main [data-swa-view='full'] video");
  await expect(full).toBeVisible();
  await expect(preview).toBeVisible();
  await expect(video).toHaveCount(1);
  // (A click on it does what the settings say: the pointer, as over a preview)
  expect(await cursor(preview)).toBe("pointer");
  await expect.poll(() => cursor(full)).toBe("pointer");
  // (A player's own: its controls, no click of ours)
  expect(await cursor(video)).not.toBe("pointer");
});

test("an image shown full, clicked, runs the click the settings give, as a preview's; a drag on it and its own … none", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/photo.png|Photo|200|{ view: full }]]\n\nAfter\n` }, "Page", { "photo.png": PIXEL_PNG });
  const full = page.locator("#sb-main [data-swa-type='image'][data-swa-view='full']");
  const image = full.locator("img");
  await expect(image).toBeVisible();
  // (What the click opens taken instead of opened: a tab opened with noopener tells its page nothing)
  await page.evaluate(() => {
    const opened: string[] = ((window as unknown as { swaOpened: string[] }).swaOpened = []);
    window.open = (url?: string | URL) => (opened.push(String(url)), null);
  });
  const opened = () => page.evaluate(() => (window as unknown as { swaOpened: string[] }).swaOpened);
  // A drag across it (as a width would be dragged, or text selected) opens nothing: the browser's own drag of a
  // picture held back, as a touch screen's press and move or a selection's is, so the press ends in a click on it
  await image.evaluate((img) => {
    (img as HTMLImageElement).draggable = false;
    const seen = window as unknown as { swaImageClicks: number };
    seen.swaImageClicks = 0;
    img.addEventListener("click", () => void seen.swaImageClicks++);
  });
  const box = (await image.boundingBox())!;
  await page.mouse.move(box.x + box.width / 3, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 3 + 40, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  // (Its click came, on the same picture: the guard, not the browser, kept it from opening)
  expect(await page.evaluate(() => (window as unknown as { swaImageClicks: number }).swaImageClicks)).toBe(1);
  // Its own "…": its menu, nothing opened
  await full.hover();
  await full.getByTestId("swa-more").click();
  await expect(page.getByTestId("swa-popup")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("swa-popup")).toHaveCount(0);
  expect(await opened()).toEqual([]);
  // A click on it: the file opened (the settings' default, a new tab), SilverBullet's cursor not put into its markdown
  await image.click();
  await expect.poll(opened).toEqual([`.fs/${encodeURI(`${space.folder}/photo.png`)}`]);
  await expect(page.locator("#sb-main .cm-line", { hasText: "![[" })).toHaveCount(0);
});

test("a file SilverBullet cannot draw is a card, its click opening the file in a new tab", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/archive.zip]]\n` }, "Page", { "archive.zip": "not really a zip" });
  const card = page.locator("#sb-main [data-testid='swa-card']");
  await expect(card).toHaveText("archive.zip");
  // (What the click opens taken instead of opened: a tab opened with noopener tells its page nothing)
  await page.evaluate(() => {
    const opened: string[] = ((window as unknown as { swlOpened: string[] }).swlOpened = []);
    window.open = (url?: string | URL) => (opened.push(String(url)), null);
  });
  await card.click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { swlOpened: string[] }).swlOpened)).toEqual([`.fs/${encodeURI(`${space.folder}/archive.zip`)}`]);
});

test("an image's width dragged by its handle, staying at its place, written as SilverBullet's size", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/photo.png|Photo|200|{ view: full }]]\n\nAfter\n` }, "Page", { "photo.png": PIXEL_PNG });
  const frame = page.locator("#sb-main [data-swa-type]").first();
  await expect(frame).toHaveAttribute("data-swl-width", "200");
  const left = (await frame.boundingBox())!.x;
  await frame.hover();
  const bar = page.getByTestId("swl-handle-bar");
  await expect(bar).toBeVisible();
  const box = (await bar.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => space.saved("Page")).toBe(`# Page\n\n![[${space.folder}/photo.png|Photo|260|{ view: full }]]\n\nAfter\n`);
  await expect.poll(async () => Math.round((await page.locator("#sb-main [data-swa-type]").first().boundingBox())!.x)).toBe(Math.round(left));
});

test("an image widened to the page's width by its handle: kept at that width as it snaps there, written as its pixels", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/photo.png|Photo|200|{ view: full }]]\n\nAfter\n` }, "Page", { "photo.png": PIXEL_PNG });
  const frame = page.locator("#sb-main [data-swa-type]").first();
  await expect(frame).toHaveAttribute("data-swl-width", "200");
  const text = await page.locator("#sb-main .cm-content").evaluate((content) => {
    const style = getComputedStyle(content);
    return content.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  });
  await frame.hover();
  const bar = page.getByTestId("swl-handle-bar");
  const box = (await bar.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  // (To the text's width, its right edge at the text's: the image grows to the right alone)
  await page.mouse.move(box.x + box.width / 2 + (text - 200), box.y + box.height / 2, { steps: 12 });
  // While snapped there: as wide as the text, not back at its 200 px
  await expect.poll(async () => Math.round((await frame.boundingBox())!.width)).toBeGreaterThan(text - 10);
  await page.mouse.up();
  await expect.poll(() => space.saved("Page")).toMatch(new RegExp(`photo\\.png\\|Photo\\|${Math.round(text)}\\|\\{ view: full \\}\\]\\]`));
});

test("a PDF's viewer as wide as its frame, its handle shown from beside its right edge (the viewer tells the page of no move over it)", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/doc.pdf|||{ view: full }]]\n\n![[${space.folder}/doc.pdf|Doc|200|{ view: full }]]\n\nAfter\n` }, "Page", { "doc.pdf": "%PDF-1.4\n" });
  const frames = page.locator("#sb-main [data-swa-type='pdf']");
  await expect(frames).toHaveCount(2);
  const width = async (locator: import("@playwright/test").Locator) => Math.round((await locator.boundingBox())!.width);
  // Without a size of its own: the frame's width; with one: its own
  await expect.poll(async () => (await width(frames.first().locator(PDF_SHOWN).first())) === (await width(frames.first()))).toBe(true);
  await expect.poll(() => width(frames.nth(1).locator(PDF_SHOWN).first())).toBe(200);
  // As tall as a full file's setting (480 px), not the browser's 150 px of an object: no preview's size
  await expect.poll(async () => Math.round((await frames.first().locator(PDF_SHOWN).first().boundingBox())!.height)).toBe(480);
  // From the page right of it to just beside its edge, where the bar is: shown
  const box = (await frames.first().boundingBox())!;
  await page.mouse.move(box.x + box.width + 120, box.y + box.height / 2);
  await page.mouse.move(box.x + box.width + 6, box.y + box.height / 2, { steps: 8 });
  await expect(page.getByTestId("swl-handle-bar")).toBeVisible();
});

test("an image in a grid's cell dragged within the cell: no wider than it, its quarters its guides, snapped to one written as a share that follows the cell", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n${grid(`![[${space.folder}/photo.png|Photo|100|{ view: full }]]`, "Right")}` }, "Page", { "photo.png": PIXEL_PNG });
  await gridsDrawn(page);
  const frame = page.locator("#sb-main [data-testid='swl-grid'] [data-swa-type]").first();
  await expect(frame).toHaveAttribute("data-swl-in-room", "");
  await frame.hover();
  const bar = page.getByTestId("swl-handle-bar");
  await expect(bar).toBeVisible();
  const box = (await bar.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 1000, box.y + box.height / 2, { steps: 8 });
  await expect(page.getByTestId("swl-handle-guide-label")).toContainText(["25 %", "50 %", "75 %", "100 %"]);
  await page.mouse.up();
  await expect.poll(async () => /\|Photo\|([^\]|]+)\|\{ view: full \}\]\]/.exec((await space.saved("Page")) ?? "")?.[1]).toBe("100%");
  // As wide as its cell, and again once the cell is narrower (the window narrower: the grid's columns with it)
  const widths = async () => [Math.round((await frame.boundingBox())!.width), Math.round((await page.locator("#sb-main [data-testid='swl-grid-cell']").first().boundingBox())!.width)];
  await expect.poll(async () => { const [image, cell] = await widths(); return Math.abs(image! - cell!) <= 2; }).toBe(true);
  const before = (await widths())[0]!;
  // (Narrow enough for the text, and so the grid, to be narrower than its width before)
  await page.setViewportSize({ width: 700, height: 800 });
  await expect.poll(async () => (await widths())[0]! < before - 20).toBe(true);
  await expect.poll(async () => { const [image, cell] = await widths(); return Math.abs(image! - cell!) <= 2; }).toBe(true);
});

test("a file in a grid's cell keeps its handle as the pointer goes to it across the cell (full, a preview, a PDF's preview): its menu opened by it", async ({ page, space }) => {
  await space.open(
    { Page: `# Page\n\n${grid(`![[${space.folder}/photo.png|Photo|100]]`, `![[${space.folder}/photo.png|Small||{ view: preview }]]`, `![[${space.folder}/doc.pdf|||{ view: preview }]]`)}` },
    "Page",
    { "photo.png": PIXEL_PNG, "doc.pdf": "%PDF-1.4\n" },
  );
  await gridsDrawn(page);
  const frames = page.locator("#sb-main [data-testid='swl-grid'] [data-swa-type]");
  await expect(frames).toHaveCount(3);
  const bar = page.getByTestId("swl-handle-bar");
  for (const index of [0, 1, 2]) {
    const frame = frames.nth(index);
    const box = (await frame.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect(bar).toBeVisible();
    // (Within this file at its right edge, off the grip between the grid's columns)
    await expect.poll(async () => { const one = (await bar.boundingBox())!; return one.x >= box.x && one.x + one.width <= box.x + box.width + 1; }).toBe(true);
    const handle = (await bar.boundingBox())!;
    // To the bar as a hand moves a mouse, in steps across the gap over the cell (the grid's): still this file's
    await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2, { steps: 12 });
    expect(Math.round((await bar.boundingBox())!.x)).toBe(Math.round(handle.x));
    await page.mouse.down();
    await page.mouse.up();
    await expect(page.getByTestId("swl-popup")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("swl-popup")).toHaveCount(0);
  }
});

test("a PDF and a zip in a grid's cells: the PDF's viewer as wide as its cell, the zip a card", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n${grid(`![[${space.folder}/doc.pdf]]`, `![[${space.folder}/archive.zip]]`)}` }, "Page", { "doc.pdf": "%PDF-1.4\n", "archive.zip": "zip" });
  await gridsDrawn(page);
  const cells = page.locator("#sb-main [data-testid='swl-grid-cell']");
  const pdf = cells.nth(0).locator("[data-swa-type='pdf']");
  await expect(pdf.locator("object:visible")).toHaveAttribute("data", `.fs/${encodeURI(`${space.folder}/doc.pdf`)}`);
  expect(Math.round((await pdf.boundingBox())!.width)).toBe(Math.round((await cells.nth(0).boundingBox())!.width));
  await expect(cells.nth(1).getByTestId("swa-card")).toHaveText("archive.zip");
});

test("a PDF and a zip in a grid, another cell written: their decorated rendering kept as it was, none decorated again within it", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n${grid(`![[${space.folder}/doc.pdf]]`, `![[${space.folder}/archive.zip]]`, "Right")}\nAfter\n` }, "Page", { "doc.pdf": "%PDF-1.4\n", "archive.zip": "zip" });
  await gridsDrawn(page);
  const cells = page.locator("#sb-main [data-testid='swl-grid-cell']");
  await expect(cells.nth(0).locator("[data-swa-type='pdf']")).toHaveCount(1);
  await expect(cells.nth(1).getByTestId("swa-card")).toHaveText("archive.zip");
  await page.locator("#sb-main [data-testid='swa-frame']").evaluateAll((frames) => frames.forEach((frame) => frame.setAttribute("data-test-kept", "")));
  // The third cell written: clicked, typed into, left by a click under the grid
  await cells.nth(2).getByText("Right").click();
  await expect(page.locator("#sb-main [data-testid='swl-grid-editor']")).toBeVisible();
  await page.keyboard.press("End");
  await page.keyboard.type(" typed");
  await page.locator("#sb-main .cm-line", { hasText: "After" }).click();
  await expect.poll(() => space.saved("Page")).toContain("Right typed");
  await expect(cells.nth(2)).toContainText("Right typed");
  // The same frames, none in another
  await expect(page.locator("#sb-main [data-testid='swa-frame']")).toHaveCount(2);
  await expect(page.locator("#sb-main [data-testid='swa-frame'][data-test-kept]")).toHaveCount(2);
  await expect(page.locator("#sb-main [data-testid='swa-frame'] [data-testid='swa-frame']")).toHaveCount(0);
});

test("an image and text in one grid's cell, its text written: the image's decorated rendering kept, the page under the grid not moved", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n${grid(`Some text\n\n![[${space.folder}/pic.png]]`, "Right")}\nAfter\n` }, "Page", { "pic.png": PIXEL_PNG });
  await gridsDrawn(page);
  const cell = page.locator("#sb-main [data-testid='swl-grid-cell']").first();
  await expect(cell.getByTestId("swa-frame")).toHaveCount(1);
  await cell.getByTestId("swa-frame").evaluate((frame) => frame.setAttribute("data-test-kept", ""));
  const after = page.locator("#sb-main .cm-line", { hasText: "After" });
  const below = (await after.boundingBox())!.y;
  await cell.getByText("Some text").click();
  await expect(page.locator("#sb-main [data-testid='swl-grid-editor']")).toBeVisible();
  await page.keyboard.press("End");
  await page.keyboard.type(" typed");
  await page.keyboard.press("Escape");
  await expect.poll(() => space.saved("Page")).toContain("Some text typed");
  await expect(cell).toContainText("Some text typed");
  await expect(page.locator("#sb-main [data-testid='swa-frame'][data-test-kept]")).toHaveCount(1);
  await expect(page.locator("#sb-main [data-testid='swa-frame'] [data-testid='swa-frame']")).toHaveCount(0);
  expect(Math.round((await after.boundingBox())!.y)).toBe(Math.round(below));
});

test("a file in a cell edited while another cell's write drew the grid anew, left unchanged: decorated as before, its menu there", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n${grid("Left text", `Right text\n\n![[${space.folder}/pic.png]]`)}\nAfter\n` }, "Page", { "pic.png": PIXEL_PNG });
  await gridsDrawn(page);
  const cells = page.locator("#sb-main [data-testid='swl-grid-cell']");
  await expect(cells.nth(1).getByTestId("swa-frame")).toHaveCount(1);
  // The first written by a click into the second (the grid drawn anew while the second is edited), then the second
  // left unchanged by a click back into the first
  await cells.nth(0).getByText("Left text").click();
  await expect(page.locator("#sb-main [data-testid='swl-grid-editor']")).toBeVisible();
  await page.keyboard.press("End");
  await page.keyboard.type(" typed");
  await cells.nth(1).getByText("Right text").click();
  await expect.poll(() => space.saved("Page")).toContain("Left text typed");
  await expect(cells.nth(1).getByTestId("swl-grid-editor")).toBeVisible();
  await cells.nth(0).getByText("Left text typed").click();
  await expect(cells.nth(1).getByTestId("swl-grid-editor")).toHaveCount(0);
  await expect(cells.nth(1).getByTestId("swa-frame")).toHaveCount(1);
  await expect(cells.nth(1).locator("[data-testid='swa-frame'] [data-testid='swa-frame']")).toHaveCount(0);
});

test("a link's menu stays open as another plugin registers a type (the files drawn again), its arrow the same", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\nSee [[${space.folder}/doc.pdf]] and [[${space.folder}/note.swatest]].\n` }, "Page", { "doc.pdf": "%PDF-1.4\n", "note.swatest": "x" });
  const pdf = page.locator("#sb-main [data-swa-link='pdf']");
  await expect(pdf.getByTestId("swa-link-marker")).toHaveCount(1);
  await pdf.getByTestId("swa-link-marker").click();
  await expect(page.getByTestId("swa-popup")).toBeVisible();
  // A type registered after the files were drawn, through Silverware Assets' API (the module SilverBullet loaded), as a
  // script's `silverware.assets.defineTypes` registers it
  await page.evaluate(async () => {
    type Api = { types: { register(type: unknown): () => void } };
    const url = "/.fs/Library/damesene/silverware-assets.js";
    const { api } = (await import(url)) as { api: Api };
    api.types.register({ name: "swatest", match: { kind: ["file"], ext: ["swatest"] }, icon: "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'></svg>" });
  });
  // (Drawn again: the other link of its type now)
  await expect(page.locator("#sb-main [data-swa-link='swatest']")).toHaveCount(1);
  await expect(page.getByTestId("swa-popup")).toBeVisible();
});

test("a type's icon given as file:<path> is that file of the space from its root, on a page in a folder below", async ({ page, space }) => {
  await space.open({ "Deep/Below/Page": `# Page\n\nSee [[${space.folder}/note.swatest]].\n` }, "Deep/Below/Page", { "note.swatest": "x", "icon.png": PIXEL_PNG });
  // A type registered through Silverware Assets' API (the module SilverBullet loaded), as `silverware.assets.defineTypes` does
  await page.evaluate(async (folder) => {
    type Api = { types: { register(type: unknown): () => void } };
    const url = "/.fs/Library/damesene/silverware-assets.js";
    const { api } = (await import(url)) as { api: Api };
    api.types.register({ name: "swatest", match: { kind: ["file"], ext: ["swatest"] }, icon: `file:${folder}/icon.png` });
  }, space.folder);
  const image = page.locator("#sb-main [data-swa-link='swatest'] [data-testid='swa-link-icon'] img");
  await expect(image).toHaveCount(1);
  // Loaded: the file itself, not a path read from the page's folder
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(1);
  expect(await image.evaluate((img: HTMLImageElement) => new URL(img.src).pathname)).toBe(`/.fs/${encodeURI(`${space.folder}/icon.png`)}`);
});

test("a link to a file shows its type's icon, in a grid too; a link to a page none", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\nSee [[${space.folder}/doc.pdf]] and [[${space.folder}/Other]].\n\n${grid(`In a cell [[${space.folder}/doc.pdf]]`, "Right")}`, Other: "# Other\n" }, "Page", { "doc.pdf": "%PDF-1.4\n" });
  await gridsDrawn(page);
  await expect(page.locator("#sb-main [data-swa-link='pdf'] [data-testid='swa-link-icon']")).toHaveCount(2);
  await expect(page.locator("#sb-main a", { hasText: "Other" }).getByTestId("swa-link-icon")).toHaveCount(0);
  // Its menu by the arrow after it: the link not followed, the file shown enlarged
  const url = page.url();
  await page.locator("#sb-main [data-testid='swl-grid'] [data-swa-link='pdf'] [data-testid='swa-link-marker']").click();
  await page.locator("[data-testid='swa-popup'] [data-testid='swa-menu-item']", { hasText: "Open enlarged" }).click();
  await expect(page.locator("[data-testid='swa-enlarged'] object")).toHaveAttribute("data", `.fs/${encodeURI(`${space.folder}/doc.pdf`)}`);
  expect(page.url()).toBe(url);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("swa-enlarged")).toHaveCount(0);
});

test("a preview's size the settings' (all files, a type's own), never widened by a handle, a PDF's neither", async ({ page, space }) => {
  await space.open(
    { Page: `# Page\n\n![[${space.folder}/doc.pdf|||{ view: preview }]]\n\nBetween\n\n![[${space.folder}/photo.png|Photo||{ view: preview }]]\n` },
    "Page",
    { "doc.pdf": "%PDF-1.4\n", "photo.png": PIXEL_PNG },
  );
  const pdf = page.locator("#sb-main [data-swa-type='pdf']");
  await expect(pdf.locator(PDF_SHOWN).first()).toBeVisible();
  // Beside a preview its grip for its menu alone, no width to drag: its size is the settings'
  const box = (await pdf.boundingBox())!;
  await page.mouse.move(box.x + box.width + 120, box.y + 20);
  await page.mouse.move(box.x + box.width + 6, box.y + 20, { steps: 6 });
  await pdf.hover();
  await expect(page.getByRole("button", { name: /^Where the widget stands/ })).toBeVisible();
  // A preview's width for all files, a PDF's own height
  await runCommand(page, ASSETS_SETTINGS);
  const dialog = page.getByRole("dialog", { name: "Silverware Assets", exact: true });
  await dialog.getByRole("tab", { name: "Appearance" }).click();
  await dialog.getByLabel("A preview's width (px)", { exact: true }).fill("100");
  // (A type's own in its row, opened; marked Own then)
  const pdfRow = dialog.locator('[data-swa-look="preview"] [data-swa-row-type="pdf"]');
  await pdfRow.getByTestId("swa-type-head").click();
  await dialog.getByLabel("PDF: a preview's height (px)", { exact: true }).fill("300");
  await expect(pdfRow.getByTestId("swa-type-mark")).toHaveText("Own");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  const size = async (locator: import("@playwright/test").Locator) => {
    const one = (await locator.boundingBox())!;
    return [Math.round(one.width), Math.round(one.height)];
  };
  await expect.poll(() => size(pdf.locator(PDF_SHOWN).first())).toEqual([100, 300]);
  // Its frame as wide as the preview: its "…" at the preview's corner, not at the text's right
  await pdf.hover();
  const more = (await pdf.getByTestId("swa-more").boundingBox())!;
  const shown = (await pdf.locator(PDF_SHOWN).first().boundingBox())!;
  expect(more.x + more.width).toBeLessThanOrEqual(shown.x + shown.width + 1);
  // The image within 100 × 160 (a pixel drawn as large as it fits, its ratio kept): no wider than 100
  await expect.poll(async () => (await size(page.locator("#sb-main [data-swa-type='image'] img")))[0]! <= 100).toBe(true);
});

test("a PDF's preview clicked runs the click the settings give (its viewer under a layer taking it), a full file's viewer left alone", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/doc.pdf|||{ view: preview }]]\n\n![[${space.folder}/doc.pdf|Doc||{ view: full }]]\n` }, "Page", { "doc.pdf": "%PDF-1.4\n" });
  const [preview, full] = [page.locator("#sb-main [data-swa-type='pdf'][data-swa-view='preview']"), page.locator("#sb-main [data-swa-type='pdf'][data-swa-view='full']")];
  await expect(preview.getByTestId("swa-shield")).toHaveCount(1);
  await expect(full.getByTestId("swa-shield")).toHaveCount(0);
  // (What is opened kept: a PDF in a new tab is the browser's to download in a test's)
  await page.evaluate(() => {
    const opened: string[] = [];
    (window as unknown as { opened: string[] }).opened = opened;
    window.open = ((url?: string | URL) => {
      opened.push(String(url));
      return null;
    }) as typeof window.open;
  });
  const box = (await preview.boundingBox())!;
  await page.mouse.click(box.x + box.width / 3, box.y + box.height / 2);
  await expect.poll(() => page.evaluate(() => (window as unknown as { opened: string[] }).opened.join(" "))).toContain("doc.pdf");
});

test("an image whose file is not in the space: a box of a preview's size in its place, shown full as a smaller picture, saying so; its \"…\" opens its menu", async ({ page, space }) => {
  const missing = (name: string, view: string) => `![[${space.folder}/!blobs/${name}.png|||{ view: ${view} }]]`;
  await space.open({ Page: `# Page\n\nA preview:\n\n${missing("gone", "preview")}\n\nFull:\n\n${missing("away", "full")}\n\nThere:\n\n![[${space.folder}/photo.png|||{ view: preview }]]\n` }, "Page", { "photo.png": PIXEL_PNG });
  const preview = page.locator('#sb-main [data-swa-type="image"][data-swa-view="preview"][data-swa-missing]');
  const full = page.locator('#sb-main [data-swa-type="image"][data-swa-view="full"][data-swa-missing]');
  await expect(preview.getByTestId("swa-missing")).toContainText("File not found");
  await expect(full.getByTestId("swa-missing")).toContainText("away.png");
  // (A preview's size: its height the setting's, 160 px; its label above it, the file's name, not in the box again)
  const box = (await preview.getByTestId("swa-missing").boundingBox())!;
  expect(Math.round(box.height)).toBe(160);
  expect(box.width).toBeGreaterThan(150);
  await expect(preview.getByTestId("swa-missing-name")).toBeHidden();
  expect((await full.getByTestId("swa-missing").boundingBox())!.height).toBeGreaterThan(150);
  // The file there drawn as ever
  await expect(page.locator('#sb-main [data-swa-type="image"]:not([data-swa-missing]) img[data-testid="swa-medium"]')).toBeVisible();
  await preview.hover();
  await preview.getByTestId("swa-more").click();
  await expect(showAs(page, "Card")).toBeVisible();
  await page.keyboard.press("Escape");
  await full.hover();
  await full.getByTestId("swa-more").click();
  await expect(showAs(page, "Preview")).toBeVisible();
});

test("a preview's label: its alt text above by default (else its name), then the name dragged under it and the size on, in the settings", async ({ page, space }) => {
  await space.open(
    { Page: `# Page\n\n![[${space.folder}/photo.png|Photo||{ view: preview }]]\n\nBetween\n\n![[${space.folder}/doc.pdf|||{ view: preview }]]\n` },
    "Page",
    { "doc.pdf": "%PDF-1.4\n", "photo.png": PIXEL_PNG },
  );
  const image = page.locator("#sb-main [data-swa-type='image']");
  const pdf = page.locator("#sb-main [data-swa-type='pdf']");
  await expect(image.getByTestId("swa-label-above")).toHaveText("Photo");
  await expect(pdf.getByTestId("swa-label-above")).toHaveText("doc.pdf");
  // (The type's icon first, before the alt text)
  await expect(pdf.locator("[data-testid='swa-label-above'] > [data-testid='swa-label-icon'] svg")).toBeVisible();
  // (No dot between the icon and the text after it, as a card has none)
  expect(await pdf.locator("[data-testid='swa-label-above'] > [data-testid='swa-label-icon'] + span").evaluate((one) => getComputedStyle(one, "::before").content)).toBe("none");
  await expect(page.locator("#sb-main [data-testid='swa-label-below']")).toHaveCount(0);
  // Its "…" at the preview's corner, under the line above it
  await image.hover();
  const label = (await image.getByTestId("swa-label-above").boundingBox())!;
  const more = (await image.getByTestId("swa-more").boundingBox())!;
  expect(more.y).toBeGreaterThanOrEqual(label.y + label.height);
  // In the settings: the name dragged under the preview, the size on
  await runCommand(page, ASSETS_SETTINGS);
  const dialog = page.getByRole("dialog", { name: "Silverware Assets", exact: true });
  await dialog.getByRole("tab", { name: "Appearance" }).click();
  // (The preview's view of Appearance: a full file's has a label of its own)
  const previewLook = dialog.locator('[data-swa-look="preview"]');
  const chip = (field: string) => previewLook.locator(`[data-testid="swa-label-edit"] [data-testid="swa-sample-chip"][data-swa-field="${field}"]`);
  // (The label under the size: scrolled to)
  await previewLook.getByTestId("swa-label-edit").scrollIntoViewIfNeeded();
  // The name's chip dragged from the row of those not shown to the place under the sample: shown there
  await expect(previewLook.locator('[data-testid="swa-label-edit-list"][data-swa-place="off"] [data-testid="swa-sample-chip"][data-swa-field="name"]')).toBeVisible();
  const from = (await chip("name").boundingBox())!;
  const below = (await previewLook.locator('[data-testid="swa-label-edit-list"][data-swa-place="below"]').boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(below.x + 8, below.y + below.height / 2, { steps: 12 });
  await page.mouse.up();
  const line = (place: string) => previewLook.locator(`[data-testid="swa-label-edit-list"][data-swa-place="${place}"] [data-testid="swa-sample-value"]`);
  await expect(line("below")).toHaveText(["lake.jpg"]);
  // A click on a chip not shown shows it where it was (the size under the preview): the sample shows it at once
  await chip("size").click();
  await expect(line("below")).toHaveText(["lake.jpg", "2.4 MB"]);
  // A property shown, pointed at: its name over its value, its ×
  const name = previewLook.locator('[data-testid="swa-label-edit"] [data-testid="swa-sample-item"][data-swa-field="name"]');
  await name.hover();
  await expect(name.getByTestId("swa-sample-tag")).toBeVisible();
  await expect(name.getByTestId("swa-sample-tag")).toHaveText("Name");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  // The image: its alt text above, its name and size under it; the PDF without alt text: its name once, under it
  await expect(image.getByTestId("swa-label-above")).toHaveText("Photo");
  await expect(image.getByTestId("swa-label-below")).toHaveAttribute("title", /^photo\.png · \d+ B$/);
  // (Its line above its icon alone)
  await expect(pdf.getByTestId("swa-label-above")).toHaveText("");
  await expect(pdf.locator("[data-testid='swa-label-above'] > [data-testid='swa-label-icon']")).toBeVisible();
  await expect(pdf.getByTestId("swa-label-below")).toHaveAttribute("title", "doc.pdf · 9 B");
  await expect.poll(() => space.config()).toContain('field = "name"');
});

test("a full file's label: none by default; its alt text turned on in Appearance's Full, shown above it", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/photo.png|Photo|60|{ view: full }]]\n` }, "Page", { "photo.png": PIXEL_PNG });
  const image = page.locator("#sb-main [data-swa-type='image']");
  await expect(image).toHaveAttribute("data-swa-view", "full");
  await expect(image.getByTestId("swa-label-above").or(image.getByTestId("swa-label-below"))).toHaveCount(0);
  await runCommand(page, ASSETS_SETTINGS);
  const dialog = page.getByRole("dialog", { name: "Silverware Assets", exact: true });
  await dialog.getByRole("tab", { name: "Appearance" }).click();
  await dialog.getByTestId("swa-settings-looks").getByRole("radio").filter({ hasText: "Full" }).click();
  const full = dialog.locator('[data-swa-look="full"]');
  await full.locator('[data-testid="swa-label-edit"] [data-testid="swa-sample-chip"][data-swa-field="alt"]').click();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator("#sb-main [data-swa-type='image'] [data-testid='swa-label-above']")).toHaveText("Photo");
});

test("files in a grid's cell being edited drawn as in the page: an image's preview, a PDF; its menu writes into the cell, an Alt+click shows its markdown", async ({ page, space }) => {
  const text = `Text\n\n![[${space.folder}/a.png|A|60x40|{ view: preview }]]\n\n![[${space.folder}/doc.pdf]]`;
  await space.open({ Page: `# Page\n\n${grid(text, "Right")}` }, "Page", { "a.png": PIXEL_PNG, "doc.pdf": "%PDF-1.4\n" });
  await gridsDrawn(page);
  const field = page.locator("#sb-main [data-testid='swl-grid-editor']");
  await editorLoaded(page);
  await page.locator("#sb-main [data-testid='swl-grid-cell']").first().getByText("Text").click();
  await expect(field.locator(".cm-content")).toBeVisible();
  const preview = field.locator("[data-testid='swe-embed'] [data-swa-type='image'][data-swa-view='preview']");
  await expect(preview).toBeVisible();
  await expect(field.locator(`[data-testid="swe-embed"] [data-swa-type='pdf'] ${PDF_SHOWN}`).first()).toBeVisible();
  // (The page's rules of what is drawn put into the field's own root: the preview its size there as in the page)
  await expect.poll(() => field.locator("style[data-swe-page-styles]").evaluate((style) => style.textContent ?? "")).toContain("swa-");
  const box = (await preview.boundingBox())!;
  expect(box.height).toBeLessThan(200);
  // Its menu as in the page, what is chosen written into the cell's text (the cell kept open)
  await preview.hover();
  await preview.getByTestId("swa-more").click();
  await page.locator('[data-testid="swa-popup"] [data-testid="swa-segment"][aria-label^="Full"]').click();
  await expect(field).toHaveCount(1);
  const full = field.locator("[data-testid='swe-embed'] [data-swa-type='image'][data-swa-view='full']");
  await expect(full).toBeVisible();
  // An Alt+click: its markdown shown, the view written in it (a preview the settings' own: full written)
  await full.click({ modifiers: ["Alt"] });
  await expect(full).toHaveCount(0);
  await expect(field.locator(".cm-line", { hasText: "a.png" })).toHaveText(`![[${space.folder}/a.png|A|60x40|{ view: full }]]`);
  await page.keyboard.press("Escape");
  await expect(page.locator("#sb-main [data-testid='swl-grid-editor']")).toHaveCount(0);
  await expect.poll(() => space.saved("Page")).toContain(`![[${space.folder}/a.png|A|60x40|{ view: full }]]`);
});

test("an image in a grid's cell being edited: its handle inside it, dragged to a quarter written into the cell as a share, aligned by its menu; the cell kept open", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n${grid(`Text\n\n![[${space.folder}/photo.png|Photo|100|{ view: full }]]`, "Right")}` }, "Page", { "photo.png": PIXEL_PNG });
  await gridsDrawn(page);
  const field = page.locator("#sb-main [data-testid='swl-grid-editor']");
  await editorLoaded(page);
  await page.locator("#sb-main [data-testid='swl-grid-cell']").first().getByText("Text").click();
  await expect(field.locator(".cm-content")).toBeVisible();
  const frame = field.locator("[data-testid='swe-embed'] [data-swa-type='image']");
  await expect(frame).toHaveAttribute("data-swl-width", "100");
  await expect(frame).toHaveAttribute("data-swl-in-room", "");
  const box = (await frame.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const bar = page.getByTestId("swl-handle-bar");
  await expect(bar).toBeVisible();
  // (Within the file at its right edge, as in the cell drawn)
  await expect.poll(async () => { const one = (await bar.boundingBox())!; return one.x >= box.x && one.x + one.width <= box.x + box.width + 1; }).toBe(true);
  const handle = (await bar.boundingBox())!;
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2, { steps: 4 });
  await page.mouse.down();
  await page.mouse.move(handle.x + 1000, handle.y + handle.height / 2, { steps: 8 });
  await expect(page.getByTestId("swl-handle-guide-label")).toContainText(["25 %", "50 %", "75 %", "100 %"]);
  await page.mouse.up();
  // Written into the field's text, the cell still edited
  await expect(field.locator(".cm-content")).toBeVisible();
  await expect(field.locator("[data-testid='swe-embed'] [data-swa-type='image']")).toHaveAttribute("data-swl-width", "100%");
  // Its menu by its grip: Align right, written into its metadata there
  const again = (await field.locator("[data-testid='swe-embed'] [data-swa-type='image']").boundingBox())!;
  await page.mouse.move(again.x + again.width / 2, again.y + again.height / 2);
  await expect(bar).toBeVisible();
  const grip = (await bar.boundingBox())!;
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2, { steps: 4 });
  await page.mouse.down();
  await page.mouse.up();
  await page.locator("[data-testid='swl-popup'] [data-testid='swl-segment'][title='Right']").click();
  await expect(field.locator("[data-testid='swe-embed'] [data-swa-type='image']")).toHaveAttribute("data-swl-align", "right");
  await expect(field.locator(".cm-content")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#sb-main [data-testid='swl-grid-editor']")).toHaveCount(0);
  await expect.poll(() => space.saved("Page")).toContain(`![[${space.folder}/photo.png|Photo|100%|{ view: full, align: right }]]`);
});

test("an image's handle menu in a grid's cell being edited: Esc closes the menu alone, the cell still edited; the next Esc leaves it", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n${grid(`Text\n\n![[${space.folder}/photo.png|Photo|100]]`, "Right")}` }, "Page", { "photo.png": PIXEL_PNG });
  await gridsDrawn(page);
  const field = page.locator("#sb-main [data-testid='swl-grid-editor']");
  // (Its field CodeMirror's once Silverware Editor has loaded it)
  await editorLoaded(page);
  await page.locator("#sb-main [data-testid='swl-grid-cell']").first().getByText("Text").click();
  await expect(field.locator(".cm-content")).toBeVisible();
  const frame = field.locator("[data-testid='swe-embed'] [data-swa-type='image']");
  const box = (await frame.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const bar = page.getByTestId("swl-handle-bar");
  await expect(bar).toBeVisible();
  const grip = (await bar.boundingBox())!;
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2, { steps: 4 });
  await page.mouse.down();
  await page.mouse.up();
  const menu = page.getByTestId("swl-popup");
  await expect(menu).toBeVisible();
  // (The menu takes the focus as it opens, the core's menus all do, so its Esc is its own: this pins the outcome; the
  // stack's rule for an overlay opened at a companion while the cell keeps the focus is its unit test's)
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(field.locator(".cm-content")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(field).toHaveCount(0);
});

test("Clean up previews takes away the previews kept of files gone and of versions gone", async ({ page, space }) => {
  // (Written before the page is opened: SilverBullet lists the files it knows as it starts, as it knows those it writes)
  await space.writeKept("gone.pdf.1731600000000-4.webp", "kept");
  await space.writeKept("doc.pdf.1731500000000-9.webp", "an older version's");
  await space.open({ Page: `# Page\n\n![[${space.folder}/doc.pdf]]\n` }, "Page", { "doc.pdf": "%PDF-1.4\n" });
  await runCommand(page, "Silverware Assets: Clean up previews");
  await expect.poll(() => space.kept("gone.pdf.1731600000000-4.webp")).toBe(false);
  await expect.poll(() => space.kept("doc.pdf.1731500000000-9.webp")).toBe(false);
});

test("a grid far down the page, drawn as it is scrolled to while another grid is drawn already: its files decorated", async ({ page, space }) => {
  const filler = Array.from({ length: 150 }, (_, i) => `Line ${i + 1}`).join("\n\n");
  await space.open(
    { Page: `# Page\n\n${grid("Top left", "Top right")}\n${filler}\n\n${grid(`![[${space.folder}/doc.pdf|||{ view: preview }]]`, "Right")}\nEnd\n` },
    "Page",
    { "doc.pdf": "%PDF-1.4\n" },
  );
  await gridsDrawn(page);
  await page.locator("#sb-main .cm-scroller").evaluate((scroller) => (scroller.scrollTop = scroller.scrollHeight));
  // (Drawn by SilverBullet as it comes into view, told to Silverware Assets once it is in the page)
  await expect(page.locator("#sb-main [data-testid='swl-grid-cell'] [data-swa-type='pdf'][data-swa-view='preview']")).toHaveCount(1);
});

test("a preview in a grid's cell is not drawn anew as text above the grid is typed (its place in the page moving)", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\nAbove\n\n${grid(`![[${space.folder}/a.png|A|60x40|{ view: preview }]]`, "Right")}\nAfter\n` }, "Page", { "a.png": PIXEL_PNG });
  await gridsDrawn(page);
  const preview = page.locator("#sb-main [data-testid='swl-grid'] [data-swa-type='image'] [data-testid='swa-label-above']").first();
  await expect(preview).toBeVisible();
  await preview.evaluate((element) => element.setAttribute("data-test-first", ""));
  await page.locator("#sb-main .cm-line", { hasText: "Above" }).click();
  await page.keyboard.press("End");
  await page.keyboard.type(" typed", { delay: 50 });
  await expect.poll(() => space.saved("Page")).toContain("Above typed");
  // (The grid told its new places meanwhile: the same preview's element still there)
  await page.waitForTimeout(500);
  await expect(page.locator("#sb-main [data-testid='swl-grid'] [data-test-first]")).toHaveCount(1);
});

test("a preview in a grid's cell: the pointer on it, its own grip shown, which opens its menu and drags nothing", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n${grid(`![[${space.folder}/a.png|A|60x40|{ view: preview }]]`, "Right")}\nAfter\n` }, "Page", { "a.png": PIXEL_PNG });
  await gridsDrawn(page);
  const preview = page.locator("#sb-main [data-testid='swl-grid'] [data-swa-type='image']");
  await expect(preview).toBeVisible();
  // The grid's menu open first: closed as the handle goes to the preview, so a press there opens the preview's
  await page.locator("#sb-main [data-testid='swl-grid-cell']").nth(1).hover();
  await page.getByTestId("swl-handle-bar").click();
  await expect(page.getByTestId("swl-popup")).toBeVisible();
  await preview.hover();
  await expect(page.getByTestId("swl-popup")).toHaveCount(0);
  const bar = page.getByTestId("swl-handle-bar");
  await expect(bar).toBeVisible();
  const handle = (await bar.boundingBox())!;
  const box = (await preview.boundingBox())!;
  // Beside the preview, not the grid
  expect(Math.abs(handle.x - (box.x + box.width))).toBeLessThan(20);
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  // A press opens its menu at once: Align alone, no width to take off
  await expect(page.getByTestId("swl-popup")).toBeVisible();
  await page.mouse.move(handle.x + handle.width / 2 + 60, handle.y + handle.height / 2, { steps: 6 });
  await page.mouse.up();
  expect(Math.round((await preview.boundingBox())!.width)).toBe(Math.round(box.width));
  await expect(page.locator("[data-testid='swl-popup'] [data-testid='swl-menu-item']", { hasText: "Width" })).toHaveCount(0);
  // Esc closes it; a plain click on the grip opens it again
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("swl-popup")).toHaveCount(0);
  await preview.hover();
  await page.getByTestId("swl-handle-bar").click();
  await expect(page.getByTestId("swl-popup")).toBeVisible();
  await page.locator("[data-testid='swl-popup'] [data-testid='swl-segment'][title='Center']").click();
  await expect.poll(() => space.saved("Page")).toMatch(/\|A\|60x40\|\{ [^}]*align: center[^}]*\}\]\]/);
});

test("a file aligned right: its handle beside its left edge shown as the pointer comes to it from the left", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/a.png|Photo|200|{ align: right }]]\n\nAfter\n` }, "Page", { "a.png": PIXEL_PNG });
  // (Once aligned, Silverware Layout's mark on it; measured as drawn: shown, it may be drawn anew a moment later, the one
  // seen gone before its box was read)
  const image = page.locator("#sb-main [data-swa-type='image'][data-swl-align='right']");
  await expect(image).toBeVisible();
  let measured: { x: number; y: number; width: number; height: number } | null = null;
  await expect.poll(async () => (measured = await image.boundingBox())).not.toBeNull();
  const box = measured!;
  // From the text's left, over the empty line, to just left of the image's left edge: no widget there but its handle's place
  await page.mouse.move(box.x - 200, box.y + box.height / 2);
  await page.mouse.move(box.x - 8, box.y + box.height / 2, { steps: 10 });
  await expect(page.getByTestId("swl-handle-bar")).toBeVisible();
  const handle = (await page.getByTestId("swl-handle-bar").boundingBox())!;
  expect(handle.x + handle.width).toBeLessThanOrEqual(box.x);
});

test("a file aligned right from its handle's menu: written in its embed, at the text's right edge; its handle at its left edge widens it to the left", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\nText above.\n\n![[${space.folder}/a.png|Photo|200|{ view: full }]]\n\nText under.\n` }, "Page", { "a.png": PIXEL_PNG });
  const image = page.locator("#sb-main [data-swa-type='image']");
  await expect(image).toBeVisible();
  const content = page.locator("#sb-main .cm-content");
  const textRight = await content.evaluate((one) => one.getBoundingClientRect().right - parseFloat(getComputedStyle(one).paddingRight));
  const textLeft = await content.evaluate((one) => one.getBoundingClientRect().left + parseFloat(getComputedStyle(one).paddingLeft));
  // At the left by default
  expect(Math.round((await image.boundingBox())!.x)).toBe(Math.round(textLeft));
  await image.hover();
  await page.getByTestId("swl-handle-bar").click();
  await expect(page.locator("[data-testid='swl-popup'] [data-testid='swl-segment'][title='Left (default)']")).toBeVisible();
  // (Its own menu offers no alignment)
  await page.locator("[data-testid='swl-popup'] [data-testid='swl-segment'][title='Right']").click();
  await expect.poll(() => space.saved("Page")).toContain(`![[${space.folder}/a.png|Photo|200|{ view: full, align: right }]]`);
  const rightEdge = async () => {
    const box = (await image.boundingBox())!;
    return Math.round(box.x + box.width);
  };
  await expect.poll(rightEdge).toBe(Math.round(textRight));
  // Its handle beside its left edge; dragged to the left, wider, its right edge where it was
  await image.hover();
  const bar = page.getByTestId("swl-handle-bar");
  await expect(bar).toBeVisible();
  const handle = (await bar.boundingBox())!;
  expect(handle.x + handle.width).toBeLessThanOrEqual((await image.boundingBox())!.x);
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + handle.width / 2 - 80, handle.y + handle.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => Math.round((await image.boundingBox())!.width)).toBe(280);
  expect(await rightEdge()).toBe(Math.round(textRight));
  await expect.poll(() => space.saved("Page")).toContain("|Photo|280|{ view: full, align: right }]]");
});

test("a card's icon hidden in the settings: the small arrow after its name within the card still opens its menu, on a narrow page too", async ({ page, space }) => {
  const name = "17946506159461442418238509537.zip";
  await space.open({ Page: `# Page\n\n![[${space.folder}/${name}]]\n` }, "Page", { [name]: "zip" });
  await expect(page.locator("#sb-main [data-testid='swa-card']")).toBeVisible();
  await runCommand(page, ASSETS_SETTINGS);
  const dialog = page.getByRole("dialog", { name: "Silverware Assets", exact: true });
  await dialog.getByRole("tab", { name: "Appearance" }).click();
  await dialog.getByRole("radio", { name: "Card" }).click();
  const look = dialog.locator('[data-swa-look="card"]');
  await look.locator('[data-testid="swa-sample-item"][data-swa-field="icon"]').hover();
  await look.locator('[data-testid="swa-sample-item"][data-swa-field="icon"] [data-testid="swa-sample-remove"]').click();
  // (In the sample, the arrow in its place, which cannot be hidden)
  await expect(look.locator('[data-testid="swa-card"] [data-testid="swa-sample-item"][data-swa-field="marker"] [data-testid="swa-sample-remove"]')).toHaveCount(0);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  // No "…" beside the card: the arrow its last part, within it and within its frame on a phone's width (its long name cut instead)
  const frame = page.locator("#sb-main [data-swa-type='archive']");
  const marker = frame.locator("[data-testid='swa-card'] > [data-testid='swa-card-marker']:last-child");
  await expect(marker).toBeVisible();
  await expect(frame.getByTestId("swa-more")).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 800 });
  await expect.poll(async () => {
    const [m, f] = [(await marker.boundingBox())!, (await frame.boundingBox())!];
    return m.x + m.width <= f.x + f.width;
  }).toBe(true);
  const url = page.url();
  await marker.click();
  await expect(showAs(page, "Preview")).toBeVisible();
  expect(page.url()).toBe(url);
});

test("a link's icon hidden in the settings: the small arrow after the link still opens its menu, the link not followed", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\nSee [[${space.folder}/doc.pdf]] for the numbers.\n` }, "Page", { "doc.pdf": "%PDF-1.4\n" });
  const link = page.locator("#sb-main [data-swa-link='pdf']");
  await expect(link.getByTestId("swa-link-icon")).toBeVisible();
  await runCommand(page, ASSETS_SETTINGS);
  const dialog = page.getByRole("dialog", { name: "Silverware Assets", exact: true });
  await dialog.getByRole("tab", { name: "Appearance" }).click();
  await dialog.getByRole("radio", { name: "Link" }).click();
  const look = dialog.locator('[data-swa-look="link"]');
  await look.locator('[data-testid="swa-sample-item"][data-swa-field="icon"]').hover();
  await look.locator('[data-testid="swa-sample-item"][data-swa-field="icon"] [data-testid="swa-sample-remove"]').click();
  // (In the sample, the arrow in its place, which cannot be hidden)
  await expect(look.locator('[data-testid="swa-sample-item"][data-swa-field="marker"] [data-testid="swa-sample-remove"]')).toHaveCount(0);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => space.config()).toMatch(/link[^\n]*fields = \{\}/);
  // The arrow after the link's text, its icon gone; its menu opened, the page the same
  const marker = link.locator(":scope > [data-testid='swa-link-marker']:last-child");
  await expect(marker).toBeVisible();
  await expect(link.getByTestId("swa-link-icon")).toHaveCount(0);
  const url = page.url();
  await marker.click();
  await expect(showAs(page, "Full")).toBeVisible();
  expect(page.url()).toBe(url);
  // Read again from Library/Config as the page loads anew (an empty list comes back from it as an empty table): still hidden
  await page.reload();
  await expect(link.locator(":scope > [data-testid='swa-link-marker']:last-child")).toBeVisible();
  await expect(link.getByTestId("swa-link-icon")).toHaveCount(0);
});

/** A file's menu opened from its "…" (a link's from the arrow after it), its Rename… pressed: its dialog */
async function openRename(page: import("@playwright/test").Page, trigger: import("@playwright/test").Locator): Promise<import("@playwright/test").Locator> {
  await trigger.click();
  await page.locator("[data-testid='swa-popup'] [data-testid='swa-menu-item']", { hasText: "Rename…" }).click();
  const dialog = page.getByRole("dialog", { name: "Rename", exact: true });
  await expect(dialog).toBeVisible();
  return dialog;
}

test("Rename… of an embedded file: its title written, its file renamed from it, a link to it in another page following", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/photo.png|Photo|120]]\n`, Other: `See [[${space.folder}/photo.png]] here.\n` }, "Page", { "photo.png": PIXEL_PNG });
  const image = page.locator("#sb-main [data-swa-type='image']");
  await expect(image).toBeVisible();
  await image.hover();
  const dialog = await openRename(page, image.getByTestId("swa-more"));
  await expect(dialog.getByLabel("Title", { exact: true })).toHaveValue("Photo");
  await expect(dialog.getByLabel("File name", { exact: true })).toHaveValue("photo");
  await dialog.getByLabel("Title", { exact: true }).fill("Holiday: 2026");
  await dialog.getByTestId("swa-rename-from-title").click();
  await expect(dialog.getByLabel("File name", { exact: true })).toHaveValue("Holiday 2026");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => space.saved("Page")).toBe(`# Page\n\n![[${space.folder}/Holiday 2026.png|Holiday: 2026|120]]\n`);
  await expect.poll(() => space.saved("Other")).toContain(`[[${space.folder}/Holiday 2026.png]]`);
  expect([space.hasFile("Holiday 2026.png"), space.hasFile("photo.png")]).toEqual([true, false]);
});

test("Rename… of an image in a grid's cell being edited: the dialog the cell's (opened from it), the cell kept open while it shows, its title written into the cell", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n${grid(`Text\n\n![[${space.folder}/photo.png|Photo|100|{ view: full }]]`, "Right")}` }, "Page", { "photo.png": PIXEL_PNG });
  await gridsDrawn(page);
  const field = page.locator("#sb-main [data-testid='swl-grid-editor']");
  // (Its field CodeMirror's once Silverware Editor has loaded it)
  await editorLoaded(page);
  await page.locator("#sb-main [data-testid='swl-grid-cell']").first().getByText("Text").click();
  await expect(field.locator(".cm-content")).toBeVisible();
  const image = field.locator("[data-testid='swe-embed'] [data-swa-type='image']");
  await image.hover();
  const dialog = await openRename(page, image.getByTestId("swa-more"));
  await expect(dialog.getByLabel("Title", { exact: true })).toBeFocused();
  // (Its focus in the dialog is not the cell left: the cell still edited under it)
  await expect(field).toHaveCount(1);
  await dialog.getByLabel("Title", { exact: true }).fill("Holiday");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(field.locator(".cm-content")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(field).toHaveCount(0);
  await expect.poll(() => space.saved("Page")).toContain(`![[${space.folder}/photo.png|Holiday|100|{ view: full }]]`);
});

test("Rename… takes an embed's title off by its ×, the file left as it is; a link's text set the same way", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/photo.png|Photo|60]]\n\nSee [[${space.folder}/doc.pdf|the doc]] here.\n` }, "Page", { "photo.png": PIXEL_PNG, "doc.pdf": "%PDF-1.4\n" });
  const image = page.locator("#sb-main [data-swa-type='image']");
  await expect(image).toBeVisible();
  await image.hover();
  let dialog = await openRename(page, image.getByTestId("swa-more"));
  await dialog.getByTestId("swa-rename-clear").click();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect.poll(() => space.saved("Page")).toContain(`![[${space.folder}/photo.png||60]]`);
  expect(space.hasFile("photo.png")).toBe(true);
  // A link: its text, Enter saving
  dialog = await openRename(page, page.locator("#sb-main [data-swa-link='pdf'] [data-testid='swa-link-marker']"));
  await expect(dialog.getByLabel("Text", { exact: true })).toHaveValue("the doc");
  await dialog.getByLabel("Text", { exact: true }).fill("the numbers");
  await dialog.getByLabel("Text", { exact: true }).press("Enter");
  await expect.poll(() => space.saved("Page")).toContain(`See [[${space.folder}/doc.pdf|the numbers]] here.`);
  expect(space.hasFile("doc.pdf")).toBe(true);
});

test("Delete file… in a file's menu: asked in SilverBullet's dialog, the file deleted, its embed taken out and a link to it its text", async ({ page, space }) => {
  const embed = `![[${space.folder}/archive.zip]]`;
  const link = `[[${space.folder}/doc.pdf|the doc]]`;
  await space.open({ Page: `# Page\n\n${embed}\n\nSee ${link} here.\n` }, "Page", { "archive.zip": "zip", "doc.pdf": "%PDF-1.4\n" });
  const confirm = page.locator(".sb-modal-box, .sb-modal").filter({ hasText: "Delete the file" });
  // The card's menu (the arrow after its name): Delete file…, declined first
  const card = page.locator("#sb-main [data-swa-type='archive'] [data-testid='swa-card']");
  await card.getByTestId("swa-card-marker").click();
  await page.locator("[data-testid='swa-popup'] [data-testid='swa-menu-item']", { hasText: "Delete file…" }).click();
  await expect(confirm).toContainText("The file itself is deleted, not only this embed: it cannot be brought back.");
  await confirm.getByRole("button", { name: /Cancel/ }).click();
  await expect(confirm).toHaveCount(0);
  expect(space.hasFile("archive.zip")).toBe(true);
  // Then confirmed: gone, the file and its embed
  await card.getByTestId("swa-card-marker").click();
  await page.locator("[data-testid='swa-popup'] [data-testid='swa-menu-item']", { hasText: "Delete file…" }).click();
  await expect(confirm).toBeVisible();
  await confirm.locator("button").last().click();
  await expect.poll(() => space.hasFile("archive.zip")).toBe(false);
  await expect.poll(() => space.saved("Page")).toBe(`# Page\n\nSee ${link} here.\n`);
  // A link's menu: the file deleted, the link its text
  await page.locator("#sb-main [data-swa-link='pdf'] [data-testid='swa-link-marker']").click();
  await page.locator("[data-testid='swa-popup'] [data-testid='swa-menu-item']", { hasText: "Delete file…" }).click();
  await expect(confirm).toContainText("This link is replaced by its text.");
  await confirm.locator("button").last().click();
  await expect.poll(() => space.hasFile("doc.pdf")).toBe(false);
  await expect.poll(() => space.saved("Page")).toBe("# Page\n\nSee the doc here.\n");
});

test("Remove from page in an embed's menu: its markdown taken out, its file left; an image of the web too, which has no Delete file…", async ({ page, space }) => {
  const url = "https://images.example.test/pics/cat.svg";
  // (An image large enough to point at its "…")
  await page.route(url, (route) => route.fulfill({ status: 200, contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="#888"/></svg>' }));
  await space.open({ Page: `# Page\n\n![](${url})\n\n![[${space.folder}/photo.png|Photo||{ view: preview }]]\n\nEnd\n` }, "Page", { "photo.png": PIXEL_PNG });
  const item = (text: string) => page.locator("[data-testid='swa-popup'] [data-testid='swa-menu-item']", { hasText: text });
  // The web's image: removed, nothing to delete
  const web = page.locator(`#sb-main [data-swa-type]:has(img[src="${url}"])`);
  await web.hover();
  await web.getByTestId("swa-more").click();
  await expect(item("Delete file…")).toHaveCount(0);
  await item("Remove from page").click();
  await expect.poll(() => space.saved("Page")).toBe(`# Page\n\n![[${space.folder}/photo.png|Photo||{ view: preview }]]\n\nEnd\n`);
  // A file of the space: its embed removed, the file kept
  const photo = page.locator("#sb-main [data-swa-type='image']");
  await photo.hover();
  await photo.getByTestId("swa-more").click();
  await expect(item("Delete file…")).toHaveCount(1);
  await item("Remove from page").click();
  await expect.poll(() => space.saved("Page")).toBe("# Page\n\nEnd\n");
  expect(space.hasFile("photo.png")).toBe(true);
});

test("files zoom with the font where asked: a file shown full at its own size, one of a width, a preview, by This device's share of All pages; the … keeps its size", async ({ page, space }) => {
  const svg = (w: number, h: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#888"/></svg>`;
  await space.open(
    { Page: `# Page\n\n![[${space.folder}/own.svg|||{ view: full }]]\n\n![[${space.folder}/wide.svg||300|{ view: full }]]\n\n![[${space.folder}/own.svg|||{ view: preview }]]\n\n![[${space.folder}/huge.svg|||{ view: full }]]\n\nEnd\n` },
    "Page",
    { "own.svg": svg(200, 100), "wide.svg": svg(600, 300), "huge.svg": svg(3000, 1000) },
  );
  // (An image wider than the text: as wide as the text, at any scale)
  const huge = page.locator(`#sb-main [data-swa-type='image'][data-swa-view='full'] img[src*="huge.svg"]`);
  const textWidth = () => page.locator("#sb-main .cm-line", { hasText: "End" }).evaluate((line) => Math.round(line.getBoundingClientRect().width));
  const own = page.locator(`#sb-main [data-swa-type='image'][data-swa-view='full']:not([data-swl-width]) img[src*="own.svg"]`);
  const wide = page.locator(`#sb-main [data-swa-type='image'][data-swl-width] img`);
  const preview = page.locator(`#sb-main [data-swa-type='image'][data-swa-view='preview'] img`);
  const box = async (locator: import("@playwright/test").Locator) => {
    const b = (await locator.boundingBox())!;
    return { width: Math.round(b.width), height: Math.round(b.height) };
  };
  await expect.poll(async () => (await box(own)).width).toBe(200);
  await expect.poll(async () => (await box(wide)).width).toBe(300);
  const textAt100 = await textWidth();
  expect(Math.abs((await box(huge)).width - textAt100)).toBeLessThanOrEqual(12);
  const previewHeight = (await box(preview)).height;
  // All pages 18 px, This device 27 px: the files at 150 %
  await runCommand(page, LAYOUT_SETTINGS);
  const dialog = page.getByRole("dialog", { name: "Silverware Layout", exact: true });
  await dialog.getByRole("tab", { name: "Font" }).click();
  await dialog.getByRole("spinbutton", { name: "Font size in px", exact: true }).fill("18");
  await dialog.getByRole("checkbox", { name: "Files zoom with the text" }).check();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);
  // This device zoomed by Ctrl + scroll over the text, a pixel a notch: 27 px
  const text = (await page.locator("#sb-main .cm-line").first().boundingBox())!;
  await page.mouse.move(text.x + 10, text.y + text.height / 2);
  await page.keyboard.down("Control");
  for (let i = 0; i < 9; i++) await page.mouse.wheel(0, -100);
  await page.keyboard.up("Control");
  await expect(page.getByTestId("swl-zoom-label")).toHaveText("Font size 27 px");
  await expect.poll(async () => (await box(own)).width).toBe(300);
  expect((await box(own)).height).toBe(150);
  await expect.poll(async () => (await box(wide)).width).toBe(450);
  expect((await box(preview)).height).toBe(Math.round(previewHeight * 1.5));
  expect(Math.abs((await box(huge)).width - textAt100)).toBeLessThanOrEqual(12);
  // (Written as they were: their sizes in the page as typed)
  expect(await space.saved("Page")).toContain(`![[${space.folder}/wide.svg||300|{ view: full }]]`);
  // The "…" a control: its own size, not the text's
  const frame = page.locator(`#sb-main [data-swa-type='image'][data-swa-view='full']:not([data-swl-width])`, { has: page.locator(`img[src*="own.svg"]`) });
  await frame.hover();
  expect(await frame.getByTestId("swa-more").evaluate((more) => getComputedStyle(more).fontSize)).toBe("14px");
  // Its handle dragged 60 px on the screen: written as at 100 % (450 + 60 = 510 shown, 340 written)
  const wideFrame = page.locator(`#sb-main [data-swa-type='image'][data-swl-width]`);
  await wideFrame.hover();
  const bar = page.getByTestId("swl-handle-bar");
  await expect(bar).toBeVisible();
  const handle = (await bar.boundingBox())!;
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + handle.width / 2 + 60, handle.y + handle.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => space.saved("Page")).toContain(`![[${space.folder}/wide.svg||340|{ view: full }]]`);
  await expect.poll(async () => (await box(wide)).width).toBe(510);
});

test("the settings: a card's size shown, a click set to the side panel; the panel shows the file and Esc closes it", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/archive.zip]]\n\n![[${space.folder}/photo.png|Photo||{ view: preview }]]\n` }, "Page", { "archive.zip": "zip", "photo.png": PIXEL_PNG });
  await expect(page.locator("#sb-main [data-testid='swa-card']")).toHaveText("archive.zip");
  await runCommand(page, ASSETS_SETTINGS);
  const dialog = page.getByRole("dialog", { name: "Silverware Assets", exact: true });
  // A card's size: its chip under the Appearance tab's card, shown on the sample card at once
  await dialog.getByRole("tab", { name: "Appearance" }).click();
  await dialog.getByRole("radio", { name: "Card" }).click();
  const card = dialog.locator('[data-swa-look="card"]');
  await card.locator('[data-testid="swa-sample-chip"][data-swa-field="size"]').click();
  await expect(card.locator('[data-testid="swa-card"] [data-testid="swa-sample-item"][data-swa-field="size"]')).toHaveText(/860 KB/);
  await dialog.getByRole("radio", { name: "Link" }).click();
  await dialog.getByRole("tab", { name: "Files" }).click();
  await dialog.getByLabel("All files: click").selectOption("open-panel");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => space.config()).toContain('click = "open-panel"');
  await expect(page.locator("#sb-main [data-testid='swa-card-size']")).toHaveText("3 B");
  await page.locator("#sb-main [data-swa-type='image'] img").click();
  const panel = page.getByTestId("swa-side-panel");
  await expect(panel.getByTestId("swa-panel-title")).toHaveText("Photo");
  await expect(panel.locator("[data-testid='swa-panel-body'] img")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
});

test("the settings' Files tab: a type's row opened, its own way of showing pressed and saved, its files shown so, the row closed saying it", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/photo.png|Photo]]\n` }, "Page", { "photo.png": PIXEL_PNG });
  const image = page.locator("#sb-main [data-swa-type='image']");
  // (Shown as a preview where nothing says how: the default, the user's choice of 2026-12-11)
  await expect(image).toHaveAttribute("data-swa-view", "preview");
  await runCommand(page, ASSETS_SETTINGS);
  const dialog = page.getByRole("dialog", { name: "Silverware Assets", exact: true });
  const row = dialog.locator('[data-testid="swa-file-types"] [data-swa-row-type="image"]');
  await expect(row.getByTestId("swa-type-summary")).toHaveText("Like all files");
  await row.getByTestId("swa-type-head").click();
  await dialog.getByLabel("Images: shown as").selectOption("card");
  await expect(row.getByTestId("swa-type-mark")).toHaveText("Own");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(image).toHaveAttribute("data-swa-view", "card");
  await runCommand(page, ASSETS_SETTINGS);
  await expect(row.getByTestId("swa-type-summary")).toHaveText("Shown as Card");
  await dialog.getByRole("button", { name: "Cancel" }).click();
});

test("the side panel's width dragged by its left edge, kept for the next panel; a double click its default again", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/photo.png|Photo||{ view: preview }]]\n` }, "Page", { "photo.png": PIXEL_PNG });
  const frame = page.locator("#sb-main [data-swa-type='image']");
  const openPanel = async () => {
    await frame.hover();
    await frame.getByTestId("swa-more").click();
    await page.locator("[data-testid='swa-popup'] [data-testid='swa-menu-item']", { hasText: "Open in side panel" }).click();
  };
  await openPanel();
  const panel = page.getByTestId("swa-side-panel");
  // Over the editor's area, under SilverBullet's top bar, as a database's peek; its × first
  const [panelBox, editorBox, topBar] = await Promise.all([panel.boundingBox(), page.locator("#sb-editor").boundingBox(), page.locator("#sb-top").boundingBox()]);
  expect(Math.abs(panelBox!.y - editorBox!.y)).toBeLessThan(1);
  expect(panelBox!.y).toBeGreaterThanOrEqual(topBar!.y + topBar!.height - 1);
  await expect(panel.locator("[data-testid='swa-panel-head'] > :first-child")).toHaveAttribute("data-testid", "swa-panel-close");
  const width = async () => (await panel.boundingBox())!.width;
  const before = await width();
  const edge = (await panel.getByTestId("swa-side-panel-resize").boundingBox())!;
  const x = edge.x + edge.width / 2;
  const y = edge.y + edge.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 60, y, { steps: 4 });
  await page.mouse.move(x - 120, y, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => Math.abs((await width()) - (before + 120))).toBeLessThan(2);
  // Its grip says the width as a window splitter's value, its arrow keys moving it
  const grip = panel.getByRole("separator", { name: "The panel's width" });
  // (Its value the panel's width, its edge apart; a key's step 40 px, back where it was by the other)
  const said = async () => Number(await grip.getAttribute("aria-valuenow"));
  await expect.poll(async () => Math.abs((await said()) - (await width()))).toBeLessThanOrEqual(2);
  const dragged = await said();
  await grip.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(grip).toHaveAttribute("aria-valuenow", String(dragged + 40));
  await page.keyboard.press("ArrowRight");
  await expect(grip).toHaveAttribute("aria-valuenow", String(dragged));
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  // The next panel as wide
  await openPanel();
  await expect.poll(async () => Math.abs((await width()) - (before + 120))).toBeLessThan(2);
  await panel.getByTestId("swa-side-panel-resize").dblclick();
  await expect.poll(async () => Math.abs((await width()) - before)).toBeLessThan(2);
});

test("the settings: previews kept in the space turned off, a PDF's preview has no Regenerate preview in its menu", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/doc.pdf|||{ view: preview }]]\n` }, "Page", { "doc.pdf": "%PDF-1.4\n" });
  const frame = page.locator("#sb-main [data-swa-type='pdf']");
  const items = async () => {
    await frame.hover();
    await frame.getByTestId("swa-more").click();
    const labels = await page.locator("[data-testid='swa-popup'] [data-testid='swa-menu-item']").allTextContents();
    await page.keyboard.press("Escape");
    return labels.map((label) => label.trim());
  };
  expect(await items()).toContain("Regenerate preview");
  await runCommand(page, ASSETS_SETTINGS);
  const dialog = page.getByRole("dialog", { name: "Silverware Assets", exact: true });
  const keep = dialog.getByLabel("Save slow previews in the space");
  await expect(keep).toBeChecked();
  await keep.uncheck();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => space.config()).toContain(`config.set("silverware.assets.storePreviews", false)`);
  await expect.poll(items).not.toContain("Regenerate preview");
});

test("Download in a file's menu saves the file under its own name", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/archive.zip|The archive]]\n` }, "Page", { "archive.zip": "zip" });
  const card = page.locator("#sb-main [data-testid='swa-card']");
  await expect(card).toBeVisible();
  await card.getByTestId("swa-card-marker").click();
  const saved = page.waitForEvent("download");
  await page.locator("[data-testid='swa-popup'] [data-testid='swa-menu-item']", { hasText: "Download" }).click();
  const file = await saved;
  expect(file.suggestedFilename()).toBe("archive.zip");
});

test("the settings: the previews' folder renamed, the previews kept moved into it, written in Library/Config; one SilverBullet cannot read refused", async ({ page, space }) => {
  // (Written before the page is opened: SilverBullet lists the files it knows as it starts, as it knows those it writes)
  await space.writeKept("doc.pdf.1731500000000-9.webp", "kept");
  await space.open({ Page: `# Page\n\n![[${space.folder}/doc.pdf]]\n` }, "Page", { "doc.pdf": "%PDF-1.4\n" });
  await runCommand(page, ASSETS_SETTINGS);
  const dialog = page.getByRole("dialog", { name: "Silverware Assets", exact: true });
  const folder = dialog.getByLabel("Folder of the saved previews");
  await expect(folder).toHaveValue("_silverware-assets-previews");
  // (A name SilverBullet cannot read: not saved, said why)
  await folder.fill(".hidden");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toContainText("starts with a dot");
  await folder.fill(MOVED_PREVIEWS);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => space.kept("doc.pdf.1731500000000-9.webp", MOVED_PREVIEWS)).toBe(true);
  expect(await space.kept("doc.pdf.1731500000000-9.webp")).toBe(false);
  await expect.poll(() => space.config()).toContain(`config.set("silverware.assets.previewFolder", "${MOVED_PREVIEWS}")`);
});

test("a link shown as embedded by its arrow's menu, and the embed shown as a link again by its own, each the one it is", async ({ page, space }) => {
  const link = `[[${space.folder}/doc.pdf]]`;
  await space.open({ Page: `# Page\n\nA ${link} here.\n\n${grid(`Cell ${link}`, "Right")}` }, "Page", { "doc.pdf": "%PDF-1.4\n" });
  await gridsDrawn(page);
  const pick = async (trigger: import("@playwright/test").Locator, way: string) => {
    await trigger.click();
    await showAs(page, way).click();
  };
  // (Its menu's row: a preview, the settings' own, written as a plain embed)
  await pick(page.locator("#sb-main [data-testid='swl-grid'] [data-swa-link] [data-testid='swa-link-marker']"), "Preview");
  await expect.poll(() => space.saved("Page")).toBe(`# Page\n\nA ${link} here.\n\n${grid(`Cell !${link}`, "Right")}`);
  const embedded = page.locator("#sb-main [data-testid='swl-grid'] [data-swa-type='pdf']");
  await embedded.hover();
  await pick(embedded.getByTestId("swa-more"), "Link");
  await expect.poll(() => space.saved("Page")).toBe(`# Page\n\nA ${link} here.\n\n${grid(`Cell ${link}`, "Right")}`);
});

test("SilverBullet's markdown shown as written: media and grids hidden, their markdown alone; shown again after", async ({ page, space }) => {
  const image = `![[${space.folder}/photo.png|Photo|120]]`;
  await space.open({ Page: `# Page\n\n${image}\n\n${grid("Left", "Right")}` }, "Page", { "photo.png": PIXEL_PNG });
  await gridsDrawn(page);
  const medium = page.locator("#sb-main [data-swa-type]:not([data-testid='swa-frame'])").first();
  const shownGrid = page.locator("#sb-main [data-testid='swl-grid']");
  await expect(medium).toBeVisible();
  await runCommand(page, "Editor: Toggle Markdown Syntax Rendering");
  await expect(page.locator("#sb-main .cm-content")).toContainText(image);
  await expect(medium).toBeHidden();
  await expect(shownGrid).toBeHidden();
  await runCommand(page, "Editor: Toggle Markdown Syntax Rendering");
  await expect(page.locator("#sb-main [data-swa-type]:not([data-testid='swa-frame'])").first()).toBeVisible();
  await expect(page.locator("#sb-main [data-testid='swl-grid']")).toBeVisible();
});

test("SilverBullet's markdown shown as written, each plugin's box off apart: files kept by Silverware Assets', grids by Silverware Layout's", async ({ page, space }) => {
  const image = `![[${space.folder}/photo.png|Photo|120]]`;
  await space.open({ Page: `# Page\n\n${image}\n\n${grid("Left", "Right")}` }, "Page", { "photo.png": PIXEL_PNG });
  await gridsDrawn(page);
  const file = page.locator("#sb-main [data-swa-type]:not([data-testid='swa-frame'])").first();
  const shownGrid = page.locator("#sb-main [data-testid='swl-grid']");
  const toggle = () => runCommand(page, "Editor: Toggle Markdown Syntax Rendering");
  // Assets' box off, saved while Layout's dialog is open: the file drawn there, the grid still hidden. Layout's dialog
  // stays open as SilverBullet, loading the configuration Assets saved, starts Silverware Layout again under it
  const layout = page.getByRole("dialog", { name: "Silverware Layout", exact: true });
  await runCommand(page, LAYOUT_SETTINGS);
  await expect(layout).toBeVisible();
  await runCommand(page, ASSETS_SETTINGS);
  const assets = page.getByRole("dialog", { name: "Silverware Assets", exact: true });
  await assets.getByRole("tab", { name: "Markdown" }).click();
  await assets.getByLabel("Hide embedded files in this view").uncheck();
  await assets.getByRole("button", { name: "Save" }).click();
  await expect.poll(() => space.config()).toContain('config.set("silverware.assets.syntaxMode.hideAssets", false)');
  // (Silverware Layout started again: its init page's settings read anew, a moment after the configuration loads)
  await page.waitForTimeout(2_000);
  await expect(layout).toBeVisible();
  await layout.getByRole("button", { name: "Cancel" }).click();
  await expect(layout).toBeHidden();
  await toggle();
  await expect(page.locator("#sb-main .cm-content")).toContainText(image);
  await expect(file).toBeVisible();
  await expect(shownGrid).toBeHidden();
  await toggle();
  // Layout's box off too: the grid drawn there as well
  await runCommand(page, LAYOUT_SETTINGS);
  await layout.getByRole("tab", { name: "Markdown" }).click();
  await layout.getByLabel("Hide grids in this view").uncheck();
  await layout.getByRole("button", { name: "Save" }).click();
  await expect.poll(() => space.config()).toContain('config.set("silverware.layout.syntaxMode.hideGrids", false)');
  await toggle();
  await expect(file).toBeVisible();
  await expect(shownGrid).toBeVisible();
  await toggle();
});

test("a card opens its menu from the arrow after its name, no button over it; what is chosen there is written", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/archive.zip]]\n` }, "Page", { "archive.zip": "zip" });
  const card = page.locator("#sb-main [data-testid='swa-card']");
  await expect(card).toHaveText("archive.zip");
  await card.hover();
  await expect(page.locator("#sb-main [data-swa-type] [data-testid='swa-more']")).toHaveCount(0);
  await card.getByTestId("swa-card-marker").click();
  await showAs(page, "Link").click();
  await expect.poll(() => space.saved("Page")).toBe(`# Page\n\n[[${space.folder}/archive.zip]]\n`);
});

test("a file's menu opened from the page's text with a mouse: an entry chosen gives the focus back to the page's editor, its cursor kept", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\nSee [[${space.folder}/archive.zip]] here.\n\nText under.\n` }, "Page", { "archive.zip": "zip" });
  const content = page.locator("#sb-main .cm-content");
  await content.getByText("Text under.").click();
  await expect(content).toBeFocused();
  await page.locator("#sb-main [data-swa-link] [data-testid='swa-link-marker']").click();
  await showAs(page, "Card").click();
  await expect.poll(() => space.saved("Page")).toContain(`![[${space.folder}/archive.zip|||{ view: card }]]`);
  await expect(page.getByTestId("swa-popup")).toHaveCount(0);
  await expect(content).toBeFocused();
});

test("Copy markdown in a file's menu: the focus back in the page's editor, its cursor where it was (typing goes there)", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\nHere\n\n![[${space.folder}/photo.png|Photo|120]]\n` }, "Page", { "photo.png": PIXEL_PNG });
  const image = page.locator("#sb-main [data-swa-type='image']");
  await expect(image).toBeVisible();
  await cursorAfter(page, "Here");
  await image.hover();
  await image.getByTestId("swa-more").click();
  await page.locator("[data-testid='swa-popup'] [data-testid='swa-menu-item']", { hasText: "Copy markdown" }).click();
  await expect(page.getByTestId("swa-popup")).toHaveCount(0);
  await expect(page.locator("#sb-main .cm-content")).toBeFocused();
  await page.keyboard.type("Z");
  await expect.poll(() => space.saved("Page")).toBe(`# Page\n\nHereZ\n\n![[${space.folder}/photo.png|Photo|120]]\n`);
});

test("a preview's menu button at its picture's top right below its label, in the page, in a grid's cell and in the cell edited, as a full file's", async ({ page, space }) => {
  // (Its label's line is the text's size, the "…" a control's own 14px: the "…" stood over the picture's top edge)
  await previewMoresAtCorner(page, space, false);
});

test("an image in a grid's cell edited, tall enough: Silverware Layout's handle centred on it beside its \"…\", as on any widget", async ({ page, space }) => {
  const image = await imageInCellEdited(page, space, "240x300", false);
  await image.hover();
  await expect(page.getByTestId("swl-handle")).toBeVisible();
  // (300 tall: the 120 px bar from 90 px under its top, clear of the "…" at its top 4 to 26 px)
  await expect.poll(() => handleAgainst(page, image, 90)).toEqual([0, 120]);
});

test("an image in a grid's cell edited, its centred handle meeting its \"…\": moved down the least it must be, 2 px under it", async ({ page, space }) => {
  const image = await imageInCellEdited(page, space, "240x160", false);
  await image.hover();
  await expect(page.getByTestId("swl-handle")).toBeVisible();
  // (160 tall: centred from 20 px, over the "…" to 26 px; moved to 28 px, its height kept)
  await expect.poll(() => handleAgainst(page, image, 28)).toEqual([0, 120]);
});

test("a file's menu and its Rename… open as another page is opened (history forward): both closed, nothing written", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\nHere [[${space.folder}/Other]]\n\n![[${space.folder}/photo.png|Photo|120]]\n`, Other: "# Other\n\nText\n" }, "Page", { "photo.png": PIXEL_PNG });
  const image = page.locator("#sb-main [data-swa-type='image']");
  await expect(image).toBeVisible();
  // (Another page first and back, so history forward leaves this one)
  await page.locator("#sb-main .sb-wiki-link", { hasText: "Other" }).first().click();
  await expect(page.locator("#sb-main .cm-line", { hasText: "Text" })).toBeVisible();
  await page.goBack();
  await expect(image).toBeVisible();
  const menu = page.getByTestId("swa-popup");
  await image.hover();
  await image.getByTestId("swa-more").click();
  await expect(menu).toBeVisible();
  await page.goForward();
  await expect(page.locator("#sb-main .cm-line", { hasText: "Text" })).toBeVisible();
  await expect(menu).toHaveCount(0);
  await page.goBack();
  await expect(image).toBeVisible();
  await image.hover();
  await image.getByTestId("swa-more").click();
  await menu.getByTestId("swa-menu-item").filter({ hasText: "Rename…" }).click();
  const dialog = page.getByRole("dialog", { name: "Rename", exact: true });
  await expect(dialog).toBeVisible();
  await page.goForward();
  await expect(page.locator("#sb-main .cm-line", { hasText: "Text" })).toBeVisible();
  await expect(dialog).toHaveCount(0);
  expect(await space.saved("Page")).toBe(`# Page\n\nHere [[${space.folder}/Other]]\n\n![[${space.folder}/photo.png|Photo|120]]\n`);
});

test("Rename… from the page's text closed by Esc at once: the focus back in the page's editor, its cursor where it was (typing goes there)", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\nHere\n\n![[${space.folder}/photo.png|Photo|120]]\n` }, "Page", { "photo.png": PIXEL_PNG });
  const image = page.locator("#sb-main [data-swa-type='image']");
  await expect(image).toBeVisible();
  await cursorAfter(page, "Here");
  await image.hover();
  await image.getByTestId("swa-more").click();
  await page.locator("[data-testid='swa-popup'] [data-testid='swa-menu-item']", { hasText: "Rename…" }).click();
  const dialog = page.getByRole("dialog", { name: "Rename", exact: true });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.locator("#sb-main .cm-content")).toBeFocused();
  await page.keyboard.type("Z");
  await expect.poll(() => space.saved("Page")).toBe(`# Page\n\nHereZ\n\n![[${space.folder}/photo.png|Photo|120]]\n`);
});
