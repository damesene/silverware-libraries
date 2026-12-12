// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { MANAGED_MARKER } from "./configpage.ts";
import { isLibraryPage, type SilverBulletApi, silverBulletHost, validatePageName } from "./silverbullet.ts";

/** SilverBullet's API over pages in memory, `Page` open; what it was asked kept in order */
function apiOf(pages: Record<string, string> = { Page: "text" }) {
  const asked: string[] = [];
  const api: SilverBulletApi = {
    getCurrentPage: async () => "Page",
    getText: async () => pages.Page ?? "",
    replaceRange: async (from, to, text) => void (pages.Page = (pages.Page ?? "").slice(0, from) + text + (pages.Page ?? "").slice(to)),
    navigate: async (ref) => void asked.push(`navigate ${ref}`),
    readPage: async (name) => {
      if (!(name in pages)) throw new Error("Not found");
      return pages[name]!;
    },
    writePage: async (name, text) => void (pages[name] = text),
    deletePage: async (name) => void delete pages[name],
    listPages: async () => Object.keys(pages),
    renamePage: async (from, to) => {
      if (!(from in pages)) return;
      pages[to] = pages[from]!;
      delete pages[from];
    },
    renamePrefix: async () => {},
    queryTag: async (tag) => (tag === "page" ? Object.keys(pages).map((name) => ({ name })) : {}),
    flash: (message, type, options) => void asked.push(`flash ${type} ${message}${options?.timeout === undefined ? "" : ` ${options.timeout}`}`),
    confirm: async (message, options) => (asked.push(`confirm ${message}${options?.destructive ? " destructive" : ""}`), true),
    prompt: async (message) => `answer to ${message}`,
    getConfig: async (path, fallback) => (path === "silverware.x" ? 3 : fallback),
    saveConfigPage: async (text, set) => {
      pages["Library/Config"] = text;
      asked.push(`saved${set ? ` ${JSON.stringify(set)}` : ""}`);
    },
  };
  return { api, pages, asked };
}

