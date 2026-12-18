import type { Page } from "@playwright/test";
import { ranksInOrder } from "../src/domain/rank.ts";
import { expect, test } from "./helpers.ts";

// The filter's help (docs/archive/silverware-database-filter-helpers.md): under the field with the focus, what it understands
// (a press rewriting the field's text) and its property's values to tick into `=a|b`, of every item (those past Load
// more too); typed in as the field is, the view filtered at once, the block written only once the field is left

const ROOT = [
  "---",
  "tags: [db-root]",
  "_database:",
  "  id: tasks",
  "  name: Tasks",
  "  version: 1",
  "  properties:",
  "    status: { type: select, label: Status, options: [Todo, Doing, Done, Blocked] }",
  "    labels: { type: select, label: Labels, options: [red, green, blue], multiple: true }",
  "    area: { type: text, label: Area }",
  "---",
  "",
].join("\n");
// (No labels: no key; an empty list written by hand, `labels: []`, the index gives as `{}`)
const task = (status: string, labels: readonly string[], rank: string, area = "North") => `---\ntags: [db]\nstatus: ${status}\n${labels.length ? `labels: [${labels.join(", ")}]\n` : ""}area: ${area}\n_database:\n  rank: ${rank}\n---\n`;
const PAGE = "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n";
const TASKS = {
  Page: PAGE,
  "Page/db-tasks": ROOT,
  "Page/db-tasks/Fix login": task("Todo", ["red", "green"], "a0"),
  "Page/db-tasks/Write docs": task("Done", ["green"], "a1"),
  "Page/db-tasks/Plan": task("Doing", [], "a2"),
};

const rows = (page: Page) => page.locator("[data-testid='swd-table'] tbody tr[data-item] td[data-key='name']");
const help = (page: Page) => page.getByTestId("swd-filter-help");
const value = (page: Page, label: string) => help(page).locator("[data-testid='swd-filter-value']", { has: page.locator("[data-testid='swd-filter-value-label']", { hasText: new RegExp(`^${label.replace(/[()|]/g, "\\$&")}$`) }) });
const offered = (page: Page) => help(page).getByTestId("swd-filter-value");

async function filterField(page: Page, key: string) {
  await page.getByTestId("swd-filter-button").click();
  const field = page.locator(`[data-testid="swd-filter"] input[data-key="${key}"]`);
  await field.click();
  await expect(help(page)).toBeVisible();
  return field;
}

test("the filter's help: a select's options ticked into =a|b and out, a hint rewriting it, nothing written until the field is left", async ({ page, space }) => {
  await space.open(TASKS, "Page");
  await expect(rows(page)).toHaveCount(3);
  const written = await space.saved("Page");
  const field = await filterField(page, "status");
  // Under the field: what it understands, and the select's options in their order with how many items have each
  const fieldBox = (await field.boundingBox())!;
  expect((await help(page).boundingBox())!.y).toBeGreaterThan(fieldBox.y + fieldBox.height - 1);
  await expect(help(page).locator("[data-testid='swd-filter-hint'] code")).toHaveText(["=text", "!text", "a|b", "/^a.*z$/"]);
  await expect(offered(page).getByTestId("swd-filter-value-label")).toHaveText(["Todo", "Doing", "Done", "Blocked"]);
  await expect(offered(page).getByTestId("swd-filter-value-count")).toHaveText(["1", "1", "1", "0"]);
  // Ticked: the field's text as typed, the view filtered at once, the field keeping the focus, nothing written
  await value(page, "Done").click();
  await expect(field).toHaveValue("=Done");
  await expect(value(page, "Done").locator("input")).toBeChecked();
  await expect(rows(page)).toHaveText(["Write docs"]);
  await value(page, "Todo").click();
  await expect(field).toHaveValue("=Todo|Done");
  await expect(rows(page)).toHaveText(["Fix login", "Write docs"]);
  await value(page, "Done").click();
  await expect(field).toHaveValue("=Todo");
  await expect(rows(page)).toHaveText(["Fix login"]);
  await expect(field).toBeFocused();
  // A hint: none of them
  await help(page).getByTestId("swd-filter-hint").filter({ hasText: "not" }).click();
  await expect(field).toHaveValue("!=Todo");
  await expect(rows(page)).toHaveText(["Write docs", "Plan"]);
  await expect(field).toBeFocused();
  expect(await space.saved("Page")).toBe(written);
  // Left: written into the block, the help gone with the focus
  await page.getByTestId("swd-place-count").click();
  await expect(help(page)).toHaveCount(0);
  await expect.poll(() => space.saved("Page")).toBe('# Page\n\n```silverware-database\nid: tasks\nview: table\ntable.filter: {"status":"!=Todo"}\n```\n');
  await expect(rows(page)).toHaveText(["Write docs", "Plan"]);
});

