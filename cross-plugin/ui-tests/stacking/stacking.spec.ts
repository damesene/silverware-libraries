// What one plugin lays over another's (docs/silverware-core-work.md, step S, items 1 and 3): the one on top whole (what
// the document has at its middle and corners, not visibility alone), Esc closing the top one alone, the focus back in
// the one under it. What each does for itself is tested in its plugin's ui-tests; here only how they stack.
import type { Locator, Page } from "@playwright/test";
import { chooseIn, editorLoaded, expect, expectNoPageErrorsYet, ON_TOP, onTopAt, overWindowEnded, root, runSilverBulletCommand, type Space, test } from "../helpers.ts";

// A pixel of PNG
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

const BLOCK = (view: string) => `# Page\n\n\`\`\`silverware-database\nid: tasks\nview: ${view}\n\`\`\`\n`;
const TASKS = (properties: string, item: string) => ({ "Page/db-tasks": root("tasks", "Tasks", properties), "Page/db-tasks/Fix login": item });

/** Files pasted on an element, as a browser's paste carries them */
async function paste(target: Locator, name: string): Promise<void> {
  await target.evaluate(
    (element, { name, png }) => {
      const data = new DataTransfer();
      data.items.add(new File([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], name, { type: "image/png" }));
      element.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true, composed: true }));
    },
    { name, png: PNG.toString("base64") },
  );
}

test("Silverware Assets' dialog over a database's peek: on top whole; Esc closes it alone, the focus back in the peek, then the peek", async ({ page, space }) => {
  const item = `---\ntags: [db]\n_database:\n  rank: a0\n---\n`;
  await space.open({ Page: BLOCK("table"), ...TASKS("    photos: { type: files, label: Photos }", item) }, "Page");
  await page.locator("[data-testid='swd-table'] tbody tr", { hasText: "Fix login" }).getByTestId("swd-open").click();
  const peek = page.getByTestId("swd-peek");
  await expect(peek).toBeVisible();
  const row = peek.locator('[data-testid="swd-peek-value"][data-key="photos"]');
  await row.focus();
  await paste(row, "pasted.png");
  const dialog = page.getByRole("dialog", { name: /^Insert files?$/ });
  await expect(dialog).toBeVisible();
  expect(await onTopAt(dialog)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(peek).toBeVisible();
  await expect(row).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(peek).toHaveCount(0);
});

/** A database's Properties dialog opened, Silverware Icons' picker opened from its Status' icon */
async function iconPickerInProperties(page: Page, space: Space) {
  const item = `---\ntags: [db]\nstatus: Todo\n_database:\n  rank: a0\n---\n`;
  await space.open({ Page: BLOCK("table"), ...TASKS("    status: { type: select, label: Status, options: [Todo, Done] }", item) }, "Page");
  await page.getByTestId("swd-more").click();
  await chooseIn(page, "Properties").click();
  const properties = page.getByTestId("swd-properties");
  await expect(properties).toBeVisible();
  await properties.locator('[data-property="status"] [data-testid="swd-prop-head"]').click();
  const button = properties.locator('[data-property="status"] [data-testid="swd-property-icon"]');
  await button.click();
  const picker = page.locator("[data-testid='swd-pop']", { has: page.getByTestId("swi-field") });
  await expect(picker).toBeVisible();
  return { properties, button, picker };
}

test("Silverware Icons' picker over a database's Properties dialog: Esc closes it alone, the focus back on its button, then the dialog", async ({ page, space }) => {
  const { properties, button, picker } = await iconPickerInProperties(page, space);
  expect((await onTopAt(picker))["top left"]).toBe(true);
  await page.keyboard.press("Escape");
  await expect(picker).toHaveCount(0);
  await expect(properties).toBeVisible();
  await expect(button).toBeFocused();
  // (The dialog's frame: its body, the properties' list, scrolls under its footer)
  expect(await onTopAt(page.locator('[role="dialog"]').filter({ has: properties }))).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(properties).toHaveCount(0);
});

test("Silverware Icons' picker over a database's Properties dialog: on top whole", async ({ page, space }) => {
  const { picker } = await iconPickerInProperties(page, space);
  expectNoPageErrorsYet(page);
  expect(await onTopAt(picker)).toEqual(ON_TOP);
});

/** A database's peek opened, a word of its content selected: Silverware Toolbar shown over it */
async function toolbarInPeek(page: Page, space: Space) {
  const item = `---\ntags: [db]\nstatus: Todo\n_database:\n  rank: a0\n---\n\nFirst words here\n`;
  await space.open({ Page: BLOCK("list"), ...TASKS("    status: { type: select, label: Status, options: [Todo, Done] }", item) }, "Page");
  const peek = page.getByTestId("swd-peek");
  const body = peek.getByTestId("swd-peek-body");
  // (Silverware Editor loads its CodeMirror when the browser is idle: waited for, so the peek's field is CodeMirror's)
  await editorLoaded(page);
  await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).click();
  await expect(body.locator(".cm-content")).toBeVisible();
  await body.locator(".cm-line", { hasText: "First words here" }).dblclick({ position: { x: 4, y: 6 } });
  const bar = page.getByRole("toolbar", { name: "Format the selection" });
  await expect(bar).toBeVisible();
  return { peek, bar };
}

