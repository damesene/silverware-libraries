// Conditional formatting: a quick rule from a column's menu, the table as it was while it is edited (the dialog's
// sample shows it), written on Save; the table's rules in the dialog from its toolbar's icon; the eye shows them
// in the table, kept back in the dialog, dropped by Esc
import type { Page } from "@playwright/test";
import { barButton, bodyRows, columnCells, editCell, expect, header, hoverCell, looksOf, markdown, menu, paintedAt, rendersAnew, setPage, startingOn, test } from "./helpers.ts";

const PAGE = ["| Item | Score |", "|---|---|", "| Pear | 10 |", "| Fig | 60 |", "| Kiwi | 90 |", ""].join("\n");

async function load(page: Page, text = PAGE): Promise<void> {
  await setPage(page, text);
  await expect(bodyRows(page)).toHaveCount(3);
}

const dialog = (page: Page) => page.getByRole("dialog", { name: "Conditional formatting", exact: true });
const scores = (page: Page) => columnCells(page, 1);

test.describe("Conditional formatting", () => {
  test("a quick rule of a column's menu: the table as it was while its value is typed, written on Save", async ({ page }) => {
    await load(page);
    await header(page, 1).click({ button: "right" });
    // Under the column's alignment, in its section: how its cells look
    const after = await menu(page)
      .locator("[data-testid='swt-menu-segmented']", { has: page.getByTestId("swt-menu-label").filter({ hasText: /^Align$/ }) })
      .evaluate((row) => {
        const texts: string[] = [];
        for (let next = row.nextElementSibling; next && !next.matches("[role='separator']"); next = next.nextElementSibling) texts.push(next.textContent ?? "");
        return texts;
      });
    expect(after.some((text) => /^Conditional formatting/.test(text))).toBe(true);
    await menu(page).getByTestId("swt-menu-item").filter({ hasText: /^Conditional formatting/ }).click();
    await menu(page).getByTestId("swt-menu-item").filter({ hasText: "Greater than…" }).click();
    await expect(dialog(page)).toBeVisible();
    const value = dialog(page).getByLabel("Value", { exact: true });
    await value.fill("50");
    // The dialog's sample shows it; the table and the markdown as they were
    await expect(dialog(page).locator("[data-testid='swt-cf-preview'] > [data-testid='swt-cf-description']")).toHaveText("Formats 2 of 3 cells");
    await expect(scores(page).nth(1)).not.toHaveAttribute("data-swt-look", /(^| )cf-/);
    expect(await markdown(page)).not.toContain("conditions");
    await rendersAnew(page, () => dialog(page).getByRole("button", { name: "Save" }).click());
    expect(await markdown(page)).toContain(`conditions.-c-score.rules='[{"when":["greater",{"value":50}],"format":"redFill"}]'`);
    await expect(scores(page).nth(2)).toHaveAttribute("data-swt-look", /(^| )cf-fill( |$)/);
    await expect(scores(page).nth(0)).not.toHaveAttribute("data-swt-look", /(^| )cf-/);
  });

  test("a formula's column name selected and deleted: what is typed there offers the columns, the one picked closing it", async ({ page }) => {
    await load(page, PAGE + `| <meta core.table conditions.rules='[{"when":["formula",{"formula":"[@Score] &gt; 50"}],"format":"bold"}]'> |
`);
    await hoverCell(page, scores(page).nth(0));
    await (await barButton(page, "Conditional formatting")).click();
    await dialog(page).getByTestId("swt-cf-summary").first().click();
    const field = dialog(page).getByTestId("swt-formulafield-text");
    await field.click();
    await field.evaluate((input: HTMLInputElement) => input.setSelectionRange(2, 7));
    await page.keyboard.press("Backspace");
    await expect(field).toHaveValue("[@] > 50");
    await page.keyboard.type("S");
    await expect(page.locator("[role='option'] [data-testid='swt-formulafield-choice-name']")).toHaveText(["Score"]);
    await page.keyboard.press("Enter");
    await expect(field).toHaveValue("[@score] > 50");
  });

  test("the toolbar's icon of a table with rules opens them; a change leaves the table as it is, Esc too", async ({ page }) => {
    await load(page, PAGE + `| <meta core.table conditions.-c-score.rules='[{"format":"dataBar"}]'> |\n`);
    await expect(scores(page).nth(2)).toHaveAttribute("data-swt-look", /(^| )cf-bar( |$)/);
    await hoverCell(page, scores(page).nth(0));
    await (await barButton(page, "Conditional formatting")).click();
    await expect(dialog(page)).toBeVisible();
    await dialog(page).getByTestId("swt-cf-summary").first().click();
    await dialog(page).getByLabel("Format", { exact: true }).selectOption("redFill");
    await expect(dialog(page).getByTestId("swt-cf-preview-cell").first()).toHaveAttribute("data-swt-look", /(^| )cf-fill( |$)/);
    await expect(scores(page).nth(0)).toHaveAttribute("data-swt-look", /(^| )cf-bar( |$)/);
    await expect(scores(page).nth(0)).not.toHaveAttribute("data-swt-look", /(^| )cf-fill( |$)/);
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await expect(scores(page).nth(0)).toHaveAttribute("data-swt-look", /(^| )cf-bar( |$)/);
    await expect(scores(page).nth(0)).not.toHaveAttribute("data-swt-look", /(^| )cf-fill( |$)/);
  });

  test("the eye puts the dialog aside, the table showing the rules edited: worked in meanwhile; back in the dialog they stay shown, Esc takes them back", async ({ page }) => {
    await load(page, PAGE + `| <meta core.table conditions.-c-score.rules='[{"format":"dataBar"}]'> |\n`);
    await hoverCell(page, scores(page).nth(0));
    await (await barButton(page, "Conditional formatting")).click();
    await dialog(page).getByTestId("swt-cf-summary").first().click();
    await dialog(page).getByLabel("Format", { exact: true }).selectOption("redFill");
    await expect(scores(page).nth(1)).not.toHaveAttribute("data-swt-look", /(^| )cf-fill( |$)/);
    await page.getByRole("button", { name: "Put the dialog aside, to the page under it" }).click();
    const back = page.getByRole("button", { name: "Back to the dialog" });
    await expect(back).toBeVisible();
    await expect(dialog(page)).toHaveCSS("opacity", "0");
    // The table is the user's: a cell selected; the rule being edited still shown in it
    await scores(page).nth(1).click();
    await expect(page.locator("[data-swt-selected]")).toHaveCount(1);
    await expect(scores(page).nth(1)).toHaveAttribute("data-swt-look", /(^| )cf-fill( |$)/);
    await back.click();
    await expect(back).toBeHidden();
    await expect(dialog(page)).toHaveCSS("opacity", "1");
    await expect(dialog(page).getByLabel("Format", { exact: true })).toHaveValue("redFill");
    // Back in the dialog the table keeps showing them, until the dialog closes without Save
    await expect(scores(page).nth(1)).toHaveAttribute("data-swt-look", /(^| )cf-fill( |$)/);
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await expect(scores(page).nth(1)).not.toHaveAttribute("data-swt-look", /(^| )cf-fill( |$)/);
    await expect(scores(page).nth(1)).toHaveAttribute("data-swt-look", /(^| )cf-bar( |$)/);
  });
});

