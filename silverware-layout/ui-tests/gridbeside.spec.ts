// A press beside what a grid's cell draws in place of its markdown (the user's reports, 2026-12-11: beside an image the
// cell's markdown showed at once, the first press opening the cell and any press in the cell edited; a caret beside it
// stood as tall as the picture): the cell edited with what is drawn there kept drawn, as the page keeps it that a press
// lands beside: a file shown as a card, a preview or full (the caret never beside it: off its line as the cell opens, left
// where it was in the cell edited, as the page's editor leaves it), and a table pressed in or beside (the caret after
// it, as Silverware Table puts the page's cursor beside a table); what the page shows as its markdown beside it shows so
// in the cell too (a link's end, a code block's fences)
import type { Page } from "@playwright/test";
import { boxOf, cellField, editorLoaded, expect, fieldState, gridsDrawn, PIXEL_PNG, test } from "./helpers.ts";

/** The field's caret as drawn (CodeMirror's own, in its shadow root): its top and height, none where none is drawn */
const fieldCaret = (page: Page) =>
  cellField(page).evaluate((root) => {
    const caret = (root.shadowRoot ?? root).querySelector(".cm-cursor");
    const box = caret?.getBoundingClientRect();
    return box && box.height > 0 ? { top: box.top, height: box.height } : null;
  });

test.use({ viewport: { width: 1600, height: 1400 } });

/** The field's lines as shown (CodeMirror's own lines, in its shadow root) */
const fieldLines = (page: Page) => cellField(page).evaluate((root) => [...(root.shadowRoot ?? root).querySelectorAll(".cm-line")].map((line) => (line as HTMLElement).innerText).filter((text) => text.trim()));

test("a press beside a file or a table in a grid's cell keeps it drawn in the cell edited; a link and a code block shown as the page shows them", async ({ page, space }) => {
  const f = space.folder;
  const items = {
    card: `![[${f}/z.zip]]`,
    preview: `![[${f}/a.png|A|80|{ view: preview }]]`,
    full: `![[${f}/a.png|A|80|{ view: full }]]`,
    table: "| H | I |\n| --- | --- |\n| 1 | 2 |",
    link: `See [[${f}/Other]]`,
    code: "```js\nlet a = 1\n```",
  };
  const cells = Object.values(items).map((text) => `<cell>\n\nText\n\n${text}\n\n</cell>`).join("\n");
  const text = `# Page\n\n<grid columns="1">\n${cells}\n</grid>\n\nAfter\n`;
  await space.open({ Page: text, Other: "# Other\n" }, "Page", { "a.png": PIXEL_PNG, "z.zip": "zip" });
  await gridsDrawn(page);
  await editorLoaded(page);
  const gridCells = page.locator("#sb-main").getByTestId("swl-grid-cell");
  // What each cell draws, pressed beside on its line (right of it)
  const drawn = [
    gridCells.nth(0).getByTestId("swa-card"),
    gridCells.nth(1).locator("[data-swa-view='preview']"),
    gridCells.nth(2).locator("[data-swa-view='full'] img"),
    gridCells.nth(3).locator("table"),
    gridCells.nth(4).getByRole("link"),
    gridCells.nth(5).locator("pre"),
  ];
  const pressBeside = async (index: number) => {
    const box = await boxOf(drawn[index]!);
    // (Right of it on its line; one as wide as its cell, a code block, at its own right end)
    const room = (await boxOf(gridCells.nth(index))).x + (await boxOf(gridCells.nth(index))).width - (box.x + box.width);
    await page.mouse.click(box.x + box.width + (room > 60 ? 40 : -20), box.y + Math.min(box.height / 2, 12));
    await expect(cellField(page)).toBeVisible();
  };
  const leave = async () => {
    await page.keyboard.press("Escape");
    await expect(cellField(page)).toHaveCount(0);
  };

  for (const [index, name] of (["card", "preview", "full"] as const).entries()) {
    await expect(drawn[index]!).toBeVisible();
    await pressBeside(index);
    // Drawn in the field, its markdown not shown, the caret off its line (none after it: the line before), one line tall
    await expect(cellField(page).getByTestId("swe-embed")).toBeVisible();
    expect((await fieldLines(page)).filter((line) => line.includes("![[")), name).toEqual([]);
    expect((await fieldState(page)).from, name).toBe("Text\n".length);
    expect((await fieldCaret(page))?.height ?? 0, name).toBeLessThan(40);
    // The caret moved onto it: its markdown shown, to be edited
    await page.keyboard.press("ArrowDown");
    await expect.poll(() => fieldLines(page)).toContain(items[name]);
    await leave();
  }
  // A link at its line's end and a code block: their markdown shown, as the page shows it with the cursor beside them
  await pressBeside(4);
  await expect.poll(() => fieldLines(page)).toContain(items.link);
  await leave();
  await pressBeside(5);
  await expect.poll(() => fieldLines(page)).toContain("```js");
  await leave();
  // A table (as wide as its cell: pressed in it, on a cell of its own): drawn, the caret after it
  await drawn[3]!.getByRole("cell", { name: "2" }).click();
  await expect(cellField(page)).toBeVisible();
  await expect(cellField(page).locator("table")).toBeVisible();
  expect(await fieldLines(page)).not.toContain("| H | I |");
  expect((await fieldState(page)).from).toBe(`Text\n\n${items.table}`.length);
  await leave();
  // Nothing written
  expect(await space.saved("Page")).toBe(text);
});

