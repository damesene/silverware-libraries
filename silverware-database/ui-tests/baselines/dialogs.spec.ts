// Rendering baselines of Silverware Database's dialogs, menus and popovers not in overlays.spec.ts
// (docs/silverware-core-work.md, step S, item 5): its settings, a Properties save's conflict, Delete database, the ⋯
// menu's Visible properties and Group submenus, the view picker's and the sort's menus, and the peek's icon and colour
// popovers; each opened in its theme on a desktop and a phone as a user there opens it (clicks; taps: the database has
// no long press), its DOM, its look and its place (in the window, or against what it opened from)
// (scripts/ui-test-baselines.ts `recordParts`; written anew only by SW_BASELINES=update); and a draft of Properties
// told of a change made elsewhere (known); the Visible properties menu through an eye pressed (known: drawn anew).
import type { Locator, Page } from "@playwright/test";
import { keptThrough, type Part, recordParts } from "../../../scripts/ui-test-baselines.ts";
import { editorLoaded, expect, expectNoPageErrorsYet, fieldReady, press, runCommand, type Space, test, writtenElsewhere } from "../helpers.ts";
import { type Args, BLOCK, choose, DOM, FONT, FRAME, ICON_POP, iconFound, MENU, moreMenu, openMenu, propertiesOpen, TASKS, TWO } from "./parts.ts";

/** The peek on Fix login (one opened before the editor loaded keeps a plain field: the editor's load waited for first) */
async function openPeek(page: Page, space: Space): Promise<Locator> {
  await space.open({ Page: BLOCK("list"), ...TASKS }, "Page");
  const peek = page.getByTestId("swd-peek");
  await editorLoaded(page);
  await press(page, page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }));
  await expect(peek.locator("[data-testid='swd-peek-body'] .cm-content")).toBeVisible();
  await expect.poll(() => fieldReady(peek.getByTestId("swd-peek-body"))).toBe(true);
  return peek;
}

/**
 * Properties open, Status renamed State in its draft, and meanwhile Status renamed Phase elsewhere: its root page
 * written by the client, as another would, the place showing it
 */
async function propertiesChangedElsewhere(page: Page, space: Space): Promise<void> {
  await propertiesOpen(page, space);
  await press(page, page.locator('[data-property="status"] [data-testid="swd-prop-head"]'));
  await page.locator('[data-property="status"] [data-testid="swd-property-label"]').fill("State");
  await expect(page.getByTestId("swd-properties-note")).toHaveText("Not saved yet");
  const changed = TASKS["Page/db-tasks"].replace("label: Status", "label: Phase");
  await writtenElsewhere(page, `${space.folder}/Page/db-tasks`, changed);
  await expect(page.locator("[data-testid='swd-table'] th").nth(1)).toHaveText("Phase");
}

/** A view of the test's own (in place of the suite's views) with a text setting, which no view of the library's has */
const TEXT_VIEW = `export default ({ h }) => [
  {
    name: "notes",
    label: "Notes",
    icon: "N",
    settings: [{ key: "heading", label: "Heading", hint: "Shown above the items", control: "text", default: "" }],
    component: ({ host }) => h("p", null, host.items.value.length + " items"),
  },
];
`;

