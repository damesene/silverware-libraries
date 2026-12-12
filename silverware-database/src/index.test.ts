// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ViewDefinition } from "./core/view.ts";
import { type SilverBulletApi, type TestHost, type TestHostOptions, testHost } from "silverware-core/testing";
import { indexObject } from "./store/pages/testing.ts";

const ROOT = "---\ntags: [db-root]\n_database:\n  id: tasks\n  name: Tasks\n  version: 1\n  properties: {}\n---\n";
const TWICE = "```silverware-database\nid: tasks\n```\n\nmiddle\n\n```silverware-database\nid: tasks\n```\n";

/** SilverBullet over a space of pages in memory (the core's test host), `open` the page in its editor; its index a page's frontmatter, as SilverBullet's */
function spaceOf(pages: Record<string, string>, open: string, options: TestHostOptions = {}): TestHost {
  return testHost({
    pages,
    open,
    index: (tag, now) => [...now].map(([name, text]) => indexObject(name, text)).filter((object) => (object.tags as readonly string[]).includes(tag)),
    ...options,
  });
}
/** The notifications' messages, in order */
const toldIn = (test: TestHost) => test.notifications.map((one) => one.message);
/** SilverBullet's filter box, its option of that name picked */
const picking = (name: () => string | undefined): SilverBulletApi["filterBox"] => async (_label, options) => options.find((one) => one.name === name());

/** A view picked in a place: its picker's menu opened, the item of that label pressed */
function pickView(root: ParentNode, label: string): void {
  root.querySelector<HTMLButtonElement>(".swd-view-picker")!.click();
  [...document.querySelectorAll<HTMLElement>(".swd-menu .swd-menu-item")].find((item) => item.querySelector(".swd-label")?.textContent === label)!.click();
}
/** Two views, "a" and "b": the place's picker picks one */
const VIEWS: ViewDefinition[] = ["a", "b"].map((name) => ({ name, label: name, icon: name, component: () => name }));
/** Views as a module gives them: a function given the kit */
const given = (views: readonly unknown[]) => () => views;
// What was started done: its reads, writes and the places drawn by them, the fake timers the test starts moved on (a
// real pause was too short for a loaded machine, every test file at once)
const settle = () => vi.advanceTimersByTimeAsync(20);

// A module of its own for each test: what Silverware Database keeps across loads of Space Lua (its core, its history) is the
// module's, and each test has a space of its own
let defineViews: typeof import("./index.ts").defineViews;
let defineConverters: typeof import("./index.ts").defineConverters;
// Started as Space Lua loads: SilverBullet's API handed to the core's host (the test's memory, or another API given), the
// database started on it
let init: (test: TestHost, api?: SilverBulletApi) => void;
let render: typeof import("./index.ts").render;
let resetDefinitions: typeof import("./index.ts").resetDefinitions;
let runCommand: typeof import("./index.ts").runCommand;
beforeEach(async () => {
  vi.resetModules();
  let start: typeof import("./index.ts").init;
  ({ defineConverters, defineViews, init: start, render, resetDefinitions, runCommand } = await import("./index.ts"));
  init = (test, api) => {
    test.hand(api);
    start({}, test.host);
  };
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  resetDefinitions();
  document.body.replaceChildren();
});

