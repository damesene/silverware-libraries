// @vitest-environment jsdom
// A drawing's host (docs/archive/silverware-database-views-preact.md, *The new contract*, *Signals*, *Items*): its signals take
// a new value only where what they give changed, an ended drawing's are frozen, its writes resolve once its signals show
// them, a group's host is one object for the drawing's life.
import { afterEach, describe, expect, it } from "vitest";
import { effect } from "@preact/signals";
import { TypeRegistry } from "../domain/types/registry.ts";
import type { Database, Item, Property } from "../model/database.ts";
import { calculatingStore } from "./calculating.ts";
import { MemoryStore } from "../store/memory.ts";
import { MemoryViewState } from "../store/viewstate.ts";
import { DatabaseCore, isRefused } from "./core.ts";
import { DatabasePlace, VIEW_KEY } from "./place.ts";
import { type PlaceHost, placeHostOf } from "./placehost.ts";
import { STATE_KEYS } from "./statekeys.ts";
import { hostTools } from "../views/hosttools.ts";
import type { ViewDefinition, ViewHost } from "./view.ts";
import { ViewRegistry } from "./views.ts";

const TASKS: Database = {
  id: "tasks",
  name: "Tasks",
  properties: [
    { key: "status", label: "Status", type: "select", params: { options: ["Todo", "Done"] }, readonly: false },
    { key: "note", label: "Note", type: "text", params: {}, readonly: false },
  ],
};

/** A view keeping the hosts it was given, drawing nothing; its groups its own where `draws` */
function probe(name: string, draws = false) {
  const hosts: ViewHost[] = [];
  const view: ViewDefinition = {
    name,
    label: name,
    icon: "•",
    ...(draws ? { groupBy: { draws: true } } : {}),
    component: ({ host }) => {
      if (hosts.at(-1) !== host) hosts.push(host);
      return null;
    },
  };
  return { view, made: (): PlaceHost => placeHostOf(hosts.at(-1)!)! };
}

const places: DatabasePlace[] = [];
afterEach(() => {
  for (const place of places.splice(0)) place.destroy();
});

function setup(views: readonly ViewDefinition[], state: Record<string, unknown> = {}, count = 2, more: readonly Property[] = []) {
  const names = ["Fix login", "Write docs", "Plan", "Ship", "Test"];
  const store = new MemoryStore([{ database: { ...TASKS, properties: [...TASKS.properties, ...more] }, items: Array.from({ length: count }, (_, at) => ({ name: names[at] ?? `Item ${at}`, values: { status: at % 2 ? "Done" : "Todo" }, rank: `a${at}` })) }]);
  const types = new TypeRegistry();
  const told: string[] = [];
  const core = new DatabaseCore(store, types, { notify: (message) => void told.push(message), ask: () => true });
  const element = document.createElement("div");
  document.body.append(element);
  const viewState = new MemoryViewState(state);
  const place = new DatabasePlace({
    element,
    database: "tasks",
    state: viewState,
    store: calculatingStore(store, types),
    core,
    types,
    views: new ViewRegistry(views),
    settings: { get: (path, fallback) => (path === "silverware.database.pageSize" ? 10 : fallback) },
    ui: { notify: (message) => void told.push(message) },
  });
  places.push(place);
  const raw = async () => (await store.items("tasks")).value;
  return { store, core, place, viewState, told, raw, element };
}

// Groups' keys, as grouping.ts makes them
const TODO = `value:${JSON.stringify("Todo")}`;
const DONE = `value:${JSON.stringify("Done")}`;

const names = (host: ViewHost) => host.items.value.map((item) => item.name);

