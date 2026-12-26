import { addPages, command, expect, onSilverBullet, openManager, openPage, pageName, pageText, panelAction, panelOffers, panelRow, savedSettingsRunning, test } from "./helpers.ts";

test("the window shows the tags as a tree and a tag's pages", async ({ page }) => {
  const window = await openManager(page, "todo");
  // project/alpha under project, a level of its own
  await window.locator('[data-swg-tag="project"] [data-testid="swg-tree-toggle"]').click();
  await window.locator('[data-swg-tag="project/alpha"] [data-testid="swg-tag-row"]').click();
  await expect(window.getByTestId("swg-name-field")).toHaveValue("project/alpha");
  await expect(window.locator("[data-testid='swg-pages'] [data-testid='swg-page-link']")).toHaveText([pageName("Meetings/2026-10-01"), pageName("Projects/Alpha"), pageName("Projects/Alpha/Plan")]);
  // The search cuts the tree to what holds it
  await window.getByTestId("swg-search").fill("mile");
  await expect(window.getByTestId("swg-tag-item")).toHaveCount(1);
  await expect(window.getByTestId("swg-name-field")).toHaveValue("milestone");
});

test("a rename typed into the tag's name is reviewed in the window, applied everywhere and undone", async ({ page }) => {
  const window = await openManager(page, "todo");
  await window.locator('[data-swg-tag="todo"] [data-testid="swg-tag-row"]').click();
  await window.getByTestId("swg-name-field").fill("task/open");
  await expect(window.locator("[data-testid='swg-name-actions'] [data-testid='swg-note']")).toContainText("Renames it on");
  await window.getByTestId("swg-name-field").press("Enter");
  // The review in the same window: one dialog
  await expect(window.getByTestId("swg-preview-page")).toHaveCount(3);
  await expect(page.getByTestId("swg-dialog")).toHaveCount(1);
  // Nothing written before Apply
  expect(await pageText(page, "Projects/Alpha")).toContain("#todo");
  await window.getByTestId("swg-apply").click();
  await expect.poll(() => pageText(page, "Projects/Alpha")).toContain("- [ ] Write the brief #task/open");
  // (The pages written in turn: each waited for)
  await expect.poll(() => pageText(page, "Meetings/2026-10-01")).toContain("| Ann | the brief #task/open |");
  // Back in the tags, the new name shown; Undo is reviewed as any change (what goes back), then puts every page back
  await expect(window.getByTestId("swg-name-field")).toHaveValue("task/open");
  await window.getByTestId("swg-undo").click();
  await expect(window.getByTestId("swg-review-title")).toHaveText("Undo: Rename #todo to #task/open");
  await expect(window.getByTestId("swg-preview-page")).toHaveCount(3);
  expect(await pageText(page, "Projects/Alpha")).toContain("#task/open");
  await window.getByTestId("swg-apply").click();
  await expect.poll(() => pageText(page, "Projects/Alpha")).toContain("- [ ] Write the brief #todo");
  await expect.poll(() => pageText(page, "Meetings/2026-10-15")).toContain("#todo");
  // Undone: nothing left to undo (once the undo's review is gone: its foot has no Undo either)
  await expect(window.getByTestId("swg-review-title")).toHaveCount(0);
  await expect(window.getByTestId("swg-undo")).toHaveCount(0);
});

test("a rename into a tag that exists says it merges, and merges them in the frontmatter", async ({ page }) => {
  const window = await openManager(page, "active");
  await window.locator('[data-swg-tag="active"] [data-testid="swg-tag-row"]').click();
  await window.getByTestId("swg-name-field").fill("project/alpha");
  await expect(window.locator("[data-testid='swg-name-actions'] [data-testid='swg-note']")).toContainText("the two become one");
  await window.getByTestId("swg-rename").click();
  await window.getByTestId("swg-apply").click();
  await expect.poll(() => pageText(page, "Projects/Alpha")).toContain("tags:\n  - project/alpha\n---");
});

