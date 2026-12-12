// The toolbar by a selection (or at the caret) and the popup of every action under it
import { bar, barButton, caret, docked, expect, floating, lineBox, onSilverBullet, popup, ready, select, selected, test, text } from "./helpers.ts";

// The command's key, as the playground binds it (SilverBullet binds the init page's command so)
const KEY = "Control+Shift+Q";

test.describe("The toolbar's defaults", () => {
  test.use({ favorites: null });

  test("four rows: Turn into; bold, italic, highlight, underline, strikethrough; links and code; Emoji and … (headings and lists in Turn into only)", async ({ page }) => {
    await select(page, "some text");
    const rows = bar(page).getByTestId("swb-row");
    await expect(rows).toHaveCount(4);
    const ids = (row: number) => rows.nth(row).locator("[data-swb-action]").evaluateAll((buttons) => buttons.map((b) => (b as HTMLElement).dataset.swbAction));
    expect(await ids(0)).toEqual(["actions.turnInto"]);
    expect(await ids(1)).toEqual(["formats.bold", "formats.italic", "formats.highlight", "formats.underline", "formats.strikethrough"]);
    expect(await ids(2)).toEqual(["formats.link", "formats.wikiLink", "formats.code", "formats.codeBlock"]);
    expect(await ids(3)).toEqual(["actions.emoji", "actions.more"]);
    await expect(barButton(page, "actions.emoji")).toHaveText("Emoji");
  });
});

