// A widget snapped to a guide, in SilverBullet: a Silverware Table table, a Silverware Database database and a grid on
// one page, each dragged by its handle to the same guide, end exactly at its line, and each handle stands as far off its
// widget's edge as the others', held and at rest after it is let go (a grid's cell edited too, which draws its lines).
// Locked because the grid's geometry regressed more than once (a grid reaching about 12 px past the guide, its handle
// on its edge: while it was dragged, then at rest with a cell edited).
import type { Locator, Page } from "@playwright/test";
import { boxOf, expect, gridsDrawn, test } from "./helpers.ts";

const LOREM = "Quisque placerat sollicitudin leo, quis sollicitudin dui pretium in. Donec vulputate a turpis at convallis.";
const root = `---\ntags: [db-root]\n_database:\n  id: uiguides\n  name: Tasks\n  version: 1\n  properties:\n    status: { type: select, label: Status, options: [Todo, Done] }\n---\n`;
const item = `---\ntags: [db]\nstatus: Todo\n_database:\n  rank: a\n---\n`;
const TABLE = "| Name | Amount |\n| --- | --- |\n| a | 1 |\n| b | 2 |\n";
const DATABASE = "```silverware-database\nid: uiguides\n```\n";
const GRID = "<grid>\n<cell>\n\nLeft text\n\n</cell>\n<cell>\n\nRight text\n\n</cell>\n</grid>\n";
const PAGE = `# Guides\n\n${LOREM}\n\n${TABLE}\n${LOREM}\n\n${DATABASE}\n${LOREM}\n\n${GRID}\n${LOREM}\n`;

test.use({ viewport: { width: 1600, height: 900 } });

/** What the user sees of each widget: its own box, where its edge is drawn */
const widgets = (page: Page): Record<"table" | "database" | "grid", Locator> => ({
  table: page.locator("#sb-main .sb-table-widget"),
  database: page.getByTestId("swd-place"),
  grid: page.locator("#sb-main").getByTestId("swl-grid"),
});

/** The widget's handle shown (the pointer over it) and its bar's box */
async function barOf(page: Page, widget: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  await widget.scrollIntoViewIfNeeded();
  const b = await boxOf(widget);
  await page.mouse.move(b.x + 40, b.y + Math.min(b.height / 2, 20));
  const bar = page.getByTestId("swl-handle-bar");
  await expect(bar).toBeVisible();
  // (The bar placed beside this widget, not still beside one before it)
  await expect.poll(async () => Math.abs((await boxOf(bar)).y + (await boxOf(bar)).height / 2 - (b.y + Math.min(b.height / 2, 20))) < b.height).toBe(true);
  return boxOf(bar);
}

/**
 * The rightmost x a widget draws anything at in its rows, from the screen's pixels (its border, a grid's lines while it is
 * resized, which may lie outside its box): searched from `to` back to `from`, the column at `to` taken as the ground. The
 * handle and the guides are hidden for the picture alone (what is measured is the widget)
 */
async function drawnRight(page: Page, widget: Locator, from: number, to: number): Promise<number> {
  const box = await boxOf(widget);
  const view = page.viewportSize()!;
  const top = Math.max(0, Math.round(box.y));
  const height = Math.min(view.height, Math.round(box.y + box.height)) - top;
  const shot = await page.screenshot({
    clip: { x: Math.round(from), y: top, width: Math.round(to - from), height },
    style: "[data-testid='swl-handle'], [data-testid='swl-handle-guide'] { visibility: hidden !important; }",
  });
  const last = await page.evaluate(async (png) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    const { data, width, height } = context.getImageData(0, 0, image.width, image.height);
    let found = -1;
    for (let y = 0; y < height; y++) {
      const at = (x: number) => (y * width + x) * 4;
      const ground = at(width - 1);
      for (let x = width - 2; x > found; x--) {
        const differs = Math.abs(data[at(x)]! - data[ground]!) + Math.abs(data[at(x) + 1]! - data[ground + 1]!) + Math.abs(data[at(x) + 2]! - data[ground + 2]!) > 24;
        if (differs) found = x;
      }
    }
    return found;
  }, shot.toString("base64"));
  return last < 0 ? Number.NaN : Math.round(from) + last;
}

