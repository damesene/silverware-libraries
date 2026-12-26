// The toolbar on a phone (the "touch" project: a Pixel 7): text selected by touch docks it at the bottom, over the keyboard
import type { Page } from "@playwright/test";
import { runSilverBulletCommand, swipe } from "../../scripts/ui-test-helpers.ts";
import { addGesture, bar, barButton, caret, docked, editorLoaded, expect, gestureButton, lineBox, onSilverBullet, popup, ready, select, selected, test, text } from "./helpers.ts";

/**
 * Whether the editor's selection is a caret in the given line element (in the page, so its helpers are not at hand).
 * The line by its element, not by a point: where SilverBullet hides a format's marks (`~~` and the like) the browser's
 * caret and `posAtCoords` differ by them, and a point measured before the tap may lie in another line after it (the
 * page laid out or scrolled a moment later under load: the caret was in the line tapped, the point's line another).
 */
function caretIn(line: Element): boolean {
  type Editor = {
    state: { doc: { lineAt(pos: number): { from: number; to: number } }; selection: { main: { from: number; to: number } } };
    posAtDOM(node: Node, offset?: number): number;
  };
  const w = window as unknown as { playgroundView?: Editor; client?: { editorView: Editor } };
  const view = w.playgroundView ?? w.client!.editorView;
  const { from, to } = view.state.selection.main;
  if (from !== to) return false;
  const at = view.state.doc.lineAt(view.posAtDOM(line, 0));
  return from >= at.from && from <= at.to;
}

// Where `selectByTouch` tapped a page last: the line, and whether at its row's end
const taps = new WeakMap<Page, { readonly line: string; readonly atEnd: boolean }>();

/**
 * Text selected after a touch in the page, as a phone selects it (a long press, then its handles). The touch is at the
 * start of the first row of the needle's own line: a test selecting twice taps two places where it can, not one place
 * twice soon, which the browser takes for a double tap selecting a word (it did, the second tap within its time on a
 * quick run: a mark's `=` selected, no caret); and in a row, not at the middle of the line's box, which in a line
 * wrapped in an even number of rows is the edge between two (a tap there met SilverBullet's struck text's element and
 * left the caret where it was)
 */
async function selectByTouch(page: Page, needle: string): Promise<void> {
  await ready(page);
  const first = needle.split("\n")[0]!;
  // One line tapped again: away from the tap before, two at one place soon after one another being SilverBullet's double
  // tap after 3.0.1, its Browse mode (the row's end then, out of a selection in its middle: a tap in one keeps it)
  const last = taps.get(page);
  const atEnd = last?.line === first && !last.atEnd;
  taps.set(page, { line: first, atEnd });
  await lineBox(page, first);
  const line = page.locator(".cm-line", { hasText: first }).first();
  const at = await line.evaluate((line, atEnd) => {
    const range = line.ownerDocument.createRange();
    range.selectNodeContents(line);
    const boxes = [...range.getClientRects()].filter((box) => box.width > 0 && box.height > 0);
    const row = boxes[0]!;
    const right = Math.max(...boxes.filter((box) => box.top < row.bottom && box.bottom > row.top).map((box) => box.right));
    return { x: atEnd ? right - 4 : row.left + 4, y: row.top + row.height / 2 };
  }, atEnd);
  await page.touchscreen.tap(at.x, at.y);
  // The tap's caret taken by the editor first: the browser places it in the page's selection, which the editor reads
  // as that changes, a moment after the tap; selected before, the selection was lost to that caret. (No test comes
  // here with a caret in that line already, which would pass this at once.)
  await expect.poll(() => line.evaluate(caretIn)).toBe(true);
  // The toolbar is told the selection once it settles (SETTLE_MS after it is made) and draws its bar again then, its
  // items kept (a gesture begun on it before goes on: "its items kept as another selection settles …"); the docked bar
  // shown is what a person then sees and presses
  await page.evaluate((needle) => {
    type View = { state: { doc: { toString(): string } }; focus(): void; dispatch(spec: unknown): void };
    const w = window as unknown as { playgroundView?: View; client?: { editorView: View } };
    const view = w.playgroundView ?? w.client!.editorView;
    const from = view.state.doc.toString().indexOf(needle);
    if (from < 0) throw new Error(`not in the page: ${needle}`);
    view.focus();
    view.dispatch({ selection: { anchor: from, head: from + needle.length } });
  }, needle);
  await expect(docked(page)).toBeVisible();
}

