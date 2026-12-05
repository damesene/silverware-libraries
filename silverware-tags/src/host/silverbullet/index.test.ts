// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { type SilverBulletApi, silverBulletHost } from "../../../../silverware-core/src/host/silverbullet/silverbullet.ts";
import { MODULE_NAMES } from "../../bridge.ts";
import { SettingsDialog, type SettingsStore } from "../../settings.ts";
import { bridgeOf, silverBulletSpace, tagRecordsIn } from "./index.ts";

describe("Silverware Tags' bridge, of the core's host", () => {
  it("tells SilverBullet's own pages as the host does, and its space says so", () => {
    const bridge = bridgeOf(silverBulletHost().host);
    const space = silverBulletSpace(bridge);
    expect(["Library/Config", "Library", "Notes/Library/x"].map((page) => space.hostPages!.is(page))).toEqual([true, false, false]);
    expect(space.hostPages!.where).toBe("under Library/");
  });

  it("reads the tags of the core's index: the tag objects of a tag, the hashtags of a table's rows", async () => {
    const made = silverBulletHost();
    const objects: Record<string, unknown[]> = {
      tag: [
        { tag: "tag", name: "a", page: "P", parent: "paragraph", ref: "P@1" },
        { tag: "item", tags: ["tag"], name: "x", page: "P" },
        { tag: "tag", name: "b", page: "Q", parent: "task" },
      ],
      table: [{ tag: "table", tags: ["c", "d"], page: "T" }, { tag: "table", page: "T" }],
    };
    made.handed({ queryTag: async (tag: string) => objects[tag] ?? [] } as unknown as SilverBulletApi);
    const space = silverBulletSpace(bridgeOf(made.host));
    expect(await space.tagRecords()).toEqual([
      { name: "a", page: "P", parent: "page" },
      { name: "b", page: "Q", parent: "task" },
      { name: "c", page: "T", parent: "table" },
      { name: "d", page: "T", parent: "table" },
    ]);
    expect(tagRecordsIn([], [{ tags: "c", page: "T" }])).toEqual([]);
  });

  it("reads the tags whole while a page is being indexed, and tells a page taken in once the index is whole", async () => {
    const made = silverBulletHost();
    let tags: unknown[] = [{ tag: "tag", name: "a", page: "P", parent: "paragraph" }];
    let idle = true;
    made.handed({ queryTag: async (tag: string) => (tag === "tag" ? tags : []), indexIdle: async () => idle } as unknown as SilverBulletApi);
    const space = silverBulletSpace(bridgeOf(made.host));
    let indexed = 0;
    space.onIndexed(() => indexed++);
    expect((await space.tagRecords()).map((one) => one.name)).toEqual(["a"]);
    // P being indexed anew, its objects cleared meanwhile: the reading before answers, nothing told yet
    idle = false;
    tags = [];
    made.told("page:index", "P");
    expect((await space.tagRecords()).map((one) => one.name)).toEqual(["a"]);
    expect(indexed).toBe(0);
    tags = [{ tag: "tag", name: "b", page: "P", parent: "paragraph" }];
    idle = true;
    made.told("mq:emptyQueue:indexQueue");
    await vi.waitFor(() => expect(indexed).toBe(1));
    expect((await space.tagRecords()).map((one) => one.name)).toEqual(["b"]);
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
