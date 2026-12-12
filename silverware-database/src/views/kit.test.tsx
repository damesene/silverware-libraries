// @vitest-environment jsdom
// What a view's module is given (views/kit.ts; docs/archive/silverware-database-views-preact.md, *the kit*): the built-in
// views' very parts under their public names, `memo` drawing a line again only where it changed (or a signal or state it
// read did), the 2.x helpers gone, the parts' fallback for a host built by hand, and the names the library page lists.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { h, render } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DatabaseCore } from "../core/core.ts";
import { DatabasePlace, VIEW_KEY } from "../core/place.ts";
import type { ViewDefinition, ViewHost } from "../core/view.ts";
import { ViewRegistry } from "../core/views.ts";
import { TypeRegistry } from "../domain/types/registry.ts";
import type { Item } from "../model/database.ts";
import { MemoryStore } from "../store/memory.ts";
import { MemoryViewState } from "../store/viewstate.ts";
import { memo } from "./drawn.ts";
import { hasEditor, NAME, toggle, ValueEditor } from "./editors.tsx";
import { applyItemProps, GONE_HELPERS, goneMessage, OWN_SCROLL, viewKit } from "./kit.ts";
import { isRefused } from "./refused.ts";
import { HOST_TOOLS } from "./hosttools.ts";
import { LoadMore } from "./more.tsx";
import { Field, fieldShown, Pill, shownValue, Value } from "./values.tsx";

const KIT = viewKit("9.8.7");
const PAGE = readFileSync(join(import.meta.dirname, "..", "..", "silverware-database.md"), "utf8");

const places: DatabasePlace[] = [];
afterEach(() => {
  for (const place of places.splice(0)) place.destroy();
  document.body.replaceChildren();
});

/** A place showing `view` over three tasks; the host its view was given */
async function shown(view: ViewDefinition) {
  const store = new MemoryStore([
    {
      database: { id: "tasks", name: "Tasks", properties: [{ key: "status", label: "Status", type: "select", params: { options: ["Todo", "Done"] }, readonly: false }] },
      items: ["Fix login", "Write docs", "Plan"].map((name, at) => ({ name, values: { status: "Todo" }, rank: `a${at}` })),
    },
  ]);
  const types = new TypeRegistry();
  const core = new DatabaseCore(store, types, { notify: () => {}, ask: () => true });
  const element = document.createElement("div");
  document.body.append(element);
  const place = new DatabasePlace({ element, database: "tasks", state: new MemoryViewState({ [VIEW_KEY]: view.name }), store, core, types, views: new ViewRegistry([view]), settings: { get: (_path, fallback) => fallback }, ui: { notify: () => {} } });
  places.push(place);
  await place.render();
  return { store, element, place };
}

describe("the kit", () => {
  it("gives the built-in views' very parts, Preact's members and the version", () => {
    expect([KIT.Value, KIT.Field, KIT.Pill, KIT.ValueEditor, KIT.LoadMore, KIT.memo]).toEqual([Value, Field, Pill, ValueEditor, LoadMore, memo]);
    expect([KIT.NAME, KIT.shownValue, KIT.toggle, KIT.fieldShown, KIT.hasEditor, KIT.isRefused, KIT.OWN_SCROLL, KIT.applyItemProps]).toEqual([NAME, shownValue, toggle, fieldShown, hasEditor, isRefused, OWN_SCROLL, applyItemProps]);
    expect([KIT.h, KIT.VERSION]).toEqual([h, "9.8.7"]);
  });

  it("throws the guide's message as a 2.x helper is read, a spread of it reading none", () => {
    for (const name of GONE_HELPERS) expect(() => (KIT as Record<string, unknown>)[name]).toThrow(goneMessage(name));
    expect(goneMessage("editValue")).toBe('HELPERS.editValue is gone in Silverware Database 3.0: see "Moving a view to 3.0" in its library page');
    const spread = { ...KIT };
    expect(GONE_HELPERS.some((name) => name in spread)).toBe(false);
  });

  it("lists in the library page every member it gives, the 2.x helpers among those gone", () => {
    const section = PAGE.slice(PAGE.indexOf("#### HELPERS"), PAGE.indexOf("#### Moving a view to 3.0"));
    for (const name of Object.keys(KIT)) expect(section, name).toMatch(new RegExp(`\`${name}[\`(]`));
    const guide = PAGE.slice(PAGE.indexOf("#### Moving a view to 3.0"));
    for (const name of GONE_HELPERS) expect(guide, name).toContain(name);
  });

  it("draws Value, Field and Pill called as plain functions outside a drawing (no hooks)", () => {
    const host = { type: () => new TypeRegistry().of("text", {}), text: () => "x", [HOST_TOOLS]: {} } as never;
    const item = { key: "a", name: "A", values: {} } as never;
    const property = { key: "note", label: "Note", type: "text", params: {}, readonly: false };
    expect(() => [Value({ host, item, property }), Field({ host, item, property }), Pill({ text: "x" })]).not.toThrow();
  });

  it("gives a public Pill that draws its documented props alone", () => {
    const drawn = (props: object) => {
      const box = document.createElement("div");
      render(h(KIT.Pill, props as never), box);
      return box.innerHTML;
    };
    const plain = drawn({ text: "Todo", color: 2, title: "A status" });
    expect(drawn({ text: "Todo", color: 2, title: "A status", mention: true, onClick: () => {}, class: "mine", role: "button" })).toBe(plain);
  });

  it("puts itemProps on an element drawn by hand, taking off what it put there before", () => {
    const element = document.createElement("li");
    element.className = "own";
    applyItemProps(element, { "data-item": "a", "data-swd-item-color": "green", class: "mine", style: { "--swd-item": "rgb(1, 2, 3)" } });
    expect([element.dataset.item, element.dataset.swdItemColor, element.className, element.style.getPropertyValue("--swd-item")]).toEqual(["a", "green", "own mine", "rgb(1, 2, 3)"]);
    applyItemProps(element, { "data-item": "b" });
    expect([element.dataset.item, element.dataset.swdItemColor, element.className, element.style.getPropertyValue("--swd-item")]).toEqual(["b", undefined, "own", ""]);
    // (A class, an attribute or a style of the element's own given too is not taken off after)
    element.setAttribute("data-mine", "1");
    element.style.setProperty("color", "red");
    applyItemProps(element, { class: "own extra", "data-mine": "1", style: { color: "red" } });
    applyItemProps(element, {});
    expect([element.className, element.getAttribute("data-mine"), element.style.getPropertyValue("color")]).toEqual(["own", "1", "red"]);
  });
});

