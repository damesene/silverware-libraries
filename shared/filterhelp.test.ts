import { describe, expect, it } from "vitest";
import { hintsFor, MAX_VALUES, offeredValues, ticked, tickedOf, ValueCounter, withValues } from "./filterhelp.ts";

const counted = (...values: string[]) => {
  const counter = new ValueCounter();
  for (const value of values) counter.add(value);
  return counter.values;
};

describe("a filter field's help", () => {
  it("offers comparing first where at least half of the values filled are numbers", () => {
    expect(hintsFor(["3", "12 €", "", "n/a"]).map((one) => one.code)).toEqual([">10", "<10", ">=10", "=text", "!text", "a|b"]);
    expect(hintsFor(["Pear", "Fig", "3"]).map((one) => one.code)).toEqual(["=text", "!text", "a|b", "/^a.*z$/"]);
    expect(hintsFor([]).map((one) => one.code)).toEqual(["=text", "!text", "a|b", "/^a.*z$/"]);
  });

  it("rewrites the field's text by a hint", () => {
    const apply = (code: string, text: string) => hintsFor(["1"]).concat(hintsFor([])).find((one) => one.code === code)!.apply(text);
    expect(apply(">10", "=5")).toBe(">5");
    expect(apply("!text", "open")).toBe("!open");
    expect(apply("!text", "!open")).toBe("!open");
    expect(apply("a|b", "open")).toBe("open|");
    expect(apply("a|b", "")).toBe("");
    expect(apply("/^a.*z$/", "=x")).toBe("/x/");
  });

  it("counts values case and diacritics aside, in the order they first come, an option nobody has at 0", () => {
    const counter = new ValueCounter();
    counter.add("Done", "Done", 0);
    for (const value of ["open", "Open", "Český", "cesky", ""]) counter.add(value);
    expect(counter.values).toEqual([
      { value: "Done", label: "Done", count: 0 },
      { value: "open", label: "open", count: 2 },
      { value: "Český", label: "Český", count: 2 },
      { value: "", label: "", count: 1 },
    ]);
  });

  it("offers a few values to tick, none with a |, all of them where they always are (a property's options)", () => {
    expect(offeredValues(counted("a", "b|c", "d")).map((one) => one.value)).toEqual(["a", "d"]);
    const many = counted(...Array.from({ length: MAX_VALUES + 1 }, (_, at) => `v${at}`));
    expect(offeredValues(many)).toEqual([]);
    expect(offeredValues(many, true)).toHaveLength(MAX_VALUES + 1);
    expect(offeredValues(counted("b|c"))).toEqual([]);
  });

  it("ticks values into =a|b and takes them out, one empty value alone =|", () => {
    const values = counted("open", "done", "");
    expect(ticked("", values, "done", true)).toBe("=done");
    expect(ticked("=done", values, "open", true)).toBe("=open|done");
    expect(ticked("=open|done", values, "done", false)).toBe("=open");
    expect(ticked("=open", values, "open", false)).toBe("");
    expect(ticked("", values, "", true)).toBe("=|");
    expect([...tickedOf(" =Open | done ")]).toEqual(["open", "done"]);
    expect([...tickedOf("open")]).toEqual([]);
  });

  it("adds values to a list of whole values of its kind, or starts one", () => {
    expect(withValues("=a", "=", ["b", "A"])).toBe("=a|b");
    expect(withValues("!=a", "=", ["b"])).toBe("=b");
    expect(withValues("!=a", "!=", ["b"])).toBe("!=a|b");
    expect(withValues("", "=", [""])).toBe("=|");
  });
});
