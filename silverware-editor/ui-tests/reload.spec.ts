// SilverBullet's System: Reload (docs/silverware-core-work.md, step S, item 2): Space Lua loaded again runs the
// init page again on the module already loaded (its window's keys for history kept once). After it the editor of a
// database's peek takes typing as before, once, and Ctrl+Z undoes one edit.
import { editorLoaded, expect, fieldReady, item, peekField, reloadSpaceLua, root, test } from "./helpers.ts";

test("after System: Reload a peek's field is one editor, a word typed written once, Ctrl+Z undoing one edit", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: list\n```\n", "Page/db-tasks": root("tasks", "Tasks"), "Page/db-tasks/Fix login": item("Todo", "a0") }, "Page");
  await reloadSpaceLua(page);
  // (The database's modules started again, the peek's among them, as their start follows the init page: its menu's
  // Properties there)
  await page.getByRole("button", { name: "More", exact: true }).click();
  await expect(page.getByRole("menu").getByRole("menuitem", { name: "Properties", exact: true })).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  // (Silverware Editor loads its CodeMirror when the browser is idle: waited for, so the peek's field is CodeMirror's)
  await editorLoaded(page);
  await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).click();
  await expect(peekField(page).locator(".cm-content")).toBeVisible();
  const field = peekField(page);
  await expect(field).toHaveCount(1);
  await expect.poll(() => fieldReady(field)).toBe(true);
  const content = field.locator(".cm-content");
  await expect(content).toHaveCount(1);
  await content.click();
  await page.keyboard.type("Two");
  await expect(content).toHaveText("Two");
  await page.keyboard.press("Home");
  await page.keyboard.type("One ");
  await expect(content).toHaveText("One Two");
  // (A key's history twice would undo both edits)
  await page.keyboard.press("Control+z");
  await expect(content).toHaveText("Two");
});
