import { boxOf, expect, item, root, test, waitForIndex } from "./helpers.ts";

// A database's formula properties (docs/archive/silverware-database-formulas.md): made in Properties, kept in the root page
// alone, their values calculated in the views
const TASKS = { "Page/db-tasks": root("tasks", "Tasks"), "Page/db-tasks/Fix login": item("Todo", "a0"), "Page/db-tasks/Write docs": item("Done", "a1") };

test("a formula made in Properties: a property's button puts it in, its result shown as typed, kept in the root page, its values in the table", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", ...TASKS }, "Page");
  await page.getByTestId("swd-more").click();
  await page.locator("[data-testid='swd-popup'] [data-testid='swd-menu-item']").filter({ has: page.getByTestId("swd-menu-label").filter({ hasText: /^Properties$/ }) }).first().click();
  await page.getByTestId("swd-property-new-label").fill("Shout");
  await page.getByTestId("swd-property-new-type").selectOption("formula");
  await page.getByTestId("swd-property-add").click();
  const field = page.locator('[data-focus="formula"]');
  await expect(field).toBeFocused();
  await field.pressSequentially("=UPP");
  // (The function offered as typed, put in by Enter)
  await expect(page.locator("[aria-selected='true']")).toContainText("UPPER");
  await page.keyboard.press("Enter");
  await page.getByTestId("swd-formula-property-row").filter({ hasText: /^Name/ }).getByTestId("swd-formula-property").click();
  await field.pressSequentially(")");
  await expect(field).toHaveValue("=UPPER([@name])");
  await expect(page.getByTestId("swd-formula-result")).toHaveText("FIX LOGIN");
  await page.getByTestId("swd-properties-save").click();
  await expect(page.getByTestId("swd-properties")).toHaveCount(0);
  await expect.poll(() => space.saved("Page/db-tasks")).toMatch(/shout: \{ type: formula, label: Shout, formula: "?=UPPER\(\[@name\]\)"? \}/);
  const cell = (name: string) => page.locator("[data-testid='swd-table'] tbody tr", { hasText: name }).locator('td[data-key="shout"]');
  await expect(cell("Write docs")).toHaveText("WRITE DOCS");
  // (No value of it in an item's page)
  expect(await space.saved("Page/db-tasks/Fix login")).not.toContain("shout");
});

test("a formula on a phone's width: its field and panel first, a property found by its name typed", async ({ page, space }) => {
  await page.setViewportSize({ width: 390, height: 760 });
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", ...TASKS }, "Page");
  await page.getByTestId("swd-more").click();
  await page.locator("[data-testid='swd-popup'] [data-testid='swd-menu-item']").filter({ has: page.getByTestId("swd-menu-label").filter({ hasText: /^Properties$/ }) }).first().click();
  await page.getByTestId("swd-property-new-label").fill("Shout");
  await page.getByTestId("swd-property-new-type").selectOption("formula");
  await page.getByTestId("swd-property-add").click();
  const field = page.locator('[data-focus="formula"]');
  await expect(field).toBeFocused();
  // (The formula above the name in the details, its panel under it)
  const top = async (selector: string) => (await boxOf(page.locator(`[data-property="new:1"] ${selector}`))).y;
  expect(await top("[data-testid='swd-prop-formula']")).toBeLessThan(await top("[data-testid='swd-property-label']"));
  await expect(page.getByTestId("swd-formula-panel")).toBeVisible();
  // A property found by its name typed, offered in the list as typed and in the panel
  await field.pressSequentially("=UPPER(Na");
  await expect(page.locator("[data-testid='swd-formula-property-row']:not([hidden]) [data-testid='swd-formula-property-name']")).toHaveText(["Name"]);
  await page.getByTestId("swd-formula-property").filter({ hasText: "Name" }).click();
  await expect(field).toHaveValue("=UPPER([@name]");
  await expect(field).toBeFocused();
  await field.pressSequentially(")");
  await expect(page.getByTestId("swd-formula-result")).toHaveText("FIX LOGIN");
});

