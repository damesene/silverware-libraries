// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { testHost } from "silverware-core/testing";
import { OWN_MARKER, PATHS } from "./config.ts";
import type { Controller } from "./core/controller.ts";
import { init, saveSettings } from "./index.ts";
import type { Icons } from "../../shared/icons.tsx";
import { hostCommands } from "./host/silverbullet/hostcommands.ts";

const CONFIG = "Library/Config";

// (The controller of the window, as index.ts keeps it)
const slot = globalThis as unknown as Record<string, Controller | undefined>;
const running = () => slot.__silverwareToolbar;

afterEach(() => {
  running()?.stop();
  delete slot.__silverwareToolbar;
  document.body.innerHTML = "";
});

describe("Silverware Toolbar on the core's host", () => {
  it("saves the settings in one write: scalars in the Configuration Manager's block, the favourites in its own, a key taken out of both", async () => {
    const config = ["```space-lua", "-- managed-by: configuration-manager", 'config.set("silverware.toolbar.old", 1)', "```", "", "```space-lua", OWN_MARKER, 'config.set("silverware.toolbar.old", 1)', "```", ""].join("\n");
    const made = testHost({ pages: { [CONFIG]: config } });
    const writes = vi.spyOn(made.api, "saveConfigPage");
    await saveSettings(made.host, { "silverware.toolbar.shortcut": "Ctrl-q", [PATHS.toolbars]: [{ name: "One" }], "silverware.toolbar.old": undefined });
    expect(writes).toHaveBeenCalledTimes(1);
    const written = made.pages.get(CONFIG)!;
    expect(written).toContain('-- managed-by: configuration-manager\nconfig.set("silverware.toolbar.shortcut", "Ctrl-q")\n```');
    expect(written).toContain(`${OWN_MARKER}\nconfig.set("${PATHS.toolbars}", `);
    expect(written).not.toContain("silverware.toolbar.old");
  });

  it("writes settings of an older model back migrated, once, naming the document they are saved in", async () => {
    // The model of 1: the rows alone
    const made = testHost({ config: { "silverware.toolbar.favorites": [[{ id: "formats.bold" }]] } });
    await init(made.host);
    await vi.waitFor(() => expect(made.notifications.map((one) => one.message)).toEqual([`Silverware Toolbar: your settings were updated to its version 3 (${CONFIG})`]), { timeout: 5_000 });
    expect(made.pages.get(CONFIG)).toContain(`config.set("${PATHS.version}", 3)`);
  });

  it("takes what the init page hands over anew, the settings the same: the toolbar running kept", async () => {
    const made = testHost();
    const first = () => {};
    await init(made.host, { startCompletion: first });
    const controller = running();
    expect(controller?.own).toEqual({ startCompletion: first });
    const startCompletion = () => {};
    await init(made.host, { startCompletion });
    expect(running()).toBe(controller);
    expect(controller!.own).toEqual({ startCompletion });
  });

  it("is started anew with Silverware Icons' API offered after it started (its icons drawn by it), kept as the same is given again", async () => {
    const made = testHost();
    await init(made.host);
    const before = running();
    const icons: Icons = { markup: (value, base) => `<i class="${base}-icon">${value}</i>`, text: (value) => value, pick: () => () => undefined };
    await init(made.host, {}, icons);
    const now = running();
    expect(now).not.toBe(before);
    await init(made.host, {}, icons);
    expect(running()).toBe(now);
  });

  it("reads SilverBullet's commands by name, those it hides marked", async () => {
    const made = testHost({ overrides: { listCommands: async () => ({ "Text: Bold": { name: "Text: Bold", key: "Ctrl-b" }, Hidden: { name: "Hidden", hide: true }, None: 3 }) } });
    expect(await hostCommands(made.host.commands())).toEqual([{ name: "Text: Bold" }, { name: "Hidden", hidden: true }]);
  });
});
