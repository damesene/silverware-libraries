// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ViewDefinition } from "./core/view.ts";
import { type SilverBulletApi, silverBulletHost } from "../../silverware-core/src/host/silverbullet/silverbullet.ts";

/** SilverBullet's API as the core's API page hands it */
type Api = SilverBulletApi;
import { memoryPages } from "./store/pages/testing.ts";

const ROOT = "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties: {}\n---\n";
const TWICE = "```silverware-database\nid: tasks\n```\n\nmiddle\n\n```silverware-database\nid: tasks\n```\n";

/** SilverBullet's API over a space of pages in memory, `open` the page in its editor */
function bridgeOf(pages: Record<string, string>, open: string) {
  const memory = memoryPages(pages, { open });
  const { editor, space, index, writer } = memory.platform;
  const told: string[] = [];
  const bridge: Api = {
    getCurrentPage: async () => String(await editor.documentName()),
    getText: async () => String(await editor.text()),
    getCursor: async () => 0,
    replaceRange: async (from, to, text) => void (await writer.replace(from, to, text)),
    navigate: async () => {},
    readPage: async (name) => String(await space.read(name)),
    writePage: async (name, text) => void (await writer.write(name, text)),
    deletePage: async (name) => void (await space.remove!(name)),
    listPages: async () => [...(await space.list())],
    renamePage: async (from, to) => space.rename!(from, to),
    renamePrefix: async () => {},
    queryTag: async (tag) => [...(await index.objects(tag))],
    flash: (message) => void told.push(message),
    confirm: async () => true,
    prompt: async () => undefined,
    getConfig: async (_path, fallback) => fallback,
    saveConfigPage: async () => {},
  };
  return { memory, bridge, told };
}

/** A view picked in a place: its picker's menu opened, the item of that label pressed */
function pickView(root: ParentNode, label: string): void {
  root.querySelector<HTMLButtonElement>(".swd-view-picker")!.click();
  [...document.querySelectorAll<HTMLElement>(".swd-menu .swd-menu-item")].find((item) => item.querySelector(".swd-label")?.textContent === label)!.click();
}
/** Two views, "a" and "b": the place's picker picks one */
const VIEWS: ViewDefinition[] = ["a", "b"].map((name) => ({ name, label: name, icon: name, render: (_host, element) => void element.replaceChildren(name) }));
// What was started done: its reads, writes and the places drawn by them, the fake timers the test starts moved on (a
// real pause was too short for a loaded machine, every test file at once)
const settle = () => vi.advanceTimersByTimeAsync(20);

// A module of its own for each test: what Silverware Database keeps across loads of Space Lua (its core, its history) is the
// module's, and each test has a space of its own
let defineViews: typeof import("./index.ts").defineViews;
let defineConverters: typeof import("./index.ts").defineConverters;
// Started as Space Lua loads: SilverBullet's API handed to the core's host (one per window: per test, as its module), the
// database started on it
let init: (api: Api) => void;
let render: typeof import("./index.ts").render;
let resetDefinitions: typeof import("./index.ts").resetDefinitions;
let runCommand: typeof import("./index.ts").runCommand;
beforeEach(async () => {
  vi.resetModules();
  let start: typeof import("./index.ts").init;
  ({ defineConverters, defineViews, init: start, render, resetDefinitions, runCommand } = await import("./index.ts"));
  const made = silverBulletHost();
  init = (api) => {
    made.handed(api);
    start({}, made.host);
  };
});

afterEach(() => {
  vi.useRealTimers();
  resetDefinitions();
  document.body.replaceChildren();
});

