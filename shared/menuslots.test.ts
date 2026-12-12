import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { importsOfFile } from "../scripts/sourcecode.ts";
import type { MenuEntry } from "./menu.tsx";
import { customSections, type MenuGroup, menuBuilder, slotEntries } from "./menuslots.ts";

const labels = (entries: readonly MenuEntry[]) => entries.map((one) => (one.kind === "item" ? one.label : one.kind));

describe("a menu's slots", () => {
  it("make groups in the slots a menu names, and sections of their own, its entries asked by slot", () => {
    const opened: string[] = [];
    const menu = menuBuilder(["view", "data"] as const, (title) => void opened.push(title));
    const groups: MenuGroup<"view" | "data">[] = [
      menu.slot.data([menu.item({ label: "Properties", run: () => {} })]),
      menu.slot.view([menu.item({ label: "Group by", run: () => {} })]),
      menu.slot.custom({ name: "Mine", position: "primary" }, [menu.item({ label: "Mine", run: () => {} })]),
      menu.slot.view([menu.separator()]),
    ];
    expect(labels(slotEntries(groups, "view"))).toEqual(["Group by", "separator"]);
    expect(labels(slotEntries(groups, "data"))).toEqual(["Properties"]);
    expect(customSections(groups, "primary").map(labels)).toEqual([["Mine"]]);
    // A submenu: its entries made as it is chosen, shown in the menu's place under its label
    const sub = menu.submenu({ label: "Group by" }, () => []);
    if (sub.kind === "item") sub.run();
    expect(opened).toEqual(["Group by"]);
  });

  it("keeps no state of its own: every builder and group made for one menu, nothing one plugin adds reaching another's", () => {
    // (Bundled into each plugin apart; a module-level variable would still be shared by every menu of one plugin)
    const source = readFileSync(join(import.meta.dirname, "menuslots.ts"), "utf8");
    const topLevel = source.split("\n").filter((line) => /^(export\s+)?(let|var)\s|^(export\s+)?const\s+\w+\s*=\s*(new\s|\[|\{)/.test(line));
    expect(topLevel).toEqual([]);
  });

  // (A test of each plugin: every source file of all of them read in one test went over a test's time while every test
  // file ran at once)
  const root = join(import.meta.dirname, "..");
  const plugins = readdirSync(root).filter((name) => name.startsWith("silverware-"));
  // (Every file of src/, its tests and test helpers among them, which sourceFiles leaves out)
  const sources = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? sources(join(dir, entry.name)) : /\.tsx?$/.test(entry.name) ? [join(dir, entry.name)] : []));
  it("is a contract of several plugins", () => expect(plugins.length).toBeGreaterThan(1));
  it.each(plugins)("is reached by no plugin through another's code: %s imports its own and shared/ alone", (plugin) => {
    const crossing = sources(join(root, plugin, "src")).flatMap((file) =>
      importsOfFile(file)
        .map(({ spec }) => relative(root, join(file, "..", spec)).replace(/\\/g, "/"))
        .filter((path) => path.startsWith("silverware-") && !path.startsWith(`${plugin}/`))
        // (A test may reach Silverware Core's source, the formulas' engine past its public module: no plugin's code, and
        // the plugin's own code imports the core by its public modules alone, scripts/coreneeds.test.ts)
        .filter((path) => !(/\.test\.tsx?$/.test(file) && path.startsWith("silverware-core/src/")))
        .map((path) => `${relative(root, file)} → ${path}`),
    );
    expect(crossing).toEqual([]);
  });
});
