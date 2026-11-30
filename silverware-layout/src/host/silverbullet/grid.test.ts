// @vitest-environment jsdom
// SilverBullet's side of a grid: a cell rendered and written through what the init page hands over, the cursor moved,
// and the frame's widget menu (.sb-lua-directive-block, a .sb-widget-menu-bar of Reload, Copy, Edit in it) hidden.
import { afterEach, describe, expect, it, vi } from "vitest";
import { pageWriter } from "../../../../shared/pages/writer.ts";
import type { Bridge } from "../../bridge.ts";
import { silverBulletPlatform } from "../../../../shared/silverbullet/platform.ts";
import { insertGridAtCursor, silverBulletGridHost } from "./grid.ts";

/** A bridge over one page open in memory */
function bridgeOf(text: string, extra: Partial<Bridge> = {}) {
  const state = { text, moved: [] as unknown[][], flashed: [] as string[] };
  const bridge = {
    getCurrentPage: () => "Page",
    getText: () => state.text,
    replaceRange: (from: number, to: number, insert: string) => void (state.text = state.text.slice(0, from) + insert + state.text.slice(to)),
    readPage: () => state.text,
    writePage: (_page: string, written: string) => void (state.text = written),
    listPages: () => [{ name: "Page" }],
    flash: (message: string) => void state.flashed.push(message),
    moveCursor: (...args: unknown[]) => void state.moved.push(args),
    ...extra,
  } as Bridge;
  return { state, bridge, host: silverBulletGridHost(bridge, pageWriter(silverBulletPlatform(bridge))) };
}

afterEach(() => document.body.replaceChildren());

describe("/grid", () => {
  const EMPTY = "<grid>\n<cell>\n\n\n\n</cell>\n<cell>\n\n\n\n</cell>\n</grid>";

  it("puts a grid at the cursor through the page writer, a blank line after a paragraph, the cursor in its first cell", async () => {
    const { state, bridge } = bridgeOf("Para\n", { getCursor: () => 5 });
    await insertGridAtCursor(bridge, pageWriter(silverBulletPlatform(bridge)));
    expect(state.text).toBe(`Para\n\n${EMPTY}\n`);
    expect(state.moved).toEqual([[`Para\n\n<grid>\n<cell>\n\n`.length]]);
    expect(state.text.slice(state.moved[0]![0] as number)).toMatch(/^\n\n<\/cell>/);
    expect(state.flashed).toEqual([]);
  });

  it("leaves a page changed since it was read alone, says so, the cursor where it was", async () => {
    const { state, bridge } = bridgeOf("Para\n", { getCursor: () => 5 });
    // (The page edited between the read and the write)
    let reads = 0;
    const read = bridge.getText;
    const changing = { ...bridge, getText: () => (reads++ ? "Para\nmore\n" : read()) } as Bridge;
    await insertGridAtCursor(changing, pageWriter(silverBulletPlatform(changing)));
    expect(state.text).toBe("Para\n");
    expect(state.moved).toEqual([]);
    expect(state.flashed).toEqual(["Silverware Layout: the page changed since it was read: left alone: no grid was put in"]);
  });
});

describe("SilverBullet's grid host", () => {
  it("renders a cell through what the init page hands over, and says so where it hands nothing", async () => {
    expect(await bridgeOf("", { renderMarkdown: (text) => `<b>${text}</b>` }).host.renderMarkdown("x")).toBe("<b>x</b>");
    await expect(bridgeOf("").host.renderMarkdown("x")).rejects.toThrow(/renderMarkdown/);
    expect(await bridgeOf("page").host.pageText()).toBe("page");
  });

  it("writes a cell through the page writer, says why it did not, moves the cursor centred, says a problem", async () => {
    const { state, host } = bridgeOf("<grid>\n<cell>\nA\n</cell>\n</grid>\n");
    expect(await host.writeCell({ body: "<cell>\nA\n</cell>", occurrence: 0, of: 1, cell: 0, content: "B" })).toBeUndefined();
    expect(state.text).toBe("<grid>\n<cell>\n\nB\n\n</cell>\n</grid>\n");
    expect(await host.writeCell({ body: "<cell>\nA\n</cell>", occurrence: 0, of: 1, cell: 0, content: "C" })).toBe("its grid changed since it was read: left alone");
    expect(await host.writeAttributes({ body: "<cell>\n\nB\n\n</cell>", occurrence: 0, of: 1, attributes: { width: "900" } })).toBeUndefined();
    expect(state.text.startsWith('<grid width="900">\n')).toBe(true);
    host.moveCursor(7);
    expect(state.moved).toEqual([[7, true]]);
    host.problem("no");
    expect(state.flashed).toEqual(["no"]);
  });

  it("hides the frame's button bar once the grid is in the page", async () => {
    const frame = document.createElement("div");
    frame.className = "sb-lua-directive-block swl-grid-widget";
    const bar = Object.assign(document.createElement("div"), { className: "sb-widget-menu-bar" });
    const grid = document.createElement("div");
    bridgeOf("").host.settle(grid);
    // In the page a frame later, as SilverBullet puts a widget's content in after its renderer returns: its bar in a
    // div of the frame, beside the content
    const inner = document.createElement("div");
    const content = Object.assign(document.createElement("div"), { className: "content" });
    content.append(grid);
    inner.append(bar, content);
    frame.append(inner);
    document.body.append(frame);
    await vi.waitFor(() => expect(bar.style.getPropertyValue("display")).toBe("none"));
    expect(bar.style.getPropertyPriority("display")).toBe("important");
  });
});
