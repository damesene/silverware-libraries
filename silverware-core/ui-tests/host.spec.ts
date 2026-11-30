// The host every plugin takes (docs/silverware-core.md, *Services* B): SilverBullet's API handed over once by the core's
// API page, one platform of it. What a SilverBullet changing its API would break shows here, by name.
import { expect, test } from "./helpers.ts";

// A module beside the core importing it as a plugin's bundle does, reading the host (a test's pages are in a folder of
// its own: their names' last part read)
const PROBE = [
  'import * as core from "./silverware-core.js";',
  "export const opened = async () => (await core.host().platform.editor.documentName()).split(\"/\").pop();",
  'export const setting = () => core.host().platform.settings.get("silverware.probe.none", "fallen back");',
  "export const listed = async () => (await core.host().platform.space.list()).some((name) => name.endsWith(\"/Other\")) ? \"listed\" : \"not listed\";",
  "",
].join("\n");

const PAGE = [
  "# Host",
  "",
  'Host: ${(function() local probe = js.importFromSpace("Library/damesene/swk-host-probe.js") return probe.opened() .. ", " .. probe.listed() .. ", " .. probe.setting() end)()}',
  "",
].join("\n");

test("the host is SilverBullet's API as the core's API page handed it: the page open, the space, the settings (the index: Silverware Database's tests)", async ({ page, space, libraryFiles }) => {
  await libraryFiles("swk-host-probe.js", () => PROBE);
  await space.open({ Page: PAGE, Other: "other\n" }, "Page");
  await expect(page.locator("#sb-editor")).toContainText("Host: Page, listed, fallen back");
});