// A fill on every cell of four rows, under each way of striping: the rows' (SilverBullet's own, on the even rows'
// cells), the columns' (every other column of the body). (Pinned rows and columns have no rules' formats)
const FILLED = (meta: string) => `# Test\n\n| Item | Score | Note |\n|---|---|---|\n| Pear | 10 | a |\n| Fig | 60 | b |\n| Kiwi | 90 | c |\n| Plum | 20 | d |\n| <meta core.table conditions.rules='[{"format":"redFill"}]'${meta}> |\n`;

for (const [stripes, meta] of [
  ["rows", ""],
  ["columns", " themes.stripes='columns'"],
] as const) {
  test(`a cell's fill shows on every row, striped or not (stripes: ${stripes})`, startingOn(FILLED(meta)), async ({ page }) => {
    await expect(bodyRows(page)).toHaveCount(4);
    for (let column = 0; column < 3; column++) await expect.poll(() => looksOf(columnCells(page, column))).toEqual(Array(4).fill(expect.stringMatching(/(^| )cf-fill( |$)/)));
    // (No row hovered: its tint is not the case)
    await page.mouse.move(1, 1);
    for (let column = 0; column < 3; column++) {
      const colors: string[] = [];
      for (let row = 0; row < 4; row++) {
        const box = (await columnCells(page, column).nth(row).boundingBox())!;
        // (Clear of the cell's borders and its text)
        colors.push(await paintedAt(page, box.x + box.width - 4, box.y + 4));
      }
      expect(new Set(colors).size, `column ${column}: ${colors.join(" | ")}`).toBe(1);
    }
    // And the same fill in a plain column and a striped or pinned one
    const plain = (await columnCells(page, 0).nth(1).boundingBox())!;
    const striped = (await columnCells(page, 1).nth(1).boundingBox())!;
    if (stripes === "columns") expect(await paintedAt(page, striped.x + striped.width - 4, striped.y + 4)).toBe(await paintedAt(page, plain.x + plain.width - 4, plain.y + 4));
  });
}

