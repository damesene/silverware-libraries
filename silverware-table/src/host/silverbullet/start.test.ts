// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { type SilverBulletApi, silverBulletHost } from "../../../../silverware-core/src/host/silverbullet/silverbullet.ts";
import { layerVariable } from "../../../../shared/layers.ts";
import { hostTablePlatform } from "./platform.ts";

/** SilverBullet's API over one page, as the core's API page hands it */
function host() {
  const made = silverBulletHost();
  made.handed({ getCurrentPage: async () => "Page", getText: async () => "", getConfig: async (_: string, fallback: unknown) => fallback, listPages: async () => ["Page"] } as unknown as SilverBulletApi);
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
    expect(document.documentElement.style.getPropertyValue(layerVariable("dialog"))).toBe("");
    start({}, host().host);
    expect(document.documentElement.style.getPropertyValue(layerVariable("dialog"))).not.toBe("");
  });

  it("is the host's editor, space, user and settings, with what the init page hands over of its own", async () => {
    const made = host();
    const platform = hostTablePlatform(made.host, { markdownToHtml: (text) => `<p>${text}</p>`, evalExpression: (expression) => `= ${expression}`, layout: "layout" });
    expect(platform.editor).toBe(made.host.platform.editor);
    expect(platform.settings).toBe(made.host.platform.settings);
    expect(await platform.renderer.markdownToHtml!("a")).toBe("<p>a</p>");
    expect(await platform.renderer.evaluate!("1")).toBe("= 1");
    expect(platform.layout).toBe("layout");
    expect(hostTablePlatform(made.host, {}).renderer).toEqual({});
  });
});
