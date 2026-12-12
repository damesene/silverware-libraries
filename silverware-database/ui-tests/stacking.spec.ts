// What Silverware Database lays over its views and its peek (docs/silverware-core-work.md, step S, item 3): the
// place's menu, the Properties dialog, a value's files' popup, the peek's color picker, and (step 6's first task)
// Properties' own option palette and a formula's names, the sort's menu, a tool's menu held at the window's right edge
// and the settings, each on top whole (what the document has at its middle and corners, not visibility alone), Esc
// closing the top one alone. Silverware Icons' picker over Properties: cross-plugin/ui-tests/stacking.
import { boxOf, expect, item, ON_TOP, onTopAt, press, root, runCommand, test } from "./helpers.ts";
import { propertiesOpen } from "./baselines/parts.ts";

const TASKS = { "Page/db-tasks": root("tasks", "Tasks"), "Page/db-tasks/Fix login": item("Todo", "a0"), "Page/db-tasks/Write docs": item("Done", "a1") };
const BLOCK = (view: string) => `# Page\n\n\`\`\`silverware-database\nid: tasks\nview: ${view}\n\`\`\`\n`;
// A pixel of PNG
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

test("the place's menu and the Properties dialog from it, each on top whole; Esc closes the menu alone, then the dialog", async ({ page, space }) => {
  await space.open({ Page: BLOCK("table"), ...TASKS }, "Page");
  await page.getByTestId("swd-more").click();
  const menu = page.locator("[data-testid='swd-popup']:visible");
  await expect(menu).toHaveCount(1);
  expect(await onTopAt(menu)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await page.getByTestId("swd-more").click();
  await menu.getByTestId("swd-menu-item").filter({ has: page.getByTestId("swd-menu-label").filter({ hasText: /^Properties$/ }) }).first().click();
  const dialog = page.locator('[role="dialog"]').filter({ has: page.getByTestId("swd-properties") });
  await expect(dialog).toBeVisible();
  expect(await onTopAt(dialog)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("swd-table")).toBeVisible();
});

test("a value's files' popup over a table and a file's menu over it, each on top whole; Esc closes the menu, then the popup", async ({ page, space }) => {
  const files = "---\ntags: [db-root]\n_database:\n  id: files\n  name: Files\n  version: 1\n  properties:\n    photos: { type: files, label: Photos }\n---\n";
  const holiday = `---\ntags: [db]\nphotos:\n  - "[[${space.folder}/files/a.png]]"\n_database:\n  rank: a0\n---\n`;
  await space.open({ Page: "# Page\n\n```silverware-database\nid: files\nview: table\n```\n", "Page/db-files": files, "Page/db-files/Holiday": holiday }, "Page", { "files/a.png": PNG });
  const cell = page.locator("[data-testid='swd-table'] tbody tr", { hasText: "Holiday" }).locator('td[data-key="photos"]');
  await expect(cell.getByTestId("swd-media-button")).toHaveCount(1);
  // A press in the cell beside the files: the popup
  const box = await boxOf(cell);
  await page.mouse.click(box.x + box.width - 4, box.y + box.height / 2);
  const popup = page.getByTestId("swd-editor-files");
  await expect(popup.getByTestId("swd-files-row")).toHaveCount(1);
  expect(await onTopAt(popup)).toEqual(ON_TOP);
  // A file's menu over the popup: on top whole, its Esc closing it alone
  await popup.getByRole("button", { name: "a.png: its menu" }).click();
  const rowMenu = popup.locator("[data-testid='swd-files-menu']:visible");
  await expect(rowMenu).toHaveCount(1);
  expect(await onTopAt(rowMenu)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(rowMenu).toHaveCount(0);
  await expect(popup.getByTestId("swd-files-row")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(popup).toHaveCount(0);
  await expect(page.getByTestId("swd-table")).toBeVisible();
});

test("a file's menu left by Tab past its last item: closed, the focus on what follows it, not back on its ⋯", async ({ page, space }) => {
  const files = "---\ntags: [db-root]\n_database:\n  id: files\n  name: Files\n  version: 1\n  properties:\n    photos: { type: files, label: Photos }\n---\n";
  const holiday = `---\ntags: [db]\nphotos:\n  - "[[${space.folder}/files/a.png]]"\n_database:\n  rank: a0\n---\n`;
  await space.open({ Page: "# Page\n\n```silverware-database\nid: files\nview: table\n```\n", "Page/db-files": files, "Page/db-files/Holiday": holiday }, "Page", { "files/a.png": PNG });
  const cell = page.locator("[data-testid='swd-table'] tbody tr", { hasText: "Holiday" }).locator('td[data-key="photos"]');
  await expect(cell.getByTestId("swd-media-button")).toHaveCount(1);
  const box = await boxOf(cell);
  await page.mouse.click(box.x + box.width - 4, box.y + box.height / 2);
  const popup = page.getByTestId("swd-editor-files");
  await expect(popup.getByTestId("swd-files-row")).toHaveCount(1);
  await popup.getByRole("button", { name: "a.png: its menu" }).click();
  const menu = popup.locator("[data-testid='swd-files-menu']:visible");
  await expect(menu).toHaveCount(1);
  await menu.getByRole("menuitem", { name: "Remove" }).focus();
  await page.keyboard.press("Tab");
  await expect(menu).toHaveCount(0);
  await expect(popup.getByRole("button", { name: "+ Add files…" })).toBeFocused();
  await expect(popup.getByTestId("swd-files-row")).toHaveCount(1);
});

test("a file's menu in the peek's files' popup: over the peek, Esc closes it alone, its ⋯ focused, then the popup, then the peek; a press beside it closes it alone", async ({ page, space }) => {
  const files = "---\ntags: [db-root]\n_database:\n  id: files\n  name: Files\n  version: 1\n  properties:\n    photos: { type: files, label: Photos }\n---\n";
  const holiday = `---\ntags: [db]\nphotos:\n  - "[[${space.folder}/files/a.png]]"\n_database:\n  rank: a0\n---\n`;
  await space.open({ Page: "# Page\n\n```silverware-database\nid: files\nview: table\n```\n", "Page/db-files": files, "Page/db-files/Holiday": holiday }, "Page", { "files/a.png": PNG });
  await page.locator("[data-testid='swd-table'] tbody tr", { hasText: "Holiday" }).getByTestId("swd-open").click();
  const peek = page.getByTestId("swd-peek");
  const row = peek.locator('[data-testid="swd-peek-value"][data-key="photos"]');
  await row.getByTestId("swd-peek-edit").click();
  const popup = page.getByTestId("swd-editor-files");
  await expect(popup.getByTestId("swd-files-row")).toHaveCount(1);
  const more = popup.getByRole("button", { name: "a.png: its menu" });
  const menu = popup.locator("[data-testid='swd-files-menu']:visible");
  await more.click();
  await expect(menu).toHaveCount(1);
  expect(await onTopAt(menu)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(more).toBeFocused();
  await expect(popup).toHaveCount(1);
  // A press in the popup beside it: it closes, the popup and the peek kept
  await more.click();
  await expect(menu).toHaveCount(1);
  await popup.click({ position: { x: 2, y: 2 } });
  await expect(menu).toHaveCount(0);
  await expect(popup).toHaveCount(1);
  await expect(peek).toBeVisible();
  // Esc then: the popup put aside, the peek kept; the next closes the peek
  await more.focus();
  await page.keyboard.press("Escape");
  await expect(popup).toHaveCount(0);
  await expect(peek).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(peek).toHaveCount(0);
});

test("a shortcut of SilverBullet's pressed on the peek's edge (its grip, outside what it shows): it does nothing there, said so", async ({ page, space }) => {
  await space.open({ Page: BLOCK("list"), ...TASKS }, "Page");
  await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).click();
  const peek = page.getByTestId("swd-peek");
  await expect(peek).toBeVisible();
  await peek.getByTestId("swd-peek-resize").focus();
  await page.keyboard.press("Control+k");
  await expect(page.locator(".sb-notifications")).toContainText("Navigate: Page Picker doesn't work here");
  await expect(page.locator(".sb-modal-box")).toHaveCount(0);
  await expect(peek).toBeVisible();
});

test("the peek's color picker on top whole; Esc closes it alone, the peek kept", async ({ page, space }) => {
  await space.open({ Page: BLOCK("list"), ...TASKS }, "Page");
  await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).click();
  const peek = page.getByTestId("swd-peek");
  await expect(peek).toBeVisible();
  expect(await onTopAt(peek)).toEqual(ON_TOP);
  await peek.getByTestId("swd-peek-color").click();
  const picker = page.getByTestId("swd-pop").filter({ has: page.getByTestId("swd-peek-pop-color") });
  await expect(picker).toBeVisible();
  expect(await onTopAt(picker)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(picker).toHaveCount(0);
  await expect(peek.getByTestId("swd-peek-color")).toBeFocused();
  await expect(peek).toBeVisible();
});

test("Properties' option palette on top whole; Esc closes it alone, the dialog kept", async ({ page, space }) => {
  await propertiesOpen(page, space);
  const dialog = page.locator('[role="dialog"]').filter({ has: page.getByTestId("swd-properties") });
  const status = page.locator('[data-property="status"]');
  await press(page, status.getByTestId("swd-prop-head"));
  const color = status.locator('[data-testid="swd-option-color"][data-option="Todo"]');
  await press(page, color);
  const palette = status.locator("[data-testid='swd-option-palette']:not([hidden])");
  await expect(palette).toBeVisible();
  expect(await onTopAt(palette)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(palette).toHaveCount(0);
  await expect(dialog).toBeVisible();
});

test("Properties' option palette open, another option's color pressed once: its palette shown (the press not lost as the first goes)", async ({ page, space }) => {
  await propertiesOpen(page, space);
  const status = page.locator('[data-property="status"]');
  await press(page, status.getByTestId("swd-prop-head"));
  await status.locator('[data-testid="swd-option-color"][data-option="Todo"]').click();
  const palette = status.locator("[data-testid='swd-option-palette']:not([hidden])");
  await expect(palette).toHaveAttribute("data-option", "Todo");
  // (Below Todo's palette: a press there began where it lands, though the palette goes before it ends; pressed and
  // released by hand at the point it began, as a finger or a mouse does, nothing moved between)
  const box = (await status.locator('[data-testid="swd-option-color"][data-option="Done"]').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.up();
  await expect(palette).toHaveAttribute("data-option", "Done");
  await expect(status.locator('[data-testid="swd-option-color"][data-option="Done"]')).toHaveAttribute("aria-expanded", "true");
  await expect(status.locator('[data-testid="swd-option-color"][data-option="Todo"]')).toHaveAttribute("aria-expanded", "false");
});

test("Properties' option palette open, an option dragged by its grip: the palette gone as the drag starts, the option moved", async ({ page, space }) => {
  await propertiesOpen(page, space);
  const status = page.locator('[data-property="status"]');
  await press(page, status.getByTestId("swd-prop-head"));
  await status.locator('[data-testid="swd-option-color"][data-option="Todo"]').click();
  await expect(status.locator("[data-testid='swd-option-palette']:not([hidden])")).toBeVisible();
  const row = (option: string) => status.getByTestId("swd-option").filter({ has: page.locator(`[data-testid="swd-option-color"][data-option="${option}"]`) });
  const grip = (await row("Done").getByTestId("swd-option-grip").boundingBox())!;
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  // (Gone before the drag measures the rows: none moves under it, its ghost without it)
  await expect(status.locator("[data-testid='swd-option-palette']:not([hidden])")).toHaveCount(0);
  const todo = (await row("Todo").boundingBox())!;
  await page.mouse.move(grip.x + grip.width / 2, todo.y + 2, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => status.getByTestId("swd-option-name").evaluateAll((names) => names.map((one) => (one as HTMLInputElement).value))).toEqual(["Done", "Todo"]);
});

test("Properties' option palette open: Tab and Shift+Tab wrap at the dialog's edges, the focus never in the page under it", async ({ page, space }) => {
  await propertiesOpen(page, space);
  const frame = page.locator('[role="dialog"]').filter({ has: page.getByTestId("swd-properties") });
  const status = page.locator('[data-property="status"]');
  await press(page, status.getByTestId("swd-prop-head"));
  await status.locator('[data-testid="swd-option-color"][data-option="Todo"]').click();
  const palette = status.locator("[data-testid='swd-option-palette']:not([hidden])");
  await expect(palette).toBeVisible();
  // The dialog's first and last control the focus can take, as the core's stack reads them (its FOCUSABLE, shown, not
  // disabled: Save before a change takes none)
  const edge = (which: "first" | "last") =>
    frame.evaluate((element, which) => {
      // (silverware-core/src/ui/stack.ts' FOCUSABLE, as written there)
      const focusable = "a[href], button, input, select, textarea, [contenteditable]:not([contenteditable='false']), [tabindex]:not([tabindex^='-'])";
      const all = [...element.querySelectorAll<HTMLElement>(focusable)].filter((one) => one.offsetParent !== null && !(one as HTMLButtonElement).disabled);
      const one = which === "first" ? all[0] : all[all.length - 1];
      one?.setAttribute("data-test-edge", which);
      return all.length;
    }, which);
  expect(await edge("first")).toBeGreaterThan(2);
  await edge("last");
  await frame.locator('[data-test-edge="last"]').focus();
  await page.keyboard.press("Tab");
  await expect(frame.locator('[data-test-edge="first"]')).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(frame.locator('[data-test-edge="last"]')).toBeFocused();
  await expect(palette).toBeVisible();
  // (From the palette's last control on to what follows it in the dialog: the next option's grip)
  await palette.getByTestId("swd-option-own-input").focus();
  await page.keyboard.press("Tab");
  await expect(status.getByTestId("swd-option").filter({ has: page.locator('[data-testid="swd-option-color"][data-option="Done"]') }).getByTestId("swd-option-grip")).toBeFocused();
});

test("the names a formula's field offers in Properties on top whole; Esc closes them alone, the dialog kept", async ({ page, space }) => {
  await propertiesOpen(page, space);
  const dialog = page.locator('[role="dialog"]').filter({ has: page.getByTestId("swd-properties") });
  await page.getByTestId("swd-property-new-label").fill("Shout");
  await page.getByTestId("swd-property-new-type").selectOption("formula");
  await press(page, page.getByTestId("swd-property-add"));
  const field = page.locator('[data-focus="formula"]');
  await expect(field).toBeFocused();
  await field.pressSequentially("=UPP");
  const choices = page.getByTestId("swd-formulafield-choices");
  await expect(choices.locator("[aria-selected='true']")).toContainText("UPPER");
  expect(await onTopAt(choices)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(choices).toBeHidden();
  await expect(field).toBeFocused();
  await expect(dialog).toBeVisible();
});

test("the sort's menu on top whole; Esc closes it alone, the focus back on its tool; the filter's panel lies in the place, no layer", async ({ page, space }) => {
  await space.open({ Page: BLOCK("table"), ...TASKS }, "Page");
  const sort = page.getByTestId("swd-sort-button");
  await press(page, sort);
  const menu = page.locator("[data-testid='swd-popup']:visible");
  await expect(menu).toHaveCount(1);
  expect(await onTopAt(menu)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(sort).toBeFocused();
  // The filter's panel: in the place under its bar (in its flow, not laid over it), its field's Esc leaving the field
  // alone, the panel kept
  await press(page, page.getByTestId("swd-filter-button"));
  const panel = page.locator("[data-testid='swd-place'] [data-testid='swd-filter']:not([hidden])");
  await expect(panel).toBeVisible();
  expect(await panel.evaluate((element) => getComputedStyle(element).position)).toBe("static");
  expect(await onTopAt(panel)).toEqual(ON_TOP);
  await expect(panel.locator("input").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel.locator("input").first()).not.toBeFocused();
  await expect(panel).toBeVisible();
});

test("a tool's menu laid rightwards from its tool, where it would end past the window's right: held at the window's right edge, on top whole", async ({ page, space }) => {
  await page.setViewportSize({ width: 300, height: 700 });
  await space.open({ Page: BLOCK("table"), ...TASKS }, "Page");
  const picker = page.getByTestId("swd-view-picker");
  await press(page, picker);
  const menu = page.locator("[data-testid='swd-popup']:visible");
  await expect(menu).toHaveCount(1);
  const tool = (await picker.boundingBox())!;
  const box = (await menu.boundingBox())!;
  test.info().annotations.push({ type: "boxes", description: JSON.stringify({ tool, box, window: page.viewportSize() }) });
  // (Laid from the tool's left edge it would end past the window's right, 8 px kept)
  expect(tool.x + box.width).toBeGreaterThan(300 - 8);
  expect(box.x + box.width).toBeCloseTo(300 - 8, 0);
  expect(box.x).toBeGreaterThanOrEqual(8);
  expect(await onTopAt(menu)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
});

test("the settings on top whole; Esc closes them", async ({ page, space }) => {
  await space.open({ Page: BLOCK("table"), ...TASKS }, "Page");
  await runCommand(page, "Silverware Database: Settings");
  const settings = page.getByRole("dialog", { name: "Silverware Database settings", exact: true });
  await expect(settings).toBeVisible();
  expect(await onTopAt(settings)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(settings).toHaveCount(0);
});
