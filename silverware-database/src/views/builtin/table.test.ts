// @vitest-environment jsdom
// The table's cell as an edit ends: the value saved shown at once, the value kept shown again where its write is refused
// (ValueEditor's `onDone`: docs/archive/silverware-database-views-preact.md, V3).
import { afterEach, describe, expect, it, vi } from "vitest";
import { DatabaseCore } from "../../core/core.ts";
import { calculatingStore } from "../../core/calculating.ts";
import { DatabasePlace, VIEW_KEY } from "../../core/place.ts";
import { ViewRegistry } from "../../core/views.ts";
import { TypeRegistry } from "../../domain/types/registry.ts";
import type { Database } from "../../model/database.ts";
import { MemoryStore } from "../../store/memory.ts";
import { MemoryViewState } from "../../store/viewstate.ts";
import { BUILT_IN_VIEWS } from "./index.ts";

const TASKS: Database = { id: "tasks", name: "Tasks", properties: [{ key: "status", label: "Status", type: "select", params: { options: ["Todo", "Done"] }, readonly: false }] };

afterEach(() => document.body.replaceChildren());

/** A table of two items whose renames wait for `release()` before they are written (or refused) */
async function setup() {
  const store = new MemoryStore([{ database: TASKS, items: [{ name: "Fix login", values: { status: "Todo" }, rank: "a0" }, { name: "Plan", values: { status: "Done" }, rank: "a1" }] }]);
  const types = new TypeRegistry();
  const core = new DatabaseCore(store, types, { notify: () => {}, ask: () => true });
  let release: () => void = () => {};
  let gate = Promise.resolve();
  const rename = core.rename.bind(core);
  // (How many renames were answered: the place reads anew after each, then tells its view)
  let answered = 0;
  core.rename = async (...args: Parameters<typeof rename>) => {
    await gate;
    const result = await rename(...args);
    answered++;
    return result;
  };
  const hold = () => void (gate = new Promise<void>((resolve) => (release = resolve)));
  const element = document.createElement("div");
  document.body.append(element);
  const place = new DatabasePlace({ element, database: "tasks", state: new MemoryViewState({ [VIEW_KEY]: "table" }), store: calculatingStore(store), core, types, views: new ViewRegistry(BUILT_IN_VIEWS), settings: { get: (_path, fallback) => fallback }, ui: { notify: () => {} } });
  await place.render();
  const cell = () => element.querySelector<HTMLElement>('tbody tr:first-child td[data-key="name"]')!;
  const name = () => cell().querySelector(".swd-table-name")?.textContent;
  const input = () => cell().querySelector<HTMLInputElement>("input.swd-editor");
  const edit = async () => {
    cell().click();
    return vi.waitFor(() => input() ?? Promise.reject(new Error("no editor yet")), { timeout: 5_000 });
  };
  const type = (field: HTMLInputElement, text: string) => {
    field.value = text;
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  };
  return { store, place, hold, release: () => release(), answered: () => answered, cell, name, input, edit, type };
}

describe("the table's cell as its edit ends", () => {
  it("shows a value saved at once, kept as the data catch up", async () => {
    const view = await setup();
    view.hold();
    view.type(await view.edit(), "Fixed");
    // (Its write still waiting: the cell shows what was saved)
    await vi.waitFor(() => expect([view.input(), view.name()]).toEqual([null, "Fixed"]), { timeout: 5_000 });
    view.release();
    await vi.waitFor(async () => expect((await view.store.items("tasks")).value.map((one) => one.name)).toContain("Fixed"), { timeout: 5_000 });
    await vi.waitFor(() => expect(view.name()).toBe("Fixed"), { timeout: 5_000 });
  });

  it("shows the value kept again where the write is refused", async () => {
    const view = await setup();
    view.hold();
    // (Another item has the name: refused)
    view.type(await view.edit(), "Plan");
    await vi.waitFor(() => expect(view.name()).toBe("Plan"), { timeout: 5_000 });
    view.release();
    await vi.waitFor(() => expect(view.name()).toBe("Fix login"), { timeout: 5_000 });
    expect((await view.store.items("tasks")).value.map((one) => one.name)).toEqual(["Fix login", "Plan"]);
  });

  it("leaves an edit begun meanwhile alone as the edit before is refused", async () => {
    const view = await setup();
    view.hold();
    view.type(await view.edit(), "Plan");
    await vi.waitFor(() => expect(view.input()).toBeNull(), { timeout: 5_000 });
    const second = await view.edit();
    view.release();
    // (The refusal told while the second edit goes on: its field kept, what the cell holds under it as saved)
    // (Its write's answer told once the place has read anew after it: that read done, the cell told after it)
    await vi.waitFor(() => expect(view.answered()).toBe(1), { timeout: 5_000 });
    await view.place.refresh();
    await Promise.resolve();
    await Promise.resolve();
    expect(view.input()).toBe(second);
    expect(view.cell().querySelector(".swd-editing-held .swd-table-name")?.textContent).toBe("Plan");
    view.type(second, "Fixed");
    await vi.waitFor(() => expect(view.name()).toBe("Fixed"), { timeout: 5_000 });
  });
});
