// The toolbar on a phone (the "touch" project: a Pixel 7): text selected by touch docks it at the bottom, over the keyboard
import type { Page } from "@playwright/test";
import { runSilverBulletCommand } from "../../scripts/ui-test-helpers.ts";
import { addGesture, bar, barButton, caret, editorLoaded, expect, gestureButton, lineBox, onSilverBullet, popup, ready, select, selected, test, text } from "./helpers.ts";

/**
 * A finger moved from one point to another, held there and lifted, as Chrome gets it (Playwright's touchscreen only
 * taps). Held, so Chrome starts no fling as it is lifted: a tap soon after would stop that fling and Chrome would drop
 * the tap (no click). The events are stamped a frame apart and the hold a while, in the past, as no real time passes.
 */
async function swipe(page: Page, x: number, y: number, toX: number, toY: number, steps = 10): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const frame = 0.016;
  const hold = 0.2;
  const start = Date.now() / 1000 - (steps * frame + hold) - 1;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }], timestamp: start });
  for (let i = 1; i <= steps; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + ((toX - x) * i) / steps, y: y + ((toY - y) * i) / steps }], timestamp: start + i * frame });
  }
  const end = start + steps * frame + hold;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: toX, y: toY }], timestamp: end });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [], timestamp: end });
  await cdp.detach();
}

/**
 * Whether the editor's selection is a caret in the line at the point (in the page, so its helpers are not at hand).
 * The line, not the place: where SilverBullet hides a format's marks (`~~` and the like) the browser's caret and
 * `posAtCoords` differ by them, and the marks shown once the caret is by them move the text.
 */
function caretAt(at: { x: number; y: number }): boolean {
  type Editor = {
    state: { doc: { lineAt(pos: number): { from: number; to: number } }; selection: { main: { from: number; to: number } } };
    posAtCoords(point: { x: number; y: number }): number | null;
  };
  const w = window as unknown as { playgroundView?: Editor; client?: { editorView: Editor } };
  const view = w.playgroundView ?? w.client!.editorView;
  const { from, to } = view.state.selection.main;
  const pos = view.posAtCoords(at);
  if (from !== to || pos === null) return false;
  const line = view.state.doc.lineAt(pos);
  return from >= line.from && from <= line.to;
}

/** Text selected after a touch in the page, as a phone selects it (a long press, then its handles) */
async function selectByTouch(page: Page, needle: string): Promise<void> {
  const line = await lineBox(page, "in this page");
  const at = { x: line.x + 4, y: line.y + line.height / 2 };
  await page.touchscreen.tap(at.x, at.y);
  // The tap's caret taken by the editor first: the browser places it in the page's selection, which the editor reads
  // as that changes, a moment after the tap; selected before, the selection was lost to that caret. (No test comes
  // here with a caret in that line already, which would pass this at once.)
  await expect.poll(() => page.evaluate(caretAt, at)).toBe(true);
  // The toolbar is told the selection once it settles (SETTLE_MS after it is made) and draws its bar anew then (the
  // docked bar, shown already while writing, its lines replaced), which would end a gesture begun on it before: that
  // drawing waited for. Watched from the selection on, in the task that makes it (a drawing for the tap's caret, still
  // to come, reads the selection then and draws nothing; one before it is not counted)
  await ready(page);
  await page.evaluate((needle) => {
    type View = { state: { doc: { toString(): string } }; focus(): void; dispatch(spec: unknown): void };
    const w = window as unknown as { playgroundView?: View; client?: { editorView: View }; swbTestDrawn?: boolean };
    const view = w.playgroundView ?? w.client!.editorView;
    const from = view.state.doc.toString().indexOf(needle);
    if (from < 0) throw new Error(`not in the page: ${needle}`);
    w.swbTestDrawn = false;
    const drawn = new MutationObserver((records) => {
      const bar = (node: Node) => node instanceof Element && node.classList.contains("swb-bar");
      if (!records.some((record) => bar(record.target) || [...record.addedNodes].some(bar))) return;
      w.swbTestDrawn = true;
      drawn.disconnect();
    });
    drawn.observe(document.body, { childList: true, subtree: true });
    view.focus();
    view.dispatch({ selection: { anchor: from, head: from + needle.length } });
  }, needle);
  await page.waitForFunction(() => (window as unknown as { swbTestDrawn?: boolean }).swbTestDrawn === true);
}

