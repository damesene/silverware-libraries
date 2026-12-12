import { editorLoaded, expect, fieldReady, fieldText, focusedFieldAndSeen, followPageScroll, hostCursorAtTheEnd, hostKeyboardHidden, hostSeesHardwareKeyboard, item, laidAboveWindowBottom, longItemPages, peekScrolledTo, peekScrollPlaces, press, root, scrollPage, standInKeyboardDown, standInKeyboardRisen, standInVirtualKeyboard, type Space, test, typeByOnScreenKeyboard } from "./helpers.ts";
import type { Page } from "@playwright/test";
import { propertiesOpen } from "./baselines/parts.ts";

// On a phone (the "touch" project: a Pixel 7, pressed by a finger)
const TASKS = { "Page/db-tasks": root("tasks", "Tasks"), "Page/db-tasks/Fix login": item("Todo", "a0"), "Page/db-tasks/Write docs": item("Done", "a1") };

test("the item's panel opened on a phone, by + New and by Open, leaves the page where it was as it closes", async ({ page, space }) => {
  // (A database under a long page: scrolled down to it)
  const above = Array.from({ length: 80 }, (_, n) => `Line ${n} of the text above the database.`).join("\n\n");
  await space.open({ Page: `# Page\n\n${above}\n\n\`\`\`silverware-database\nid: tasks\nview: table\n\`\`\`\n`, ...TASKS }, "Page");
  await page.evaluate(() => {
    const scroller = document.querySelector(".cm-scroller")!;
    scroller.scrollTop = scroller.scrollHeight;
  });
  const add = page.getByTestId("swd-table-add").first();
  await expect(add).toBeVisible();
  expect(await page.evaluate(() => document.querySelector(".cm-scroller")!.scrollTop)).toBeGreaterThan(1000);
  // (Where the database is on the screen: what the user sees stays, whatever CodeMirror's scroll's number does as it
  // measures the lines above anew)
  const placeTop = () => page.evaluate(() => Math.round(document.querySelector("[data-testid='swd-place']")!.getBoundingClientRect().top));
  const at = await placeTop();
  // + New: the item added in the panel, its name to type; closed, the page as it was (the editor never given the focus,
  // which would scroll it to its cursor)
  await add.tap();
  await expect(page.getByTestId("swd-peek-name")).toBeFocused();
  await page.getByTestId("swd-peek-close").tap();
  await expect(page.getByTestId("swd-peek")).toHaveCount(0);
  await expect(page.locator("[data-testid='swd-table'] tbody tr[data-item]")).toHaveCount(3);
  await expect(page.locator(".cm-content :focus")).toHaveCount(0);
  expect(await placeTop()).toBe(at);
  // Open: the same
  await page.locator("[data-testid='swd-table'] tbody tr", { hasText: "Write docs" }).getByTestId("swd-open").tap();
  await expect(page.getByTestId("swd-peek-name")).toHaveValue("Write docs");
  await page.getByTestId("swd-peek-close").tap();
  await expect(page.getByTestId("swd-peek")).toHaveCount(0);
  await expect(page.locator(".cm-content :focus")).toHaveCount(0);
  expect(await placeTop()).toBe(at);
});

