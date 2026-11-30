// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { IndexChange } from "../../shared/platform.ts";
import { mapSelection, readLuaValue } from "./host/silverbullet/testing.ts";
import { testHost } from "./testing.ts";

describe("the core's test host", () => {
  it("reads and writes pages through the host's platform and writer, renames them and lists them", async () => {
    const { host, pages } = testHost({ pages: { A: "a", "Folder/B": "b", "Folder/C": "c" } });
    expect(await host.platform.space.read("A")).toBe("a");
    await host.writer.write("New", "text");
    expect(pages.get("New")).toBe("text");
    expect(await host.platform.space.rename!("A", "Renamed")).toEqual({});
    // (A name taken: SilverBullet answers the same, the host tells it by what the space has after)
    expect((await host.platform.space.rename!("Renamed", "new")).problem).toContain("was not renamed");
    expect(await host.platform.space.renamePrefix!("Folder", "Moved")).toEqual({});
    await host.platform.space.remove!("New");
    expect([...(await host.platform.space.list())].sort()).toEqual(["Moved/B", "Moved/C", "Renamed"]);
    await expect(host.platform.space.read("Gone")).rejects.toThrow(/not found/);
  });

  it("edits the open page, its selection mapped; navigates to another", async () => {
    const test = testHost({ pages: { Page: "hello world", Other: "" }, open: "Page", selection: { from: 6, to: 11 } });
    const { host, pages, editor, navigated } = test;
    expect(await host.platform.editor.documentName()).toBe("Page");
    await host.writer.replace(0, 5, "goodbye");
    expect(pages.get("Page")).toBe("goodbye world");
    expect(await host.platform.editor.selection!()).toEqual({ from: 8, to: 13 });
    await host.platform.editor.moveCursor!(3);
    expect(await host.platform.editor.cursor!()).toBe(3);
    await host.platform.editor.open!("Other@4");
    expect([editor.open, navigated]).toEqual(["Other", ["Other@4"]]);
    expect(await host.platform.editor.text()).toBe("");
  });

  it("saves settings into the configuration page and reads them back, loaded again or set as they are", async () => {
    const { host, pages } = testHost({ config: { "silverware.x.given": 1 } });
    expect(await host.platform.settings.get("silverware.x.given", 0)).toBe(1);
    await host.platform.settings.save!({ "silverware.x.on": true, "silverware.x.list": ["a", 'b"c'], "silverware.x.table": { k: 2, "a b": "z" } });
    expect(pages.get(host.settingsDocument)).toContain('config.set("silverware.x.on", true)');
    expect(await host.platform.settings.get("silverware.x.on", false)).toBe(true);
    expect(await host.platform.settings.get("silverware.x.list", [])).toEqual(["a", 'b"c']);
    expect(await host.platform.settings.get("silverware.x.table.a b", "")).toBe("z");
    expect(await host.platform.settings.get("silverware.x.given", 0)).toBe(1);
    await host.settingsIn("-- managed-by: silverware-x").save!({ "silverware.x.mine": "kept" }, { reload: false });
    expect(await host.platform.settings.get("silverware.x.mine", "")).toBe("kept");
    expect(pages.get(host.settingsDocument)).toContain("-- managed-by: silverware-x");
  });

  it("tells an event to the host's listeners", async () => {
    const { host, told } = testHost({ pages: { Page: "x" }, open: "Page" });
    const changes: IndexChange[] = [];
    const opened: string[] = [];
    host.platform.index.onChanged((change) => changes.push(change));
    host.platform.editor.onOpened!((name) => opened.push(name));
    told("page:index", "Page");
    told("editor:pageLoaded");
    expect(changes).toEqual([{ document: "Page", deleted: false, early: true }]);
    await expect.poll(() => opened).toEqual(["Page"]);
  });

  it("records the notifications, answers as told, gives the index, the places and what is overridden", async () => {
    const element = document.createElement("div");
    const test = testHost({
      answers: { confirm: false, prompt: (message) => `to ${message}` },
      index: (tag, pages) => [...pages.keys()].map((name) => ({ name, tags: [tag] })),
      pages: { A: "" },
      overrides: { renderMarkdown: async (text) => `<p>${text}</p>` },
    });
    const { host, notifications, places } = test;
    host.platform.ui.notify("Done", { type: "error", timeout: 0, actions: [{ name: "Undo", run: () => {} }] });
    expect(notifications).toEqual([{ message: "Done", type: "error", timeout: 0, actions: ["Undo"] }]);
    expect(await host.platform.ui.ask!("Sure?")).toBe(false);
    expect(await host.prompt("Name")).toBe("to Name");
    expect(await host.platform.index.objects("db")).toEqual([{ name: "A", tags: ["db"] }]);
    expect(await host.positionOf(element)).toBeUndefined();
    places.set(element, 7);
    expect(await host.positionOf(element)).toBe(7);
    expect(await host.renderMarkdown("x")).toBe("<p>x</p>");
    // (Handed anew, as a load of Space Lua: the host calls the last)
    test.hand({ ...test.api, renderMarkdown: async () => "again" });
    expect(await host.renderMarkdown("x")).toBe("again");
  });
});