test.describe("The toolbar's defaults on a phone", () => {
  test.use({ favorites: null });

  test("Touch's own: gesture buttons, the kin of each action on its swipes", async ({ page }) => {
    await selectByTouch(page, "some text");
    await expect(bar(page)).toHaveClass(/swb-docked/);
    const gestures = bar(page).locator(".swb-gesture");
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
    await expect(bar(page)).toHaveClass(/swb-docked/);
    const left = bar(page).locator(".swb-dock-pinned-left");
    const right = bar(page).locator(".swb-dock-pinned-right");
    await expect(left.locator("[data-swb-action]")).toHaveCount(1);
    await expect(left.locator('[data-swb-action="actions.turnInto"]')).toHaveClass(/swb-fixed/);
    await expect(right.locator('[data-swb-gesture="actions.more"][data-swb-down="actions.hideKeyboard"]')).toHaveCount(1);
    await expect(bar(page).locator(".swb-dock-items [data-swb-action='actions.turnInto'], .swb-dock-items [data-swb-gesture='actions.more']")).toHaveCount(0);
    // Scrolled to its end: the pinned ones where they were
    const items = bar(page).locator(".swb-dock-items");
    const before = (await left.boundingBox())!;
    const first = (await bar(page).locator(".swb-gesture").first().boundingBox())!;
    await items.evaluate((e) => (e.scrollLeft = e.scrollWidth));
    expect((await left.boundingBox())!.x).toBe(before.x);
    // Another block's lines: Turn into says another, nothing after it moves
    await select(page, "Plain", 0);
    await selectByTouch(page, "Second item");
    await expect(barButton(page, "actions.turnInto")).toContainText("Bullet");
    // (Measured where it was, scrolled back: what scrolls may hold more than it shows, by a font's width)
    await items.evaluate((e) => (e.scrollLeft = 0));
    expect((await bar(page).locator(".swb-gesture").first().boundingBox())!.x).toBe(first.x);
  });
});

