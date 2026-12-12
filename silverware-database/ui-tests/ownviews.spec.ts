import { readFileSync } from "node:fs";
import type { Locator, Page } from "@playwright/test";
import { join } from "node:path";
import { ranksInOrder } from "../src/domain/rank.ts";
import { expect, expectPageErrors, test, writtenElsewhere } from "./helpers.ts";

// A view of the user's as Silverware Database 3.0 takes it (docs/archive/silverware-database-views-preact.md, V4): a Preact
// component given the kit (HELPERS), drawn by the Preact of the plugins, drawing values, editors and Load more as the
// built-in views do; a view failing shown in its block alone; a view of 2.x, and views given as a list, refused.

/** A database of a status, a checkbox and an address; its items' pages by name, each its values */
function tasks(items: Readonly<Record<string, { readonly status: string; readonly rank: string; readonly web?: string }>>): Record<string, string> {
  return {
    "Page/db-tasks": "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n    status: { type: select, label: Status, options: [Todo, Doing, Done] }\n    done: { type: checkbox, label: Done }\n    web: { type: url, label: Web }\n---\n",
    ...Object.fromEntries(Object.entries(items).map(([name, { status, rank, web }]) => [`Page/db-tasks/${name}`, `---\ntags: [db]\nstatus: ${status}\n${web ? `web: ${web}\n` : ""}_database:\n  rank: ${rank}\n---\n`])),
  };
}

/** The test's views: "mine" a line per item (its status edited, its checkbox's editor ending at once, a count by its state and a signal of its own, its address drawn with a spread of the host), Load more, a menu entry; "broken" throwing as it draws; "old" of 2.x */
const VIEWS = `export default ({ h, useRef, useState, useSignal, memo, Value, ValueEditor, LoadMore, toggle, isRefused }) => {
  const Line = memo(function Line({ host, item, properties }) {
    const [status, done, web] = properties;
    const value = useRef(null);
    const [editing, setEditing] = useState(undefined);
    const [ended, setEnded] = useState(0);
    const [told, setTold] = useState("");
    const [presses, setPresses] = useState(0);
    const signalled = useSignal(0);
    return h("li", host.itemProps(item),
      item.name, " ",
      h("span", { ref: value, "aria-label": "Status of " + item.name }, h(Value, { host, item, property: status })),
      h("button", { type: "button", onClick: () => setEditing(status) }, "Edit " + item.name),
      h("button", { type: "button", onClick: () => setEditing(done) }, "Edit done of " + item.name),
      h("button", { type: "button", onClick: () => toggle(host, item, done.key) }, "Turn " + item.name),
      h("button", { type: "button", onClick: () => { setPresses(presses + 1); signalled.value++; } }, "Count " + item.name + ": " + presses + " " + signalled.value),
      h("span", { "aria-label": "Ended " + item.name }, String(ended)),
      h("span", { "aria-label": "Told " + item.name }, told),
      h("span", { "aria-label": "Web of " + item.name }, h(Value, { host: { ...host }, item, property: web })),
      editing && h(ValueEditor, { key: editing.key, host, item, property: editing, anchor: value, onDone: ({ result }) => { setEditing(undefined); setEnded((count) => count + 1); void result?.then((one) => setTold(isRefused(one) ? "refused" : "written")); } }));
  });
  function Mine({ host }) {
    const items = host.items.value;
    const properties = ["status", "done", "web"].map((key) => host.database.value.properties.find((one) => one.key === key));
    return h("div", null,
      host.meta.value.marked ? h("p", null, "Marked") : null,
      h("ul", { "aria-label": "Mine" }, host.limit.shown(items).map((item) => h(Line, { key: item.key, host, item, properties }))),
      h(LoadMore, { host, items }));
  }
  return [
    { name: "mine", label: "Mine", icon: "M", component: Mine, menu: (host, menu) => [menu.slot.view([menu.item({ label: "Mark", run: () => void host.setMeta({ marked: true }) })])] },
    { name: "broken", label: "Broken", icon: "B", component: () => { throw new Error("drawn wrong"); } },
    { name: "old", label: "Old", icon: "O", render() {} },
  ];
};
`;

/** A view picked in a place: its picker's menu opened (in the body while open), the view's item pressed */
async function pickView(page: Page, place: Locator, label: string): Promise<void> {
  await place.getByTestId("swd-view-picker").click();
  // (Its name the label, after its icon's text where the icon is a character: "M Mine")
  await page.getByRole("menu").getByRole("menuitemcheckbox", { name: new RegExp(`(^|\\s)${label}$`) }).click();
}

const PAGE = (view: string) => `# Page\n\n\`\`\`silverware-database\nid: tasks\nview: ${view}\n\`\`\`\n`;
const LIBRARY_PAGE = readFileSync(join(import.meta.dirname, "..", "silverware-database.md"), "utf8");

