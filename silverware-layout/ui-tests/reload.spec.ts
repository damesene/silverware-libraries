// SilverBullet's System: Reload (docs/silverware-core-work.md, step S, item 2): Space Lua loaded again runs the init
// page again on the module already loaded. After it a grid's cell is edited as before, by one editor, a key typed written once.
import { boxOf, cellField, expect, fieldState, gridsDrawn, onSilverBullet, PIXEL_PNG, reloadSpaceLua, test } from "./helpers.ts";

const GRID = "# Grid\n\n<grid>\n<cell>\n\nLeft text\n\n</cell>\n<cell>\n\nRight\n\n</cell>\n</grid>\n";

test("after System: Reload a cell is edited by one editor, a key typed written once", async ({ page, space }) => {
  test.skip(!onSilverBullet, "System: Reload is SilverBullet's");
  await space.open({ Page: GRID }, "Page");
  await gridsDrawn(page);
  await reloadSpaceLua(page);
  await page.locator("#sb-main [data-testid='swl-grid-cell']").first().click();
  await expect(cellField(page)).toHaveCount(1);
  await expect.poll(async () => (await fieldState(page)).focused).toBe(true);
  await page.keyboard.press("Control+End");
  await page.keyboard.type("X");
  await expect.poll(async () => (await fieldState(page)).text).toBe("Left textX");
});

// Step S's case left for step 8 (docs/silverware-core-work.md): each widget plugin registers its provider with Silverware
// Layout again as Space Lua loads again. After it each kind of widget has one handle, and its drag is written into its
// own markdown once, by the provider of this load: a table's metadata, a chart's block, a database's block, a file's embed.
const LOREM = "Quisque placerat sollicitudin leo, quis sollicitudin dui pretium in.";
const ROOT = `---\ntags: [db-root]\n_database:\n  id: uireload\n  name: Tasks\n  version: 1\n  properties:\n    status: { type: select, label: Status, options: [Todo, Done] }\n---\n`;
const ITEM = `---\ntags: [db]\nstatus: Todo\n_database:\n  rank: a\n---\n`;
const WIDGETS = {
  table: { page: `# Table\n\n${LOREM}\n\n| Name | Amount |\n| --- | --- |\n| a | 1 |\n\n${LOREM}\n`, widget: '.sb-table-widget[data-testid="swt-table"]', written: /layout\.width='\d+'/ },
  chart: { page: `# Chart\n\n${LOREM}\n\n\`\`\`mermaid\nxychart-beta\n  x-axis [a, b, c]\n  bar [3, 5, 2]\n\`\`\`\n\n${LOREM}\n`, widget: '[data-testid="swc-widget"]', written: /\n%% layout\.width: \d+\n```/ },
  database: { page: `# Database\n\n${LOREM}\n\n\`\`\`silverware-database\nid: uireload\n\`\`\`\n\n${LOREM}\n`, widget: "[data-testid='swd-place']", written: /\nlayout\.width: "?\d+"?\n```/ },
  file: { page: `# File\n\n${LOREM}\n\n![[FOLDER/photo.png|Photo|200|{ view: full }]]\n\n${LOREM}\n`, widget: "#sb-main [data-swa-type]", written: /photo\.png\|Photo\|2[3-9]\d\|\{ view: full \}\]\]/ },
} as const;

test.describe("after System: Reload each widget has one handle, its drag written by the provider registered again", () => {
  test.use({ viewport: { width: 1600, height: 900 } });
  for (const [kind, { page: text, widget, written }] of Object.entries(WIDGETS)) {
    test(`a ${kind}`, async ({ page, space }) => {
      test.skip(!onSilverBullet, "System: Reload is SilverBullet's");
      await space.open({ Page: text.replace("FOLDER", space.folder), "db-uireload": ROOT, "db-uireload/First task": ITEM }, "Page", { "photo.png": PIXEL_PNG });
      const shown = page.locator(widget).first();
      await expect(shown).toBeVisible();
      await reloadSpaceLua(page);
      // (Each init page run again: the widget hovered once its plugin's commands are defined anew is laid out by this load's provider)
      const b = await boxOf(shown);
      await page.mouse.move(b.x + 40, b.y + b.height / 2);
      const bar = page.getByTestId("swl-handle-bar");
      await expect(bar).toHaveCount(1);
      await expect(bar).toBeVisible();
      const at = await boxOf(bar);
      await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
      await page.mouse.down();
      await page.mouse.move(at.x + 40, at.y + at.height / 2, { steps: 4 });
      await page.mouse.move(at.x + 80, at.y + at.height / 2, { steps: 4 });
      await page.mouse.up();
      await expect.poll(async () => (await space.saved("Page")) ?? "").toMatch(written);
      expect(((await space.saved("Page")) ?? "").match(/layout\.width|Photo\|/g)).toHaveLength(1);
      await expect(page.getByTestId("swl-handle-bar")).toHaveCount(1);
    });
  }
});