test.describe("The toolbar on a phone", () => {
  test("docked at the bottom across the window, each row a line of its own one under another, … at the last one's end", async ({ page }) => {
    await selectByTouch(page, "some text");
    await expect(bar(page)).toHaveClass(/swb-docked/);
    const box = (await bar(page).boundingBox())!;
    const view = page.viewportSize()!;
    expect(Math.round(box.x)).toBe(0);
    expect(Math.round(box.width)).toBe(view.width);
    // Right on the window's bottom edge: no line of the page showing under it
    expect(Math.abs(box.y + box.height - view.height)).toBeLessThan(0.5);
    const lines = bar(page).locator(".swb-dock-line");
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
    await expect(bar(page)).toHaveClass(/swb-docked/);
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
    await expect(bar(page)).toHaveClass(/swb-docked/);
    const docked = (await bar(page).boundingBox())!;
    expect(await runSilverBulletCommand(page, "Navigate: Tree")).toBe(true);
    const tree = page.locator(".sb-nav-root");
    await expect(tree).toBeVisible();
    // (Where the toolbar was the tree lies now: else this test tests nothing)
    const panel = (await tree.boundingBox())!;
    expect(docked.x < panel.x + panel.width && docked.y < panel.y + panel.height && docked.y + docked.height > panel.y).toBe(true);
    await expect(bar(page)).toHaveCount(0);
    const close = (await tree.getByRole("button", { name: "Close", exact: true }).boundingBox())!;
    await page.touchscreen.tap(close.x + close.width / 2, close.y + close.height / 2);
    await expect(tree).toBeHidden();
    const again = await lineBox(page, "Select some text");
    await page.touchscreen.tap(again.x + 4, again.y + again.height / 2);
    await expect(bar(page)).toHaveClass(/swb-docked/);
  });

  test("Turn into opens its choices in the popup over it, its search focused (the keyboard stays, the system's menu goes); a choice turns the lines", async ({ page }) => {
    await selectByTouch(page, "First item\n- Second item");
    await barButton(page, "actions.turnInto").tap();
    await expect(popup(page)).toBeVisible();
    await expect(page.locator(".swb-menu.swb-visible")).toHaveCount(0);
    await expect(popup(page).locator(".swb-back")).toHaveText("Turn into");
    await expect(popup(page).locator(".swb-search-field")).toBeFocused();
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
    await popup(page).locator(".swb-search-field").fill("keyboard");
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
    await popup(page).locator(".swb-search-field").fill("emoji");
    await page.keyboard.press("Enter");
    const panel = page.locator(".swb-panel.swb-visible");
    await expect(panel.locator(".swi-field")).toBeFocused();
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
    await expect(bar(page)).toHaveClass(/swb-docked/);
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
    await popup(page).locator(".swb-search-field").fill("settings");
    await popup(page).locator('.swb-popup-tool[data-swb-action="actions.settings"]').tap();
    const dialog = page.locator(".swb-settings");
    await dialog.locator('[data-swb-tab="toolbars"]').tap();
    await dialog.locator('[data-swb-row="1"] .swb-settings-add').tap();
    await expect(dialog.locator(".swb-settings-pick-field")).toBeFocused();
    // The keyboard: the view half as tall (the emulation shows none)
    const view = page.viewportSize()!;
    await page.setViewportSize({ width: view.width, height: Math.round(view.height / 2) });
    const list = dialog.locator(".swb-settings-pick-list");
    await expect.poll(async () => {
      const box = (await list.boundingBox())!;
      return box.y >= 0 && box.y + Math.min(box.height, 120) <= view.height / 2;
    }).toBe(true);
    await expect.poll(async () => (await dialog.boundingBox())!.height).toBeLessThanOrEqual(view.height / 2 + 1);
  });

  test("by finger the list used for Touch shows; another given Touch shows in its place, and the dialog opens on it", async ({ page }) => {
    const openSettings = async () => {
      await barButton(page, "actions.more").tap();
      await popup(page).locator(".swb-search-field").fill("settings");
      await popup(page).locator('.swb-popup-tool[data-swb-action="actions.settings"]').tap();
      await page.locator(".swb-settings").locator('[data-swb-tab="toolbars"]').tap();
    };
    await selectByTouch(page, "some text");
    await openSettings();
    const dialog = page.locator(".swb-settings");
    // A copy of the one shown, without Bold, given Touch
    await dialog.locator(".swb-settings-toolbar-duplicate").tap();
    await dialog.locator('[data-swb-item="1:0"] .swb-settings-remove').tap();
    await dialog.locator('.swb-settings-toolbar-use[data-swb-use="touch"]').tap();
    await dialog.locator(".swb-settings-save").tap();
    await expect(dialog).toHaveCount(0);
    await select(page, "Plain", 0);
    await selectByTouch(page, "some text");
    await expect(barButton(page, "formats.italic")).toBeVisible();
    await expect(barButton(page, "formats.bold")).toHaveCount(0);
    // Opened by finger: on the list Touch shows
    await openSettings();
    await expect(dialog.locator('.swb-settings-toolbar-tab[aria-checked="true"] .swb-settings-toolbar-tab-name')).toHaveText("Test touch copy");
    await expect(dialog.locator('[data-swb-items="1"] .swb-settings-item-name').first()).toHaveText("Italic");
  });

  test("a shade at each end it scrolls further to, gone at its ends", async ({ page }) => {
    // Narrow enough for the second row's line to scroll
    await page.setViewportSize({ width: 240, height: page.viewportSize()!.height });
    await selectByTouch(page, "some text");
    // (The second row's line: the longer one; the first, Turn into alone, does not scroll)
    const scroll = bar(page).locator(".swb-dock-scroll").last();
    await expect(scroll).toHaveClass(/swb-more-right/);
    await expect(scroll).not.toHaveClass(/swb-more-left/);
    await expect(bar(page).locator(".swb-dock-scroll").first()).not.toHaveClass(/swb-more-right/);
    const items = bar(page).locator(".swb-dock-items").last();
    await items.evaluate((e) => (e.scrollLeft = 30));
    await expect(scroll).toHaveClass(/swb-more-left/);
    await expect(scroll).toHaveClass(/swb-more-right/);
    await items.evaluate((e) => (e.scrollLeft = e.scrollWidth));
    await expect(scroll).not.toHaveClass(/swb-more-right/);
  });

  test("scrolled sideways, it stays so as the text is tapped and the toolbar is drawn anew", async ({ page }) => {
    await page.setViewportSize({ width: 240, height: page.viewportSize()!.height });
    await selectByTouch(page, "some text");
    const items = bar(page).locator(".swb-dock-items").last();
    await items.evaluate((e) => (e.scrollLeft = 20));
    await expect.poll(() => items.evaluate((e) => e.scrollLeft)).toBe(20);
    // A tap elsewhere in the text (the paragraph's start, in view): the caret moved, the toolbar shown anew for it
    const line = await lineBox(page, "in this page");
    await page.touchscreen.tap(line.x + 4, line.y + 10);
    await expect(bar(page)).toBeVisible();
    await page.waitForTimeout(300);
    // (As far as it goes now: what the line holds may be a little narrower for the text tapped)
    const [left, most] = await bar(page).locator(".swb-dock-items").last().evaluate((e) => [e.scrollLeft, e.scrollWidth - e.clientWidth]);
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
    await expect(bar(page)).toHaveClass(/swb-docked/);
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
    await expect(bar(page)).toHaveClass(/swb-docked/);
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
    await expect(bar(page)).toHaveClass(/swb-docked/);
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
    await popup(page).locator(".swb-search-field").fill("settings");
    await popup(page).locator('.swb-popup-tool[data-swb-action="actions.settings"]').tap();
    const dialog = page.locator(".swb-settings");
    await dialog.locator('[data-swb-tab="toolbars"]').tap();
    const body = dialog.locator(".swb-settings-body");
    // Moved at once on an item in view (the first row's): the list scrolls, nothing taken (moves a frame apart, as a
    // finger's: Chrome scrolls by them)
    const first = dialog.locator('[data-swb-item="0:0"] .swb-settings-item-icon');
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
    await expect(page.locator(".swb-settings-ghost")).toHaveCount(0);
    await expect(dialog.locator('[data-swb-items="1"] .swb-settings-item-name')).toHaveText(["Bold", "Italic", "Code", "Separator", "Link", "Highlight", "Separator", "Every action"]);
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
    const bold = dialog.locator('[data-swb-item="1:0"] .swb-settings-item-icon');
    await bold.scrollIntoViewIfNeeded();
    await settled();
    const from = (await bold.boundingBox())!;
    const past = (await dialog.locator('[data-swb-item="1:1"]').boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    const at = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
    const to = { x: past.x + past.width - 4, y: past.y + past.height / 2 };
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] });
    await expect(page.locator(".swb-settings-ghost")).toHaveCount(1);
    for (let i = 1; i <= 10; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: at.x + ((to.x - at.x) * i) / 10, y: at.y + ((to.y - at.y) * i) / 10 }] });
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await cdp.detach();
    await expect(dialog.locator('[data-swb-items="1"] .swb-settings-item-name').first()).toHaveText("Italic");
    await expect(dialog.locator('[data-swb-items="1"] .swb-settings-item-name').nth(1)).toHaveText("Bold");
  });
});

