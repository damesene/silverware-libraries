import { embedOf, expectWidgetMenuKept } from "../../scripts/silverbullet-widgetmenu.ts";
import { loaded } from "../../scripts/silverbullet-loaded.ts";
import { anyEditor, boxOf, caretAtEnd, editorLoaded, editorText, expect, expectNoPageErrorsYet, fieldReady, fieldText, item, longItemPages, peekScrolledTo, peekScrollPlaces, root, runCommand, scrollPage, test, waitForIndex, writtenElsewhere } from "./helpers.ts";

// (The test's own view named: the built-in ones come first in the switcher)
const BLOCK = "```silverware-database\nid: tasks\nview: names\n```\n";
const TASKS = { "Page/db-tasks": root("tasks", "Tasks"), "Page/db-tasks/Fix login": item("Todo", "a0"), "Page/db-tasks/Write docs": item("Done", "a1") };

/** A view picked in a place (the first, else the one given): its picker's menu opened (in the body while open), the view's item pressed */
async function pickView(page: import("@playwright/test").Page, label: string, place = page.getByTestId("swd-place").first()): Promise<void> {
  await place.getByTestId("swd-view-picker").click();
  await page.locator("[data-testid='swd-popup']:not([hidden]) [data-testid='swd-menu-item']").filter({ has: page.locator("[data-testid='swd-menu-label']", { hasText: new RegExp(`^${label}$`) }) }).click();
}

/** An entry of a place's menu (⋯) chosen by its label (its value after it left out); the menu open first, or a submenu of it */
async function choose(page: import("@playwright/test").Page, label: string): Promise<void> {
  await page.locator("[data-testid='swd-popup'] [data-testid='swd-menu-item']").filter({ has: page.locator("[data-testid='swd-menu-label']", { hasText: new RegExp(`^${label}(:|$)`) }) }).first().click();
}

test("a block whose database the index has not yet (its root page indexed after the page opened) draws it once it has", async ({ page, space }) => {
  // The page alone: its database's pages come after it is drawn, as the index has them later (SilverBullet indexing a
  // space as a page opens). An id of its own: another test's database of the server's space is none of this one's
  await space.open({ Page: "# Page\n\n```silverware-database\nid: latecomer\nview: list\n```\n" }, "Page");
  await expect(page.getByTestId("swd-place")).toContainText('No database "latecomer"');
  const pages = { "Page/db-latecomer": root("latecomer", "Latecomer"), "Page/db-latecomer/Fix login": item("Todo", "a0"), "Page/db-latecomer/Write docs": item("Done", "a1") };
  for (const [name, text] of Object.entries(pages)) {
    await writtenElsewhere(page, `${space.folder}/${name}`, text);
  }
  // Drawn as the index has its root page and items, nothing else done
  await expect(page.getByTestId("swd-list-name")).toHaveText(["Fix login", "Write docs"]);
});

test("a block draws its database: the view shown in its picker, the views on in its menu, the one shown its items", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n${BLOCK}`, ...TASKS }, "Page");
  const picker = page.getByTestId("swd-view-picker");
  await expect(picker).toHaveAttribute("data-view", "names");
  await expect(picker.getByTestId("swd-view-picker-label")).toHaveText("Names");
  await expect(page.locator(".test-item")).toHaveText(["Fix login", "Write docs"]);
  await picker.click();
  await expect(page.locator("[data-testid='swd-popup'] [data-testid='swd-menu-item'] [data-testid='swd-menu-label']")).toHaveText(["Table", "List", "Board", "Calendar", "Timeline", "Names", "Count"]);
  await expect(page.locator('[data-testid="swd-popup"] [data-testid="swd-menu-item"][aria-checked="true"] [data-testid="swd-menu-label"]')).toHaveText("Names");
  // Esc closes it, the view as it was
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-testid='swd-popup'] [data-testid='swd-menu-item']")).toHaveCount(0);
  await expect(picker).toBeFocused();
});

test("full screen: the place over the whole window, SilverBullet's top bar under it, the same icon or Esc putting it back", async ({ page, space }) => {
  await space.open({ Page: `# Page

${BLOCK}`, ...TASKS }, "Page");
  const place = page.getByTestId("swd-place");
  await page.locator('[data-testid="swd-tool"][data-tool="fullScreen"]').click();
  await expect(place).toHaveAttribute("data-silverware-over-window");
  const box = await boxOf(place);
  const view = page.viewportSize()!;
  expect([box.x, box.y, box.width, box.height]).toEqual([0, 0, view.width, view.height]);
  // (On top: the point at the window's top left corner, where SilverBullet's top bar is, is the place's)
  expect(await page.evaluate(() => !!document.elementFromPoint(5, 5)?.closest("[data-testid='swd-place']"))).toBe(true);
  await expect(page.locator(".test-item")).toHaveText(["Fix login", "Write docs"]);
  // Another view picked: written into the block, which SilverBullet draws anew: still over the window
  await pickView(page, "Count");
  await expect.poll(() => space.saved("Page")).toContain("view: count");
  await expect(page.getByTestId("swd-place")).toHaveAttribute("data-silverware-over-window");
  await expect(page.getByTestId("swd-view-picker")).toHaveAttribute("data-view", "count");
  await page.locator('[data-testid="swd-tool"][data-tool="fullScreen"]').focus();
  await page.keyboard.press("Escape");
  await expect(place).not.toHaveAttribute("data-silverware-over-window");
  await page.locator('[data-testid="swd-tool"][data-tool="fullScreen"]').click();
  await expect(place).toHaveAttribute("data-silverware-over-window");
  await page.locator('[data-testid="swd-tool"][data-tool="fullScreen"]').click();
  await expect(place).not.toHaveAttribute("data-silverware-over-window");
  // (The block's markdown not shown by any of it)
  await expect(page.locator(".cm-line", { hasText: "```silverware-database" })).toHaveCount(0);
});

test("the calendar: items on their days, one dragged to another day keeping its time, one added by a day's +, a phone's day list", async ({ page, space }) => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const day = (d: number) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(d)}`;
  const rootPage = "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n    status: { type: select, label: Status, options: [Todo, Done] }\n    due: { type: datetime, label: Due }\n---\n";
  const item = (due: string, rank: string) => `---\ntags: [db]\nstatus: Todo\ndue: "${due}"\n_database:\n  rank: ${rank}\n---\n`;
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: calendar\n```\n", "Page/db-tasks": rootPage, "Page/db-tasks/Sync": item(`${day(5)}T10:00`, "a0"), "Page/db-tasks/Someday": "---\ntags: [db]\nstatus: Todo\n_database:\n  rank: a1\n---\n" }, "Page");
  const cell = (d: number) => page.locator(`[data-testid="swd-cal-day"][data-day="${day(d)}"]`);
  const bar = (name: string) => page.locator("[data-testid='swd-cal-week'] [data-testid='swd-cal-item']", { hasText: name });
  await expect(bar("Sync")).toHaveText("10:00 Sync");
  await expect(page.locator("[data-testid='swd-cal-undated'] [data-testid='swd-cal-item']")).toHaveText("Someday");
  // Dragged onto another day: its date that day, its time kept
  await bar("Sync").dragTo(cell(12));
  await expect.poll(() => space.saved("Page/db-tasks/Sync")).toMatch(/due: "?.*-12T10:00"?/);
  // (Drawn anew by the write, in the 12th's week and column, before the next drag: a drawing coming during it ends it)
  const onDay = (d: number) =>
    page.locator("[data-testid='swd-cal-week']", { has: cell(d) }).evaluate((week, at) => {
      const column = (week.querySelector(`[data-testid="swd-cal-day"][data-day="${at}"]`) as HTMLElement).style.gridColumn;
      const shown = [...week.querySelectorAll<HTMLElement>("[data-testid='swd-cal-item']")].find((one) => one.textContent?.includes("Sync"));
      return shown?.style.gridColumn.split("/")[0]?.trim() === column;
    }, day(d));
  await expect.poll(() => onDay(12)).toBe(true);
  await expect(bar("Sync")).toHaveText("10:00 Sync");
  await expect(bar("Sync").getByTestId("swd-cal-name")).toBeVisible();
  // One without a date dragged onto a day: given it
  await page.locator("[data-testid='swd-cal-undated'] [data-testid='swd-cal-item']").dragTo(cell(13));
  await expect.poll(() => space.saved("Page/db-tasks/Someday")).toContain(day(13));
  await expect(page.locator("[data-testid='swd-cal-undated'] [data-testid='swd-cal-item']")).toHaveCount(0);
  // A day's +: an item added on it, opened in the peek with its name selected, typed over there; Esc closes it
  await cell(20).hover({ position: { x: 10, y: 10 } });
  await cell(20).getByTestId("swd-cal-add").click();
  await expect(page.getByTestId("swd-peek-name")).toBeFocused();
  await page.keyboard.type("Review");
  await page.keyboard.press("Enter");
  await expect.poll(() => space.saved("Page/db-tasks/Review")).toContain(day(20));
  // (The panel still on it, renamed: its key kept through the rename as the index tells the new page)
  await expect(page.getByTestId("swd-peek-name")).toHaveValue("Review");
  await page.getByTestId("swd-peek-name").press("Escape");
  await expect(page.getByTestId("swd-peek")).toHaveCount(0);
  // (The focus back on the item added, drawn anew by its rename)
  await expect(bar("Review")).toBeFocused();
  // A phone: the days show marks, a day pressed lists its items whole under the month
  await page.setViewportSize({ width: 390, height: 844 });
  await cell(12).click({ position: { x: 4, y: 12 } });
  await expect(page.getByTestId("swd-cal-agenda")).toBeVisible();
  await expect(page.locator("[data-testid='swd-cal-agenda'] [data-testid='swd-cal-item']")).toHaveText("10:00 Sync");
  await expect(bar("Sync").getByTestId("swd-cal-name")).toBeHidden();
  // By the keys: the picked day's date the one stop of Tab, an arrow picking the next day (its items listed), back by the other
  const date = (d: number) => cell(d).getByRole("button", { name: String(d), exact: true });
  await expect(date(12)).toHaveAttribute("aria-pressed", "true");
  await expect(date(12)).toHaveAttribute("tabindex", "0");
  await expect(date(13)).toHaveAttribute("tabindex", "-1");
  await date(12).focus();
  await page.keyboard.press("ArrowRight");
  await expect(date(13)).toBeFocused();
  await expect(date(13)).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-testid='swd-cal-agenda'] [data-testid='swd-cal-item']")).toHaveText("Someday");
  await page.keyboard.press("ArrowLeft");
  await expect(date(12)).toBeFocused();
  await expect(page.locator("[data-testid='swd-cal-agenda'] [data-testid='swd-cal-item']")).toHaveText("10:00 Sync");
});

test("the calendar's spans: an item from its start to its end a bar across its days, moved whole, its end dragged by its handle", async ({ page, space }) => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const day = (d: number) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(d)}`;
  const rootPage = "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n    start: { type: date, label: Start }\n    end: { type: date, label: End }\n---\n";
  const trip = `---\ntags: [db]\nstart: "${day(3)}"\nend: "${day(5)}"\n_database:\n  rank: a0\n---\n`;
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: calendar\ncalendar.endBy: end\n```\n", "Page/db-tasks": rootPage, "Page/db-tasks/Trip": trip }, "Page");
  const cell = (d: number) => page.locator(`[data-testid="swd-cal-day"][data-day="${day(d)}"]`);
  const bars = page.locator("[data-testid='swd-cal-week'] [data-testid='swd-cal-item']", { hasText: "Trip" });
  await expect(page.getByTestId("swd-cal-by")).toHaveText("by Start → End");
  // Across its days: as wide as the days it lasts (one bar, or one a week where it crosses one)
  const width = async () => (await bars.evaluateAll((all) => all.map((one) => one.getBoundingClientRect().width))).reduce((sum, one) => sum + one, 0);
  const dayWidth = (await boxOf(cell(3))).width;
  expect(await width()).toBeGreaterThan(dayWidth * 2.5);
  // Moved whole: taken by its first day, dropped on the 10th: the 10th to the 12th
  await bars.first().dragTo(cell(10), { sourcePosition: { x: 12, y: 8 } });
  await expect.poll(() => space.saved("Page/db-tasks/Trip")).toContain(`end: "${day(12)}"`);
  expect(await space.saved("Page/db-tasks/Trip")).toContain(`start: "${day(10)}"`);
  // Its end's handle dragged to the 14th
  await bars.last().hover();
  await bars.last().getByTestId("swd-cal-handle-end").dragTo(cell(14));
  await expect.poll(() => space.saved("Page/db-tasks/Trip")).toContain(`end: "${day(14)}"`);
  expect(await space.saved("Page/db-tasks/Trip")).toContain(`start: "${day(10)}"`);
});

test("the timeline: a row an item, its bar from its start to its end, moved by a drag a day at a time, its end by its handle, today in view", async ({ page, space }) => {
  const at = (by: number) => {
    const one = new Date();
    one.setDate(one.getDate() + by);
    return `${one.getFullYear()}-${String(one.getMonth() + 1).padStart(2, "0")}-${String(one.getDate()).padStart(2, "0")}`;
  };
  const rootPage = "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n    start: { type: date, label: Start }\n    end: { type: date, label: End }\n---\n";
  const trip = `---\ntags: [db]\nstart: "${at(1)}"\nend: "${at(3)}"\n_database:\n  rank: a0\n---\n`;
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: timeline\ntimeline.endBy: end\n```\n", "Page/db-tasks": rootPage, "Page/db-tasks/Trip": trip, "Page/db-tasks/Someday": "---\ntags: [db]\n_database:\n  rank: a1\n---\n" }, "Page");
  const bar = page.getByTestId("swd-tl-bar").filter({ hasText: "Trip" });
  await expect(page.getByTestId("swd-tl-name-text")).toHaveText(["Trip", "Someday"]);
  // Today in view, the bar three days wide (40px a day)
  await expect(page.locator("[data-testid='swd-tl-unit'][aria-current='date']")).toBeInViewport();
  expect(Math.round((await boxOf(bar)).width)).toBe(120);
  // Dragged two days and a little right: moved two days whole
  const box = await boxOf(bar);
  await page.mouse.move(box.x + 60, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 60 + 30, box.y + box.height / 2, { steps: 4 });
  await page.mouse.move(box.x + 60 + 90, box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => space.saved("Page/db-tasks/Trip")).toContain(`start: "${at(3)}"`);
  expect(await space.saved("Page/db-tasks/Trip")).toContain(`end: "${at(5)}"`);
  // Its end's handle a day right
  await bar.hover();
  const handle = await boxOf(bar.getByTestId("swd-tl-handle-end"));
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + handle.width / 2 + 42, handle.y + handle.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => space.saved("Page/db-tasks/Trip")).toContain(`end: "${at(6)}"`);
  expect(await space.saved("Page/db-tasks/Trip")).toContain(`start: "${at(3)}"`);
});

test("a tool's menu shows whole over a short block, not cut by it, scrolled in itself where the window is low", async ({ page, space }) => {
  await page.setViewportSize({ width: 900, height: 360 });
  await space.open({ Page: `# Page\n\n${BLOCK}\nAfter\n`, ...TASKS }, "Page");
  // (The block kept short, as SilverBullet's widget may be, cutting what goes past it)
  await page.addStyleTag({ content: ".sb-lua-directive-block:has([data-testid='swd-place']) { max-height: 120px; overflow: auto; }" });
  await page.getByTestId("swd-view-picker").click();
  const menu = page.locator("[data-testid='swd-popup']:not([hidden])");
  await expect(menu.getByTestId("swd-menu-item")).toHaveCount(7);
  const widget = await boxOf(page.locator(".sb-lua-directive-block:has([data-testid='swd-place'])"));
  const box = await boxOf(menu);
  expect(box.y + box.height).toBeGreaterThan(widget.y + widget.height);
  // Its last item pressed where it shows (on top of whatever is under it)
  await menu.getByTestId("swd-menu-item").last().scrollIntoViewIfNeeded();
  const scrolled = await menu.evaluate((one) => one.scrollTop);
  await page.waitForTimeout(100);
  expect(await menu.evaluate((one) => one.scrollTop)).toBe(scrolled);
  await menu.getByTestId("swd-menu-item").filter({ hasText: "Count" }).click();
  await expect(page.locator(".test-count")).toHaveText("2 of 2");
});

test("a block's menu and an editor's panel show over what another plugin lays over the page (a table's tab, a width's handle), its keys their own", async ({ page, space }) => {
  const rootPage = "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n    status: { type: select, label: Status, options: [Todo, Done] }\n    labels: { type: select, label: Labels, options: [red, blue], multiple: true }\n---\n";
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", ...TASKS, "Page/db-tasks": rootPage }, "Page");
  // Another plugin's control laid over the whole page from the body, at its layer (silverware-core/src/ui/layers.ts), taking presses
  const cover = () =>
    page.evaluate(() => {
      const one = document.createElement("div");
      one.className = "test-control";
      one.style.cssText = "position: fixed; inset: 0; z-index: var(--sw-layer-control); background: rgba(0, 0, 0, 0.05)";
      document.body.append(one);
    });
  const onTop = (selector: string) =>
    page.locator(selector).evaluate((one) => {
      const box = one.getBoundingClientRect();
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return !!hit && one.contains(hit);
    });
  await page.getByTestId("swd-more").click();
  await cover();
  expect(await onTop("[data-testid='swd-popup']:not([hidden])")).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-testid='swd-popup']:not([hidden])")).toHaveCount(0);
  await page.locator(".test-control").evaluate((one) => one.remove());
  const cell = page.locator('[data-testid="swd-table"] tbody tr:first-child td[data-key="labels"]');
  const text = await editorText(page);
  await cell.click();
  await cover();
  expect(await onTop("[data-testid='swd-editor-choices'][data-swd-floated]")).toBe(true);
  // Its boxes ticked by the keys, nothing typed reaching the page; saved by Enter
  await page.keyboard.press("Space");
  await page.keyboard.press("Enter");
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("labels:");
  await expect(anyEditor(page)).toHaveCount(0);
  expect(await editorText(page)).toBe(text);
});