test("a view of the user's: drawn again as an item changes in another block, its state and signals its own, its editor writing a value, a checkbox's ending at once", async ({ page, space }) => {
  await space.open({ Page: `${PAGE("mine")}\n${PAGE("table")}`, ...tasks({ "Fix login": { status: "Todo", rank: "a0" }, "Write docs": { status: "Todo", rank: "a1" } }) }, "Page", { "views.js": VIEWS });
  const mine = page.getByRole("list", { name: "Mine" });
  await expect(mine.getByRole("listitem")).toHaveCount(2);
  // (The view of 2.x defined beside it refused, not offered, the others defined; why said by the API page as Space Lua
  // loads, a unit test's)
  await page.getByTestId("swd-place").first().getByTestId("swd-view-picker").click();
  await expect(page.locator("[data-testid='swd-popup']:not([hidden]) [data-testid='swd-menu-label']")).toHaveText(["Table", "List", "Board", "Calendar", "Timeline", "Mine", "Broken"]);
  await page.keyboard.press("Escape");
  // Changed in the table of the other block: drawn again here
  const cell = page.locator("[data-testid='swd-table'] tbody tr[data-item]").filter({ hasText: "Write docs" }).locator('[data-key="status"]');
  await cell.click();
  await cell.locator("select").selectOption("Done");
  await expect(mine.getByLabel("Status of Write docs")).toHaveText("Done");
  // Its hooks' state and a signal of its own
  await mine.getByRole("button", { name: "Count Fix login: 0 0" }).click();
  await expect(mine.getByRole("button", { name: "Count Fix login: 1 1" })).toBeVisible();
  // Its value's editor: the status written, ended once
  await mine.getByRole("button", { name: "Edit Fix login" }).click();
  await page.locator("[data-testid='swd-editor']").selectOption("Done");
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("status: Done");
  await expect(mine.getByLabel("Status of Fix login")).toHaveText("Done");
  await expect(mine.getByLabel("Ended Fix login")).toHaveText("1");
  // A checkbox has no editor: ended at once, nothing drawn; turned by toggle
  await mine.getByRole("button", { name: "Edit done of Fix login" }).click();
  await expect(mine.getByLabel("Ended Fix login")).toHaveText("2");
  await expect(page.locator("[data-testid='swd-editor']")).toHaveCount(0);
  await mine.getByRole("button", { name: "Turn Fix login" }).click();
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("done: true");
});

test("a view of the user's: its editor's write refused (the value changed elsewhere meanwhile) ends once, the line showing the value kept", async ({ page, space }) => {
  await space.open({ Page: PAGE("mine"), ...tasks({ "Fix login": { status: "Todo", rank: "a0" } }) }, "Page", { "views.js": VIEWS });
  const mine = page.getByRole("list", { name: "Mine" });
  await mine.getByRole("button", { name: "Edit Fix login" }).click();
  const editor = page.locator("[data-testid='swd-editor']");
  await expect(editor).toBeVisible();
  // The item's page written elsewhere while the editor is open: its status another
  await writtenElsewhere(page, `${space.folder}/Page/db-tasks/Fix login`, "---\ntags: [db]\nstatus: Doing\n_database:\n  rank: a0\n---\n");
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("status: Doing");
  // (Read by the database: the line shows it, the editor still open on the value it opened on)
  await expect(mine.getByLabel("Status of Fix login")).toHaveText("Doing");
  await expect(editor).toBeVisible();
  await editor.selectOption("Done");
  await expect(mine.getByLabel("Ended Fix login")).toHaveText("1");
  // (The write's result told refused: what follows is checked once the write is over)
  await expect(mine.getByLabel("Told Fix login")).toHaveText("refused");
  await expect(mine.getByLabel("Status of Fix login")).toHaveText("Doing");
  expect(await space.saved("Page/db-tasks/Fix login")).toContain("status: Doing");
});

test("a view of the user's: its Load more pressed by keyboard draws more, the focus on the first drawn; its menu's entry run", async ({ page, space }) => {
  const ranks = ranksInOrder(12);
  const items = Object.fromEntries(ranks.map((rank, n) => [`Item ${String(n + 1).padStart(2, "0")}`, { status: "Todo", rank }]));
  await space.open({ Page: PAGE("mine"), ...tasks(items) }, "Page", { "views.js": VIEWS }, { Settings: '# Settings\n\n```space-lua\nconfig.set("silverware.database.pageSize", 10)\n```\n' });
  const mine = page.getByRole("list", { name: "Mine" });
  await expect(mine.getByRole("listitem")).toHaveCount(10);
  await expect(page.getByTestId("swd-load-more-count")).toHaveText("10 of 12");
  await page.getByTestId("swd-load-more-button").focus();
  await page.keyboard.press("Enter");
  await expect(mine.getByRole("listitem")).toHaveCount(12);
  await expect(mine.getByRole("button", { name: "Edit Item 11" })).toBeFocused();
  await expect(page.getByTestId("swd-load-more-button")).toHaveCount(0);
  // Its entry in ⋯: written into its meta, drawn
  await page.getByTestId("swd-more").click();
  await page.getByRole("menu").getByRole("menuitem", { name: "Mark", exact: true }).click();
  await expect(page.getByTestId("swd-place-body").getByText("Marked")).toBeVisible();
  await expect.poll(() => space.saved("Page")).toContain("mine.marked: true");
});

