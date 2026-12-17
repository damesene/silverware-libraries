// Rendering baselines of what a database lays over its place and of its dated views (docs/silverware-core-work.md,
// step S, item 5): the place's menu, the peek, the Properties dialog, and the calendar and timeline at a fixed day,
// their DOM and their look in each theme (each opened in it) on a desktop and a phone, recorded against today's code
// (scripts/ui-test-baselines.ts; written anew only by SW_BASELINES=update); the peek's colours after the theme is
// switched while it is open (known); and a filter written into the block, by Enter and by the field left, its focus,
// caret and the page's scroll kept through SilverBullet drawing the block anew.
import type { Locator, Page } from "@playwright/test";
import { keptThrough, type Part, recordParts, setTheme } from "../../../scripts/ui-test-baselines.ts";
import { editorLoaded, expect, fieldReady, item, type Space, test, writtenElsewhere } from "../helpers.ts";
import { type Args, BLOCK, DOM, TASKS } from "./parts.ts";

// The day the dated views are drawn on: a Monday, mid-month, its morning (local time: the machine's, Node's and the
// browser's alike); an item on it, one later that week, one over the weekend
const TODAY = new Date("2026-11-16T09:00:00");
const DATED_ROOT = "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n    status: { type: select, label: Status, options: [Todo, Done] }\n    due: { type: datetime, label: Due }\n    end: { type: datetime, label: End }\n---\n";
const DATED = (due: string, end: string, rank: string) => `---\ntags: [db]\nstatus: Todo\ndue: "${due}"\nend: "${end}"\n_database:\n  rank: ${rank}\n---\n`;
const DATED_PAGES = {
  "Page/db-tasks": DATED_ROOT,
  "Page/db-tasks/Standup": DATED("2026-11-16T10:00", "2026-11-16T10:15", "a0"),
  "Page/db-tasks/Sync": DATED("2026-11-18T10:00", "2026-11-18T11:00", "a1"),
  "Page/db-tasks/Trip": DATED("2026-11-20", "2026-11-23", "a2"),
};

/** The peek on Fix login, its field the editor (one opened before the editor loaded keeps a plain field: the editor's load waited for first) */
async function openPeek(page: Page, space: Space): Promise<Locator> {
  await space.open({ Page: BLOCK("list"), ...TASKS, "Page/db-tasks/Fix login": `${item("Todo", "a0")}Steps to fix\n` }, "Page");
  const peek = page.getByTestId("swd-peek");
  await editorLoaded(page);
  await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).click();
  await expect(peek.locator("[data-testid='swd-peek-body'] .cm-content")).toBeVisible();
  await expect.poll(() => fieldReady(peek.getByTestId("swd-peek-body"))).toBe(true);
  return peek;
}

