import { describe, expect, it } from "vitest";
import { createServices } from "../silverware-core/src/services.ts";
import { type ServiceKey, startWith } from "./services.ts";

const ONE: ServiceKey<{ readonly one: number }> = { name: "one", version: "1.0", title: "One" };
const TWO: ServiceKey<{ readonly two: number }> = { name: "two", version: "1.0", title: "Two" };

describe("a binding started with the services it takes", () => {
  it("starts once with what is offered now, again with each service offered later or anew", () => {
    const services = createServices();
    services.offer(ONE, { one: 1 });
    const starts: unknown[] = [];
    startWith(services, "Taker", { one: ONE, two: TWO }, (taken) => starts.push(taken));
    expect(starts).toEqual([{ one: { one: 1 } }]);
    services.offer(TWO, { two: 2 });
    expect(starts).toEqual([{ one: { one: 1 } }, { one: { one: 1 }, two: { two: 2 } }]);
    services.offer(ONE, { one: 3 });
    expect(starts.at(-1)).toEqual({ one: { one: 3 }, two: { two: 2 } });
  });

  it("started again (a load of Space Lua again), is told by its last start alone", () => {
    const services = createServices();
    const first: unknown[] = [];
    const second: unknown[] = [];
    startWith(services, "Taker", { one: ONE }, (taken) => first.push(taken));
    startWith(services, "Taker", { one: ONE }, (taken) => second.push(taken));
    services.offer(ONE, { one: 1 });
    expect(first).toEqual([{}]);
    expect(second).toEqual([{}, { one: { one: 1 } }]);
  });

  it("says which services it needs, told where none is offered", () => {
    const services = createServices();
    startWith(services, "Taker", { one: ONE, two: TWO }, () => undefined, ["two"]);
    expect(services.problems()).toEqual(["Taker needs Two (not installed, or not started): install it with Library: Install, then reload the page"]);
  });
});