test("a view picked is written into the block it was picked in, the place drawn anew from it", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n${BLOCK}`, ...TASKS }, "Page");
  await pickView(page, "Count");
  await expect(page.locator(".test-count")).toHaveText("2 of 2");
  await expect.poll(() => space.saved("Page")).toBe("# Page\n\n```silverware-database\nid: tasks\nview: count\n```\n");
});

test("actions one after another are each written into the block, SilverBullet's controls of it hidden", async ({ page, space }) => {
  await space.open({ Page: `# Page

${BLOCK}`, ...TASKS }, "Page");
  await pickView(page, "Count");
  await expect.poll(() => space.saved("Page")).toContain("view: count");
  await pickView(page, "Names");
  await expect.poll(() => space.saved("Page")).toContain("view: names");
  await pickView(page, "List");
  await expect.poll(() => space.saved("Page")).toContain("view: list");
  await expect(page.getByTestId("swd-place")).toHaveCount(1);
  for (const control of await page.locator(".sb-lua-directive-block:has([data-testid='swd-place']) .sb-widget-menu-bar button, .sb-code-copy-button").all()) await expect(control).toBeHidden();
});

test("a press beside the block, on its lines, does not show its markdown", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n${BLOCK}\nAfter\n`, ...TASKS }, "Page");
  await expect(page.locator(".test-item")).toHaveCount(2);
  // (The caret out of the block, at the page's end, before each press: SilverBullet after 2.12.1 puts it at the block's
  // start as the focus goes into the block (a press in its margin), its markdown then shown once the editor has the focus
  // again, whatever a press beside did; each press is told by what it does alone)
  type Box = { x: number; y: number; width: number; height: number };
  const box = (selector: string) => () => boxOf(page.locator(selector).first());
  const [widget, place, closing, content] = [box(".sb-lua-directive-block:has([data-testid='swd-place'])"), box("[data-testid='swd-place']"), box(".cm-line.sb-fenced-code-hide"), box(".cm-content")];
  // A point of the content's padding right of the block where the press lands in the editor: not on what another
  // plugin lays beside the block there (Silverware Layout's handle of its width), whose press is that plugin's
  const besideRight = async (from: Box, to: Box, y: number): Promise<readonly [number, number]> => {
    const x = await page.evaluate(
      ([left, right, y]) => {
        for (let x = right; x > left; x--) {
          const hit = document.elementFromPoint(x, y);
          if (hit && hit.closest(".cm-editor") && !hit.closest(".sb-lua-directive-block:has([data-testid='swd-place'])")) return x;
        }
        return undefined;
      },
      [from.x + from.width + 1, to.x + to.width - 2, y] as const,
    );
    if (x === undefined) throw new Error("no point right of the block is the editor's");
    return [x, y];
  };
  // In the widget's margin above the place, on the closing fence hidden under it, and left and right of the block in the
  // editor, on none of its lines (the content's padding, the room beside it), which CodeMirror puts on the block's line.
  // Each measured as it is pressed, what it needs alone: a press before may have the block drawn anew (as a line, or a
  // block of its own: no closing fence's line then), or laid out again (its width)
  const points: readonly (readonly [string, () => Promise<readonly [number, number]>])[] = [
    ["the widget's margin", async () => {
      const [w, p] = [await widget(), await place()];
      return [w.x + 40, (w.y + p.y) / 2];
    }],
    ["the closing fence", async () => {
      // (The place drawn and the block laid out as it stays: SilverBullet after 2.12.1 draws its widgets anew a moment
      // after its first index, a place empty meanwhile, the fence's line where the press lands then)
      let last = "";
      await expect.poll(async () => {
        if ((await page.locator("[data-testid='swd-place']:empty").count()) || !(await page.locator(".test-item").count())) return (last = "", false);
        const now = JSON.stringify([await closing(), await widget()]);
        const same = now === last;
        last = now;
        return same;
      }).toBe(true);
      const c = await closing();
      // (SilverBullet 3.0 draws the hidden fence with no height, at the widget's line's bottom: its top is the edge
      // of that line and the next, which the browser's hit test gives either of, the next line's taking the caret by
      // the block, its markdown shown. Pressed then on the row of the widget's line just over it, where the fence lies)
      return [c.x + 40, c.height >= 1 ? c.y + c.height / 2 : c.y - 1];
    }],
    ["the content's padding, left", async () => {
      const [w, c] = [await widget(), await content()];
      return [Math.max(c.x + 2, w.x - 8), w.y + w.height / 2];
    }],
    ["the content's padding, right", async () => {
      const [w, c] = [await widget(), await content()];
      return besideRight(w, c, w.y + w.height / 2);
    }],
    ["right of the content", async () => {
      const [w, c] = [await widget(), await content()];
      return [c.x + c.width + 20, w.y + w.height / 2];
    }],
  ];
  for (const [where, at] of points) {
    await test.step(where, async () => {
      await caretAtEnd(page);
      const [x, y] = await at();
      await page.mouse.click(x, y);
      await expect(page.getByTestId("swd-place")).toBeVisible();
      await expect(page.locator(".cm-line", { hasText: "```silverware-database" })).toHaveCount(0);
    });
  }
});

test("a press in the block on what takes no focus, after a field or a menu of it had it, does not show its markdown", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\nAfter\n", ...TASKS }, "Page");
  const fence = page.locator(".cm-line", { hasText: "```silverware-database" });
  await expect(page.locator("[data-testid='swd-place'] table")).toBeVisible();
  const head = await boxOf(page.getByTestId("swd-place-head"));
  // ⋯ opened, then a press beside its menu, in the block's head
  await page.getByTestId("swd-more").click();
  await page.mouse.click(head.x + head.width - 40, head.y + head.height / 2);
  await expect(page.getByTestId("swd-place")).toBeVisible();
  await expect(fence).toHaveCount(0);
  // A cell edited, then a press on the table's header
  await page.locator('td[data-key="status"]').first().click();
  await expect(page.locator("[data-testid='swd-place'] td :is(input, select)")).toHaveCount(1);
  const header = await boxOf(page.locator("[data-testid='swd-place'] thead th").last());
  await page.mouse.click(header.x + header.width - 5, header.y + header.height / 2);
  await expect(page.getByTestId("swd-place")).toBeVisible();
  await expect(fence).toHaveCount(0);
});

test("Edit source in ⋯ shows the block's markdown, the cursor in its text", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n${BLOCK}\nAfter\n`, ...TASKS }, "Page");
  await expect(page.locator(".test-item")).toHaveCount(2);
  // Esc closes ⋯, its Group › Group by submenu too, the page's markdown never shown
  await page.getByTestId("swd-more").click();
  await choose(page, "Group");
  await choose(page, "Group by");
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-testid='swd-popup']:not([hidden])")).toHaveCount(0);
  await expect(page.locator(".cm-line", { hasText: "```silverware-database" })).toHaveCount(0);
  await page.getByTestId("swd-more").click();
  await choose(page, "Edit source");
  await expect(page.locator(".cm-line", { hasText: "```silverware-database" })).toHaveCount(1);
  await expect(page.locator(".cm-line", { hasText: "id: tasks" })).toBeVisible();
});

test("the pencil in ⋯'s title renames the database in its root page, typing in it reaching neither the page nor its markdown", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n${BLOCK}\nAfter\n`, ...TASKS }, "Page");
  await expect(page.locator(".test-item")).toHaveCount(2);
  await page.getByTestId("swd-more").click();
  await page.getByTestId("swd-menu-rename").click();
  const field = page.getByTestId("swd-menu-name");
  await expect(field).toHaveValue("Tasks");
  await field.fill("Jobs board");
  await field.press("Enter");
  await expect.poll(() => space.saved("Page/db-tasks")).toContain("name: Jobs board");
  await expect(page.getByTestId("swd-place-name")).toHaveText("Jobs board");
  // The page's text untouched, its block's markdown never shown
  expect(await space.saved("Page")).toBe(`# Page\n\n${BLOCK}\nAfter\n`);
  await expect(page.locator(".cm-line", { hasText: "```silverware-database" })).toHaveCount(0);
});

test("in SilverBullet's dark look the browser's own controls of a database are drawn dark (a date's calendar icon)", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n${BLOCK}`, ...TASKS }, "Page");
  await expect(page.locator(".sb-lua-directive-block:has([data-testid='swd-place'])")).toBeVisible();
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"));
  expect(await page.locator(".sb-lua-directive-block:has([data-testid='swd-place'])").evaluate((one) => getComputedStyle(one).colorScheme)).toBe("dark");
});

test("a timeline's bar dragged to its right edge scrolls it, as a board's card does, and is dropped the days further it went", async ({ page, space }) => {
  const day = (by: number) => {
    const one = new Date();
    one.setDate(one.getDate() + by);
    return `${one.getFullYear()}-${String(one.getMonth() + 1).padStart(2, "0")}-${String(one.getDate()).padStart(2, "0")}`;
  };
  const root = "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n    due: { type: date, label: Due }\n---\n";
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: timeline\n```\n", "Page/db-tasks": root, "Page/db-tasks/Trip": `---\ntags: [db]\ndue: "${day(1)}"\n_database:\n  rank: a0\n---\n` }, "Page");
  const bar = page.getByTestId("swd-tl-bar").filter({ hasText: "Trip" });
  const scroller = page.getByTestId("swd-tl-box");
  const before = await scroller.evaluate((one) => one.scrollLeft);
  const from = await boxOf(bar);
  const edge = await boxOf(scroller);
  const [start, end] = [from.x + from.width / 2, edge.x + edge.width - 6];
  await page.mouse.move(start, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(end, from.y + from.height / 2, { steps: 8 });
  // Held at the edge: it scrolls on, the pointer still; let go once the pointer's way and the scroll come to past the 20th
  // day (a day as wide as the bar of one: waited for as it scrolls, not for a time, which let it go short on a fast runner)
  const days = async () => (end - start + (await scroller.evaluate((one) => one.scrollLeft)) - before) / from.width;
  await expect.poll(days).toBeGreaterThan(21);
  await page.mouse.up();
  await expect.poll(() => space.saved("Page/db-tasks/Trip")).not.toContain(`due: "${day(1)}"`);
  const saved = /due: "(\d{4}-\d{2}-\d{2})"/.exec((await space.saved("Page/db-tasks/Trip")) ?? "")![1]!;
  // Further than the pointer alone went (the edge is some 15 days from the bar on this window)
  expect(saved > day(20)).toBe(true);
});

test("a timeline's names folded to a strip by its corner's button, its rows as high, kept so as the page is opened again", async ({ page, space }) => {
  const root = "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n    due: { type: date, label: Due }\n---\n";
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: timeline\n```\n", "Page/db-tasks": root, "Page/db-tasks/Someday": "---\ntags: [db]\n_database:\n  rank: a0\n---\n" }, "Page");
  const name = page.getByTestId("swd-tl-name-text").filter({ hasText: "Someday" });
  await expect(name).toBeVisible();
  const before = (await boxOf(page.getByTestId("swd-tl-corner"))).width;
  const high = (await boxOf(page.getByTestId("swd-tl-row").first())).height;
  // (The row without a bar names its item only where the names are folded)
  await expect(page.getByTestId("swd-tl-hint-name")).toBeHidden();
  await page.getByTestId("swd-tl-fold").click();
  await expect(name).toBeHidden();
  expect((await boxOf(page.getByTestId("swd-tl-corner"))).width).toBeLessThan(before / 3);
  expect((await boxOf(page.getByTestId("swd-tl-row").first())).height).toBe(high);
  await expect(page.getByTestId("swd-tl-hint-name")).toBeVisible();
  await expect(page.getByTestId("swd-tl-hint")).toHaveText("Someday · No Due: press a day");
  // (No icon: its name's first three letters in the strip)
  await expect(page.getByTestId("swd-tl-name-initial")).toHaveText("Som");
  await page.reload();
  await expect(page.getByTestId("swd-tl-fold")).toHaveAttribute("aria-expanded", "false");
  await page.getByTestId("swd-tl-fold").click();
  await expect(name).toBeVisible();
});

test("a timeline grouped by Group by in ⋯: one axis, each group's head over its items' rows, folded by its head", async ({ page, space }) => {
  const day = (by: number) => {
    const one = new Date();
    one.setDate(one.getDate() + by);
    return `${one.getFullYear()}-${String(one.getMonth() + 1).padStart(2, "0")}-${String(one.getDate()).padStart(2, "0")}`;
  };
  const root = "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n    phase: { type: select, label: Phase, options: [Design, Build] }\n    due: { type: date, label: Due }\n---\n";
  const item = (phase: string, due: number, rank: string) => `---\ntags: [db]\nphase: ${phase}\ndue: "${day(due)}"\n_database:\n  rank: ${rank}\n---\n`;
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: timeline\n```\n", "Page/db-tasks": root, "Page/db-tasks/Sketch": item("Design", 1, "a0"), "Page/db-tasks/Code": item("Build", 3, "a1"), "Page/db-tasks/Review": item("Design", 2, "a2") }, "Page");
  await expect(page.getByTestId("swd-tl-bar")).toHaveCount(3);
  await page.getByTestId("swd-more").click();
  await choose(page, "Group");
  await choose(page, "Group by");
  await choose(page, "Phase");
  await expect.poll(() => space.saved("Page")).toContain("timeline.groupBy: phase");
  const rows = page.getByTestId("swd-tl-row").or(page.getByTestId("swd-tl-group"));
  await expect(rows.locator("[data-testid='swd-group-label'], [data-testid='swd-tl-name-text']")).toHaveText(["Design", "Sketch", "Review", "Build", "Code"]);
  await expect(page.getByTestId("swd-tl")).toHaveCount(1);
  // (Colored by it too: the bar and its name in the names' column)
  await page.getByTestId("swd-more").click();
  await choose(page, "Color by");
  await choose(page, "Phase");
  await expect(page.locator('[data-testid="swd-tl-row"][data-item] [data-testid="swd-tl-name"][data-swd-item-color="blue"]')).toHaveCount(1);
  await expect(page.locator('[data-testid="swd-tl-bar"][data-swd-item-color="blue"]')).toHaveCount(1);
  await page.locator('[data-testid="swd-tl-group"][data-group] [data-testid="swd-group-head"]').first().click();
  await expect(rows.locator("[data-testid='swd-group-label'], [data-testid='swd-tl-name-text']")).toHaveText(["Design", "Build", "Code"]);
});

test("Color by in ⋯ colors a view's items by a select's options, written into the block", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: list\n```\n", ...TASKS }, "Page");
  await page.getByTestId("swd-more").click();
  await choose(page, "Color by");
  await choose(page, "Status");
  await expect.poll(() => space.saved("Page")).toContain("list.colorBy: status");
  // (Todo the options' first, Done the second)
  await expect(page.getByTestId("swd-list-item").filter({ hasText: "Fix login" })).toHaveAttribute("data-swd-item-color", "gray");
  await expect(page.getByTestId("swd-list-item").filter({ hasText: "Write docs" })).toHaveAttribute("data-swd-item-color", "blue");
});

test("Group › Group by in ⋯ picks the board's property, written into the block", async ({ page, space }) => {
  const root = "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n    status: { type: select, label: Status, options: [Todo, Done] }\n    area: { type: select, label: Area, options: [Web, App] }\n---\n";
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: board\n```\n", ...TASKS, "Page/db-tasks": root }, "Page");
  await expect(page.getByTestId("swd-board-column")).toHaveCount(2);
  await page.getByTestId("swd-more").click();
  await choose(page, "Group");
  await choose(page, "Group by");
  await choose(page, "Area");
  await expect.poll(() => space.saved("Page")).toContain("board.groupBy: area");
  await expect(page.getByTestId("swd-board-column").first()).toHaveAttribute("aria-label", /^No Area/);
});

test("a board grouped by a checkbox: a card dragged ticks it; its columns ordered and hidden under Group in ⋯, the menu staying open", async ({ page, space }) => {
  const root = `---
tags: [db-root]
_database:
  id: tasks
  name: Tasks
  version: 1
  properties:
    status: { type: select, label: Status, options: [Todo, Done] }
    done: { type: checkbox, label: Done }
---
`;
  const fence = "`".repeat(3);
  const block = `# Page

${fence}silverware-database
id: tasks
view: board
board.groupBy: done
${fence}
`;
  await space.open({ Page: block, ...TASKS, "Page/db-tasks": root }, "Page");
  const columns = page.getByTestId("swd-board-column");
  await expect(columns.getByTestId("swd-board-title")).toHaveText([/^Checked/, /^Unchecked/]);
  await columns.nth(1).getByTestId("swd-board-card").first().dragTo(columns.nth(0));
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("done: true");
  // Group: Unchecked moved first by Alt+↑ on its grip, then Checked hidden by its eye, the menu open all along
  await page.getByTestId("swd-more").click();
  await choose(page, "Group");
  const rows = page.getByTestId("swd-group-row");
  await expect(rows.getByTestId("swd-group-row-label")).toHaveText(["Checked", "Unchecked"]);
  await rows.nth(1).getByTestId("swd-group-grip").focus();
  await page.keyboard.press("Alt+ArrowUp");
  await expect.poll(() => space.saved("Page")).toContain("board.groupOrder:");
  await expect(columns.getByTestId("swd-board-title")).toHaveText([/^Unchecked/, /^Checked/]);
  await expect(rows.getByTestId("swd-group-row-label")).toHaveText(["Unchecked", "Checked"]);
  await rows.nth(1).getByTestId("swd-group-eye").click();
  await expect.poll(() => space.saved("Page")).toContain("board.groupHidden:");
  await expect(columns).toHaveCount(1);
  await expect(rows.nth(1).getByTestId("swd-group-eye")).toHaveAttribute("aria-pressed", "false");
  // Back from Group by to Group
  await choose(page, "Group by");
  await page.getByTestId("swd-menu-back").click();
  await expect(page.getByTestId("swd-group-switch")).toBeVisible();
  await expect(page.locator(".cm-line", { hasText: "```silverware-database" })).toHaveCount(0);
});