test("a Backspace after a press beside a file in a grid's cell takes the file whole, no character of its hidden markdown", async ({ page, space }) => {
  const embed = `![[${space.folder}/a.png|A|80|{ view: full }]]`;
  // (The file alone in its cell: the caret a press beside it puts stays beside it, no line to put it on)
  await space.open({ Page: `# Page\n\n<grid columns="1">\n<cell>\n\n${embed}\n\n</cell>\n<cell>\n\nText\n\n</cell>\n</grid>\n\nAfter\n` }, "Page", { "a.png": PIXEL_PNG });
  await gridsDrawn(page);
  await editorLoaded(page);
  const image = page.locator("#sb-main").getByTestId("swl-grid-cell").first().locator("[data-swa-view='full'] img");
  const box = await boxOf(image);
  await page.mouse.click(box.x + box.width + 40, box.y + box.height / 2);
  await expect(cellField(page).getByTestId("swe-embed")).toBeVisible();
  await page.keyboard.press("Backspace");
  await expect(cellField(page).getByTestId("swe-embed")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(cellField(page)).toHaveCount(0);
  // (Written without it, nothing of its markdown left: no `![[`, no `]`, no `|`)
  await expect.poll(async () => (await space.saved("Page"))?.includes("a.png")).toBe(false);
  expect((await space.saved("Page"))!.replace(/\n/g, "")).toMatch(/^# Page<grid columns="1"><cell><\/cell><cell>Text<\/cell><\/grid>After$/);
});

test("a press beside a picture in a grid's cell edited leaves the caret where it was, the picture drawn", async ({ page, space }) => {
  const f = space.folder;
  const picture = `![[${f}/a.png|A|120|{ view: full }]]`;
  const two = `![[${f}/a.png|C|60|{ view: full }]]   ![[${f}/a.png|B|60|{ view: full }]]`;
  const text = `# Page\n\n<grid columns="1">\n<cell>\n\nCell text\n\n${picture}\n\nCell after\n\n${two}\n\n</cell>\n</grid>\n\nAfter\n`;
  await space.open({ Page: text }, "Page", { "a.png": PIXEL_PNG });
  await gridsDrawn(page);
  await editorLoaded(page);
  // The cell opened by a press beside the picture (not focused before): the picture drawn, the caret off its line
  const drawn = page.locator("#sb-main").getByTestId("swl-grid-cell").getByRole("img", { name: "A" }).first();
  const before = await boxOf(drawn);
  await page.mouse.click(before.x + before.width + 60, before.y + before.height / 2);
  await expect(cellField(page)).toBeVisible();
  const pictures = cellField(page).getByTestId("swe-embed");
  await expect(pictures).toHaveCount(3);
  expect((await fieldLines(page)).filter((line) => line.includes("![["))).toEqual([]);
  const opened = (await fieldState(page)).from;
  expect(opened).toBe(`Cell text\n\n${picture}\n`.length);
  expect((await fieldCaret(page))?.height ?? 0).toBeLessThan(40);
  // In the cell edited, its caret in its text: a press right of the picture, right of two pictures and between them
  // leaves the caret where it was, the pictures drawn, no caret beside them
  const textLine = cellField(page).locator(".cm-line", { hasText: "Cell text" });
  const besides = async () => {
    const one = await boxOf(pictures.nth(0).getByRole("img"));
    const first = await boxOf(pictures.nth(1).getByRole("img"));
    const second = await boxOf(pictures.nth(2).getByRole("img"));
    return [
      ["right of the picture", one.x + one.width + 40, one.y + one.height / 2],
      ["low right of the picture", one.x + one.width + 10, one.y + one.height - 4],
      ["right of two pictures", second.x + second.width + 40, second.y + second.height / 2],
      ["between two pictures", (first.x + first.width + second.x) / 2, first.y + first.height / 2],
    ] as const;
  };
  for (const [where, x, y] of await besides()) {
    const line = await boxOf(textLine);
    await page.mouse.click(line.x + 20, line.y + line.height / 2);
    const at = await fieldState(page);
    expect(at.focused).toBe(true);
    const caret = await fieldCaret(page);
    await page.mouse.click(x, y);
    // (The press handled as it was dispatched: CodeMirror moves a selection on mousedown, before the click resolves)
    expect((await fieldState(page)).from, where).toBe(at.from);
    expect((await fieldState(page)).to, where).toBe(at.to);
    expect((await fieldLines(page)).filter((one) => one.includes("![[")), where).toEqual([]);
    await expect(pictures, where).toHaveCount(3);
    expect(await fieldCaret(page), where).toEqual(caret);
  }
  // Nothing written
  await page.keyboard.press("Escape");
  await expect(cellField(page)).toHaveCount(0);
  expect(await space.saved("Page")).toBe(text);
});
