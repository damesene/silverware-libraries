// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { drawnUntil } from "../../../shared/testing/drawn.ts";
import { TypeRegistry } from "../domain/types/registry.ts";
import type { Database } from "../model/database.ts";
import { MemoryStore } from "../store/memory.ts";
import { MemoryViewState } from "../store/viewstate.ts";
import type { ConverterDefinition } from "./converter.ts";
import { DatabaseCore } from "./core.ts";
import type { OpenedFrom } from "./module.ts";
import { DatabasePlace, VIEW_KEY, viewSettingPath } from "./place.ts";
import { PlaceUi } from "./placeui.ts";
import { DatabasesData } from "./data.ts";
import { signal } from "@preact/signals";
import { h } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { hostTools } from "../views/hosttools.ts";
import type { ViewDefinition, ViewHost } from "./view.ts";
import { ViewRegistry } from "./views.ts";

const TASKS: Database = {
  id: "tasks",
  name: "Tasks",
  properties: [{ key: "status", label: "Status", type: "select", params: { options: ["Todo", "Done"] }, readonly: false }],
};


/** The items of the place's menu shown now: each its label (with its value) and whether it is checked */
/** The open menu's items (in the body while it shows) */
const menuShown = () => [...document.querySelectorAll<HTMLElement>(".swd-menu .swd-menu-item")].map((one) => [one.querySelector(".swd-label")!.textContent, one.getAttribute("aria-checked")]);
/** An item of the place's menu chosen by its label (its value after it left out) */
/** An item of the open menu (in the body while it shows) pressed, by its label */
// (Once what the menu shows is drawn: a submenu shown a moment after the item opening it is pressed)
const choose = async (label: string) => {
  const item = await drawnUntil(() => {
    const found = [...document.querySelectorAll<HTMLElement>(".swd-menu .swd-menu-item")].find((one) => one.querySelector(".swd-label")!.textContent!.split(": ")[0] === label);
    if (!found) throw new Error(`No item "${label}" in the menu`);
    return found;
  });
  item.click();
};

/**
 * A view listing names, keeping its host for the test, counting how it was drawn: `renders` each drawing mounted,
 * `updates` each time it was drawn again within one (its signals changed), `destroyed` each unmounted; `anew`: its
 * elements made anew each time it is drawn (a view drawing its own DOM whole)
 */
function listView(name: string, options: { fail?: boolean; anew?: boolean } = {}) {
  const seen = { host: undefined as ViewHost | undefined, renders: 0, updates: 0, destroyed: 0 };
  const view: ViewDefinition = {
    name,
    label: name.toUpperCase(),
    icon: "•",
    settings: [{ key: "dense", label: "Dense", control: "switch", default: false }],
    component: function List({ host }) {
      if (options.fail) throw new Error("broken");
      const items = host.items.value;
      const first = useRef(true);
      useLayoutEffect(() => {
        seen.host = host;
        seen.renders++;
        return () => void seen.destroyed++;
      }, []);
      useLayoutEffect(() => {
        if (first.current) first.current = false;
        else seen.updates++;
      });
      const drawings = useRef(0);
      return h(
        "div",
        { key: options.anew ? drawings.current++ : 0 },
        items.map((item) => h("li", { key: item.key }, host.text(item, "name"))),
      );
    },
  };
  return { view, seen };
}

function setup(views: readonly ViewDefinition[], state: Record<string, unknown> = {}, settings: Record<string, unknown> = {}, slowSettings = 0, editSource?: () => void, converters?: readonly ConverterDefinition[]) {
  const store = new MemoryStore([{ database: TASKS, items: [{ name: "Fix login", values: { status: "Todo" }, rank: "a0" }, { name: "Write docs", values: { status: "Done" }, rank: "a1" }] }]);
  const types = new TypeRegistry();
  const core = new DatabaseCore(store, types, { notify: () => {}, ask: () => true });
  const element = document.createElement("div");
  const viewState = new MemoryViewState(state);
  const told: string[] = [];
  const opened: string[] = [];
  const place = new DatabasePlace({
    element,
    database: "tasks",
    state: viewState,
    store,
    core,
    types,
    views: new ViewRegistry(views),
    settings: {
      get: (path, fallback) => {
        const value = path in settings ? settings[path] : fallback;
        return slowSettings ? new Promise((resolve) => setTimeout(() => resolve(value), slowSettings)) : value;
      },
    },
    ui: { notify: (message) => void told.push(message) },
    editor: { open: (ref) => void opened.push(ref) },
    ...(editSource ? { editSource } : {}),
    ...(converters ? { converters: () => converters } : {}),
  });
  const listed = () => [...element.querySelectorAll("li")].map((one) => one.textContent);
  // The views on, as the picker's menu lists them (opened for it): each item's view (a test view's label is its name in capitals)
  const switches = () => {
    const picker = element.querySelector<HTMLButtonElement>(".swd-view-picker")!;
    if (picker.getAttribute("aria-expanded") !== "true") picker.click();
    return [...document.querySelectorAll<HTMLElement>(".swd-menu .swd-menu-item")].map((item) => Object.assign(item, { view: item.querySelector(".swd-label")!.textContent!.toLowerCase() }));
  };
  return { store, element, viewState, place, listed, switches, opened, core, told };
}