test("a table grouped under Group by is one table, a part per group with its own header, its columns as wide in every group, folding moving none", async ({ page, space }) => {
  const long = "a much longer name than the other";
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", ...TASKS, [`Page/db-tasks/${long}`]: item("Done", "a2") }, "Page");
  await page.getByTestId("swd-more").click();
  await choose(page, "Group");
  await choose(page, "Group by");
  await choose(page, "Status");
  await expect.poll(() => space.saved("Page")).toContain("table.groupBy: status");
  await expect(page.getByTestId("swd-table")).toHaveCount(1);
  const groups = page.getByTestId("swd-table-group");
  await expect(groups).toHaveCount(2);
  await expect(groups.getByTestId("swd-group-label")).toHaveText(["Todo", "Done"]);
  await expect(groups.getByTestId("swd-table-headrow")).toHaveCount(2);
  // Each group's header cells where the other's are: one table's columns
  const lefts = (at: number) => groups.nth(at).locator("[data-testid='swd-table-headrow'] > th").evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().left)));
  // (Measured once every row is there: the long name widens its column)
  await expect(groups.nth(1).locator("tr[data-item]")).toHaveCount(2);
  expect(await lefts(0)).toEqual(await lefts(1));
  const before = await lefts(1);
  await groups.nth(1).getByTestId("swd-table-add").click();
  await expect.poll(() => space.saved("Page/db-tasks/Untitled")).toContain("status: Done");
  await expect(groups.nth(1).locator("tr[data-item]")).toHaveCount(3);
  // Folded: kept in the block, its rows unseen, no column moved (the long name still counts)
  await groups.nth(1).getByTestId("swd-group-head").click();
  await expect.poll(() => space.saved("Page")).toContain("table.folded:");
  await expect(groups.nth(1).getByTestId("swd-group-head")).toHaveAttribute("aria-expanded", "false");
  await expect(groups.nth(1).locator("tr[data-item]").first()).not.toBeVisible();
  expect(await lefts(0)).toEqual(before);
});

test("long text wraps: a table's cell at most its maximum width, a board's columns each as wide as the others", async ({ page, space }) => {
  const long = "a long note that goes on ".repeat(12) + "Pneumonoultramicroscopicsilicovolcanoconiosis".repeat(3);
  const root = "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n    status: { type: select, label: Status, options: [Todo, Done] }\n    notes: { type: text, label: Notes }\n    more: { type: text, label: More }\n---\n";
  // (Two long values: the table's width all taken by its columns, none left over to share out among them, which a table
  // does past a cell's max-width)
  const longItem = `---\ntags: [db]\nstatus: Todo\nnotes: ${long}\nmore: ${long}\n_database:\n  rank: a2\n---\n`;
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", ...TASKS, "Page/db-tasks": root, "Page/db-tasks/Long one": longItem }, "Page");
  const cell = page.locator('td[data-key="notes"]').filter({ hasText: "a long note" });
  await expect(cell).toBeVisible();
  // (Its content at most 24em, its padding beside it)
  const maximum = await cell.evaluate((td) => 24 * parseFloat(getComputedStyle(td).fontSize) + parseFloat(getComputedStyle(td).paddingLeft) + parseFloat(getComputedStyle(td).paddingRight) + 1);
  expect((await boxOf(cell)).width).toBeLessThanOrEqual(maximum);
  // Wrapped: several lines tall
  expect((await boxOf(cell)).height).toBeGreaterThan(3 * (await cell.evaluate((td) => parseFloat(getComputedStyle(td).lineHeight) || 20)));
  await pickView(page, "Board");
  await expect(page.getByTestId("swd-board-column")).toHaveCount(2);
  const widths = await page.getByTestId("swd-board-column").evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().width)));
  expect(new Set(widths).size).toBe(1);
});

test("an item's long name wraps on a card and in a list, never out of it", async ({ page, space }) => {
  const long = "Added 1794061029592asdasasdasdas asd as das dadas asd asdasdasdadasdasdasdasdasdasdasd";
  const pages = { ...TASKS, ["Page/db-tasks/" + long]: "---\ntags: [db]\nstatus: Todo\n_database:\n  rank: a2\n---\n" };
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: board\n```\n", ...pages }, "Page");
  const card = page.getByTestId("swd-board-card").filter({ hasText: "1794061029592" });
  await expect(card).toBeVisible();
  const inside = async (inner: import("@playwright/test").Locator, outer: import("@playwright/test").Locator) => {
    const [a, b] = [await boxOf(inner), await boxOf(outer)];
    return a.x >= b.x - 1 && a.x + a.width <= b.x + b.width + 1;
  };
  expect(await inside(card.getByTestId("swd-board-name"), card)).toBe(true);
  await pickView(page, "List");
  const line = page.getByTestId("swd-list-item").filter({ hasText: "1794061029592" });
  await expect(line).toBeVisible();
  expect(await inside(line.getByTestId("swd-list-name"), line)).toBe(true);
  // Beside its grip, on its line: not pushed under it
  const [grip, title] = [await boxOf(line.getByTestId("swd-row-grip")), await boxOf(line.getByTestId("swd-list-name"))];
  expect(title.y).toBeLessThan(grip.y + grip.height);
});

test("an item added is written as a page of the database and shown at once, and still once the index has it", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n${BLOCK}`, ...TASKS }, "Page");
  await page.locator(".test-add").click();
  await expect(page.locator(".test-item")).toHaveCount(3);
  // (SilverBullet tells of the page indexed before a query has it: the item stays shown through that, and once the index has it)
  const added = (await page.locator(".test-item").last().textContent())!;
  await waitForIndex(page, "db", `${space.folder}/Page/db-tasks/${added}`);
  await expect(page.locator(".test-item")).toHaveCount(3);
  expect(await space.saved(`Page/db-tasks/${added}`)).toBe("---\ntags: [db]\n_database:\n  rank: a2\n---\n");
});

test("the command New database makes its root page beside the page open and its block at the cursor", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\ntext\n" }, "Page");
  // (The page's text loaded first: loading it puts the cursor at its start)
  await expect.poll(() => editorText(page)).toBe("# Page\n\ntext\n");
  await caretAtEnd(page);
  await runCommand(page, "Silverware Database: New database");
  const field = page.locator(".sb-modal-box input").first();
  await field.fill("Ideas");
  await field.press("Enter");
  await expect(page.getByTestId("swd-place")).toHaveCount(1);
  await expect.poll(() => space.saved("Page/db-ideas")).toContain("  id: ideas\n  name: Ideas\n");
  expect(await editorText(page)).toBe("# Page\n\ntext\n\n```silverware-database\nid: ideas\n```\n");
  // A new database shows its first view, the table
  await expect(page.getByTestId("swd-view-picker")).toHaveAttribute("data-view", "table");
});

test("Convert selection to database makes a database of the tasks selected, its block under them, the tasks still selected", async ({ page, space }) => {
  const tasks = "- [ ] Call @ada [due: 2026-11-12]\n  - [ ] Prepare notes\n- [x] Send the offer #sales\n";
  await space.open({ Page: `# Page\n\n${tasks}\nAfter\n` }, "Page");
  await expect.poll(() => editorText(page)).toBe(`# Page\n\n${tasks}\nAfter\n`);
  type View = { state: { doc: { toString(): string }; selection: { main: { from: number; to: number } } }; dispatch(spec: unknown): void };
  await page.evaluate((selected) => {
    const editor = (window as unknown as { client: { editorView: View } }).client.editorView;
    const text = editor.state.doc.toString();
    const from = text.indexOf(selected);
    editor.dispatch({ selection: { anchor: from + 2, head: from + selected.length - 3 } });
  }, tasks);
  await runCommand(page, "Silverware Database: Convert selection to database");
  const field = page.locator(".sb-modal-box input").first();
  await field.fill("Calls");
  await field.press("Enter");
  await expect(page.getByTestId("swd-place")).toHaveCount(1);
  const block = "```silverware-database\nid: calls\nview: board\nboard.groupBy: status\n```\n";
  await expect.poll(() => editorText(page)).toBe(`# Page\n\n${tasks}\n${block}\nAfter\n`);
  await expect(page.getByTestId("swd-view-picker")).toHaveAttribute("data-view", "board");
  await expect.poll(() => space.saved("Page/db-calls/Send the offer")).toMatch(/^---\ntags: \[db, sales\]\nstatus: Done\n/);
  // (The task's text first in the item's, its attribute escaped: the page's own value is the frontmatter's)
  expect(await space.saved("Page/db-calls/Call")).toContain("Call @ada \\[due: 2026-11-12]\n\n- [ ] Prepare notes");
  // The tasks still selected: Delete takes them away, the block staying
  const selected = await page.evaluate(() => {
    const editor = (window as unknown as { client: { editorView: View } }).client.editorView;
    const { from, to } = editor.state.selection.main;
    return editor.state.doc.toString().slice(from, to);
  });
  expect(selected).toBe(tasks);
  await page.keyboard.press("Delete");
  await expect.poll(() => editorText(page)).toBe(`# Page\n\n\n${block}\nAfter\n`);
});

test("Copy as tasks in ⋯ puts the items shown on the clipboard as tasks", async ({ page, space }) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await space.open(
    {
      Page: "# Page\n\n```silverware-database\nid: tasks\n```\n",
      "Page/db-tasks": "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n    done: { type: checkbox, label: Done }\n    due: { type: date, label: Due }\n---\n",
      "Page/db-tasks/Call": "---\ntags: [db]\ndone: false\ndue: \"2026-11-12\"\n_database:\n  rank: a0\n---\n",
      "Page/db-tasks/Send": "---\ntags: [db]\ndone: true\n_database:\n  rank: a1\n---\n",
    },
    "Page",
  );
  await expect(page.getByTestId("swd-place")).toHaveCount(1);
  await page.getByTestId("swd-more").click();
  await page.locator("[data-testid='swd-popup'] [data-testid='swd-menu-item']", { hasText: "Copy as tasks" }).click();
  // (Read back as the system keeps it: Windows' line breaks CRLF)
  await expect.poll(async () => (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, "\n")).toBe('- [ ] Call [due: "2026-11-12"]\n- [x] Send\n');
});

test("a block in a list item is not written, said why, the page as it was", async ({ page, space }) => {
  const listed = "# Page\n\n- item\n  ```silverware-database\n  id: tasks\n  view: names\n  ```\n- next\n";
  await space.open({ Page: listed, ...TASKS }, "Page");
  await pickView(page, "Count");
  await expect(page.locator(".sb-notifications")).toContainText("indented");
  expect(await space.saved("Page")).toBe(listed);
});

// SilverBullet 3.0 renders blocks written alike on a page apart (its widget cache keys each occurrence on its own)
test("of two blocks written alike, the one a view is picked in is written", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n${BLOCK}\ntext between\n\n${BLOCK}`, ...TASKS }, "Page");
  await expect(page.getByTestId("swd-place")).toHaveCount(2);
  await pickView(page, "Count", page.getByTestId("swd-place").nth(1));
  await expect.poll(() => space.saved("Page")).toBe(`# Page\n\n${BLOCK}\ntext between\n\n\`\`\`silverware-database\nid: tasks\nview: count\n\`\`\`\n`);
});

test("of two blocks written alike far apart, a view picked in the second with the first out of the page: written into the second", async ({ page, space }) => {
  const far = Array.from({ length: 160 }, (_, i) => `Line ${i + 1} between.`).join("\n\n");
  await space.open({ Page: `# Page\n\n${BLOCK}\n${far}\n\n${BLOCK}\nEnd\n`, ...TASKS }, "Page");
  // (Scrolled to its end, and waited for it: the filler's first line gone from the page, its last shown)
  await page.evaluate(() => document.querySelector(".cm-scroller")!.scrollTo(0, 1e9));
  await expect(page.locator(".cm-line", { hasText: /^Line 1 between\.$/ })).toHaveCount(0);
  await expect(page.locator(".cm-line", { hasText: "Line 160 between." })).toBeVisible();
  // (The first block's place gone from the page: its text far above the view)
  await expect(page.getByTestId("swd-place")).toHaveCount(1);
  await pickView(page, "Count", page.getByTestId("swd-place").first());
  await expect.poll(() => space.saved("Page")).toBe(`# Page\n\n${BLOCK}\n${far}\n\n\`\`\`silverware-database\nid: tasks\nview: count\n\`\`\`\n\nEnd\n`);
});

test("a board out of view over a minute shows its cards as it is scrolled back, no frame of its body empty, and is drawn anew", async ({ page, space }) => {
  // (The page's clock the test's: the minute out of view passed by moving it on, never waited for; it runs as ever otherwise)
  await page.clock.install();
  const far = Array.from({ length: 160 }, (_, i) => `Line ${i + 1} below.`).join("\n\n");
  await space.open({ Page: `# Page\n\n\`\`\`silverware-database\nid: tasks\nview: board\n\`\`\`\n${far}\n\nEnd\n`, ...TASKS }, "Page");
  await expect(page.getByTestId("swd-board-card")).toHaveCount(2);
  const element = await page.getByTestId("swd-place").elementHandle();
  // Scrolled to the page's end: CodeMirror drops the block, SilverBullet takes the place's element out of the page
  await page.evaluate(() => document.querySelector(".cm-scroller")!.scrollTo(0, 1e9));
  await expect(page.locator(".cm-line", { hasText: "Line 160 below." })).toBeVisible();
  await expect(page.getByTestId("swd-place")).toHaveCount(0);
  // (SilverBullet's plugs started as the page opens, its index's (as it lints the page) and its editor's, up before the
  // clock is moved on, none booting: one booting would find its 5 s for it run out at once and end, its caller told,
  // client/plugos/sandboxes/worker_sandbox.ts `init`; a plug is up once its worker gave its manifest. SilverBullet's
  // internals as of 3.0.0, read here alone: where they change this test says so first)
  type Plugs = { client: { clientSystem: { system: { loadedPlugs: Map<string, { sandbox: { worker?: unknown; manifest?: unknown } }> } } } };
  const plugs = () =>
    page.evaluate(() => {
      const all = [...(window as unknown as Plugs).client.clientSystem.system.loadedPlugs.entries()];
      return { up: all.filter(([, { sandbox }]) => sandbox.worker && sandbox.manifest).map(([name]) => name).filter((name) => name === "index" || name === "editor").sort(), booting: all.filter(([, { sandbox }]) => sandbox.worker && !sandbox.manifest).length };
    });
  await expect.poll(plugs).toEqual({ up: ["editor", "index"], booting: 0 });
  // Seen out by a tidying (every 5 s), its place let go by the one more than a minute after: what it drew kept, inert
  await page.clock.fastForward(5_000);
  await expect.poll(plugs).toEqual({ up: ["editor", "index"], booting: 0 });
  await page.clock.fastForward(61_000);
  expect(await element!.evaluate((place) => ({ connected: place.isConnected, inert: !!place.querySelector("[data-testid='swd-place-body'][inert]"), cards: place.querySelectorAll("[data-testid='swd-board-card']").length }))).toEqual({ connected: false, inert: true, cards: 2 });
  // Each change of the page looked at as it is scrolled back: the place in the page never without its cards
  await page.evaluate(() => {
    const seen = window as unknown as { swEmptyBack: number };
    seen.swEmptyBack = 0;
    new MutationObserver(() => {
      const place = document.querySelector("[data-testid='swd-place']");
      if (place && !place.querySelector("[data-testid='swd-board-card']")) seen.swEmptyBack++;
    }).observe(document.body, { childList: true, subtree: true });
  });
  await page.evaluate(() => document.querySelector(".cm-scroller")!.scrollTo(0, 0));
  await expect(page.getByTestId("swd-place")).toHaveCount(1);
  expect(await page.getByTestId("swd-place").evaluate((place, kept) => place === kept, element)).toBe(true);
  // Drawn anew (its body live again), its cards there
  await expect(page.locator("[data-testid='swd-place-body']:not([inert])")).toHaveCount(1);
  await expect(page.getByTestId("swd-board-card")).toHaveCount(2);
  expect(await page.evaluate(() => (window as unknown as { swEmptyBack: number }).swEmptyBack)).toBe(0);
});