test("Properties' option palette open, another option's color tapped once: its palette shown (the tap not lost as the first goes)", async ({ page, space }) => {
  await propertiesOpen(page, space);
  const status = page.locator('[data-property="status"]');
  await press(page, status.getByTestId("swd-prop-head"));
  await press(page, status.locator('[data-testid="swd-option-color"][data-option="Todo"]'));
  const palette = status.locator("[data-testid='swd-option-palette']:not([hidden])");
  await expect(palette).toHaveAttribute("data-option", "Todo");
  // (Below Todo's palette: the tap's click lands where the finger was, though the palette goes as it ends)
  const box = (await status.locator('[data-testid="swd-option-color"][data-option="Done"]').boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await expect(palette).toHaveAttribute("data-option", "Done");
  await expect(status.locator('[data-testid="swd-option-color"][data-option="Done"]')).toHaveAttribute("aria-expanded", "true");
});

test("a text value edited with SilverBullet's cursor far down the page and a key once typed there (over http, no keyboard measured): the page keeps its place, what is typed written (SilverBullet scrolled to its cursor as the field took the focus)", async ({ page, space }) => {
  const lines = Array.from({ length: 40 }, (_, i) => `Line ${i + 1} of the text under the database.`).join("\n\n");
  const rootPage = "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n    status: { type: select, label: Status, options: [Todo, Done] }\n    note: { type: text, label: Note }\n---\n";
  await space.open({ Page: `# Page\n\n\`\`\`silverware-database\nid: tasks\nview: table\n\`\`\`\n\n${lines}\n`, ...TASKS, "Page/db-tasks": rootPage }, "Page");
  await hostCursorAtTheEnd(page, "Line 40 of");
  await hostSeesHardwareKeyboard(page);
  await hostKeyboardHidden(page);
  await scrollPage(page, "start");
  const note = page.locator("[data-testid='swd-table'] tbody tr", { hasText: "Fix login" }).locator('td[data-key="note"]');
  await expect(note).toBeInViewport();
  const scroll = await followPageScroll(page);
  await note.tap();
  const field = note.locator("input");
  await expect(field).toBeFocused();
  await page.keyboard.type("Call back");
  await page.keyboard.press("Enter");
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toMatch(/note: "?Call back"?/);
  expect(await scroll.moved()).toBeLessThan(100);
});

test("an on-screen keyboard rising over a text value edited low in the window (over https: SilverBullet pins its layout above it): the page scrolled just enough for the field to be seen above it, what is typed written", async ({ page, space }) => {
  await standInVirtualKeyboard(page);
  const around = (where: string) => Array.from({ length: 20 }, (_, i) => `Line ${i + 1} of the text ${where} the database.`).join("\n\n");
  const rootPage = "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n    status: { type: select, label: Status, options: [Todo, Done] }\n    note: { type: text, label: Note }\n---\n";
  await space.open({ Page: `# Page\n\n${around("above")}\n\n\`\`\`silverware-database\nid: tasks\nview: table\n\`\`\`\n\n${around("under")}\n`, ...TASKS, "Page/db-tasks": rootPage }, "Page");
  // (SilverBullet focuses its editor as it opens the page: the keyboard up, the database under it out of CodeMirror's view)
  await hostKeyboardHidden(page);
  await standInKeyboardDown(page);
  await page.evaluate(() => void (document.querySelector<HTMLElement>("#sb-main .cm-scroller")!.scrollTop = 600));
  const note = page.locator("[data-testid='swd-table'] tbody tr", { hasText: "Fix login" }).locator('td[data-key="note"]');
  // Where the keyboard will lie: its top 300 px over the window's bottom
  await laidAboveWindowBottom(note, 100);
  await expect(note).toBeInViewport();
  await note.tap();
  const field = note.locator("input");
  await expect(field).toBeFocused();
  await standInKeyboardRisen(page);
  const seen = await focusedFieldAndSeen(page);
  expect(seen.bottom).toBeLessThanOrEqual(seen.seenBottom);
  expect(seen.top).toBeGreaterThanOrEqual(seen.seenTop);
  // (Just enough: its bottom a small margin over the keyboard)
  expect(seen.seenBottom - seen.bottom).toBeLessThan(20);
  await page.keyboard.type("Call back");
  await page.keyboard.press("Enter");
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toMatch(/note: "?Call back"?/);
});

// (A root with a text property, for a value typed by the on-screen keyboard)
const NOTED = "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n    status: { type: select, label: Status, options: [Todo, Done] }\n    note: { type: text, label: Note }\n---\n";

/** The item's panel opened on Fix login, its content field (Silverware Editor's CodeMirror) ready and tapped into */
async function contentTappedInto(page: Page, space: Space, view: "list" | "table") {
  await space.open({ Page: `# Page\n\nSome text.\n\n\`\`\`silverware-database\nid: tasks\nview: ${view}\n\`\`\`\n`, ...TASKS, "Page/db-tasks": NOTED }, "Page");
  // (Silverware Editor loads its CodeMirror when the browser is idle: waited for, so the panel's field is CodeMirror's)
  await editorLoaded(page);
  if (view === "list") await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).tap();
  else await page.locator("[data-testid='swd-table'] tbody tr", { hasText: "Fix login" }).getByTestId("swd-open").tap();
  const body = page.locator("[data-testid='swd-peek'] [data-testid='swd-peek-body']");
  await expect(body.locator(".cm-content")).toBeVisible();
  await expect.poll(() => fieldReady(body)).toBe(true);
  await body.locator(".cm-content").tap();
  await expect(body.locator(".cm-content")).toBeFocused();
  return body;
}

test("the item's panel's content typed in, then a text value tapped: what the on-screen keyboard types goes into the value's field, not into the content (Android: CodeMirror's EditContext let go)", async ({ page, space }) => {
  const body = await contentTappedInto(page, space, "list");
  await page.locator('[data-testid="swd-peek-row"][data-property="note"] [data-testid="swd-peek-value"]').tap();
  const field = page.locator('[data-testid="swd-peek-row"][data-property="note"] input');
  await expect(field).toBeFocused();
  await typeByOnScreenKeyboard(page, "Call back");
  await expect(field).toHaveValue("Call back");
  expect(await fieldText(body)).toBe("");
});