test("Esc puts the name typed back, then goes back from a review, then closes the window", async ({ page }) => {
  const window = await openManager(page, "plan");
  await window.locator('[data-swg-tag="plan"] [data-testid="swg-tag-row"]').click();
  const name = window.getByTestId("swg-name-field");
  await name.fill("plans");
  await name.press("Escape");
  await expect(name).toHaveValue("plan");
  await name.fill("plans");
  await name.press("Enter");
  await expect(window.getByTestId("swg-apply")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(window.getByTestId("swg-apply")).toHaveCount(0);
  await expect(window.locator('[data-swg-view="tags"]')).toBeVisible();
  expect(await pageText(page, "Projects/Alpha/Plan")).toContain("#plan");
  await page.keyboard.press("Escape");
  await expect(window).toHaveCount(0);
});

test("by page: a folder picks its pages, their tags shown with counts, a tag added and one taken off them all", async ({ page }) => {
  await command(page, "Silverware Tags: Tag pages");
  const window = page.getByRole("dialog", { name: "Tags", exact: true });
  await expect(window.locator('[data-swg-view="pages"]')).toHaveAttribute("aria-selected", "true");
  const folder = pageName("Meetings");
  // (Against SilverBullet the sample is under a folder of its own: opened first)
  if (folder !== "Meetings") await window.locator(`[data-swg-page="${folder.split("/")[0]}"] > [data-testid="swg-tree-row"] [data-testid="swg-tree-toggle"]`).click();
  await window.locator(`[data-swg-page="${folder}"] > [data-testid="swg-tree-row"] [data-testid="swg-tree-box"]`).check();
  await expect(window.getByTestId("swg-detail-name")).toHaveText("2 pages picked");
  // Their own tags: #meeting on both, #project/alpha on one
  await expect(window.locator('[data-testid="swg-their-tags"] [data-swg-chip="meeting"]')).toBeVisible();
  await expect(window.locator('[data-testid="swg-their-tags"] [data-swg-chip="project/alpha"] [data-testid="swg-chip-count"]')).toHaveText("1/2");
  // The tags only in their text apart, with no × (this view does not change them)
  await expect(window.locator('[data-testid="swg-text-tags"] [data-swg-chip="todo"]')).toBeVisible();
  await expect(window.locator('[data-testid="swg-text-tags"] [data-swg-chip="decision"] [data-testid="swg-chip-count"]')).toHaveText("1/2");
  await expect(window.locator("[data-testid='swg-text-tags'] [data-testid='swg-chip-remove']")).toHaveCount(0);
  await expect(window.locator('[data-testid="swg-text-tags"] [data-swg-chip="meeting"]')).toHaveCount(0);
  await window.locator('[data-testid="swg-their-tags"] [data-swg-chip="meeting"] [data-testid="swg-chip-remove"]').click();
  await expect(window.locator('[data-testid="swg-their-tags"] [data-swg-chip="meeting"]').getByRole("button", { name: "Keep #meeting" })).toBeVisible();
  const add = window.locator('[data-testid="swg-chips"][data-swg-kind="add"] input');
  await add.fill("review");
  await add.press("Enter");
  await window.getByTestId("swg-review-changes").click();
  await expect(window.getByTestId("swg-preview-page")).toHaveCount(2);
  await window.getByTestId("swg-apply").click();
  await expect.poll(() => pageText(page, "Meetings/2026-10-01")).toContain("tags: project/alpha, review\n");
  // A page without a frontmatter gets one; its tag line, left with no tag, goes (written in turn after the first: waited for)
  await expect.poll(() => pageText(page, "Meetings/2026-10-15")).toBe("---\ntags: [review]\n---\n- [ ] Send the notes #todo\n");
  // Back in the view, the same pages picked, nothing left to change
  await expect(window.locator('[data-testid="swg-their-tags"] [data-swg-chip="review"]')).toBeVisible();
  await expect(window.getByTestId("swg-review-changes")).toBeDisabled();
});

test("Remove tag is reviewed; Back writes nothing, Apply keeps the word, only the # going", async ({ page }) => {
  const window = await openManager(page, "idea");
  await window.locator('[data-swg-tag="idea"] [data-testid="swg-tag-row"]').click();
  await window.locator('[data-swg-action="remove"]').click();
  await expect(window.getByTestId("swg-preview-page")).toHaveCount(2);
  await window.getByTestId("swg-back").click();
  expect(await pageText(page, "Journal/2026-10-30")).toContain("#idea");
  await window.locator('[data-swg-action="remove"]').click();
  await window.getByTestId("swg-apply").click();
  await expect.poll(() => pageText(page, "Journal/2026-10-30")).toContain("Thinking about idea of a garden.");
});

test("Remove tag taking it out of the text, with the space beside it; the page's own tags only leaves the text", async ({ page }) => {
  const window = await openManager(page, "idea");
  await window.locator('[data-swg-tag="idea"] [data-testid="swg-tag-row"]').click();
  await window.locator('[data-swg-action="remove"]').click();
  await window.getByTestId("swg-select").selectOption({ label: "The page's own tags only (frontmatter, tag lines)" });
  await expect(window.getByTestId("swg-review-title")).toHaveText("Remove #idea from the pages' own tags");
  // The review made anew keeps the choice focused
  await expect(window.getByTestId("swg-select")).toBeFocused();
  await expect(window.getByLabel("Take it out of the text")).toHaveCount(0);
  await expect(window.getByTestId("swg-preview-page")).toHaveCount(0);
  await window.getByTestId("swg-select").selectOption({ label: "Text and the page's own tags" });
  await window.getByLabel("Take it out of the text").check();
  await expect(window.getByLabel("Take it out of the text")).toBeChecked();
  await expect(window.getByTestId("swg-preview-page")).toHaveCount(2);
  await window.getByTestId("swg-apply").click();
  await expect.poll(() => pageText(page, "Journal/2026-10-30")).toContain("Thinking about of a garden.");
});

test("by page: a search by tags (a tag offered as typed), Untagged, Check all shown, the checked it hides said", async ({ page }) => {
  await command(page, "Silverware Tags: Tag pages");
  const window = page.getByRole("dialog", { name: "Tags", exact: true });
  const search = window.getByTestId("swg-search");
  await search.fill("#to");
  await expect(window.locator('[role="option"][data-swg-name="todo"]')).toBeVisible();
  await search.press("Tab");
  await expect(search).toHaveValue("#todo ");
  // #todo in a task, a table's cell: without the pages with #meeting, only Alpha
  await search.pressSequentially("-#meeting");
  await expect(window.getByTestId("swg-shown")).toHaveText("1 page shown");
  await expect(window.locator(`[data-swg-page="${pageName("Projects/Alpha")}"]`)).toBeVisible();
  await window.getByTestId("swg-check-shown").click();
  await expect(window.getByTestId("swg-detail-name")).toHaveText(pageName("Projects/Alpha"));
  await expect(window.getByTestId("swg-check-shown")).toBeDisabled();
  // Another search: the page checked stays so, said as hidden
  await search.fill("");
  await window.getByLabel("Untagged").check();
  await expect(window.locator(`[data-swg-page="${pageName("Recipes/Soup")}"]`)).toBeVisible();
  await expect(window.locator(`[data-swg-page="${pageName("Garage/Car")}"]`)).toHaveCount(0);
  await expect(window.getByTestId("swg-shown")).toContainText("1 checked hidden by the search");
  await expect(window.getByTestId("swg-detail-name")).toHaveText(pageName("Projects/Alpha"));
  // A folder's box checks the pages of it shown only
  await window.getByLabel("Untagged").uncheck();
  await search.fill("#todo -#decision");
  await window.locator(`[data-swg-page="${pageName("Meetings")}"] > [data-testid="swg-tree-row"] [data-testid="swg-tree-box"]`).check();
  await expect(window.getByTestId("swg-detail-name")).toHaveText("2 pages picked");
  await search.fill("#todo");
  await expect(window.locator(`[data-swg-page="${pageName("Meetings/2026-10-15")}"] [data-testid="swg-tree-box"]`)).toBeChecked();
  await expect(window.locator(`[data-swg-page="${pageName("Meetings/2026-10-01")}"] [data-testid="swg-tree-box"]`)).not.toBeChecked();
});

test("Page tags: the window by page with the page open picked, its tags changed", async ({ page }) => {
  await openPage(page, "Projects/Alpha/Plan");
  await command(page, "Silverware Tags: Page tags");
  const window = page.getByRole("dialog", { name: "Tags", exact: true });
  await expect(window.getByTestId("swg-detail-name")).toHaveText(pageName("Projects/Alpha/Plan"));
  await expect(window.locator("[data-testid='swg-their-tags'] [data-testid='swg-chip']")).toHaveCount(2);
  await window.locator('[data-testid="swg-their-tags"] [data-swg-chip="plan"] [data-testid="swg-chip-remove"]').click();
  const add = window.locator('[data-testid="swg-chips"][data-swg-kind="add"] input');
  await add.fill("draft");
  await add.press("Enter");
  await window.getByTestId("swg-review-changes").click();
  await window.getByTestId("swg-apply").click();
  await expect.poll(() => pageText(page, "Projects/Alpha/Plan")).toBe("---\ntags: [draft]\n---\n#project/alpha\n\nThe plan of Alpha.\n\n- Phase one #milestone\n- Phase two #milestone\n");
});

test("a tag on hundreds of pages: its pages listed a hundred at first, all reviewed and renamed", async ({ page }) => {
  const many = Object.fromEntries(Array.from({ length: 150 }, (_, i) => [`Many/${String(i).padStart(3, "0")}`, `#bulk\n\nPage ${i}.\n`]));
  await addPages(page, many);
  const window = await openManager(page, "bulk");
  await window.locator('[data-swg-tag="bulk"] [data-testid="swg-tag-row"]').click();
  await expect(window.locator("[data-testid='swg-pages'] [data-testid='swg-page-link']")).toHaveCount(100);
  await window.getByTestId("swg-more").click();
  await expect(window.locator("[data-testid='swg-pages'] [data-testid='swg-page-link']")).toHaveCount(150);
  await window.getByTestId("swg-name-field").fill("batch");
  await window.getByTestId("swg-name-field").press("Enter");
  await expect(window.getByTestId("swg-preview-page")).toHaveCount(150);
  // The first few open with their lines, the rest made as they are opened
  await expect(window.getByTestId("swg-diff-run")).toHaveCount(3);
  await window.locator('[data-testid="swg-preview-page"][data-swg-page$="Many/149"] summary').click();
  await expect(window.getByTestId("swg-diff-run")).toHaveCount(4);
  await window.getByTestId("swg-apply").click();
  await expect.poll(() => pageText(page, "Many/149")).toBe("#batch\n\nPage 149.\n");
  expect(await pageText(page, "Many/000")).toBe("#batch\n\nPage 0.\n");
});

test("the tags' panel: a click opens no window; its actions open it, F2 with the name to type", async ({ page }) => {
  const todo = await panelRow(page, "todo");
  await todo.click();
  const window = page.getByRole("dialog", { name: "Tags", exact: true });
  await expect(window).toHaveCount(0);
  await panelAction(page, todo, "Open in the Tags window");
  await expect(window.getByTestId("swg-name-field")).toHaveValue("todo");
  await page.keyboard.press("Escape");
  await expect(window).toHaveCount(0);
  // A double click opens it too
  await (await panelRow(page, "idea")).dblclick();
  await expect(window.getByTestId("swg-name-field")).toHaveValue("idea");
  await page.keyboard.press("Escape");
  await expect(window).toHaveCount(0);
  // A click picks the row (it opens nothing), F2 opens the window at it (the navigator's keys act on the row picked)
  const row = await panelRow(page, "milestone");
  await row.click();
  await page.keyboard.press("F2");
  await expect(window.getByTestId("swg-name-field")).toBeFocused();
  await expect(window.getByTestId("swg-name-field")).toHaveValue("milestone");
  // The rename module's button of a row, as its F2
  await page.keyboard.press("Escape");
  await expect(window).toHaveCount(0);
  await panelAction(page, await panelRow(page, "plan"), "Rename");
  await expect(window.getByTestId("swg-name-field")).toBeFocused();
  await expect(window.getByTestId("swg-name-field")).toHaveValue("plan");
});

test("the tags' panel: + adds the tag to the page open at once, − of one of its own takes it off", async ({ page }) => {
  await openPage(page, "Recipes/Soup");
  await panelAction(page, await panelRow(page, "idea"), "Add to the page open");
  await expect.poll(() => pageText(page, "Recipes/Soup")).toBe("---\ntitle: Soup\ntags: [idea]\n---\nCarrots, onions, salt.\n");
  // No window: one page, the user's own ask
  await expect(page.getByRole("dialog", { name: "Tags", exact: true })).toHaveCount(0);
  // Its own now: − in place of +
  const idea = await panelRow(page, "idea");
  await expect.poll(() => panelOffers(page, idea, ["Add to the page open", "Remove from the page open"])).toEqual({ "Add to the page open": false, "Remove from the page open": true });
  await panelAction(page, idea, "Remove from the page open");
  await expect.poll(() => pageText(page, "Recipes/Soup")).toBe("---\ntitle: Soup\n---\nCarrots, onions, salt.\n");
});

test("the tags' panel: a tag dragged onto a level is renamed under it, reviewed first", async ({ page }) => {
  const idea = await panelRow(page, "idea");
  await idea.dragTo(await panelRow(page, "project"));
  const window = page.getByRole("dialog", { name: "Tags", exact: true });
  await expect(window.getByTestId("swg-review-title")).toHaveText("Rename #idea to #project/idea");
  await window.getByTestId("swg-apply").click();
  await expect.poll(() => pageText(page, "Journal/2026-10-30")).toContain("Thinking about #project/idea of a garden.");
});

test("meta pages hidden and protected by default: their tags show nowhere, a rename passes them by", async ({ page }) => {
  const window = await openManager(page, "auto");
  // Library/Cars (meta/library) uses #auto too: one page counted, no meta tag, no Meta
  await expect(window.locator('[data-swg-tag="auto"] [data-testid="swg-count"]')).toHaveText("1");
  await expect(window.locator('[data-swg-tag="meta"]')).toHaveCount(0);
  await expect(window.locator('[data-swg-segment="meta"]')).toHaveCount(0);
  await window.locator('[data-swg-tag="auto"] [data-testid="swg-tag-row"]').click();
  await window.getByTestId("swg-name-field").fill("automobile");
  await window.getByTestId("swg-name-field").press("Enter");
  await expect(window.getByTestId("swg-preview-page")).toHaveCount(1);
  await window.getByTestId("swg-apply").click();
  await expect.poll(() => pageText(page, "Garage/Car")).toContain("#automobile");
  expect(await pageText(page, "Library/Cars")).toContain("writes #auto in its text");
  // By page: SilverBullet's meta pages left out (against SilverBullet the sample is in a folder of its own: opened)
  await window.locator('[data-swg-view="pages"]').click();
  if (pageName("Garage") !== "Garage") await window.locator(`[data-swg-page="${pageName("Garage").split("/")[0]}"] > [data-testid="swg-tree-row"] [data-testid="swg-tree-toggle"]`).click();
  await expect(window.locator(`[data-swg-page="${pageName("Library/Cars")}"]`)).toHaveCount(0);
  await expect(window.locator(`[data-swg-page="${pageName("Garage")}"]`)).toBeVisible();
});

test("the settings dialog turns the protection off: meta tags then shown apart, under Meta", async ({ page }) => {
  await command(page, "Silverware Tags: Settings");
  const settings = page.getByTestId("swg-settings");
  await expect(settings).toBeVisible();
  const save = settings.getByTestId("swg-settings-save");
  await expect(save).toBeDisabled();
  await settings.locator('[data-swg-setting="silverware.tags.protectMeta"] input').uncheck();
  await expect(save).toHaveText("Save and reload");
  // Reloaded with it off (the window opened on the page as loaded anew, not the one before)
  await Promise.all([page.waitForEvent("load"), save.click()]);
  await savedSettingsRunning(page);
  const window = await openManager(page, "todo");
  await window.locator('[data-swg-segment="meta"]').click();
  await expect(window.locator('[data-swg-tag="meta"]')).toBeVisible();
  await expect(window.locator('[data-swg-tag="todo"]')).toHaveCount(0);
});

test("a custom operation is a button of the tag, its changes reviewed and applied @playground", async ({ page }) => {
  // Defined as a space's script would (silverware.tags.defineOperations): the library page's example
  await page.evaluate(() => {
    type Helpers = { addPageTags(text: string, names: string[]): unknown };
    type Context = { tag: string; contexts(tag: string): Record<string, string[]> };
    const w = window as unknown as { playgroundTags: { defineOperations(definitions: unknown): string | undefined } };
    w.playgroundTags.defineOperations((helpers: Helpers) => [
      {
        name: "promote",
        label: "Make it the page's",
        pages: (context: Context) => context.contexts(context.tag).task ?? [],
        edit: (text: string, _page: string, context: Context) => helpers.addPageTags(text, [context.tag]),
      },
    ]);
  });
  const window = await openManager(page, "todo");
  await window.locator('[data-swg-tag="todo"] [data-testid="swg-tag-row"]').click();
  await window.locator('[data-swg-action="custom.promote"]').click();
  await expect(window.getByTestId("swg-review-title")).toHaveText("Make it the page's #todo");
  await window.getByTestId("swg-apply").click();
  await expect.poll(() => pageText(page, "Meetings/2026-10-15")).toBe("---\ntags: [todo]\n---\n#meeting\n\n- [ ] Send the notes #todo\n");
});

test("the window's tree: F2 the tag's name to type, Delete its Remove tag", async ({ page }) => {
  const window = await openManager(page, "idea");
  await window.locator('[data-swg-tag="idea"] [data-testid="swg-tag-row"]').click();
  const tree = window.getByTestId("swg-tags");
  await tree.focus();
  await page.keyboard.press("F2");
  await expect(window.getByTestId("swg-name-field")).toBeFocused();
  await tree.focus();
  await page.keyboard.press("Delete");
  await expect(window.getByTestId("swg-review-title")).toHaveText("Remove #idea");
});

test("several tags picked with Ctrl merged into one, reviewed", async ({ page }) => {
  const window = await openManager(page, "idea");
  await window.locator('[data-swg-tag="idea"] [data-testid="swg-tag-row"]').click();
  await window.locator('[data-swg-tag="plan"] [data-testid="swg-tag-row"]').click({ modifiers: ["Control"] });
  await expect(window.getByTestId("swg-detail-name")).toHaveText("2 tags picked");
  await window.locator('[data-swg-action="rename.merge"]').click();
  const into = window.locator("[data-testid='swg-ask'] [data-testid='swg-field']");
  await into.fill("thoughts");
  await into.press("Enter");
  await expect(window.getByTestId("swg-review-title")).toHaveText("Merge #idea #plan into #thoughts");
  await window.getByTestId("swg-apply").click();
  await expect.poll(() => pageText(page, "Projects/Alpha/Plan")).toContain("#project/alpha #thoughts");
  expect(await pageText(page, "Journal/2026-10-30")).toContain("Thinking about #thoughts of a garden.");
});

test("Cleanup: tags likely one merged into the one picked, tags used once listed", async ({ page }) => {
  await addPages(page, { "Notes/One": "#Idea\n\nAn idea.\n", "Notes/Two": "#ideas\n\nMore.\n" });
  const window = await openManager(page, "todo");
  await window.locator('[data-swg-view="cleanup"]').click();
  const group = window.locator("[data-testid='swg-cleanup-group']", { has: page.locator('[data-swg-chip="ideas"]') });
  await expect(group.getByTestId("swg-cleanup-choice")).toHaveCount(3);
  // The most used first, picked to merge into
  await expect(group.locator('input[value="idea"]')).toBeChecked();
  await group.locator('[data-swg-action="cleanup.merge"]').click();
  await expect(window.getByTestId("swg-review-title")).toHaveText("Merge #idea #Idea #ideas into #idea");
  await window.getByTestId("swg-apply").click();
  await expect.poll(() => pageText(page, "Notes/One")).toBe("#idea\n\nAn idea.\n");
  // (Written page by page: the second waited for as well)
  await expect.poll(() => pageText(page, "Notes/Two")).toBe("#idea\n\nMore.\n");
  // Back in Cleanup, the group merged gone (the index waited for: SilverBullet's indexes the pages a moment later)
  await expect(window.locator('[data-swg-view="cleanup"]')).toHaveAttribute("aria-selected", "true");
  await expect(group).toHaveCount(0);
  await expect(window.getByTestId("swg-cleanup-once")).toContainText("#milestone");
});

test("the tags' panel: the page open's tags marked; first only with the setting, read again as another page opens", async ({ page }) => {
  await openPage(page, "Projects/Alpha");
  await expect(await panelRow(page, "active")).toHaveClass(/here/);
  const rows = page.locator(onSilverBullet ? ".sb-nav-row" : "#tags-panel .row");
  const paths = async () => (await rows.evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.path))).filter((path) => !path?.includes("/"));
  // By default by name (folders first in SilverBullet, as its own tree): #active comes before #auto, #done after #decision
  await expect.poll(async () => (await paths()).filter((path) => path !== "project").slice(0, 4).join(" ")).toBe("active auto decision done");
  // The setting on (saved, the page loaded anew)
  await command(page, "Silverware Tags: Settings");
  const settings = page.getByTestId("swg-settings");
  await settings.locator('[data-swg-setting="silverware.tags.panelPageFirst"] input').check();
  await Promise.all([page.waitForEvent("load"), settings.getByTestId("swg-settings-save").click()]);
  await openPage(page, "Projects/Alpha");
  await savedSettingsRunning(page);
  await panelRow(page, "active");
  // The page's: #project (a level holding #project/alpha), #active, #done, #todo, before any other tag
  await expect.poll(async () => (await paths()).slice(0, 4).sort().join(" ")).toBe("active done project todo");
  await openPage(page, "Recipes/Soup");
  await expect(await panelRow(page, "active")).not.toHaveClass(/here/);
});

