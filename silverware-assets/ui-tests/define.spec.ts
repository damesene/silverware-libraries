// Silverware Assets' public way to extend it (docs/silverware-core-extensions.md): `silverware.assets.defineTypes` and
// `defineActions` called by a script of the space under Library/, its types and actions a JS module of its own, as
// anyone's extension (and our viewers) does. A mistake in a definition told, the others defined; Space Lua loaded again
// defines them again in place of those of before, not beside them.
import { expect, notifications, recordNotifications, reloadSpaceLua, test } from "./helpers.ts";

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
  });
  await recordNotifications(page);
  await space.open({ Page: `# Page\n\n![[${space.folder}/note.swadef|||{ view: preview }]]\n` }, "Page", { "note.swadef": "x" });
  const frame = page.locator("#sb-main [data-swa-type='uitestdefined']");
  await expect(frame.locator(".uitest-defined")).toHaveText("Defined: note.swadef");
  await expect.poll(() => notifications(page).then((all) => all.filter((one) => one.includes(BROKEN)).length)).toBe(1);
  const shout = page.locator(".swa-popup .swa-menu-item", { hasText: "Shout" });
  await frame.locator(".swa-more").click();
  await expect(shout).toHaveCount(1);
  await shout.click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { uiShouted?: number }).uiShouted)).toBe(1);
  await expect(page.locator(".swa-popup")).toHaveCount(0);
  // Space Lua loaded again: the script defines them again, the same ones; one type drawing the file, one action, the
  // mistake told again
  await reloadSpaceLua(page);
  await expect.poll(() => notifications(page).then((all) => all.filter((one) => one.includes(BROKEN)).length)).toBe(2);
  await expect(frame.locator(".uitest-defined")).toHaveText("Defined: note.swadef");
  await frame.locator(".swa-more").click();
  await expect(shout).toHaveCount(1);
  await shout.click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { uiShouted?: number }).uiShouted)).toBe(2);
});
