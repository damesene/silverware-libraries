// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { type SilverBulletApi, silverBulletHost } from "../../../../silverware-core/src/host/silverbullet/silverbullet.ts";
import { layerVariable } from "../../../../shared/layers.ts";
import { hostTablePlatform } from "./platform.ts";

/** SilverBullet's API over one page, as the core's API page hands it */
function host(more: Partial<SilverBulletApi> = {}) {
  const made = silverBulletHost();
  made.handed({ getCurrentPage: async () => "Page", getText: async () => "", getConfig: async (_: string, fallback: unknown) => fallback, listPages: async () => ["Page"], ...more } as unknown as SilverBulletApi);
  return made;
}

afterEach(() => {
  document.documentElement.removeAttribute("style");
  delete (globalThis as unknown as Record<string, unknown>).__silverwareTable;
  (globalThis as unknown as Record<string, (() => void) | undefined>).__silverwareTableEvents?.();
});

describe("Silverware Table started in SilverBullet, on the core's host", () => {
  it("sets the layers its style page lays its elements in, as a plugin alone in a space (no other sets them)", async () => {
    vi.resetModules();
    const { start } = await import("./api.ts");
    // (Silverware Core sets them too as it is evaluated, step 6: taken off, so the table's own setting is what is seen)
    document.documentElement.removeAttribute("style");
    expect(document.documentElement.style.getPropertyValue(layerVariable("dialog"))).toBe("");
    start({}, host().host);
    expect(document.documentElement.style.getPropertyValue(layerVariable("dialog"))).not.toBe("");
  });

  it("is the host's editor, space, user and settings, with what the init page hands over of its own", async () => {
    const made = host({ renderMarkdown: async (text, expand) => (expand ? `<p>${text}</p>` : text) });
    const platform = hostTablePlatform(made.host, { evalExpression: (expression) => `= ${expression}`, layout: "layout" });
    expect(platform.editor).toBe(made.host.platform.editor);
    expect(platform.settings).toBe(made.host.platform.settings);
    expect(await platform.renderer.markdownToHtml!("a")).toBe("<p>a</p>");
    expect(await platform.renderer.evaluate!("1")).toBe("= 1");
    expect(platform.layout).toBe("layout");
    expect(Object.keys(hostTablePlatform(made.host, {}).renderer)).toEqual(["markdownToHtml"]);
  });

  it("renders cells as the core's host renders them, expanded; refuses where it rendered none", async () => {
    await expect(hostTablePlatform(host().host, {}).renderer.markdownToHtml!("a")).rejects.toThrow(/rendered no markdown/);
  });
});