test.describe("The toolbar's defaults on a phone", () => {
  test.use({ favorites: null });

  test("Touch's own: gesture buttons, the kin of each action on its swipes", async ({ page }) => {
    await selectByTouch(page, "some text");
    await expect(docked(page)).toBeVisible();
    const gestures = bar(page).getByTestId("swb-gesture");
    const of = (i: number) => gestures.nth(i).evaluate((b) => [(b as HTMLElement).dataset.swbGesture, (b as HTMLElement).dataset.swbUp ?? "", (b as HTMLElement).dataset.swbDown ?? ""]);
    await expect(gestures).toHaveCount(5);
    expect(await of(0)).toEqual(["formats.bold", "formats.italic", "formats.highlight"]);
    expect(await of(1)).toEqual(["formats.strikethrough", "", "formats.underline"]);
    expect(await of(2)).toEqual(["formats.link", "formats.wikiLink", ""]);
    expect(await of(3)).toEqual(["formats.code", "formats.codeBlock", ""]);
    // …, a swipe up SilverBullet's slash commands, a swipe down hiding the keyboard
    expect(await of(4)).toEqual(["actions.more", "actions.slashCommands", "actions.hideKeyboard"]);
    await expect(bar(page).locator('[data-swb-action^="formats.heading"], [data-swb-gesture^="formats.heading"]')).toHaveCount(0);
    await expect(barButton(page, "actions.turnInto")).toBeVisible();
    await expect(barButton(page, "actions.emoji")).toHaveCount(1);
  });

  test("Turn into pinned at the left end, … (a gesture button: swiped down, the keyboard hidden) at the right, out of what scrolls; Turn into as wide whatever it says, so nothing after it moves", async ({ page }) => {
    await selectByTouch(page, "some text");
    await expect(docked(page)).toBeVisible();
    const left = bar(page).getByTestId("swb-dock-pinned-left");
    const right = bar(page).getByTestId("swb-dock-pinned-right");
    await expect(left.locator("[data-swb-action]")).toHaveCount(1);
    await expect(left.locator('[data-swb-action="actions.turnInto"]')).toHaveAttribute("style", /--swb-width/);
    await expect(right.locator('[data-swb-gesture="actions.more"][data-swb-down="actions.hideKeyboard"]')).toHaveCount(1);
    await expect(bar(page).locator("[data-testid='swb-dock-items'] [data-swb-action='actions.turnInto'], [data-testid='swb-dock-items'] [data-swb-gesture='actions.more']")).toHaveCount(0);
    // Scrolled to its end: the pinned ones where they were
    const items = bar(page).getByTestId("swb-dock-items");
    const before = (await left.boundingBox())!;
    const first = (await bar(page).getByTestId("swb-gesture").first().boundingBox())!;
    await items.evaluate((e) => (e.scrollLeft = e.scrollWidth));
    expect((await left.boundingBox())!.x).toBe(before.x);
    // Another block's lines: Turn into says another, nothing after it moves
    await select(page, "Plain", 0);
    await selectByTouch(page, "Second item");
    await expect(barButton(page, "actions.turnInto")).toContainText("Bullet");
    // (Measured where it was, scrolled back: what scrolls may hold more than it shows, by a font's width)
    await items.evaluate((e) => (e.scrollLeft = 0));
    expect((await bar(page).getByTestId("swb-gesture").first().boundingBox())!.x).toBe(first.x);
  });

  test("its items kept as another selection settles: the same nodes, so a gesture begun on one goes on", async ({ page }) => {
    await selectByTouch(page, "some text");
    const gesture = bar(page).getByTestId("swb-gesture").first();
    await expect(gesture).toBeVisible();
    await gesture.evaluate((button) => void ((window as unknown as { swbTestKept?: Element }).swbTestKept = button));
    // (Selected with no tap: a second tap soon after the first, at the same place, would be a double tap's)
    await select(page, "Second item");
    // (Drawn for the new selection once it settled: Turn into says its block)
    await expect(barButton(page, "actions.turnInto")).toContainText("Bullet");
    expect(await gesture.evaluate((button) => button === (window as unknown as { swbTestKept?: Element }).swbTestKept && button.isConnected)).toBe(true);
  });
});

