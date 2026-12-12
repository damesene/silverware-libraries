// On a phone (the "touch" project: a Pixel 7), no browser's tap highlight (the grey or blue box a phone draws over what
// a finger taps) on the plugins' own controls, each plugin's and those of shared/'s frames (a dialog, a menu, a side
// panel), while SilverBullet's own elements keep theirs, its markdown rendered in a grid's cell too: the property is
// inherited, so a rule on an element of SilverBullet's would reach all in it.
import type { Locator, Page } from "@playwright/test";
import { docxOf } from "../../silverware-assets-docx/ui-tests/helpers.ts";
import { pdfOf } from "../../silverware-assets-pdf/ui-tests/helpers.ts";
import { xlsxOf } from "../../silverware-assets-xlsx/ui-tests/helpers.ts";
import { expect, gridsDrawn, root, runSilverBulletCommand, test } from "./helpers.ts";

// (As Chromium gives `transparent`. Each element's check soft: a run tells every one lacking it)
const NONE = "rgba(0, 0, 0, 0)";

/** The tap highlight's color an element has (the first the locator finds), once it is there */
async function highlightOf(target: Locator): Promise<string> {
  await expect(target.first()).toBeAttached();
  return target.first().evaluate((element) => getComputedStyle(element).getPropertyValue("-webkit-tap-highlight-color"));
}

/** What SilverBullet's own elements have: the browser's default, read from a button of its top bar */
const defaultOf = (page: Page) => highlightOf(page.locator("#sb-top button"));

// A pixel of PNG
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const TABLE = "| Name | Qty |\n|---|---|\n| Pear | 1 |\n| Fig | 2 |\n";
const DATABASE = "```silverware-database\nid: tasks\nview: list\n```\n";
const CHART = "```mermaid\nxychart-beta\n  x-axis [a, b, c]\n  bar [3, 5, 2]\n```\n";
const GRID = "<grid>\n<cell>\n\nLeft [[Other]] text\n\n</cell>\n<cell>\n\nRight text\n\n</cell>\n</grid>\n";
const TASKS = { "Page/db-tasks": root("tasks", "Tasks", "    note: { type: text, label: Note }"), "Page/db-tasks/Fix login": "---\ntags: [db]\n_database:\n  rank: a0\n---\n" };

test("in the page: a table's controls, a database, a chart, a grid, a file's controls and the viewers' previews have no tap highlight; SilverBullet's top bar and table cells keep theirs", async ({ page, space }) => {
  const files = (name: string) => `![[${space.folder}/${name}|||{ view: preview }]]`;
  await space.open(
    { Page: `# Page\n\nSome words here\n\n${TABLE}\n${DATABASE}\n${CHART}\n${GRID}\n${files("a.png")}\n\n${files("doc.docx")}\n\n${files("book.xlsx")}\n\n${files("doc.pdf")}\n\nAfter\n`, ...TASKS },
    "Page",
    {
      "a.png": PNG,
      "doc.docx": await docxOf([["The first page's words."]]),
      "book.xlsx": await xlsxOf((workbook) => void workbook.addWorksheet("Sheet").addRow(["A", 1])),
      "doc.pdf": pdfOf([[200, 30, 30]]),
    },
  );
  await gridsDrawn(page);
  const browsers = await defaultOf(page);
  expect(browsers).not.toBe(NONE);
  // Silverware Table: a cell tapped, its selection's handles (laid in SilverBullet's table) none; the table's cells,
  // SilverBullet's, the browser's
  const cell = page.locator(".sb-table-widget[data-testid='swt-table'] tr[data-swt-row]").first().locator("td").first();
  await cell.tap();
  expect.soft(await highlightOf(page.locator(".sb-table-widget [data-testid='swt-select-start']"))).toBe(NONE);
  expect(await highlightOf(cell)).toBe(browsers);
  // Its toolbar's element, floating (made once, shown or not)
  expect.soft(await highlightOf(page.getByTestId("swt-bar"))).toBe(NONE);
  // Silverware Database: its view's control and an item's name
  expect.soft(await highlightOf(page.locator("[data-testid='swd-place'] [data-testid='swd-view-picker']"))).toBe(NONE);
  expect.soft(await highlightOf(page.locator("[data-testid='swd-place'] [data-testid='swd-list-name']"))).toBe(NONE);
  // Silverware Chart: the chart drawn
  expect.soft(await highlightOf(page.getByTestId("swc-chart"))).toBe(NONE);
  // Silverware Layout: a grid's cell
  expect.soft(await highlightOf(page.locator("#sb-main [data-testid='swl-grid-cell']"))).toBe(NONE);
  // ... its markdown rendered by SilverBullet in it the browser's, as in the page
  expect(await highlightOf(page.locator("#sb-main [data-testid='swl-grid-cell'] a"))).toBe(browsers);
  // Silverware Assets: a file's "…"
  expect.soft(await highlightOf(page.locator("#sb-main [data-swa-type='image'] [data-testid='swa-more']"))).toBe(NONE);
  // The viewers: each preview
  for (const preview of ["[data-testid='swa-docx-preview']", "[data-testid='swa-xlsx-preview']", "[data-testid='swa-pdf-preview']"]) expect.soft(await highlightOf(page.locator(`#sb-main ${preview}`))).toBe(NONE);
  // SilverBullet's page text keeps the browser's
  expect(await highlightOf(page.locator(".cm-content"))).toBe(browsers);
  // Silverware Assets' menu (shared/menu.css, another base) and its file panel (shared/sidepanel.css, another base)
  await page.locator("#sb-main [data-swa-type='image'] [data-testid='swa-more']").tap();
  const open = page.locator("[data-testid='swa-popup'] [data-testid='swa-menu-item']", { hasText: "Open in side panel" });
  expect.soft(await highlightOf(open)).toBe(NONE);
  await open.tap();
  expect.soft(await highlightOf(page.locator("[data-testid='swa-side-panel'] [data-testid='swa-panel-close']"))).toBe(NONE);
});