test("the settings turn a view off: saved in Library/Config, the picker without it at once", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n${BLOCK}`, ...TASKS }, "Page");
  await page.getByTestId("swd-view-picker").click();
  await expect(page.locator("[data-testid='swd-popup'] [data-testid='swd-menu-item']")).toHaveCount(7);
  await page.keyboard.press("Escape");
  await runCommand(page, "Silverware Database: Settings");
  await page.locator('[data-testid="swd-settings"] [data-swd-tab="views"]').click();
  await page.locator('[data-testid="swd-settings"] [data-swd-view="count"]').click();
  await page.getByTestId("swd-settings-save").click();
  await expect(page.getByTestId("swd-settings")).toHaveCount(0);
  // (In a block of its own: the Configuration Manager writes its block anew from what its schema shows)
  await expect.poll(() => space.config()).toContain('-- managed-by: silverware-database');
  expect(await space.config()).toContain('config.set("silverware.database.views.count.enabled", false)');
  await page.getByTestId("swd-view-picker").click();
  await expect(page.locator("[data-testid='swd-popup'] [data-testid='swd-menu-item']")).toHaveCount(6);
});

test("a sort written into the block draws the place anew with no frame of it empty (no blink)", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", ...TASKS }, "Page");
  await expect(page.locator("[data-testid='swd-table'] tbody tr[data-item]")).toHaveCount(2);
  // (Each frame looked at, from the press until the sort is shown: SilverBullet's element for the block's new text comes
  // before its place has drawn anything)
  await page.evaluate(() => {
    (window as unknown as { emptyFrames: number }).emptyFrames = 0;
    const look = () => {
      if (!document.querySelector("[data-testid='swd-table'] tbody tr[data-item]")) (window as unknown as { emptyFrames: number }).emptyFrames++;
      if (!document.querySelector("[data-testid='swd-table-sort-end']")?.textContent?.includes("↑")) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.getByTestId("swd-table-sort").first().click();
  await expect.poll(() => space.saved("Page")).toContain("table.sort");
  await expect(page.getByTestId("swd-table-sort-end").first()).toContainText("↑");
  expect(await page.evaluate(() => (window as unknown as { emptyFrames: number }).emptyFrames)).toBe(0);
});

test("a view picked for the first time draws the place anew with no frame of it empty (no blink)", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", ...TASKS }, "Page");
  await expect(page.locator("[data-testid='swd-table'] tbody tr[data-item]")).toHaveCount(2);
  // (Each frame looked at, from the press until the calendar is shown: SilverBullet's element for the block's new text
  // comes before its place has read anything, and the calendar has a setting of its own, read for the first time)
  await page.evaluate(() => {
    (window as unknown as { emptyFrames: number }).emptyFrames = 0;
    const look = () => {
      if (!document.querySelector("[data-testid='swd-place'] [data-testid='swd-place-bar']") || !document.querySelector("[data-testid='swd-place'] [data-testid='swd-place-body'] > *")) (window as unknown as { emptyFrames: number }).emptyFrames++;
      if (!document.querySelector('[data-testid="swd-view-picker"][data-view="calendar"]') || !document.querySelector("[data-testid='swd-place'] [data-testid='swd-place-body'] > *")) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await pickView(page, "Calendar");
  await expect.poll(() => space.saved("Page")).toContain("view: calendar");
  await expect(page.locator('[data-testid="swd-view-picker"][data-view="calendar"]')).toHaveCount(1);
  await expect(page.locator("[data-testid='swd-place'] [data-testid='swd-place-body'] > *").first()).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { emptyFrames: number }).emptyFrames)).toBe(0);
});

test("a value edited from the keys and left by them (Enter, a pick, Esc): the focus back on its cell, or its value in the peek, so Tab and Enter go on from there", async ({ page, space }) => {
  const rootPage = "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n    status: { type: select, label: Status, options: [Todo, Done] }\n    note: { type: text, label: Note }\n---\n";
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", ...TASKS, "Page/db-tasks": rootPage }, "Page");
  const cell = (key: string) => page.locator(`[data-testid="swd-table"] tbody tr:first-child td[data-key="${key}"]`);
  // A text by Enter: written, its cell focused, Enter editing it again, Esc leaving it so too
  await cell("note").focus();
  await page.keyboard.press("Enter");
  await expect(cell("note").locator("input")).toBeFocused();
  await page.keyboard.type("Typed");
  await page.keyboard.press("Enter");
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("note: Typed\n");
  await expect(cell("note")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(cell("note").locator("input")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(cell("note")).toBeFocused();
  // A select's option picked: its cell focused
  await cell("status").click();
  await cell("status").locator("select").selectOption("Done");
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("status: Done\n");
  await expect(cell("status")).toBeFocused();
  // In the peek: the value's button focused after Enter
  await page.locator("[data-testid='swd-table'] tbody tr:first-child [data-testid='swd-open']").click();
  const value = page.locator('[data-testid="swd-peek-row"][data-property="note"] [data-testid="swd-peek-value"]');
  await value.click();
  await page.keyboard.press("Control+a");
  await page.keyboard.type("Peeked");
  await page.keyboard.press("Enter");
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("note: Peeked\n");
  await expect(value).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("swd-peek")).toHaveCount(0);
});

test("the table edits a value in place, written into the item's page", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\n```\n", ...TASKS }, "Page");
  const cell = page.locator('[data-testid="swd-table"] tbody tr:first-child [data-key="status"]');
  await cell.click();
  await cell.locator("select").selectOption("Done");
  await expect(cell).toHaveText("Done");
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toBe("---\ntags: [db]\nstatus: Done\n_database:\n  rank: a0\n---\n");
});

test("the board moves a card to another column, its value written", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: board\n```\n", ...TASKS }, "Page");
  // (Todo and Done: no column of none, every item has a value)
  await expect(page.getByTestId("swd-board-column")).toHaveCount(2);
  // Dragged by the mouse below the Done column's last card
  const card = await boxOf(page.locator('[data-testid="swd-board-column"][data-value="Todo"] [data-testid="swd-board-card"]'));
  const last = await boxOf(page.locator('[data-testid="swd-board-column"][data-value="Done"] [data-testid="swd-board-card"]').last());
  await page.mouse.move(card.x + 20, card.y + 10);
  await page.mouse.down();
  await page.mouse.move(last.x + 20, last.y + last.height - 2, { steps: 10 });
  await page.mouse.move(last.x + 22, last.y + last.height - 1, { steps: 2 });
  await page.mouse.up();
  await expect(page.locator('[data-testid="swd-board-column"][data-value="Done"] [data-testid="swd-board-name"]')).toHaveText(["Write docs", "Fix login"]);
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("status: Done\n");
});

test("a card dragged while an item is added elsewhere: the board drawn as the drag started until the drop, the card the same node, the item shown after", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: board\n```\n", ...TASKS }, "Page");
  await expect(page.getByTestId("swd-board-card")).toHaveCount(2);
  const dragged = page.locator('[data-testid="swd-board-column"][data-value="Todo"] [data-testid="swd-board-card"]');
  await dragged.evaluate((one) => one.setAttribute("data-test-dragged", ""));
  const card = await boxOf(dragged);
  const done = await boxOf(page.locator('[data-testid="swd-board-column"][data-value="Done"]'));
  await page.mouse.move(card.x + 20, card.y + 10);
  await page.mouse.down();
  await page.mouse.move(card.x + 40, card.y + 30, { steps: 5 });
  await expect(page.locator("[data-testid='swd-board-card'][data-swd-dragging]")).toHaveCount(1);
  // Added elsewhere meanwhile: the place told (its count), the board not drawn anew under the drag
  await writtenElsewhere(page, `${space.folder}/Page/db-tasks/Plan`, item("Todo", "a2"));
  await expect(page.getByTestId("swd-place-count")).toHaveText("3");
  await expect(page.getByTestId("swd-board-card")).toHaveCount(2);
  await expect(page.locator("[data-test-dragged]")).toHaveCount(1);
  await page.mouse.move(done.x + done.width / 2, done.y + done.height - 4, { steps: 10 });
  await page.mouse.move(done.x + done.width / 2 + 2, done.y + done.height - 3, { steps: 2 });
  await page.mouse.up();
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("status: Done\n");
  await expect(page.locator('[data-testid="swd-board-column"][data-value="Done"] [data-testid="swd-board-name"]')).toHaveText(["Write docs", "Fix login"]);
  await expect(page.locator('[data-testid="swd-board-column"][data-value="Todo"] [data-testid="swd-board-name"]')).toHaveText(["Plan"]);
  await expect(page.locator("[data-testid='swd-board-card'][data-swd-dragging]")).toHaveCount(0);
});

test("the Properties dialog adds a property and changes a type in its draft, both written by Save", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\n```\n", ...TASKS }, "Page");
  await page.getByTestId("swd-more").click();
  await choose(page, "Properties");
  await page.getByTestId("swd-property-new-label").fill("Estimate");
  await page.getByTestId("swd-property-new-type").selectOption("number");
  await page.getByTestId("swd-property-add").click();
  await page.locator('[data-property="status"] [data-testid="swd-prop-head"]').click();
  await page.locator('[data-property="status"] [data-testid="swd-property-type"]').selectOption("text");
  await expect(page.locator('[data-property="status"] [data-testid="swd-prop-mark"]')).toHaveText("Changed");
  // Nothing written until Save
  expect(await space.saved("Page/db-tasks")).toContain("status: { type: select");
  expect(await space.saved("Page/db-tasks")).not.toContain("estimate:");
  // (Every value reads as text: the schema alone, written at once, the dialog closed)
  await page.getByTestId("swd-properties-save").click();
  await expect(page.getByTestId("swd-properties")).toHaveCount(0);
  await expect.poll(() => space.saved("Page/db-tasks")).toContain("status: { type: text");
  expect(await space.saved("Page/db-tasks")).toContain("    estimate: { type: number, label: Estimate }\n");
});

test("a time, a date and time and a link: edited in their own fields, written and read back through the index; a link opened by a press", async ({ page, space }) => {
  const rootPage = "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n    status: { type: select, label: Status, options: [Todo, Done] }\n    at: { type: time, label: At }\n    when: { type: datetime, label: When }\n    web: { type: url, label: Web }\n---\n";
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", ...TASKS, "Page/db-tasks": rootPage }, "Page");
  const row = page.locator("[data-testid='swd-table'] tbody tr", { hasText: "Fix login" });
  const cell = (key: string) => row.locator(`td[data-key="${key}"]`);
  // A time (set whole, as the browser's picker sets one: written at once, no Enter; one typed waits for Enter or the field
  // left, views/editors.test.ts)
  await cell("at").click();
  await expect(cell("at").locator("input")).toHaveAttribute("type", "time");
  await cell("at").locator("input").fill("14:30");
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toMatch(/at: "?14:30"?/);
  await expect(cell("at")).toHaveText("14:30");
  await expect(cell("at")).not.toHaveAttribute("aria-invalid");
  // A date and time
  await cell("when").click();
  await expect(cell("when").locator("input")).toHaveAttribute("type", "datetime-local");
  await cell("when").locator("input").fill("2026-11-08T14:30");
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toMatch(/when: "?2026-11-08T14:30"?/);
  await expect(cell("when")).toHaveText("2026-11-08 14:30");
  await expect(cell("when")).not.toHaveAttribute("aria-invalid");
  // A link: its address, then a text of its own
  await cell("web").click();
  // (Typed without its scheme: kept as a web address; its panel laid over the page from the body)
  const linkEditor = page.locator("[data-testid='swd-editor-link'][data-swd-floated]");
  await linkEditor.getByTestId("swd-link-address").fill("example.com/docs/");
  await linkEditor.getByTestId("swd-link-address").press("Enter");
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toMatch(/web: "?https:\/\/example\.com\/docs\/"?/);
  await expect(cell("web").locator("a[data-testid='swd-link']")).toHaveText("example.com/docs");
  await expect(cell("web").getByTestId("swd-link-rest")).toHaveText("/docs");
  // Pressed: opened in a tab of its own, the block's markdown not shown, no editor opened
  const opened = page.waitForEvent("popup");
  await cell("web").locator("a[data-testid='swd-link']").click();
  expect((await opened).url()).toBe("https://example.com/docs/");
  await expect(page.locator(".cm-line", { hasText: "```silverware-database" })).toHaveCount(0);
  await expect(linkEditor).toHaveCount(0);
  // Its text, pressed beside the link
  const box = await boxOf(cell("web"));
  await page.mouse.click(box.x + box.width - 4, box.y + box.height / 2);
  await linkEditor.getByTestId("swd-link-text").fill("Docs");
  await linkEditor.getByTestId("swd-link-text").press("Enter");
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("[Docs](https://example.com/docs/)");
  await expect(cell("web").locator("a[data-testid='swd-link']")).toHaveText("Docs");
  // A select in the peek: its list open at once
  await row.getByTestId("swd-table-name").hover();
  await row.getByTestId("swd-open").click();
  await page.locator('[data-testid="swd-peek"] [data-testid="swd-peek-value"][data-key="status"]').click();
  const select = page.locator('[data-testid="swd-peek"] [data-testid="swd-peek-value"][data-key="status"] select');
  await expect(select).toBeFocused();
  expect(await select.evaluate((one) => one.matches(":open"))).toBe(true);
  // The link in the peek: its pencil edits it, on the link's line
  const web = page.locator('[data-testid="swd-peek"] [data-testid="swd-peek-value"][data-key="web"]');
  await expect(web.locator("a[data-testid='swd-link']")).toHaveText("Docs");
  const [link, pencil] = [await boxOf(web.locator("a[data-testid='swd-link']")), await boxOf(web.getByTestId("swd-peek-edit"))];
  expect(Math.abs(link.y + link.height / 2 - (pencil.y + pencil.height / 2))).toBeLessThan(6);
  await web.getByTestId("swd-peek-edit").click();
  await expect(web.getByTestId("swd-link-text")).toHaveValue("Docs");
  await expect(web.getByTestId("swd-link-address")).toHaveValue("https://example.com/docs/");
  // A value typed, then a press in the content: written as its field is left, shown at once, the content's field keeping
  // the focus (typed by its keys: a time set whole, as the picker sets one, is written at once, before the press)
  const at = page.locator('[data-testid="swd-peek"] [data-testid="swd-peek-value"][data-key="at"]');
  await at.click();
  await at.locator("input").pressSequentially("0915AM");
  await expect(at.locator("input")).toHaveValue("09:15");
  const body = page.locator("[data-testid='swd-peek'] [data-testid='swd-peek-body']");
  await body.click();
  await expect(at).toHaveText("09:15");
  await expect(body).toBeFocused();
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toMatch(/at: "?09:15"?/);
});

test("a reference: pages picked, kept as wiki links, opened by a press, renamed with their page by SilverBullet", async ({ page, space }) => {
  const rootPage = "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n    status: { type: select, label: Status, options: [Todo, Done] }\n    refs: { type: reference, label: Refs }\n---\n";
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", ...TASKS, "Page/db-tasks": rootPage, "Refs target one": "# One\n", "Refs target two": "# Two\n" }, "Page");
  const target = `${space.folder}/Refs target one`;
  const cell = page.locator("[data-testid='swd-table'] tbody tr", { hasText: "Fix login" }).locator('td[data-key="refs"]');
  await cell.click();
  // Found by words of its name, ticked by Enter, saved by Enter again (its panel laid over the page from the body)
  const editor = page.locator("[data-testid='swd-editor-documents'][data-swd-floated]");
  const search = editor.getByTestId("swd-editor-search");
  // A page's folder pressed: its path in the search, its page not ticked, the editor still open
  await search.fill(`${space.folder} target two`);
  await editor.getByTestId("swd-editor-choice").first().locator("button[data-testid='swd-editor-document-folder']").click();
  await expect(search).toHaveValue(`${space.folder}/`);
  await expect(search).toBeFocused();
  await expect(editor.locator("input[type=checkbox]:checked")).toHaveCount(0);
  await expect(editor.locator(`[data-testid="swd-editor-choice"][title="${space.folder}/Refs target one"]`)).toBeVisible();
  await search.fill(`${space.folder} target one`);
  // (Each document its name, its folder under it)
  await expect(editor.getByTestId("swd-editor-choice").first()).toHaveAttribute("title", target);
  await expect(editor.getByTestId("swd-editor-choice").first().getByTestId("swd-editor-document-folder")).toHaveText(space.folder);
  await search.press("Enter");
  await search.press("Enter");
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain(`refs: ["[[${target}]]"]`);
  await expect(cell.locator("a[data-testid='swd-reference']")).toHaveText(target);
  // In the peek its editor is in the value's row, its search in view (a panel over the properties' box was cut by its edge)
  await page.locator("[data-testid='swd-table'] tbody tr", { hasText: "Fix login" }).getByTestId("swd-table-name").hover();
  await page.locator("[data-testid='swd-table'] tbody tr", { hasText: "Fix login" }).getByTestId("swd-open").click();
  const peekRefs = page.locator('[data-testid="swd-peek"] [data-testid="swd-peek-value"][data-key="refs"]');
  await peekRefs.click({ position: { x: 4, y: 4 } });
  await expect(peekRefs.getByTestId("swd-editor-documents")).toHaveCSS("position", "static");
  await expect(peekRefs.getByTestId("swd-editor-search")).toBeInViewport({ ratio: 1 });
  await peekRefs.getByTestId("swd-editor-search").press("Escape");
  await page.getByTestId("swd-peek-close").click();
  // Its page renamed in SilverBullet: the link in the item's page renamed with it
  type Client = { clientSystem: { localSyscall(name: string, args: unknown[]): Promise<unknown> } };
  await waitForIndex(page, "link", target);
  await page.evaluate(
    ([from, to]) => (window as unknown as { client: Client }).client.clientSystem.localSyscall("system.invokeFunction", ["index.renamePageCommand", { oldPage: from, page: to }]),
    [target, `${space.folder}/Refs target renamed`],
  );
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain(`refs: ["[[${space.folder}/Refs target renamed]]"]`);
  // Pressed: its page opened
  await expect(cell.locator("a[data-testid='swd-reference']")).toHaveText(`${space.folder}/Refs target renamed`);
  await cell.locator("a[data-testid='swd-reference']").click();
  await expect(page).toHaveURL(/Refs%20target%20renamed$|Refs target renamed$/);
});