test("a table, a database and a grid snapped to the same guide end at its line, each handle as far off its widget's drawn edge", async ({ page, space }) => {
  await space.open({ "db-uiguides": root, "db-uiguides/First task": item, Page: PAGE }, "Page");
  await gridsDrawn(page, 1);
  await expect(widgets(page).database.getByText("First task")).toBeVisible();
  const bar = page.getByTestId("swl-handle-bar");

  const drawn: Record<string, number> = {};
  const gaps: Record<string, number> = {};
  const boxes: Record<string, number> = {};
  const held: Record<string, number> = {};
  const rest: Record<string, number> = {};
  let guide = Number.NaN;
  for (const name of ["table", "database", "grid"] as const) {
    const widget = widgets(page)[name];
    const at = await barOf(page, widget);
    const start = await boxOf(widget);
    // (The pointer's way from the widget's edge, kept as it drags: the edge then where the pointer is less it)
    const offset = at.x + at.width / 2 - (start.x + start.width);
    await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
    await page.mouse.down();
    // Towards the 1200 px guide (the text about 750 px wide, centred: its right line about 225 px further right)
    await page.mouse.move(at.x + 120, at.y + at.height / 2, { steps: 5 });
    const line = page.locator('[data-swl-guide="1200 px"]');
    await expect(line).toBeVisible();
    // (The line's pixel: where a widget of the guide's width has its last one, or the one after it)
    guide = (await boxOf(line)).x;
    await page.mouse.move(guide + offset, at.y + at.height / 2, { steps: 5 });
    await expect(line).toHaveCSS("border-left-style", "solid");
    // Snapped and still held, as the user sees it against the guide: what it draws ends at the line, its bar as far off it
    await expect.poll(async () => Math.abs((await boxOf(widget)).x + (await boxOf(widget)).width - guide)).toBeLessThanOrEqual(1);
    drawn[name] = await drawnRight(page, widget, guide - 40, guide + 60);
    gaps[name] = Math.round((await boxOf(bar)).x - (drawn[name]! + 1));
    held[name] = (await boxOf(widget)).width;
    await page.mouse.up();
    await expect(page.getByTestId("swl-handle-guide")).toHaveCount(0);
    // (Written: the table's and the database's width a line of their markdown, the grid's an attribute of its line)
    const written = name === "grid" ? /<grid[^>]* width="\d+"/g : /layout\.width/g;
    await expect.poll(async () => ((await space.saved("Page")) ?? "").match(written)?.length ?? 0).toBe(name === "database" ? 2 : 1);
    // Drawn anew at the width written: its box ends at the line too
    await expect.poll(async () => Math.round((await boxOf(widgets(page)[name])).width)).toBe(1200);
    const box = await boxOf(widgets(page)[name]);
    boxes[name] = box.x + box.width;
    expect(Math.abs(box.width - held[name]!), `${name}'s width let go as it was held`).toBeLessThanOrEqual(1);
    await page.mouse.move(5, 5);
    await expect(bar).toBeHidden();
  }
  // At rest, a cell of the grid edited (its lines drawn): what it draws, its cells' text and the field edited end at the
  // guide, its first cell starts in it, and each handle stands as far off its widget as held
  const grid = widgets(page).grid;
  await grid.getByText("Right text").click();
  const field = page.getByTestId("swl-grid-editor");
  await expect(field).toBeVisible();
  const gridBox = await boxOf(grid);
  expect(Math.abs(gridBox.x + gridBox.width - guide), "the grid's box ends at the guide at rest").toBeLessThanOrEqual(1);
  const fieldBox = await boxOf(field);
  expect(fieldBox.x + fieldBox.width, "the field edited ends in the grid").toBeLessThanOrEqual(gridBox.x + gridBox.width + 0.5);
  const first = await boxOf(grid.getByText("Left text"));
  expect(first.x, "the first cell's text starts in the grid").toBeGreaterThanOrEqual(gridBox.x - 0.5);
  for (const name of ["table", "database", "grid"] as const) {
    const at = await barOf(page, widgets(page)[name]);
    // (The field kept edited as the pointer goes over the grid)
    if (name === "grid") await expect(field).toBeVisible();
    const right = await drawnRight(page, widgets(page)[name], guide - 40, guide + 60);
    expect(Math.abs(right + 1 - guide), `what ${name} draws at rest ends at the guide (${right} against ${guide})`).toBeLessThanOrEqual(1);
    rest[name] = Math.round(at.x - (right + 1));
  }
  expect(Math.abs(rest.grid! - rest.table!), `the grid's bar at rest as far off its edge as the table's (${JSON.stringify(rest)})`).toBeLessThanOrEqual(1);
  expect(Math.abs(rest.database! - rest.table!), `the database's bar at rest as far off its edge as the table's (${JSON.stringify(rest)})`).toBeLessThanOrEqual(1);
  expect(Math.abs(rest.table! - gaps.table!), `the table's bar as far off at rest as held (${JSON.stringify({ rest, gaps })})`).toBeLessThanOrEqual(1);
  for (const name of Object.keys(drawn)) {
    expect(Math.abs(boxes[name]! - guide), `${name}'s box ends at the guide`).toBeLessThanOrEqual(1);
    expect(Math.abs(drawn[name]! + 1 - guide), `what ${name} draws ends at the guide (${drawn[name]} against ${guide})`).toBeLessThanOrEqual(1);
  }
  // (Within a pixel: a widget's edge at half a pixel is drawn on the one pixel or the next)
  expect(gaps.table, `the table's bar off its edge (${JSON.stringify(gaps)})`).toBeGreaterThan(2);
  expect(Math.abs(gaps.database! - gaps.table!), `the database's bar as far off its edge as the table's (${JSON.stringify(gaps)})`).toBeLessThanOrEqual(1);
  expect(Math.abs(gaps.grid! - gaps.table!), `the grid's bar as far off its edge as the table's (${JSON.stringify(gaps)})`).toBeLessThanOrEqual(1);
});