test("the item's panel's content typed in and the panel closed: the filter's field takes what the on-screen keyboard types", async ({ page, space }) => {
  await contentTappedInto(page, space, "table");
  await page.getByTestId("swd-peek-close").tap();
  await expect(page.getByTestId("swd-peek")).toHaveCount(0);
  await page.getByTestId("swd-filter-button").tap();
  const name = page.locator('[data-testid="swd-filter"] input[data-key="name"]');
  await name.tap();
  await expect(name).toBeFocused();
  await typeByOnScreenKeyboard(page, "Fix");
  await expect(name).toHaveValue("Fix");
  // (Shown as typed: the view filtered by it)
  await expect(page.locator("[data-testid='swd-table'] tbody tr[data-item]")).toHaveCount(1);
});

test("the item's panel's content typed in, then a button that keeps the focus in it pressed: the content keeps the focus (let go only by a press that moves it)", async ({ page, space }) => {
  const body = await contentTappedInto(page, space, "list");
  // (The press alone, its click kept from the label: what it opens, the Properties dialog, would take the focus itself)
  await page.evaluate(() => window.addEventListener("click", (event) => (event.target as Element).closest("[data-testid='swd-peek-label']") && event.stopPropagation(), { capture: true }));
  await page.locator('[data-testid="swd-peek-row"][data-property="note"] [data-testid="swd-peek-label"]').tap();
  await expect(body.locator(".cm-content")).toBeFocused();
  await typeByOnScreenKeyboard(page, "Steps");
  await expect.poll(() => fieldText(body)).toBe("Steps");
});

test("the filter's help on a phone: a value tapped ticks it into the field, a hint tapped rewrites it, the field keeping the focus; written once left", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", ...TASKS }, "Page");
  const rows = page.locator("[data-testid='swd-table'] tbody tr[data-item] td[data-key='name']");
  await expect(rows).toHaveCount(2);
  const written = await space.saved("Page");
  await page.getByTestId("swd-filter-button").tap();
  const field = page.locator('[data-testid="swd-filter"] input[data-key="status"]');
  await field.tap();
  const help = page.getByTestId("swd-filter-help");
  await expect(help).toBeVisible();
  await expect(help.getByTestId("swd-filter-value-label")).toHaveText(["Todo", "Done"]);
  // (The value's name tapped, as a finger does: its box ticked)
  await help.getByTestId("swd-filter-value-label").filter({ hasText: "Done" }).tap();
  await expect(field).toHaveValue("=Done");
  await expect(rows).toHaveText(["Write docs"]);
  await expect(field).toBeFocused();
  await help.getByTestId("swd-filter-hint").filter({ hasText: "not" }).tap();
  await expect(field).toHaveValue("!=Done");
  await expect(rows).toHaveText(["Fix login"]);
  await expect(field).toBeFocused();
  expect(await space.saved("Page")).toBe(written);
  await page.getByTestId("swd-place-count").tap();
  await expect(help).toHaveCount(0);
  await expect.poll(() => space.saved("Page")).toContain('table.filter: {"status":"!=Done"}');
});

test("the filter's help on a phone, an item's Open tapped under it: the item opened in its panel (the help, in the flow above the items, went as the field was left and the tap landed elsewhere)", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", ...TASKS }, "Page");
  await page.getByTestId("swd-filter-button").tap();
  await page.locator('[data-testid="swd-filter"] input[data-key="status"]').tap();
  await expect(page.getByTestId("swd-filter-help")).toBeVisible();
  await page.locator("[data-testid='swd-table'] tbody tr", { hasText: "Write docs" }).getByTestId("swd-open").tap();
  await expect(page.getByTestId("swd-peek-name")).toHaveValue("Write docs");
  await expect(page.getByTestId("swd-filter-help")).toHaveCount(0);
});

test("the item's panel of many properties and a long content scrolled on a phone: the properties' grips go under its top held there, the content's ground (as it is edited) under all its text", async ({ page, space }) => {
  await space.open(longItemPages(), "Page");
  // (Silverware Editor's CodeMirror waited for: the content's field is the editor the user has)
  await editorLoaded(page);
  await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).tap();
  const body = page.locator("[data-testid='swd-peek'] [data-testid='swd-peek-body']");
  await expect(body.locator(".cm-content")).toBeVisible();
  await expect.poll(() => fieldReady(body)).toBe(true);
  await body.locator(".cm-content").tap();
  await expect(body.locator(".cm-content")).toBeFocused();
  const places = await peekScrollPlaces(page);
  for (const place of places) {
    const seen = await peekScrolledTo(page, place);
    expect(seen.gripsPastTop, `grips seen past the panel's top, scrolled to ${place}`).toEqual([]);
    expect(seen.content.top, `the content's top, scrolled to ${place}`).toBeLessThanOrEqual(seen.text.top);
    expect(seen.content.bottom, `the content's bottom, scrolled to ${place}`).toBeGreaterThanOrEqual(seen.text.bottom);
    expect(seen.ground, "the content's ground as it is edited").not.toBe("rgba(0, 0, 0, 0)");
  }
  // (Scrolled with rows under its top: the grips there looked at, not none)
  expect((await peekScrolledTo(page, places[1]!)).gripsUnderTop).toBeGreaterThan(0);
});