test("a property's key changed in Properties follows into its views' blocks on every page, said in the review, its items with it", async ({ page, space }) => {
  const other = "# Other\n\n```silverware-database\nid: tasks\nview: list\nlist.colorBy: status\nlist.filter: {\"status\":\"Todo\"}\n```\n";
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: board\nboard.groupBy: status\n```\n", "Page/Other": other, ...TASKS }, "Page");
  // (Its items and pages in the index first: a change written over items the index had not all yet is refused, as
  // changed since it was planned)
  for (const name of ["Fix login", "Write docs"]) await waitForIndex(page, "db", `${space.folder}/Page/db-tasks/${name}`);
  await waitForIndex(page, "page", `${space.folder}/Page/Other`);
  await page.getByTestId("swd-more").click();
  await choose(page, "Properties");
  await page.locator('[data-property="status"] [data-testid="swd-prop-head"]').click();
  await page.locator('[data-property="status"] [data-testid="swd-prop-advanced-summary"]').click();
  await page.locator('[data-property="status"] [data-testid="swd-property-key"]').fill("stav");
  await page.locator('[data-property="status"] [data-testid="swd-property-key"]').press("Enter");
  await page.getByTestId("swd-properties-save").click();
  const review = page.getByTestId("swd-property-review");
  await expect(review).toContainText("Updates the views of it on 2 pages");
  await expect(review).toContainText("keep this window open until it is done");
  await page.getByTestId("swd-property-apply").click();
  await expect.poll(() => space.saved("Page")).toContain("board.groupBy: stav");
  await expect.poll(() => space.saved("Page/Other")).toContain('list.filter: {"stav":"Todo"}');
  expect(await space.saved("Page/Other")).toContain("list.colorBy: stav");
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("stav: Todo");
});

test("a property's icon picked in Properties: kept in the root page, before its name in a table's header and in the peek", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", ...TASKS }, "Page");
  await page.getByTestId("swd-more").click();
  await choose(page, "Properties");
  await page.locator('[data-property="status"] [data-testid="swd-prop-head"]').click();
  await page.locator('[data-property="status"] [data-testid="swd-property-icon"]').click();
  // Silverware Icons' picker: its Emoji tab
  await page.locator('[data-testid="swd-pop"] [role="tab"][data-swi-set="emoji"]').click();
  await page.locator("[data-testid='swd-pop'] [data-testid='swi-field']").fill("rocket");
  await page.locator("[data-testid='swd-pop'] [data-testid='swi-item']", { hasText: "🚀" }).first().click();
  await expect(page.locator('[data-property="status"] [data-testid="swd-prop-head"] [data-testid="swd-prop-own-icon"]')).toHaveText("🚀");
  await expect(page.locator('[data-property="status"] [data-testid="swd-property-icon"]')).toBeFocused();
  // Esc in the picker closes it alone, the dialog staying
  await page.locator('[data-property="status"] [data-testid="swd-property-icon"]').click();
  await expect(page.getByTestId("swd-pop")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("swd-pop")).toHaveCount(0);
  await expect(page.getByTestId("swd-properties")).toBeVisible();
  await page.getByTestId("swd-properties-save").click();
  await expect.poll(() => space.saved("Page/db-tasks")).toContain('icon: "🚀"');
  await expect(page.locator("[data-testid='swd-table'] th [data-testid='swd-table-head-icon']")).toHaveText("🚀");
  await page.locator("[data-testid='swd-table'] [data-testid='swd-open']").first().click();
  await expect(page.locator('[data-testid="swd-peek-row"][data-property="status"] [data-testid="swd-prop-own-icon"]')).toHaveText("🚀");
});

test("Name in views in Properties: kept in the root page, a list's rows showing Status: Todo", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: list\n```\n", ...TASKS }, "Page");
  await page.getByTestId("swd-more").click();
  await choose(page, "Properties");
  await page.locator('[data-property="status"] [data-testid="swd-prop-head"]').click();
  await page.locator('[data-property="status"] [data-testid="swd-property-show-name"] input').click();
  await page.getByTestId("swd-properties-save").click();
  await expect.poll(() => space.saved("Page/db-tasks")).toContain("showName: true");
  await expect(page.getByTestId("swd-list-item").filter({ hasText: "Fix login" }).getByTestId("swd-field-name")).toHaveText("Status: ");
  await expect(page.getByTestId("swd-list-item").filter({ hasText: "Fix login" })).toContainText("Status: Todo");
});

test("a property removed in Properties: no question, marked until Save, its switch taking its values off the items too, shown first", async ({ page, space }) => {
  const rootPage = "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n    status: { type: select, label: Status, options: [Todo, Done] }\n    note: { type: text, label: Note }\n---\n";
  const itemPage = "---\ntags: [db]\nstatus: Todo\nnote: keep me\n_database:\n  rank: a0\n---\n";
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", "Page/db-tasks": rootPage, "Page/db-tasks/Fix login": itemPage }, "Page");
  await page.getByTestId("swd-more").click();
  await choose(page, "Properties");
  await page.locator('[data-property="note"] [data-testid="swd-prop-head"]').click();
  await page.locator('[data-property="note"] [data-testid="swd-property-remove"]').click();
  // No dialog of the browser's or SilverBullet's asked: marked, its switch off
  await expect(page.locator('[data-property="note"] [data-testid="swd-prop-mark"]')).toHaveText("Removed");
  const values = page.locator('[data-property="note"] [data-testid="swd-property-values-off"] input[role="switch"]');
  await expect(values).not.toBeChecked();
  await page.locator('[data-property="note"] [data-testid="swd-property-values-off"] [data-testid="swd-settings-switch"]').click();
  await page.getByTestId("swd-properties-save").click();
  await expect(page.getByTestId("swd-property-review")).toContainText("Save the properties: one item changes");
  await page.getByTestId("swd-property-apply").click();
  await expect.poll(() => space.saved("Page/db-tasks")).not.toContain("note:");
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).not.toContain("note:");
});

test("values outside the database, on their screen in Properties: one added back as a property, another taken off the pages", async ({ page, space }) => {
  const itemPage = "---\ntags: [db]\nstatus: Todo\npoints: 5\nlegacy: old text\n_tool: kept\n_database:\n  rank: a0\n---\n";
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", ...TASKS, "Page/db-tasks/Fix login": itemPage }, "Page");
  await page.getByTestId("swd-more").click();
  await choose(page, "Properties");
  await page.getByTestId("swd-property-loose-open").click();
  const rows = page.getByTestId("swd-loose-row");
  await expect(rows).toHaveCount(2);
  await expect(page.locator('[data-testid="swd-loose-row"][data-key="points"] [data-testid="swd-loose-type"]')).toHaveValue("number");
  // Added: a property of that key in the draft, gone from the screen
  await page.locator('[data-testid="swd-loose-row"][data-key="points"] [data-testid="swd-loose-add"]').click();
  await expect(rows).toHaveCount(1);
  // Taken off the pages, shown first
  await page.locator('[data-testid="swd-loose-row"][data-key="legacy"] [data-testid="swd-loose-remove"]').click();
  await expect(page.getByTestId("swd-property-review")).toContainText('Take "legacy" off the items: one item changes');
  await page.getByTestId("swd-property-apply").click();
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).not.toContain("legacy:");
  expect(await space.saved("Page/db-tasks/Fix login")).toContain("_tool: kept");
  await expect(page.getByTestId("swd-loose-none")).toBeVisible();
  // Saved: the property of that key, its value in the table
  await page.getByTestId("swd-loose-back").click();
  await page.getByTestId("swd-properties-save").click();
  await expect.poll(() => space.saved("Page/db-tasks")).toContain("points: { type: number, label: Points }");
  await expect(page.locator('[data-testid="swd-table"] td[data-key="points"]').first()).toHaveText("5");
});

test("system properties added in Properties show the pages' dates, the order by hand, the page, its tags and its tasks done, written into no item's page", async ({ page, space }) => {
  // (Write docs with tasks in its page: two of three done)
  const tasks = ["- [x] outline", "- [x] draft", "- [ ] review", ""].join(String.fromCharCode(10));
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", ...TASKS, "Page/db-tasks/Write docs": TASKS["Page/db-tasks/Write docs"] + tasks }, "Page");
  await page.getByTestId("swd-more").click();
  await choose(page, "Properties");
  for (const kind of ["createdAt", "modifiedAt", "order", "page", "tags", "taskProgress"]) {
    await page.getByTestId("swd-property-new-type").selectOption(`system:${kind}`);
    await page.getByTestId("swd-property-add").click();
    await expect(page.locator(`[data-testid="swd-property-new-type"] option[value="system:${kind}"]`)).toBeDisabled();
  }
  await page.getByTestId("swd-properties-save").click();
  await expect.poll(() => space.saved("Page/db-tasks")).toContain("system: taskProgress");
  const row = page.locator("[data-testid='swd-table'] tbody tr", { hasText: "Write docs" });
  await expect(row.locator('[data-key="order"]')).toHaveText("2");
  await expect(row.locator('[data-key="task_progress"]')).toHaveText("67%");
  await expect(row.locator('[data-key="task_progress"] [data-testid="swd-progress"]')).toBeVisible();
  await expect(page.locator("[data-testid='swd-table'] tbody tr", { hasText: "Fix login" }).locator('[data-key="task_progress"]')).toHaveText("");
  // (The test's pages in a folder of their own: the page's path ends so)
  expect(await row.locator('[data-key="page"]').textContent()).toMatch(new RegExp("/Page/db-tasks/Write docs$"));
  await expect(row.locator('[data-key="created_at"]')).toHaveText(/^\d{4}-\d\d-\d\d \d\d:\d\d$/);
  await expect(row.locator('[data-key="modified_at"]')).toHaveText(/^\d{4}-\d\d-\d\d \d\d:\d\d$/);
  // Read only: a click opens no editor
  await row.locator('[data-key="order"]').click();
  await expect(row.locator('[data-key="order"] input')).toHaveCount(0);
  // An item's value changed: none of them written into its page
  await row.locator('[data-key="status"]').click();
  await row.locator('[data-key="status"] select').selectOption("Todo");
  await expect.poll(() => space.saved("Page/db-tasks/Write docs")).toContain("status: Todo");
  expect(await space.saved("Page/db-tasks/Write docs")).not.toMatch(/created_at|modified_at|page_tags|^order:|^page:|task_progress/m);
  // The last task ticked by hand in the item's own page: the database shows it all done once back
  const itemPage = (await row.locator('[data-key="page"]').textContent())!;
  await page.goto(`${new URL(page.url()).origin}/${itemPage.split("/").map(encodeURIComponent).join("/")}`);
  await page.locator(".cm-line", { hasText: "review" }).locator("input[type=checkbox]").click();
  await expect.poll(() => space.saved("Page/db-tasks/Write docs")).toContain("- [x] review");
  await page.goBack();
  await expect(page.locator("[data-testid='swd-table'] tbody tr", { hasText: "Write docs" }).locator('[data-key="task_progress"]')).toHaveText("100%");
});

test("the peek is 600px wide by default, its left edge dragged setting its width in Library/Config, for every database", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: list\n```\n", ...TASKS }, "Page");
  await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).click();
  const peek = page.getByTestId("swd-peek");
  await expect(peek).toBeVisible();
  const before = await boxOf(peek);
  // (600px, or the editor's area where it has less room)
  const area = await boxOf(page.locator("#sb-editor"));
  expect(Math.round(before.width)).toBe(Math.round(Math.min(600, area.width)));
  const edge = { x: before.x + 2, y: before.y + 200 };
  await page.mouse.move(edge.x, edge.y);
  await page.mouse.down();
  await page.mouse.move(edge.x + 80, edge.y, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => Math.round((await peek.boundingBox())!.width)).toBe(Math.round(before.width) - 80);
  await expect.poll(() => space.config()).toContain(`"silverware.database.modules.peek.width"`);
  // Still open, the item still shown
  await expect(page.getByTestId("swd-peek-name")).toHaveValue("Fix login");
});

test("the peek's text looks as the page's in the editor, though it hangs outside it", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: list\n```\n", ...TASKS }, "Page");
  await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).click();
  await expect(page.getByTestId("swd-peek")).toBeVisible();
  const look = (selector: string) => page.locator(selector).first().evaluate((one) => ["fontFamily", "fontSize", "lineHeight"].map((key) => getComputedStyle(one)[key as "fontFamily"]));
  expect(await look("[data-testid='swd-peek']")).toEqual(await look(".cm-content"));
  // Its body's field too
  expect((await look("[data-testid='swd-peek-body']"))[0]).toBe((await look(".cm-content"))[0]);
});

test("an item's icon picked in the peek, an icon of Silverware Icons then an emoji, its color from the palette: kept in its page, shown by its name in the views", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: board\n```\n", ...TASKS }, "Page");
  await page.getByTestId("swd-board-name").filter({ hasText: "Fix login" }).click();
  await expect(page.getByTestId("swd-peek")).toBeVisible();
  // Silverware Icons' picker: Lucide's icons first, drawn in the text's color on the card and in the peek
  await page.getByTestId("swd-peek-icon").click();
  await page.locator('[data-testid="swd-pop"] [role="tab"][data-swi-set="lucide"]').click();
  await page.locator("[data-testid='swd-pop'] [data-testid='swi-field']").fill("rocket");
  await page.locator('[data-testid="swd-pop"] [data-testid="swi-item"][data-swi-value="lucide:rocket"]').click();
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("lucide:rocket");
  await expect(page.locator("[data-testid='swd-peek-icon'] [data-testid='swd-item-icon'] svg")).toBeVisible();
  await expect(page.getByTestId("swd-board-card").filter({ hasText: "Fix login" }).locator("[data-testid='swd-item-icon'] svg")).toBeVisible();
  // Then an emoji, its set's data loaded from the file beside Silverware Icons' bundle, found by its name
  await page.getByTestId("swd-peek-icon").click();
  await page.locator('[data-testid="swd-pop"] [role="tab"][data-swi-set="emoji"]').click();
  await page.locator("[data-testid='swd-pop'] [data-testid='swi-field']").fill("rocket");
  await page.locator("[data-testid='swd-pop'] [data-testid='swi-item']", { hasText: "🚀" }).first().click();
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain('icon: "🚀"');
  await expect(page.locator("[data-testid='swd-peek-icon'] [data-testid='swd-item-icon']")).toHaveText("🚀");
  await expect(page.getByTestId("swd-peek-icon")).toBeFocused();
  await page.getByTestId("swd-peek-color").click();
  await page.locator('[data-testid="swd-peek-pop-color"][aria-label="Green"]').click();
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("color: green");
  // (The colors' choice gone first: open, Esc would close it, not the peek)
  await expect(page.getByTestId("swd-peek-pop-color")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("swd-peek")).toHaveCount(0);
  const card = page.getByTestId("swd-board-card").filter({ hasText: "Fix login" });
  await expect(card.getByTestId("swd-item-icon")).toHaveText("🚀");
  await expect(card).toHaveAttribute("data-swd-item-color", "green");
});

test("an item's icon of a set drawn in a database below the fold, scrolled to after the page is loaded anew", async ({ page, space }) => {
  // (The user's bug, 2026-12-10: the icon's room left empty, its markup made while its set loaded and put in after)
  const text = Array.from({ length: 120 }, (_, n) => `Line ${n + 1} of text above the database.`).join("\n\n");
  const iconed = "---\ntags: [db]\nstatus: Done\n_database:\n  rank: a1\n  icon: lucide:rocket\n---\n";
  await space.open({ Page: `# Page\n\n${text}\n\n\`\`\`silverware-database\nid: tasks\nview: board\n\`\`\`\n`, ...TASKS, "Page/db-tasks/Write docs": iconed }, "Page");
  const icon = page.getByTestId("swd-board-card").filter({ hasText: "Write docs" }).locator("[data-testid='swd-item-icon'] svg");
  // (Its widget drawn once, so SilverBullet draws it as the page loads again, out of the page until it is scrolled to)
  await scrollPage(page, "end");
  await expect(icon).toBeVisible();
  await scrollPage(page, "start");
  // Loaded again as a browser's reload loads it, the icon's set loaded meanwhile; the user scrolls some seconds after
  // it is in: the page's clock moved on by them (Playwright's clock, no wait of the test's own)
  await page.clock.install();
  const set = page.waitForResponse(/silverware-icons-lucide\.js/);
  await page.reload();
  await loaded(page);
  const url = (await set).url();
  await page.evaluate(async (from) => void (await import(from)), url);
  await page.clock.fastForward(5_000);
  await scrollPage(page, "end");
  await expect(page.getByTestId("swd-board-card").filter({ hasText: "Write docs" })).toBeVisible();
  await expect(icon).toBeVisible();
});

test("the peek shows an item beside the page, its content written as it is left, no key reaching the page", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: list\n```\n", ...TASKS }, "Page");
  await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).click();
  await expect(page.getByTestId("swd-peek")).toBeVisible();
  await expect(page.getByTestId("swd-peek-name")).toHaveValue("Fix login");
  const body = page.getByTestId("swd-peek-body");
  await expect.poll(() => fieldReady(body)).toBe(true);
  await body.click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText("Steps to fix\n");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("swd-peek")).toHaveCount(0);
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("Steps to fix\n");
  expect(await space.saved("Page")).toBe("# Page\n\n```silverware-database\nid: tasks\nview: list\n```\n");
});

test("in the peek's editor a file's link has its icon and menu as in the page, a link pressed is followed (the peek closed), an escape shows its character alone", async ({ page, space }) => {
  const content = `${item("Todo", "a0")}\nSee [[${space.folder}/photo.png]] about \\[estimate: 5]\n\nThen [[${space.folder}/Page/db-tasks/Write docs|the docs]]\n`;
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: list\n```\n", ...TASKS, "Page/db-tasks/Fix login": content }, "Page");
  const body = page.locator("[data-testid='swd-peek'] [data-testid='swd-peek-body']");
  // (Silverware Editor loads its CodeMirror when the browser is idle: waited for, so the peek's field is CodeMirror's)
  await editorLoaded(page);
  await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).click();
  await expect(body.locator(".cm-content")).toBeVisible();
  await expect.poll(() => fieldReady(body)).toBe(true);
  // The file's link: Silverware Assets' icon before it, its menu by the arrow after it as in the page; the escape's
  // backslash hidden
  await expect(body.getByTestId("swa-link-icon")).toHaveCount(1);
  const icon = body.getByTestId("swa-link-marker");
  await expect(icon).toHaveCount(1);
  await expect(body.locator(".cm-line", { hasText: "estimate" })).toContainText("about [estimate: 5]");
  await icon.click();
  await expect(page.getByTestId("swa-popup")).toBeVisible();
  await expect(page.locator("[data-testid='swa-popup'] [data-testid='swa-segment']")).not.toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("swa-popup")).toHaveCount(0);
  // What the arrow's menu chooses written into the field: the link an embed shown as a card (the arrow drawn after the
  // link's markdown, which its edit finds before it)
  await icon.click();
  await page.locator('[data-testid="swa-popup"] [data-testid="swa-segment"][aria-label^="Card"]').click();
  await expect.poll(() => fieldText(body)).toContain(`See ![[${space.folder}/photo.png|||{ view: card }]] about`);
  // A page's link pressed: followed, the peek closed first
  await body.getByTestId("swe-wiki-link").filter({ hasText: "the docs" }).click();
  await expect(page.getByTestId("swd-peek")).toHaveCount(0);
  await expect(page).toHaveURL(/Write%20docs$|Write docs$/);
});

