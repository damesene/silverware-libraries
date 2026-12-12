// Rendering baselines of a database's place and its views (docs/silverware-core-work.md, step S, item 5): the place's
// chrome and the table, list and board views, their DOM once and their look in each theme on a desktop and on a phone
// (Chrome's Pixel 7: its size, touch and pixel ratio), recorded against today's code (scripts/ui-test-baselines.ts; written anew only
// by SW_BASELINES=update); and what typing in a filter and an item changed elsewhere leave in place.
import { domOf, expectBaseline, keptThrough, PHONE, setTheme, settledLook } from "../../../scripts/ui-test-baselines.ts";
import { expect, expectNoPageErrorsYet, item, test, writtenElsewhere } from "../helpers.ts";
import { BLOCK, DOM, TASKS } from "./parts.ts";

// SilverBullet's font of the page's text, which the place's text is in
const FONT = "iA-Mono";
// The place's chrome, every view's
const CHROME = {
  place: "",
  bar: "[data-testid='swd-place-bar']",
  name: "[data-testid='swd-place-name']",
  count: "[data-testid='swd-place-count']",
  picker: "[data-testid='swd-view-picker']",
  tool: "[data-testid='swd-tools'] [data-testid='swd-filter-button']",
  body: "[data-testid='swd-place-body']",
};
// Each view: its items' elements, and the parts of its own whose look is kept (the first and the second item both)
const VIEWS = {
  table: {
    items: "[data-testid='swd-table'] tbody tr",
    parts: { table: "[data-testid='swd-table']", head: "[data-testid='swd-table'] thead th", row: "[data-testid='swd-table'] tbody tr", secondRow: "[data-testid='swd-table'] tbody tr:nth-child(2)", name: "[data-testid='swd-table-name']", cell: "[data-testid='swd-table'] tbody td:nth-child(2)", pill: "[data-testid='swd-pill']", foot: "[data-testid='swd-table-foot']", add: "[data-testid='swd-table-add']" },
  },
  list: {
    items: "[data-testid='swd-list-item']",
    parts: { list: "[data-testid='swd-list']", item: "[data-testid='swd-list-item']", secondItem: "[data-testid='swd-list-item']:nth-child(2)", name: "[data-testid='swd-list-name']", value: "[data-testid='swd-list-value']", pill: "[data-testid='swd-pill']", foot: "[data-testid='swd-table-foot']", add: "[data-testid='swd-table-add']" },
  },
  board: {
    items: "[data-testid='swd-board-card']",
    parts: { board: "[data-testid='swd-board']", column: "[data-testid='swd-board-column']", secondColumn: "[data-testid='swd-board-column']:nth-child(2)", title: "[data-testid='swd-board-title']", count: "[data-testid='swd-board-count']", cards: "[data-testid='swd-board-cards']", card: "[data-testid='swd-board-card']", name: "[data-testid='swd-board-name']", add: "[data-testid='swd-board-add']" },
  },
} as const;

for (const [device, use] of [["desktop", {}], ["phone", PHONE]] as const) {
  test.describe(`on a ${device}`, () => {
    test.use(use);
    for (const [view, { items, parts }] of Object.entries(VIEWS)) {
      test(`the ${view} view: its DOM, and its look light and dark`, async ({ page, space }) => {
        await space.open({ Page: BLOCK(view), ...TASKS }, "Page");
        const place = page.getByTestId("swd-place");
        await expect(place.locator(items)).toHaveCount(2);
        await expectBaseline(`${view}-${device}-dom`, await domOf(place, { omit: DOM.omit, opaque: DOM.opaque }));
        for (const theme of ["light", "dark"] as const) {
          await setTheme(page, theme);
          await expectBaseline(`${view}-${device}-${theme}`, await settledLook(page, place, { ...CHROME, ...parts }, FONT));
        }
      });
    }
  });
}

test("typing in a filter: the field the same and focused, its caret at the end; the row still shown the same node", async ({ page, space }) => {
  await space.open({ Page: BLOCK("table"), ...TASKS }, "Page");
  const rows = page.locator("[data-testid='swd-table'] tbody tr");
  await expect(rows).toHaveCount(2);
  await page.getByTestId("swd-filter-button").click();
  const field = page.locator('[data-testid="swd-filter"] input[data-key="name"]');
  await field.click();
  await field.evaluate((one) => one.setAttribute("data-test-field", ""));
  const place = page.getByTestId("swd-place");
  const kept = await keptThrough(place, "[data-testid='swd-table'] tbody tr", "[data-testid='swd-table-name']", () => page.keyboard.type("Fix"), () => expect(rows).toHaveCount(1));
  await expect(page.locator('[data-testid="swd-filter"] input[data-test-field][data-key="name"]')).toBeFocused();
  await expect.poll(() => field.evaluate((input: HTMLInputElement) => [input.value, input.selectionStart])).toEqual(["Fix", 3]);
  expectNoPageErrorsYet(page);
  expect(kept).toEqual({ root: "kept", kept: ["Fix login"], anew: [], blinked: 0 });
});