const PARTS: Readonly<Record<string, Part<Args>>> = {
  menu: {
    open: async ({ page, space }) => {
      await space.open({ Page: BLOCK("table"), ...TASKS }, "Page");
      await page.getByTestId("swd-more").click();
      const menu = page.locator("[data-testid='swd-popup']:visible");
      await expect(menu).toHaveCount(1);
      return menu;
    },
    parts: { menu: "", item: "[data-testid='swd-menu-item']", label: "[data-testid='swd-menu-item'] [data-testid='swd-menu-label']", separator: "[role='separator']" },
    font: "Inter",
  },
  peek: {
    open: ({ page, space }) => openPeek(page, space),
    parts: { peek: "", top: "[data-testid='swd-peek-top']", head: "[data-testid='swd-peek-head']", name: "[data-testid='swd-peek-name']", close: "[data-testid='swd-peek-close']", closeX: "[data-testid='swd-peek-close-x']", closeBack: "[data-testid='swd-peek-close-back']", props: "[data-testid='swd-peek-props-box']", value: "[data-testid='swd-peek-value']", add: "[data-testid='swd-peek-add-property']", body: "[data-testid='swd-peek-body']" },
    font: "Lora",
  },
  properties: {
    open: async ({ page, space }) => {
      await space.open({ Page: BLOCK("table"), ...TASKS }, "Page");
      await page.getByTestId("swd-more").click();
      await page.locator("[data-testid='swd-popup']:visible [data-testid='swd-menu-item']").filter({ has: page.getByTestId("swd-menu-label").filter({ hasText: /^Properties$/ }) }).first().click();
      const dialog = page.locator('[role="dialog"]').filter({ has: page.getByTestId("swd-properties") });
      await expect(dialog).toBeVisible();
      return dialog;
    },
    parts: { dialog: "", title: "h2", body: "[data-testid='swd-properties']", property: "[data-testid='swd-prop-head']", save: "[data-testid='swd-properties-save']", cancel: "[data-testid='swd-properties-cancel']", newLabel: "[data-testid='swd-property-new-label']", newType: "[data-testid='swd-property-new-type']", add: "[data-testid='swd-property-add']" },
    font: "Inter",
  },
  calendar: {
    open: async ({ page, space }) => {
      await page.clock.setSystemTime(TODAY);
      await space.open({ Page: BLOCK("calendar"), ...DATED_PAGES }, "Page");
      const place = page.getByTestId("swd-place");
      // (Every item drawn: the index may give them in turn; laid over the days' grid, not in a day's element)
      // (Today's Standup twice: on its day, and in the list of the day picked, today)
      await expect.poll(() => place.getByTestId("swd-cal-item").allTextContents().then((all) => all.map((one) => one.replace(/^\d\d:\d\d\s*/, "")).sort())).toEqual(["Standup", "Standup", "Sync", "Trip"]);
      return place;
    },
    parts: { place: "", day: "[data-testid='swd-cal-day']", today: "[data-testid='swd-cal-day'][aria-current='date']", item: "[data-testid='swd-cal-item']" },
    font: "iA-Mono",
  },
  timeline: {
    open: async ({ page, space }) => {
      await page.clock.setSystemTime(TODAY);
      await space.open({ Page: BLOCK("timeline", "timeline.endBy: end\n"), ...DATED_PAGES }, "Page");
      const place = page.getByTestId("swd-place");
      await expect(place.getByTestId("swd-tl-bar")).toHaveCount(3);
      // (Settled: laid out once its box has its width, its names folded where it is narrow, then scrolled to today)
      await expect.poll(() => place.getByTestId("swd-tl-box").evaluate((box) => box.scrollLeft)).toBeGreaterThan(0);
      return place;
    },
    parts: { place: "", bar: "[data-testid='swd-tl-bar']", row: "[data-testid='swd-tl-row']", head: "[data-testid='swd-tl-head']", today: "[data-testid='swd-tl-unit'][aria-current='date']", name: "[data-testid='swd-tl-name']" },
    font: "iA-Mono",
  },
};

recordParts(test, (title, body) => test(title, ({ page, space }) => body({ page, space })), PARTS, DOM);

test("the theme switched to dark with the peek open: its text in the dark theme's colour", async ({ page, space }) => {
  await page.emulateMedia({ colorScheme: "light" });
  const peek = await openPeek(page, space);
  await setTheme(page, "dark");
  // The page's own text in the dark theme's colour, then the peek's alike
  const pageColour = await page.locator("#sb-main .cm-content").evaluate((one) => getComputedStyle(one).color);
  expect(pageColour).toBe("rgb(227, 229, 236)");
  const peekColour = () => peek.getByTestId("swd-peek-name").evaluate((one) => getComputedStyle(one).color);
  test.info().annotations.push({ type: "peek colour", description: await peekColour() });
  await expect.poll(peekColour).toBe(pageColour);
});

/** A page of the block under enough lines to scroll, scrolled so the block is mid-view, its filter's field typed in */
async function filterTyped(page: Page, space: Space): Promise<Locator> {
  const above = Array.from({ length: 60 }, (_, n) => `Line ${n} of the text above.`).join("\n\n");
  await space.open({ Page: `# Page\n\n${above}\n\n${BLOCK("table").replace("# Page\n\n", "")}`, ...TASKS }, "Page");
  const rows = page.locator("[data-testid='swd-table'] tbody tr");
  // (Drawn once in view: the editor draws the lines it shows, the block under sixty of them)
  await page.locator("#sb-main .cm-scroller").evaluate((scroller) => scroller.scrollTo(0, scroller.scrollHeight));
  await expect(rows).toHaveCount(2);
  await page.getByTestId("swd-place").evaluate((place) => place.scrollIntoView({ block: "center" }));
  await page.getByTestId("swd-filter-button").click();
  const field = page.locator('[data-testid="swd-filter"] input[data-key="name"]');
  await field.click();
  await page.keyboard.type("Fix");
  await expect(rows).toHaveText([/Fix login/]);
  return field;
}