test.describe("The toolbar on a phone", () => {
  test("docked at the bottom across the window, each row a line of its own one under another, … at the last one's end", async ({ page }) => {
    await selectByTouch(page, "some text");
    await expect(docked(page)).toBeVisible();
    const box = (await bar(page).boundingBox())!;
    const view = page.viewportSize()!;
    expect(Math.round(box.x)).toBe(0);
    expect(Math.round(box.width)).toBe(view.width);
    // Right on the window's bottom edge: no line of the page showing under it
    expect(Math.abs(box.y + box.height - view.height)).toBeLessThan(0.5);
    const lines = bar(page).getByTestId("swb-dock-line");
    await expect(lines).toHaveCount(2);
    await expect(lines.first().locator("[data-swb-action]")).toHaveCount(1);
    await expect(lines.first().locator('[data-swb-action="actions.turnInto"]')).toBeVisible();
    await expect(lines.last().locator('[data-swb-action="actions.more"]')).toBeVisible();
    // One under the other
    expect((await lines.first().boundingBox())!.y + (await lines.first().boundingBox())!.height).toBeLessThanOrEqual((await lines.last().boundingBox())!.y + 0.5);
    // A tap applies to the selection
    await barButton(page, "formats.bold").tap();
    await expect.poll(() => text(page)).toContain("Select **some text** in this page");
  });

  test("shown as soon as you write, nothing selected: its buttons the formats around the cursor; it stays as you type, goes as the text is left", async ({ page }) => {
    const line = await lineBox(page, "Select some text");
    await page.touchscreen.tap(line.x + 4, line.y + line.height / 2);
    // (The tap done first, the editor focused and the toolbar docked for it: a caret put before put back by the tap's own)
    await expect(page.locator(".cm-content")).toBeFocused();
    await expect(docked(page)).toBeVisible();
    await caret(page, "bold**", 2);
    await expect(barButton(page, "formats.bold")).toHaveAttribute("aria-pressed", "true");
    await caret(page, "Plain paragraph one", 3);
    await expect(barButton(page, "formats.bold")).toHaveAttribute("aria-pressed", "false");
    await page.keyboard.type("x");
    await expect.poll(() => text(page)).toContain("Plaxin paragraph one");
    await expect(bar(page)).toBeVisible();
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await expect(bar(page)).toBeHidden();
  });

  test("SilverBullet's space tree opened over the page: the docked toolbar, which lay over its last items, gone while it is open; closed, back as the text is written in", async ({ page }) => {
    test.skip(!onSilverBullet, "SilverBullet's own panel");
    const line = await lineBox(page, "Select some text");
    await page.touchscreen.tap(line.x + 4, line.y + line.height / 2);
    await expect(docked(page)).toBeVisible();
    const dockedBox = (await bar(page).boundingBox())!;
    expect(await runSilverBulletCommand(page, "Navigate: Tree")).toBe(true);
    const tree = page.locator(".sb-nav-root");
    await expect(tree).toBeVisible();
    // (Where the toolbar was the tree lies now: else this test tests nothing)
    const panel = (await tree.boundingBox())!;
    expect(dockedBox.x < panel.x + panel.width && dockedBox.y < panel.y + panel.height && dockedBox.y + dockedBox.height > panel.y).toBe(true);
    await expect(bar(page)).toHaveCount(0);
    const close = (await tree.getByRole("button", { name: "Close", exact: true }).boundingBox())!;
    await page.touchscreen.tap(close.x + close.width / 2, close.y + close.height / 2);
    await expect(tree).toBeHidden();
    const again = await lineBox(page, "Select some text");
    // (Away from the first tap: not a double tap, SilverBullet's Browse mode after 3.0.1)
    await page.touchscreen.tap(again.x + 60, again.y + 10);
    await expect(docked(page)).toBeVisible();
  });

  test("Turn into opens its choices in the popup over it, its search focused (the keyboard stays, the system's menu goes); a choice turns the lines", async ({ page }) => {
    await selectByTouch(page, "First item\n- Second item");
    await barButton(page, "actions.turnInto").tap();
    await expect(popup(page)).toBeVisible();
    await expect(page.getByTestId("swb-menu")).toHaveCount(0);
    await expect(popup(page).getByTestId("swb-back")).toHaveText("Turn into");
    await expect(popup(page).getByRole("combobox", { name: "Search actions" })).toBeFocused();
    expect((await popup(page).boundingBox())!.y + (await popup(page).boundingBox())!.height).toBeLessThanOrEqual((await bar(page).boundingBox())!.y);
    await popup(page).locator('[data-swb-action="formats.numbered"]').tap();
    await expect.poll(() => text(page)).toContain("1. First item\n2. Second item");
  });

  test("Turn into again closes its choices, the editor its selection back", async ({ page }) => {
    await selectByTouch(page, "some text");
    await barButton(page, "actions.turnInto").tap();
    await expect(popup(page)).toBeVisible();
    await barButton(page, "actions.turnInto").tap();
    await expect(popup(page)).toBeHidden();
    await expect(page.locator(".cm-content")).toBeFocused();
    expect(await selected(page)).toBe("some text");
    await expect(bar(page)).toBeVisible();
  });

  test("Hide the keyboard: the keyboard hidden, the selection kept as it is, the toolbar staying; a tap in the text brings it back", async ({ page }) => {
    await selectByTouch(page, "some text");
    await barButton(page, "actions.more").tap();
    await popup(page).getByRole("combobox", { name: "Search actions" }).fill("keyboard");
    await popup(page).locator('[data-swb-action="actions.hideKeyboard"]').tap();
    const policy = () => page.evaluate(() => (document.querySelector(".cm-content") as HTMLElement & { virtualKeyboardPolicy?: string }).virtualKeyboardPolicy);
    await expect.poll(policy).toBe("manual");
    await expect(page.locator(".cm-content")).toBeFocused();
    expect(await selected(page)).toBe("some text");
    // Shown selected too: the page's selection, not only the editor's own
    await expect.poll(() => page.evaluate(() => document.getSelection()?.toString())).toBe("some text");
    await expect(bar(page)).toBeVisible();
    const line = await lineBox(page, "Plain paragraph one");
    await page.touchscreen.tap(line.x + 20, line.y + line.height / 2);
    await expect.poll(policy).toBe("auto");
  });

  test("the list of every action opens over it", async ({ page }) => {
    await selectByTouch(page, "some text");
    await barButton(page, "actions.more").tap();
    await expect(popup(page)).toBeVisible();
    const toolbar = (await bar(page).boundingBox())!;
    const list = (await popup(page).boundingBox())!;
    expect(list.y + list.height).toBeLessThanOrEqual(toolbar.y);
    expect(list.y).toBeGreaterThanOrEqual(0);
    // What is typed finds fewer: shorter from the top, its bottom staying by the toolbar
    await page.keyboard.type("bold");
    await expect.poll(async () => (await popup(page).boundingBox())!.height).toBeLessThan(list.height);
    const found = (await popup(page).boundingBox())!;
    expect(found.height).toBeLessThan(list.height);
    expect(Math.abs(found.y + found.height - (list.y + list.height))).toBeLessThan(1);
  });

  test("the list of every action stays open as a finger scrolls the page beside it, and closes as a finger taps there", async ({ page }) => {
    await selectByTouch(page, "some text");
    await barButton(page, "actions.more").tap();
    await expect(popup(page)).toBeVisible();
    // (Fewer found: room over it, its bottom staying by the toolbar)
    await page.keyboard.type("bold");
    const bold = popup(page).locator('[data-swb-action="formats.bold"]');
    await expect(bold).toBeVisible();
    const found = (await popup(page).boundingBox())!;
    const content = (await page.locator(".cm-content").boundingBox())!;
    const top = Math.max(content.y, 0) + 8;
    expect(found.y - top).toBeGreaterThan(60);
    const x = content.x + content.width / 2;
    // A finger moved over the page beside it, as a scroll
    await swipe(page, x, found.y - 20, x, top + 10);
    await expect(popup(page)).toBeVisible();
    await expect(bold).toBeVisible();
    // A tap there: closed
    await page.touchscreen.tap(x, top + 10);
    await expect(popup(page)).toHaveCount(0);
  });

  test("the list of every action or an action's panel open, a selection made in the text with no tap (a long press's): closed, the toolbar by the selection", async ({ page }) => {
    await selectByTouch(page, "some text");
    await barButton(page, "actions.more").tap();
    await expect(popup(page)).toBeVisible();
    // (A long press selects a word, the focus going to the text, and sends no click: made here by the editor's own
    // selection, as Chrome's emulation makes no long press's selection)
    await select(page, "Plain paragraph one.");
    await expect(popup(page)).toHaveCount(0);
    await expect(bar(page)).toBeVisible();
    await expect(barButton(page, "actions.turnInto")).toBeVisible();
    expect(await selected(page)).toBe("Plain paragraph one.");
    // An action's panel (the emoji picker) alike: closed, not left over the toolbar drawn by the new selection
    await barButton(page, "actions.more").tap();
    await popup(page).getByRole("combobox", { name: "Search actions" }).fill("emoji");
    await page.keyboard.press("Enter");
    const panel = page.getByTestId("swb-panel").filter({ visible: true });
    await expect(panel.getByTestId("swi-field")).toBeFocused();
    await select(page, "some text");
    await expect(panel).toHaveCount(0);
    await expect(bar(page)).toBeVisible();
    expect(await selected(page)).toBe("some text");
  });

  test("a gesture button docked: a tap runs its first action, a swipe up its second; a swipe sideways runs nothing", async ({ page }) => {
    await addGesture(page, "bold", "italic");
    // (Selected again by touch: the same selection made anew)
    await select(page, "Plain", 0);
    await selectByTouch(page, "some text");
    await expect(docked(page)).toBeVisible();
    await gestureButton(page).scrollIntoViewIfNeeded();
    const box = (await gestureButton(page).boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await swipe(page, x, y, x, y - box.height);
    await expect.poll(() => text(page)).toContain("Select _some text_ in this page");
    await selectByTouch(page, "some text");
    await gestureButton(page).tap();
    await expect.poll(() => text(page)).toContain("Select _**some text**_ in this page");
    const before = await text(page);
    await selectByTouch(page, "some text");
    const at = (await gestureButton(page).boundingBox())!;
    await swipe(page, at.x + at.width / 2, at.y + at.height / 2, at.x + at.width / 2 + 120, at.y + at.height / 2 - 4);
    // Tapped after it, the tap's bold alone: the swipe's events are handled before the tap's, so had it run bold, the
    // two would leave the text as it was
    await gestureButton(page).tap();
    await expect.poll(() => text(page)).toBe(before.replace("_**some text**_", "_some text_"));
  });

  test("the settings' search of actions stays in view with its list as the keyboard takes the window's bottom", async ({ page }) => {
    await selectByTouch(page, "some text");
    await barButton(page, "actions.more").tap();
    await popup(page).getByRole("combobox", { name: "Search actions" }).fill("settings");
    await popup(page).locator('[data-testid="swb-popup-tool"][data-swb-action="actions.settings"]').tap();
    const dialog = page.getByRole("dialog", { name: "Silverware Toolbar settings" });
    await dialog.locator('[data-swb-tab="toolbars"]').tap();
    await dialog.locator('[data-swb-row="1"] [data-testid="swb-settings-add"]').tap();
    await expect(dialog.getByTestId("swb-settings-pick-field")).toBeFocused();
    // The keyboard: the view half as tall (the emulation shows none)
    const view = page.viewportSize()!;
    await page.setViewportSize({ width: view.width, height: Math.round(view.height / 2) });
    const list = dialog.getByTestId("swb-settings-pick-list");
    await expect.poll(async () => {
      const box = (await list.boundingBox())!;
      return box.y >= 0 && box.y + Math.min(box.height, 120) <= view.height / 2;
    }).toBe(true);
    await expect.poll(async () => (await dialog.boundingBox())!.height).toBeLessThanOrEqual(view.height / 2 + 1);
  });

  test("by finger the list used for Touch shows; another given Touch shows in its place, and the dialog opens on it", async ({ page }) => {
    const openSettings = async () => {
      await barButton(page, "actions.more").tap();
      await popup(page).getByRole("combobox", { name: "Search actions" }).fill("settings");
      await popup(page).locator('[data-testid="swb-popup-tool"][data-swb-action="actions.settings"]').tap();
      await page.getByRole("dialog", { name: "Silverware Toolbar settings" }).locator('[data-swb-tab="toolbars"]').tap();
    };
    await selectByTouch(page, "some text");
    await openSettings();
    const dialog = page.getByRole("dialog", { name: "Silverware Toolbar settings" });
    // A copy of the one shown, without Bold, given Touch
    await dialog.getByTestId("swb-settings-toolbar-duplicate").tap();
    await dialog.locator('[data-swb-item="1:0"] [data-testid="swb-settings-remove"]').tap();
    await dialog.locator('[data-testid="swb-settings-toolbar-use"][data-swb-use="touch"]').tap();
    await dialog.getByTestId("swb-settings-save").tap();
    await expect(dialog).toHaveCount(0);
    await select(page, "Plain", 0);
    await selectByTouch(page, "some text");
    await expect(barButton(page, "formats.italic")).toBeVisible();
    await expect(barButton(page, "formats.bold")).toHaveCount(0);
    // Opened by finger: on the list Touch shows
    await openSettings();
    await expect(dialog.locator('[data-testid="swb-settings-toolbar-tab"][aria-checked="true"] [data-testid="swb-settings-toolbar-tab-name"]')).toHaveText("Test touch copy");
    await expect(dialog.locator('[data-swb-items="1"] [data-testid="swb-settings-item-name"]').first()).toHaveText("Italic");
  });

  test("a shade at each end it scrolls further to, gone at its ends", async ({ page }) => {
    // Narrow enough for the second row's line to scroll
    await page.setViewportSize({ width: 240, height: page.viewportSize()!.height });
    await selectByTouch(page, "some text");
    // (The second row's line: the longer one; the first, Turn into alone, does not scroll)
    const scroll = bar(page).getByTestId("swb-dock-scroll").last();
    await expect(scroll.getByTestId("swb-dock-shade-right")).toHaveCSS("opacity", "1");
    await expect(scroll.getByTestId("swb-dock-shade-left")).toHaveCSS("opacity", "0");
    await expect(bar(page).getByTestId("swb-dock-scroll").first().getByTestId("swb-dock-shade-right")).toHaveCSS("opacity", "0");
    const items = bar(page).getByTestId("swb-dock-items").last();
    await items.evaluate((e) => (e.scrollLeft = 30));
    await expect(scroll.getByTestId("swb-dock-shade-left")).toHaveCSS("opacity", "1");
    await expect(scroll.getByTestId("swb-dock-shade-right")).toHaveCSS("opacity", "1");
    await items.evaluate((e) => (e.scrollLeft = e.scrollWidth));
    await expect(scroll.getByTestId("swb-dock-shade-right")).toHaveCSS("opacity", "0");
  });

  test("scrolled sideways, it stays so as the text is tapped and the toolbar is drawn anew", async ({ page }) => {
    await page.setViewportSize({ width: 240, height: page.viewportSize()!.height });
    await selectByTouch(page, "some text");
    const items = bar(page).getByTestId("swb-dock-items").last();
    await items.evaluate((e) => (e.scrollLeft = 20));
    await expect.poll(() => items.evaluate((e) => e.scrollLeft)).toBe(20);
    // A tap elsewhere in the text (near the paragraph's start, in view): the caret moved, the toolbar shown anew for it
    // (Away from the tap before it: two at one place are SilverBullet's double tap after 3.0.1, its Browse mode)
    const line = await lineBox(page, "in this page");
    await page.touchscreen.tap(line.x + 60, line.y + 10);
    await expect(bar(page)).toBeVisible();
    await page.waitForTimeout(300);
    // (As far as it goes now: what the line holds may be a little narrower for the text tapped)
    const [left, most] = await bar(page).getByTestId("swb-dock-items").last().evaluate((e) => [e.scrollLeft, e.scrollWidth - e.clientWidth]);
    expect(left).toBe(Math.min(20, most));
    expect(left).toBeGreaterThan(0);
  });

  test("over the on-screen keyboard where it overlays the page (SilverBullet's keyboard bar off), else over that bar, both as they come and go", async ({ page }) => {
    // The VirtualKeyboard API as SilverBullet sets it on a phone (overlaysContent: the window keeps its size);
    // the emulation shows no keyboard, so its rectangle is given
    // (Before the toolbar starts: it listens to it then)
    await page.addInitScript(() => {
      // Its rectangle as the window is laid out (none yet as this runs)
      const keyboard = Object.assign(new EventTarget(), { overlaysContent: true, shown: true });
      Object.defineProperty(keyboard, "boundingRect", { get: () => (keyboard.shown ? new DOMRect(0, innerHeight - 300, innerWidth, 300) : new DOMRect(0, innerHeight, innerWidth, 0)) });
      Object.defineProperty(navigator, "virtualKeyboard", { value: keyboard, configurable: true });
    });
    await page.reload();
    await ready(page);
    await selectByTouch(page, "some text");
    await expect(docked(page)).toBeVisible();
    // Its line: the keyboard's top, or SilverBullet's keyboard bar's where it shows (SilverBullet lays it over the
    // keyboard by the same API)
    const line = (keyboardTop: string) =>
      page.evaluate((top) => {
        const own = document.querySelector(".sb-keyboard-bar")?.getBoundingClientRect();
        return Math.round(own && own.height > 0 ? own.top : top === "shown" ? innerHeight - 300 : innerHeight);
      }, keyboardTop);
    const bottomOf = async () => {
      const box = (await bar(page).boundingBox())!;
      return Math.round(box.y + box.height);
    };
    await expect.poll(async () => (await bottomOf()) - (await line("shown"))).toBe(0);
    expect(await bottomOf()).toBeLessThan(page.viewportSize()!.height - 250);
    // The keyboard going: told by geometrychange, the toolbar at the window's bottom
    await page.evaluate(() => {
      const keyboard = (navigator as unknown as { virtualKeyboard: EventTarget & { shown: boolean } }).virtualKeyboard;
      keyboard.shown = false;
      keyboard.dispatchEvent(new Event("geometrychange"));
    });
    await expect.poll(async () => (await bottomOf()) - (await line("gone"))).toBe(0);
  });

  test("SilverBullet's keyboard bar put in while it is docked, and taken out: over it, and back, no event telling it", async ({ page }) => {
    await selectByTouch(page, "some text");
    await expect(docked(page)).toBeVisible();
    const bottomOf = async () => {
      const box = (await bar(page).boundingBox())!;
      return Math.round(box.y + box.height);
    };
    const bottom = page.viewportSize()!.height;
    await expect.poll(bottomOf).toBe(bottom);
    await page.evaluate(() => {
      const keyboardBar = document.createElement("div");
      keyboardBar.className = "sb-keyboard-bar";
      keyboardBar.style.cssText = "position: fixed; left: 0; right: 0; bottom: 0; height: 44px";
      document.body.append(keyboardBar);
    });
    // Its top as laid out (SilverBullet's CSS styles the class too)
    const top = await page.evaluate(() => Math.round(document.querySelector(".sb-keyboard-bar")!.getBoundingClientRect().top));
    expect(top).toBeLessThan(bottom);
    await expect.poll(bottomOf).toBe(top);
    await page.evaluate(() => document.querySelector(".sb-keyboard-bar")?.remove());
    await expect.poll(bottomOf).toBe(bottom);
  });

  test("on the bottom of SilverBullet's view where it pins it above the keyboard (its bar off), as it measures it anew @playground", async ({ page }) => {
    // SilverBullet's root pinned above the keyboard (client/lib/keyboard_viewport.ts), as on a phone with it up
    await page.evaluate(() => {
      document.documentElement.classList.add("sb-viewport-tracked");
      document.documentElement.style.setProperty("--sb-viewport-height", "500px");
      const root = document.createElement("div");
      root.id = "sb-root";
      root.style.cssText = "position: fixed; left: 0; right: 0; top: 0; height: var(--sb-viewport-height); pointer-events: none";
      document.body.append(root);
    });
    await selectByTouch(page, "some text");
    await expect(docked(page)).toBeVisible();
    const bottomOf = async () => {
      const box = (await bar(page).boundingBox())!;
      return Math.round(box.y + box.height);
    };
    await expect.poll(bottomOf).toBe(500);
    // The keyboard gone: measured anew, no other event
    await page.evaluate(() => document.documentElement.style.setProperty("--sb-viewport-height", `${innerHeight}px`));
    await expect.poll(bottomOf).toBe(page.viewportSize()!.height);
  });

  test("over SilverBullet's keyboard bar where it shows", async ({ page }) => {
    // SilverBullet's bar over the keyboard (its main; client/components/keyboard_bar.tsx), as it is laid out at the window's bottom
    await page.evaluate(() => {
      const keyboardBar = document.createElement("div");
      keyboardBar.className = "sb-keyboard-bar";
      keyboardBar.style.cssText = "position: fixed; left: 0; right: 0; bottom: 0; height: 44px";
      document.body.append(keyboardBar);
    });
    await selectByTouch(page, "some text");
    const toolbar = (await bar(page).boundingBox())!;
    const keyboardBar = (await page.locator(".sb-keyboard-bar").boundingBox())!;
    expect(Math.abs(toolbar.y + toolbar.height - keyboardBar.y)).toBeLessThanOrEqual(1);
  });
});

test.describe("The settings by finger", () => {
  test("a finger moved over the favourites scrolls them; held a moment on an item, it drags it", async ({ page }) => {
    // Low enough for the favourites to scroll
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 520 });
    await selectByTouch(page, "some text");
    await barButton(page, "actions.more").tap();
    await popup(page).getByRole("combobox", { name: "Search actions" }).fill("settings");
    await popup(page).locator('[data-testid="swb-popup-tool"][data-swb-action="actions.settings"]').tap();
    const dialog = page.getByRole("dialog", { name: "Silverware Toolbar settings" });
    await dialog.locator('[data-swb-tab="toolbars"]').tap();
    const body = dialog.getByTestId("swb-settings-body");
    // Moved at once on an item in view (the first row's): the list scrolls, nothing taken (moves a frame apart, as a
    // finger's: Chrome scrolls by them)
    const first = dialog.locator('[data-swb-item="0:0"] [data-testid="swb-settings-item-icon"]');
    await first.scrollIntoViewIfNeeded();
    const before = await body.evaluate((e) => e.scrollTop);
    const box = (await first.boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    const fling = await page.context().newCDPSession(page);
    await fling.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let i = 1; i <= 15; i++) {
      await fling.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - i * 10 }] });
      await page.waitForTimeout(16);
    }
    await fling.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await fling.detach();
    await expect.poll(() => body.evaluate((e) => e.scrollTop)).toBeGreaterThan(before);
    await expect(page.getByTestId("swb-settings-ghost")).toHaveCount(0);
    await expect(dialog.locator('[data-swb-items="1"] [data-testid="swb-settings-item-name"]')).toHaveText(["Bold", "Italic", "Code", "Separator", "Link", "Highlight", "Separator", "Every action"]);
    // Held on Bold: taken, and moved past Italic beside it (the scroll's momentum over first: a touch then stops it)
    const settled = async () => {
      let last = -1;
      await expect.poll(async () => {
        const now = await body.evaluate((e) => e.scrollTop);
        const still = now === last;
        last = now;
        return still;
      }, { intervals: [150] }).toBe(true);
    };
    await settled();
    // (Click's items show their icon alone: pressed there)
    const bold = dialog.locator('[data-swb-item="1:0"] [data-testid="swb-settings-item-icon"]');
    await bold.scrollIntoViewIfNeeded();
    await settled();
    const from = (await bold.boundingBox())!;
    const past = (await dialog.locator('[data-swb-item="1:1"]').boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    const at = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
    const to = { x: past.x + past.width - 4, y: past.y + past.height / 2 };
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] });
    await expect(page.getByTestId("swb-settings-ghost")).toHaveCount(1);
    for (let i = 1; i <= 10; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: at.x + ((to.x - at.x) * i) / 10, y: at.y + ((to.y - at.y) * i) / 10 }] });
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await cdp.detach();
    await expect(dialog.locator('[data-swb-items="1"] [data-testid="swb-settings-item-name"]').first()).toHaveText("Italic");
    await expect(dialog.locator('[data-swb-items="1"] [data-testid="swb-settings-item-name"]').nth(1)).toHaveText("Bold");
  });
});

