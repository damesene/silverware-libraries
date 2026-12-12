// @vitest-environment jsdom
// A view drawn as a component by its place (docs/archive/silverware-database-views-preact.md, *Built-in views and the place*,
// *What a view keeps*, *Loading, failure and errors*): its state kept through what changes its data, a failure shown in
// its frame and cleared by the next change of its sources, its menu given the documented builder alone.
import { afterEach, describe, expect, it, vi } from "vitest";
import { h } from "preact";
import { useState } from "preact/hooks";
import { drawnUntil } from "../../../shared/testing/drawn.ts";
import { TypeRegistry } from "../domain/types/registry.ts";
import type { Database } from "../model/database.ts";
import { MemoryStore } from "../store/memory.ts";
import { MemoryViewState } from "../store/viewstate.ts";
import { DatabaseCore } from "./core.ts";
import { DatabasePlace } from "./place.ts";
import type { ViewDefinition, ViewHost, ViewMenuBuilder } from "./view.ts";
import { ViewRegistry } from "./views.ts";

const TASKS: Database = {
  id: "tasks",
  name: "Tasks",
  properties: [{ key: "status", label: "Status", type: "select", params: { options: ["Todo", "Done"] }, readonly: false }],
};
const TODO = `value:${JSON.stringify("Todo")}`;

const places: DatabasePlace[] = [];
afterEach(() => {
  for (const place of places.splice(0)) place.destroy();
  document.body.replaceChildren();
});

function setup(views: readonly ViewDefinition[], state: Record<string, unknown> = {}, count = 2) {
  const names = ["Fix login", "Write docs", "Plan", "Ship"];
  const store = new MemoryStore([{ database: TASKS, items: Array.from({ length: count }, (_, at) => ({ name: names[at] ?? `Item ${at}`, values: { status: at % 2 ? "Done" : "Todo" }, rank: `a${String.fromCharCode(97 + at)}` })) }]);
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
    store,
    core,
    types,
    views: new ViewRegistry(views),
    settings: { get: (path, fallback) => (path === "silverware.database.pageSize" ? 10 : fallback) },
    ui: { notify: (message) => void told.push(message) },
  });
  places.push(place);
  const raw = async () => (await store.items("tasks")).value;
  return { core, place, viewState, told, raw, element };
}

/** A view listing its items' names, a counter of its own state beside them, keeping its host */
function counting(name = "list", options: Partial<ViewDefinition> = {}) {
  const seen = { host: undefined as ViewHost | undefined, bump: () => {} };
  function List({ host }: { readonly host: ViewHost }) {
    seen.host = host;
    const [count, setCount] = useState(0);
    seen.bump = () => setCount((now) => now + 1);
    return h("div", null, h("output", null, String(count)), h("ul", null, host.limit.shown(host.items.value).map((item) => h("li", { key: item.key, ...host.itemProps(item) }, item.name))));
  }
  const view: ViewDefinition = { name, label: name.toUpperCase(), icon: "•", component: List, ...options };
  return { view, seen };
}

const listed = (element: HTMLElement) => [...element.querySelectorAll("li")].map((one) => one.textContent);
const counter = (element: HTMLElement) => element.querySelector("output")?.textContent;