test("Silverware Toolbar over a database's peek: the toolbar and its popup on top whole; Esc closes the popup alone", async ({ page, space }) => {
  const { peek, bar } = await toolbarInPeek(page, space);
  expect(await onTopAt(bar)).toEqual(ON_TOP);
  await bar.locator('[data-swb-action="actions.more"]').click();
  const popup = page.getByRole("dialog", { name: "Every action" });
  await expect(popup).toBeVisible();
  expect(await onTopAt(popup)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(popup).toHaveCount(0);
  await expect(bar).toBeVisible();
  // (The peek closes after a write of its content: its content still focused makes one closing a moment later
  // unlikely, the content unchanged leaving little to write)
  await expect(peek.locator("[data-testid='swd-peek-body'] .cm-content")).toBeFocused();
  await expect(peek).toBeVisible();
});

test("Silverware Toolbar over a database's peek: Esc hides the toolbar alone, then closes the peek", async ({ page, space }) => {
  const { peek, bar } = await toolbarInPeek(page, space);
  await page.keyboard.press("Escape");
  await expect(bar).toHaveCount(0);
  await expect(peek.locator("[data-testid='swd-peek-body'] .cm-content")).toBeFocused();
  await expect(peek).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(peek).toHaveCount(0);
});

test("Silverware Toolbar shown always, docked: it stands back while a database's peek shows (over the window), the focus on the peek's name; back once it closes", async ({ page, space }) => {
  const item = `---\ntags: [db]\nstatus: Todo\n_database:\n  rank: a0\n---\n\nFirst words here\n`;
  await space.open({ Page: BLOCK("list"), ...TASKS("    status: { type: select, label: Status, options: [Todo, Done] }", item) }, "Page");
  expect(await runSilverBulletCommand(page, "Silverware Toolbar: Settings")).toBe(true);
  const settings = page.getByRole("dialog", { name: "Silverware Toolbar settings", exact: true });
  await settings.locator('[data-swb-tab="toolbars"]').click();
  await settings.getByRole("combobox", { name: "When" }).selectOption("always");
  await settings.getByRole("combobox", { name: "Where" }).selectOption("bottom");
  await settings.getByTestId("swb-settings-save").click();
  await expect(settings).toHaveCount(0);
  const bar = page.getByRole("toolbar", { name: "Format the selection" }).filter({ has: page.getByTestId("swb-dock-line") });
  await expect(bar).toBeVisible();
  await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).click();
  const peek = page.getByTestId("swd-peek");
  await expect(peek).toBeVisible();
  await peek.getByTestId("swd-peek-name").focus();
  await expect(bar).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(peek).toHaveCount(0);
  await expect(bar).toBeVisible();
});

/** The text of a database's peek's content, read from its editor's state (its lines show the markdown as rendered), its blank lines around it left out */
const peekText = (page: Page): Promise<string> =>
  page.locator("[data-testid='swd-peek'] [data-testid='swd-peek-body']").evaluate((root: HTMLElement) => {
    const content = root.shadowRoot?.querySelector(".cm-content") as (Element & { cmTile?: { view?: { state: { doc: { toString(): string } } } } }) | null;
    return (content?.cmTile?.view?.state.doc.toString() ?? "").trim();
  });

