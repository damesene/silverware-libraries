import { boxOf, expect, LAYOUT_SETTINGS, runCommand, test, waitForIndexedLayout, widths, widthSet } from "./helpers.ts";

const wide = (body: string) => `---\n_layout:\n  width: 1100\n---\n# Wide\n\n${body}\n`;

test("a page's own width in its frontmatter: its text and the top bar at it, a page without at the theme's, the other's width not left as a link is followed", async ({ page, space }) => {
  // Every frame: which page is shown (by its heading: a page's Linked Mentions quote the other), its text's width and
  // when; and each change of the root's style (where the width is set): when, and the width set then. The width is set
  // from SilverBullet's editor:pageLoaded, dispatched after the page is shown (docs/silverware-layout.md, probe 2):
  // frames before it may show the page before's width (none on an idle machine, one or two on a busy one), never a frame
  // after it, and no other width set after it
  await page.addInitScript(() => {
    const record = window as unknown as { swlFrames: { page: string; width: number; at: number }[]; swlStyled: { width: string; at: number }[] };
    record.swlFrames = [];
    record.swlStyled = [];
    // (The document watched: its root is not there yet as this runs)
    new MutationObserver((changes) => {
      const root = document.documentElement;
      if (changes.some((change) => change.target === root)) record.swlStyled.push({ width: root.style.getPropertyValue("--editor-width"), at: performance.now() });
    }).observe(document, { attributes: true, attributeFilter: ["style"], subtree: true });
    const tick = () => {
      const content = document.querySelector("#sb-main .cm-content");
      const heading = content?.querySelector(".sb-line-h1")?.textContent ?? "";
      record.swlFrames.push({ page: heading.includes("Wide") ? "wide" : heading.includes("Plain") ? "plain" : "", width: Math.round(content?.getBoundingClientRect().width ?? 0), at: performance.now() });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await space.open({ Wide: wide(`Some text [[${space.folder}/Plain]]`), Plain: `# Plain\n\nSome text [[${space.folder}/Wide]]\n` }, "Wide");
  await expect.poll(() => widths(page)).toEqual({ text: 1100, topBar: 1100 });
  // (A page written for the test: its layout in the index once it is indexed, as a page of the space has it)
  await waitForIndexedLayout(page, `${space.folder}/Wide`);

  const now = () => page.evaluate(() => performance.now());
  /**
   * What went wrong since `from` once the width `set` was set on the root (`""`: none of its own): another width set
   * after it, or a frame of `shown` at another width than `width`. The frames before it are told in the test's
   * annotations: how many is the machine's speed, not a failure.
   */
  const lateFrames = async (from: number, shown: string, set: string, width: number) => {
    const found = await page.evaluate(
      ({ from, shown, set, width }) => {
        const record = window as unknown as { swlFrames: { page: string; width: number; at: number }[]; swlStyled: { width: string; at: number }[] };
        const styled = record.swlStyled.filter((change) => change.at > from);
        const at = styled.find((change) => change.width === set)?.at;
        if (at === undefined) return { wrong: `the width ${JSON.stringify(set)} was not set`, before: 0 };
        const wrong = [...styled.filter((change) => change.at > at && change.width !== set), ...record.swlFrames.filter((f) => f.at > at && f.page === shown && f.width !== width)];
        return { wrong, before: record.swlFrames.filter((f) => f.at > from && f.at <= at && f.page === shown && f.width !== width).length };
      },
      { from, shown, set, width },
    );
    test.info().annotations.push({ type: "frames before the width", description: `${shown}: ${found.before}` });
    return found.wrong;
  };
  let from = await now();
  await page.locator("#sb-main .cm-content a, #sb-main .cm-content .sb-wiki-link-page").filter({ hasText: "Plain" }).first().click();
  await expect.poll(() => widths(page)).toEqual({ text: 800, topBar: 800 });
  expect(await widthSet(page)).toBe("");
  expect(await lateFrames(from, "plain", "", 800)).toEqual([]);

  from = await now();
  await page.locator("#sb-main .cm-content a, #sb-main .cm-content .sb-wiki-link-page").filter({ hasText: "Wide" }).first().click();
  await expect.poll(() => widths(page)).toEqual({ text: 1100, topBar: 1100 });
  expect(await widthSet(page)).toBe("1100px");
  expect(await lateFrames(from, "wide", "1100px", 1100)).toEqual([]);
});

// The dialog's rows of the Page tab: this page's width, all pages'
// (By what each holds, not by its place: All pages is over This page)
const row = (page: import("@playwright/test").Page, name: "page" | "all") => page.locator(`[data-testid="swl-dialog"] [data-swl-row="${name}"]`);

test("the dialog: a width typed in % shown at once and saved into the frontmatter (typing makes it the page's own); ↺ takes _layout off", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\nSome text.\n" }, "Page");
  await runCommand(page, LAYOUT_SETTINGS);
  const dialog = page.getByTestId("swl-dialog");
  await expect(dialog).toBeVisible();
  const own = row(page, "page");
  // All pages' width followed: said under it, no ↺
  await expect(own.getByTestId("swl-dialog-row-note")).not.toBeEmpty();
  await expect(own.getByTestId("swl-dialog-row-note")).toHaveText("Uses all pages' width");
  await own.getByRole("radio", { name: "Percent of the editor's width" }).click();
  await own.getByTestId("swl-dialog-amount").fill("90");
  await expect(own.getByTestId("swl-dialog-row-note")).toBeEmpty();
  await expect.poll(() => widthSet(page)).toBe("90%");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => space.saved("Page")).toBe('---\n_layout:\n  width: "90%"\n---\n# Page\n\nSome text.\n');
  expect(await widthSet(page)).toBe("90%");

  await runCommand(page, LAYOUT_SETTINGS);
  await expect(own.getByTestId("swl-dialog-amount")).toHaveValue("90");
  await expect(own.getByRole("radio", { name: "Percent of the editor's width" })).toHaveAttribute("aria-checked", "true");
  await own.getByRole("button", { name: "Use all pages' width" }).click();
  await expect.poll(() => widthSet(page)).toBe("");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect.poll(() => space.saved("Page")).toBe("# Page\n\nSome text.\n");
});

test("the dialog's slider, moved near a guide, takes the guide's width and makes it the page's own", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\nSome text.\n" }, "Page");
  await runCommand(page, LAYOUT_SETTINGS);
  const own = row(page, "page");
  await expect(own.getByTestId("swl-dialog-tick")).toHaveText(["900", "1200", "Full"]);
  await own.getByTestId("swl-dialog-slider").evaluate((slider: HTMLInputElement) => {
    slider.value = "894";
    slider.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await expect(own.getByTestId("swl-dialog-amount")).toHaveValue("900");
  await expect(own.getByTestId("swl-dialog-row-note")).toBeEmpty();
  await expect.poll(() => widthSet(page)).toBe("900px");
});

test("a slider held stays where it was pressed (the dialog all but gone round it): a press near its edge still on it, and it drags", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\nSome text.\n" }, "Page");
  await runCommand(page, LAYOUT_SETTINGS);
  await page.getByTestId("swl-dialog").getByRole("tab", { name: "Font" }).click();
  const slider = page.getByTestId("swl-dialog").getByRole("slider", { name: "Font size", exact: true });
  const box = await boxOf(slider);
  const before = Number(await slider.inputValue());
  // Pressed by its top edge: moved by as little as a few pixels, the press was off it as the browser began to drag
  await page.mouse.move(box.x + box.width * 0.3, box.y + 1);
  await page.mouse.down();
  await expect(page.getByTestId("swl-dialog")).toHaveCSS("visibility", "hidden");
  const held = await boxOf(slider);
  expect([held.x, held.y, held.width]).toEqual([box.x, box.y, box.width]);
  expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.getAttribute("data-testid"), { x: box.x + box.width * 0.3, y: box.y + 1 })).toBe("swl-dialog-slider");
  await page.mouse.move(box.x + box.width * 0.6, box.y + 1, { steps: 6 });
  await page.mouse.up();
  expect(Number(await slider.inputValue())).not.toBe(before);
});