test.describe("The toolbar", () => {
  test("shows by a selection made, in rows (Turn into with its label above the icons), and goes when there is none", async ({ page }) => {
    await select(page, "Plain paragraph one");
    await expect(bar(page)).toBeVisible();
    await expect(bar(page).getByTestId("swb-row")).toHaveCount(2);
    await expect(bar(page).getByTestId("swb-row").first().getByTestId("swb-button")).toHaveText(["Paragraph"]);
    // Above the selection, ending where it starts (or as far left as the window allows)
    const toolbar = (await bar(page).boundingBox())!;
    const line = await lineBox(page, "Plain paragraph one");
    expect(toolbar.y + toolbar.height).toBeLessThanOrEqual(line.y);
    const start = await page.evaluate(() => window.getSelection()!.getRangeAt(0).getClientRects()[0]!.left);
    expect(toolbar.x + toolbar.width <= start || toolbar.x <= 9).toBe(true);
    await select(page, "Plain", 0);
    await expect(bar(page)).toBeHidden();
  });

  test("stays by the selection as the page scrolls and as the window is resized, nothing pressed", async ({ page }) => {
    // (A short window: the page scrolls)
    await page.setViewportSize({ width: 900, height: 300 });
    await select(page, "some text");
    await expect(bar(page)).toBeVisible();
    // The bar's place against the selection's line
    const gap = async () => {
      const toolbar = (await bar(page).boundingBox())!;
      const line = await lineBox(page, "some text");
      return [Math.round(line.y - toolbar.y), Math.round(toolbar.x - line.x)];
    };
    const before = await gap();
    const lineTop = (await lineBox(page, "some text")).y;
    // What scrolls the line scrolled by a script (the nearest box that can, else the document)
    await page.evaluate(() => {
      let at = window.getSelection()!.getRangeAt(0).startContainer.parentElement;
      while (at && !(at.scrollHeight > at.clientHeight && /auto|scroll/.test(getComputedStyle(at).overflowY))) at = at.parentElement;
      (at ?? document.scrollingElement!).scrollBy(0, 40);
    });
    await expect.poll(async () => Math.round((await lineBox(page, "some text")).y)).toBeLessThan(Math.round(lineTop));
    await expect.poll(gap).toEqual(before);
    // The window narrowed and made taller: placed again by the rule it shows by, above the line, ending where the
    // selection starts or as far left as the window allows
    await page.setViewportSize({ width: 700, height: 500 });
    await expect.poll(async () => (await gap())[0]).toBe(before[0]);
    await expect
      .poll(async () => {
        const toolbar = (await bar(page).boundingBox())!;
        const start = await page.evaluate(() => window.getSelection()!.getRangeAt(0).getClientRects()[0]!.left);
        return Math.round(toolbar.x + toolbar.width) <= Math.round(start) + 1 || toolbar.x <= 9;
      })
      .toBe(true);
  });

  test("selected by dragging the mouse: shown once it is let go, not while dragging", async ({ page }) => {
    const line = await lineBox(page, "Select some text");
    await page.mouse.move(line.x + 2, line.y + line.height / 2);
    await page.mouse.down();
    await page.mouse.move(line.x + 60, line.y + line.height / 2, { steps: 5 });
    await page.waitForTimeout(400);
    await expect(bar(page)).toBeHidden();
    await page.mouse.up();
    await expect(bar(page)).toBeVisible();
    await page.screenshot({ path: test.info().outputPath("toolbar-bar.png") });
  });

  test("a format toggles: bold written around the selection, shown on, and taken off again", async ({ page }) => {
    await select(page, "some text");
    await expect(barButton(page, "formats.bold")).toHaveAttribute("aria-pressed", "false");
    await barButton(page, "formats.bold").click();
    expect(await text(page)).toContain("Select **some text** in this page");
    expect(await selected(page)).toBe("some text");
    await expect(barButton(page, "formats.bold")).toHaveAttribute("aria-pressed", "true");
    await barButton(page, "formats.bold").click();
    expect(await text(page)).toContain("Select some text in this page");
  });

  test("bold over two lines of a paragraph is one pair, pressed again taken off: the text as it was", async ({ page }) => {
    const lines = "Plain paragraph one.\nPlain paragraph two";
    await select(page, "paragraph one.\nPlain paragrap");
    await barButton(page, "formats.bold").click();
    await expect.poll(() => text(page)).toContain("Plain **paragraph one.\nPlain paragrap**h two");
    await expect(barButton(page, "formats.bold")).toHaveAttribute("aria-pressed", "true");
    await barButton(page, "formats.bold").click();
    await expect.poll(() => text(page)).toContain(lines);
    // Bold over the lines again; the caret on its second line: inside it, shown pressed
    await select(page, "paragraph one.\nPlain paragrap");
    await barButton(page, "formats.bold").click();
    await expect.poll(() => text(page)).toContain("Plain **paragraph one.\nPlain paragrap**h two");
    await caret(page, "Plain paragrap**", 4);
    await page.keyboard.press(KEY);
    await expect(popup(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(barButton(page, "formats.bold")).toHaveAttribute("aria-pressed", "true");
  });

  test("underline from the list of every action: <u> tags around the selection, and off again", async ({ page }) => {
    await select(page, "some text");
    await barButton(page, "actions.more").click();
    await popup(page).getByRole("combobox", { name: "Search actions" }).fill("underline");
    await page.keyboard.press("Enter");
    await expect.poll(() => text(page)).toContain("Select <u>some text</u> in this page");
    await barButton(page, "actions.more").click();
    await popup(page).getByRole("combobox", { name: "Search actions" }).fill("underline");
    await page.keyboard.press("Enter");
    await expect.poll(() => text(page)).toContain("Select some text in this page");
  });

  test("Clear formatting takes underline off, as it takes bold off", async ({ page }) => {
    const run = async (name: string) => {
      await barButton(page, "actions.more").click();
      await popup(page).getByRole("combobox", { name: "Search actions" }).fill(name);
      await page.keyboard.press("Enter");
    };
    await select(page, "some text");
    await run("underline");
    await expect.poll(() => text(page)).toContain("Select <u>some text</u> in this page");
    await select(page, "some text");
    await run("clear formatting");
    await expect.poll(() => text(page)).toContain("Select some text in this page");
  });

  test("Turn into a code block: the lines between fences; in it, Turn into shows Code block and takes the fences off", async ({ page }) => {
    await select(page, "Plain paragraph one.\nPlain paragraph two");
    await barButton(page, "actions.turnInto").click();
    await page.getByTestId("swb-menu").locator('[data-swb-action="formats.codeBlock"]').click();
    await expect.poll(() => text(page)).toContain("```\nPlain paragraph one.\nPlain paragraph two, with a [[Wiki link]] in it.\n```");
    await select(page, "Plain paragraph one.");
    await expect(barButton(page, "actions.turnInto")).toHaveText("Code block");
    await barButton(page, "actions.turnInto").click();
    await page.getByTestId("swb-menu").locator('[data-swb-action="formats.codeBlock"]').click();
    await expect.poll(() => text(page)).toContain("\nPlain paragraph one.\nPlain paragraph two, with a [[Wiki link]] in it.\n\n### A smaller");
    expect(await text(page)).not.toContain("```");
  });

  test("a link made of the selection puts the caret where its url goes", async ({ page }) => {
    await select(page, "some text");
    await barButton(page, "formats.link").click();
    expect(await text(page)).toContain("Select [some text]() in this page");
    await page.keyboard.type("https://x.cz");
    expect(await text(page)).toContain("Select [some text](https://x.cz) in this page");
  });

  test("Turn into shows the lines' block format (several: Multiple types) and lists the block formats; one picked turns every line", async ({ page }) => {
    await select(page, "> A quote,\n> on two lines.\n\nPlain paragraph one.");
    await expect(barButton(page, "actions.turnInto")).toHaveText("Multiple types");
    await select(page, "Plain paragraph one.\nPlain paragraph two");
    await expect(barButton(page, "actions.turnInto")).toHaveText("Paragraph");
    await barButton(page, "actions.turnInto").click();
    const menu = page.getByTestId("swb-menu");
    await expect(menu.locator('[data-swb-action="formats.paragraph"]')).toHaveAttribute("aria-checked", "true");
    await menu.locator('[data-swb-action="formats.bullet"]').click();
    expect(await text(page)).toContain("- Plain paragraph one.\n- Plain paragraph two");
    await expect(menu).toHaveCount(0);
    await expect(barButton(page, "actions.turnInto")).toHaveText("Bullet list");
  });

  test("a press on it keeps the editor's selection and focus", async ({ page }) => {
    await select(page, "some text");
    await bar(page).getByTestId("swb-divider").first().click();
    expect(await selected(page)).toBe("some text");
    await expect(page.locator(".cm-content")).toBeFocused();
  });
});

test.describe("The popup of every action", () => {
  test("open as another page is opened (a link followed): closed; back again, not there", async ({ page }) => {
    test.skip(process.env.SW_TARGET !== "silverbullet", "another page opened: SilverBullet only");
    await select(page, "some text");
    await page.keyboard.press(KEY);
    await expect(popup(page)).toBeVisible();
    const currentName = () => page.evaluate(() => (window as unknown as { client: { currentName(): string } }).client.currentName());
    const before = await currentName();
    // (A page the space has, the toolbar's library page, opened as a link is followed)
    const other = "Library/damesene/silverware-toolbar";
    await page.evaluate((name) => (window as unknown as { client: { clientSystem: { localSyscall(name: string, args: unknown[]): Promise<unknown> } } }).client.clientSystem.localSyscall("editor.navigate", [name]), other);
    await expect.poll(currentName).toBe(other);
    await expect(popup(page)).toHaveCount(0);
    await page.goBack();
    await expect.poll(currentName).toBe(before);
    await expect(popup(page)).toHaveCount(0);
  });

  test("the key with the toolbar gone opens it under the toolbar shown again at the caret, not where the toolbar was before", async ({ page }) => {
    await select(page, "The end.");
    await expect(bar(page)).toBeVisible();
    const before = (await bar(page).boundingBox())!;
    // (Near the page's top: room for the popup under the toolbar there)
    await caret(page, "Select some text", 3);
    await expect(bar(page)).toBeHidden();
    await page.keyboard.press(KEY);
    await expect(popup(page)).toBeVisible();
    await expect(bar(page)).toBeVisible();
    // The toolbar at the caret, the popup under it there
    const toolbar = (await bar(page).boundingBox())!;
    const line = await lineBox(page, "Select some text");
    expect(Math.abs(toolbar.y - before.y)).toBeGreaterThan(100);
    expect(Math.abs(toolbar.y + toolbar.height / 2 - (line.y + line.height / 2))).toBeLessThan(120);
    const box = (await popup(page).boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(toolbar.y + toolbar.height);
    expect(box.y - (toolbar.y + toolbar.height)).toBeLessThan(40);
  });

  test("the key opens it under the toolbar, its search focused: typed words find, arrows pick, Enter runs, the editor focused after", async ({ page }) => {
    await select(page, "First item\n- Second item with [a link](https://silverbullet.md)\n- Third item");
    await page.keyboard.press(KEY);
    await expect(popup(page)).toBeVisible();
    // Under the toolbar, which stays
    await expect(bar(page)).toBeVisible();
    const toolbar = (await bar(page).boundingBox())!;
    expect((await popup(page).boundingBox())!.y).toBeGreaterThanOrEqual(toolbar.y + toolbar.height);
    const search = popup(page).getByRole("combobox", { name: "Search actions" });
    await expect(search).toBeFocused();
    await page.screenshot({ path: test.info().outputPath("toolbar-popup.png") });
    await search.fill("num");
    // First, the format (SilverBullet's commands it finds too come after it)
    await expect(popup(page).getByRole("option").first()).toHaveText("Numbered list");
    await expect(popup(page).getByRole("option", { selected: true })).toHaveText("Numbered list");
    await page.keyboard.press("Enter");
    await expect(popup(page)).toBeHidden();
    expect(await text(page)).toContain("1. First item\n2. Second item with [a link](https://silverbullet.md)\n3. Third item");
    await expect(page.locator(".cm-content")).toBeFocused();
  });

  test("its keys: ↓ goes along the actions offered; Esc closes it, the toolbar stays and the editor has the selection again; a second Esc hides the toolbar", async ({ page }) => {
    await select(page, "The end");
    await page.keyboard.press(KEY);
    const current = popup(page).getByRole("option", { selected: true });
    await expect(current).toHaveAttribute("data-swb-action", "formats.bold");
    await page.keyboard.press("ArrowDown");
    await expect(current).toHaveAttribute("data-swb-action", "formats.italic");
    await page.keyboard.press("Escape");
    await expect(popup(page)).toBeHidden();
    await expect(bar(page)).toBeVisible();
    await expect(page.locator(".cm-content")).toBeFocused();
    expect(await selected(page)).toBe("The end");
    await page.keyboard.press("Escape");
    await expect(bar(page)).toBeHidden();
  });

  test("Turn into is one item: Enter opens its block formats in its place, Esc goes back; typed, they are found at once", async ({ page }) => {
    await select(page, "Plain paragraph one.");
    await page.keyboard.press(KEY);
    const options = popup(page).getByRole("option");
    await expect(options.filter({ hasText: "Bullet list" })).toHaveCount(0);
    const turnInto = popup(page).locator('[data-swb-action="actions.turnInto"]');
    await turnInto.hover();
    await page.keyboard.press("Enter");
    await expect(popup(page).getByTestId("swb-back")).toHaveText("Turn into");
    await expect(options.first()).toHaveAttribute("data-swb-action", "formats.paragraph");
    await page.keyboard.press("Escape");
    await expect(popup(page).getByTestId("swb-back")).toHaveCount(0);
    await expect(popup(page).getByRole("option", { selected: true })).toHaveAttribute("data-swb-action", "actions.turnInto");
    await popup(page).getByRole("combobox", { name: "Search actions" }).fill("quo");
    await expect(options.first()).toHaveText("Quote");
    await expect(popup(page).getByRole("option", { selected: true })).toHaveText("Quote");
    await page.keyboard.press("Enter");
    expect(await text(page)).toContain("> Plain paragraph one.");
  });

  test("SilverBullet's commands: not listed as it opens, found by their name typed, run on the selection", async ({ page }) => {
    await select(page, "some text");
    await page.keyboard.press(KEY);
    await expect(popup(page).getByTestId("swb-group").filter({ hasText: "Commands" })).toHaveCount(0);
    await popup(page).getByRole("combobox", { name: "Search actions" }).fill("text bold");
    await expect(popup(page).locator('[data-swb-action="commands.Text: Bold"]')).toBeVisible();
    await popup(page).locator('[data-swb-action="commands.Text: Bold"]').click();
    await expect.poll(() => text(page)).toContain("Select **some text** in this page");
  });

  // (The table's command: the test space has both libraries, scripts/deploy.mjs; its init page defines it after the toolbar started)
  test("a command a Space Lua script defines (the table's) found the first time it opens", async ({ page }) => {
    test.skip(!onSilverBullet, "Space Lua's commands are SilverBullet's");
    await select(page, "some text");
    await barButton(page, "actions.more").click();
    await popup(page).getByRole("combobox", { name: "Search actions" }).fill("silverware table");
    await expect(popup(page).locator('[data-swb-action="commands.Silverware Table: Settings"]')).toBeVisible();
  });

  test("… in the toolbar opens it, and closes it again; a click on an action runs it", async ({ page }) => {
    await select(page, "struck", 6);
    await barButton(page, "actions.more").click();
    await expect(popup(page)).toBeVisible();
    await barButton(page, "actions.more").click();
    await expect(popup(page)).toBeHidden();
    await barButton(page, "actions.more").click();
    await popup(page).locator('[data-swb-action="formats.wikiLink"]').click();
    expect(await text(page)).toContain("~~[[struck]]~~");
  });
});

test.describe("The toolbar at the caret", () => {
  test("the key without a selection shows it at the caret, the popup open; its buttons show the formats around the caret", async ({ page }) => {
    await caret(page, "a link](", -2);
    await page.keyboard.press(KEY);
    await expect(popup(page)).toBeVisible();
    await expect(bar(page)).toBeVisible();
    await expect(barButton(page, "formats.link")).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(popup(page)).toBeHidden();
    await expect(bar(page)).toBeVisible();
    // A click on Link takes the link the caret is in off, its text kept
    await barButton(page, "formats.link").click();
    expect(await text(page)).toContain("- Second item with a link\n");
  });

  test("a format at the caret works on the word it is in, as if selected, the caret staying where it was", async ({ page }) => {
    await caret(page, "some text", 2);
    await page.keyboard.press(KEY);
    await page.keyboard.press("Escape");
    await expect(barButton(page, "formats.bold")).toHaveAttribute("aria-pressed", "false");
    await barButton(page, "formats.bold").click();
    await expect.poll(() => text(page)).toContain("Select **some** text");
    await page.keyboard.type("X");
    await expect.poll(() => text(page)).toContain("Select **soXme** text");
  });

  test("goes as text is typed", async ({ page }) => {
    await caret(page, "The end", 3);
    await page.keyboard.press(KEY);
    await page.keyboard.press("Escape");
    await expect(bar(page)).toBeVisible();
    await page.keyboard.type("x");
    await expect(bar(page)).toBeHidden();
    expect(await text(page)).toContain("Thex end");
  });
});

test.describe("Switching the toolbar", () => {
  test("Toolbar's choice in the list of every action: the other toolbar shows at once (docked: its rows, where it shows), kept after a reload", async ({ page }) => {
    await select(page, "some text");
    await expect(floating(page)).toBeVisible();
    await barButton(page, "actions.more").click();
    await popup(page).getByRole("combobox", { name: "Search actions" }).fill("test touch");
    await expect(popup(page).locator('[data-swb-action="actions.switchToolbar.Test touch"]')).toBeVisible();
    await page.keyboard.press("Enter");
    // At once: Test touch's, docked at the bottom
    await expect(docked(page)).toBeVisible();
    // Kept: the configuration written (the playground's store: Test touch now Click's too), read again as the page loads
    if (onSilverBullet) await page.waitForTimeout(1500);
    else
      await expect
        .poll(() => page.evaluate(() => (JSON.parse(localStorage.getItem("silverware.toolbar.playground.settings") ?? "{}")["silverware.toolbar.toolbars"] as { name: string; useFor?: string[] }[]).find((one) => one.name === "Test touch")?.useFor))
        .toEqual(["click", "touch"]);
    await page.reload();
    await ready(page);
    await select(page, "some text");
    await expect(docked(page)).toBeVisible();
    // Back with the toolbar's own choice in the list (the one on checked)
    await barButton(page, "actions.more").click();
    await popup(page).getByRole("combobox", { name: "Search actions" }).fill("toolbar");
    await expect(popup(page).locator('[data-swb-action="actions.switchToolbar.Test touch"]')).toBeVisible();
    await popup(page).locator('[data-swb-action="actions.switchToolbar.Test"]').click();
    await expect(floating(page)).toBeVisible();
  });
});

test.describe("An action's parameter", () => {
  test("Toolbar added in the settings: its toolbars not offered apart, its panel open at its parameter; its button switches at once, no list", async ({ page }) => {
    await select(page, "some text");
    await barButton(page, "actions.more").click();
    await popup(page).getByRole("combobox", { name: "Search actions" }).fill("settings");
    await popup(page).locator('[data-testid="swb-popup-tool"][data-swb-action="actions.settings"]').click();
    const dialog = page.getByRole("dialog", { name: "Silverware Toolbar settings" });
    await dialog.locator('[data-swb-tab="toolbars"]').click();
    await dialog.locator('[data-swb-row="1"] [data-testid="swb-settings-add"]').click();
    await dialog.getByTestId("swb-settings-pick-field").fill("test touch");
    // (The switch's choices are the popup's: here Toolbar alone, its toolbar set in its panel)
    await expect(dialog.getByTestId("swb-settings-pick").filter({ hasText: "Test touch" })).toHaveCount(0);
    await dialog.getByTestId("swb-settings-pick-field").fill("toolbar");
    await dialog.getByTestId("swb-settings-pick").filter({ has: page.getByTestId("swb-settings-pick-label").filter({ hasText: /^Toolbar$/ }) }).click();
    // Its panel open at the switch's parameter, focused: none given yet
    const param = dialog.locator('[data-swb-look] [data-swb-param="toolbar"] select');
    await expect(param).toBeFocused();
    await expect(param).toHaveValue("");
    await param.selectOption("Test touch");
    const added = dialog.locator('[data-swb-row="1"]').getByRole("listitem").last();
    await expect(added).toHaveAttribute("title", "Test touch");
    await dialog.getByTestId("swb-settings-save").click();
    await expect(dialog).toHaveCount(0);
    await select(page, "some text");
    await expect(floating(page)).toBeVisible();
    // No list: switched at once
    await barButton(page, "actions.switchToolbar").click();
    await expect(page.getByTestId("swb-menu")).toHaveCount(0);
    await expect(docked(page)).toBeVisible();
  });
});
