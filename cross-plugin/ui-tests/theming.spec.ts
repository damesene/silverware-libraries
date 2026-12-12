// A user's theme by the styling variables (each library page's Styling, docs/silverware-theming-api.md): a
// `space-style` block on a page under Library/ setting a plugin's variables on the root restyles its parts, no
// `!important` needed, wherever the user's page sorts (Library/UiCross/… sorts before Library/damesene/…, so a rule of
// ours on the same element and of the same weight would win). One test a plugin.
import type { Locator, Page } from "@playwright/test";
import { docxOf } from "../../silverware-assets-docx/ui-tests/helpers.ts";
import { pdfOf } from "../../silverware-assets-pdf/ui-tests/helpers.ts";
import { xlsxOf } from "../../silverware-assets-xlsx/ui-tests/helpers.ts";
import { silverbulletServer } from "../../scripts/silverbullet-servers.ts";
import { expect, root, runSilverBulletCommand, test } from "./helpers.ts";

const COLOR = "rgb(1, 2, 3)";
const BACKGROUND = "rgb(4, 5, 6)";
const LINE = "rgb(7, 8, 9)";

/** The user's style page: a space-style block of these rules, marked as this run's */
const theme = (css: string) => ({ "Theme.md": `# Theme\n\n\`\`\`space-style\n/* ${mark()} */\n${css}\n\`\`\`\n` });
const mark = () => `theme of ${test.info().testId} ${test.info().repeatEachIndex} ${test.info().retry}`;

/**
 * The style page written, once SilverBullet serves it among its Library pages (`/.tooling`, which a client loads its
 * styles from as it starts: a client started before its server saw the page had none of it)
 */
async function served(page: Page): Promise<void> {
  const { port } = silverbulletServer(test.info().parallelIndex, process.env.SW_SB_SPACE ?? "");
  await expect.poll(async () => (await page.request.get(`http://127.0.0.1:${port}/.tooling`)).text()).toContain(mark());
}

/** A plugin's text and ground set on the root (and SilverBullet's shared ones elsewhere, which its own beat) */
const rooted = (prefix: string) => `:root {\n  --sw-color: rgb(200, 0, 0);\n  --sw-background: rgb(0, 200, 0);\n  --${prefix}-color: ${COLOR};\n  --${prefix}-background: ${BACKGROUND};\n}`;

/** An element in the colors set */
async function themed(target: Locator): Promise<void> {
  await expect(target).toHaveCSS("color", COLOR);
  await expect(target).toHaveCSS("background-color", BACKGROUND);
}

/** A command of a plugin's run, once defined */
async function run(page: Page, name: string): Promise<void> {
  expect(await runSilverBulletCommand(page, name), name).toBe(true);
}

const TASKS = { "Page/db-tasks": root("tasks", "Tasks", "    note: { type: text, label: Note }"), "Page/db-tasks/Fix login": "---\ntags: [db]\n_database:\n  rank: a0\n---\n" };
const DATABASE = "```silverware-database\nid: tasks\nview: list\n```\n";

test("Silverware Table: its accent and SilverBullet's shared variables in its settings; a built-in theme's variable set anew on its own selector", async ({ page, space, library }) => {
  await library(
    theme(
      [
        `:root {\n  --sw-color: ${COLOR};\n  --sw-background: ${BACKGROUND};\n  --swt-accent: ${LINE};\n}`,
        `.sb-table-widget[data-swt-theme="slate"] {\n  --swt-head-bg: ${BACKGROUND};\n}`,
      ].join("\n"),
    ),
  );
  await served(page);
  await space.open({ Page: "# Page\n\n| Name | Qty |\n|---|---|\n| Pear | 1 |\n| <meta core.table themes.name='slate'> |\n\nAfter\n" }, "Page");
  const table = page.locator(".sb-table-widget[data-testid='swt-table']");
  await expect(table).toHaveAttribute("data-swt-theme", "slate");
  // (The user's value over the built-in theme's, which SilverBullet's header then reads)
  await expect.poll(() => table.evaluate((widget) => getComputedStyle(widget).getPropertyValue("--swt-head-bg").trim())).toBe(BACKGROUND);
  await run(page, "Silverware Table: Settings");
  await themed(page.getByRole("dialog", { name: "Silverware Table settings", exact: true }));
  await expect(page.getByRole("dialog", { name: "Silverware Table settings", exact: true }).getByTestId("swt-settings-save")).toHaveCSS("background-color", LINE);
});