test.describe("A grid's cell by finger", () => {
  const GRID = "# Grid\n\n<grid>\n<cell>\n\nLeft text in a cell\n\n</cell>\n<cell>\n\nRight cell\n\n</cell>\n</grid>\n";
  const cellEditor = (page: Page) => page.locator("#sb-main [data-testid='swl-grid-editor']");
  const cellText = (page: Page): Promise<string> =>
    cellEditor(page).evaluate((root: HTMLElement) => {
      const content = root.shadowRoot?.querySelector(".cm-content") as (Element & { cmTile?: { view?: { state: { doc: { toString(): string } } } } }) | null;
      return content?.cmTile?.view?.state.doc.toString() ?? "";
    });

  test("… tapped, Open Command Palette tapped in its popup, Show actions tapped in SilverBullet's palette: bold acts on the cell, not the page", async ({ page }) => {
    test.skip(!onSilverBullet, "the grid, the editor and the command palette are SilverBullet's and its plugins'");
    await page.evaluate((grid) => {
      const view = (window as unknown as { client: { editorView: { state: { doc: { length: number } }; dispatch(spec: unknown): void } } }).client.editorView;
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: grid } });
    }, GRID);
    await editorLoaded(page);
    await page.locator("#sb-main [data-testid='swl-grid-cell']").first().tap();
    await expect(cellEditor(page).locator(".cm-content")).toBeVisible();
    await page.keyboard.press("Control+Home");
    await page.keyboard.press("Shift+End");
    await barButton(page, "actions.more").tap();
    await expect(popup(page)).toBeVisible();
    await popup(page).getByRole("combobox", { name: "Search actions" }).fill("Open Command Palette");
    await popup(page).locator('[data-swb-action="commands.Open Command Palette"]').tap();
    // (SilverBullet focuses a hidden field of its own first on a phone, so the keyboard stays, then its palette)
    const palette = page.locator(".sb-nav-root-modal .sb-nav-input");
    await expect(palette).toBeFocused();
    await expect(cellEditor(page)).toHaveCount(1);
    await palette.fill("Silverware Toolbar: Show actions");
    await page.locator(".sb-nav-root-modal").getByText("Silverware Toolbar: Show actions", { exact: true }).tap();
    await expect(popup(page)).toBeVisible();
    await expect(cellEditor(page)).toHaveCount(1);
    await popup(page).getByRole("combobox", { name: "Search actions" }).fill("bold");
    await popup(page).locator('[data-swb-action="formats.bold"]').tap();
    await expect.poll(() => cellText(page)).toBe("**Left text in a cell**");
    // Nothing in the page until the cell is left; then the cell's text written there
    expect(await text(page)).toBe(GRID);
    await page.keyboard.press("Escape");
    await expect(cellEditor(page)).toHaveCount(0);
    await expect.poll(() => text(page)).toContain("<cell>\n\n**Left text in a cell**\n\n</cell>");
  });
});