test("over the page: the toolbar, a menu, a side panel, the icons' picker and a dialog have no tap highlight", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\nSome words here\n\n${DATABASE}\nAfter\n`, ...TASKS }, "Page");
  const browsers = await defaultOf(page);
  expect(browsers).not.toBe(NONE);
  // Silverware Toolbar: its bar, shown as the page's text is tapped
  await page.locator(".cm-line", { hasText: "Some words here" }).getByText("Some words here").tap({ position: { x: 20, y: 5 } });
  expect.soft(await highlightOf(page.getByRole("toolbar", { name: "Format the selection" }).getByTestId("swb-button"))).toBe(NONE);
  // A menu (shared/menu.css): the database's views
  await page.getByTestId("swd-view-picker").tap();
  expect.soft(await highlightOf(page.locator("[data-testid='swd-popup'] [data-testid='swd-menu-item']"))).toBe(NONE);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("swd-popup")).toHaveCount(0);
  // A side panel (shared/sidepanel.css): the database's peek; in it the icons' picker, in the database's popover
  await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).tap();
  expect.soft(await highlightOf(page.locator("[data-testid='swd-peek'] [data-testid='swd-peek-close']"))).toBe(NONE);
  await page.getByTestId("swd-peek-icon").tap();
  expect.soft(await highlightOf(page.locator("[data-testid='swd-pop'] [data-testid='swi-picker'] [role='tab']"))).toBe(NONE);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("swd-pop")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("swd-peek")).toHaveCount(0);
  // A dialog (shared/dialog.css): Silverware Tags' manager
  expect(await runSilverBulletCommand(page, "Silverware Tags: Manager")).toBe(true);
  expect.soft(await highlightOf(page.getByRole("dialog", { name: "Tags", exact: true }).getByRole("button"))).toBe(NONE);
  expect.soft(await highlightOf(page.getByTestId("swg-dialog-backdrop"))).toBe(NONE);
  // SilverBullet's top bar keeps the browser's, a dialog of ours open or not
  expect(await defaultOf(page)).toBe(browsers);
});

test("a button with no look of its own when pressed (Silverware Toolbar's settings, New) shows a ground while pressed, none as it is let go", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\nSome words here\n" }, "Page");
  expect(await runSilverBulletCommand(page, "Silverware Toolbar: Settings")).toBe(true);
  const dialog = page.getByRole("dialog", { name: "Silverware Toolbar settings", exact: true });
  await dialog.locator('[data-swb-tab="toolbars"]').tap();
  const button = dialog.getByTestId("swb-settings-toolbar-new");
  await expect(button).toBeVisible();
  const ground = () => button.evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(await ground()).toBe(NONE);
  const toolbars = dialog.getByTestId("swb-settings-toolbar-tab");
  const before = await toolbars.count();
  // Pressed and held, so its look is read (by the mouse: a tap cannot be held midway), then the press moved off it
  // before it is let go: nothing made
  const box = (await button.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  expect(await ground()).not.toBe(NONE);
  await page.mouse.move(box.x + box.width / 2, box.y - 200);
  await page.mouse.up();
  expect(await ground()).toBe(NONE);
  await expect(toolbars).toHaveCount(before);
});

test("Silverware Layout's handle and place picker and the document readers (DOCX, XLSX) have no tap highlight", async ({ page, space }) => {
  await space.open(
    {
      Page: `# Page\n\nFirst words\n\nSecond words\n\n${GRID}\n![[${space.folder}/doc.docx|Doc||{ view: full }]]\n\n![[${space.folder}/book.xlsx|Book||{ view: full }]]\n\nAfter\n`,
    },
    "Page",
    { "doc.docx": await docxOf([["The first page's words."]]), "book.xlsx": await xlsxOf((workbook) => void workbook.addWorksheet("Sheet").addRow(["A", 1])) },
  );
  await gridsDrawn(page);
  const browsers = await defaultOf(page);
  expect(browsers).not.toBe(NONE);
  // The readers, each its bar's buttons and its scroller
  for (const reader of ["[data-testid='swa-docx-reader']", "[data-testid='swa-xlsx-reader']"]) {
    expect.soft(await highlightOf(page.locator(`#sb-main ${reader}`))).toBe(NONE);
    expect.soft(await highlightOf(page.locator(`#sb-main ${reader} button`))).toBe(NONE);
  }
  // The grid's handle (a widget's, shown as the grid is tapped)
  await page.locator("#sb-main [data-testid='swl-grid-cell']").nth(1).tap();
  expect.soft(await highlightOf(page.getByTestId("swl-handle"))).toBe(NONE);
  await page.keyboard.press("Escape");
  // The place picker (Move to grid): its bar and its buttons
  await page.locator(".cm-line", { hasText: "First words" }).getByText("First words").tap();
  expect(await runSilverBulletCommand(page, "Silverware Layout: Move to grid")).toBe(true);
  expect.soft(await highlightOf(page.getByTestId("swl-pick-bar"))).toBe(NONE);
  expect.soft(await highlightOf(page.locator("[data-testid='swl-pick-bar'] button"))).toBe(NONE);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("swl-pick-bar")).toHaveCount(0);
});