describe("SilverBullet's API handed over once, one host of it", () => {
  it("calls what the last load handed over, and says so where none was", async () => {
    const { host, handed } = silverBulletHost();
    await expect(host.platform.editor.text()).rejects.toThrow(/its API page did not run/);
    const first = apiOf({ Page: "first" });
    handed(first.api);
    expect(await host.platform.editor.text()).toBe("first");
    handed(apiOf({ Page: "second" }).api);
    expect(await host.platform.editor.text()).toBe("second");
  });

  it("is the space and the index as SilverBullet answers, a list Lua gave empty as none", async () => {
    const { host, handed } = silverBulletHost();
    const { api, pages } = apiOf({ Page: "a", Other: "b" });
    handed(api);
    expect(await host.platform.space.list()).toEqual(["Page", "Other"]);
    expect(await host.platform.index.objects("page")).toEqual([{ name: "Page" }, { name: "Other" }]);
    expect(await host.platform.index.objects("task")).toEqual([]);
    expect(await host.platform.space.rename!("Other", "Third")).toEqual({});
    expect(Object.keys(pages)).toEqual(["Page", "Third"]);
    // (SilverBullet answers the same where it renamed nothing: told by what the space has after)
    expect((await host.platform.space.rename!("Gone", "Fourth")).problem).toMatch(/was not renamed/);
  });

  it("tells a page opened, the index's changes early and whole, the text edited where someone listens, ready", async () => {
    const { host, handed, told } = silverBulletHost();
    handed(apiOf({ Page: "now" }).api);
    const heard: string[] = [];
    host.platform.editor.onOpened!((name) => heard.push(`opened ${name}`));
    const stop = host.platform.editor.onEdited!((text) => heard.push(`edited ${text}`));
    host.platform.index.onChanged((change) => heard.push(`changed ${change.document} ${change.deleted} ${change.early}`));
    host.onReady(() => heard.push("ready"));
    host.onModified(() => heard.push("modified"));
    told("editor:pageLoaded", "Page");
    told("editor:pageModified");
    told("page:index", "A");
    told("page:deleted", "B");
    told("page:index");
    told("mq:emptyQueue:indexQueue");
    told("system:ready");
    // (A page's change told without its page tells nothing; a page indexed told again whole, the queue empty, one deleted
    // whole at once)
    await vi.waitFor(() => expect(heard).toHaveLength(8));
    expect(heard.sort()).toEqual(["changed A false true", "changed A false undefined", "changed B true true", "changed B true undefined", "edited now", "modified", "opened Page", "ready"]);
    stop();
    told("editor:pageModified");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(heard.filter((one) => one.startsWith("edited"))).toHaveLength(1);
  });

  it("reads the index only whole, for every plugin: while a page is being indexed the last reading made with none", async () => {
    const { host, handed, told } = silverBulletHost();
    const pages: Record<string, string> = { Page: "text", Other: "more" };
    let idle = true;
    handed({ ...apiOf(pages).api, indexIdle: async () => idle });
    expect((await host.platform.index.objects("page")).map((one) => one.name)).toEqual(["Page", "Other"]);
    // Other being indexed anew: SilverBullet has cleared its objects meanwhile
    idle = false;
    delete pages.Other;
    told("page:index", "Other");
    expect((await host.platform.index.objects("page")).map((one) => one.name)).toEqual(["Page", "Other"]);
    // Whole again: read anew, then told whole
    pages.Other = "more";
    pages.Third = "new";
    const whole: string[] = [];
    host.platform.index.onChanged((change) => !change.early && whole.push(change.document));
    idle = true;
    told("mq:emptyQueue:indexQueue");
    await vi.waitFor(() => expect(whole).toEqual(["Other"]));
    idle = false;
    expect((await host.platform.index.objects("page")).map((one) => one.name)).toEqual(["Page", "Other", "Third"]);
  });

  it("takes a page counted as being indexed for none where its indexing ended after it was taken, or it was taken before the window's page was loaded", async () => {
    const { host, handed, told } = silverBulletHost();
    // (SilverBullet's queue as it counts: nothing queued, a page taken by a worker and never acknowledged)
    let taken: { path: string; at: number } | undefined;
    const answered: boolean[] = [];
    handed({ ...apiOf({ Page: "text" }).api, indexIdle: async (done) => (answered.push(!taken || done!(taken.path, taken.at)), answered.at(-1)!) });
    await host.platform.index.objects("page");
    const whole: string[] = [];
    host.platform.index.onChanged((change) => !change.early && whole.push(change.document));
    // Taken twice at once: indexed by one worker, the other's entry left
    taken = { path: "Page.md", at: Date.now() - 1 };
    told("page:index", "Page");
    told("mq:emptyQueue:indexQueue");
    await vi.waitFor(() => expect(answered).toEqual([false, false]));
    expect(whole).toEqual([]);
    told("page:indexed", "Page");
    await vi.waitFor(() => expect(whole).toEqual(["Page"]));
    // Taken by a worker of the page before this one: not waited for
    taken = { path: "Other.md", at: performance.timeOrigin - 1 };
    told("page:index", "Page");
    await vi.waitFor(() => expect(whole).toEqual(["Page", "Page"]));
  });

  it("notifies, asks and picks as SilverBullet does, a pick's hint under its field", async () => {
    const { host, handed } = silverBulletHost();
    const { api, asked } = apiOf();
    let given: unknown[] = [];
    handed({ ...api, filterBox: async (...args) => ((given = args), { index: 1 }) });
    host.platform.ui.notify("Done");
    host.platform.ui.notify("Wrong", { type: "error", timeout: 0 });
    expect(asked).toEqual(["flash info Done", "flash error Wrong 0"]);
    const picked = await host.platform.ui.pick!("Pick one", [{ name: "a" }, { name: "b", description: "the second" }], { hint: "Type" });
    expect(picked).toEqual({ name: "b", description: "the second" });
    expect(given).toEqual(["Pick one", [{ name: "a", index: 0 }, { name: "b", description: "the second", index: 1 }], "Type"]);
    expect(await host.prompt("Name?")).toBe("answer to Name?");
    await host.platform.ui.ask!("Remove it?", { destructive: true });
    await host.platform.ui.ask!("Keep it?");
    expect(asked.slice(-2)).toEqual(["confirm Remove it? destructive", "confirm Keep it?"]);
  });

  it("saves settings into the configuration page's block, the Configuration Manager's or a plugin's own; set as they are where not loaded again", async () => {
    const { host, handed } = silverBulletHost();
    const { api, pages, asked } = apiOf();
    handed(api);
    expect(await host.platform.settings.get("silverware.x", 1)).toBe(3);
    expect(await host.platform.settings.get("silverware.y", 1)).toBe(1);
    await host.platform.settings.save!({ "silverware.a": true });
    expect(pages["Library/Config"]).toContain("-- managed-by: configuration-manager\nconfig.set(\"silverware.a\", true)");
    await host.settingsIn("-- managed-by: silverware-x").save!({ "silverware.b": 2 }, { reload: false });
    expect(pages["Library/Config"]).toContain("-- managed-by: silverware-x\nconfig.set(\"silverware.b\", 2)");
    expect(asked).toEqual(["saved", 'saved {"silverware.b":2}']);
    // Several blocks at once: one write
    await host.saveSettingsIn([{ values: { "silverware.c": 1 } }, { values: { "silverware.d": [1] }, marker: "-- managed-by: silverware-x" }]);
    expect(asked).toHaveLength(3);
    expect(pages["Library/Config"]).toContain('config.set("silverware.c", 1)');
    expect(pages["Library/Config"]).toContain('-- managed-by: silverware-x\nconfig.set("silverware.b", 2)\nconfig.set("silverware.d", { 1 })');
  });

  it("saves nothing where the configuration page cannot be read or holds a sync conflict, and says why", async () => {
    const { host, handed } = silverBulletHost();
    const { api, asked } = apiOf();
    handed({ ...api, readPage: async () => Promise.reject(new Error("network error")) });
    await expect(host.platform.settings.save!({ "silverware.a": true })).rejects.toThrow("network error");
    const conflicted = ["```space-lua", MANAGED_MARKER, "<<<<<<< SB sha256:1", 'config.set("silverware.a", true)', "=======", 'config.set("silverware.a", false)', ">>>>>>> SB sha256:2", "```", ""].join("\n");
    handed({ ...api, readPage: async () => conflicted });
    await expect(host.platform.settings.save!({ "silverware.a": true })).rejects.toThrow("the Library/Config page has a sync conflict");
    expect(asked).toEqual([]);
  });

  it("writes the open page by an edit of SilverBullet's editor and another page whole through its space", async () => {
    const { host, handed } = silverBulletHost();
    const { api, pages } = apiOf({ Page: "one two" });
    handed(api);
    await host.writer.replace(4, 7, "three");
    expect(pages.Page).toBe("one three");
    await host.writer.write("Other", "made");
    expect(pages.Other).toBe("made");
    expect(pages.Page).toBe("one three");
  });

  it("names the configuration page, and tells SilverBullet's own pages by their place", () => {
    const { host } = silverBulletHost();
    expect(host.settingsDocument).toBe("Library/Config");
    expect(host.ownDocuments.where).toBe("under Library/");
    expect(["Library/Config", "Library/Std/Pages/Index", "Library", "LibraryNotes/x", "Templates/Note"].map(host.ownDocuments.is)).toEqual([true, true, false, false, false]);
    expect(host.ownDocuments.is).toBe(isLibraryPage);
  });

  it("gives a widget's place, the files, the commands and markdown rendered where SilverBullet does; none where it does not", async () => {
    const { host, handed } = silverBulletHost();
    const { api } = apiOf();
    handed(api);
    const element = document.createElement("div");
    expect(await host.positionOf(element)).toBeUndefined();
    expect(await host.files.list()).toEqual([]);
    expect(await host.commands()).toEqual([]);
    expect(await host.renderMarkdown("**a**")).toBeUndefined();
    expect(await host.uiOption("markdownSyntaxRendering")).toBeUndefined();
    await expect(host.runCommand("x")).rejects.toThrow();
    // (No wait for the index handed over: refused, not taken for an index caught up)
    await expect(host.whenIndexed()).rejects.toThrow();
    const ran: string[] = [];
    handed({
      ...api,
      posAtDOM: async (node) => (node === element ? 12 : -1),
      listDocuments: async () => [{ name: "a.png" }],
      listCommands: async () => ({ x: 1 }),
      renderMarkdown: async (_text, expand, positions) => (expand || positions ? `<b expand="${expand}" positions="${positions}">a</b>` : "<b>a</b>"),
      invokeCommand: async (name) => void ran.push(name),
      awaitIndex: async () => void ran.push("indexed"),
      getUiOption: async (name) => (name === "markdownSyntaxRendering" ? true : undefined),
    });
    await host.runCommand("Editor: Zoom");
    await host.whenIndexed();
    expect(ran).toEqual(["Editor: Zoom", "indexed"]);
    expect(await host.uiOption("markdownSyntaxRendering")).toBe(true);
    expect(await host.positionOf(element)).toBe(12);
    expect(await host.positionOf(document.createElement("p"))).toBeUndefined();
    expect(await host.files.list()).toEqual(["a.png"]);
    expect(await host.commands()).toEqual({ x: 1 });
    expect(await host.renderMarkdown("**a**")).toBe("<b>a</b>");
    // (Its options handed over as booleans, each false where not given)
    expect(await host.renderMarkdown("**a**", { expand: true })).toBe('<b expand="true" positions="false">a</b>');
    expect(await host.renderMarkdown("**a**", { expand: true, positions: true })).toBe('<b expand="true" positions="true">a</b>');
  });
});

describe("a page's name", () => {
  it("refuses the names SilverBullet's isValidName does", () => {
    for (const name of ["x|y", "#tag", "[[x]]", ".hidden", "^up", "Fix v1.2", "a@b"]) expect(validatePageName(name), name).toBeDefined();
    expect(validatePageName("Fix login (2)")).toBeUndefined();
  });
});
