// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { silverBulletHost } from "../../../../silverware-core/src/host/silverbullet/silverbullet.ts";
import { MODULE_NAMES } from "../../bridge.ts";
import { SettingsDialog, type SettingsStore } from "../../settings.ts";
import { bridgeOf, silverBulletSpace } from "./index.ts";

describe("Silverware Tags' bridge, of the core's host", () => {
  it("tells SilverBullet's own pages as the host does, and its space says so", () => {
    const bridge = bridgeOf(silverBulletHost().host, { queryTags: () => [] });
    const space = silverBulletSpace(bridge);
    expect(["Library/Config", "Library", "Notes/Library/x"].map((page) => space.hostPages!.is(page))).toEqual([true, false, false]);
    expect(space.hostPages!.where).toBe("under Library/");
  });
});

describe("the settings dialog", () => {
  const store: SettingsStore = {
    read: async () => ({ modules: new Set(MODULE_NAMES), protectMeta: true, pageFirst: false, newTagsForm: "flow" }),
    canSave: false,
    save: async () => {},
    reload: async () => {},
    confirm: async () => true,
    flash: () => {},
  };
  const hint = () => document.querySelector('[data-swg-setting="silverware.tags.protectMeta"] .swg-settings-hint')?.textContent;

  it("says where the host's own pages are, as the host tells it; nothing of where where it tells none", async () => {
    await new SettingsDialog(document, store, "under Library/").open();
    expect(hint()).toMatch(/^SilverBullet's own pages \(under Library\/: libraries, the configuration, its API\) are left out/);
    document.body.replaceChildren();
    await new SettingsDialog(document, store).open();
    expect(hint()).toMatch(/^SilverBullet's own pages \(libraries, the configuration, its API\) are left out/);
  });
});
