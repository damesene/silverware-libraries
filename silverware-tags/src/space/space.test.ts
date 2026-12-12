import { describe, expect, it } from "vitest";
import { testHost } from "silverware-core/testing";
import { MODULE_NAMES, readSettings } from "../config.ts";
import { pageChanges } from "../../../shared/pages/changes.ts";
import { pageWriter } from "../../../shared/pages/writer.ts";
import { silverBulletPlatform, silverBulletSpace, tagRecordsOf } from "../host/silverbullet/space.ts";

describe("SilverBullet's space", () => {
  it("reads pages and the index as the core's host gives them", async () => {
    const made = testHost({ pages: { A: "", B: "" }, open: "A", index: { tag: [{ tag: "tag", name: "x", page: "A", parent: "task" }, { tag: "tag", name: 3 }] } });
    const space = silverBulletSpace(made.host);
    expect([...(await space.pageNames())].sort()).toEqual(["A", "B"]);
    expect(await space.tagRecords()).toEqual([{ name: "x", page: "A", parent: "task" }]);
  });
  it("gives the page writer the page open through the editor, written in one edit, the others as files", async () => {
    const calls: string[] = [];
    const made = testHost({ pages: { A: "one #a two", B: "#b" }, open: "A" });
    const { replaceRange, writePage } = made.api;
    made.hand({
      ...made.api,
      replaceRange: async (from, to, text) => {
        calls.push(`replace ${from}-${to} ${text}`);
        await replaceRange(from, to, text);
      },
      writePage: async (name, text) => {
        calls.push(`write ${name}`);
        await writePage(name, text);
      },
    });
    const writer = pageWriter(silverBulletPlatform(made.host));
    const report = await writer.write(pageChanges().page("A", (p) => p.tags.rename("a", "c")).page("B", (p) => p.tags.rename("b", "d")).build());
    expect(report.written.map((page) => page.page)).toEqual(["A", "B"]);
    expect(calls).toEqual(["replace 5-6 c", "write B"]);
    expect(made.pages.get("A")).toBe("one #c two");
    // Changed since it was read: nothing written
    const plan = await writer.plan(pageChanges().page("B", (p) => p.tags.rename("d", "e")).build());
    made.pages.set("B", "#d changed");
    expect((await writer.apply(plan)).skipped.map((skip) => skip.reason)).toEqual(["changed since it was read: left alone"]);
  });
  it("reads the modules turned off", async () => {
    const settings = await readSettings(testHost({ config: { "silverware.tags.modules.remove.enabled": false } }).host.platform.settings);
    expect([...settings.modules]).toEqual(MODULE_NAMES.filter((name) => name !== "remove"));
  });
});

describe("the index's tag records", () => {
  it("count a paragraph's hashtag on the page, a record without a name or a page left out", () => {
    const records = [
      { name: "a", page: "P", parent: "paragraph" },
      { name: "h", page: "P", parent: "header" },
      { name: "t", page: "P", parent: "task" },
      { name: "x", page: "P" },
      { name: 1, page: "P" },
    ];
    expect(tagRecordsOf(records)).toEqual([
      { name: "a", page: "P", parent: "page" },
      { name: "h", page: "P", parent: "header" },
      { name: "t", page: "P", parent: "task" },
      { name: "x", page: "P", parent: "page" },
    ]);
  });
});