describe("a view drawn as a component", () => {
  it("keeps its state through ten data changes, an item's write, a condition typed and Load more", async () => {
    const { view, seen } = counting();
    const { place, core, raw, element } = setup([view], {}, 12);
    await place.render();
    seen.bump();
    await drawnUntil(() => expect(counter(element)).toBe("1"));
    for (let at = 0; at < 10; at++) {
      await core.update("tasks", (await raw())[0]!, "status", at % 2 ? "Todo" : "Done");
      await place.refresh();
    }
    await seen.host!.update(seen.host!.items.peek()[1]!, "status", "Todo");
    // (Load more: its two items more drawn)
    seen.host!.limit.more(seen.host!.items.peek())!.more();
    await drawnUntil(() => expect(listed(element)).toHaveLength(12));
    element.querySelector<HTMLButtonElement>(".swd-filter-button")!.click();
    const field = await drawnUntil(() => element.querySelector<HTMLInputElement>('.swd-filter input[data-key="status"]')!);
    field.focus();
    field.value = "Done";
    field.dispatchEvent(new Event("input", { bubbles: true }));
    await drawnUntil(() => expect(listed(element).length).toBeLessThan(12));
    expect(counter(element)).toBe("1");
  });

  it("is drawn once per group where the place groups it, a group folded and opened by its head", async () => {
    const { view } = counting("list", { groupBy: {} });
    const { place, element, viewState } = setup([view], { "list.groupBy": "status" }, 4);
    await place.render();
    await drawnUntil(() => expect(element.querySelectorAll("section.swd-group")).toHaveLength(2));
    expect(listed(element)).toEqual(["Fix login", "Plan", "Write docs", "Ship"]);
    const head = element.querySelector<HTMLButtonElement>(`.swd-group-head[data-group='${TODO}']`)!;
    head.click();
    await drawnUntil(() => expect(viewState.get("list.folded")).toEqual([TODO]));
    await drawnUntil(() => expect(listed(element)).toEqual(["Write docs", "Ship"]));
    element.querySelector<HTMLButtonElement>(`.swd-group-head[data-group='${TODO}']`)!.click();
    await drawnUntil(() => expect(listed(element)).toEqual(["Fix login", "Plan", "Write docs", "Ship"]));
    expect(viewState.get("list.folded")).toBeUndefined();
  });

  it("shows a view throwing on its first drawing in its body, the bar and the menu still working", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken: ViewDefinition = {
      name: "broken",
      label: "Broken",
      icon: "•",
      component: () => {
        throw new Error("no way");
      },
    };
    const { place, element } = setup([broken, counting("list").view]);
    await place.render();
    await drawnUntil(() => expect(element.querySelector(".swd-place-body .swd-place-note")?.textContent).toBe('The view "Broken" failed: no way'));
    expect(error).toHaveBeenCalled();
    element.querySelector<HTMLButtonElement>(".swd-more")!.click();
    await drawnUntil(() => expect(document.querySelector(".swd-menu")).not.toBeNull());
    error.mockRestore();
  });

  it("shows a view throwing in one group there, the other groups drawn", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    function Picky({ host }: { readonly host: ViewHost }) {
      const items = host.items.value;
      if (items.some((item) => item.values.status === "Done")) throw new Error("not done");
      return h("ul", null, items.map((item) => h("li", { key: item.key }, item.name)));
    }
    const { place, element } = setup([{ name: "picky", label: "Picky", icon: "•", groupBy: {}, component: Picky }], { "picky.groupBy": "status" }, 4);
    await place.render();
    await drawnUntil(() => expect(element.querySelectorAll(".swd-group-body .swd-place-note")).toHaveLength(1));
    expect(listed(element)).toEqual(["Fix login", "Plan"]);
    error.mockRestore();
  });

  it("draws a view again once it no longer throws, by the next data or a condition typed, never again on the same sources", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    let drawings = 0;
    let failing = true;
    function Fragile({ host }: { readonly host: ViewHost }) {
      drawings++;
      const items = host.items.value;
      if (failing) throw new Error("not yet");
      return h("ul", null, items.map((item) => h("li", { key: item.key }, item.name)));
    }
    const { place, element, core, raw } = setup([{ name: "fragile", label: "Fragile", icon: "•", component: Fragile }]);
    await place.render();
    await drawnUntil(() => expect(element.querySelector(".swd-place-note")?.textContent).toBe('The view "Fragile" failed: not yet'));
    const counted = drawings;
    // (Preact's queue gone through as `drawnUntil` goes through it: a boundary clearing its failure on the same
    // sources would have drawn the view again by then)
    for (let turn = 0; turn < 100; turn++) await Promise.resolve();
    expect(drawings).toBe(counted);
    // (The next data: drawn again, failing again, then drawn once it no longer throws)
    await core.update("tasks", (await raw())[0]!, "status", "Done");
    await place.refresh();
    await drawnUntil(() => expect(drawings).toBeGreaterThan(counted));
    failing = false;
    element.querySelector<HTMLButtonElement>(".swd-filter-button")!.click();
    const field = await drawnUntil(() => element.querySelector<HTMLInputElement>('.swd-filter input[data-key="status"]')!);
    field.focus();
    field.value = "Done";
    field.dispatchEvent(new Event("input", { bubbles: true }));
    await drawnUntil(() => expect(listed(element)).toEqual(["Fix login", "Write docs"]));
    expect(element.querySelector(".swd-place-body .swd-place-note")).toBeNull();
    error.mockRestore();
  });

  it("names a part throwing inside a view as the view's", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const Part = () => {
      throw new Error("inner");
    };
    const { place, element } = setup([{ name: "outer", label: "Outer", icon: "•", component: () => h("div", null, h(Part, null)) }]);
    await place.render();
    await drawnUntil(() => expect(element.querySelector(".swd-place-note")?.textContent).toBe('The view "Outer" failed: inner'));
    error.mockRestore();
  });

  it("opens the menu without the entries of a view's menu that throws, the user told", async () => {
    const { view } = counting("list", {
      menu: () => {
        throw new Error("oops");
      },
    });
    const { place, element, told } = setup([view]);
    await place.render();
    element.querySelector<HTMLButtonElement>(".swd-more")!.click();
    await drawnUntil(() => expect(document.querySelector(".swd-menu")).not.toBeNull());
    expect(told).toContain('The view "LIST"\'s menu failed: oops');
  });

  it("gives a view's menu the documented builder alone, an item's other fields dropped", async () => {
    let given: ViewMenuBuilder | undefined;
    const { view } = counting("list", {
      menu: (_host, menu) => {
        given = menu;
        return [menu.slot.view([menu.item({ label: "Mine", run: () => {}, detail: "x" } as never)])];
      },
    });
    const { place, element } = setup([view]);
    await place.render();
    element.querySelector<HTMLButtonElement>(".swd-more")!.click();
    await drawnUntil(() => expect([...document.querySelectorAll(".swd-menu .swd-label")].map((one) => one.textContent)).toContain("Mine"));
    expect(Object.keys(given!).sort()).toEqual(["item", "separator", "slot", "submenu"]);
    expect(Object.keys(given!.slot).sort()).toEqual(["custom", "view"]);
    const item = [...document.querySelectorAll<HTMLElement>(".swd-menu .swd-menu-item")].find((one) => one.textContent?.includes("Mine"))!;
    expect(item.textContent).not.toContain("x");
  });

  it("draws nothing after the place is let go", async () => {
    const { view, seen } = counting();
    const { place, element } = setup([view]);
    await place.render();
    const host = seen.host!;
    place.destroy();
    const still = element.innerHTML;
    await host.update(host.items.peek()[0]!, "status", "Done");
    // (Microtasks gone through as `drawnUntil` goes through them: what the write would have drawn, drawn by then)
    for (let turn = 0; turn < 100; turn++) await Promise.resolve();
    expect(element.innerHTML).toBe(still);
  });
});
