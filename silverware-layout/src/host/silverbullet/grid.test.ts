// @vitest-environment jsdom
// SilverBullet's side of a grid: a cell rendered and written through what the init page hands over, the cursor moved,
// and the frame's widget menu (.sb-lua-directive-block, a .sb-widget-menu-bar of Reload, Copy, Edit in it) hidden.
import { afterEach, describe, expect, it, vi } from "vitest";
import { type SilverBulletApi, testHost } from "silverware-core/testing";
import { editorsOf } from "../../../../shared/editor.ts";
import { pageWriter } from "../../../../shared/pages/writer.ts";
import type { LayoutHost } from "../../host.ts";
import { insertGridAtCursor, silverBulletGridHost, silverBulletPutHost } from "./grid.ts";

/** The core's test host over one page open in memory, what it was asked kept */
function hostOf(text: string, overrides: Partial<SilverBulletApi> = {}, at = 0) {
  const asked: unknown[][] = [];
  const made = testHost({
    pages: { Page: text },
    open: "Page",
    selection: { from: at, to: at },
    overrides: {
      // (The centring kept where it was asked)
      moveCursor: async (at: number, center?: boolean) => void asked.push(["moveCursor", at, ...(center === undefined ? [] : [center])]),
      confirm: async (...args: [string, { destructive?: boolean }?]) => (asked.push(["confirm", ...args]), true),
      ...overrides,
    },
  });
  const state = {
    get text() {
      return made.pages.get("Page")!;
    },
    get moved() {
      return asked.filter(([what]) => what === "moveCursor").map(([, ...args]) => args);
    },
    get flashed() {
      return made.notifications.map((one) => one.message);
    },
  };
  const writerOf = (host: LayoutHost) => pageWriter({ editor: host.platform.editor, space: host.platform.space, writer: host.writer });
  return { made, state, asked, writerOf, host: silverBulletGridHost(made.host, {}, writerOf(made.host)) };
}

afterEach(() => document.body.replaceChildren());

describe("/grid", () => {
  const EMPTY = "<grid>\n<cell>\n\n\n\n</cell>\n<cell>\n\n\n\n</cell>\n</grid>";

  it("puts a grid at the cursor through the page writer, a blank line after a paragraph, the cursor in its first cell", async () => {
    const { made, state, writerOf } = hostOf("Para\n", {}, 5);
    await insertGridAtCursor(made.host, writerOf(made.host));
    expect(state.text).toBe(`Para\n\n${EMPTY}\n`);
    expect(state.moved).toEqual([[`Para\n\n<grid>\n<cell>\n\n`.length]]);
    expect(state.text.slice(state.moved[0]![0] as number)).toMatch(/^\n\n<\/cell>/);
    expect(state.flashed).toEqual([]);
  });

  it("leaves a page changed since it was read alone, says so, the cursor where it was", async () => {
    // (The page edited between the read and the write)
    let reads = 0;
    const { made, state, writerOf } = hostOf("Para\n", { getText: async () => (reads++ ? "Para\nmore\n" : "Para\n") }, 5);
    await insertGridAtCursor(made.host, writerOf(made.host));
    expect(state.text).toBe("Para\n");
    expect(state.moved).toEqual([]);
    expect(state.flashed).toEqual(["Silverware Layout: the page changed since it was read: left alone: no grid was put in"]);
  });
});

describe("SilverBullet's grid host", () => {
  it("renders a cell as the core's host renders a page, expanded, its offsets marked; refuses where none was rendered", async () => {
    expect(await hostOf("", { renderMarkdown: async (text, expand, positions) => `<b>${text} ${expand} ${positions}</b>` }).host.renderMarkdown("x")).toBe("<b>x true true</b>");
    await expect(hostOf("").host.renderMarkdown("x")).rejects.toThrow(/rendered no markdown/);
    expect(await hostOf("page").host.pageText()).toBe("page");
  });

  it("asks before a cell's deletion with SilverBullet's danger button", async () => {
    const { host, asked } = hostOf("");
    expect(await host.confirmDelete("Delete?")).toBe(true);
    expect(asked).toEqual([["confirm", "Delete?", { destructive: true }]]);
  });

  it("edits a cell in Silverware Editor's editor where its API was taken", () => {
    // (An API of its own, not the stand-in)
    const editor = { ...editorsOf(undefined) };
    const { made, writerOf } = hostOf("");
    expect(silverBulletGridHost(made.host, { editor }, writerOf(made.host)).editors).toBe(editor);
    expect(silverBulletGridHost(made.host, {}, writerOf(made.host)).editors).not.toBe(editor);
  });

  it("writes a cell through the page writer, says why it did not, moves the cursor centred, says a problem", async () => {
    const { state, host } = hostOf("<grid>\n<cell>\nA\n</cell>\n</grid>\n");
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
    hostOf("").host.settle(grid);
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

describe("Wrap in grid's host", () => {
  it("picks by the filter box, its hint, the index of the option picked given back", async () => {
    const asked: unknown[][] = [];
    const { made, writerOf } = hostOf("", { filterBox: async (...args: unknown[]) => (asked.push(args), { name: "b", index: 1 }) });
    const picked = await silverBulletPutHost(made.host, writerOf(made.host)).pick("Mode", [
      { name: "a", description: "" },
      { name: "b", description: "" },
    ]);
    expect(picked).toBe(1);
    expect(asked[0]![2]).toBe("Type to filter");
  });
});