test("in the peek's editor a URL of its own is drawn as a link, a press opening it in a tab", async ({ page, space }) => {
  // (The web answered from memory: no network)
  await page.context().route("https://example.com/**", (route) => route.fulfill({ contentType: "text/html", body: "<p>ok</p>" }));
  const content = `${item("Todo", "a0")}\nSee https://example.com/x here\n`;
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: list\n```\n", ...TASKS, "Page/db-tasks/Fix login": content }, "Page");
  const body = page.locator("[data-testid='swd-peek'] [data-testid='swd-peek-body']");
  await editorLoaded(page);
  await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).click();
  await expect(body.locator(".cm-content")).toBeVisible();
  await expect.poll(() => fieldReady(body)).toBe(true);
  const tab = page.waitForEvent("popup");
  await body.getByTestId("swe-link").filter({ hasText: "https://example.com/x" }).click();
  await (await tab).waitForURL("https://example.com/x");
  expect(await space.saved("Page/db-tasks/Fix login")).toBe(content);
});

test("a shortcut of SilverBullet's pressed in the peek does nothing there and says so, the peek kept open", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: list\n```\n", ...TASKS }, "Page");
  await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).click();
  await expect(page.getByTestId("swd-peek")).toBeVisible();
  await page.getByTestId("swd-peek-name").click();
  await page.keyboard.press("Control+k");
  await expect(page.locator(".sb-notifications")).toContainText("Navigate: Page Picker doesn't work here");
  await expect(page.getByTestId("swd-peek")).toBeVisible();
});

test("the peek closed by a press beside it that takes the focus keeps it there: the page's text typed in, a table's cell edited", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n\nBelow\n", ...TASKS }, "Page");
  const peek = page.getByTestId("swd-peek");
  const open = (name: string) => page.locator("[data-testid='swd-table'] tbody tr", { hasText: name }).getByTestId("swd-open").click();
  // A press in the page's text (left of the peek, which lies over the line's right): the caret there, what is typed in the page
  await open("Write docs");
  await expect(page.getByTestId("swd-peek-name")).toHaveValue("Write docs");
  await page.locator(".cm-line", { hasText: "Below" }).click({ position: { x: 20, y: 5 } });
  await expect(peek).toHaveCount(0);
  await expect(page.locator(".cm-content")).toBeFocused();
  await page.keyboard.type("Typed");
  await expect.poll(() => editorText(page)).toContain("Typed");
  // A press on another row's value: its editor opened and focused, not ended by the focus going back to Open
  await open("Write docs");
  await expect(page.getByTestId("swd-peek-name")).toHaveValue("Write docs");
  const status = page.locator('[data-testid="swd-table"] tbody tr:first-child td[data-key="status"]');
  await status.click({ position: { x: 5, y: 5 } });
  await expect(peek).toHaveCount(0);
  await expect(status.locator("select")).toBeFocused();
  await status.locator("select").selectOption("Done");
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("status: Done\n");
});

test("the peek's name renamed by Enter: written, the focus kept in the peek (Tab going on there, not into the page), Esc closing it", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: list\n```\n", ...TASKS }, "Page");
  await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).click();
  const name = page.getByTestId("swd-peek-name");
  await expect(name).toHaveValue("Fix login");
  await name.click();
  await page.keyboard.press("Control+a");
  await page.keyboard.type("Fix logout");
  await page.keyboard.press("Enter");
  await expect.poll(() => space.saved("Page/db-tasks/Fix logout")).toContain("status: Todo");
  await expect(name).toHaveValue("Fix logout");
  await expect(page.locator("[data-testid='swd-peek'] :focus")).toHaveCount(1);
  await page.keyboard.press("Tab");
  await expect(page.locator("[data-testid='swd-peek'] :focus")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("swd-peek")).toHaveCount(0);
  expect(await space.saved("Page")).toBe("# Page\n\n```silverware-database\nid: tasks\nview: list\n```\n");
});

test("Esc in the peek's name changed sets it back, the peek kept, nothing renamed; the next Esc closes the peek", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: list\n```\n", ...TASKS }, "Page");
  await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).click();
  const peek = page.getByTestId("swd-peek");
  await expect(peek).toBeVisible();
  const name = peek.getByTestId("swd-peek-name");
  await name.click();
  await page.keyboard.press("End");
  await page.keyboard.type(" now");
  await expect(name).toHaveValue("Fix login now");
  await page.keyboard.press("Escape");
  await expect(name).toHaveValue("Fix login");
  await expect(peek).toBeVisible();
  await expect(name).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(peek).toHaveCount(0);
  // (Left with the name as it was: no rename written, the item's page where it was)
  expect(await space.saved("Page/db-tasks/Fix login now")).toBeUndefined();
  expect(await space.saved("Page/db-tasks/Fix login")).toBeDefined();
  await expect(page.getByTestId("swd-list-name").filter({ hasText: "Fix login" })).toHaveCount(1);
});

test("with Silverware Editor installed, an item's content is edited in its editor in the peek: a list continued on Enter, Esc closing the peek, written", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: list\n```\n", ...TASKS }, "Page");
  const body = page.locator("[data-testid='swd-peek'] [data-testid='swd-peek-body']");
  // (Silverware Editor loads its CodeMirror when the browser is idle: waited for, so the peek's field is CodeMirror's)
  await editorLoaded(page);
  await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).click();
  await expect(body.locator(".cm-content")).toBeVisible();
  await expect.poll(() => fieldReady(body)).toBe(true);
  await body.locator(".cm-content").click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("- one");
  await page.keyboard.press("Enter");
  await page.keyboard.type("two");
  await expect.poll(() => fieldText(body)).toContain("- one\n- two");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("swd-peek")).toHaveCount(0);
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("- one\n- two");
  expect(await space.saved("Page")).toBe("# Page\n\n```silverware-database\nid: tasks\nview: list\n```\n");
});

test("in the peek's editor an item's images are drawn as the page draws them, and Silverware Toolbar shows for its text", async ({ page, space }) => {
  const url = "https://images.example.test/pics/cat.svg";
  await page.route(url, (route) => route.fulfill({ status: 200, contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="#888"/></svg>' }));
  const content = `${item("Todo", "a0")}\nFirst words here\n\n![](${url})\n\nLast line\n`;
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: list\n```\n", ...TASKS, "Page/db-tasks/Fix login": content }, "Page");
  const body = page.locator("[data-testid='swd-peek'] [data-testid='swd-peek-body']");
  // (Silverware Editor loads its CodeMirror when the browser is idle: waited for, so the peek's field is CodeMirror's)
  await editorLoaded(page);
  await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).click();
  await expect(body.locator(".cm-content")).toBeVisible();
  await expect.poll(() => fieldReady(body)).toBe(true);
  // The image drawn in the field, by Silverware Assets (its frame), not its markdown
  const frame = body.locator("[data-testid='swa-frame']", { has: page.locator(`img[src="${url}"]`) });
  await expect(frame).toHaveCount(1);
  // Its menu as in the page: Show as a card written into the item's content, the peek open
  await frame.hover();
  await frame.getByTestId("swa-more").click();
  await page.locator('[data-testid="swa-popup"] [data-testid="swa-segment"][aria-label^="Card"]').click();
  await expect.poll(() => fieldText(body)).toContain(`![||{ view: card }](${url})`);
  await expect(page.getByTestId("swd-peek")).toBeVisible();
  // A word selected: the toolbar over the peek, its action written into the item's content
  await body.locator(".cm-line", { hasText: "First words here" }).dblclick({ position: { x: 4, y: 6 } });
  const bar = page.getByTestId("swb-bar").filter({ visible: true });
  await expect(bar).toBeVisible();
  await bar.locator('[data-swb-action="formats.bold"]').click();
  await expect.poll(() => fieldText(body)).toContain("**First** words here");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("**First** words here");
});

test("in the peek's editor a file's view picked in its menu, the editor never focused, is written as the peek closes", async ({ page, space }) => {
  const url = "https://images.example.test/pics/dog.svg";
  await page.route(url, (route) => route.fulfill({ status: 200, contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="#888"/></svg>' }));
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: list\n```\n", ...TASKS, "Page/db-tasks/Fix login": `${item("Todo", "a0")}\nWords\n\n![](${url})\n` }, "Page");
  const body = page.locator("[data-testid='swd-peek'] [data-testid='swd-peek-body']");
  await editorLoaded(page);
  await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).click();
  await expect(body.locator(".cm-content")).toBeVisible();
  await expect.poll(() => fieldReady(body)).toBe(true);
  const frame = body.locator("[data-testid='swa-frame']", { has: page.locator(`img[src="${url}"]`) });
  await frame.hover();
  await frame.getByTestId("swa-more").click();
  await page.locator('[data-testid="swa-popup"] [data-testid="swa-segment"][aria-label^="Card"]').click();
  await expect.poll(() => fieldText(body)).toContain(`![||{ view: card }](${url})`);
  // Closed by its ×, nothing typed in its editor
  await page.getByTestId("swd-peek-close").click();
  await expect(page.getByTestId("swd-peek")).toHaveCount(0);
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain(`![||{ view: card }](${url})`);
});

test("in the peek's editor a fenced code block is a card highlighted in its language, its fences shown as the caret is in it; a horizontal rule a line", async ({ page, space }) => {
  const content = "Start\n\n---\n\n```csharp\nreturn \"text\";\n```\n\nEnd\n";
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: list\n```\n", ...TASKS, "Page/db-tasks/Fix login": `${item("Todo", "a0")}\n${content}` }, "Page");
  const body = page.locator("[data-testid='swd-peek'] [data-testid='swd-peek-body']");
  await editorLoaded(page);
  await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).click();
  await expect(body.locator(".cm-content")).toBeVisible();
  await expect.poll(() => fieldReady(body)).toBe(true);
  const lines = body.locator(".cm-line");
  // (The rule's line drawn as a line, its `---` hidden)
  await expect(body.locator(".cm-line.swe-hr")).toHaveText("");
  // (The fences' marks unseen, the language at the line's end; the code highlighted once its language is loaded)
  const fence = body.locator(".cm-line.swe-code-fence").first();
  await expect(fence.getByTestId("swe-code-info")).toHaveText("csharp");
  const colors = () =>
    fence.evaluate((line) => {
      const info = line.querySelector("[data-testid='swe-code-info']")!;
      return { line: getComputedStyle(line).color, info: getComputedStyle(info).color };
    });
  expect((await colors()).line).toBe("rgba(0, 0, 0, 0)");
  expect((await colors()).info).not.toBe("rgba(0, 0, 0, 0)");
  const code = body.locator(".cm-line.swe-code-line", { hasText: "return" });
  await expect(code.locator("span", { hasText: /^return$/ })).toHaveCount(1);
  await expect(code.locator("span", { hasText: /^"text"$/ })).toHaveCount(1);
  expect(await code.locator("span", { hasText: /^return$/ }).evaluate((span) => getComputedStyle(span).fontWeight)).toBe("700");
  expect(await code.evaluate((line) => getComputedStyle(line).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)");
  // (The caret in the block: its fences as written)
  await code.locator("span", { hasText: /^return$/ }).click();
  await expect(body.locator(".cm-line.swe-code-fence")).toHaveCount(0);
  await expect(lines.filter({ hasText: "```csharp" })).toHaveCount(1);
  await expect(body.locator(".cm-line.swe-hr")).toHaveCount(1);
});

test("in the peek's editor a task's box looks as the page's, though the peek hangs outside the page", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n- [ ] in the page\n\n```silverware-database\nid: tasks\nview: list\n```\n", ...TASKS, "Page/db-tasks/Fix login": `${item("Todo", "a0")}\n- [ ] in the item\n` }, "Page");
  const body = page.locator("[data-testid='swd-peek'] [data-testid='swd-peek-body']");
  await editorLoaded(page);
  await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).click();
  await expect(body.locator(".cm-content")).toBeVisible();
  await expect.poll(() => fieldReady(body)).toBe(true);
  // (None where the box found was gone as it was measured: the editor draws its line anew)
  const look = (box: import("@playwright/test").Locator) =>
    box.evaluate((one) => {
      if (!one.isConnected) return undefined;
      const style = getComputedStyle(one);
      return [Math.round(parseFloat(style.width)), Math.round(parseFloat(style.height)), style.borderTopLeftRadius, style.borderTopColor, style.backgroundColor];
    });
  // (The page's own, out of the database's place: the sample of the page's look the peek reads is put there a moment)
  const inPage = page.locator("#sb-main .cm-content input[type=checkbox]:not([data-testid='swd-place'] *)").first();
  const inPeek = body.locator("input[type=checkbox]").first();
  await expect(inPeek).toBeVisible();
  // (Both measured as they are in the page: the two looks, or which one was not)
  await expect
    .poll(async () => {
      const [peek, own] = [await look(inPeek), await look(inPage)];
      if (!peek || !own) return "measuring";
      return JSON.stringify(peek) === JSON.stringify(own) ? "the same" : { peek, own };
    })
    .toBe("the same");
});

test("Delete database… in ⋯ deletes its pages and its blocks on every page once its name is typed; Undo brings them back", async ({ page, space }) => {
  const other = "# Other\n\nBefore.\n\n```silverware-database\nid: tasks\nview: board\n```\n\nAfter.\n";
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: list\n```\n", ...TASKS, "Page/Other": other }, "Page");
  await expect(page.getByTestId("swd-list-name")).toHaveCount(2);
  await page.getByTestId("swd-more").click();
  await choose(page, "Delete database…");
  const dialog = page.getByRole("dialog", { name: /^Delete the database "/ });
  await expect(dialog.locator("[data-testid='swd-delete-lines'] li").first()).toHaveText("2 items, each a page of its own, deleted with its content.");
  await expect(dialog.getByTestId("swd-delete-lines")).toContainText(`${space.folder}/Page/Other`);
  const confirm = dialog.getByTestId("swd-delete-confirm");
  await expect(confirm).toBeDisabled();
  await dialog.getByTestId("swd-delete-name").fill("Tasks");
  await confirm.click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => space.saved("Page/db-tasks")).toBeUndefined();
  expect(await space.saved("Page/db-tasks/Fix login")).toBeUndefined();
  await expect.poll(() => space.saved("Page/Other")).toBe("# Other\n\nBefore.\n\nAfter.\n");
  await expect.poll(() => space.saved("Page")).toBe("# Page\n\n");
  await runCommand(page, "Silverware Database: Undo");
  await expect.poll(() => space.saved("Page/Other")).toBe(other);
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("status: Todo");
  await expect(page.getByTestId("swd-list-name")).toHaveCount(2);
});

test("the peek's bin removes its item, asked first: the page gone, the panel closed, Undo bringing it back", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: list\n```\n", ...TASKS }, "Page");
  await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).click();
  await page.getByTestId("swd-peek-remove").click();
  // (SilverBullet's own question: Ok)
  const prompt = page.locator("dialog.sb-modal-box .sb-prompt");
  await expect(prompt).toContainText('Remove "Fix login"?');
  await prompt.locator(".sb-prompt-buttons button", { hasText: "Ok" }).click();
  await expect(page.getByTestId("swd-peek")).toHaveCount(0);
  await expect(page.getByTestId("swd-list-name")).toHaveText(["Write docs"]);
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toBeUndefined();
  await page.getByTestId("swd-undo").click();
  await expect(page.getByTestId("swd-list-name")).toHaveText(["Fix login", "Write docs"]);
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("status: Todo");
});