describe("Silverware Database in SilverBullet", () => {
  it("writes a view picked into the block it was picked in, told by its place in the text (the other out of view too); nothing where that is not told", async () => {
    vi.useFakeTimers();
    const test = spaceOf({ Page: TWICE, "Page/db-tasks": ROOT }, "Page");
    // Where SilverBullet's editor says each place is: the block it was drawn for
    const { pages, places } = test;
    init(test);
    defineViews(given(VIEWS));
    const [first, second] = [render("id: tasks", "Page"), render("id: tasks", "Page")];
    places.set(first, 0);
    places.set(second, TWICE.lastIndexOf("```silverware-database"));
    document.body.append(first, second);
    await settle();
    pickView(second, "b");
    await settle();
    expect(pages.get("Page")).toBe("```silverware-database\nid: tasks\n```\n\nmiddle\n\n```silverware-database\nid: tasks\nview: b\n```\n");
    // The second alone in the page (the first out of view, CodeMirror keeping it out): its own block all the same
    pages.set("Page", TWICE);
    const lone = render("id: tasks", "Page");
    places.set(lone, TWICE.lastIndexOf("```silverware-database"));
    document.body.replaceChildren(lone);
    await settle();
    pickView(lone, "b");
    await settle();
    expect(pages.get("Page")).toBe("```silverware-database\nid: tasks\n```\n\nmiddle\n\n```silverware-database\nid: tasks\nview: b\n```\n");
    // A place whose place is not told: which is which cannot be told, nothing written
    pages.set("Page", TWICE);
    const unknown = render("id: tasks", "Page");
    document.body.replaceChildren(unknown);
    await settle();
    pickView(unknown, "b");
    await settle();
    expect(pages.get("Page")).toBe(TWICE);
    expect(toldIn(test).some((one) => one.includes("cannot be told"))).toBe(true);
  });

  it("lets the places and the tidying of before go as it starts again (Space Lua loaded again)", () => {
    vi.useFakeTimers();
    const test = spaceOf({}, "Page");
    init(test);
    init(test);
    expect(vi.getTimerCount()).toBe(1);
  });

  it("says a view that cannot be one once, not again with the definitions after it", () => {
    init(spaceOf({}, "Page"));
    expect(defineViews(given([{ name: "Bad" }]))).toContain("Bad");
    expect(defineViews(given(VIEWS))).toBeUndefined();
  });

  it("refuses views given as a list, not a function given the kit, defining none of them", () => {
    init(spaceOf({}, "Page"));
    expect(defineViews(VIEWS)).toBe(`Silverware Database: views are given by a function, export default (HELPERS) => [ … ]: see "Your own views" in Silverware Database's page`);
    expect(defineViews(given(VIEWS))).toBeUndefined();
  });

  it("tells a 2.x helper named by a module's function, before any view is drawn", () => {
    init(spaceOf({}, "Page"));
    expect(defineViews(({ editValue }: { editValue: unknown }) => [{ ...VIEWS[0]!, editValue }])).toBe('Silverware Database: the definitions failed: HELPERS.editValue is gone in Silverware Database 3.0: see "Moving a view to 3.0" in its library page');
  });

  it("says a view defined twice in one call once", () => {
    init(spaceOf({}, "Page"));
    expect(defineViews(given([...VIEWS, VIEWS[0]!]))).toContain("defined twice");
    expect(defineViews(given([{ ...VIEWS[0]!, name: "c" }]))).toBeUndefined();
  });

  it("says what of the converters defined cannot be one, the definitions one, a list or a function giving them", () => {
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
    // (One shape everywhere, shared/definitions.ts: a value alone is one definition, checked as one)
    expect(defineConverters("nope")).toBe('Silverware Database: "undefined" is no converter\'s name: lower case letters, digits and -, starting with a letter');
  });

  it("takes the blocks shown over as it starts again, drawn and written as before", async () => {
    vi.useFakeTimers();
    const test = spaceOf({ Page: "```silverware-database\nid: tasks\n```\n", "Page/db-tasks": ROOT }, "Page");
    const { pages } = test;
    init(test);
    defineViews(given(VIEWS));
    const element = render("id: tasks", "Page");
    document.body.append(element);
    await settle();
    init(test);
    await settle();
    expect(element.querySelector("[inert]")).toBeNull();
    pickView(element, "b");
    await settle();
    expect(pages.get("Page")).toBe("```silverware-database\nid: tasks\nview: b\n```\n");
  });

  it("lets a place out of the page a minute go, its still copy kept; draws it anew as soon as its element is back, not at the next tidying", async () => {
    vi.useFakeTimers();
    const { DatabasesData } = await import("./core/data.ts");
    // (Each database's data held: by whom, let go as its place goes)
    let held = 0;
    const use = DatabasesData.prototype.use;
    vi.spyOn(DatabasesData.prototype, "use").mockImplementation(function (this: InstanceType<typeof DatabasesData>, id: string) {
      const data = use.call(this, id);
      held++;
      let released = false;
      return { ...data, release: () => void (released || ((released = true), held--, data.release())) };
    });
    const test = spaceOf({ Page: "```silverware-database\nid: tasks\nview: a\n```\n", "Page/db-tasks": ROOT }, "Page");
    init(test);
    // A view drawing its items as they were, counted as it is drawn (a place made anew draws it again)
    let drawn = 0;
    defineViews(given([{ name: "a", label: "a", icon: "a", component: () => ((drawn += 1), "Fix login") }]));
    const element = render("id: tasks\nview: a", "Page");
    document.body.append(element);
    await settle();
    const before = drawn;
    expect(held).toBe(1);
    // CodeMirror drops the block out of view: SilverBullet takes the element out of the page, as it is. Seen out by a
    // tidying (every 5 s), let go by the one more than a minute after
    element.remove();
    await vi.advanceTimersByTimeAsync(70_000);
    expect(held).toBe(0);
    expect(element.querySelector(".swd-place-body")?.hasAttribute("inert")).toBe(true);
    expect(element.textContent).toContain("Fix login");
    // Scrolled into view again: SilverBullet puts the same element back; its place drawn anew at once, the next tidying
    // 5 s away
    document.body.append(element);
    await settle();
    expect(drawn).toBe(before + 1);
    expect(held).toBe(1);
    expect(element.querySelector(".swd-place-body")?.hasAttribute("inert")).toBe(false);
  });

  it("draws at once an element first put in the page after its place was let go (a block below the view as the page opened)", async () => {
    vi.useFakeTimers();
    const test = spaceOf({ Page: "```silverware-database\nid: tasks\nview: a\n```\n", "Page/db-tasks": ROOT }, "Page");
    init(test);
    let drawn = 0;
    defineViews(given([{ name: "a", label: "a", icon: "a", component: () => ((drawn += 1), "Fix login") }]));
    // (SilverBullet renders every block of the page as it opens, putting its element in the page only as it is scrolled
    // to: here, after its place was let go)
    const element = render("id: tasks\nview: a", "Page");
    await vi.advanceTimersByTimeAsync(70_000);
    const before = drawn;
    // (In a wrapper of SilverBullet's, as its code widget puts it in; the next tidying 5 s away)
    const wrapper = document.createElement("div");
    wrapper.append(element);
    document.body.append(wrapper);
    await settle();
    expect(drawn).toBe(before + 1);
  });

  it("holds an element out of the page ten minutes no more, yet draws it anew where SilverBullet still gives it back", async () => {
    vi.useFakeTimers();
    const test = spaceOf({ Page: "```silverware-database\nid: tasks\nview: a\n```\n", "Page/db-tasks": ROOT }, "Page");
    init(test);
    let drawn = 0;
    defineViews(given([{ name: "a", label: "a", icon: "a", component: () => ((drawn += 1), "Fix login") }]));
    const element = render("id: tasks\nview: a", "Page");
    document.body.append(element);
    await settle();
    const before = drawn;
    element.remove();
    await vi.advanceTimersByTimeAsync(11 * 60_000);
    // (Held weakly by then, as SilverBullet's cache holds it while the page is open and unedited: given back, its place
    // drawn anew at once, the next tidying 5 s away)
    document.body.append(element);
    await settle();
    expect(drawn).toBe(before + 1);
    expect(element.querySelector(".swd-place-body")?.hasAttribute("inert")).toBe(false);
  });

  it("draws at once an element out of the page as Space Lua loaded again, as it is back", async () => {
    vi.useFakeTimers();
    const test = spaceOf({ Page: "```silverware-database\nid: tasks\nview: a\n```\n", "Page/db-tasks": ROOT }, "Page");
    init(test);
    let drawn = 0;
    const view = { name: "a", label: "a", icon: "a", component: () => ((drawn += 1), "Fix login") };
    defineViews(given([view]));
    const element = render("id: tasks\nview: a", "Page");
    document.body.append(element);
    await settle();
    element.remove();
    init(test);
    defineViews(given([view]));
    await settle();
    const before = drawn;
    document.body.append(element);
    await settle();
    expect(drawn).toBe(before + 1);
  });

  it("lets the elements of a page go as another is opened (SilverBullet's cache of widgets emptied): back, not drawn", async () => {
    vi.useFakeTimers();
    const test = spaceOf({ Page: "```silverware-database\nid: tasks\nview: a\n```\n", "Page/db-tasks": ROOT, Other: "" }, "Page");
    init(test);
    let drawn = 0;
    defineViews(given([{ name: "a", label: "a", icon: "a", component: () => ((drawn += 1), "Fix login") }]));
    const element = render("id: tasks\nview: a", "Page");
    document.body.append(element);
    await settle();
    element.remove();
    await vi.advanceTimersByTimeAsync(70_000);
    test.editor.open = "Other";
    test.told("editor:pageLoaded", "Other");
    await settle();
    const before = drawn;
    // (Never so in SilverBullet: here to tell it is let go, not drawn as it is put in the page nor by a tidying)
    document.body.append(element);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(drawn).toBe(before);
  });

  it("keeps the elements of the page opened as it is told (its blocks below the view): drawn at once as they are put in the page", async () => {
    vi.useFakeTimers();
    const test = spaceOf({ Page: "```silverware-database\nid: tasks\nview: a\n```\n", "Page/db-tasks": ROOT }, "Page");
    init(test);
    let drawn = 0;
    defineViews(given([{ name: "a", label: "a", icon: "a", component: () => ((drawn += 1), "Fix login") }]));
    const element = render("id: tasks\nview: a", "Page");
    await vi.advanceTimersByTimeAsync(70_000);
    test.told("editor:pageLoaded", "Page");
    await settle();
    const before = drawn;
    document.body.append(element);
    await settle();
    expect(drawn).toBe(before + 1);
  });

  it("writes a database picked at the cursor, or makes a new one first in the list (Insert database, /database)", async () => {
    const offered: string[][] = [];
    let pick: string | undefined;
    const test = spaceOf({ Page: "", "Page/db-tasks": ROOT }, "Page", {
      answers: { prompt: "Ideas" },
      overrides: {
        filterBox: async (_label, options) => {
          offered.push(options.map((one) => one.name));
          return options.find((one) => one.name === pick);
        },
      },
    });
    const { pages, editor } = test;
    init(test);
    pick = "Tasks";
    await runCommand("Silverware Database: Insert database");
    expect(offered[0]).toEqual(["New database…", "Tasks"]);
    // (Through the page writer, a line after it; the cursor after it)
    const tasks = "```silverware-database\nid: tasks\n```\n";
    expect(pages.get("Page")).toBe(tasks);
    expect(editor.selection).toEqual({ from: tasks.length, to: tasks.length });
    pick = undefined;
    await runCommand("Silverware Database: Insert database");
    expect(pages.get("Page")).toBe(tasks);
    editor.selection = { from: 0, to: 0 };
    pick = "New database…";
    await runCommand("Silverware Database: Insert database");
    expect(pages.has("Page/db-ideas")).toBe(true);
    // (At the cursor, the page's start: a blank line between it and the block after)
    expect(pages.get("Page")).toBe(`\`\`\`silverware-database\nid: ideas\n\`\`\`\n\n${tasks}`);
  });

  it("puts the cursor past the block's closing fence where nothing comes between it and the text after", async () => {
    const test = spaceOf({ Page: "text\n", "Page/db-tasks": ROOT }, "Page", { selection: { from: 4, to: 4 }, overrides: { filterBox: picking(() => "Tasks") } });
    init(test);
    await runCommand("Silverware Database: Insert database");
    const page = "text\n\n```silverware-database\nid: tasks\n```\n";
    expect(test.pages.get("Page")).toBe(page);
    // (On the fence its markdown would show: past its line break, the page's end)
    expect(test.editor.selection).toEqual({ from: page.length, to: page.length });
  });

  it("puts no block in a page changed since it was read, and says so", async () => {
    let reads = 0;
    const test = spaceOf({ Page: "text\n", "Page/db-tasks": ROOT }, "Page", {
      selection: { from: 5, to: 5 },
      overrides: {
        // (The page edited between the read and the write)
        getText: async () => (reads++ ? "text\nmore\n" : test.pages.get("Page")!),
        filterBox: picking(() => "Tasks"),
      },
    });
    init(test);
    await runCommand("Silverware Database: Insert database");
    expect(test.pages.get("Page")).toBe("text\n");
    expect(toldIn(test).at(-1)).toBe("Silverware Database: the page changed since it was read: left alone: the database's block was not put in");
  });

  it("converts the lines selected into a new database, its block under them, the lines still selected", async () => {
    const text = "Intro\n- [ ] Call @ada [due: 2026-11-12]\n  - [ ] sub\n- [x] Done #sales\nAfter\n";
    const test = spaceOf({ Page: text }, "Page", { selection: { from: text.indexOf("Call"), to: text.indexOf("#sales") }, answers: { prompt: "Calls" } });
    const { pages, editor } = test;
    init(test);
    await runCommand("Silverware Database: Convert selection to database");
    const page = pages.get("Page")!;
    const lines = "- [ ] Call @ada [due: 2026-11-12]\n  - [ ] sub\n- [x] Done #sales\n";
    // (Shown first as the converter asks: a board by Status)
    // (A blank line after it too: the page writer's codeBlocks part sets a block apart)
    expect(page).toBe(`Intro\n${lines}\n\`\`\`silverware-database\nid: calls\nview: board\nboard.groupBy: status\n\`\`\`\n\nAfter\n`);
    expect(page.slice(editor.selection.from, editor.selection.to)).toBe(lines);
    expect(pages.get("Page/db-calls/Call")).toContain("- [ ] sub");
    expect(pages.get("Page/db-calls/Done")).toMatch(/^---\ntags: \[db, sales\]/);
  });

  it("writes no view the converter asks for where it is turned off: the place shows the first one on", async () => {
    const text = "- [ ] One\n";
    const test = spaceOf({ Page: text }, "Page", { config: { "silverware.database.views.board.enabled": false }, answers: { prompt: "One" } });
    init(test);
    await runCommand("Silverware Database: Convert selection to database");
    expect(test.pages.get("Page")).toBe("- [ ] One\n\n```silverware-database\nid: one\n```\n");
  });

  it("converts the cursor's line with those under it, and says where nothing is to convert", async () => {
    const text = "- [ ] One\n\n  more\n- [ ] Two";
    const test = spaceOf({ Page: text, Other: "plain text" }, "Page", { selection: { from: 3, to: 3 }, answers: { prompt: "One" } });
    init(test);
    await runCommand("Silverware Database: Convert selection to database");
    expect([...test.pages.keys()].filter((name) => name.startsWith("Page/db-one/"))).toEqual(["Page/db-one/One"]);
    // (Another page open, its plain text selected)
    test.editor.open = "Other";
    test.editor.selection = { from: 0, to: 5 };
    await runCommand("Silverware Database: Convert selection to database");
    expect(toldIn(test).at(-1)).toContain("nothing here to convert");
  });

  it("keeps a change undoable as Space Lua loads again (a setting saved), the other plugins' APIs taken anew", async () => {
    const test = spaceOf({ Page: "text\n" }, "Page", { answers: { prompt: "Ideas" } });
    init(test);
    await runCommand("Silverware Database: New database");
    expect(test.pages.has("Page/db-ideas")).toBe(true);
    init(test, { ...test.api });
    await runCommand("Silverware Database: Undo");
    expect(test.pages.has("Page/db-ideas")).toBe(false);
  });
});
