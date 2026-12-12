// @vitest-environment jsdom
// The library page's examples of a view, a type and a converter of your own, run as a space's
// module would be: defined, then used, so the page shows what works.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, onTestFinished } from "vitest";
import { type ConverterDefinition, validateConverted, validateConverter } from "./core/converter.ts";
import { CONVERTER_HELPERS } from "./converters/helpers.ts";
import { DatabaseCore } from "./core/core.ts";
import { DatabasePlace, VIEW_KEY } from "./core/place.ts";
import type { ViewDefinition } from "./core/view.ts";
import { validateView, ViewRegistry } from "./core/views.ts";
import { guardedType, TYPE_HELPERS, validateType } from "./domain/types/custom.ts";
import { TypeRegistry } from "./domain/types/registry.ts";
import type { PropertyType } from "./domain/types/type.ts";
import { MemoryStore } from "./store/memory.ts";
import { MemoryViewState } from "./store/viewstate.ts";
import { BUILT_IN_VIEWS } from "./views/builtin/index.ts";
import { viewKit } from "./views/kit.ts";
import { VERSION } from "./version.ts";
import { vi } from "vitest";

const PAGE = readFileSync(join(import.meta.dirname, "..", "silverware-database.md"), "utf8");

/** A ```js block of the page, by the file its first line names, run as its module: what its default export gives, given HELPERS */
function example(file: string, helpers: unknown, changed: (text: string) => string = (text) => text): unknown[] {
  const block = [...PAGE.matchAll(/```js\n([\s\S]*?)```/g)].map((m) => m[1]!).find((text) => text.startsWith(`// ${file}`));
  if (!block) throw new Error(`no example of ${file}`);
  const made = new Function(changed(block).replace("export default", "return"))() as unknown;
  return (typeof made === "function" ? (made as (h: unknown) => unknown)(helpers) : made) as unknown[];
}