test("the peek stays as its content typed is written by a press beside its fields, SilverBullet indexing the page anew; a property then edited there", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: list\n```\n", ...TASKS }, "Page");
  await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).click();
  const peek = page.getByTestId("swd-peek");
  await expect(peek).toBeVisible();
  const body = page.getByTestId("swd-peek-body");
  await expect.poll(() => fieldReady(body)).toBe(true);
  await body.click();
  await page.keyboard.type("Typed in the peek");
  // A press in the peek beside its fields: the content written as it is left, the peek still there as SilverBullet indexes
  // the page anew (its index without the page for a moment: once read as the item removed, the peek closed)
  await peek.getByTestId("swd-peek-head").click();
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("Typed in the peek");
  await page.waitForTimeout(2000);
  await expect(peek).toBeVisible();
  // A press on a property's value: edited there
  await peek.locator('[data-testid="swd-peek-row"][data-property="status"] [data-testid="swd-peek-value"]').click();
  await expect(peek.locator('[data-testid="swd-peek-row"][data-property="status"] :is(select, input)')).toHaveCount(1);
  await expect(page.getByTestId("swd-list-name")).toHaveCount(2);
});

test("the peek's properties scroll in their own box past a height, the content under them in view, the box kept where it was as a value is edited", async ({ page, space }) => {
  // A database of 30 text properties
  const keys = Array.from({ length: 30 }, (_, at) => `p${at}`);
  const schema = keys.map((key) => `    ${key}: { type: text, label: Property ${key} }`).join("\n");
  const rootPage = `---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n${schema}\n---\n`;
  const itemPage = `---\ntags: [db]\n${keys.map((key) => `${key}: value ${key}`).join("\n")}\n_database:\n  rank: a0\n---\nThe content\n`;
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: list\n```\n", "Page/db-tasks": rootPage, "Page/db-tasks/Fix login": itemPage }, "Page");
  await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).click();
  const peek = page.getByTestId("swd-peek");
  const box = peek.getByTestId("swd-peek-props-box");
  await expect.poll(() => fieldText(peek.getByTestId("swd-peek-body"))).toBe("The content\n");
  // The content in the window, the properties' box scrolling (more in it than it shows)
  await expect(peek.getByTestId("swd-peek-body")).toBeInViewport();
  expect(await box.evaluate((one) => one.scrollHeight > one.clientHeight + 50)).toBe(true);
  // The last property scrolled to and edited: the box where it was once the peek is drawn anew
  const last = peek.locator('[data-testid="swd-peek-value"][data-key="p29"]');
  await last.scrollIntoViewIfNeeded();
  const scrolled = await box.evaluate((one) => one.scrollTop);
  expect(scrolled).toBeGreaterThan(0);
  await last.click();
  await page.keyboard.press("End");
  await page.keyboard.type(" edited");
  await page.keyboard.press("Enter");
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("p29: value p29 edited");
  await expect(last).toContainText("value p29 edited");
  expect(Math.abs((await box.evaluate((one) => one.scrollTop)) - scrolled)).toBeLessThan(40);
  await expect(peek.getByTestId("swd-peek-body")).toBeInViewport();
  // Back at the box's top: a row moved down by Alt+↓ past its edge stays in view, the box following it
  await box.evaluate((one) => (one.scrollTop = 0));
  const shownInBox = async (key: string) => {
    const [row, edges] = await Promise.all([peek.locator(`[data-testid="swd-peek-row"][data-property="${key}"]`).boundingBox(), box.boundingBox()]);
    return !!row && !!edges && row.y >= edges.y - 1 && row.y + row.height <= edges.y + edges.height + 1;
  };
  const lowest = await box.evaluate((one) => {
    const edge = one.getBoundingClientRect().bottom;
    const rows = [...one.querySelectorAll<HTMLElement>("[data-testid='swd-peek-row']")].filter((row) => row.getBoundingClientRect().bottom <= edge);
    return rows.at(-1)!.dataset.property!;
  });
  await peek.locator(`[data-testid="swd-peek-row"][data-property="${lowest}"]`).hover();
  await peek.locator(`[data-testid="swd-peek-row"][data-property="${lowest}"] [data-testid="swd-peek-grip"]`).focus();
  // (The properties' order as the root page keeps it)
  const savedOrder = async () => [...((await space.saved("Page/db-tasks")) ?? "").matchAll(/^ {4}(p\d+):/gm)].map((one) => one[1]);
  const moved = (await savedOrder()).filter((key) => key !== lowest);
  moved.splice((await savedOrder()).indexOf(lowest) + 3, 0, lowest);
  for (let n = 0; n < 3; n++) {
    await page.keyboard.press("Alt+ArrowDown");
    await expect.poll(() => shownInBox(lowest)).toBe(true);
  }
  // (Each move written, one after another, before a row is dragged)
  await expect.poll(savedOrder).toEqual(moved);
  // A row dragged by its grip to the box's bottom edge: the box scrolls on (the rows past it reachable)
  await box.evaluate((one) => (one.scrollTop = 0));
  const first = peek.locator('[data-testid="swd-peek-row"][data-property="p0"]');
  await first.hover();
  // (The grip shown as its row is hovered: its box once it is)
  const grip = await boxOf(first.getByTestId("swd-peek-grip"));
  const edges = await boxOf(box);
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(grip.x + grip.width / 2, edges.y + edges.height - 6, { steps: 8 });
  await expect.poll(() => box.evaluate((one) => one.scrollTop)).toBeGreaterThan(40);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  // A low window (the properties and the content no longer fit): the peek scrolled to its end, its controls and the item's
  // name still at its top
  await page.setViewportSize({ width: 1200, height: 300 });
  // (Once the panel has followed the window)
  await expect.poll(() => peek.getByTestId("swd-peek-scroll").evaluate((one) => ((one.scrollTop = one.scrollHeight), one.scrollTop))).toBeGreaterThan(0);
  for (const part of ["[data-testid='swd-peek-close']", "[data-testid='swd-peek-open']", "[data-testid='swd-peek-name']"]) await expect(peek.locator(part)).toBeInViewport({ ratio: 1 });
  await peek.getByTestId("swd-peek-close").click();
  await expect(peek).toHaveCount(0);
});

test("a type of the user's shows and reads its values, one that fails shows them as kept, a view's definition given HELPERS", async ({ page, space }) => {
  const rootPage = "---\ntags: [db-root]\n_database:\n  id: rated\n  name: Rated\n  version: 1\n  properties:\n    rating: { type: stars, label: Rating }\n    odd: { type: broken, label: Odd }\n---\n";
  const one = "---\ntags: [db]\nrating: 3\nodd: kept\n_database:\n  rank: a0\n---\n";
  await space.open({ Page: "# Page\n\n```silverware-database\nid: rated\nview: table\n```\n", "Page/db-rated": rootPage, "Page/db-rated/One": one }, "Page");
  const rating = page.locator('tbody tr:first-child [data-key="rating"]');
  await expect(rating).toHaveText("★★★");
  await expect(page.locator('tbody tr:first-child [data-key="odd"]')).toHaveText("kept");
  await rating.click();
  const field = rating.locator("input");
  await field.fill("5");
  await field.press("Enter");
  await expect.poll(() => space.saved("Page/db-rated/One")).toContain("rating: 5\n");
  await expect(page.locator('tbody tr:first-child [data-key="rating"]')).toHaveText("★★★★★");
  await pickView(page, "Count");
  await expect(page.locator(".test-count")).toHaveAttribute("title", "helpers: function");
});

test("a cell of the table edited keeps its row and its columns where they were", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", ...TASKS }, "Page");
  const table = page.getByTestId("swd-table");
  await expect(table.locator("tbody tr")).toHaveCount(2);
  const layout = () =>
    table.evaluate((one) => ({
      row: Math.round(one.querySelector("tbody tr")!.getBoundingClientRect().height),
      columns: [...one.querySelectorAll("thead th")].map((th) => Math.round(th.getBoundingClientRect().width)),
    }));
  // Wide, and narrow as a phone (the table scrolled sideways sizes its columns by their content)
  for (const width of [1200, 420]) {
    await page.setViewportSize({ width, height: 900 });
    const before = await layout();
    for (const key of ["name", "status"]) {
      await table.locator(`tbody tr:first-child td[data-key="${key}"]`).click();
      await expect(anyEditor(table.locator(`tbody tr:first-child td[data-key="${key}"]`))).toBeVisible();
      expect(await layout()).toEqual(before);
      await page.keyboard.press("Escape");
    }
  }
});

test("an option given a color in Properties keeps it in the root page and shows in it", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", ...TASKS }, "Page");
  await page.getByTestId("swd-more").click();
  await choose(page, "Properties");
  await page.locator('[data-property="status"] [data-testid="swd-prop-head"]').click();
  await page.locator('[data-testid="swd-option-color"][aria-label="Color of Done"]').click();
  await page.locator('[data-testid="swd-option-swatch"][data-color-name="red"]').click();
  // And one of your own, written in quotes (a # starts a comment in YAML)
  await page.locator('[data-testid="swd-option-color"][aria-label="Color of Todo"]').click();
  await page.getByTestId("swd-option-own-input").evaluate((input: HTMLInputElement) => {
    input.value = "#3a7bd5";
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.getByTestId("swd-properties-save").click();
  await expect.poll(() => space.saved("Page/db-tasks")).toContain('Todo: "#3a7bd5"');
  expect(await space.saved("Page/db-tasks")).toMatch(/colors:[\s\S]*Done: red/);
  await expect(page.locator('td[data-key="status"] [data-testid="swd-pill"]', { hasText: "Done" })).toHaveAttribute("data-color", "red");
  await expect(page.locator('td[data-key="status"] [data-testid="swd-pill"]', { hasText: "Todo" })).toHaveAttribute("data-color", "own");
});

test("a table scrolled sideways stays where it was as a value changes, and as it is sorted (its block written, drawn anew)", async ({ page, space }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const wide = "---\ntags: [db-root]\n_database:\n  id: wide\n  name: Wide\n  version: 1\n  properties:\n" + ["a", "b", "c", "d", "e", "f"].map((key) => `    ${key}: { type: text, label: Column ${key} }\n`).join("") + "    done: { type: checkbox, label: Done }\n---\n";
  const row = (name: string, rank: string) => `---\ntags: [db]\na: some text\nb: some text\nc: some text\n_database:\n  rank: ${rank}\n---\n`;
  await space.open({ Page: "# Page\n\n```silverware-database\nid: wide\nview: table\n```\n", "Page/db-wide": wide, "Page/db-wide/One": row("One", "a0"), "Page/db-wide/Two": row("Two", "a1") }, "Page");
  const box = page.getByTestId("swd-table-box");
  await expect(page.locator("[data-testid='swd-table'] tbody tr")).toHaveCount(2);
  await box.evaluate((one) => (one.scrollLeft = one.scrollWidth));
  const left = await box.evaluate((one) => one.scrollLeft);
  expect(left).toBeGreaterThan(100);
  await page.locator('tbody tr:first-child td[data-key="done"] input').click();
  await expect.poll(() => space.saved("Page/db-wide/One")).toContain("done: true");
  await expect.poll(() => page.getByTestId("swd-table-box").evaluate((one) => one.scrollLeft)).toBe(left);
  await page.getByTestId("swd-sort-button").click();
  await choose(page, "Name");
  await expect.poll(() => space.saved("Page")).toContain("sort");
  await expect.poll(() => page.getByTestId("swd-table-box").evaluate((one) => one.scrollLeft)).toBe(left);
});

test("a board scrolled sideways stays where it was as a card is added", async ({ page, space }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const states = ["Todo", "Doing", "Review", "Done", "Later"];
  const root = "---\ntags: [db-root]\n_database:\n  id: board\n  name: Board\n  version: 1\n  properties:\n    status: { type: select, label: Status, options: [" + states.join(", ") + "] }\n---\n";
  await space.open({ Page: "# Page\n\n```silverware-database\nid: board\nview: board\n```\n", "Page/db-board": root, "Page/db-board/One": "---\ntags: [db]\nstatus: Later\n_database:\n  rank: a0\n---\n" }, "Page");
  const board = page.getByTestId("swd-board");
  await expect(page.getByTestId("swd-board-card")).toHaveCount(1);
  await board.evaluate((one) => one.scrollTo({ left: one.scrollWidth }));
  const left = await board.evaluate((one) => one.scrollLeft);
  expect(left).toBeGreaterThan(100);
  // (A click as the page's own: Playwright's would scroll the board to show the button first)
  await page.locator('[data-testid="swd-board-column"][data-value="Later"] [data-testid="swd-board-add"]').dispatchEvent("click");
  await expect(page.getByTestId("swd-board-card")).toHaveCount(2);
  await expect.poll(() => page.getByTestId("swd-board").evaluate((one) => one.scrollLeft)).toBe(left);
});

test("full screen through writes of its block: a filter typed, the place drawn anew still over the window, the typing going on; Esc in the field leaves it only", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", ...TASKS }, "Page");
  await page.locator('[data-testid="swd-tool"][data-tool="fullScreen"]').click();
  await page.getByTestId("swd-filter-button").click();
  const name = page.locator('[data-testid="swd-filter"] input[data-key="name"]');
  await name.click();
  // (Watched: was the place ever back in the page as the block was written and drawn anew)
  await page.evaluate(() => {
    const seen = ((window as unknown as { inPage: number }).inPage = 0);
    const look = () => {
      if (document.querySelector("[data-testid='swd-place']:not([data-silverware-over-window])")) (window as unknown as { inPage: number }).inPage++;
      requestAnimationFrame(look);
    };
    look();
    return seen;
  });
  await page.keyboard.type("Fix", { delay: 40 });
  await expect(page.locator("[data-testid='swd-table'] tbody tr")).toHaveCount(1);
  // Kept by Enter: the block written and drawn anew, still over the window, the field focused for more
  await page.keyboard.press("Enter");
  await expect.poll(() => space.saved("Page")).toContain("Fix");
  await expect(page.getByTestId("swd-place")).toHaveAttribute("data-silverware-over-window");
  await expect(name).toBeFocused();
  expect(await page.evaluate(() => (window as unknown as { inPage: number }).inPage)).toBe(0);
  await page.keyboard.press("Escape");
  await expect(name).not.toBeFocused();
  await expect(page.getByTestId("swd-place")).toHaveAttribute("data-silverware-over-window");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("swd-place")).not.toHaveAttribute("data-silverware-over-window");
});

test("a filter is applied as it is typed, nothing written while it is typed in, kept by Enter or as the field is left; no key lost", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", ...TASKS }, "Page");
  await expect(page.locator("[data-testid='swd-table'] tbody tr")).toHaveCount(2);
  const written = await space.saved("Page");
  await page.getByTestId("swd-filter-button").click();
  const name = page.locator('[data-testid="swd-filter"] input[data-key="name"]');
  await name.click();
  // Shown as it is typed, fast: every key in the field, the view filtered, the block not written (a write draws it anew,
  // the field with it: keys typed meanwhile were lost)
  await page.keyboard.type("Fix login and more words typed quickly!?#", { delay: 15 });
  await expect(name).toHaveValue("Fix login and more words typed quickly!?#");
  await expect(page.locator("[data-testid='swd-table'] tbody tr")).toHaveCount(0);
  expect(await space.saved("Page")).toBe(written);
  // Kept by Enter, once: the block drawn anew, the panel open, the field focused, the caret at its end, typing going on there
  await page.keyboard.press("Enter");
  await expect.poll(() => space.saved("Page")).toContain('table.filter: {"name":"Fix login and more words typed quickly!?#"}');
  await expect(name).toBeFocused();
  await expect(page.locator(".cm-line", { hasText: "```silverware-database" })).toHaveCount(0);
  for (let n = 0; n < 3; n++) await page.keyboard.press("Backspace");
  await expect(name).toHaveValue("Fix login and more words typed quickly");
  // Kept as the field is left
  await page.getByTestId("swd-place-count").click();
  await expect.poll(() => space.saved("Page")).toBe('# Page\n\n```silverware-database\nid: tasks\nview: table\ntable.filter: {"name":"Fix login and more words typed quickly"}\n```\n');
});

test("a property hidden under Visible properties is kept in the view's block, shown by no column of it, the filter still offering it", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", ...TASKS }, "Page");
  await expect(page.locator("[data-testid='swd-table'] th")).toContainText(["Name", "Status"]);
  await page.getByTestId("swd-more").click();
  await choose(page, "Visible properties");
  await page.locator('[data-testid="swd-shown-row"][data-property="status"] [data-testid="swd-shown-eye"]').click();
  await expect.poll(() => space.saved("Page")).toContain('table.hiddenProperties: ["status"]');
  // (The menu stays open through the block's write, the eye now off)
  await expect(page.locator('[data-testid="swd-shown-row"][data-property="status"] [data-testid="swd-shown-eye"]')).toHaveAttribute("aria-pressed", "false");
  // Given to the block's other views, as each keeps it: the list's hidden ones; the calendar, keeping those shown, none
  // shown (the database's one property hidden): nothing kept for it
  await choose(page, "Apply to all views");
  await expect.poll(() => space.saved("Page")).toContain('list.hiddenProperties: ["status"]');
  expect(await space.saved("Page")).not.toContain("calendar.shownProperties");
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-testid='swd-table'] th", { hasText: "Status" })).toHaveCount(0);
  expect(await space.saved("Page/db-tasks")).not.toContain("hidden");
  await page.getByTestId("swd-filter-button").click();
  await expect(page.locator('[data-testid="swd-filter"] input[data-key="status"]')).toBeVisible();
  expect(await space.saved("Page/db-tasks/Fix login")).toContain("status: Todo");
});

test("a card dragged to the board's right edge scrolls it, and is dropped in a column that was out of sight", async ({ page, space }) => {
  await page.setViewportSize({ width: 600, height: 800 });
  const states = ["Todo", "Doing", "Review", "Done", "Later"];
  const root = "---\ntags: [db-root]\n_database:\n  id: board\n  name: Board\n  version: 1\n  properties:\n    status: { type: select, label: Status, options: [" + states.join(", ") + "] }\n---\n";
  await space.open({ Page: "# Page\n\n```silverware-database\nid: board\nview: board\n```\n", "Page/db-board": root, "Page/db-board/One": "---\ntags: [db]\nstatus: Todo\n_database:\n  rank: a0\n---\n" }, "Page");
  const board = page.getByTestId("swd-board");
  const card = await boxOf(page.getByTestId("swd-board-card"));
  const box = await boxOf(board);
  await page.mouse.move(card.x + 20, card.y + 10);
  await page.mouse.down();
  // Held at the right edge until the board has scrolled to its end
  await page.mouse.move(box.x + box.width - 8, card.y + 30, { steps: 10 });
  await expect
    .poll(async () => {
      await page.mouse.move(box.x + box.width - 8 + (Math.random() > 0.5 ? 1 : 0), card.y + 30);
      return board.evaluate((one) => one.scrollWidth - one.clientWidth - one.scrollLeft);
    })
    .toBeLessThan(2);
  const later = await boxOf(page.locator('[data-testid="swd-board-column"][data-value="Later"]'));
  await page.mouse.move(later.x + later.width / 2, later.y + 60, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => space.saved("Page/db-board/One")).toContain("status: Later");
});