describe("a place", () => {
  it("draws a view's icon as every plugin draws a definition's: an icon of a set (a dotted box without Silverware Icons), SVG's text, an emoji", async () => {
    const [set, svg, emoji] = [listView("set"), listView("svg"), listView("emoji")];
    const views = [{ ...set.view, icon: "lucide:kanban" }, { ...svg.view, icon: '<svg data-mine="yes"></svg>' }, { ...emoji.view, icon: "🗂" }];
    const { place, switches, element } = setup(views, { [VIEW_KEY]: "set" });
    await place.render();
    expect(element.querySelector(".swd-view-picker-icon .swd-own-icon-missing")).not.toBeNull();
    expect(element.querySelector(".swd-view-picker-icon")!.textContent).not.toContain("lucide");
    const items = switches();
    expect(items[0]!.querySelector(".swd-own-icon-missing")).not.toBeNull();
    expect(items[1]!.querySelector("svg[data-mine]")).not.toBeNull();
    expect(items[2]!.querySelector(".swd-own-icon")!.textContent).toBe("🗂");
  });

  it("draws the view its state names, the picker listing the views on, the one shown checked", async () => {
    const [table, board] = [listView("table"), listView("board")];
    const { place, listed, switches, element } = setup([table.view, board.view], { [VIEW_KEY]: "board" });
    await place.render();
    expect(element.querySelector<HTMLElement>(".swd-view-picker")!.dataset.view).toBe("board");
    expect(switches().map((one) => [one.view, one.getAttribute("aria-checked")])).toEqual([
      ["table", "false"],
      ["board", "true"],
    ]);
    expect(listed()).toEqual(["Fix login", "Write docs"]);
    expect([table.seen.renders, board.seen.renders]).toEqual([0, 1]);
  });

  it("shows the first view on where its state names none, and a note where it names one not on", async () => {
    const [table, board] = [listView("table"), listView("board")];
    const first = setup([table.view, board.view], {}, { [viewSettingPath("table", "enabled")]: false });
    await first.place.render();
    expect(board.seen.renders).toBe(1);
    expect(first.switches().map((one) => one.view)).toEqual(["board"]);
    const missing = setup([table.view], { [VIEW_KEY]: "calendar" });
    await missing.place.render();
    expect(missing.element.querySelector(".swd-place-note")!.textContent).toContain('No view "calendar"');
    expect(missing.switches()).toHaveLength(1);
  });

  it("closes the picker's menu as the place is drawn anew, and offers none where no view is on", async () => {
    const [table, board] = [listView("table"), listView("board")];
    const { place, switches } = setup([table.view, board.view]);
    await place.render();
    expect(switches()).toHaveLength(2);
    await place.render();
    expect(document.querySelectorAll(".swd-menu .swd-menu-item")).toHaveLength(0);
    const none = setup([]);
    await none.place.render();
    const picker = none.element.querySelector<HTMLButtonElement>(".swd-view-picker")!;
    expect([picker.disabled, picker.title]).toEqual([true, "No view is on: turn one on in the settings"]);
  });

  it("shows ⋯'s menu in the body (Silverware Core's, in its classes), over the other plugins' controls; gone as it closes, and with the place", async () => {
    const { place, element } = setup([listView("table").view]);
    document.body.append(element);
    await place.render();
    const more = element.querySelector<HTMLButtonElement>(".swd-more")!;
    more.click();
    const menu = document.querySelector<HTMLElement>(".swd-menu")!;
    await drawnUntil(() => expect([menu.parentElement, menu.classList.contains("swd-lifted"), more.getAttribute("aria-expanded")]).toEqual([document.body, true, "true"]));
    more.click();
    await drawnUntil(() => expect([menu.isConnected, more.getAttribute("aria-expanded")]).toEqual([false, "false"]));
    // Tab past its last control: closed, the focus back on ⋯
    more.click();
    const open = document.querySelector<HTMLElement>(".swd-menu")!;
    const controls = [...open.querySelectorAll<HTMLElement>("button, [tabindex]:not([tabindex='-1'])")];
    controls[controls.length - 1]!.focus();
    controls[controls.length - 1]!.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true }));
    expect([open.isConnected, document.activeElement]).toEqual([false, more]);
    // Open as the place leaves the page: closed, nothing of it left in the body
    more.click();
    const last = document.querySelector<HTMLElement>(".swd-menu")!;
    element.remove();
    await vi.waitFor(() => expect(document.body.contains(last)).toBe(false), { timeout: 5_000 });
  });

  it("switches views, writing the place's state, the view left told", async () => {
    const [table, board] = [listView("table"), listView("board")];
    const { place, viewState, switches } = setup([table.view, board.view]);
    await place.render();
    switches()[1]!.click();
    await place.render();
    expect(viewState.get(VIEW_KEY)).toBe("board");
    expect(table.seen.destroyed).toBe(1);
    expect(board.seen.renders).toBeGreaterThan(0);
  });

  it("draws the view again as the database changes, through the core or outside it, mounted once", async () => {
    const table = listView("table");
    const { place, store, listed } = setup([table.view]);
    await place.render();
    await table.seen.host!.create({ name: "Plan" });
    expect(listed()).toEqual(["Fix login", "Write docs", "Plan"]);
    store.changeOutside("tasks", table.seen.host!.items.peek()[0]!.key, { name: "Fix the login" });
    await place.refresh();
    expect(listed()[0]).toBe("Fix the login");
    expect(table.seen.renders).toBe(1);
  });

  it("draws its first drawing before any read it waits for where its database's data is held and its settings were read, then reads them anew", async () => {
    const store = new MemoryStore([{ database: TASKS, items: [{ name: "Fix login", values: { status: "Todo" }, rank: "a0" }] }]);
    const types = new TypeRegistry();
    const core = new DatabaseCore(store, types, { notify: () => {}, ask: () => true });
    const data = new DatabasesData(store);
    // (The settings answer at once for the first place; then only once let go: the second place's reads wait meanwhile)
    const waiting: (() => void)[] = [];
    let slow = false;
    const settings = { get: (_path: string, fallback: unknown) => (slow ? new Promise((resolve) => waiting.push(() => resolve(fallback))) : fallback) };
    const make = () => {
      const view = listView("table");
      const element = document.createElement("div");
      const place = new DatabasePlace({ element, database: "tasks", state: new MemoryViewState({}), store, data, core, types, views: new ViewRegistry([view.view]), settings, ui: { notify: () => {} } });
      return { ...view, element, place };
    };
    const first = make();
    await first.place.render();
    slow = true;
    const second = make();
    void second.place.render();
    // (Microtasks alone: no read of the store nor of the settings finished)
    for (let at = 0; at < 20; at++) await Promise.resolve();
    expect(second.element.querySelector(".swd-place-name")?.textContent).toBe("Tasks");
    expect([...second.element.querySelectorAll("li")].map((one) => one.textContent)).toEqual(["Fix login"]);
    expect(second.seen.renders).toBe(1);
    expect(waiting.length).toBeGreaterThan(0);
    // Read anew after it, alike: not drawn again
    slow = false;
    waiting.splice(0).forEach((go) => go());
    await second.place.refresh();
    expect(second.seen.renders).toBe(1);
  });

  it("of two places of one database, reads a change once for both, and shows a write of one in the other; drawn whole as the definitions change", async () => {
    const store = new MemoryStore([{ database: TASKS, items: [{ name: "Fix login", values: { status: "Todo" }, rank: "a0" }] }]);
    const reads = { items: 0 };
    const items = store.items.bind(store);
    store.items = async (id) => {
      reads.items++;
      return items(id);
    };
    const types = new TypeRegistry();
    const core = new DatabaseCore(store, types, { notify: () => {}, ask: () => true });
    const data = new DatabasesData(store);
    const definitions = signal(0);
    const made = [listView("table"), listView("table")].map((view) => {
      const element = document.createElement("div");
      const place = new DatabasePlace({ element, database: "tasks", state: new MemoryViewState({}), store, data, definitions, core, types, views: new ViewRegistry([view.view]), settings: { get: (_path, fallback) => fallback }, ui: { notify: () => {} } });
      return { ...view, element, place, listed: () => [...element.querySelectorAll("li")].map((one) => one.textContent) };
    });
    const [one, two] = made as [(typeof made)[0], (typeof made)[0]];
    await Promise.all([one.place.render(), two.place.render()]);
    reads.items = 0;
    store.changeOutside("tasks", one.seen.host!.items.peek()[0]!.key, { name: "Fix the login" });
    await vi.waitFor(() => expect([one.listed(), two.listed()]).toEqual([["Fix the login"], ["Fix the login"]]));
    expect(reads.items).toBe(1);
    expect([one.seen.updates, two.seen.updates]).toEqual([1, 1]);
    // Added through one: the other shows it as that one reads it
    await one.seen.host!.create({ name: "Plan" });
    await vi.waitFor(() => expect(two.listed()).toEqual(["Fix the login", "Plan"]));
    // (Each drawn once more)
    definitions.value++;
    await vi.waitFor(() => expect([one.seen.renders, two.seen.renders]).toEqual([2, 2]));
    // Gone: none of it follows the data nor the definitions any more
    one.place.destroy();
    definitions.value++;
    await vi.waitFor(() => expect(two.seen.renders).toBe(3));
    expect(one.seen.renders).toBe(2);
  });

  it("writes a value picked from a row drawn before its name was written, on the item as renamed; one changed elsewhere refused", async () => {
    const table = listView("table");
    const { place, store } = setup([table.view]);
    await place.render();
    const host = table.seen.host!;
    // The row as drawn: its name typed and left, a status picked at once from the same row
    const row = host.items.peek()[0]!;
    const renaming = host.rename(row, "Fix the login");
    const setting = host.update(row, "status", "Done");
    expect(await renaming).not.toHaveProperty("problem");
    expect(await setting).not.toHaveProperty("problem");
    const now = () => store.items("tasks").then(({ value }) => value.find((one) => one.key === row.key)!);
    expect(await now()).toMatchObject({ name: "Fix the login", values: { status: "Done" } });
    // A value the row shows changed elsewhere since: one from that row again is refused, never written over
    store.changeOutside("tasks", row.key, { values: { estimate: "5" } });
    expect(await host.update(row, "estimate", "8")).toHaveProperty("problem");
    expect((await now()).values.estimate).toBe("5");
  });

  it("keeps a view's filter, sort and meta under its name, its settings read with their defaults", async () => {
    const table = listView("table");
    const { place, viewState, listed } = setup([table.view], {}, { [viewSettingPath("table", "dense")]: true });
    await place.render();
    const host = table.seen.host!;
    await host.setFilter("status", "Done");
    expect(listed()).toEqual(["Write docs"]);
    await host.setFilter("status", "");
    await host.setSort([{ key: "name", direction: "desc" }]);
    expect(listed()).toEqual(["Write docs", "Fix login"]);
    await host.setMeta({ width: 3 });
    expect(Object.fromEntries(viewState.keys().map((key) => [key, viewState.get(key)]))).toEqual({ "table.sort": [{ key: "name", direction: "desc" }], "table.width": 3 });
    expect(host.meta.peek().width).toBe(3);
    expect(host.setting("dense")).toBe(true);
    expect(host.total.peek()).toBe(2);
  });

  it("shows a view that fails as a note, never breaking the place", async () => {
    const broken = listView("broken", { fail: true });
    const { place, element } = setup([broken.view]);
    await place.render();
    expect(element.querySelector(".swd-place-note")!.textContent).toBe('The view "BROKEN" failed: broken');
  });

  it("stops following the database once gone", async () => {
    const table = listView("table");
    const { place, store } = setup([table.view]);
    await place.render();
    place.destroy();
    store.changeOutside("tasks", table.seen.host!.items.peek()[0]!.key, { name: "X" });
    await place.refresh();
    expect([table.seen.updates, table.seen.destroyed]).toEqual([0, 1]);
  });

  it("writes a view's meta under its own name after another view is shown, never the one shown now", async () => {
    const [table, board] = [listView("table"), listView("board")];
    const { place, viewState, switches } = setup([table.view, board.view]);
    await place.render();
    const old = table.seen.host!;
    switches()[1]!.click();
    await place.render();
    await old.setMeta({ widths: [1, 2] });
    await old.setSort([{ key: "name", direction: "desc" }]);
    expect([...viewState.keys()].sort()).toEqual(["table.sort", "table.widths", "view"]);
    expect(board.seen.renders).toBe(1);
  });

  it("draws a view again from its switch after a note", async () => {
    const table = listView("table");
    const { place, viewState, switches, listed } = setup([table.view]);
    await place.render();
    await viewState.set({ [VIEW_KEY]: "ghost" });
    await place.render();
    switches()[0]!.click();
    await place.render();
    expect(viewState.get(VIEW_KEY)).toBe("table");
    expect(listed()).toEqual(["Fix login", "Write docs"]);
  });

  it("draws nothing once gone, a drawing under way included", async () => {
    const table = listView("table");
    const { place } = setup([table.view], {}, {}, 5);
    const drawing = place.render();
    await new Promise((resolve) => setTimeout(resolve, 1));
    place.destroy();
    await drawing;
    expect(table.seen.renders).toBe(0);
  });

  it("refreshes once for changes asked before the refresh starts, and undoes the database's last change", async () => {
    const table = listView("table");
    const { place, listed, store } = setup([table.view]);
    await place.render();
    const before = table.seen.updates;
    // (A change outside, then three refreshes asked at once: read once, the view drawn again once)
    store.changeOutside("tasks", table.seen.host!.items.peek()[1]!.key, { name: "Write the docs" });
    await Promise.all([place.refresh(), place.refresh(), place.refresh()]);
    expect(table.seen.updates - before).toBe(1);
    await table.seen.host!.rename(table.seen.host!.items.peek()[0]!, "Fixed");
    expect(listed()[0]).toBe("Fixed");
    await hostTools(table.seen.host!)!.undo();
    expect(listed()[0]).toBe("Fix login");
  });

  it("shows how far an undo is on its Undo while it writes, one at a time, drawn anew meanwhile", async () => {
    const table = listView("table");
    const { place, store, element } = setup([table.view]);
    await place.render();
    await table.seen.host!.rename(table.seen.host!.items.peek()[0]!, "Fixed");
    // The store's write held halfway, as many pages would hold it
    let letGo = () => {};
    const held = new Promise<void>((resolve) => (letGo = resolve));
    const apply = store.apply.bind(store);
    let applied = 0;
    store.apply = async (plan, progress) => {
      applied++;
      progress?.(1, 3);
      await held;
      return apply(plan, progress);
    };
    const undo = () => element.querySelector<HTMLButtonElement>(".swd-undo")!;
    undo().click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(undo().getAttribute("aria-busy")).toBe("true");
    expect(undo().querySelector(".swd-undo-progress")!.textContent).toBe("1 / 3");
    // Pressed again: no second undo; the place drawn anew: still shown
    undo().click();
    await place.render();
    expect(undo().querySelector(".swd-undo-progress")!.textContent).toBe("1 / 3");
    letGo();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(applied).toBe(1);
    expect(undo().getAttribute("aria-busy")).toBe("false");
    expect(table.seen.host!.items.peek().map((one) => one.name)).toContain("Fix login");
  });

  it("draws a view once per group picked under Group by, each knowing only its items, one added in a group with its value", async () => {
    const table = listView("table");
    const { place, element, viewState, store } = setup([table.view]);
    // (In the page: a menu whose button leaves it closes)
    document.body.append(element);
    await place.render();
    element.querySelector<HTMLButtonElement>(".swd-more")!.click();
    await drawnUntil(() => expect(menuShown()).toEqual([["Visible properties: All shown", null], ["Group: None", null], ["Color by: None", null]]));
    // Group, then Group by in its place: every property offered, and None, checked: nothing grouped yet
    await choose("Group");
    await drawnUntil(() => expect(menuShown()).toEqual([["Group by: None", null]]));
    await choose("Group by");
    await drawnUntil(() =>
        expect(menuShown()).toEqual([
          ["None", "true"],
          ["Status", "false"],
        ]),
    );
    await choose("Status");
    // (Chosen, the menu closed)
    expect((element.querySelector(".swd-more")!.getAttribute("aria-expanded") !== "true")).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(viewState.get("table.groupBy")).toBe("status");
    const sections = () => [...element.querySelectorAll(".swd-group")].map((one) => [one.querySelector(".swd-group-label")!.textContent, [...one.querySelectorAll("li")].map((li) => li.textContent)]);
    expect(sections()).toEqual([
      ["Todo", ["Fix login"]],
      ["Done", ["Write docs"]],
    ]);
    const renders = table.seen.renders;
    // Added in a group: its value; the groups the same, each view told, none drawn anew
    await table.seen.host!.create({ name: "New one" });
    expect((await store.items("tasks")).value.find((one) => one.name === "New one")!.values.status).toBe("Done");
    expect(sections()[1]).toEqual(["Done", ["Write docs", "New one"]]);
    expect(table.seen.renders).toBe(renders);
    // Folded: its head alone, kept in the view's meta
    element.querySelector<HTMLButtonElement>('.swd-group-head[data-group]')!.click();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(viewState.get("table.folded")).toEqual(['value:"Todo"']);
    expect(sections()).toEqual([
      ["Todo", []],
      ["Done", ["Write docs", "New one"]],
    ]);
    // None: one view again
    element.querySelector<HTMLButtonElement>(".swd-more")!.click();
    await choose("Group");
    await choose("Group by");
    await choose("None");
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(element.querySelectorAll(".swd-group")).toHaveLength(0);
    expect(element.querySelectorAll("li")).toHaveLength(3);
    element.remove();
  });

  it("keeps a field being typed in while the groups change, draws them anew once it is left, and lets one group's view fail alone", async () => {
    // A view of a field each, its count of all as its host has it; failing for the group of Done
    const typed: ViewDefinition = {
      name: "typed",
      label: "Typed",
      icon: "•",
      component: ({ host }) => {
        if (host.items.value.some((item) => item.values.status === "Done")) throw new Error("broken here");
        return h("input", { class: "field", value: `${host.items.value.length} of ${host.total.value}` });
      },
    };
    const { place, element, store } = setup([typed], { [VIEW_KEY]: "typed", "typed.groupBy": "status" });
    document.body.append(element);
    await place.render();
    expect([...element.querySelectorAll(".swd-group")].map((one) => one.querySelector(".swd-place-note")?.textContent ?? one.querySelector<HTMLInputElement>(".field")?.value)).toEqual(["1 of 1", 'The view "Typed" failed: broken here']);
    const field = element.querySelector<HTMLInputElement>(".field")!;
    field.focus();
    // A change bringing a group of none: held while the field has the focus
    const [first] = (await store.items("tasks")).value;
    store.changeOutside("tasks", first!.key, { values: { status: null } });
    await place.refresh();
    expect(element.querySelector(".field")).toBe(field);
    field.blur();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(element.querySelector(".swd-group-label")!.textContent).toBe("No Status");
    element.remove();
  });

  it("offers Copy as … in ⋯ for each converter that writes, the items shown copied in the view's order", async () => {
    const written: string[] = [];
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text: string) => void written.push(text) } });
    const lines: ConverterDefinition = { name: "lines", label: "Lines", read: () => undefined, write: (items) => items.map((one) => one.name).join("\n") };
    const reader: ConverterDefinition = { name: "reader", label: "Reader", read: () => undefined };
    const broken: ConverterDefinition = { name: "broken", label: "Broken", read: () => undefined, write: () => { throw new Error("no"); } };
    const { place, element, told } = setup([listView("table").view], { "table.sort": [{ key: "name", direction: "desc" }] }, {}, 0, undefined, [lines, reader, broken]);
    // (In the page: a menu whose button leaves it closes)
    document.body.append(element);
    await place.render();
    element.querySelector<HTMLButtonElement>(".swd-more")!.click();
    await drawnUntil(() => expect(menuShown().map(([label]) => label)).toContain("Copy as lines"));
    await drawnUntil(() => expect(menuShown().map(([label]) => label)).not.toContain("Copy as reader"));
    await choose("Copy as lines");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(written).toEqual(["Write docs\nFix login"]);
    expect(told.at(-1)).toBe("2 items copied as lines");
    element.querySelector<HTMLButtonElement>(".swd-more")!.click();
    await choose("Copy as broken");
    expect(told.at(-1)).toBe('The converter "broken" did not write: no');
    delete (navigator as { clipboard?: unknown }).clipboard;
    element.remove();
  });

  it("offers Edit source last in ⋯ where the place is a block, none where it is not; a view's own entries in its slot", async () => {
    // A view of its own entry in the menu's slot `view`, one in a section of its own, first (primary)
    const ran: string[] = [];
    const table = listView("table");
    const view: ViewDefinition = {
      ...table.view,
      menu: (_host, menu) => [menu.slot.view([menu.item({ label: "Density", run: () => void ran.push("density") })]), menu.slot.custom({ name: "Mine", position: "primary" }, [menu.item({ label: "Mine", run: () => void ran.push("mine") })])],
    };
    let asked = 0;
    const { place, element } = setup([view], {}, {}, 0, () => void asked++);
    // (In the page: a menu whose button leaves it closes)
    document.body.append(element);
    await place.render();
    element.querySelector<HTMLButtonElement>(".swd-more")!.click();
    await drawnUntil(() => expect(menuShown().map(([label]) => label)).toEqual(["Mine", "Visible properties: All shown", "Group: None", "Color by: None", "Density", "Edit source"]));
    await choose("Density");
    expect(ran).toEqual(["density"]);
    element.querySelector<HTMLButtonElement>(".swd-more")!.click();
    await choose("Edit source");
    expect(asked).toBe(1);
    // A view never grouped nor colored, showing no property, without a block: ⋯ still, its title the database's name to rename, no entry
    const without = setup([{ ...table.view, groupBy: false, colors: false, properties: false }]);
    document.body.append(without.element);
    await without.place.render();
    without.element.querySelector<HTMLButtonElement>(".swd-more")!.click();
    await drawnUntil(() => expect(menuShown()).toEqual([]));
    expect(document.querySelector(".swd-menu-title-text")!.textContent).toBe("Tasks");
    element.remove();
    without.element.remove();
  });

  it("renames the database by the pencil in ⋯'s title, its id kept; an empty name refused under the field", async () => {
    const table = listView("table");
    const { place, element, store } = setup([table.view]);
    document.body.append(element);
    await place.render();
    const rename = async (name: string) => {
      element.querySelector<HTMLButtonElement>(".swd-more")!.click();
      document.querySelector<HTMLButtonElement>(".swd-menu-rename")!.click();
      const field = await drawnUntil(() => document.querySelector<HTMLInputElement>(".swd-menu-name") ?? expect.unreachable("the name's field drawn"));
      expect(document.activeElement).toBe(field);
      expect(field.value).toBe((await store.database("tasks"))!.value.name);
      field.value = name;
      field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      await new Promise((resolve) => setTimeout(resolve, 10));
    };
    await rename("   ");
    expect(document.querySelector(".swd-menu-name-problem")!.textContent).toContain("needs a name");
    expect((await store.database("tasks"))!.value.name).toBe("Tasks");
    // Esc in the field leaves it, the menu staying
    document.querySelector(".swd-menu-name")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    expect((element.querySelector(".swd-more")!.getAttribute("aria-expanded") !== "true")).toBe(false);
    (await drawnUntil(() => document.querySelector<HTMLButtonElement>(".swd-menu-close"))).click();
    await rename("Jobs");
    expect((await store.database("tasks"))!.value).toMatchObject({ id: "tasks", name: "Jobs" });
    expect(element.querySelector(".swd-place-name")!.textContent).toBe("Jobs");
    expect((element.querySelector(".swd-more")!.getAttribute("aria-expanded") !== "true")).toBe(true);
    element.remove();
  });

  it("tells an item opened where it was opened from, live: the view shown and what it hides, followed by the place drawn after it for its block", async () => {
    const [table, board] = [listView("table"), listView("board")];
    const store = new MemoryStore([{ database: TASKS, items: [{ name: "Fix login", values: { status: "Todo" }, rank: "a0" }] }]);
    const core = new DatabaseCore(store, new TypeRegistry(), { notify: () => {}, ask: () => true });
    const viewState = new MemoryViewState({ [VIEW_KEY]: "table", "table.hiddenProperties": ["status"] });
    let from: OpenedFrom | undefined;
    let told = 0;
    const made = (takeOver?: () => PlaceUi | undefined) => {
      const box = document.createElement("div");
      document.body.append(box);
      return new DatabasePlace({ element: box, database: "tasks", state: viewState, store, core, types: new TypeRegistry(), views: new ViewRegistry([table.view, board.view]), settings: { get: (_path, fallback) => fallback }, ui: { notify: () => {} }, openItem: (_item, _database, opened) => ((from = opened), true), ...(takeOver ? { takeOver } : {}) });
    };
    const first = made();
    await first.render();
    await table.seen.host!.open((await store.items("tasks")).value[0]!);
    expect(from!.current()).toEqual({ label: "TABLE", hidden: ["status"] });
    from!.onChange(() => void told++);
    // Another view shown, what it hides changed: told
    await viewState.set({ [VIEW_KEY]: "board" });
    await first.render();
    expect([from!.current(), told > 0]).toEqual([{ label: "BOARD", hidden: [] }, true]);
    await board.seen.host!.setHiddenProperties(["status"]);
    expect(from!.current()).toEqual({ label: "BOARD", hidden: ["status"] });
    // The block drawn anew after a write of it: the new place follows it on, the one before gone
    const second = made(() => first.handOver());
    await second.render();
    await new Promise((resolve) => setTimeout(resolve, 0));
    first.destroy();
    await viewState.set({ "board.hiddenProperties": undefined });
    await second.refresh();
    expect(from!.current()).toEqual({ label: "BOARD", hidden: [] });
    // The block gone: the view as it last was, nothing told (a place drawn after it takes it over a moment later)
    const before = told;
    second.destroy();
    expect([from!.current(), told]).toEqual([{ label: "BOARD", hidden: [] }, before]);
  });

  it("counts the items it shows as the data a change told brings: a filtered one gone from the count", async () => {
    const table = listView("table");
    const { place, element, store } = setup([table.view], { [VIEW_KEY]: "table", "table.filter": { status: "Todo" } });
    await place.render();
    const count = () => element.querySelector(".swd-place-count")!.textContent;
    expect(count()).toBe("1 of 2");
    const [first] = (await store.items("tasks")).value;
    store.changeOutside("tasks", first!.key, { values: { status: "Done" } });
    await vi.waitFor(() => expect(count()).toBe("0 of 2"), { timeout: 5_000 });
  });

  it("helps the filter's field with the focus: its hints and its property's values to tick, typed in as the field is, written once it is left", async () => {
    const table = listView("table");
    const { place, element, viewState, listed } = setup([table.view]);
    document.body.append(element);
    await place.render();
    element.querySelector<HTMLButtonElement>(".swd-filter-button")!.click();
    // (Its panel shown once drawn)
    await drawnUntil(() => !element.querySelector<HTMLElement>(".swd-filter")!.hidden);
    const field = element.querySelector<HTMLInputElement>('.swd-filter input[data-key="status"]')!;
    field.focus();
    const help = () => document.querySelector<HTMLElement>(".swd-filter-help");
    await drawnUntil(() => help());
    expect([...help()!.querySelectorAll(".swd-filter-hint code")].map((one) => one.textContent)).toEqual(["=text", "!text", "a|b", "/^a.*z$/"]);
    const values = () => [...help()!.querySelectorAll<HTMLLabelElement>(".swd-filter-value")];
    expect(values().map((one) => [one.querySelector(".swd-filter-value-label")!.textContent, one.querySelector(".swd-filter-value-count")!.textContent])).toEqual([["Todo", "1"], ["Done", "1"]]);
    // Ticked: the field's text as typed, the view filtered by it, nothing written; the field keeps the focus
    values().find((one) => one.textContent!.startsWith("Done"))!.querySelector(".swd-filter-value-label")!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    await drawnUntil(() => expect(field.value).toBe("=Done"));
    await vi.waitFor(() => expect(listed()).toEqual(["Write docs"]), { timeout: 5_000 });
    expect(viewState.get("table.filter")).toBeUndefined();
    expect(document.activeElement).toBe(field);
    expect(values().find((one) => one.textContent!.startsWith("Done"))!.querySelector("input")!.checked).toBe(true);
    // A hint rewrites the text as typed
    help()!.querySelector<HTMLButtonElement>(".swd-filter-hint")!.nextElementSibling!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await drawnUntil(() => expect(field.value).toBe("!=Done"));
    // Left: written, the help gone with the focus
    field.blur();
    await vi.waitFor(() => expect(viewState.get("table.filter")).toEqual({ status: "!=Done" }), { timeout: 5_000 });
    expect(help()).toBeNull();
    place.destroy();
    element.remove();
  });

  it("keeps the filter's help through a view drawn anew in place (no update), its field keeping the focus", async () => {
    const plain = listView("table", { anew: true });
    const { place, element, listed } = setup([plain.view]);
    document.body.append(element);
    await place.render();
    element.querySelector<HTMLButtonElement>(".swd-filter-button")!.click();
    // (Its panel shown once drawn)
    await drawnUntil(() => !element.querySelector<HTMLElement>(".swd-filter")!.hidden);
    const field = element.querySelector<HTMLInputElement>('.swd-filter input[data-key="status"]')!;
    field.focus();
    const tick = (label: string) => document.querySelector<HTMLElement>(".swd-filter-help")!.querySelectorAll<HTMLElement>(".swd-filter-value-label").forEach((one) => one.textContent === label && one.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
    await drawnUntil(() => document.querySelector(".swd-filter-help"));
    tick("Done");
    await vi.waitFor(() => expect(listed()).toEqual(["Write docs"]), { timeout: 5_000 });
    expect(document.activeElement).toBe(element.querySelector('.swd-filter input[data-key="status"]'));
    tick("Todo");
    await drawnUntil(() => expect(element.querySelector<HTMLInputElement>('.swd-filter input[data-key="status"]')!.value).toBe("=Todo|Done"));
    place.destroy();
    element.remove();
  });

  // In SilverBullet each step putting an element in or taking one out restyles the whole page (its style's `:has()`): the
  // filter's help costs no step of its own (step 10 (x0))
  it("paints a key typed in the filter with the view it filters, not before it", async () => {
    const table = listView("table");
    const { place, element, listed } = setup([table.view]);
    document.body.append(element);
    await place.render();
    element.querySelector<HTMLButtonElement>(".swd-filter-button")!.click();
    // (Its panel shown once drawn)
    await drawnUntil(() => !element.querySelector<HTMLElement>(".swd-filter")!.hidden);
    const field = element.querySelector<HTMLInputElement>('.swd-filter input[data-key="name"]')!;
    field.focus();
    const changes = new MutationObserver(() => {});
    changes.observe(element, { childList: true, subtree: true, attributes: true, characterData: true });
    field.value = "Write";
    field.dispatchEvent(new Event("input", { bubbles: true }));
    // (Nothing painted at the key: its badge with the view filtered by it)
    expect(changes.takeRecords()).toEqual([]);
    await vi.waitFor(() => expect(listed()).toEqual(["Write docs"]), { timeout: 5_000 });
    expect(element.querySelector(".swd-filter-button .swd-tool-badge")?.textContent).toBe("1");
    changes.disconnect();
    place.destroy();
    element.remove();
  });

  it("gives the place drawn after a write its field's help with the panel, before the focus, and paints nothing in the page as the focus leaves the place going", async () => {
    const table = listView("table");
    const { place, element, viewState, store, core, listed } = setup([table.view]);
    document.body.append(element);
    await place.render();
    element.querySelector<HTMLButtonElement>(".swd-filter-button")!.click();
    // (Its panel shown once drawn)
    await drawnUntil(() => !element.querySelector<HTMLElement>(".swd-filter")!.hidden);
    const field = element.querySelector<HTMLInputElement>('.swd-filter input[data-key="status"]')!;
    field.focus();
    field.value = "Done";
    field.dispatchEvent(new Event("input", { bubbles: true }));
    await vi.waitFor(() => expect(listed()).toEqual(["Write docs"]), { timeout: 5_000 });
    expect(element.querySelector(".swd-filter-help")).not.toBeNull();
    // The block written and drawn anew: the focus leaves the field as the place goes, which paints nothing of it as it
    // leaves, only after (the place out of the page by then)
    const changes = new MutationObserver(() => {});
    changes.observe(element, { childList: true, subtree: true, attributes: true, characterData: true });
    field.blur();
    expect(changes.takeRecords()).toEqual([]);
    changes.disconnect();
    element.remove();
    await Promise.resolve();
    expect(element.querySelector(".swd-filter-help")).toBeNull();
    const box = document.createElement("div");
    document.body.append(box);
    // (Its help there as the focus comes: put in with the panel)
    let helpAtFocus: boolean | undefined;
    box.addEventListener("focusin", (event) => (helpAtFocus ??= !!(event.target as HTMLElement).closest(".swd-filter-row")?.querySelector(".swd-filter-help")), { capture: true });
    const next = new DatabasePlace({ element: box, database: "tasks", state: viewState, store, core, types: new TypeRegistry(), views: new ViewRegistry([table.view]), settings: { get: (_path, fallback) => fallback }, ui: { notify: () => {} }, takeOver: () => place.handOver() });
    await next.render();
    await vi.waitFor(() => expect(document.activeElement).toBe(box.querySelector('.swd-filter input[data-key="status"]')), { timeout: 5_000 });
    expect(helpAtFocus).toBe(true);
    expect(box.querySelectorAll(".swd-filter-help").length).toBe(1);
    place.destroy();
    next.destroy();
    box.remove();
  });

  it("gives the place drawn after a write no field to focus where the focus left the field for an element out of the panel, though no focusout was told before the block was drawn anew", async () => {
    const table = listView("table");
    const { place, element, viewState, store, core, listed } = setup([table.view]);
    document.body.append(element);
    await place.render();
    element.querySelector<HTMLButtonElement>(".swd-filter-button")!.click();
    // (Its panel shown once drawn)
    await drawnUntil(() => !element.querySelector<HTMLElement>(".swd-filter")!.hidden);
    const field = element.querySelector<HTMLInputElement>('.swd-filter input[data-key="status"]')!;
    field.focus();
    field.value = "Done";
    field.dispatchEvent(new Event("input", { bubbles: true }));
    await vi.waitFor(() => expect(listed()).toEqual(["Write docs"]), { timeout: 5_000 });
    // Pressed beside it: the blur told, its write drawing the block anew at once (SilverBullet since its 3.0.1-160), the
    // field gone before its focusout, which is never told
    const beside = document.createElement("button");
    document.body.append(beside);
    field.dispatchEvent(new FocusEvent("blur", { relatedTarget: beside }));
    element.remove();
    await vi.waitFor(() => expect(viewState.get("table.filter")).toEqual({ status: "Done" }), { timeout: 5_000 });
    const box = document.createElement("div");
    document.body.append(box);
    const next = new DatabasePlace({ element: box, database: "tasks", state: viewState, store, core, types: new TypeRegistry(), views: new ViewRegistry([table.view]), settings: { get: (_path, fallback) => fallback }, ui: { notify: () => {} }, takeOver: () => place.handOver() });
    await next.render();
    // (Its panel open as it was, the condition written in its field; no field to focus: no help, which a field to be
    // focused has drawn with the panel)
    await drawnUntil(() => !box.querySelector<HTMLElement>(".swd-filter")!.hidden);
    expect(box.querySelector<HTMLInputElement>('.swd-filter input[data-key="status"]')!.value).toBe("Done");
    expect(box.querySelector(".swd-filter-help")).toBeNull();
    place.destroy();
    next.destroy();
    box.remove();
    beside.remove();
  });

  it("gives the place drawn after a write no field to focus where Esc left the field, its blur gone to nothing", async () => {
    const table = listView("table");
    const { place, element, viewState, store, core, listed } = setup([table.view]);
    document.body.append(element);
    await place.render();
    element.querySelector<HTMLButtonElement>(".swd-filter-button")!.click();
    // (Its panel shown once drawn)
    await drawnUntil(() => !element.querySelector<HTMLElement>(".swd-filter")!.hidden);
    const field = element.querySelector<HTMLInputElement>('.swd-filter input[data-key="status"]')!;
    field.focus();
    field.value = "Done";
    field.dispatchEvent(new Event("input", { bubbles: true }));
    await vi.waitFor(() => expect(listed()).toEqual(["Write docs"]), { timeout: 5_000 });
    const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    field.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    expect(document.activeElement).not.toBe(field);
    element.remove();
    await vi.waitFor(() => expect(viewState.get("table.filter")).toEqual({ status: "Done" }), { timeout: 5_000 });
    const box = document.createElement("div");
    document.body.append(box);
    const next = new DatabasePlace({ element: box, database: "tasks", state: viewState, store, core, types: new TypeRegistry(), views: new ViewRegistry([table.view]), settings: { get: (_path, fallback) => fallback }, ui: { notify: () => {} }, takeOver: () => place.handOver() });
    await next.render();
    // (Its panel open as it was, the condition written in its field; no field to focus: no help, which a field to be
    // focused has drawn with the panel)
    await drawnUntil(() => !box.querySelector<HTMLElement>(".swd-filter")!.hidden);
    expect(box.querySelector<HTMLInputElement>('.swd-filter input[data-key="status"]')!.value).toBe("Done");
    expect(box.querySelector(".swd-filter-help")).toBeNull();
    place.destroy();
    next.destroy();
    box.remove();
  });

  it("carries a condition being typed to no other view: picked, it lists by its own filter alone", async () => {
    const [table, board] = [listView("table", { anew: true }), listView("board")];
    const { place, element, listed, viewState } = setup([table.view, board.view]);
    document.body.append(element);
    await place.render();
    element.querySelector<HTMLButtonElement>(".swd-filter-button")!.click();
    // (Its panel shown once drawn)
    await drawnUntil(() => !element.querySelector<HTMLElement>(".swd-filter")!.hidden);
    const field = element.querySelector<HTMLInputElement>('.swd-filter input[data-key="status"]')!;
    field.focus();
    // (Typed, then made one that does not read and left: the view filtered by the last that did, nothing kept)
    field.value = "Done";
    field.dispatchEvent(new Event("input", { bubbles: true }));
    await vi.waitFor(() => expect(listed()).toEqual(["Write docs"]), { timeout: 5_000 });
    field.value = "Done|/(/";
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.blur();
    expect(viewState.get("table.filter")).toBeUndefined();
    await viewState.set({ [VIEW_KEY]: "board" });
    await place.render();
    expect(listed()).toEqual(["Fix login", "Write docs"]);
    place.destroy();
    element.remove();
  });

  it("carries a condition typed and left to nothing to no other view: picked, its field empty, it lists by its own filter alone", async () => {
    const [table, board] = [listView("table"), listView("board")];
    const { place, element, listed, viewState } = setup([table.view, board.view]);
    document.body.append(element);
    await place.render();
    element.querySelector<HTMLButtonElement>(".swd-filter-button")!.click();
    // (Its panel shown once drawn)
    await drawnUntil(() => !element.querySelector<HTMLElement>(".swd-filter")!.hidden);
    const field = element.querySelector<HTMLInputElement>('.swd-filter input[data-key="status"]')!;
    field.focus();
    field.value = "Done";
    field.dispatchEvent(new Event("input", { bubbles: true }));
    await vi.waitFor(() => expect(listed()).toEqual(["Write docs"]), { timeout: 5_000 });
    // (The focus gone to nothing: the table's condition written, its field as typed kept for the table)
    field.blur();
    await vi.waitFor(() => expect(viewState.get("table.filter")).toEqual({ status: "Done" }), { timeout: 5_000 });
    await viewState.set({ [VIEW_KEY]: "board" });
    await place.render();
    expect(element.querySelector<HTMLInputElement>('.swd-filter input[data-key="status"]')!.value).toBe("");
    await vi.waitFor(() => expect(listed()).toEqual(["Fix login", "Write docs"]), { timeout: 5_000 });
    expect(viewState.get("board.filter")).toBeUndefined();
    place.destroy();
    element.remove();
  });

  it("writes a field left while another field's condition is being written, a view without update drawn anew by that write", async () => {
    const plain = listView("table", { anew: true });
    const { place, element, viewState } = setup([plain.view]);
    document.body.append(element);
    await place.render();
    element.querySelector<HTMLButtonElement>(".swd-filter-button")!.click();
    // (Its panel shown once drawn)
    await drawnUntil(() => !element.querySelector<HTMLElement>(".swd-filter")!.hidden);
    const field = (key: string) => element.querySelector<HTMLInputElement>(`.swd-filter input[data-key="${key}"]`)!;
    const typed = (key: string, value: string) => {
      const input = field(key);
      input.focus();
      input.value = value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    };
    // (Typed and left one after the other: the second left while the first's condition is written)
    typed("status", "Done");
    field("status").blur();
    typed("name", "Write");
    field("name").blur();
    await vi.waitFor(() => expect(viewState.get("table.filter")).toEqual({ status: "Done", name: "Write" }), { timeout: 5_000 });
    place.destroy();
    element.remove();
  });

  it("writes a field left while another's condition is written into no other view picked meanwhile", async () => {
    const [table, board] = [listView("table", { anew: true }), listView("board")];
    const { place, element, viewState, listed } = setup([table.view, board.view]);
    document.body.append(element);
    await place.render();
    element.querySelector<HTMLButtonElement>(".swd-filter-button")!.click();
    // (Its panel shown once drawn)
    await drawnUntil(() => !element.querySelector<HTMLElement>(".swd-filter")!.hidden);
    const field = (key: string) => element.querySelector<HTMLInputElement>(`.swd-filter input[data-key="${key}"]`)!;
    const typed = (key: string, value: string) => {
      const input = field(key);
      input.focus();
      input.value = value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    };
    // (The table's first condition held as it is written, till the board is picked)
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    const set = viewState.set.bind(viewState);
    vi.spyOn(viewState, "set").mockImplementation(async (values) => {
      if ("table.filter" in values) await held;
      return set(values);
    });
    typed("status", "Done");
    field("status").blur();
    typed("name", "Write");
    field("name").blur();
    // Another view picked before the first write is done: the field left in the table's is none of the board's
    await viewState.set({ [VIEW_KEY]: "board" });
    await place.render();
    release();
    await vi.waitFor(() => expect(viewState.get("table.filter")).toEqual({ status: "Done" }), { timeout: 5_000 });
    await vi.waitFor(() => expect(listed()).toEqual(["Fix login", "Write docs"]), { timeout: 5_000 });
    expect(viewState.get("board.filter")).toBeUndefined();
    expect(field("name").value).toBe("");
    place.destroy();
    element.remove();
  });

  it("keeps what it has open on the state given as it changes, and hands that state itself over, keeping none of it", async () => {
    const table = listView("table");
    const store = new MemoryStore([{ database: TASKS, items: [{ name: "Fix login", values: { status: "Todo" }, rank: "a0" }] }]);
    const core = new DatabaseCore(store, new TypeRegistry(), { notify: () => {}, ask: () => true });
    const viewState = new MemoryViewState({});
    const made = (placeUi: PlaceUi, takeOver?: () => PlaceUi | undefined) => {
      const box = document.createElement("div");
      document.body.append(box);
      const place = new DatabasePlace({ element: box, database: "tasks", state: viewState, placeUi, store, core, types: new TypeRegistry(), views: new ViewRegistry([table.view]), settings: { get: (_path, fallback) => fallback }, ui: { notify: () => {} }, ...(takeOver ? { takeOver } : {}) });
      return { box, place };
    };
    const ui = new PlaceUi();
    const first = made(ui);
    await first.place.render();
    first.box.querySelector<HTMLButtonElement>(".swd-filter-button")!.click();
    // (Its panel shown once drawn)
    await drawnUntil(() => !first.box.querySelector<HTMLElement>(".swd-filter")!.hidden);
    const field = first.box.querySelector<HTMLInputElement>('.swd-filter input[data-key="name"]')!;
    // (The panel opened: its first field focused once drawn)
    await drawnUntil(() => document.activeElement === field);
    field.value = "Fi";
    field.setSelectionRange(1, 1);
    field.dispatchEvent(new Event("input", { bubbles: true }));
    expect([ui.filterOpen, ui.typing]).toEqual([true, { key: "name", value: "Fi", start: 1, end: 1 }]);
    // Drawn for the text it wrote: the next place takes this very state, the first keeps another
    let handed: PlaceUi | undefined;
    first.box.remove();
    const second = made(new PlaceUi(), () => (handed = first.place.handOver()));
    await second.place.render();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(handed).toBe(ui);
    expect(second.box.querySelector<HTMLElement>(".swd-filter")!.hidden).toBe(false);
    expect(second.box.querySelector<HTMLInputElement>('.swd-filter input[data-key="name"]')!.value).toBe("Fi");
    expect(first.place.handOver()).toBeUndefined();
    second.box.querySelector<HTMLButtonElement>(".swd-filter-button")!.click();
    expect(ui.filterOpen).toBe(false);
    // A drawing of no view lets go of what its tools had open: none comes back on the next drawing
    second.box.querySelector<HTMLButtonElement>(".swd-filter-button")!.click();
    await viewState.set({ [VIEW_KEY]: "nothing" });
    await second.place.render();
    await viewState.set({ [VIEW_KEY]: "table" });
    await second.place.render();
    expect([ui.filterOpen, second.box.querySelector<HTMLElement>(".swd-filter")!.hidden]).toEqual([false, true]);
    first.place.destroy();
    second.place.destroy();
    second.box.remove();
  });

  it("hands what it has open to the place drawn after it for its block: Group with the focus where it was, a filter as typed; no other place takes it", async () => {
    const table = listView("table");
    const { place, element, viewState, store, core } = setup([table.view], { "table.groupBy": "status" });
    document.body.append(element);
    await place.render();
    // As the binding does: the place that wrote hands over to the one drawn for the text it wrote, once (another takes nothing)
    let from: DatabasePlace | undefined = place;
    const next = async (takes = true) => {
      const box = document.createElement("div");
      document.body.append(box);
      const handing = takes ? from : undefined;
      const made = new DatabasePlace({ element: box, database: "tasks", state: viewState, store, core, types: new TypeRegistry(), views: new ViewRegistry([table.view]), settings: { get: (_path, fallback) => fallback }, ui: { notify: () => {} }, takeOver: () => handing?.handOver() });
      await made.render();
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (takes) from = made;
      return box;
    };
    element.querySelector<HTMLButtonElement>(".swd-more")!.click();
    await choose("Group");
    document.querySelector<HTMLButtonElement>(".swd-group-eye")!.click();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(viewState.get("table.groupHidden")).toEqual(['value:"Todo"']);
    expect([...element.querySelectorAll(".swd-group-label")].map((one) => one.textContent)).toEqual(["Done"]);
    // Another block of the database drawn meanwhile: nothing of it
    const other = await next(false);
    expect((other.querySelector(".swd-more")!.getAttribute("aria-expanded") !== "true")).toBe(true);
    other.remove();
    element.remove();
    const second = await next();
    expect((second.querySelector(".swd-more")!.getAttribute("aria-expanded") !== "true")).toBe(false);
    expect(document.activeElement).toBe([...document.querySelectorAll<HTMLElement>(".swd-group-row")].find((row) => row.dataset.group === 'value:"Todo"')!.querySelector(".swd-group-eye"));
    // Closed by the user: the place after it opens nothing
    document.querySelector(".swd-menu [role=menu]")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    // A filter typed (shown, nothing written while it is typed in), the block drawn anew meanwhile (a write of another
    // part of it): the next place has it all, the panel open, the focus and the caret in the field, shown as typed, and
    // keeps it once the field is left; the place before writes nothing
    second.querySelector<HTMLButtonElement>(".swd-filter-button")!.click();
    // (Its panel shown once drawn)
    await drawnUntil(() => !second.querySelector<HTMLElement>(".swd-filter")!.hidden);
    const field = second.querySelector<HTMLInputElement>('.swd-filter input[data-key="name"]')!;
    field.focus();
    field.value = "Fi";
    field.setSelectionRange(1, 1);
    field.dispatchEvent(new Event("input", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(viewState.get("table.filter")).toBeUndefined();
    second.remove();
    const third = await next();
    expect((third.querySelector(".swd-more")!.getAttribute("aria-expanded") !== "true")).toBe(true);
    expect(third.querySelector<HTMLElement>(".swd-filter")!.hidden).toBe(false);
    const typed = third.querySelector<HTMLInputElement>('.swd-filter input[data-key="name"]')!;
    expect([typed.value, document.activeElement === typed, typed.selectionStart]).toEqual(["Fi", true, 1]);
    expect(viewState.get("table.filter")).toBeUndefined();
    typed.blur();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(viewState.get("table.filter")).toEqual({ name: "Fi" });
    expect(typed.value).toBe("Fi");
    third.remove();
  });

  it("closes ⋯ by Esc, from a submenu too, the focus back on ⋯; a view's menu giving no groups said as it opens, the others shown", async () => {
    const table = listView("table");
    const broken: ViewDefinition = { ...table.view, menu: () => "nothing" as never };
    const { place, element, told } = setup([broken]);
    document.body.append(element);
    await place.render();
    expect(told).toEqual([]);
    const more = element.querySelector<HTMLButtonElement>(".swd-more")!;
    more.click();
    expect(told.at(-1)).toContain("its menu gave no list of groups");
    await drawnUntil(() => expect(menuShown().map(([label]) => label)).toEqual(["Visible properties: All shown", "Group: None", "Color by: None"]));
    await choose("Group");
    await choose("Group by");
    document.querySelector(".swd-menu [role=menu]")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await drawnUntil(() => element.querySelector(".swd-more")!.getAttribute("aria-expanded") !== "true");
    expect(document.activeElement).toBe(more);
    element.remove();
  });

  it("draws a view setting its filter or sort as it draws once: the same again writes nothing", async () => {
    let renders = 0;
    const view: ViewDefinition = {
      name: "seeding",
      label: "Seeding",
      icon: "x",
      component: ({ host }) => {
        renders++;
        if (renders > 20) return null;
        void host.setFilter("status", "Todo");
        void host.setSort([{ key: "name", direction: "asc" }]);
        return null;
      },
    };
    const { place, viewState } = setup([view]);
    await place.render();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(renders).toBeLessThan(5);
    const writes = viewState.writes;
    await place.render();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(viewState.writes).toBe(writes);
  });

  it("lets a view gone read the data it had, whatever the place shows now", async () => {
    const table = listView("table");
    const { place, store } = setup([table.view]);
    await place.render();
    const old = table.seen.host!;
    store.database = async () => undefined;
    await place.render();
    expect(old.items.peek().map((one) => one.name)).toEqual(["Fix login", "Write docs"]);
    expect(old.total.peek()).toBe(2);
  });
});
describe("the view registry", () => {
  it("puts a view defined of a built-in name in its place, refusing what cannot be a view and saying why", () => {
    const registry = new ViewRegistry([listView("table").view, listView("list").view]);
    const mine = { ...listView("table").view, label: "Mine" };
    const nameless = { name: "x", component: () => null } as unknown as ViewDefinition;
    const dotted = { ...listView("dots").view, settings: [{ key: "a.b", label: "A", control: "switch" as const, default: false }] };
    const problems = registry.define([listView("Bad Name").view, nameless, dotted, mine, listView("board").view, listView("board").view]);
    expect(problems).toHaveLength(4);
    expect(registry.all().map((one) => one.label)).toEqual(["Mine", "LIST", "BOARD"]);
  });
});
describe("a place's state", () => {
  /** A view's state as kept in its block: each key written and its value */
  const kept = (state: MemoryViewState) => Object.fromEntries(state.keys().map((key) => [key, state.get(key)]));
  /** The groups drawn: each its label, its count and the items its view lists (none where folded) */
  const sectionsOf = (element: HTMLElement) => [...element.querySelectorAll(".swd-group")].map((one) => [one.querySelector(".swd-group-label")!.textContent, one.querySelector(".swd-group-count")!.textContent, [...one.querySelectorAll("li")].map((li) => li.textContent)]);

  it("keeps Group by and its groups' order, hiding and folding in the view's state, each written once; the groups drawn as arranged, each head counting its items", async () => {
    const table = listView("table");
    const { place, element, viewState, store } = setup([table.view]);
    document.body.append(element);
    await place.render();
    const host = table.seen.host!;
    await host.setGroup("status");
    expect(kept(viewState)).toEqual({ "table.groupBy": "status" });
    await drawnUntil(() => expect(sectionsOf(element)).toEqual([["Todo", "1", ["Fix login"]], ["Done", "1", ["Write docs"]]]));
    // Ordered: kept, drawn so; the same again writes nothing
    const grouped = table.seen.host!;
    await grouped.setGroupArrangement({ order: ['value:"Done"', 'value:"Todo"'] });
    expect(viewState.get("table.groupOrder")).toEqual(['value:"Done"', 'value:"Todo"']);
    await drawnUntil(() => expect(sectionsOf(element).map((one) => one[0])).toEqual(["Done", "Todo"]));
    const writes = viewState.writes;
    await grouped.setGroupArrangement({ order: ['value:"Done"', 'value:"Todo"'] });
    expect(viewState.writes).toBe(writes);
    // A group hidden: left out
    await grouped.setGroupArrangement({ hidden: ['value:"Todo"'] });
    expect([viewState.get("table.groupHidden"), grouped.listing.peek().groupArrangement]).toEqual([['value:"Todo"'], { order: ['value:"Done"', 'value:"Todo"'], hidden: ['value:"Todo"'], hideEmpty: false }]);
    await drawnUntil(() => expect(sectionsOf(element)).toEqual([["Done", "1", ["Write docs"]]]));
    await grouped.setGroupArrangement({ hidden: [] });
    // Its items counted as they change: one more in Done, its head saying 2
    const [first] = (await store.items("tasks")).value;
    store.changeOutside("tasks", first!.key, { values: { status: "Done" } });
    await place.refresh();
    await drawnUntil(() => expect(sectionsOf(element).find((one) => one[0] === "Done")).toEqual(["Done", "2", ["Fix login", "Write docs"]]));
    // Empty groups hidden: Todo, empty now, left out; folded: kept, its head alone, its count still
    await grouped.setGroupArrangement({ hideEmpty: true });
    expect(viewState.get("table.groupHideEmpty")).toBe(true);
    await drawnUntil(() => expect(sectionsOf(element).map((one) => one[0])).toEqual(["Done"]));
    await grouped.setGroupArrangement({ hideEmpty: false });
    await drawnUntil(() => expect(sectionsOf(element).map((one) => one[0])).toEqual(["Done", "Todo"]));
    element.querySelector<HTMLButtonElement>('.swd-group-head[data-group="value:\\"Done\\""]')!.click();
    await vi.waitFor(() => expect(viewState.get("table.folded")).toEqual(['value:"Done"']), { timeout: 5_000 });
    await drawnUntil(() => expect(sectionsOf(element)).toEqual([["Done", "2", []], ["Todo", "0", []]]));
    expect(element.querySelector('.swd-group-head[data-group="value:\\"Done\\""]')!.getAttribute("aria-expanded")).toBe("false");
    // Group by another (none here): the order and hiding of the groups before let go, empty groups' hiding kept
    await grouped.setGroupArrangement({ hideEmpty: true });
    await table.seen.host!.setGroup(undefined);
    expect(kept(viewState)).toEqual({ "table.groupHideEmpty": true, "table.folded": ['value:"Done"'] });
    await drawnUntil(() => expect(element.querySelectorAll(".swd-group")).toHaveLength(0));
    place.destroy();
    element.remove();
  });

  it("keeps the properties a view hides, or those it shows where it hides them by default, and what it colors by; the same again writes nothing", async () => {
    const table = listView("table");
    const calendar = listView("calendar");
    const { place, viewState } = setup([table.view, { ...calendar.view, properties: { hiddenByDefault: true } }]);
    await place.render();
    const host = table.seen.host!;
    expect([host.look.peek().hiddenProperties, host.look.peek().shownProperties.map((one) => one.key)]).toEqual([[], ["status"]]);
    await host.setHiddenProperties(["status", "status"]);
    expect([viewState.get("table.hiddenProperties"), host.look.peek().hiddenProperties, host.look.peek().shownProperties]).toEqual([["status"], ["status"], []]);
    const writes = viewState.writes;
    await host.setHiddenProperties(["status"]);
    expect(viewState.writes).toBe(writes);
    // Color by: kept, the place drawn whole (its head says what the colors are of)
    const renders = table.seen.renders;
    await host.setColorBy("status");
    expect([viewState.get("table.colorBy"), host.look.peek().colorBy, table.seen.renders]).toEqual(["status", "status", renders + 1]);
    await table.seen.host!.setColorBy(undefined);
    expect(viewState.get("table.colorBy")).toBeUndefined();
    // A view hiding its properties by default: none shown, those shown kept
    await viewState.set({ [VIEW_KEY]: "calendar" });
    await place.render();
    const other = calendar.seen.host!;
    expect([other.look.peek().hiddenProperties, other.look.peek().shownProperties]).toEqual([["status"], []]);
    await other.setHiddenProperties([]);
    expect([viewState.get("calendar.shownProperties"), viewState.get("calendar.hiddenProperties"), other.look.peek().hiddenProperties]).toEqual([["status"], undefined, []]);
  });

  it("works ⋯'s Visible properties and Color by on the drawing's own host: a property hidden by its eye written and drawn; after the block is drawn anew, the menu and the list show the new drawing's state, not the first's, and write from it", async () => {
    const table = listView("table");
    const { place, element, viewState } = setup([table.view]);
    document.body.append(element);
    try {
      await place.render();
      element.querySelector<HTMLButtonElement>(".swd-more")!.click();
      await choose("Visible properties");
      const eye = await drawnUntil(() => document.querySelector<HTMLButtonElement>('.swd-shown-row[data-property="status"] .swd-shown-eye'));
      eye.click();
      await vi.waitFor(() => expect(viewState.get("table.hiddenProperties")).toEqual(["status"]), { timeout: 5_000 });
      await vi.waitFor(() => expect(document.querySelector('.swd-shown-row[data-property="status"]')!.classList.contains("swd-shown-off")).toBe(true), { timeout: 5_000 });
      // The block written elsewhere and drawn anew: the first drawing's host stays as it was (status hidden, no color),
      // so tools reading it rather than the drawing now would show and write the wrong state
      document.querySelector(".swd-menu [role=menu]")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
      await drawnUntil(() => !document.querySelector(".swd-menu [role=menu]"));
      const first = table.seen.host!;
      const renders = table.seen.renders;
      await viewState.set({ "table.hiddenProperties": [], "table.colorBy": "status" });
      await place.render();
      expect(table.seen.renders).toBe(renders + 1);
      expect(table.seen.host).not.toBe(first);
      expect([first.look.peek().hiddenProperties, first.look.peek().colorBy]).toEqual([["status"], undefined]);
      element.querySelector<HTMLButtonElement>(".swd-more")!.click();
      await drawnUntil(() => expect(menuShown()).toContainEqual(["Color by: Status", null]));
      await choose("Visible properties");
      const shown = await drawnUntil(() => document.querySelector<HTMLElement>('.swd-shown-row[data-property="status"]'));
      expect(shown.classList.contains("swd-shown-off")).toBe(false);
      shown.querySelector<HTMLButtonElement>(".swd-shown-eye")!.click();
      await vi.waitFor(() => expect(viewState.get("table.hiddenProperties")).toEqual(["status"]), { timeout: 5_000 });
      document.querySelector(".swd-menu [role=menu]")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
      await drawnUntil(() => !document.querySelector(".swd-menu [role=menu]"));
      element.querySelector<HTMLButtonElement>(".swd-more")!.click();
      await choose("Color by");
      await choose("None");
      await vi.waitFor(() => expect(viewState.get("table.colorBy")).toBeUndefined(), { timeout: 5_000 });
    } finally {
      element.remove();
    }
  });

  it("shows the view's state on its tools: the conditions kept counted, the sort's property and direction, how many items show of all; the filter's panel opened by its button, kept on what it has open", async () => {
    const table = listView("table");
    const { place, element } = setup([table.view]);
    const tools = () => {
      const filter = element.querySelector<HTMLButtonElement>(".swd-filter-button")!;
      const sort = element.querySelector<HTMLButtonElement>(".swd-sort-button")!;
      return { filter: filter.getAttribute("aria-label"), sort: sort.getAttribute("aria-label"), count: element.querySelector(".swd-place-count")!.textContent };
    };
    await place.render();
    expect(tools()).toEqual({ filter: "Filter", sort: "Sort (now in the order by hand)", count: "2" });
    const host = table.seen.host!;
    await host.setFilter("status", "Done");
    await host.setSort([{ key: "name", direction: "desc" }]);
    await drawnUntil(() => expect(tools()).toEqual({ filter: "Filter (1)", sort: "Sorted by Name, descending", count: "1 of 2" }));
    expect(element.querySelector<HTMLInputElement>('.swd-filter input[data-key="status"]')!.value).toBe("Done");
    // The panel: opened and closed by its button
    const panel = () => element.querySelector<HTMLElement>(".swd-filter")!;
    expect(panel().hidden).toBe(true);
    element.querySelector<HTMLButtonElement>(".swd-filter-button")!.click();
    await drawnUntil(() => expect([panel().hidden, element.querySelector(".swd-filter-button")!.getAttribute("aria-expanded")]).toEqual([false, "true"]));
    element.querySelector<HTMLButtonElement>(".swd-filter-button")!.click();
    await drawnUntil(() => expect(panel().hidden).toBe(true));
  });
});
