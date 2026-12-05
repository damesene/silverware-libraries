// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { type SilverBulletApi, silverBulletHost } from "../../../../silverware-core/src/host/silverbullet/silverbullet.ts";
import { bridgeOf } from "./bridgeof.ts";
import { editorsOf } from "../../../../shared/editor.ts";

/** The core's host over SilverBullet's API in memory, what it was asked kept */
function host(more: Partial<SilverBulletApi> = {}) {
  const asked: unknown[][] = [];
  let config = "";
  const made = silverBulletHost();
  made.handed({
    readPage: async () => config,
    saveConfigPage: async (text: string) => void (config = text),
    confirm: async (...args: unknown[]) => (asked.push(["confirm", ...args]), true),
    filterBox: async (...args: unknown[]) => (asked.push(["filterBox", ...args]), { index: 1 }),
    ...more,
  } as unknown as SilverBulletApi);
  return { host: made.host, asked, config: () => config };
}

describe("Silverware Layout's bridge, of the core's host", () => {
  it("picks by the filter box, its hint, the index of the option picked given back", async () => {
    const { host: given, asked } = host();
    const picked = await bridgeOf(given, {}).filterBox!("Mode", [
      { name: "a", description: "", index: 0 },
      { name: "b", description: "", index: 1 },
    ]);
    expect(picked).toEqual({ index: 1 });
    expect(asked[0]![3]).toBe("Type to filter");
  });

  it("asks before a deletion with SilverBullet's danger button, before anything else with its plain one", async () => {
    const { host: given, asked } = host();
    const bridge = bridgeOf(given, {});
    await bridge.confirmDelete!("Delete?");
    await bridge.confirm!("Close?");
    expect(asked).toEqual([
      ["confirm", "Delete?", { destructive: true }],
      ["confirm", "Close?", undefined],
    ]);
  });

  it("saves a setting in the Configuration Manager's block, or in Silverware Layout's own given its marker", async () => {
    const { host: given, config } = host();
    const bridge = bridgeOf(given, {});
    await bridge.saveSettings!({ "silverware.layout.textWidth": "800px" });
    await bridge.saveSettings!({ "silverware.layout.guides": [1] }, "-- managed-by: silverware-layout");
    expect(config()).toContain("-- managed-by: configuration-manager\nconfig.set(\"silverware.layout.textWidth\", \"800px\")");
    expect(config()).toContain("-- managed-by: silverware-layout\nconfig.set(\"silverware.layout.guides\", { 1 })");
  });

  it("keeps Silverware Editor's API where it was taken", () => {
    const editor = editorsOf(undefined);
    expect(bridgeOf(host().host, { editor })).toMatchObject({ editor });
    expect(bridgeOf(host().host, {})).not.toHaveProperty("editor");
  });

  it("renders a cell's markdown as the core's host renders a page, expanded, its offsets marked; refuses where none was rendered", async () => {
    const rendered = bridgeOf(host({ renderMarkdown: async (text: string, expand?: boolean, positions?: boolean) => `${text} ${expand} ${positions}` }).host, {});
    expect(await rendered.renderMarkdown!("a")).toBe("a true true");
    await expect(bridgeOf(host().host, {}).renderMarkdown!("a")).rejects.toThrow(/rendered no markdown/);
  });
});
