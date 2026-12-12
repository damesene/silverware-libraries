// Silverware Assets' public way to extend it (docs/silverware-core-extensions.md): `silverware.assets.defineTypes` and
// `defineActions` called by a script of the space under Library/, its types and actions a JS module of its own, as
// anyone's extension (and our viewers) does. A mistake in a definition told, the others defined; Space Lua loaded again
// defines them again in place of those of before, not beside them.
import { expect, notifications, recordNotifications, reloadSpaceLua, test, waitForIndex } from "./helpers.ts";

const ICON = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'></svg>";

// A type drawing its preview itself, and one wrong (it matches no kind of file)
const TYPES = [
  "export default [",
  `  { name: "uitestdefined", label: "UI test", match: { kind: ["file"], ext: ["swadef"] }, icon: "${ICON}", views: { preview: (context) => {`,
  '    const drawn = document.createElement("div");',
  '    drawn.className = "uitest-defined";',
  '    drawn.textContent = "Defined: " + context.asset.path.split("/").pop();',
  "    return drawn;",
  "  } } },",
  `  { name: "uitestbroken", match: { kind: [] }, icon: "${ICON}" },`,
  "];",
  "",
].join("\n");

// An action in the menu of a file of that type, counting its runs on the window
const ACTIONS = [
  "export default [",
  '  { name: "uitestShout", label: "Shout", fits: (asset) => asset.kind === "file" && asset.path.endsWith(".swadef"), run: () => {',
  "    window.uiShouted = (window.uiShouted ?? 0) + 1;",
  "  } },",
  "];",
  "",
].join("\n");

const BROKEN = "Silverware Assets: types of file not defined: the type uitestbroken matches no kind of asset";

test("a type and an action defined from Space Lua: the file drawn by the type, the action in its menu; a wrong definition told; defined again as Space Lua loads again, not twice", async ({ page, space, library }) => {
  const at = await library({ "types.js": TYPES, "actions.js": ACTIONS });
  await library({
    "Defines.md": `\`\`\`space-lua\nsilverware.assets.defineTypes(js.importFromSpace("${at}/types.js"))\nsilverware.assets.defineActions(js.importFromSpace("${at}/actions.js"))\n\`\`\`\n`,
    // (A load of Space Lua ended, after Silverware Assets' end of its definitions at -900: counted on the window)
    "Loaded.md": "```space-lua\n-- priority: -950\nif js and js.window then\n  js.window.uiLoadsEnded = (js.window.uiLoadsEnded or 0) + 1\nend\n```\n",
  });
  await recordNotifications(page);
  await space.open({ Page: `# Page\n\n![[${space.folder}/note.swadef|||{ view: preview }]]\n` }, "Page", { "note.swadef": "x" });
  // Space Lua loaded once its pages are in the index (a page written as the space opens may be missed by its first
  // load): counted loads, the mistake told in each
  const ended = () => page.evaluate(() => (window as unknown as { uiLoadsEnded?: number }).uiLoadsEnded ?? 0);
  const told = () => notifications(page).then((all) => all.filter((one) => one.includes(BROKEN)).length);
  const loadAgain = async () => {
    const [loads, broken] = [await ended(), await told()];
    await reloadSpaceLua(page);
    await expect.poll(ended).toBeGreaterThan(loads);
    await expect.poll(told).toBeGreaterThan(broken);
    // (Told until closed: closed by its × as a user would, else it lies over the file's "…")
    const shown = page.locator(".sb-notifications > div", { hasText: BROKEN });
    await expect(shown).not.toHaveCount(0);
    for (let left = await shown.count(); left > 0; left--) await shown.first().locator(".sb-notification-dismiss").click();
    await expect(shown).toHaveCount(0);
  };
  await waitForIndex(page, "space-lua", `${at}/Defines@`);
  await waitForIndex(page, "space-lua", `${at}/Loaded@`);
  await loadAgain();
  // Told as every plugin tells a definition's mistake (scripts/definenotice.mjs): the page calling the function named
  expect((await notifications(page)).filter((one) => one.includes(BROKEN)).at(-1)).toContain(`Called on ${at}/Defines.`);
  const frame = page.locator("#sb-main [data-swa-type='uitestdefined']");
  await expect(frame.locator(".uitest-defined")).toHaveText("Defined: note.swadef");
  const shout = page.locator("[data-testid='swa-popup'] [data-testid='swa-menu-item']", { hasText: "Shout" });
  await frame.getByTestId("swa-more").click();
  await expect(shout).toHaveCount(1);
  await shout.click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { uiShouted?: number }).uiShouted)).toBe(1);
  await expect(page.getByTestId("swa-popup")).toHaveCount(0);
  // Space Lua loaded again: the script defines them again, the same ones, nothing taken off as the load ends (its last
  // block passed: the menu and the file read after it), the mistake told again. (That the registry is left as it was,
  // no file drawn anew for it, is core/defined.test.ts': a reload draws a type's preview anew for reasons of its own)
  await loadAgain();
  await frame.getByTestId("swa-more").click();
  await expect(shout).toHaveCount(1);
  await shout.click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { uiShouted?: number }).uiShouted)).toBe(2);
  await expect(frame.locator(".uitest-defined")).toHaveText("Defined: note.swadef");
});