test("Cancel puts the page back as it was, writing nothing", async ({ page, space }) => {
  await space.open({ Page: wide("Some text.") }, "Page");
  await expect.poll(() => widthSet(page)).toBe("1100px");
  await runCommand(page, LAYOUT_SETTINGS);
  const dialog = page.getByTestId("swl-dialog");
  await row(page, "page").getByTestId("swl-dialog-amount").fill("700");
  await expect.poll(() => widthSet(page)).toBe("700px");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  expect(await widthSet(page)).toBe("1100px");
  expect(await space.saved("Page")).toBe(wide("Some text."));
});

test("the default text width saved into Library/Config, applying to a page without its own", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\nSome text.\n" }, "Page");
  await runCommand(page, LAYOUT_SETTINGS);
  const dialog = page.getByTestId("swl-dialog");
  await row(page, "all").getByTestId("swl-dialog-amount").fill("1000");
  await expect.poll(() => widthSet(page)).toBe("1000px");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await space.config()) ?? "").toContain('"silverware.layout.textWidth"');
  expect(await space.config()).toContain('"1000px"');
  expect(await widthSet(page)).toBe("1000px");
  expect(await space.saved("Page")).toBe("# Page\n\nSome text.\n");
});

test("the guides typed straight in their rows, saved into Silverware Layout's own block of Library/Config, ascending as the tab shows again", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\nSome text.\n" }, "Page");
  await runCommand(page, LAYOUT_SETTINGS);
  const dialog = page.getByTestId("swl-dialog");
  await dialog.getByRole("tab", { name: "Guides" }).click();
  const amounts = dialog.getByTestId("swl-dialog-guide-amount");
  await expect(amounts).toHaveCount(2);
  expect(await amounts.evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value))).toEqual(["900", "1200"]);
  // 1200 made 600 stays where it is while the tab shows; one added; Full width off
  await amounts.nth(1).fill("600");
  await dialog.getByRole("button", { name: "+ Add guide" }).click();
  await expect(amounts.nth(2)).toBeFocused();
  await page.keyboard.type("1500");
  await dialog.getByRole("checkbox", { name: "Full width" }).uncheck();
  expect(await amounts.evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value))).toEqual(["900", "600", "1500"]);
  // A guide no width says why, Save off
  await amounts.nth(2).fill("50");
  await expect(dialog.getByTestId("swl-dialog-note")).toHaveText("A guide is a whole number of 200 to 10000 px");
  await expect(dialog.getByRole("button", { name: "Save" })).toBeDisabled();
  await amounts.nth(2).fill("1500");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await space.config()) ?? "").toContain('config.set("silverware.layout.guides", { "900px", "600px", "1500px" })');
  expect(await space.config()).toContain("-- managed-by: silverware-layout");
  await runCommand(page, LAYOUT_SETTINGS);
  await dialog.getByRole("tab", { name: "Guides" }).click();
  expect(await amounts.evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value))).toEqual(["600", "900", "1500"]);
  await expect(dialog.getByRole("checkbox", { name: "Full width" })).not.toBeChecked();
});