describe("a part drawn with a host it cannot read", () => {
  it("draws the value as text and warns once; a spread of the host draws as the host", async () => {
    let given: ViewHost | undefined;
    const view: ViewDefinition = {
      name: "spread",
      label: "Spread",
      icon: "•",
      component: ({ host }) => {
        given = host;
        const status = host.database.value.properties[0]!;
        const item = host.items.value[0]!;
        return h("div", null, h("p", { class: "as-host" }, h(Value, { host, item, property: status })), h("p", { class: "as-spread" }, h(Value, { host: { ...host }, item, property: status })));
      },
    };
    const { element } = await shown(view);
    expect(element.querySelector(".as-spread")!.innerHTML).toBe(element.querySelector(".as-host")!.innerHTML);
    expect(element.querySelector(".as-host [data-testid=swd-pill]")).not.toBeNull();
    const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const byHand = { type: given!.type, text: given!.text };
      const box = document.createElement("div");
      const item = given!.items.peek()[0]!;
      const property = given!.database.peek().properties[0]!;
      for (let time = 0; time < 2; time++) render(h("p", { key: time }, h(Value, { host: byHand as never, item, property })), box);
      expect(box.textContent).toBe("Todo");
      expect(box.querySelector("[data-testid=swd-pill]")).toBeNull();
      expect(warned.mock.calls.map(([text]) => text)).toEqual(["Silverware Database: a host not given by Silverware Database was passed to Value: pass the host your view was given, or a spread of it"]);
    } finally {
      warned.mockRestore();
    }
  });
});

describe("memo", () => {
  /** A view of memoized lines, each counting its drawings by item; its host kept */
  function lines(line: (props: { readonly host: ViewHost; readonly item: Item }) => unknown) {
    const draws = new Map<string, number>();
    const viewDraws = { count: 0 };
    let given: ViewHost | undefined;
    const Line = memo(function Line(props: { readonly host: ViewHost; readonly item: Item }) {
      draws.set(props.item.name, (draws.get(props.item.name) ?? 0) + 1);
      return h("li", props.host.itemProps(props.item), line(props) as never);
    });
    const view: ViewDefinition = {
      name: "lines",
      label: "Lines",
      icon: "•",
      component: ({ host }) => {
        viewDraws.count++;
        given = host;
        return h("ul", null, host.items.value.map((item) => h(Line, { key: item.key, host, item })));
      },
    };
    return { view, draws, viewDraws, host: () => given! };
  }

  it("draws again the line of the one item edited, the others not", async () => {
    const made = lines(({ item }) => item.name);
    const { place } = await shown(made.view);
    expect([...made.draws.values()]).toEqual([1, 1, 1]);
    const host = made.host();
    const [, second] = host.items.peek();
    await host.rename(second!, "Write the docs");
    await place.refresh();
    expect(Object.fromEntries(made.draws)).toEqual({ "Fix login": 1, "Write docs": 1, Plan: 1, "Write the docs": 1 });
    expect(host.items.peek().map((one) => one.name)).toEqual(["Fix login", "Write the docs", "Plan"]);
  });

  it("draws a line again as the view's meta it reads changes, its props the same", async () => {
    const made = lines(({ host, item }) => `${item.name} ${String(host.meta.value.size ?? "")}`);
    const { element } = await shown(made.view);
    const before = [...element.querySelectorAll("li")];
    const viewDrawn = made.viewDraws.count;
    await made.host().setMeta({ size: 3 });
    await vi.waitFor(() => expect([...element.querySelectorAll("li")].map((one) => one.textContent)).toEqual(["Fix login 3", "Write docs 3", "Plan 3"]));
    expect([...made.draws.values()]).toEqual([2, 2, 2]);
    // (By the lines' own reading: the view not drawn again, the lines not made anew)
    expect(made.viewDraws.count).toBe(viewDrawn);
    const now = [...element.querySelectorAll("li")];
    expect(now.every((li, at) => li === before[at])).toBe(true);
  });

  it("draws a line again as a signal of its own is set, its props the same", async () => {
    const turns: (() => void)[] = [];
    const made = lines(({ item }) => {
      const count = KIT.useSignal(0);
      turns.push(() => void count.value++);
      return `${item.name} ${count.value}`;
    });
    const { element } = await shown(made.view);
    turns[0]!();
    await vi.waitFor(() => expect(element.querySelector("li")!.textContent).toBe("Fix login 1"));
    expect([...made.draws.values()]).toEqual([2, 1, 1]);
  });
});