test.describe("A grid's cell by finger", () => {
  const GRID = "# Grid\n\n<grid>\n<cell>\n\nLeft text in a cell\n\n</cell>\n<cell>\n\nRight cell\n\n</cell>\n</grid>\n";
  const cellEditor = (page: Page) => page.locator("#sb-main .swl-grid-editor");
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
    await page.locator("#sb-main .swl-grid-cell").first().tap();
    await expect(cellEditor(page).locator(".cm-content")).toBeVisible();
    await page.keyboard.press("Control+Home");
    await page.keyboard.press("Shift+End");
    await barButton(page, "actions.more").tap();
    await expect(popup(page)).toBeVisible();
    await popup(page).locator(".swb-search-field").fill("Open Command Palette");
    await popup(page).locator('[data-swb-action="commands.Open Command Palette"]').tap();
    // (SilverBullet focuses a hidden field of its own first on a phone, so the keyboard stays, then its palette)
    const palette = page.locator(".sb-nav-root-modal .sb-nav-input");
    await expect(palette).toBeFocused();
    await expect(cellEditor(page)).toHaveCount(1);
    await palette.fill("Silverware Toolbar: Show actions");
    await page.locator(".sb-nav-root-modal").getByText("Silverware Toolbar: Show actions", { exact: true }).tap();
    await expect(popup(page)).toBeVisible();
    await expect(cellEditor(page)).toHaveCount(1);
    await popup(page).locator(".swb-search-field").fill("bold");
    await popup(page).locator('[data-swb-action="formats.bold"]').tap();
    await expect.poll(() => cellText(page)).toBe("**Left text in a cell**");
    // Nothing in the page until the cell is left; then the cell's text written there
    expect(await text(page)).toBe(GRID);
    await page.keyboard.press("Escape");
    await expect(cellEditor(page)).toHaveCount(0);
    await expect.poll(() => text(page)).toContain("<cell>\n\n**Left text in a cell**\n\n</cell>");
  });
});