test("an item changed elsewhere: its row shown in place, the other row the same node, nothing put back", async ({ page, space }) => {
  await space.open({ Page: BLOCK("table"), ...TASKS }, "Page");
  const rows = page.locator("[data-testid='swd-table'] tbody tr");
  await expect(rows).toHaveCount(2);
  const changed = item("Todo", "a1");
  const kept = await keptThrough(
    page.getByTestId("swd-place"),
    "[data-testid='swd-table'] tbody tr",
    "[data-testid='swd-table-name']",
    () => writtenElsewhere(page, `${space.folder}/Page/db-tasks/Write docs`, changed),
    () => expect(rows.filter({ hasText: "Write docs" }).getByTestId("swd-pill")).toHaveText("Todo"),
  );
  expectNoPageErrorsYet(page);
  // (The row changed is drawn anew, its item another: Preact keeps its element, the cells' values put anew)
  expect(kept).toEqual({ root: "kept", kept: ["Fix login", "Write docs"], anew: [], blinked: 0 });
});

test("the board: typing in a filter keeps its field focused and the card still shown the same node, nothing put back", async ({ page, space }) => {
  await space.open({ Page: BLOCK("board"), ...TASKS }, "Page");
  const cards = page.getByTestId("swd-board-card");
  await expect(cards).toHaveCount(2);
  await page.getByTestId("swd-filter-button").click();
  const field = page.locator('[data-testid="swd-filter"] input[data-key="name"]');
  await field.click();
  const kept = await keptThrough(page.getByTestId("swd-place"), "[data-testid='swd-board-card']", "[data-testid='swd-board-name']", () => page.keyboard.type("Fix"), () => expect(cards).toHaveCount(1));
  await expect(field).toBeFocused();
  expectNoPageErrorsYet(page);
  expect(kept).toEqual({ root: "kept", kept: ["Fix login"], anew: [], blinked: 0 });
});

test("the board: an item changed elsewhere moves its card, the other card the same node, nothing put back", async ({ page, space }) => {
  await space.open({ Page: BLOCK("board"), ...TASKS }, "Page");
  const todo = page.locator('[data-testid="swd-board-column"][data-value="Todo"] [data-testid="swd-board-name"]');
  await expect(todo).toHaveText(["Fix login"]);
  const kept = await keptThrough(
    page.getByTestId("swd-place"),
    "[data-testid='swd-board-card']",
    "[data-testid='swd-board-name']",
    () => writtenElsewhere(page, `${space.folder}/Page/db-tasks/Write docs`, item("Todo", "a1")),
    () => expect(todo).toHaveText(["Fix login", "Write docs"]),
  );
  expectNoPageErrorsYet(page);
  expect(kept).toEqual({ root: "kept", kept: ["Fix login"], anew: ["Write docs"], blinked: 0 });
});

test("the list: typing in a filter keeps its field focused and the line still shown the same node, nothing put back", async ({ page, space }) => {
  await space.open({ Page: BLOCK("list"), ...TASKS }, "Page");
  const lines = page.getByTestId("swd-list-item");
  await expect(lines).toHaveCount(2);
  await page.getByTestId("swd-filter-button").click();
  const field = page.locator('[data-testid="swd-filter"] input[data-key="name"]');
  await field.click();
  const kept = await keptThrough(page.getByTestId("swd-place"), "[data-testid='swd-list-item']", "[data-testid='swd-list-name']", () => page.keyboard.type("Fix"), () => expect(lines).toHaveCount(1));
  await expect(field).toBeFocused();
  expectNoPageErrorsYet(page);
  expect(kept).toEqual({ root: "kept", kept: ["Fix login"], anew: [], blinked: 0 });
});

test("the list: an item changed elsewhere shows its value in place, every line the same node, nothing put back", async ({ page, space }) => {
  await space.open({ Page: BLOCK("list"), ...TASKS }, "Page");
  const lines = page.getByTestId("swd-list-item");
  await expect(lines).toHaveCount(2);
  const kept = await keptThrough(
    page.getByTestId("swd-place"),
    "[data-testid='swd-list-item']",
    "[data-testid='swd-list-name']",
    () => writtenElsewhere(page, `${space.folder}/Page/db-tasks/Write docs`, item("Todo", "a1")),
    () => expect(lines.filter({ hasText: "Write docs" }).getByTestId("swd-pill")).toHaveText("Todo"),
  );
  expectNoPageErrorsYet(page);
  expect(kept).toEqual({ root: "kept", kept: ["Fix login", "Write docs"], anew: [], blinked: 0 });
});