describe("a drawing's host", () => {
  it("gives the data as signals, a new value as the data change and the same one while the revisions are the same", async () => {
    const { view, made } = probe("list");
    const { place, core, raw } = setup([view]);
    await place.render();
    const { host } = made();
    const [database, items] = [host.database.value, host.items.value];
    expect(names(host)).toEqual(["Fix login", "Write docs"]);
    expect(host.total.value).toBe(2);
    await place.refresh();
    expect([host.database.value, host.items.value]).toEqual([database, items]);
    expect(host.database.value).toBe(database);
    expect(host.items.value).toBe(items);
    await core.update("tasks", (await raw())[0]!, "note", "Later");
    await place.refresh();
    expect(host.items.value).not.toBe(items);
    expect(host.items.value[0]!.values.note).toBe("Later");
  });

  it("changes items on an item's write, leaving database, look, listing, meta and grouping as they were", async () => {
    const { view, made } = probe("board", true);
    const { place } = setup([view], { "board.groupBy": "status", "board.mine": 1 });
    await place.render();
    const { host } = made();
    const before = { database: host.database.value, look: host.look.value, listing: host.listing.value, meta: host.meta.value, grouping: host.grouping.value, items: host.items.value };
    // (A note: no group changes)
    await host.update(host.items.value[0]!, "note", "Later");
    expect(host.items.value).not.toBe(before.items);
    expect(host.database.value).toBe(before.database);
    expect(host.look.value).toBe(before.look);
    expect(host.listing.value).toBe(before.listing);
    expect(host.meta.value).toBe(before.meta);
    // (The group of the item changed holds a new object: its groups given anew, their keys the same)
    expect(host.grouping.value!.groups.map((group) => group.key)).toEqual(before.grouping!.groups.map((group) => group.key));
    // (A write of nothing a group reads leaves the grouping the same object)
    const grouping = host.grouping.value;
    await host.setMeta({ mine: 2 });
    expect(host.grouping.value).toBe(grouping);
  });

  it("keeps an item unchanged across a read where another changed the same object, a changed one a new object", async () => {
    const { view, made } = probe("list");
    const { place } = setup([view]);
    await place.render();
    const { host } = made();
    const [first, second] = host.items.value;
    await host.update(first!, "note", "Later");
    const [firstNow, secondNow] = host.items.value;
    expect(secondNow).toBe(second);
    expect(firstNow).not.toBe(first);
  });

  it("changes items and listing by a condition typed, nothing written", async () => {
    const { view, made } = probe("list");
    const { place, element, viewState } = setup([view]);
    await place.render();
    const { host } = made();
    const listing = host.listing.value;
    element.querySelector<HTMLButtonElement>(".swd-filter-button")!.click();
    const field = await waitFor(() => element.querySelector<HTMLInputElement>('.swd-filter input[data-key="status"]'));
    field.focus();
    field.value = "Done";
    field.dispatchEvent(new Event("input", { bubbles: true }));
    // (In the place's turn: not at the key itself)
    await waitFor(() => names(host).length === 1);
    expect(names(host)).toEqual(["Write docs"]);
    expect(host.listing.value).not.toBe(listing);
    expect(host.listing.value.filter).toEqual({ status: "Done" });
    expect(viewState.get("list.filter")).toBeUndefined();
  });

  it("is frozen once its drawing ended: neither a change of the data nor a condition typed changes its signals", async () => {
    const [one, other] = [probe("list"), probe("other")];
    const { place, core, raw, viewState } = setup([one.view, other.view]);
    await place.render();
    const { host } = one.made();
    const [items, listing] = [host.items.value, host.listing.value];
    expect(host.meta.value).toEqual({});
    let computed = 0;
    const stop = effect(() => {
      computed++;
      void host.items.value;
      void host.listing.value;
    });
    await viewState.set({ [VIEW_KEY]: "other" });
    await place.render();
    await core.update("tasks", (await raw())[0]!, "note", "Later");
    await place.refresh();
    expect(host.items.value).toBe(items);
    expect(host.listing.value).toBe(listing);
    expect(computed).toBe(1);
    stop();
    // (Its writes still go through: its own meta written)
    expect(isRefused(await host.setMeta({ scale: "weeks" }))).toBe(false);
    expect(viewState.get("list.scale")).toBe("weeks");
    expect(host.meta.value).toEqual({});
  });

  it("resolves a write once its signals show it, a refused one with isRefused and its signals unchanged", async () => {
    const { view, made } = probe("list");
    const { place, told } = setup([view]);
    await place.render();
    const { host } = made();
    const result = await host.update(host.items.value[0]!, "note", "Later");
    expect(isRefused(result)).toBe(false);
    expect(host.items.value[0]!.values.note).toBe("Later");
    const items = host.items.value;
    const refused = await host.rename(items[0]!, "Write docs");
    expect(isRefused(refused)).toBe(true);
    expect(host.items.value).toBe(items);
    expect(told.length).toBeGreaterThan(0);
  });

  it("writes its own meta with setMeta (folded among it), and refuses the place's keys, a call mixing them writing none", async () => {
    const { view, made } = probe("list");
    const { place, viewState, told } = setup([view]);
    await place.render();
    const { host } = made();
    expect(isRefused(await host.setMeta({ folded: ["Todo"], scale: "weeks" }))).toBe(false);
    expect(viewState.get("list.folded")).toEqual(["Todo"]);
    expect(host.meta.value).toEqual({ folded: ["Todo"], scale: "weeks" });
    const meta = host.meta.value;
    for (const key of Object.values(STATE_KEYS)) {
      told.length = 0;
      const result = await host.setMeta({ [key]: "x" });
      expect(isRefused(result), key).toBe(true);
      expect(viewState.get(`list.${key}`), key).toBeUndefined();
      expect(told[0], key).toMatch(new RegExp(`^the view "list" cannot write "${key}" with setMeta: use set`));
    }
    expect(told[0]).toBe('the view "list" cannot write "shownProperties" with setMeta: use setHiddenProperties');
    expect(isRefused(await host.setMeta({ scale: "days", filter: { status: "Done" } }))).toBe(true);
    expect(viewState.get("list.scale")).toBe("weeks");
    expect(viewState.get("list.filter")).toBeUndefined();
    expect(host.meta.value).toBe(meta);
  });

  it("names the setter of each of the place's keys", async () => {
    const { view, made } = probe("list");
    const { place, told } = setup([view]);
    await place.render();
    const { host } = made();
    const said = async (key: string) => {
      told.length = 0;
      await host.setMeta({ [key]: 1 });
      return told[0]!.split("use ")[1];
    };
    expect(await said("filter")).toBe("setFilter");
    expect(await said("groupHidden")).toBe("setGroupArrangement");
    expect(await said("hiddenProperties")).toBe("setHiddenProperties");
    expect(await said("colorBy")).toBe("setColorBy");
  });

  it("gives an item's attributes, a view's own class, className and style joined both ways round", async () => {
    const { view, made } = probe("list");
    const { place } = setup([view], { "list.colorBy": "status" });
    await place.render();
    const { host } = made();
    const item = host.items.value[0]!;
    const plain = host.itemProps(item);
    expect(plain["data-item"]).toBe(item.key);
    expect(plain["data-swd-item-color"]).toBeDefined();
    expect(host.itemProps(item, { class: "a", className: "b" }).class).toBe("a b");
    expect(host.itemProps(item, { className: "b" }).class).toBe("b");
    expect(host.itemProps(item, { group: "Todo" })["data-in-group"]).toBe("Todo");
    expect(host.itemProps(item, { group: "Todo" }).group).toBeUndefined();
    const own: Item = { ...item, look: { color: "#336699" } };
    expect(host.itemProps(own, { style: "color: red" }).style).toBe("--swd-item: rgb(51, 102, 153); color: red");
    expect(host.itemProps(own, { style: { color: "red" } }).style).toEqual({ "--swd-item": "rgb(51, 102, 153)", color: "red" });
    expect(host.itemProps(item, { style: { color: "red" } }).style).toEqual({ color: "red" });
  });

  it("draws more as Load more is pressed (limit.shown read in an effect), and a press of an ended drawing does nothing", async () => {
    const [one, other] = [probe("list"), probe("other")];
    const { place, viewState } = setup([one.view, other.view], {}, 25);
    await place.render();
    const { host } = one.made();
    let shown = 0;
    const stop = effect(() => void (shown = host.limit.shown(host.items.value).length));
    expect(shown).toBe(10);
    const more = host.limit.more(host.items.value)!;
    expect([more.shown, more.total, more.next]).toEqual([10, 25, 10]);
    more.more();
    expect(shown).toBe(20);
    const again = host.limit.more(host.items.value)!;
    await viewState.set({ [VIEW_KEY]: "other" });
    await place.render();
    again.more();
    expect(shown).toBe(20);
    stop();
    // (Nor the kept state moved: the view picked again shows as many as before the press of the ended drawing)
    await viewState.set({ [VIEW_KEY]: "list" });
    await place.render();
    const back = one.made().host;
    expect(back.limit.shown(back.items.value)).toHaveLength(20);
    expect(back.limit.more(back.items.value)!.shown).toBe(20);
  });

  it("gives a group's host, the same object across ten data changes, its group's items, total and create", async () => {
    const { view, made } = probe("board", true);
    const { place, core, raw } = setup([view], { "board.groupBy": "status" }, 4);
    await place.render();
    const drawing = made();
    const todo = drawing.groupHost(TODO);
    for (let at = 0; at < 10; at++) {
      await core.update("tasks", (await raw())[1]!, "note", `Note ${at}`);
      await place.refresh();
      expect(drawing.groupHost(TODO)).toBe(todo);
    }
    expect(names(todo)).toEqual(["Fix login", "Plan"]);
    expect(todo.total.value).toBe(2);
    expect(todo.grouping.value).toBeUndefined();
    await todo.create({ name: "New" });
    expect(names(todo)).toEqual(["Fix login", "Plan", "New"]);
  });

  it("leaves another group's items and total the same on a write in one group", async () => {
    const { view, made } = probe("board", true);
    const { place } = setup([view], { "board.groupBy": "status" }, 4);
    await place.render();
    const drawing = made();
    const [todo, done] = [drawing.groupHost(TODO), drawing.groupHost(DONE)];
    const [items, total] = [done.items.value, done.total.value];
    await todo.update(todo.items.value[0]!, "note", "Later");
    expect(todo.items.value[0]!.values.note).toBe("Later");
    expect(done.items.value).toBe(items);
    expect(done.total.value).toBe(total);
  });

  it("carries the kit's part in a spread of it, none in a host built by hand, and works with its functions taken off it", async () => {
    const { view, made } = probe("list");
    const { place, viewState } = setup([view]);
    await place.render();
    const { host } = made();
    expect(hostTools({ ...host })).toBe(hostTools(host));
    expect(hostTools(host)).toBeDefined();
    expect(hostTools({ items: host.items, database: host.database })).toBeUndefined();
    const { text, setMeta, type, setSort } = host;
    const item = host.items.value[0]!;
    expect(text(item, "name")).toBe("Fix login");
    expect(type(TASKS.properties[0]!).name).toBe("select");
    await setMeta({ mine: true });
    await setSort([{ key: "name", direction: "desc" }]);
    expect(viewState.get("list.mine")).toBe(true);
    expect(names(host)).toEqual(["Write docs", "Fix login"]);
  });

  it("gives a new database where a write changes its options by formula, the same object where one does not", async () => {
    const { view, made } = probe("list");
    const pick = { key: "pick", label: "Pick", type: "select", params: { optionsFormula: "=[name]" }, readonly: false };
    const { place } = setup([view], {}, 2, [pick]);
    await place.render();
    const { host } = made();
    const before = host.database.value;
    await host.update(host.items.value[0]!, "note", "Later");
    expect(host.database.value).toBe(before);
    await host.rename(host.items.value[0]!, "Plum");
    expect(host.database.value).not.toBe(before);
    expect(host.database.value.properties.find((one) => one.key === "pick")!.params.options).toEqual(["Plum", "Write docs"]);
  });
});

/** What `find` gives once it gives something (drawn by Preact a moment after) */
async function waitFor<T>(find: () => T | null | undefined): Promise<T> {
  for (let at = 0; at < 200; at++) {
    const found = find();
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  throw new Error("Not found");
}