test("Silverware Toolbar over a database's peek acts on its content (the field Silverware Core says is focused): a format of its bar and one of its popup's search written there, the peek kept, the page untouched", async ({ page, space }) => {
  const { peek, bar } = await toolbarInPeek(page, space);
  const pageText = () => page.evaluate(() => (window as unknown as { client: { editorView: { state: { doc: { toString(): string } } } } }).client.editorView.state.doc.toString());
  const before = await pageText();
  await bar.locator('[data-swb-action="formats.bold"]').click();
  await expect.poll(() => peekText(page)).toBe("**First** words here");
  // The popup's search takes the focus: still the peek's content acted on
  await bar.locator('[data-swb-action="actions.more"]').click();
  const popup = page.getByRole("dialog", { name: "Every action" });
  await expect(popup).toBeVisible();
  await popup.getByTestId("swb-search-field").fill("italic");
  await popup.locator('[data-swb-action="formats.italic"]').click();
  await expect.poll(() => peekText(page)).toBe("**_First_** words here");
  await expect(peek).toBeVisible();
  await expect(peek.locator("[data-testid='swd-peek-body'] .cm-content")).toBeFocused();
  expect(await pageText()).toBe(before);
});

test("Silverware Assets' side panel over a database's peek: on top whole; Esc closes it alone, the peek kept, then the peek", async ({ page, space }) => {
  const item = `---\ntags: [db]\nphotos:\n  - "[[${space.folder}/files/a.png]]"\n_database:\n  rank: a0\n---\n`;
  await space.open({ Page: BLOCK("table"), ...TASKS("    photos: { type: files, label: Photos }", item) }, "Page", { "files/a.png": PNG });
  await page.locator("[data-testid='swd-table'] tbody tr", { hasText: "Fix login" }).getByTestId("swd-open").click();
  const peek = page.getByTestId("swd-peek");
  const row = peek.locator('[data-testid="swd-peek-value"][data-key="photos"]');
  await row.getByTestId("swd-media-button").first().click();
  const panel = page.getByTestId("swa-side-panel");
  await expect(panel.getByTestId("swa-panel-title")).toHaveText("a.png");
  expect(await onTopAt(panel)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(peek).toBeVisible();
  // (The peek answers a press after the panel went: kept, not closing)
  await row.getByTestId("swd-media-button").first().click();
  await expect(panel.getByTestId("swa-panel-title")).toHaveText("a.png");
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(peek).toHaveCount(0);
});

/** Silverware Assets' side panel opened from a preview's menu in the page, as a user opens it */
async function sidePanelOf(page: Page): Promise<Locator> {
  const preview = page.locator("#sb-main [data-swa-type='image'][data-swa-view='preview']");
  await preview.hover();
  await preview.getByTestId("swa-more").click();
  await page.locator("[data-testid='swa-popup'] [data-testid='swa-menu-item']", { hasText: "Open in side panel" }).click();
  const panel = page.getByTestId("swa-side-panel");
  await expect(panel).toBeVisible();
  return panel;
}

test("Silverware Assets' side panel open, a table's cell edited beside it: Esc ends the cell's editing, the panel kept; the next Esc closes it", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n![[${space.folder}/a.png|A||{ view: preview }]]\n\n| Item | Qty |\n|---|---|\n| Pear | 3 |\n\nAfter\n` }, "Page", { "a.png": PNG });
  const panel = await sidePanelOf(page);
  const cell = page.locator(".sb-table-widget[data-testid='swt-table'] tr[data-swt-row] td").first();
  await cell.click();
  await page.keyboard.press("Enter");
  const editor = page.getByTestId("swt-cell-editor");
  await expect(editor).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(editor).toHaveCount(0);
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
});

test("Silverware Assets' side panel open, a grid's cell edited beside it: Esc leaves the cell, the panel kept; the next Esc closes it", async ({ page, space }) => {
  const grid = "<grid>\n<cell>\n\nLeft text\n\n</cell>\n<cell>\n\nRight text\n\n</cell>\n</grid>\n";
  await space.open({ Page: `# Page\n\n![[${space.folder}/a.png|A||{ view: preview }]]\n\n${grid}\nAfter\n` }, "Page", { "a.png": PNG });
  await expect(page.locator("#sb-main [data-testid='swl-grid-cell']").first()).toBeVisible();
  const panel = await sidePanelOf(page);
  await page.locator("#sb-main [data-testid='swl-grid-cell']").first().click();
  const field = page.locator("#sb-main [data-testid='swl-grid-editor']");
  await expect(field).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(field).toHaveCount(0);
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
});