test("Esc leaves a filter's field: what was typed written, the field not focused again by the block drawn anew, its help gone", async ({ page, space }) => {
  await space.open(TASKS, "Page");
  await expect(rows(page)).toHaveCount(3);
  const field = await filterField(page, "status");
  await field.pressSequentially("=Done");
  await expect(rows(page)).toHaveText(["Write docs"]);
  // (The panel of before marked: the one drawn for the block written told from it)
  await page.getByTestId("swd-filter").evaluate((panel) => panel.setAttribute("data-test-before", ""));
  await field.press("Escape");
  await expect.poll(() => space.saved("Page")).toBe('# Page\n\n```silverware-database\nid: tasks\nview: table\ntable.filter: {"status":"=Done"}\n```\n');
  // The block drawn anew for it: its panel open, its field as written; no help, which a field to be focused has drawn
  // with the panel, and nothing focused
  const panel = page.locator('[data-testid="swd-filter"]:not([data-test-before])');
  await expect(panel).toBeVisible();
  expect(await help(page).count()).toBe(0);
  await expect(panel.locator('input[data-key="status"]')).toHaveValue("=Done");
  await expect(panel.locator('input[data-key="status"]')).not.toBeFocused();
  await expect(rows(page)).toHaveText(["Write docs"]);
});

test("the filter's help of a multiple select: each option on its own, an item kept where it has one ticked among others", async ({ page, space }) => {
  await space.open(TASKS, "Page");
  await expect(rows(page)).toHaveCount(3);
  const field = await filterField(page, "labels");
  await expect(offered(page).getByTestId("swd-filter-value-label")).toHaveText(["red", "green", "blue", "(empty)"]);
  await expect(offered(page).getByTestId("swd-filter-value-count")).toHaveText(["1", "2", "0", "1"]);
  await value(page, "green").click();
  await expect(field).toHaveValue("=green");
  await expect(rows(page)).toHaveText(["Fix login", "Write docs"]);
  await value(page, "(empty)").click();
  await expect(field).toHaveValue("=green|");
  await expect(rows(page)).toHaveText(["Fix login", "Write docs", "Plan"]);
  await value(page, "green").click();
  await value(page, "red").click();
  await expect(field).toHaveValue("=red|");
  await help(page).getByTestId("swd-filter-hint").filter({ hasText: "not" }).click();
  await expect(field).toHaveValue("!=red|");
  await expect(rows(page)).toHaveText(["Write docs"]);
  // Kept by Enter
  await page.keyboard.press("Enter");
  await expect.poll(() => space.saved("Page")).toContain('table.filter: {"labels":"!=red|"}');
  await expect(rows(page)).toHaveText(["Write docs"]);
});

test("the filter's help offers the values of every item, one only past what Load more drew too", async ({ page, space }) => {
  // (51 items: the default 50 drawn first, the last alone of its area)
  const ranks = ranksInOrder(51);
  const items = Object.fromEntries(ranks.map((rank, n) => [`Page/db-tasks/Item ${String(n + 1).padStart(2, "0")}`, task("Todo", [], rank, n === 50 ? "Zeta" : "North")]));
  await space.open({ Page: PAGE, "Page/db-tasks": ROOT, ...items }, "Page");
  await expect(rows(page)).toHaveCount(50);
  await expect(page.getByTestId("swd-load-more-count")).toHaveText("50 of 51");
  const field = await filterField(page, "area");
  await expect(offered(page).getByTestId("swd-filter-value-label")).toHaveText(["North", "Zeta"]);
  await expect(offered(page).getByTestId("swd-filter-value-count")).toHaveText(["50", "1"]);
  await value(page, "Zeta").click();
  await expect(field).toHaveValue("=Zeta");
  await expect(rows(page)).toHaveText(["Item 51"]);
});

test("the filter's help shown, an item's Open pressed under it: the item opened in the peek, the help kept until the press is over (in the flow above the items, it went as the field was left and the press's click landed elsewhere)", async ({ page, space }) => {
  await space.open(TASKS, "Page");
  await expect(rows(page)).toHaveCount(3);
  await filterField(page, "status");
  const open = page.locator("[data-testid='swd-table'] tbody tr", { hasText: "Plan" }).getByTestId("swd-open");
  await open.click();
  await expect(page.getByTestId("swd-peek-name")).toHaveValue("Plan");
  await expect(help(page)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("swd-peek")).toHaveCount(0);
  await page.locator('[data-testid="swd-filter"] input[data-key="area"]').click();
  await expect(help(page)).toBeVisible();
  // Pressed and held: the help still there, the item not opened until it is let go
  const box = (await open.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(page.locator('[data-testid="swd-filter"] input[data-key="area"]')).not.toBeFocused();
  await expect(help(page)).toBeVisible();
  await page.mouse.up();
  await expect(page.getByTestId("swd-peek-name")).toHaveValue("Plan");
  await expect(help(page)).toHaveCount(0);
});
