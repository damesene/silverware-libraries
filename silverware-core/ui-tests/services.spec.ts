// Silverware Core's services (docs/silverware-core.md, *Services* F; silverware-core/src/services.ts): the one way a plugin
// offers its API to the others and takes theirs, internal between the plugins (no Space Lua API: a script here takes the
// registry from the core's module, `js.importFromSpace`, as a plugin's JS imports it). A service taken before it is
// offered is given as it comes; an offer as Space Lua loads again replaces the first; one needed and missing, or of a
// version that does not fit, is told to the user.
import type { Page } from "@playwright/test";
import { reloadSpaceLua } from "../../scripts/ui-test-helpers.ts";
import { expect, notifications, recordNotifications, test } from "./helpers.ts";

// A script taking a service of its own (priority 20) before another offers it (priority 10), each load: what it took
// kept on the window, which outlives a load of Space Lua (its Lua globals do not)
const GREETER = [
  "```space-lua",
  "-- priority: 20",
  "if js and js.window then",
  '  js.importFromSpace("Library/damesene/silverware-core.js").services.whenOffered({ name = "uitest-greeter", version = "1.0", title = "UI test greeter" }, { by = "UI test" }, function(api)',
  "    js.window.uiTakings = (js.window.uiTakings or 0) + 1",
  '    js.window.uiGreeting = api.greet("you")',
  "  end)",
  "end",
  "```",
  "",
  "```space-lua",
  "-- priority: 10",
  "if js and js.window then",
  "  js.window.uiLoads = (js.window.uiLoads or 0) + 1",
  "  local load = js.window.uiLoads",
  '  js.importFromSpace("Library/damesene/silverware-core.js").services.offer({ name = "uitest-greeter", version = "1.0", title = "UI test greeter" }, {',
  '    greet = function(who) return "hello " .. who .. " from load " .. load end,',
  "  })",
  "end",
  "```",
  "",
].join("\n");

// An extension's JS, handed the services by its Lua, taking Silverware Icons' API as a plugin of ours does
const EXTENSION = [
  "export function start(services) {",
  '  services.whenOffered({ name: "icons", version: "1.0", title: "Silverware Icons" }, { by: "UI test extension" }, (icons) => {',
  '    window.uiIconLabel = icons.text("lucide:house");',
  "  });",
  "}",
  "",
].join("\n");
const EXTENSION_PAGE = '```space-lua\nif js and js.window then\n  js.importFromSpace("Library/damesene/uitest-extension.js").start(js.importFromSpace("Library/damesene/silverware-core.js").services)\nend\n```\n';

// A script needing a service nobody offers
const NEEDING = '```space-lua\nif js and js.window then\n  js.importFromSpace("Library/damesene/silverware-core.js").services.whenOffered({ name = "uitest-missing", version = "1.0", title = "UI test service" }, { by = "UI test", required = true }, function() end)\nend\n```\n';

/** A value the page's scripts kept on the window, awaited where it is a promise (a Lua function's result called from JS) */
const kept = (page: Page, name: string) => page.evaluate(async (name) => String(await (window as unknown as Record<string, unknown>)[name]), name);

test("from Space Lua: a service taken before it is offered is given as it comes; offered again as Space Lua loads again, the new one is taken", async ({ page, space, libraryFiles }) => {
  await libraryFiles("UiServicesGreeter.md", () => GREETER);
  await space.open({ Page: "# Services\n" }, "Page");
  await expect.poll(() => kept(page, "uiGreeting")).toBe("hello you from load 1");
  expect(await kept(page, "uiTakings")).toBe("1");
  await reloadSpaceLua(page);
  await expect.poll(() => kept(page, "uiGreeting")).toBe("hello you from load 2");
  // (The load before's taking ended, told nothing more; the new one given the offer there was, the load before's (an
  // offer stays: a plugin's module offers once a window), then the new one as it came: three in all)
  expect(await kept(page, "uiTakings")).toBe("3");
});