describe("Silverware Database in SilverBullet", () => {
  it("writes a view picked into the block it was picked in, told by its place in the text (the other out of view too); nothing where that is not told", async () => {
    vi.useFakeTimers();
    const { memory, bridge, told } = bridgeOf({ Page: TWICE, "Page/db-tasks": ROOT }, "Page");
    // Where SilverBullet's editor says each place is: the block it was drawn for
    const places = new Map<Element, number>();
    init({ ...bridge, posAtDOM: async (element: Element) => places.get(element) });
    defineViews(VIEWS);
    const [first, second] = [render("id: tasks", "Page"), render("id: tasks", "Page")];
    places.set(first, 0);
    places.set(second, TWICE.lastIndexOf("```silverware-database"));
    document.body.append(first, second);
    await settle();
    pickView(second, "b");
    await settle();
    expect(memory.pages.get("Page")).toBe("```silverware-database\nid: tasks\n```\n\nmiddle\n\n```silverware-database\nid: tasks\nview: b\n```\n");
    // The second alone in the page (the first out of view, CodeMirror keeping it out): its own block all the same
    memory.pages.set("Page", TWICE);
    const lone = render("id: tasks", "Page");
    places.set(lone, TWICE.lastIndexOf("```silverware-database"));
    document.body.replaceChildren(lone);
    await settle();
    pickView(lone, "b");
    await settle();
    expect(memory.pages.get("Page")).toBe("```silverware-database\nid: tasks\n```\n\nmiddle\n\n```silverware-database\nid: tasks\nview: b\n```\n");
    // A place whose place is not told: which is which cannot be told, nothing written
    memory.pages.set("Page", TWICE);
    const unknown = render("id: tasks", "Page");
    document.body.replaceChildren(unknown);
    await settle();
    pickView(unknown, "b");
    await settle();
    expect(memory.pages.get("Page")).toBe(TWICE);
    expect(told.some((one) => one.includes("cannot be told"))).toBe(true);
  });

  it("lets the places and the tidying of before go as it starts again (Space Lua loaded again)", () => {
    vi.useFakeTimers();
    const { bridge } = bridgeOf({}, "Page");
    init(bridge);
    init(bridge);
    expect(vi.getTimerCount()).toBe(1);
  });

  it("says a view that cannot be one once, not again with the definitions after it", () => {
    const { bridge } = bridgeOf({}, "Page");
    init(bridge);
    expect(defineViews([{ name: "Bad" } as unknown as ViewDefinition])).toContain("Bad");
    expect(defineViews(VIEWS)).toBeUndefined();
  });

  it("says a view defined twice in one call once", () => {
    const { bridge } = bridgeOf({}, "Page");
    init(bridge);
    expect(defineViews([...VIEWS, VIEWS[0]!])).toContain("defined twice");
    expect(defineViews([{ ...VIEWS[0]!, name: "c" }])).toBeUndefined();
  });

  it("says what of the converters defined cannot be one, the definitions a list or a function giving one", () => {
    const tasks = { name: "tasks", label: "Tasks", read: () => undefined };
    expect(defineConverters([tasks, { name: "Bad" }])).toContain(`"Bad" is no converter's name`);
    expect(defineConverters(() => [tasks])).toBeUndefined();
    // A function is given HELPERS: the built-in converters' own parts
    let given: Record<string, unknown> = {};
    defineConverters((helpers: Record<string, unknown>) => ((given = helpers), [tasks]));
    const names = ["readBlocks", "allBlocks", "readLine", "inlineMarks", "plainText", "readValue", "joinedValues", "inferProperty", "keyFromLabel", "labelOfKey", "writeAttribute", "writeTaskLine", "escapedAttributes", "tasks"];
    expect(names.filter((name) => given[name] === undefined)).toEqual([]);
    // Given frozen, the tasks converter too: no converter changes them for the others, the built-in one included
    expect([Object.isFrozen(given), Object.isFrozen(given.tasks)]).toEqual([true, true]);
    expect(defineConverters("nope")).toBe("Silverware Database: definitions are a list, or a function giving one");
  });

  it("takes the blocks shown over as it starts again, drawn and written as before", async () => {
    vi.useFakeTimers();
    const { memory, bridge } = bridgeOf({ Page: "```silverware-database\nid: tasks\n```\n", "Page/db-tasks": ROOT }, "Page");
    init(bridge);
    defineViews(VIEWS);
    const element = render("id: tasks", "Page");
    document.body.append(element);
    await settle();
    init(bridge);
    await settle();
    expect(element.querySelector("[inert]")).toBeNull();
    pickView(element, "b");
    await settle();
    expect(memory.pages.get("Page")).toBe("```silverware-database\nid: tasks\nview: b\n```\n");
  });

  it("writes a database picked at the cursor, or makes a new one first in the list (Insert database, /database)", async () => {
    const { memory, bridge } = bridgeOf({ Page: "", "Page/db-tasks": ROOT }, "Page");
    const moved: number[] = [];
    const offered: string[][] = [];
    let pick: string | undefined;
    init({
      ...bridge,
      getCursor: async () => 0,
      moveCursor: async (at) => void moved.push(at),
      prompt: async () => "Ideas",
      filterBox: async (_label, options) => {
        offered.push(options.map((one) => one.name));
        return options.find((one) => one.name === pick);
      },
    });
    pick = "Tasks";
    await runCommand("Silverware Database: Insert database");
    expect(offered[0]).toEqual(["New database…", "Tasks"]);
    // (Through the page writer, a line after it; the cursor after it)
    const tasks = "```silverware-database\nid: tasks\n```\n";
    expect(memory.pages.get("Page")).toBe(tasks);
    expect(moved).toEqual([tasks.length]);
    pick = undefined;
    await runCommand("Silverware Database: Insert database");
    expect(memory.pages.get("Page")).toBe(tasks);
    pick = "New database…";
    await runCommand("Silverware Database: Insert database");
    expect(memory.pages.has("Page/db-ideas")).toBe(true);
    // (At the cursor, the page's start: a blank line between it and the block after)
    expect(memory.pages.get("Page")).toBe(`\`\`\`silverware-database\nid: ideas\n\`\`\`\n\n${tasks}`);
  });

  it("puts the cursor past the block's closing fence where nothing comes between it and the text after", async () => {
    const { memory, bridge } = bridgeOf({ Page: "text\n", "Page/db-tasks": ROOT }, "Page");
    const moved: number[] = [];
    init({ ...bridge, getCursor: async () => 4, moveCursor: async (at) => void moved.push(at), filterBox: async (_label, options) => options.find((one) => one.name === "Tasks") });
    await runCommand("Silverware Database: Insert database");
    const page = "text\n\n```silverware-database\nid: tasks\n```\n";
    expect(memory.pages.get("Page")).toBe(page);
    // (On the fence its markdown would show: past its line break, the page's end)
    expect(moved).toEqual([page.length]);
  });

  it("puts no block in a page changed since it was read, and says so", async () => {
    const { memory, bridge, told } = bridgeOf({ Page: "text\n", "Page/db-tasks": ROOT }, "Page");
    let reads = 0;
    init({
      ...bridge,
      // (The page edited between the read and the write)
      getText: async () => (reads++ ? "text\nmore\n" : String(await bridge.getText())),
      getCursor: async () => 5,
      filterBox: async (_label, options) => options.find((one) => one.name === "Tasks"),
    });
    await runCommand("Silverware Database: Insert database");
    expect(memory.pages.get("Page")).toBe("text\n");
    expect(told.at(-1)).toBe("Silverware Database: the page changed since it was read: left alone: the database's block was not put in");
  });

  it("converts the lines selected into a new database, its block under them, the lines still selected", async () => {
    const text = "Intro\n- [ ] Call @ada [due: 2026-11-12]\n  - [ ] sub\n- [x] Done #sales\nAfter\n";
    const { memory, bridge } = bridgeOf({ Page: text }, "Page");
    let selection = { from: text.indexOf("Call"), to: text.indexOf("#sales") };
    init({ ...bridge, prompt: async () => "Calls", getSelection: async () => selection, setSelection: async (from, to) => void (selection = { from, to }) });
    await runCommand("Silverware Database: Convert selection to database");
    const page = memory.pages.get("Page")!;
    const lines = "- [ ] Call @ada [due: 2026-11-12]\n  - [ ] sub\n- [x] Done #sales\n";
    // (Shown first as the converter asks: a board by Status)
    // (A blank line after it too: the page writer's codeBlocks part sets a block apart)
    expect(page).toBe(`Intro\n${lines}\n\`\`\`silverware-database\nid: calls\nview: board\nboard.groupBy: status\n\`\`\`\n\nAfter\n`);
    expect(page.slice(selection.from, selection.to)).toBe(lines);
    expect(memory.pages.get("Page/db-calls/Call")).toContain("- [ ] sub");
    expect(memory.pages.get("Page/db-calls/Done")).toMatch(/^---\ntags: \[db, sales\]/);
  });

  it("writes no view the converter asks for where it is turned off: the place shows the first one on", async () => {
    const text = "- [ ] One\n";
    const { memory, bridge } = bridgeOf({ Page: text }, "Page");
    const getConfig = async (path: string, fallback: unknown) => (path === "silverware.database.views.board.enabled" ? false : fallback);
    init({ ...bridge, getConfig, prompt: async () => "One", getSelection: async () => ({ from: 0, to: 0 }), setSelection: async () => {} });
    await runCommand("Silverware Database: Convert selection to database");
    expect(memory.pages.get("Page")).toBe("- [ ] One\n\n```silverware-database\nid: one\n```\n");
  });

  it("converts the cursor's line with those under it, and says where nothing is to convert", async () => {
    const text = "- [ ] One\n\n  more\n- [ ] Two";
    const { memory, bridge, told } = bridgeOf({ Page: text, Other: "plain text" }, "Page");
    init({ ...bridge, prompt: async () => "One", getSelection: async () => ({ from: 3, to: 3 }), setSelection: async () => {} });
    await runCommand("Silverware Database: Convert selection to database");
    expect([...memory.pages.keys()].filter((name) => name.startsWith("Page/db-one/"))).toEqual(["Page/db-one/One"]);
    init({ ...bridge, getText: async () => "plain text", getSelection: async () => ({ from: 0, to: 5 }), setSelection: async () => {} });
    await runCommand("Silverware Database: Convert selection to database");
    expect(told.at(-1)).toContain("nothing here to convert");
  });

  it("keeps a change undoable as Space Lua loads again (a setting saved), its bridge a new one", async () => {
    const { memory, bridge } = bridgeOf({ Page: "text\n" }, "Page");
    init({ ...bridge, prompt: async () => "Ideas" });
    await runCommand("Silverware Database: New database");
    expect(memory.pages.has("Page/db-ideas")).toBe(true);
    init({ ...bridge });
    await runCommand("Silverware Database: Undo");
    expect(memory.pages.has("Page/db-ideas")).toBe(false);
  });
});