const PARTS: Readonly<Record<string, Part<Args>>> = {
  settings: {
    open: async ({ page, space }) => {
      await space.open({ Page: BLOCK("table"), ...TASKS }, "Page");
      // (A command alone opens it, on either device)
      await runCommand(page, "Silverware Database: Settings");
      const dialog = page.getByRole("dialog", { name: "Silverware Database settings", exact: true });
      await expect(dialog).toBeVisible();
      return dialog;
    },
    // (The panel shown: the others are hidden, their boxes none)
    parts: { ...FRAME, tab: "[role='tab']", card: "[role='tabpanel']:not([hidden]) [data-testid='swd-settings-card']", row: "[role='tabpanel']:not([hidden]) [data-testid='swd-settings-row']", number: '[role="tabpanel"]:not([hidden]) input[type="number"]' },
    font: FONT,
    place: () => ({}),
  },
  settingsViews: {
    open: async ({ page, space }) => {
      await space.open({ Page: BLOCK("table"), ...TASKS }, "Page");
      await runCommand(page, "Silverware Database: Settings");
      const dialog = page.getByRole("dialog", { name: "Silverware Database settings", exact: true });
      await press(page, dialog.locator('[data-swd-tab="views"]'));
      await expect(dialog.locator('[data-swd-panel="views"]')).toBeVisible();
      return dialog;
    },
    parts: { ...FRAME, tab: "[role='tab']", card: "[role='tabpanel']:not([hidden]) [data-testid='swd-settings-card']", row: "[role='tabpanel']:not([hidden]) [data-testid='swd-settings-row']", switch: "[role='tabpanel']:not([hidden]) [data-testid='swd-settings-switch']" },
    font: FONT,
    place: () => ({}),
  },
  // A view's text setting (no view of the library's has one: a view of the test's own, its setting a text): the field's
  // width its own, not its font's (a text field's default width came from SilverBullet's Inter, which changed)
  settingsText: {
    open: async ({ page, space }) => {
      await space.open({ Page: BLOCK("table"), ...TASKS }, "Page", { "views.js": TEXT_VIEW });
      await runCommand(page, "Silverware Database: Settings");
      const dialog = page.getByRole("dialog", { name: "Silverware Database settings", exact: true });
      await press(page, dialog.locator('[data-swd-tab="views"]'));
      const field = dialog.locator('[data-swd-panel="views"] input[type="text"]');
      await expect(field).toBeVisible();
      // (Its row the last: scrolled to, as a user would, so it is recorded seen whatever rows the views above it have)
      const row = dialog.locator('[data-swd-panel="views"] [data-testid="swd-settings-row"]:has(input[type="text"])');
      await row.scrollIntoViewIfNeeded();
      await expect(row).toBeInViewport({ ratio: 1 });
      return dialog;
    },
    parts: { ...FRAME, row: "[role='tabpanel']:not([hidden]) [data-testid='swd-settings-row']:has(input[type='text'])", text: '[role="tabpanel"]:not([hidden]) input[type="text"]' },
    font: FONT,
    place: () => ({}),
  },
  conflict: {
    open: async ({ page, space }) => {
      await propertiesChangedElsewhere(page, space);
      // Saved: refused, its conflict offered, then shown
      await press(page, page.getByTestId("swd-properties-save"));
      await press(page, page.getByTestId("swd-properties-conflict"));
      const dialog = page.getByRole("dialog", { name: "Changed since it was shown", exact: true });
      await expect(dialog).toBeVisible();
      // (Its preview read: "Reading…" till then)
      await expect(dialog.getByTestId("swd-conflict-diffs")).not.toContainText("Reading");
      return dialog;
    },
    // (Not its document's box: it holds the page's name, the test's folder in it, its length the test's title's; what
    // lies under it moves with it, the same for each run of a test: helpers.ts names the folder by the title alone)
    parts: { ...FRAME, section: "[data-testid='swd-conflict-section']", diff: "[data-testid='swd-diff']" },
    font: FONT,
    place: () => ({}),
  },
  deleteDatabase: {
    open: async ({ page, space }) => {
      await space.open({ Page: BLOCK("table"), ...TASKS }, "Page");
      await moreMenu(page);
      await choose(page, "Delete database…");
      const dialog = page.getByRole("dialog", { name: /^Delete the database "/ });
      // (Its pages read: their lines and the field for its name shown then)
      await expect(dialog.getByTestId("swd-delete-ask")).toBeVisible();
      return dialog;
    },
    // (Not its lines' box: they name its pages, the test's folder in them, its length the test's title's; what lies
    // under them moves with them, the same for each run of a test: helpers.ts names the folder by the title alone)
    parts: { ...FRAME, field: "[data-testid='swd-delete-name']" },
    font: FONT,
    place: () => ({}),
  },
  shownMenu: {
    open: async ({ page, space }) => {
      await space.open({ Page: BLOCK("table"), ...TASKS, "Page/db-tasks": TWO }, "Page");
      await moreMenu(page);
      await choose(page, "Visible properties");
      const menu = await openMenu(page);
      await expect(menu.getByTestId("swd-shown-row")).toHaveCount(2);
      return menu;
    },
    parts: { ...MENU, back: "[data-testid='swd-menu-back']", row: "[data-testid='swd-shown-row']", eye: "[data-testid='swd-shown-eye']" },
    font: FONT,
    place: ({ page }) => ({ anchor: page.getByTestId("swd-more") }),
  },
  groupMenu: {
    open: async ({ page, space }) => {
      await space.open({ Page: BLOCK("board"), ...TASKS, "Page/db-tasks": TWO }, "Page");
      await expect(page.getByTestId("swd-board-column")).toHaveCount(2);
      await moreMenu(page);
      await choose(page, "Group");
      const menu = await openMenu(page);
      await expect(menu.getByTestId("swd-group-row")).toHaveCount(2);
      return menu;
    },
    parts: { ...MENU, back: "[data-testid='swd-menu-back']", row: "[data-testid='swd-group-row']", grip: "[data-testid='swd-group-grip']", eye: "[data-testid='swd-group-eye']" },
    font: FONT,
    place: ({ page }) => ({ anchor: page.getByTestId("swd-more") }),
  },
  groupByMenu: {
    open: async ({ page, space }) => {
      await space.open({ Page: BLOCK("board"), ...TASKS, "Page/db-tasks": TWO }, "Page");
      await expect(page.getByTestId("swd-board-column")).toHaveCount(2);
      await moreMenu(page);
      await choose(page, "Group");
      await choose(page, "Group by");
      const menu = await openMenu(page);
      // (A board is grouped always: its properties alone offered, no None)
      await expect(menu.locator('[role="menuitemcheckbox"] [data-testid="swd-menu-label"]')).toHaveText(["Status", "Area"]);
      return menu;
    },
    parts: { ...MENU, back: "[data-testid='swd-menu-back']" },
    font: FONT,
    place: ({ page }) => ({ anchor: page.getByTestId("swd-more") }),
  },
  viewMenu: {
    open: async ({ page, space }) => {
      await space.open({ Page: BLOCK("table"), ...TASKS }, "Page");
      await press(page, page.getByTestId("swd-view-picker"));
      const menu = await openMenu(page);
      // (The test's own views too, Names and Count, defined by its space's Space Lua)
      await expect(menu.locator('[role="menu"][aria-label="Views"] [data-testid="swd-menu-item"] [data-testid="swd-menu-label"]')).toHaveText(["Table", "List", "Board", "Calendar", "Timeline", "Names", "Count"]);
      return menu;
    },
    parts: MENU,
    font: FONT,
    place: ({ page }) => ({ anchor: page.getByTestId("swd-view-picker") }),
  },
  sortMenu: {
    open: async ({ page, space }) => {
      await space.open({ Page: BLOCK("table"), ...TASKS }, "Page");
      await press(page, page.getByTestId("swd-sort-button"));
      const menu = await openMenu(page);
      await expect(menu.locator('[role="menu"][aria-label="Sort"]')).toHaveCount(1);
      return menu;
    },
    parts: MENU,
    font: FONT,
    place: ({ page }) => ({ anchor: page.getByTestId("swd-sort-button") }),
  },
  iconPopover: {
    open: async ({ page, space }) => {
      const peek = await openPeek(page, space);
      await press(page, peek.getByTestId("swd-peek-icon"));
      const pop = page.locator('[data-testid="swd-pop"][aria-label="Icon"]');
      await iconFound(pop);
      return pop;
    },
    parts: ICON_POP,
    font: FONT,
    place: ({ page }) => ({ anchor: page.getByTestId("swd-peek-icon") }),
  },
  colorPopover: {
    open: async ({ page, space }) => {
      const peek = await openPeek(page, space);
      await press(page, peek.getByTestId("swd-peek-color"));
      const pop = page.locator('[data-testid="swd-pop"][aria-label="Color"]');
      await expect(pop.getByTestId("swd-peek-pop-color").first()).toBeVisible();
      return pop;
    },
    parts: { pop: "", head: "[data-testid='swd-pop-head']", title: "[data-testid='swd-pop-title']", color: "[data-testid='swd-peek-pop-color']", own: "[data-testid='swd-peek-pop-own']" },
    font: FONT,
    place: ({ page }) => ({ anchor: page.getByTestId("swd-peek-color") }),
  },
};

recordParts(test, (title, body) => test(title, ({ page, space }) => body({ page, space })), PARTS, DOM);

test("a draft of Properties made of properties changed elsewhere: told under its list before Save", async ({ page, space }) => {
  await propertiesChangedElsewhere(page, space);
  expectNoPageErrorsYet(page);
  await expect(page.getByTestId("swd-properties-note")).toContainText("changed elsewhere");
});

test("an eye in Visible properties pressed: the view drawn without it, the menu and its rows the same nodes, nothing put back", async ({ page, space }) => {
  await space.open({ Page: BLOCK("table"), ...TASKS, "Page/db-tasks": TWO }, "Page");
  await moreMenu(page);
  await choose(page, "Visible properties");
  const menu = await openMenu(page);
  await expect(menu.getByTestId("swd-shown-row")).toHaveCount(2);
  const kept = await keptThrough(menu, "[data-testid='swd-shown-row']", "@data-property", () => press(page, menu.locator('[data-testid="swd-shown-row"][data-property="area"] [data-testid="swd-shown-eye"]')), async () => {
    await expect(menu.locator("[data-testid='swd-shown-row']:has([data-testid='swd-shown-eye'][aria-pressed='false'])")).toHaveCount(1);
    await expect(page.locator("[data-testid='swd-table'] th")).toHaveText(["Name", "Status", ""]);
  });
  test.info().annotations.push({ type: "kept", description: JSON.stringify(kept) });
  expectNoPageErrorsYet(page);
  // (Kept since step 10 (g): the menu handed on to the place drawn anew by the write, drawn anew in place there)
  expect(kept).toEqual({ root: "kept", kept: ["area", "status"], anew: [], blinked: 0 });
});

test("an eye in Group pressed: the board drawn without that group, the menu and its rows the same nodes, nothing put back", async ({ page, space }) => {
  await space.open({ Page: BLOCK("board"), ...TASKS, "Page/db-tasks": TWO }, "Page");
  await expect(page.getByTestId("swd-board-column")).toHaveCount(2);
  await moreMenu(page);
  await choose(page, "Group");
  const menu = await openMenu(page);
  await expect(menu.getByTestId("swd-group-row")).toHaveCount(2);
  const kept = await keptThrough(menu, "[data-testid='swd-group-row']", "@data-group", () => press(page, menu.getByTestId("swd-group-row").nth(1).getByTestId("swd-group-eye")), async () => {
    await expect(menu.locator("[data-testid='swd-group-row']:has([data-testid='swd-group-eye'][aria-pressed='false'])")).toHaveCount(1);
    await expect(page.getByTestId("swd-board-column")).toHaveCount(1);
  });
  test.info().annotations.push({ type: "kept", description: JSON.stringify(kept) });
  expectNoPageErrorsYet(page);
  expect(kept.root).toBe("kept");
  expect(kept.anew).toEqual([]);
  expect(kept.blinked).toBe(0);
  expect(kept.kept).toHaveLength(2);
});