test("Preview held on the Guides tab: the guides as typed on the page (one added, unsaved), the dialog all but gone; let go, the dialog back and no guide", async ({ page, space }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await space.open({ Page: "# Page\n\nSome text.\n" }, "Page");
  await runCommand(page, LAYOUT_SETTINGS);
  const dialog = page.getByTestId("swl-dialog");
  await dialog.getByRole("tab", { name: "Guides" }).click();
  await dialog.getByRole("button", { name: "+ Add guide" }).click();
  await page.keyboard.type("1000");
  const preview = dialog.getByRole("button", { name: "Hold to preview" });
  const box = await boxOf(preview);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(dialog).toHaveCSS("visibility", "hidden");
  // (In the order typed: the one added last; sorted only as the tab is shown again)
  await expect(page.getByTestId("swl-handle-guide-label")).toHaveText(["Page width", "900 px", "1200 px", "1000 px", "Full width"]);
  // Under the page's widgets, in its scroller, as a drag's
  expect(await page.locator(".cm-scroller [data-testid='swl-handle-guide']").count()).toBe(10);
  await page.mouse.up();
  await expect(dialog).toHaveCSS("visibility", "visible");
  await expect(page.getByTestId("swl-handle-guide")).toHaveCount(0);
  // Held by Space as well
  await preview.focus();
  await page.keyboard.down(" ");
  await expect(page.getByTestId("swl-handle-guide-label").first()).toHaveText("Page width");
  await page.keyboard.up(" ");
  await expect(page.getByTestId("swl-handle-guide")).toHaveCount(0);
});