test("a property made required in Properties is kept in the root page, marked *, and an item without a value shows it missing", async ({ page, space }) => {
  const none = "---\ntags: [db]\n_database:\n  rank: a2\n---\n";
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", ...TASKS, "Page/db-tasks/Plan": none }, "Page");
  await expect(page.locator("[data-testid='swd-table'] tbody tr")).toHaveCount(3);
  await page.getByTestId("swd-more").click();
  await choose(page, "Properties");
  await page.locator('[data-property="status"] [data-testid="swd-prop-head"]').click();
  await page.locator('[data-property="status"] [data-testid="swd-property-required"] input').click();
  await expect(page.locator('[data-property="status"] [data-testid="swd-prop-required"]')).toHaveText("*");
  await page.getByTestId("swd-properties-save").click();
  await expect.poll(() => space.saved("Page/db-tasks")).toContain("required: true");
  await expect(page.locator('tbody tr:nth-child(3) td[data-key="status"]')).toHaveAttribute("data-swd-missing");
  await expect(page.locator('tbody tr:first-child td[data-key="status"]')).not.toHaveAttribute("data-swd-missing");
});

test("a table's row dragged by its grip to the top is written there, by its rank alone; let go over its name, not renamed", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", ...TASKS }, "Page");
  await expect(page.locator("[data-testid='swd-table'] tbody tr")).toHaveCount(2);
  const last = page.locator("[data-testid='swd-table'] tbody tr").last();
  await last.hover();
  // (Read off the row as it is now: drawn anew as the index tells of the items, its box holds)
  const grip = await page.evaluate(() => {
    const { x, y, width, height } = document.querySelector("[data-testid='swd-table'] tbody tr:last-child [data-testid='swd-row-grip']")!.getBoundingClientRect();
    return { x, y, width, height };
  });
  // (By the name's first line, in its middle; left of its text)
  const line = await last.getByTestId("swd-table-name").evaluate((name) => {
    const range = document.createRange();
    range.selectNodeContents(name);
    const first = range.getClientRects()[0]!;
    return { middle: first.top + first.height / 2, left: first.left };
  });
  expect(Math.abs(grip.y + grip.height / 2 - line.middle)).toBeLessThanOrEqual(1.5);
  expect(grip.x + grip.width).toBeLessThanOrEqual(line.left);
  // (Read at once off the rows as they are now: drawn anew as the index tells of the items, their boxes hold)
  const { first, name } = await page.evaluate(() => {
    const row = document.querySelector("[data-testid='swd-table'] tbody tr")!;
    const box = (element: Element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height };
    };
    return { first: box(row), name: box(row.querySelector("[data-testid='swd-table-name']")!) };
  });
  // (Taken by its right end and let go over the name's text, in the row's own cell where it lands: the click the browser
  // sends then is the cell's, which a click edits)
  await page.mouse.move(grip.x + grip.width - 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(name.x + 8, first.y + 4, { steps: 12 });
  await page.mouse.up();
  await expect(page.getByTestId("swd-table-name")).toHaveText(["Write docs", "Fix login"]);
  await expect(anyEditor(page.getByTestId("swd-table"))).toHaveCount(0);
  // Dragged and let go where it was, over its name: nothing moved, and no rename either (the press and the release in
  // one cell, the browser's click is that cell's)
  const top = page.locator("[data-testid='swd-table'] tbody tr").first();
  await top.hover();
  // (The top row's grip and name read at once, off the rows as they are now: the table's rows are drawn anew as its
  // write comes back, and again as the index tells of it, at any moment; drawn the same, their boxes hold, which a box
  // asked of a row then gone does not: none)
  const { own, itsName } = await page.evaluate(() => {
    const row = document.querySelector("[data-testid='swd-table'] tbody tr")!;
    const box = (element: Element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height };
    };
    return { own: box(row.querySelector("[data-testid='swd-row-grip']")!), itsName: box(row.querySelector("[data-testid='swd-table-name']")!) };
  });
  await page.mouse.move(own.x + own.width - 2, own.y + own.height / 2);
  await page.mouse.down();
  await page.mouse.move(itsName.x + 30, own.y + own.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect(page.getByTestId("swd-table-name")).toHaveText(["Write docs", "Fix login"]);
  await expect(anyEditor(page.getByTestId("swd-table"))).toHaveCount(0);
  // Cancelled by Esc while held, then let go there: no rename either
  await top.hover();
  await page.mouse.move(own.x + own.width - 2, own.y + own.height / 2);
  await page.mouse.down();
  await page.mouse.move(itsName.x + 30, own.y + own.height / 2, { steps: 12 });
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(page.getByTestId("swd-table-name")).toHaveText(["Write docs", "Fix login"]);
  await expect(anyEditor(page.getByTestId("swd-table"))).toHaveCount(0);
  await expect.poll(() => space.saved("Page/db-tasks/Write docs")).not.toContain("rank: a1");
  expect(await space.saved("Page/db-tasks/Write docs")).toContain("status: Done");
});

test("options renamed in Properties rename the items' values in the same write: two swapping names swap them", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", ...TASKS }, "Page");
  await page.getByTestId("swd-more").click();
  await choose(page, "Properties");
  await page.locator('[data-property="status"] [data-testid="swd-prop-head"]').click();
  const names = page.locator('[data-property="status"] [data-testid="swd-option-name"]');
  await names.nth(0).fill("Done");
  await names.nth(1).fill("Todo");
  await page.getByTestId("swd-properties-save").click();
  await expect(page.getByTestId("swd-property-review")).toContainText("1 item: Todo → Done");
  await expect(page.getByTestId("swd-property-review")).toContainText("1 item: Done → Todo");
  await expect(page.getByTestId("swd-property-review")).toContainText("Writes 3 pages: keep this window open");
  // Nothing written until applied
  expect(await space.saved("Page/db-tasks/Fix login")).toContain("status: Todo\n");
  await page.getByTestId("swd-property-apply").click();
  await expect.poll(() => space.saved("Page/db-tasks")).toContain("options: [Done, Todo]");
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("status: Done\n");
  await expect.poll(() => space.saved("Page/db-tasks/Write docs")).toContain("status: Todo\n");
  // (The dialog stays open while the change is written: closed once it is)
  await expect(page.getByTestId("swd-properties")).toHaveCount(0);
  await expect(page.locator('td[data-key="status"] [data-testid="swd-pill"]')).toHaveText(["Done", "Todo"]);
  // Undo puts the options and every value back in one step
  await page.getByTestId("swd-undo").click();
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("status: Todo\n");
  await expect.poll(() => space.saved("Page/db-tasks/Write docs")).toContain("status: Done\n");
  await expect.poll(() => space.saved("Page/db-tasks")).toContain("options: [Todo, Done]");
  await expect(page.getByTestId("swd-undo")).toHaveAttribute("aria-busy", "false");
});

test("a select's Multiple turned on in Properties writes it into the root page and each item's option as a list of it, edited by its boxes", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", ...TASKS }, "Page");
  await page.getByTestId("swd-more").click();
  await choose(page, "Properties");
  await page.locator('[data-property="status"] [data-testid="swd-prop-head"]').click();
  await page.locator('[data-property="status"] [data-testid="swd-property-setting"][data-param="multiple"] input').click();
  // An option added by Add beside its field, as Enter adds one
  await page.locator('[data-property="status"] [data-testid="swd-option-new"]').fill("Later");
  await page.locator('[data-property="status"] [data-testid="swd-option-add"]').click();
  await expect(page.locator('[data-property="status"] [data-testid="swd-option-name"]').last()).toHaveValue("Later");
  await page.getByTestId("swd-properties-save").click();
  await page.getByTestId("swd-property-apply").click();
  await expect.poll(() => space.saved("Page/db-tasks")).toContain("multiple: true");
  expect(await space.saved("Page/db-tasks")).toContain("options: [Todo, Done, Later]");
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("status: [Todo]");
  // Edited by its boxes now, one ticked more written as a list of both
  await page.locator('tbody tr:first-child td[data-key="status"]').click();
  await page.locator('[data-testid="swd-editor-choices"][data-swd-floated] input[type=checkbox][value="Done"]').check();
  await page.keyboard.press("Enter");
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("status: [Todo, Done]");
});

test("the peek of many properties and a long content scrolled: the properties' grips go under its top held there, the content's ground (as it is edited) under all its text", async ({ page, space }) => {
  await space.open(longItemPages(), "Page");
  // (Silverware Editor's CodeMirror waited for: the content's field is the editor the user has)
  await editorLoaded(page);
  await page.getByTestId("swd-list-name").filter({ hasText: "Fix login" }).click();
  const body = page.locator("[data-testid='swd-peek'] [data-testid='swd-peek-body']");
  await expect(body.locator(".cm-content")).toBeVisible();
  await expect.poll(() => fieldReady(body)).toBe(true);
  await body.locator(".cm-content").click();
  await expect(body.locator(".cm-content")).toBeFocused();
  // (The pointer out of the peek: nothing in it drawn as hovered as it scrolls, between the reads of what is drawn)
  await page.mouse.move(0, 0);
  const places = await peekScrollPlaces(page);
  for (const place of places) {
    const seen = await peekScrolledTo(page, place);
    expect(seen.gripsPastTop, `grips seen past the peek's top, scrolled to ${place}`).toEqual([]);
    expect(seen.content.top, `the content's top, scrolled to ${place}`).toBeLessThanOrEqual(seen.text.top);
    expect(seen.content.bottom, `the content's bottom, scrolled to ${place}`).toBeGreaterThanOrEqual(seen.text.bottom);
    expect(seen.ground, "the content's ground as it is edited").not.toBe("rgba(0, 0, 0, 0)");
  }
  // (Scrolled with rows under its top: the grips there looked at, not none)
  expect((await peekScrolledTo(page, places[1]!)).gripsUnderTop).toBeGreaterThan(0);
  // Its left edge's grip still pressed beside its top held there (the top's ground over the sides not over the grip)
  const pressed = await page.evaluate(() => {
    const edge = document.querySelector("[data-testid='swd-peek']")!.getBoundingClientRect().left;
    const top = document.querySelector("[data-testid='swd-peek-top']")!.getBoundingClientRect();
    return document.elementFromPoint(edge + 3, top.top + top.height / 2)?.className;
  });
  expect(pressed).toBe("swd-peek-resize");
});

test("the peek marks a property the view it was opened from hides, every property still listed and edited there", async ({ page, space }) => {
  await space.open({ Page: '# Page\n\n```silverware-database\nid: tasks\nview: table\ntable.hiddenProperties: ["status"]\n```\n', ...TASKS }, "Page");
  await expect(page.locator("[data-testid='swd-table'] th", { hasText: "Status" })).toHaveCount(0);
  const row = page.locator("[data-testid='swd-table'] tbody tr").first();
  await row.getByTestId("swd-table-name").hover();
  await row.getByTestId("swd-open").click();
  const status = page.locator('[data-testid="swd-peek"] [data-testid="swd-peek-row"][data-property="status"]');
  await expect(status.getByTestId("swd-peek-hidden-mark")).toBeVisible();
  await expect(status.getByTestId("swd-peek-hidden-mark")).toHaveAttribute("title", "Hidden in Table");
  // Edited as any other, the mark kept as the panel is drawn anew
  await status.getByTestId("swd-peek-value").click();
  await status.locator("select").selectOption("Done");
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("status: Done");
  await expect(status.getByTestId("swd-peek-hidden-mark")).toBeVisible();
});

test("a person shows as a mention, kept by the name alone, picked from its people; with Anyone a name none of them shows as valid", async ({ page, space }) => {
  const rootPage = "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n    owner: { type: person, label: Owner, options: [ada, bob] }\n---\n";
  const owned = (owner: string, rank: string) => `---\ntags: [db]\nowner: ${owner}\n_database:\n  rank: ${rank}\n---\n`;
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", "Page/db-tasks": rootPage, "Page/db-tasks/Fix login": owned("ada", "a0"), "Page/db-tasks/Write docs": owned("eve", "a1") }, "Page");
  const cell = (row: number) => page.locator(`[data-testid="swd-table"] tbody tr:nth-child(${row}) td[data-key="owner"]`);
  await expect(cell(1).getByTestId("swd-pill")).toHaveText("@ada");
  await expect(cell(2).getByTestId("swd-pill")).not.toHaveAttribute("data-color");
  await cell(1).click();
  await expect(cell(1).locator("select option")).toHaveText(["", "ada", "bob"]);
  await cell(1).locator("select").selectOption("bob");
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("owner: bob\n");
  // Anyone turned on in Properties: Eve valid, written into the root page
  await page.getByTestId("swd-more").click();
  await choose(page, "Properties");
  await page.locator('[data-property="owner"] [data-testid="swd-prop-head"]').click();
  await page.locator('[data-property="owner"] [data-testid="swd-property-setting"][data-param="anyone"] input').click();
  await page.getByTestId("swd-properties-save").click();
  await expect.poll(() => space.saved("Page/db-tasks")).toContain("anyone: true");
  await expect(cell(2).getByTestId("swd-pill")).toHaveText("@eve");
  await expect(cell(2).getByTestId("swd-pill")).toHaveAttribute("data-color");
  // Its editor now a field taking any name, offering the people
  await cell(1).click();
  const field = cell(1).locator("input[data-testid='swd-editor-typed']");
  await expect(field).toHaveValue("bob");
  await field.fill("zoe");
  await field.press("Enter");
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("owner: zoe\n");
  // (The place drawn with it first: a press on the cell before that opened an editor its drawing anew took away)
  await expect(cell(1).getByTestId("swd-pill")).toHaveText("@zoe");
  // A name clicked in the list: written, the editor closed, not opened anew by the click
  await cell(1).click();
  await page.locator("[data-testid='swd-suggest'][data-swd-floated] [data-testid='swd-suggest-item']", { hasText: "ada" }).click();
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toContain("owner: ada\n");
  await expect(anyEditor(cell(1))).toHaveCount(0);
  await expect(cell(1).getByTestId("swd-pill")).toHaveText("@ada");
});

test("a person pressed opens SilverBullet's Mention Inbox on that name, editing nothing; a multiple person's boxes laid over the page", async ({ page, space }) => {
  const rootPage = "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n    owner: { type: person, label: Owner, options: [ada, bob] }\n    team: { type: person, label: Team, options: [ada, bob], multiple: true, colors: { bob: green } }\n---\n";
  const owned = "---\ntags: [db]\nowner: ada\nteam: [bob]\n_database:\n  rank: a0\n---\n";
  await space.open({ Page: "# Page\n\nA note for @ada.\n\n```silverware-database\nid: tasks\nview: table\n```\n", "Page/db-tasks": rootPage, "Page/db-tasks/Fix login": owned }, "Page");
  const cell = (key: string) => page.locator(`[data-testid="swd-table"] tbody tr:first-child td[data-key="${key}"]`);
  // A person shown as a mention (Auto) and one in a color of its own: both pressed, the hand over both
  await expect(cell("owner").locator("[data-testid='swd-pill'][data-swd-mention]")).toHaveCSS("cursor", "pointer");
  await expect(cell("team").getByTestId("swd-pill")).not.toHaveAttribute("data-swd-mention");
  await expect(cell("team").getByTestId("swd-pill")).toHaveCSS("cursor", "pointer");
  await cell("owner").locator("[data-testid='swd-pill'][data-swd-mention]").click();
  await expect(page.getByText("Mention Inbox")).toBeVisible();
  await expect(anyEditor(cell("owner"))).toHaveCount(0);
  // The boxes fixed to the window by their cell, in the body: no box of the page clips them
  await cell("team").click();
  const boxes = page.locator("[data-testid='swd-editor-choices'][data-swd-floated]");
  await expect(boxes).toHaveCSS("position", "fixed");
  expect(await boxes.evaluate((one) => one.parentElement === document.body)).toBe(true);
});

test("in the peek, boxes ticked by the keys written by Enter and an option picked written, each editor gone with the focus in it without an error", async ({ page, space }) => {
  const rootPage = "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties:\n    owner: { type: person, label: Owner, options: [ada, bob] }\n    team: { type: person, label: Team, options: [ada, bob], multiple: true }\n---\n";
  const owned = "---\ntags: [db]\nowner: ada\nteam: [bob]\n_database:\n  rank: a0\n---\n";
  await space.open({ Page: "# Page\n\n```silverware-database\nid: tasks\nview: table\n```\n", "Page/db-tasks": rootPage, "Page/db-tasks/Fix login": owned }, "Page");
  const row = page.locator("[data-testid='swd-table'] tbody tr").first();
  await row.getByTestId("swd-table-name").hover();
  await row.getByTestId("swd-open").click();
  // Its boxes in the value's row (in the flow, not floated): the first ticked by Space, Enter writing both, the boxes gone
  // as they had the focus
  const team = page.locator('[data-testid="swd-peek"] [data-testid="swd-peek-value"][data-key="team"]');
  await team.click();
  const first = team.locator("[data-testid='swd-editor-choices'] input[type=checkbox]").first();
  await expect(first).toBeFocused();
  await first.press("Space");
  await first.press("Enter");
  await expect(anyEditor(team)).toHaveCount(0);
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toMatch(/team: \[.*bob.*ada.*\]/);
  // Its list: an option picked written, the list gone as it had the focus
  const owner = page.locator('[data-testid="swd-peek"] [data-testid="swd-peek-value"][data-key="owner"]');
  await owner.click();
  const select = owner.locator("select");
  await expect(select).toBeFocused();
  await select.selectOption("bob");
  await expect(owner.locator("select")).toHaveCount(0);
  await expect.poll(() => space.saved("Page/db-tasks/Fix login")).toMatch(/owner: "?bob"?/);
  expectNoPageErrorsYet(page);
});

test("SilverBullet's ⋮ beside a widget (its edge): kept from a database's place, shown beside a widget not ours (shared/silverbullet/widgetmenu.ts)", async ({ page, space }) => {
  await space.open({ Page: `# Page\n\n${embedOf(`${space.folder}/Other`)}\n\nBetween\n\n${BLOCK}`, Other: "# Other\n\nEmbedded.\n", ...TASKS }, "Page");
  await expectWidgetMenuKept(page, page.locator("#sb-main [data-sb-widget-menu]").first(), "Embed", page.getByTestId("swd-place").first());
});
