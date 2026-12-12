import { describe, expect, it } from "vitest";
import { definedReport, definitionsOf, LoadDefinitions } from "./definitions.ts";

describe("what a define… reads alike", () => {
  it("takes a definition, a list, a module's default and a function given the helpers, flat; a function that fails said", () => {
    const problems: string[] = [];
    const helpers = { n: 2 };
    expect(definitionsOf({ default: [{ a: 1 }, (h: typeof helpers) => [{ b: h.n }, { c: 3 }]] }, problems, helpers)).toEqual([{ a: 1 }, { b: 2 }, { c: 3 }]);
    expect(problems).toEqual([]);
    expect(
      definitionsOf(
        () => {
          throw new Error("broken");
        },
        problems,
        helpers,
      ),
    ).toEqual([]);
    expect(problems).toEqual(["the definitions failed: broken"]);
  });

  it("takes a Lua table's items under 1, 2, … as a list, one object alone as one definition; nothing given said", () => {
    const problems: string[] = [];
    expect(definitionsOf({ 1: { a: 1 }, 2: { b: 2 } }, problems)).toEqual([{ a: 1 }, { b: 2 }]);
    expect(definitionsOf({ name: "x" }, problems)).toEqual([{ name: "x" }]);
    expect(definitionsOf({}, problems)).toEqual([{}]);
    expect(definitionsOf([], problems)).toEqual([]);
    expect(problems).toEqual([]);
    expect(definitionsOf(undefined, problems)).toEqual([]);
    expect(definitionsOf({ default: null }, problems)).toEqual([]);
    expect(problems).toEqual(["nothing was given to define", "nothing was given to define"]);
  });

  it("says what was not defined and what was defined again; nothing where all is well", () => {
    expect(definedReport("Silverware Test", "formats", [], [])).toBeUndefined();
    expect(definedReport("Silverware Test", "formats", ["format 1: no name"], ["bold"])).toBe(
      "Silverware Test: custom formats not defined: format 1: no name. custom formats defined again (the last definition counts): bold",
    );
  });
});

describe("definitions over the loads of Space Lua", () => {
  type One = { readonly name: string; readonly n: number };
  const one = (name: string, n = 1): One => ({ name, n });
  function setUp() {
    const registered: string[] = [];
    let changes = 0;
    const kept = new LoadDefinitions<One>({
      key: (d) => d.name,
      register: (d) => {
        registered.push(`+${d.name}${d.n}`);
        return () => registered.push(`-${d.name}${d.n}`);
      },
      changed: () => changes++,
    });
    return { kept, registered, changes: () => changes };
  }

  it("calls in one load add up, a name given again replacing the one before, said as given again", () => {
    const { kept } = setUp();
    expect(kept.define([one("a"), one("b")])).toEqual([]);
    expect(kept.define([one("b", 2), one("c")])).toEqual(["b"]);
    expect(kept.values().map((d) => `${d.name}${d.n}`)).toEqual(["a1", "b2", "c1"]);
  });

  it("keeps those of the load before while the scripts run, takes off those not given again as it ends", () => {
    const { kept, registered, changes } = setUp();
    const a = one("a");
    kept.define([a, one("b")]);
    kept.anew();
    expect(kept.values().map((d) => d.name)).toEqual(["a", "b"]);
    expect(kept.get("b")?.name).toBe("b");
    // (The same object given again kept as it is: not registered anew)
    kept.define([a]);
    const before = changes();
    expect(kept.done()).toBe(true);
    expect(changes()).toBe(before + 1);
    expect(kept.values().map((d) => d.name)).toEqual(["a"]);
    expect(registered).toEqual(["+a1", "+b1", "-b1"]);
  });

  it("a load that gives none takes every one off as it ends; one that took none off says so", () => {
    const { kept } = setUp();
    kept.define([one("a")]);
    kept.anew();
    expect(kept.done()).toBe(true);
    expect(kept.values()).toEqual([]);
    kept.anew();
    expect(kept.done()).toBe(false);
  });

  it("another definition of a name of the load before replaces it at once", () => {
    const { kept, registered } = setUp();
    kept.define([one("a")]);
    kept.anew();
    kept.define([one("a", 2)]);
    expect(kept.values().map((d) => d.n)).toEqual([2]);
    expect(registered).toEqual(["+a1", "-a1", "+a2"]);
  });
});