test("Silverware Toolbar's Turn into list over a grid's cell edited: Esc closes the list alone, the cell still edited; the next Esc hides the bar, then the cell is left", async ({ page, space }) => {
  const grid = "<grid>\n<cell>\n\nLeft words here\n\n</cell>\n<cell>\n\nRight text\n\n</cell>\n</grid>\n";
  await space.open({ Page: `# Page\n\n${grid}\nAfter\n` }, "Page");
  await expect(page.locator("#sb-main [data-testid='swl-grid-cell']").first()).toBeVisible();
  await page.locator("#sb-main [data-testid='swl-grid-cell']").first().click();
  const field = page.locator("#sb-main [data-testid='swl-grid-editor']");
  await expect(field.locator(".cm-line", { hasText: "Left words here" })).toBeVisible();
  await field.locator(".cm-line", { hasText: "Left words here" }).dblclick({ position: { x: 4, y: 6 } });
  const bar = page.getByRole("toolbar", { name: "Format the selection" });
  await expect(bar).toBeVisible();
  await bar.locator('[data-swb-action="actions.turnInto"]').click();
  const list = page.getByTestId("swb-menu").filter({ visible: true });
  await expect(list).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  await expect(field).toHaveCount(1);
  await expect(bar).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(bar).toHaveCount(0);
  await expect(field).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(field).toHaveCount(0);
});

test("Silverware Icons' picker over a database's Properties dialog: Tab and Shift+Tab wrap at the dialog's edges, the focus never in the page under it", async ({ page, space }) => {
  const { properties, picker } = await iconPickerInProperties(page, space);
  const frame = page.locator('[role="dialog"]').filter({ has: properties });
  // The dialog's first and last control the focus can take (the core's stack's trap reads them shown and focusable; one
  // disabled, Save before a change, takes none)
  const edge = (which: "first" | "last") =>
    frame.evaluate((element, which) => {
      const all = [...element.querySelectorAll<HTMLElement>("button, input, select, textarea, [tabindex='0']")].filter((one) => one.offsetParent !== null && !(one as HTMLButtonElement).disabled);
      const one = which === "first" ? all[0] : all[all.length - 1];
      one?.setAttribute("data-test-edge", which);
      return all.length;
    }, which);
  expect(await edge("first")).toBeGreaterThan(2);
  await edge("last");
  await frame.locator('[data-test-edge="first"]').focus();
  await page.keyboard.press("Shift+Tab");
  await expect(frame.locator('[data-test-edge="last"]')).toBeFocused();
  await expect(picker).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(frame.locator('[data-test-edge="first"]')).toBeFocused();
  await expect(picker).toBeVisible();
});

const GRID = "# Grid\n\n<grid>\n<cell>\n\nLeft text\n\n</cell>\n<cell>\n\nRight\n\n</cell>\n</grid>\n";

