import { expect, followPageScroll, hostCursorAtTheEnd, hostKeyboardHidden, hostSeesHardwareKeyboard, item, press, root, scrollPage, test } from "./helpers.ts";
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
  const add = page.locator(".swd-table-add").first();
  await expect(add).toBeVisible();
  expect(await page.evaluate(() => document.querySelector(".cm-scroller")!.scrollTop)).toBeGreaterThan(1000);
  // (Where the database is on the screen: what the user sees stays, whatever CodeMirror's scroll's number does as it
  // measures the lines above anew)
  const placeTop = () => page.evaluate(() => Math.round(document.querySelector(".swd-place")!.getBoundingClientRect().top));
  const at = await placeTop();
  // + New: the item added in the panel, its name to type; closed, the page as it was (the editor never given the focus,
  // which would scroll it to its cursor)
  await add.tap();
  await expect(page.locator(".swd-peek-name")).toBeFocused();
  await page.locator(".swd-peek-close").tap();
  await expect(page.locator(".swd-peek")).toHaveCount(0);
  await expect(page.locator(".swd-table tbody tr[data-item]")).toHaveCount(3);
  await expect(page.locator(".cm-content :focus")).toHaveCount(0);
  expect(await placeTop()).toBe(at);
  // Open: the same
  await page.locator(".swd-table tbody tr", { hasText: "Write docs" }).locator(".swd-open").tap();
  await expect(page.locator(".swd-peek-name")).toHaveValue("Write docs");
  await page.locator(".swd-peek-close").tap();
  await expect(page.locator(".swd-peek")).toHaveCount(0);
  await expect(page.locator(".cm-content :focus")).toHaveCount(0);
  expect(await placeTop()).toBe(at);
});

test("Properties' option palette open, another option's color tapped once: its palette shown (the tap not lost as the first goes)", async ({ page, space }) => {
  await propertiesOpen(page, space);
  const status = page.locator('[data-property="status"]');
  await press(page, status.locator(".swd-prop-head"));
  await press(page, status.locator('.swd-option-color[data-option="Todo"]'));
  const palette = status.locator(".swd-option-palette:not([hidden])");
  await expect(palette).toHaveAttribute("data-option", "Todo");
  // (Below Todo's palette: the tap's click lands where the finger was, though the palette goes as it ends)
  const box = (await status.locator('.swd-option-color[data-option="Done"]').boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await expect(palette).toHaveAttribute("data-option", "Done");
  await expect(status.locator('.swd-option-color[data-option="Done"]')).toHaveAttribute("aria-expanded", "true");
});

test("a text value edited with SilverBullet's cursor far down the page and a key once typed there (over http, no keyboard measured): the page keeps its place, what is typed written (SilverBullet scrolled to its cursor as the field took the focus)", async ({ page, space }) => {
  const lines = Array.from({ length: 40 }, (_, i) => `Line ${i + 1} of the text under the database.`).join("\n\n");
  const rootPage = "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n    status: { type: select, label: Status, options: [Todo, Done] }\n    note: { type: text, label: Note }\n---\n";
  await space.open({ Page: `# Page\n\n\`\`\`silverware-database\nid: tasks\nview: table\n\`\`\`\n\n${lines}\n`, ...TASKS, "Page/db-tasks": rootPage }, "Page");
  await hostCursorAtTheEnd(page, "Line 40 of");
  await hostSeesHardwareKeyboard(page);
  await hostKeyboardHidden(page);
  await scrollPage(page, "start");
  const note = page.locator(".swd-table tbody tr", { hasText: "Fix login" }).locator('td[data-key="note"]');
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