for (const [stripes, meta] of [
  ["rows", ""],
  ["columns", " themes.stripes='columns'"],
] as const) {
  test(`a data bar shows on every row, striped or not (stripes: ${stripes})`, startingOn(FILLED(meta).replace('"redFill"', '"dataBar"')), async ({ page }) => {
    await expect(bodyRows(page)).toHaveCount(4);
    // (The second column: striped when the columns are)
    await expect.poll(() => looksOf(columnCells(page, 1))).toEqual(Array(4).fill(expect.stringMatching(/(^| )cf-bar( |$)/)));
    await page.mouse.move(1, 1);
    // (The bar is the cell's background image, from its left edge, on every row)
    const images = await columnCells(page, 1).evaluateAll((cells) => cells.map((c) => getComputedStyle(c).backgroundImage));
    for (const image of images) expect(image).toMatch(/^linear-gradient\(to right/);
  });
}

// A theme's ordinary rules on every cell, on a row's hover and on the striped rows (by a color or an image), of
// SilverBullet's own weight (one id): a conditionally formatted cell keeps its fill, its text color, its bar, its
// bold and its italic (a theme's weight or style kept where the format sets none); the palette's variable set on the
// root changes it on purpose (the library page's Styling)
const THEMED = `# Test\n\n| Item | Score | Qty | Note |\n|---|---|---|---|\n| Pear | 10 | 1 | a |\n| Fig | 60 | 5 | b |\n| Kiwi | 90 | 9 | c |\n| <meta core.table conditions.-c-item.rules='[{"format":"bold"}]' conditions.-c-note.rules='[{"format":["custom",{"style":{"italic":true}}]}]' conditions.-c-score.rules='[{"format":"redFill"}]' conditions.-c-qty.rules='[{"format":"dataBar"}]'> |\n`;
const THEME = `
#sb-main .cm-editor .sb-table-widget tbody tr td { color: rgb(1, 2, 3); background-color: rgb(4, 5, 6); font-weight: 300; font-style: oblique; }
#sb-main .cm-editor .sb-table-widget tbody tr:nth-of-type(even) td { color: rgb(1, 2, 3); background-color: rgb(10, 11, 12); }
#sb-main .cm-editor .sb-table-widget tbody tr:nth-of-type(odd) td { background-image: linear-gradient(rgb(13, 14, 15), rgb(13, 14, 15)); }
#sb-main .cm-editor .sb-table-widget tbody tr:hover td { color: rgb(7, 8, 9); background-color: rgb(7, 8, 9); background-image: none; }
`;

test("a theme's rules on cells, a row's hover and stripes leave a formatted cell as its rule says; its palette's variable changes it", startingOn(THEMED), async ({ page }) => {
  await expect.poll(() => looksOf(columnCells(page, 0))).toEqual(Array(3).fill(expect.stringMatching(/(^| )cf-bold( |$)/)));
  await expect.poll(() => looksOf(columnCells(page, 1))).toEqual(Array(3).fill(expect.stringMatching(/(^| )cf-fill( |$)/)));
  await expect.poll(() => looksOf(columnCells(page, 3))).toEqual(Array(3).fill(expect.stringMatching(/(^| )cf-italic( |$)/)));
  await expect.poll(() => looksOf(columnCells(page, 2))).toEqual(Array(3).fill(expect.stringMatching(/(^| )cf-bar( |$)/)));
  // (The pointer away: no row under it)
  await page.mouse.move(1, 1);
  await expect(bodyRows(page).locator(":scope:hover")).toHaveCount(0);
  const looks = () =>
    bodyRows(page).evaluateAll((rows) =>
      rows.map((row) => {
        const cells = [...row.querySelectorAll(":scope > td")];
        const [item, score, qty, note] = cells.map((cell) => getComputedStyle(cell));
        const content = (at: number) => getComputedStyle(cells[at]!.querySelector(":scope > [data-testid='swt-cell-content']")!);
        return {
          bold: [item!.fontWeight, content(0).fontWeight],
          italic: [note!.fontStyle, content(3).fontStyle],
          fill: score!.backgroundColor,
          over: score!.backgroundImage,
          color: score!.color,
          bar: qty!.backgroundImage,
        };
      }),
    );
  const before = await looks();
  for (const look of before) expect(look.bar).toContain("gradient");
  await page.addStyleTag({ content: THEME });
  // (The theme applies where no format sets the same: the bold cell's color and style, the italic cell's weight)
  await expect(columnCells(page, 0).first()).toHaveCSS("color", "rgb(1, 2, 3)");
  await expect(columnCells(page, 0).first()).toHaveCSS("font-style", "oblique");
  await expect(columnCells(page, 3).first()).toHaveCSS("font-weight", "300");
  expect(await looks()).toEqual(before);
  // A row under the pointer and a striped one, each formatted cell as before
  for (const row of [0, 1]) {
    await hoverCell(page, columnCells(page, 0).nth(row));
    await expect(columnCells(page, 0).nth(row)).toHaveCSS("background-color", "rgb(7, 8, 9)");
    expect((await looks())[row]).toEqual(before[row]);
  }
  await page.addStyleTag({ content: ":root { --swt-cf-red-fill: rgb(20, 21, 22); }" });
  await expect(columnCells(page, 1).nth(2)).toHaveCSS("background-color", "rgb(20, 21, 22)");
});

// A fill on the first column of the rows over 50 (the user's case: the name column's third row filled yellow), the
// second column plain
const EDITED = `# Test\n\n| Item | Score |\n|---|---|\n| Pear | 10 |\n| Fig | 60 |\n| Kiwi | 90 |\n| <meta core.table conditions.-c-item.rules='[{"when":["formula",{"formula":"[@Score] &gt; 50"}],"format":"yellowFill"}]'> |\n`;

test("a cell edited keeps its row's height, filled by a rule or not", startingOn(EDITED), async ({ page }) => {
  // (The rule's fill drawn: the third row's name cell painted otherwise than the first's)
  const fill = (row: number) => columnCells(page, 0).nth(row).evaluate((cell) => getComputedStyle(cell).backgroundColor);
  await expect.poll(async () => (await fill(2)) !== (await fill(0))).toBe(true);
  for (const [name, column, at] of [
    ["filled", 0, 2],
    ["plain, beside a filled one", 1, 2],
    ["plain", 0, 0],
  ] as const) {
    const row = bodyRows(page).nth(at);
    const cell = columnCells(page, column).nth(at);
    const before = (await row.boundingBox())!.height;
    await editCell(page, cell);
    expect((await row.boundingBox())!.height, name).toBe(before);
    expect((await cell.boundingBox())!.height, name).toBe(before);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("swt-cell-editor")).toHaveCount(0);
  }
});