test("a guide's slider dragged: its number follows, the guides shown on the page as it moves, the dialog all but gone; let go, both back", async ({ page, space }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await space.open({ Page: "# Page\n\nSome text.\n" }, "Page");
  await runCommand(page, LAYOUT_SETTINGS);
  const dialog = page.getByTestId("swl-dialog");
  await dialog.getByRole("tab", { name: "Guides" }).click();
  const row = dialog.getByTestId("swl-dialog-guide-row").first();
  const slider = row.getByTestId("swl-dialog-guide-slider");
  const box = await boxOf(slider);
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2);
  await page.mouse.down();
  await expect(dialog).toHaveCSS("visibility", "hidden");
  const amount = Number(await row.getByTestId("swl-dialog-guide-amount").inputValue());
  await expect(page.locator("[data-testid='swl-handle-guide-label']", { hasText: `${amount} px` })).toHaveCount(1);
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2, { steps: 5 });
  const moved = Number(await row.getByTestId("swl-dialog-guide-amount").inputValue());
  expect(moved).toBeLessThan(amount);
  await expect(page.locator("[data-testid='swl-handle-guide-label']", { hasText: `${moved} px` })).toHaveCount(1);
  await page.mouse.up();
  await expect(dialog).toHaveCSS("visibility", "visible");
  await expect(page.getByTestId("swl-handle-guide")).toHaveCount(0);
});

test("Restore defaults on the Guides tab: asked in SilverBullet's dialog; Cancel keeps the guides, Ok puts the default ones back", async ({ page, space }) => {
  await space.open({ Page: "# Page\n\nSome text.\n" }, "Page");
  await runCommand(page, LAYOUT_SETTINGS);
  const dialog = page.getByTestId("swl-dialog");
  await dialog.getByRole("tab", { name: "Guides" }).click();
  const amounts = dialog.getByTestId("swl-dialog-guide-amount");
  const reset = dialog.getByRole("button", { name: "Restore defaults" });
  // The default ones already: nothing to put back
  await expect(reset).toBeDisabled();
  await amounts.first().fill("600");
  await expect(reset).toBeEnabled();
  const prompt = page.locator("dialog.sb-modal-box .sb-prompt");
  await reset.click();
  await expect(prompt).toContainText("Replace your guides with the defaults (900 px, 1200 px, Full width)?");
  await prompt.locator(".sb-prompt-buttons button", { hasText: "Cancel" }).click();
  await expect(prompt).toHaveCount(0);
  expect(await amounts.evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value))).toEqual(["600", "1200"]);
  await reset.click();
  await prompt.locator(".sb-prompt-buttons button", { hasText: "Ok" }).click();
  await expect.poll(() => amounts.evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value))).toEqual(["900", "1200"]);
  await expect(reset).toBeDisabled();
  // The settings dialog still open, nothing saved yet
  await expect(dialog).toBeVisible();
});

test("a pane narrower than the setting's least gets no width, and gets it back wider", async ({ page, space }) => {
  await space.open({ Page: wide("Some text.") }, "Page");
  await expect.poll(() => widthSet(page)).toBe("1100px");
  await page.setViewportSize({ width: 500, height: 800 });
  await expect.poll(() => widthSet(page)).toBe("");
  // The Page tab says why: the widths show on a wider screen
  await runCommand(page, LAYOUT_SETTINGS);
  const dialog = page.getByTestId("swl-dialog");
  await expect(dialog.getByRole("note")).toHaveText("Widths apply on screens wider than 600 px. On this one, the text fills the screen.");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await page.setViewportSize({ width: 1400, height: 800 });
  await expect.poll(() => widthSet(page)).toBe("1100px");
  await runCommand(page, LAYOUT_SETTINGS);
  await expect(dialog.getByRole("note")).toHaveCount(0);
});

test("a width typed into the frontmatter applies as the page is edited", async ({ page, space }) => {
  await space.open({ Page: wide("Some text.") }, "Page");
  await expect.poll(() => widthSet(page)).toBe("1100px");
  await page.evaluate(() => {
    const view = (window as unknown as { client: { editorView: { state: { doc: { toString(): string } }; dispatch(spec: unknown): void } } }).client.editorView;
    const at = view.state.doc.toString().indexOf("1100");
    view.dispatch({ changes: { from: at, to: at + 4, insert: "900" } });
  });
  await expect.poll(() => widthSet(page)).toBe("900px");
});
