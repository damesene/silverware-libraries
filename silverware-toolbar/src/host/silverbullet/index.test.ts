// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { type SilverBulletApi, silverBulletHost } from "../../../../silverware-core/src/host/silverbullet/silverbullet.ts";
import { OWN_MARKER, PATHS } from "../../bridge.ts";
import { saveSettings } from "../../index.ts";
import { bridgeOf } from "./index.ts";

describe("Silverware Toolbar's bridge, of the core's host", () => {
  it("saves the settings in one write: scalars in the Configuration Manager's block, the favourites in its own, a key taken out of both", async () => {
    let config = ["```space-lua", "-- managed-by: configuration-manager", 'config.set("silverware.toolbar.old", 1)', "```", "", "```space-lua", OWN_MARKER, 'config.set("silverware.toolbar.old", 1)', "```", ""].join("\n");
    let writes = 0;
    const made = silverBulletHost();
    made.handed({ readPage: async () => config, saveConfigPage: async (text: string) => void ((config = text), writes++) } as unknown as SilverBulletApi);
    await saveSettings(bridgeOf(made.host, {}), { "silverware.toolbar.shortcut": "Ctrl-q", [PATHS.favorites]: [{ name: "One" }], "silverware.toolbar.old": undefined });
    expect(writes).toBe(1);
    expect(config).toContain('-- managed-by: configuration-manager\nconfig.set("silverware.toolbar.shortcut", "Ctrl-q")\n```');
    expect(config).toContain(`${OWN_MARKER}\nconfig.set("${PATHS.favorites}", `);
    expect(config).not.toContain("silverware.toolbar.old");
  });

  it("keeps what the init page hands over of its own", () => {
    const startCompletion = () => {};
    expect(bridgeOf(silverBulletHost().host, { startCompletion, icons: "icons" })).toMatchObject({ startCompletion, icons: "icons" });
  });

  it("names the document the settings are saved in, as the host does (the migration's notification says it)", () => {
    expect(bridgeOf(silverBulletHost().host, {}).settingsDocument).toBe("Library/Config");
  });
});