describe("the open page's selection, moved by an edit as CodeMirror moves it", () => {
  it("keeps a text inserted at a range's edges out of it, and a cursor before a text inserted at it", () => {
    expect(mapSelection({ from: 5, to: 10 }, 5, 5, 2)).toEqual({ from: 7, to: 12 });
    expect(mapSelection({ from: 5, to: 10 }, 10, 10, 2)).toEqual({ from: 5, to: 10 });
    expect(mapSelection({ from: 5, to: 5 }, 5, 5, 2)).toEqual({ from: 5, to: 5 });
    // (A text replaced around a cursor: its start; a range's start inside a text replaced: its start too, its end shifted)
    expect(mapSelection({ from: 6, to: 6 }, 4, 8, 1)).toEqual({ from: 4, to: 4 });
    expect(mapSelection({ from: 6, to: 12 }, 4, 8, 1)).toEqual({ from: 5, to: 9 });
    expect(mapSelection({ from: 2, to: 3 }, 5, 6, 4)).toEqual({ from: 2, to: 3 });
    // (A range wholly in the text replaced: its start past its end, as CodeMirror's SelectionRange(7, 5))
    expect(mapSelection({ from: 6, to: 8 }, 5, 10, 2)).toEqual({ from: 7, to: 5 });
  });

  it("is read as SilverBullet reads it: the cursor its start, set in either order", async () => {
    const { host, api } = testHost({ pages: { Page: "hello world" }, open: "Page", selection: { from: 2, to: 6 } });
    expect(await host.platform.editor.cursor!()).toBe(2);
    await api.setSelection!(9, 3);
    expect(await host.platform.editor.selection!()).toEqual({ from: 3, to: 9 });
  });
});

describe("pages renamed as SilverBullet's batch rename", () => {
  it("refuses a new name taken in any casing, for a page and for a prefix alike, saying why; renames the open page's name", async () => {
    const { host, pages, notifications, editor } = testHost({ pages: { "A/x": "1", "A/y": "2", "B/X": "3", C: "4" }, open: "A/y" });
    expect((await host.platform.space.renamePrefix!("A", "B")).problem).toBeDefined();
    expect([...pages.keys()]).toEqual(["A/x", "A/y", "B/X", "C"]);
    expect(notifications.at(-1)).toEqual({ message: "B/x differs only in casing from B/X, cannot rename.", type: "error" });
    expect((await host.platform.space.rename!("C", "b/x")).problem).toBeDefined();
    // (Its own name in another casing: renamed)
    expect(await host.platform.space.rename!("C", "c")).toEqual({});
    expect(await host.platform.space.renamePrefix!("A/", "D/")).toEqual({});
    expect([[...pages.keys()].sort(), editor.open]).toEqual([["B/X", "D/x", "D/y", "c"], "D/y"]);
  });

  it("says what it renamed, follows the open page, trims a new name and refuses an empty one or an empty prefix", async () => {
    const { host, api, notifications, navigated, pages } = testHost({ pages: { A: "", "F/x": "", "F/y": "" }, open: "A", answers: { prompt: " " } });
    // (Trimmed by SilverBullet's command: the API's call, the host checking the name as it was given)
    await api.renamePage("A", "  B ");
    expect([navigated, notifications.at(-1)]).toEqual([["B"], { message: "Renamed A to B", type: "info" }]);
    await host.platform.space.renamePrefix!("F/", "G/");
    expect(notifications.at(-1)).toEqual({ message: "Moved 2 files", type: "info" });
    // (An empty new name asked, as SilverBullet's command asks it: the answer blank)
    await api.renamePage("B", "");
    expect(notifications.at(-1)).toEqual({ message: "Must provide a non-empty page title.", type: "error" });
    await api.renamePage("B", "   ");
    expect(notifications.at(-1)?.message).toBe("Must provide a non-empty page title.");
    await api.renamePrefix("", "H/");
    expect(notifications.at(-1)).toEqual({ message: "Must provide a non-empty prefix.", type: "error" });
    expect([...pages.keys()].sort()).toEqual(["B", "G/x", "G/y"]);
  });
});

describe("a value of Lua, as the configuration page writes it", () => {
  it("is read, or none where it is not one", () => {
    expect(readLuaValue('{ a = 1, ["b c"] = { true, "x\\\\y" } }')).toEqual({ value: { a: 1, "b c": [true, "x\\y"] } });
    expect(readLuaValue("-2.5")).toEqual({ value: -2.5 });
    // (An empty table as SilverBullet hands it to JS: an object)
    expect(readLuaValue("{}")).toEqual({ value: {} });
    expect(readLuaValue("print(1)")).toBeUndefined();
    expect(readLuaValue('"open')).toBeUndefined();
  });
});