/** The page's scroll and the field's place on the screen */
const where = (page: Page, field: Locator) =>
  Promise.all([page.locator("#sb-main .cm-scroller").evaluate((scroller) => Math.round(scroller.scrollTop)), field.evaluate((input) => Math.round(input.getBoundingClientRect().top))]);

for (const [how, write] of [
  ["Enter", (page: Page) => page.keyboard.press("Enter")],
  ["the field left", (page: Page) => page.getByTestId("swd-place-count").click()],
] as const) {
  test(`a filter written into the block by ${how}: the block drawn anew by SilverBullet${how === "Enter" ? ", the field focused again, its caret at the end" : ""}, the page's scroll kept`, async ({ page, space }) => {
    const field = await filterTyped(page, space);
    const before = await where(page, field);
    const rows = page.locator("[data-testid='swd-table'] tbody tr");
    const kept = await keptThrough(page.getByTestId("swd-place"), "[data-testid='swd-table'] tbody tr", "[data-testid='swd-table-name']", () => write(page), async () => {
      await expect.poll(() => space.saved("Page")).toContain('table.filter: {"name":"Fix"}');
    });
    // (What the write did: SilverBullet drew the block's widget anew, the place with its row)
    test.info().annotations.push({ type: "kept", description: JSON.stringify(kept) });
    expect([kept.root, kept.kept, kept.anew]).toEqual(["anew", [], ["Fix login"]]);
    await expect(rows).toHaveText([/Fix login/]);
    if (how === "Enter") {
      await expect(field).toBeFocused();
      await expect.poll(() => field.evaluate((input: HTMLInputElement) => [input.value, input.selectionStart])).toEqual(["Fix", 3]);
    }
    const after = await where(page, field);
    expect(Math.abs(after[0] - before[0]), "the page's scroll").toBeLessThanOrEqual(1);
    expect(Math.abs(after[1] - before[1]), "the field's place").toBeLessThanOrEqual(1);
  });
}

test("the calendar: an item moved elsewhere to another day of its week, every item of the week the same node, nothing put back", async ({ page, space }) => {
  const place = await PARTS.calendar!.open({ page, space });
  const week = place.locator('[data-testid="swd-cal-week"][data-week="2026-11-16"]');
  const sync = week.locator("[data-testid='swd-cal-item']", { has: page.getByTestId("swd-cal-name").filter({ hasText: "Sync" }) });
  await expect.poll(() => sync.evaluate((one: HTMLElement) => one.style.gridColumn)).toBe("3 / 4");
  const kept = await keptThrough(
    week,
    "[data-testid='swd-cal-item']",
    "[data-testid='swd-cal-name']",
    () => writtenElsewhere(page, `${space.folder}/Page/db-tasks/Sync`, DATED("2026-11-19T10:00", "2026-11-19T11:00", "a1")),
    () => expect.poll(() => sync.evaluate((one: HTMLElement) => one.style.gridColumn)).toBe("4 / 5"),
  );
  expect(kept).toEqual({ root: "kept", kept: ["Standup", "Sync", "Trip"], anew: [], blinked: 0 });
});

test("the timeline: an item moved elsewhere, its bar moved in place, every row the same node, nothing put back", async ({ page, space }) => {
  const place = await PARTS.timeline!.open({ page, space });
  const bar = place.locator('[data-testid="swd-tl-row"]:has([data-testid="swd-tl-name-text"]:text-is("Sync")) [data-testid="swd-tl-bar"]');
  const before = await bar.evaluate((one: HTMLElement) => parseFloat(one.style.left));
  const kept = await keptThrough(
    place.getByTestId("swd-tl-rows"),
    "[data-testid='swd-tl-row']",
    "[data-testid='swd-tl-name-text']",
    () => writtenElsewhere(page, `${space.folder}/Page/db-tasks/Sync`, DATED("2026-11-19T10:00", "2026-11-19T11:00", "a1")),
    () => expect.poll(() => bar.evaluate((one: HTMLElement) => parseFloat(one.style.left))).toBe(before + 40),
  );
  expect(kept).toEqual({ root: "kept", kept: ["Standup", "Sync", "Trip"], anew: [], blinked: 0 });
});