test("a formula read: ƒ in its column's header, its formula over it, an error's cell its code with why, its formula in the item's panel", async ({ page, space }) => {
  const rootPage = "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n    status: { type: select, label: Status, options: [Todo, Done] }\n    qty: { type: number, label: Qty }\n    half: { type: formula, label: Half, formula: \"=10/[@qty]\" }\n---\n";
  const withQty = (status: string, rank: string, qty: number) => item(status, rank).replace("_database:", `qty: ${qty}\n_database:`);
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", "Page/db-tasks": rootPage, "Page/db-tasks/Fix login": withQty("Todo", "a0", 4), "Page/db-tasks/Write docs": withQty("Done", "a1", 0) }, "Page");
  const head = page.locator("[data-testid='swd-table'] th", { hasText: "Half" });
  await expect(head.getByTestId("swd-table-head-formula")).toBeVisible();
  await expect(head.getByTestId("swd-table-sort")).toHaveAttribute("title", "Half = 10/[@qty]\nSort by Half");
  const cell = (name: string) => page.locator("[data-testid='swd-table'] tbody tr", { hasText: name }).locator('td[data-key="half"]');
  await expect(cell("Fix login")).toHaveText("2.5");
  await expect(cell("Write docs")).toHaveText("#DIV/0!");
  await expect(cell("Write docs")).toHaveAttribute("data-swd-formula-error");
  await expect(cell("Write docs")).toHaveAttribute("title", /^#DIV\/0!: /);
  // Read only: a press edits nothing
  await cell("Fix login").click();
  await expect(cell("Fix login").locator("input")).toHaveCount(0);
  // The item's panel: its ƒ, its formula over its name, an error's value its code with why
  const row = page.locator("[data-testid='swd-table'] tbody tr", { hasText: "Write docs" });
  await row.getByTestId("swd-table-name").hover();
  await row.getByTestId("swd-open").click();
  const label = page.locator('[data-testid="swd-peek"] [data-testid="swd-peek-row"][data-property="half"] [data-testid="swd-peek-label"]');
  await expect(label).toHaveAttribute("title", "Half = 10/[@qty]\nEdit its formula");
  const value = page.locator('[data-testid="swd-peek"] [data-testid="swd-peek-value"][data-key="half"]');
  await expect(value).toHaveText("#DIV/0!");
  await expect(value).toHaveAttribute("aria-invalid", "true");
  await expect(value).toHaveAttribute("title", /^#DIV\/0!: /);
});

test("silverware.database.items in a ${…}: the items in their order, a formula's values among their values, nil for no database", async ({ page, space }) => {
  const rootPage = "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n    status: { type: select, label: Status, options: [Todo, Done] }\n    shout: { type: formula, label: Shout, formula: \"=UPPER([@name])\" }\n---\n";
  // (Before the index has the database a ${…} may be evaluated once: nil then, taken as no items)
  const lines = [
    "# Page",
    "",
    'Items: ${(function() local t = {} for _, it in ipairs(silverware.database.items("tasks") or {}) do t[#t + 1] = it.name .. "/" .. it.status .. "/" .. tostring(it.shout) end return table.concat(t, ", ") end)()}',
    "",
    'Pages: ${(function() local t = {} for _, it in ipairs(silverware.database.items("tasks") or {}) do t[#t + 1] = it.ref end return table.concat(t, ", ") end)()}',
    "",
    'Missing: ${tostring(silverware.database.items("nope"))}',
    "",
  ].join("\n");
  await space.open({ Page: lines, ...TASKS, "Page/db-tasks": rootPage }, "Page");
  // (Evaluated once the index has the database and its items: a ${…} evaluated before is nil, and is not evaluated again
  // as the index catches up, which takes long under load)
  await waitForIndex(page, "db-root", `${space.folder}/Page/db-tasks`);
  for (const name of ["Fix login", "Write docs"]) await waitForIndex(page, "db", `${space.folder}/Page/db-tasks/${name}`);
  await page.reload();
  await page.waitForFunction(() => !!(window as unknown as { client?: { editorView?: unknown } }).client?.editorView);
  const line = (start: string) => page.locator(".cm-line", { hasText: start });
  await expect(line("Items:")).toContainText("Items: Fix login/Todo/FIX LOGIN, Write docs/Done/WRITE DOCS");
  // (The test's pages are in a folder of its own)
  await expect(line("Pages:")).toContainText(`Pages: ${space.folder}/Page/db-tasks/Fix login, ${space.folder}/Page/db-tasks/Write docs`);
  await expect(line("Missing:")).toContainText("Missing: nil");
});

test("a select whose options are a formula's: its list picked from in a cell, the value written, its formula alone in the root page", async ({ page, space }) => {
  const rootPage = "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n    status: { type: select, label: Status, options: [Todo, Done] }\n    next: { type: select, label: Next, optionsFormula: \"=[name]\" }\n---\n";
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", ...TASKS, "Page/db-tasks": rootPage }, "Page");
  const cell = page.locator("[data-testid='swd-table'] tbody tr", { hasText: "Fix login" }).locator('td[data-key="next"]');
  await cell.click();
  const select = cell.locator("select");
  await expect(select.locator("option")).toContainText(["Fix login", "Write docs"]);
  await select.selectOption("Write docs");
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("next: Write docs\n");
  await expect(cell).toHaveText("Write docs");
  expect(await space.saved("Page/db-tasks")).not.toMatch(/next: \{[^}]*options:/);
});


test("a date picked in the item's panel is written at once, a formula reading it shown anew, no press elsewhere needed", async ({ page, space }) => {
  const rootPage = "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n    due: { type: date, label: Due }\n    when: { type: formula, label: When, formula: \"=IF([@due] < TODAY(), \\\"past\\\", \\\"ahead\\\")\" }\n---\n";
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", "Page/db-tasks": rootPage, "Page/db-tasks/Fix login": "---\ntags: [db]\ndue: 2020-01-01\n_database:\n  rank: a0\n---\n" }, "Page");
  const row = page.locator("[data-testid='swd-table'] tbody tr", { hasText: "Fix login" });
  await row.hover();
  await row.getByTestId("swd-open").click();
  const when = page.locator('[data-testid="swd-peek-value"][data-key="when"]');
  await expect(when).toHaveText("past");
  await page.locator('[data-testid="swd-peek-value"][data-key="due"]').click();
  // (As the browser's picker sets a day: its value and a change, no key pressed, the field still focused)
  await page.locator('[data-testid="swd-peek-value"][data-key="due"] input').evaluate((input: HTMLInputElement) => {
    input.value = "2099-01-01";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("2099-01-01");
  await expect(when).toHaveText("ahead");
});