test("a view of the user's: an address drawn by Value given a spread of the host, followed in a tab", async ({ page, space }) => {
  // (The web answered from memory: no network)
  await page.context().route("https://example.com/**", (route) => route.fulfill({ contentType: "text/html", body: "<p>ok</p>" }));
  await space.open({ Page: PAGE("mine"), ...tasks({ "Fix login": { status: "Todo", rank: "a0", web: "https://example.com/x" } }) }, "Page", { "views.js": VIEWS });
  const link = page.getByLabel("Web of Fix login").getByRole("link");
  await expect(link).toHaveAttribute("href", "https://example.com/x");
  const tab = page.waitForEvent("popup");
  await link.click();
  await (await tab).waitForURL("https://example.com/x");
});

test("a view failing as it draws says so in its block alone: another database of the page edited and drawn, the failing one's bar working", async ({ page, space }) => {
  const other = { "Page/db-other": "---\ntags: [db-root]\n_database:\n  id: other\n  name: Other\n  version: 1\n  properties:\n    status: { type: select, label: Status, options: [Todo, Done] }\n---\n", "Page/db-other/Plan": "---\ntags: [db]\nstatus: Todo\n_database:\n  rank: a0\n---\n" };
  // (Logged by Silverware Database as it shows the failure: on purpose here)
  expectPageErrors(page, /drawn wrong/);
  await space.open({ Page: `${PAGE("broken")}\n\`\`\`silverware-database\nid: other\nview: table\n\`\`\`\n`, ...tasks({ "Fix login": { status: "Todo", rank: "a0" } }), ...other }, "Page", { "views.js": VIEWS });
  const [broken, table] = [page.getByTestId("swd-place").first(), page.getByTestId("swd-place").last()];
  await expect(broken).toContainText('The view "Broken" failed: drawn wrong');
  const cell = table.locator("tbody tr[data-item]").filter({ hasText: "Plan" }).locator('[data-key="status"]');
  await cell.click();
  await cell.locator("select").selectOption("Done");
  await expect.poll(() => space.saved("Page/db-other/Plan")).toContain("status: Done");
  await expect(cell).toHaveText("Done");
  // The failing one's picker works: another view picked, drawn
  await pickView(page, broken, "Mine");
  await expect(page.getByRole("list", { name: "Mine" }).getByRole("listitem")).toHaveCount(1);
});

test("views given as a list are refused; the guide's port of a 2.x view draws, follows a change, tells its render failing, and goes as another view is picked", async ({ page, space }) => {
  // The library page's port, as it is, and the same with its render failing, in a module of its own
  const port = [...LIBRARY_PAGE.matchAll(/```js\n([\s\S]*?)```/g)].map((m) => m[1]!).find((text) => text.startsWith("// Library/me/old-views.js"))!;
  const failing = port.replace("function render(host, element) {", 'function render(host, element) {\n  throw new Error("no list");').replaceAll('"old-names"', '"failing"').replaceAll("Old names", "Failing");
  // (Logged as the port tells its render failing: on purpose here)
  expectPageErrors(page, /no list/);
  const listed = 'export default [{ name: "listed", label: "Listed", icon: "L", component: () => null }];\n';
  await space.open(
    { Page: `${PAGE("old-names")}\n${PAGE("failing")}`, ...tasks({ "Fix login": { status: "Todo", rank: "a0" }, "Write docs": { status: "Todo", rank: "a1" } }) },
    "Page",
    { "old-views.js": port, "failing.js": failing, "listed.js": listed },
    { More: `# More\n\n\`\`\`space-lua\nsilverware.database.defineViews(js.importFromSpace("${space.folder}/old-views.js"))\nsilverware.database.defineViews(js.importFromSpace("${space.folder}/failing.js"))\nsilverware.database.defineViews(js.importFromSpace("${space.folder}/listed.js"))\n\`\`\`\n` },
  );
  // (The views given as a list defined none: not offered; why said by the API page as Space Lua loads, a unit test's)
  await expect(page.locator(".sb-notifications").getByText('The view "Failing" failed: no list').first()).toBeVisible();
  const old = page.getByTestId("swd-place").first();
  await expect(old.getByRole("listitem")).toHaveText(["Fix login", "Write docs"]);
  // An item added outside (its page written): its update told, its list drawn so
  await writtenElsewhere(page, `${space.folder}/Page/db-tasks/Plan`, "---\ntags: [db]\nstatus: Todo\n_database:\n  rank: a2\n---\n");
  await expect(old.getByRole("listitem")).toHaveText(["Fix login", "Write docs", "Plan"]);
  // Not offered: the views given as a list
  await old.getByTestId("swd-view-picker").click();
  await expect(page.locator("[data-testid='swd-popup']:not([hidden]) [data-testid='swd-menu-label']")).toHaveText(["Table", "List", "Board", "Calendar", "Timeline", "Old names", "Failing", "Names", "Count"]);
  await page.keyboard.press("Escape");
  // Another view picked: its list gone with its destroy
  await pickView(page, old, "List");
  await expect(page.getByTestId("swd-place").first().getByTestId("swd-list-name")).toHaveText(["Fix login", "Write docs", "Plan"]);
});