test("How new tags are written, a setting: as - lines where a page has none yet", async ({ page }) => {
  await command(page, "Silverware Tags: Settings");
  const settings = page.getByTestId("swg-settings");
  await settings.locator('[data-swg-setting="silverware.tags.newTagsForm"] select').selectOption("block");
  await Promise.all([page.waitForEvent("load"), settings.getByTestId("swg-settings-save").click()]);
  await openPage(page, "Recipes/Soup");
  await savedSettingsRunning(page);
  await panelAction(page, await panelRow(page, "idea"), "Add to the page open");
  await expect.poll(() => pageText(page, "Recipes/Soup")).toBe("---\ntitle: Soup\ntags:\n  - idea\n---\nCarrots, onions, salt.\n");
});

test("the window's tree kept as it is searched and walked with the arrows: its rows the same nodes, the search focused", async ({ page }) => {
  const window = await openManager(page, "todo");
  const rows = window.getByTestId("swg-tag-item");
  await expect(rows.first()).toBeVisible();
  // Each row and the search field marked as they are now
  await window.evaluate((root) => {
    for (const row of root.querySelectorAll("[data-testid='swg-tag-item'], [data-testid='swg-search']")) (row as HTMLElement & { swgKept?: boolean }).swgKept = true;
  });
  const search = window.getByTestId("swg-search");
  await search.focus();
  await search.press("e");
  await expect(window.locator('[data-testid="swg-tag-item"][data-swg-tag="auto"]')).toHaveCount(0);
  await search.press("ArrowDown");
  await search.press("ArrowDown");
  const picked = await window.locator('[data-testid="swg-tag-item"][aria-selected="true"]').getAttribute("data-swg-tag");
  await expect(window.getByTestId("swg-name-field")).toHaveValue(picked!);
  // (Those shown before and still: a level opened by the search shows rows of its own, new)
  const kept = await window.evaluate((root) =>
    [...root.querySelectorAll<HTMLElement>("[data-testid='swg-tag-item'], [data-testid='swg-search']")]
      .filter((row) => !row.matches("[data-testid='swg-tree-children'] [data-testid='swg-tag-item']"))
      .map((row) => [row.dataset.swgTag ?? "search", !!(row as HTMLElement & { swgKept?: boolean }).swgKept]),
  );
  expect(kept.length).toBeGreaterThan(2);
  expect(kept).toEqual(kept.map(([name]) => [name, true]));
  await expect(search).toBeFocused();
});
