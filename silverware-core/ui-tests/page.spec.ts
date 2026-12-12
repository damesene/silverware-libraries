// The page's geometry (docs/silverware-core.md, *Services* D): SilverBullet's panels over the page, watched once for
// every plugin by the core. At a narrow window SilverBullet lays its space tree over the page: opening it ticks the
// panels' `changed` and makes `overPage()` true.
import { runSilverBulletCommand } from "../../scripts/ui-test-helpers.ts";
import { expect, test } from "./helpers.ts";

// (Narrow enough for SilverBullet to lay its tree over the page, as Silverware Layout's navpanel-touch.spec.ts has it)
test.use({ viewport: { width: 600, height: 800 } });

// A module beside the core importing it as a plugin's bundle does, the page's geometry subscribed to and read from the
// test's page
const PROBE = [
  'import * as core from "./silverware-core.js";',
  "let ticks = 0;",
  "core.page.panels.changed.subscribe(() => ticks++);",
  "window.swkPageProbe = { ticks: () => ticks - 1, overPage: () => core.page.panels.overPage() };",
  'export const ready = () => "ready";',
  "",
].join("\n");

const PAGE = ["# Page", "", 'Probe: ${(function() return js.importFromSpace("Library/damesene/swk-page-probe.js").ready() end)()}', ""].join("\n");

type Probe = { swkPageProbe: { ticks(): number; overPage(): boolean } };

test("the space tree opened over a narrow page ticks the panels' change and lies over the page", async ({ page, space, libraryFiles }) => {
  await libraryFiles("swk-page-probe.js", () => PROBE);
  await space.open({ Page: PAGE }, "Page");
  await expect(page.locator("#sb-editor")).toContainText("Probe: ready");
  const probe = () => page.evaluate(() => ({ ticks: (window as unknown as Probe).swkPageProbe.ticks(), overPage: (window as unknown as Probe).swkPageProbe.overPage() }));
  const before = await probe();
  expect(before.overPage).toBe(false);
  expect(await runSilverBulletCommand(page, "Navigate: Tree")).toBe(true);
  await expect(page.locator(".sb-nav-root")).toBeVisible();
  await expect.poll(async () => (await probe()).ticks).toBeGreaterThan(before.ticks);
  await expect.poll(async () => (await probe()).overPage).toBe(true);
});