test("Silverware Database: its own variables over the shared ones, in its view's menu and its settings", async ({ page, space, library }) => {
  await library(theme(rooted("swd")));
  await served(page);
  await space.open({ Page: `# Page\n\n${DATABASE}\nAfter\n`, ...TASKS }, "Page");
  await page.locator("[data-testid='swd-place'] [data-testid='swd-view-picker']").click();
  await themed(page.getByTestId("swd-popup"));
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("swd-popup")).toHaveCount(0);
  await run(page, "Silverware Database: Settings");
  await themed(page.getByRole("dialog", { name: "Silverware Database settings", exact: true }));
});

test("Silverware Toolbar: its own variables in its settings", async ({ page, space, library }) => {
  await library(theme(rooted("swb")));
  await served(page);
  await space.open({ Page: "# Page\n\nSome words here\n" }, "Page");
  await run(page, "Silverware Toolbar: Settings");
  await themed(page.getByRole("dialog", { name: "Silverware Toolbar settings", exact: true }));
});

test("Silverware Tags: its own variables in its workspace", async ({ page, space, library }) => {
  await library(theme(rooted("swg")));
  await served(page);
  await space.open({ Page: "# Page\n\nWords #fruit\n" }, "Page");
  await run(page, "Silverware Tags: Manager");
  await themed(page.getByRole("dialog", { name: "Tags", exact: true }));
});

test("Silverware Chart: its own variables in a chart's bar", async ({ page, space, library }) => {
  await library(theme(rooted("swc")));
  await served(page);
  await space.open({ Page: "# Page\n\n```mermaid\nxychart-beta\n  x-axis [a, b, c]\n  bar [3, 5, 2]\n```\n\nAfter\n" }, "Page");
  await page.getByTestId("swc-chart").hover();
  await themed(page.getByTestId("swc-bar").filter({ visible: true }));
});

test("Silverware Layout: its own variables in its settings", async ({ page, space, library }) => {
  await library(theme(rooted("swl")));
  await served(page);
  await space.open({ Page: "# Page\n\nSome words here\n" }, "Page");
  await run(page, "Silverware Layout: Settings");
  await themed(page.getByRole("dialog", { name: "Silverware Layout", exact: true }));
});

test("Silverware Assets: its own variables in its settings", async ({ page, space, library }) => {
  await library(theme(rooted("swa")));
  await served(page);
  await space.open({ Page: "# Page\n\nSome words here\n" }, "Page");
  await run(page, "Silverware Assets: Settings");
  await themed(page.getByRole("dialog", { name: "Silverware Assets", exact: true }));
});

test("Silverware Icons: its own line in the picker", async ({ page, space, library }) => {
  await library(theme(`:root {\n  --sw-line: rgb(200, 0, 0);\n  --swi-line: ${LINE};\n}`));
  await served(page);
  await space.open({ Page: `# Page\n\n${DATABASE}\nAfter\n`, ...TASKS }, "Page");
  await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).click();
  await page.getByTestId("swd-peek-icon").click();
  await expect(page.locator("[data-testid='swd-pop'] [data-testid='swi-picker'] [role='tablist']")).toHaveCSS("border-bottom-color", LINE);
});

test("Silverware Assets DOCX, XLSX and PDF: their own variables in a file's preview", async ({ page, space, library }) => {
  await library(theme(`${rooted("swa-docx")}\n${rooted("swa-xlsx")}\n:root {\n  --swa-pdf-color: ${COLOR};\n}`));
  await served(page);
  const files = (name: string) => `![[${space.folder}/${name}|||{ view: preview }]]`;
  await space.open(
    { Page: `# Page\n\n${files("doc.docx")}\n\n${files("book.xlsx")}\n\n${files("doc.pdf")}\n\nAfter\n` },
    "Page",
    {
      "doc.docx": await docxOf([["The first page's words."]]),
      "book.xlsx": await xlsxOf((workbook) => void workbook.addWorksheet("Sheet").addRow(["A", 1])),
      "doc.pdf": pdfOf([[200, 30, 30]]),
    },
  );
  await expect(page.locator("#sb-main [data-testid='swa-docx-preview']")).toHaveCSS("color", COLOR);
  await expect(page.locator("#sb-main [data-testid='swa-xlsx-preview']")).toHaveCSS("color", COLOR);
  // The PDF's page drawn: its edge a share of the color set (as the style page mixes it, read by the browser alike)
  const drawn = page.locator('#sb-main [data-testid="swa-pdf-preview"][data-swa-pdf-state="page"] > img');
  await expect(drawn).toHaveCount(1);
  const edge = await page.evaluate((color) => {
    const probe = document.createElement("div");
    probe.style.boxShadow = `0 0 0 1px color-mix(in srgb, ${color} 14%, transparent)`;
    document.body.append(probe);
    const shadow = getComputedStyle(probe).boxShadow;
    probe.remove();
    return shadow;
  }, COLOR);
  await expect(drawn).toHaveCSS("box-shadow", edge);
});