test("from an extension's JS, handed the services by its Lua: Silverware Icons' API taken as a plugin of ours takes it", async ({ page, space, libraryFiles }) => {
  await libraryFiles("uitest-extension.js", () => EXTENSION);
  await libraryFiles("UiServicesExtension.md", () => EXTENSION_PAGE);
  await space.open({ Page: "# Services\n" }, "Page");
  await expect.poll(() => kept(page, "uiIconLabel")).toBe("House");
});

test("a service needed that nobody offers is told once as Space Lua has loaded, and again with each load", async ({ page, space, libraryFiles }) => {
  const told = "UI test needs UI test service (not installed, or not started): install it with Library: Install, then reload the page";
  await libraryFiles("UiServicesNeeding.md", () => NEEDING);
  await recordNotifications(page);
  await space.open({ Page: "# Services\n" }, "Page");
  await expect.poll(() => notifications(page).then((all) => all.filter((one) => one.includes(told)).length)).toBe(1);
  await reloadSpaceLua(page);
  await expect.poll(() => notifications(page).then((all) => all.filter((one) => one.includes(told)).length)).toBe(2);
});

/** The plugins taking Silverware Assets' API (shared/assets.ts `ASSETS`), as each says who it is (its viewers define their types through its Space Lua API instead) */
const ASSETS_TAKERS = ["Silverware Database"];
/** Those that do nothing without it, and say so where it is not there: its viewers, from their init pages */
const ASSETS_NEEDED_BY = ["Silverware Assets PDF", "Silverware Assets DOCX", "Silverware Assets XLSX"];

test("Silverware Assets offering an older API than the database was built for: told why, once", async ({ page, space, libraryFiles }) => {
  await libraryFiles("silverware-assets.js", (text) => {
    const older = text!.replace('{name:"assets",version:"1.0",', '{name:"assets",version:"0.9",');
    expect(older, "Silverware Assets' key as its bundle has it").not.toBe(text);
    return older;
  });
  await recordNotifications(page);
  await space.open({ Page: "# Services\n" }, "Page");
  for (const by of ASSETS_TAKERS) {
    const told = `${by} needs Silverware Assets 1.0 or later of its API (it offers 0.9): run Library: Update All, then reload the page`;
    await expect.poll(() => notifications(page).then((all) => all.filter((one) => one.includes(told)).length), by).toBe(1);
  }
});

test("Silverware Assets refused by its gate: the viewers needing it say so, the database starts without it", async ({ page, space, libraryFiles }) => {
  await libraryFiles("silverware-assets-api.md", (text) => {
    const needing = text!.replace("(major == 1 and minor < 0)", "(major == 1 and minor < 1)").replaceAll("Silverware Core 1.0 or later", "Silverware Core 1.1 or later");
    expect(needing, "the gate as scripts/coregate.mjs writes it").toContain("(major == 1 and minor < 1)");
    return needing;
  });
  await recordNotifications(page);
  await space.open({ Page: "# Services\n" }, "Page");
  for (const by of ASSETS_NEEDED_BY) {
    const told = `${by} needs Silverware Assets (not installed, or not started): install it with Library: Install, then reload the page`;
    await expect.poll(() => notifications(page).then((all) => all.filter((one) => one.includes(told)).length), by).toBe(1);
  }
  expect((await notifications(page)).filter((one) => one.startsWith("Silverware Database needs Silverware Assets"))).toEqual([]);
});

test("Silverware Assets not installed: the viewers needing it say so, from their init pages", async ({ page, space, libraryFiles }) => {
  for (const name of ["silverware-assets-api.md", "silverware-assets-init.md"]) await libraryFiles(name, () => undefined);
  await recordNotifications(page);
  await space.open({ Page: "# Services\n" }, "Page");
  for (const by of ASSETS_NEEDED_BY) {
    const told = `${by} needs Silverware Assets (not installed, or not started): install it with Library: Install, then reload the page`;
    await expect.poll(() => notifications(page).then((all) => all.filter((one) => one.includes(told)).length), by).toBe(1);
  }
});