test("Silverware Toolbar over a grid's cell edited: the toolbar and its popup on top whole; Esc closes the popup, then the toolbar, then leaves the cell", async ({ page, space }) => {
  await space.open({ Page: GRID }, "Page");
  const cell = page.locator("#sb-main [data-testid='swl-grid-editor']");
  // (Silverware Editor loads its CodeMirror when the browser is idle: waited for, so the cell's field is CodeMirror's)
  await editorLoaded(page);
  await page.locator("#sb-main [data-testid='swl-grid-cell']").first().click();
  await expect(cell.locator(".cm-content")).toBeFocused();
  await page.keyboard.press("Control+Home");
  await page.keyboard.press("Shift+End");
  const bar = page.getByRole("toolbar", { name: "Format the selection" });
  await expect(bar).toBeVisible();
  expect(await onTopAt(bar)).toEqual(ON_TOP);
  await bar.locator('[data-swb-action="actions.more"]').click();
  const popup = page.getByRole("dialog", { name: "Every action" });
  await expect(popup).toBeVisible();
  expect(await onTopAt(popup)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(popup).toHaveCount(0);
  await expect(bar).toBeVisible();
  await expect(cell.locator(".cm-content")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(bar).toHaveCount(0);
  await expect(cell.locator(".cm-content")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(cell).toHaveCount(0);
});

// One menu open across plugins: a menu of Silverware Core's (a database's, a table's) closes as the toolbar's popup opens
// over it (both on the core's stack, each one of the menus open across plugins) or by a press beside it (the toolbar's
// bar too, the menu being no field's), the toolbar's popup by a press outside it.
test("one menu open across plugins: Silverware Toolbar's popup shown closes a database's menu open", async ({ page, space }) => {
  const item = `---\ntags: [db]\nstatus: Todo\n_database:\n  rank: a0\n---\n`;
  await space.open({ Page: BLOCK("table"), ...TASKS("    status: { type: select, label: Status, options: [Todo, Done] }", item) }, "Page");
  await page.getByTestId("swd-more").click();
  const menu = page.locator("[data-testid='swd-popup']:visible");
  await expect(menu).toHaveCount(1);
  expect(await runSilverBulletCommand(page, "Silverware Toolbar: Show actions")).toBe(true);
  await expect(page.getByRole("dialog", { name: "Every action" })).toBeVisible();
  await expect(menu).toHaveCount(0);
});

test("one menu open across plugins: a table's menu open, Silverware Toolbar's popup shown by its command closes it; Esc then closes the popup, the menu not back", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n| Item | Qty |\n|---|---|\n| Pear | 3 |\n\nSome words below\n" }, "Page");
  await page.locator(".sb-table-widget[data-testid='swt-table'] tr[data-swt-row] td").first().hover();
  const grip = page.getByTestId("swt-grip-column").filter({ visible: true });
  await expect(grip).toBeVisible();
  // (Its first click selects the column, a second opens its menu)
  await grip.click();
  await grip.click();
  const menu = page.getByTestId("swt-popup");
  await expect(menu).toHaveCount(1);
  expect(await runSilverBulletCommand(page, "Silverware Toolbar: Show actions")).toBe(true);
  const popup = page.getByRole("dialog", { name: "Every action" });
  await expect(popup).toBeVisible();
  await expect(menu).toHaveCount(0);
  expect(await onTopAt(popup)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(popup).toHaveCount(0);
  await expect(menu).toHaveCount(0);
});

test("one menu open across plugins, as a user goes: the toolbar's popup closed by the database's ⋯ pressed, the database's menu by a press on the toolbar", async ({ page, space }) => {
  const item = `---\ntags: [db]\nstatus: Todo\n_database:\n  rank: a0\n---\n`;
  await space.open({ Page: `${BLOCK("table")}\nSome words below\n`, ...TASKS("    status: { type: select, label: Status, options: [Todo, Done] }", item) }, "Page");
  const menu = page.locator("[data-testid='swd-popup']:visible");
  const popup = page.getByRole("dialog", { name: "Every action" });
  const bar = page.getByRole("toolbar", { name: "Format the selection" });
  // The toolbar's popup open, then the database's ⋯ pressed: its menu alone
  await page.locator(".cm-line", { hasText: "Some words below" }).dblclick({ position: { x: 4, y: 6 } });
  await expect(bar).toBeVisible();
  await bar.locator('[data-swb-action="actions.more"]').click();
  await expect(popup).toBeVisible();
  await page.getByTestId("swd-more").click();
  await expect(menu).toHaveCount(1);
  await expect(popup).toHaveCount(0);
  // The database's menu open, then a press on the toolbar: the menu gone
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await page.locator(".cm-line", { hasText: "Some words below" }).dblclick({ position: { x: 4, y: 6 } });
  await expect(bar).toBeVisible();
  await page.getByTestId("swd-more").click();
  await expect(menu).toHaveCount(1);
  await expect(bar).toBeVisible();
  await bar.locator('[data-swb-action="formats.bold"]').click();
  await expect(menu).toHaveCount(0);
});

// (A menu a field opened is kept by a press on the toolbar: the stack's unit test, src/ui/stack.test.ts; in the page the
// toolbar hides as the field's menu takes the focus, so no press on it is to be had)
test("a table's grip menu closed by a press on Silverware Toolbar's bar (no field's menu)", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n| Item | Qty |\n|---|---|\n| Pear | 3 |\n\nSome words below\n" }, "Page");
  const bar = page.getByRole("toolbar", { name: "Format the selection" });
  await page.locator(".cm-line", { hasText: "Some words below" }).dblclick({ position: { x: 4, y: 6 } });
  await expect(bar).toBeVisible();
  // The column's grip: its menu (opened from the page, no field's)
  await page.locator(".sb-table-widget[data-testid='swt-table'] tr[data-swt-row] td").first().hover();
  const grip = page.getByTestId("swt-grip-column").filter({ visible: true });
  await expect(grip).toBeVisible();
  // (Its first click selects the column, a second opens its menu)
  await grip.click();
  await grip.click();
  const menu = page.getByTestId("swt-popup");
  await expect(menu).toHaveCount(1);
  await expect(bar).toBeVisible();
  await bar.locator('[data-swb-action="formats.bold"]').click();
  await expect(menu).toHaveCount(0);
});

test("a database's ⋯ entry opening a dialog: the menu closed first, the dialog stays; ⋯ pressed where the click focuses nothing (Safari) gets the focus back as Esc closes its menu", async ({ page, space }) => {
  const item = `---\ntags: [db]\nstatus: Todo\n_database:\n  rank: a0\n---\n`;
  await space.open({ Page: BLOCK("table"), ...TASKS("    status: { type: select, label: Status, options: [Todo, Done] }", item) }, "Page");
  const more = page.getByTestId("swd-more");
  const menu = page.locator("[data-testid='swd-popup']:visible");
  await more.click();
  await chooseIn(page, "Delete database…").click();
  const dialog = page.getByRole("dialog", { name: /^Delete the database "/ });
  await expect(dialog).toBeVisible();
  await expect(menu).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  // A click that focuses nothing, as Safari's on a button: the focus nowhere as the menu opens
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await more.dispatchEvent("click");
  await expect(menu).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(more).toBeFocused();
});

test("a database over the whole window: its own menu on top whole; Silverware Toolbar stands back while it is", async ({ page, space }) => {
  const item = `---\ntags: [db]\nstatus: Todo\n_database:\n  rank: a0\n---\n`;
  await space.open({ Page: `${BLOCK("table")}\nSome words below\n`, ...TASKS("    status: { type: select, label: Status, options: [Todo, Done] }", item) }, "Page");
  const place = page.getByTestId("swd-place");
  await page.locator('[data-testid="swd-tool"][data-tool="fullScreen"]').click();
  await expect(place).toHaveAttribute("data-silverware-over-window");
  expect(await onTopAt(place)).toEqual(ON_TOP);
  await page.getByTestId("swd-more").click();
  const menu = page.locator("[data-testid='swd-popup']:visible");
  await expect(menu).toHaveCount(1);
  expect(await onTopAt(menu)).toEqual(ON_TOP);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  // The toolbar's command run while the database is over the window: nothing of the toolbar's shown
  // Every time the toolbar's popup shows, counted in the page: one shown late, after a check, is counted too
  await page.evaluate(() => {
    const w = window as unknown as { swTestPopupsShown: number };
    w.swTestPopupsShown = 0;
    // (Shown: the popup drawn where it was not, whatever on it changed to draw it)
    const shown = new WeakMap<Element, boolean>();
    for (const popup of Array.from(document.querySelectorAll('[data-testid="swb-popup"]'))) shown.set(popup, popup.checkVisibility());
    new MutationObserver((records) => {
      for (const record of records) {
        const element = record.target as HTMLElement;
        if (element.dataset.testid !== "swb-popup") continue;
        const now = element.checkVisibility();
        if (now && !shown.get(element)) w.swTestPopupsShown++;
        shown.set(element, now);
      }
    }).observe(document.body, { subtree: true, attributes: true });
  });
  expect(await runSilverBulletCommand(page, "Silverware Toolbar: Show actions")).toBe(true);
  await expect(place).toHaveAttribute("data-silverware-over-window");
  // The same command once the database is back in the page: its popup shown (its run after the first's), so the
  // toolbar stood back above, not missing; shown once in all
  await page.locator('[data-testid="swd-tool"][data-tool="fullScreen"]').click();
  await expect(place).not.toHaveAttribute("data-silverware-over-window");
  // (What the toolbar reads ended too: Silverware Core's signal, which ends a moment after the mark goes)
  await overWindowEnded(page);
  await page.locator(".cm-line", { hasText: "Some words below" }).click();
  expect(await runSilverBulletCommand(page, "Silverware Toolbar: Show actions")).toBe(true);
  await expect(page.getByRole("dialog", { name: "Every action" })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { swTestPopupsShown: number }).swTestPopupsShown)).toBe(1);
});

test("Silverware Icons' picker in Silverware Toolbar's settings: Esc closes it alone, the focus back on Choose…, then the item's panel, then the settings", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\nSome text\n" }, "Page");
  expect(await runSilverBulletCommand(page, "Silverware Toolbar: Settings")).toBe(true);
  const settings = page.getByRole("dialog", { name: "Silverware Toolbar settings", exact: true });
  await expect(settings).toBeVisible();
  await settings.locator('[data-swb-tab="toolbars"]').click();
  await settings.locator('[data-swb-item="1:0"]').click();
  const choose = settings.locator("[data-swb-look] [data-swb-choose]");
  await choose.click();
  const picker = settings.getByTestId("swb-settings-icon-picker");
  await expect(picker.getByTestId("swi-field")).toBeVisible();
  await picker.getByTestId("swi-field").focus();
  await page.keyboard.press("Escape");
  await expect(picker).toHaveCount(0);
  await expect(settings).toBeVisible();
  await expect(choose).toBeFocused();
  // (The item's panel, which Choose… is in: a layer of its own)
  await page.keyboard.press("Escape");
  await expect(settings.locator("[data-swb-look]")).toHaveCount(0);
  await expect(settings).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(settings).toHaveCount(0);
});

test("Silverware Toolbar docked at the top over a database's peek (over the window, keeping no room for it): where it docks in the page, not at the window's top over the peek's head", async ({ page, space }) => {
  const item = `---\ntags: [db]\nstatus: Todo\n_database:\n  rank: a0\n---\n\nFirst words here\n`;
  await space.open({ Page: BLOCK("list"), ...TASKS("    status: { type: select, label: Status, options: [Todo, Done] }", item) }, "Page");
  await editorLoaded(page);
  expect(await runSilverBulletCommand(page, "Silverware Toolbar: Settings")).toBe(true);
  const settings = page.getByRole("dialog", { name: "Silverware Toolbar settings", exact: true });
  await settings.locator('[data-swb-tab="toolbars"]').click();
  await settings.getByRole("combobox", { name: "When" }).selectOption("always");
  await settings.getByRole("combobox", { name: "Where" }).selectOption("top");
  await settings.getByTestId("swb-settings-save").click();
  await expect(settings).toHaveCount(0);
  await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).click();
  const peek = page.getByTestId("swd-peek");
  const body = peek.getByTestId("swd-peek-body");
  await expect(body.locator(".cm-content")).toBeVisible();
  await body.locator(".cm-line", { hasText: "First words here" }).click();
  const docked = page.getByRole("toolbar", { name: "Format the selection" }).filter({ has: page.getByTestId("swb-dock-line") });
  await expect(docked).toBeVisible();
  // (The editor's top: below SilverBullet's top bar, as in the page)
  const editorTop = await page.locator("#sb-editor").evaluate((one) => Math.round(one.getBoundingClientRect().top));
  expect(editorTop).toBeGreaterThan(0);
  await expect.poll(async () => Math.round((await docked.boundingBox())!.y)).toBe(editorTop);
});
