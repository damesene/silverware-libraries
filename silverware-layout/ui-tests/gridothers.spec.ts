// A grid's cell edited while another writer changes the page (SilverBullet's own edit, another plugin's write) and the
// grid is drawn anew by it: what is typed in the cell is kept and written, where the cell's own text did not change in
// the page meanwhile; where it did, nothing is written over it and the user is told (docs/archive/silverware-layout-grid.md).
import { expect, fieldState, gridsDrawn, test } from "./helpers.ts";
import type { Page } from "@playwright/test";

const GRID = "<grid>\n<cell>\n\nLeft text\n\n</cell>\n<cell>\n\nRight text\n\n</cell>\n</grid>\n";
const PAGE = `# Page\n\nAbove\n\n${GRID}\nBelow\n`;

/** Text put into the page by SilverBullet's editor (as any other writer's edit comes), `at` the first place of `find` (+ `after` of it) */
function writeInPage(page: Page, find: string, insert: string, after = 0): Promise<void> {
  return page.evaluate(
    ([find, insert, after]) => {
      type View = { state: { doc: { toString(): string } }; dispatch(spec: unknown): void };
      const view = (window as unknown as { client: { editorView: View } }).client.editorView;
      const at = view.state.doc.toString().indexOf(find) + after;
      if (at < after) throw new Error(`"${find}" not in the page`);
      view.dispatch({ changes: { from: at, insert } });
    },
    [find, insert, after] as const,
  );
}

/** The grid's first cell edited, " typed" typed at its end */
async function editFirst(page: Page): Promise<void> {
  await page.locator("#sb-main [data-testid='swl-grid-cell']").first().click();
  await expect.poll(async () => (await fieldState(page)).text).toBe("Left text");
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" typed");
}

/** The grid drawn now (the element), marked so a drawing anew is told */
const markGrid = (page: Page) => page.locator("#sb-main [data-testid='swl-grid']").evaluate((grid) => grid.setAttribute("data-test-before", ""));
const gridDrawnAnew = (page: Page) => expect(page.locator("#sb-main [data-testid='swl-grid'][data-test-before]")).toHaveCount(0);

for (const [what, find, insert, after, expected, anew] of [
  ["another cell of its grid", "Right text", " more", "Right text".length, PAGE.replace("Left text", "Left text typed").replace("Right text", "Right text more"), true],
  // (The grid kept by SilverBullet, moved down: found by its body as ever)
  ["the page above the grid", "Above", "New line\n\n", 0, PAGE.replace("Above", "New line\n\nAbove").replace("Left text", "Left text typed"), false],
] as const) {
  test(`a cell edited while SilverBullet's editor writes ${what}${anew ? " and the grid is drawn anew" : ""}: what was typed kept in the field and written with the other's change`, async ({ page, space }) => {
    await space.open({ Page: PAGE }, "Page");
    await gridsDrawn(page);
    await editFirst(page);
    await markGrid(page);
    await writeInPage(page, find, insert, after);
    if (anew) await gridDrawnAnew(page);
    else await expect(page.locator("#sb-main .cm-line", { hasText: "New line" })).toBeVisible();
    await expect(page.locator("#sb-main [data-testid='swl-grid-editor']")).toHaveCount(1);
    await page.keyboard.type(" on");
    await expect.poll(async () => (await fieldState(page)).text).toBe("Left text typed on");
    await page.keyboard.press("Escape");
    await expect.poll(() => space.saved("Page")).toBe(expected.replace("Left text typed", "Left text typed on"));
  });
}

// (Whether the click comes before the grid is drawn anew or after is SilverBullet's timing: either way the cell is
// edited and written)
test("another cell of a grid written by SilverBullet's editor, a cell opened at once (before the grid is drawn anew): edited, what is typed written with the other's change", async ({ page, space }) => {
  await space.open({ Page: PAGE }, "Page");
  await gridsDrawn(page);
  await writeInPage(page, "Right text", " more", "Right text".length);
  await editFirst(page);
  await page.keyboard.press("Escape");
  await expect.poll(() => space.saved("Page")).toBe(PAGE.replace("Left text", "Left text typed").replace("Right text", "Right text more"));
});

test("a cell edited while another writer changes that cell's own text: nothing written over it, the user told, the text typed copied from the notice", async ({ page, space }) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await space.open({ Page: PAGE }, "Page");
  await gridsDrawn(page);
  await editFirst(page);
  await markGrid(page);
  await writeInPage(page, "Left text", "Other ", 0);
  await gridDrawnAnew(page);
  // (Its field went with the grid it was in, not taken into the new drawing: the edit ends as a field taken out of the
  // page does, its write refused and said)
  await expect(page.locator("#sb-main [data-testid='swl-grid-editor']")).toHaveCount(0);
  await expect(page.locator(".sb-notifications")).toContainText("the cell was not written");
  await expect.poll(() => space.saved("Page")).toBe(PAGE.replace("Left text", "Other Left text"));
  // What was typed not lost: the notice's button copies the field's text (the user's decision, 2026-12-10)
  await page.locator(".sb-notifications").getByRole("button", { name: "Copy my text" }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe("Left text typed");
});

test("a cell opened, nothing typed yet, while another writer changes that cell's own text: the field takes the new text, what is typed then written with it", async ({ page, space }) => {
  await space.open({ Page: PAGE }, "Page");
  await gridsDrawn(page);
  await page.locator("#sb-main [data-testid='swl-grid-cell']").first().click();
  await expect.poll(async () => (await fieldState(page)).text).toBe("Left text");
  await markGrid(page);
  await writeInPage(page, "Left text", "Other ", 0);
  await gridDrawnAnew(page);
  await expect.poll(async () => (await fieldState(page)).text).toBe("Other Left text");
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" typed");
  await page.keyboard.press("Escape");
  await expect.poll(() => space.saved("Page")).toBe(PAGE.replace("Left text", "Other Left text typed"));
});

test("a cell edited while another writer takes its grid out and changes another grid alike: nothing written into that grid, the user told", async ({ page, space }) => {
  const first = "<grid>\n<cell>\n\nSame\n\n</cell>\n<cell>\n\nFirst\n\n</cell>\n</grid>\n";
  const second = "<grid>\n<cell>\n\nSame\n\n</cell>\n<cell>\n\nSecond\n\n</cell>\n</grid>\n";
  await space.open({ Page: `# Page\n\n${first}\n${second}\nBelow\n` }, "Page");
  await gridsDrawn(page, 2);
  await page.locator("#sb-main [data-testid='swl-grid']").first().getByTestId("swl-grid-cell").first().click();
  await expect.poll(async () => (await fieldState(page)).text).toBe("Same");
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" typed");
  // (One edit: the first grid taken out, the second's other cell written)
  await page.evaluate(([first]) => {
    type View = { state: { doc: { toString(): string } }; dispatch(spec: unknown): void };
    const view = (window as unknown as { client: { editorView: View } }).client.editorView;
    const text = view.state.doc.toString();
    const at = text.indexOf(first);
    const second = text.indexOf("Second");
    view.dispatch({ changes: [{ from: at, to: at + first.length + 1 }, { from: second, insert: "Other " }] });
  }, [first] as const);
  await expect(page.locator("#sb-main [data-testid='swl-grid']")).toHaveCount(1);
  await expect(page.locator("#sb-main [data-testid='swl-grid-editor']")).toHaveCount(0);
  await expect(page.locator(".sb-notifications")).toContainText("the cell was not written");
  await expect.poll(() => space.saved("Page")).toBe(`# Page\n\n${second.replace("Second", "Other Second")}\nBelow\n`);
});