describe("the library page's examples", () => {
  it("define a type that shows and reads its values", () => {
    const [stars] = example("Library/me/types.js", TYPE_HELPERS) as PropertyType[];
    expect(validateType(stars!)).toBeUndefined();
    const type = guardedType(stars!, (problem) => {
      throw new Error(problem);
    });
    expect([type.text(3, {}), type.parse("4", {}), type.parse("9", {}), type.validate(7, {}), type.validate(null, {})]).toEqual(["★★★", { value: 4 }, { problem: "1 to 5" }, "1 to 5", undefined]);
  });

  it("define a converter, given HELPERS, whose items make a database", async () => {
    const [table] = example("Library/me/converters.js", CONVERTER_HELPERS) as ConverterDefinition[];
    expect(validateConverter(table!)).toBeUndefined();
    const converted = table!.read("| Name | Due | Estimate |\n|---|---|---|\n| Call the client | 2026-11-12 | 3 |\n| Send the offer | | 5 |\n");
    expect(validateConverted(converted)).toBeUndefined();
    expect(converted!.properties.map((one) => [one.key, one.type])).toEqual([
      ["due", "date"],
      ["estimate", "number"],
    ]);
    const store = new MemoryStore();
    const core = new DatabaseCore(store, new TypeRegistry(), { notify: () => {}, ask: () => true });
    await core.createDatabaseOf("Ideas", converted!);
    expect((await store.items("ideas")).value.map((item) => [item.name, item.values.due, item.values.estimate])).toEqual([
      ["Call the client", "2026-11-12", 3],
      ["Send the offer", undefined, 5],
    ]);
    expect(table!.read("No table here")).toBeUndefined();
    // A table under a heading; two columns of one label, one of none, each a key of its own; an empty name Untitled as made
    const under = table!.read("# Plan\n\n| Name | Due | due | |\n|---|---|---|---|\n| | 2026-11-12 | x | 3 |\n")!;
    expect(under.properties.map((one) => [one.key, one.label])).toEqual([
      ["due", "Due"],
      ["due_2", "due"],
      ["property", "property"],
    ]);
    expect(under.items[0]).toEqual({ name: "", values: { due: "2026-11-12", due_2: "x", property: 3 } });
  });

  /** A place of `views` over a database of two tasks, what it told the user */
  async function shown(views: readonly ViewDefinition[], view: string) {
    const store = new MemoryStore([
      {
        database: { id: "tasks", name: "Tasks", properties: [{ key: "status", label: "Status", type: "select", params: { options: ["Todo", "Done"] }, readonly: false }] },
        items: [
          { name: "Fix login", values: { status: "Todo" }, rank: "a0" },
          { name: "Write docs", values: { status: "Done" }, rank: "a1" },
        ],
      },
    ]);
    const types = new TypeRegistry();
    const told: string[] = [];
    const core = new DatabaseCore(store, types, { notify: () => {}, ask: () => true });
    const element = document.createElement("div");
    document.body.append(element);
    const state = new MemoryViewState({ [VIEW_KEY]: view });
    const place = new DatabasePlace({ element, database: "tasks", state, store, core, types, views: new ViewRegistry([...BUILT_IN_VIEWS, ...views]), settings: { get: (_path, fallback) => fallback }, ui: { notify: (message) => void told.push(message) } });
    await place.render();
    return { store, element, place, state, told };
  }

  it("define a view that lists the items and edits a value in place", async () => {
    const [names] = example("Library/me/views.js", viewKit(VERSION)) as ViewDefinition[];
    expect(validateView(names!)).toBeUndefined();
    const { store, element, place } = await shown([names!], "names");
    const lines = () => [...element.querySelectorAll("li")].map((one) => one.textContent!.trim());
    expect(lines()).toEqual(["Fix login TodoEdit", "Write docs DoneEdit"]);
    const edit = [...element.querySelectorAll("li")][0]!.querySelector("button")!;
    edit.click();
    const select = await vi.waitFor(() => {
      const open = document.querySelector<HTMLSelectElement>("select.swd-editor");
      if (!open) throw new Error("no editor open yet");
      return open;
    });
    select.value = "Done";
    select.dispatchEvent(new Event("change"));
    await vi.waitFor(async () => expect((await store.items("tasks")).value[0]!.values.status).toBe("Done"));
    await place.refresh();
    await vi.waitFor(() => expect(lines()[0]).toBe("Fix login DoneEdit"));
    place.destroy();
    element.remove();
  });

  it("port a 2.x view unchanged: drawn, told as an item changes, a failure of its render told, destroyed as another view is picked", async () => {
    // (Its destroy counted: the port's runs it, not only Preact taking its element away)
    const counted = globalThis as { portDestroyed?: number };
    counted.portDestroyed = 0;
    onTestFinished(() => void delete counted.portDestroyed);
    const [old] = example("Library/me/old-views.js", viewKit(VERSION), (text) => text.replace("destroy: () => list.remove()", "destroy: () => { list.remove(); globalThis.portDestroyed++; }")) as ViewDefinition[];
    expect(validateView(old!)).toBeUndefined();
    const { store, element, place, state, told } = await shown([old!], "old-names");
    const names = () => [...element.querySelectorAll("ul li")].map((one) => one.textContent);
    expect(names()).toEqual(["Fix login", "Write docs"]);
    const [first] = (await store.items("tasks")).value;
    store.changeOutside("tasks", first!.key, { name: "Fix the login" });
    await place.refresh();
    await vi.waitFor(() => expect(names()).toEqual(["Fix the login", "Write docs"]));
    await state.set({ [VIEW_KEY]: "table" });
    await place.render();
    expect(element.querySelectorAll(".swd-place-body ul")).toHaveLength(0);
    expect(counted.portDestroyed).toBe(1);
    // (Its render throwing: told as a view's failure, the block working on)
    const [broken] = example("Library/me/old-views.js", viewKit(VERSION), (text) => text.replace("function render(host, element) {", 'function render(host, element) {\n  throw new Error("no list");')) as ViewDefinition[];
    const other = await shown([broken!], "old-names");
    expect(other.told).toEqual(['The view "Old names" failed: no list']);
    expect(other.element.querySelector(".swd-place-bar")).not.toBeNull();
    other.place.destroy();
    other.element.remove();
    expect(told).toEqual([]);
    place.destroy();
    element.remove();
  });
});
