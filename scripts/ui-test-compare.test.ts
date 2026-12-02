// How a rendering baseline is compared and written anew (scripts/ui-test-compare.ts).
import { describe, expect, it } from "vitest";
import { asKept, same, within } from "./ui-test-compare.ts";

const style = { color: "red" };

describe("A rendering baseline compared and written anew", () => {
  it("checks a baseline written before a part's `seen` without it, and one written with it by it", () => {
    const value = { "": { box: [0, 0, 10, 10], seen: "covered by div.x", style }, "@place": { window: [0, 0, 10, 10] } };
    const before = { "": { box: [0, 0, 10, 10], style }, "@place": { window: [0, 0, 10, 10] } };
    expect(same(asKept(value, before), before)).toBe(true);
    expect(same(asKept(value, { "": { box: [0, 0, 10, 10], seen: "seen", style } }), { "": { box: [0, 0, 10, 10], seen: "seen", style } })).toBe(false);
    // (Written with it, a run without it fails)
    expect(same(asKept({ "": { box: [0, 0, 10, 10], style } }, { "": { box: [0, 0, 10, 10], seen: "seen", style } }), { "": { box: [0, 0, 10, 10], seen: "seen", style } })).toBe(false);
  });

  it("keeps a key named `seen` outside a part's look: a part of that name, a value of another kind", () => {
    expect(asKept({ seen: "none", other: "none" }, { other: "none" })).toEqual({ seen: "none", other: "none" });
    expect(asKept({ root: "kept", seen: 1 }, { root: "kept" })).toEqual({ root: "kept", seen: 1 });
  });

  it("writes a number within the tolerance as it was kept, one beyond it as read", () => {
    const kept = { a: { box: [10, 20, 30, 40], style } };
    expect(within({ a: { box: [11, 20, 33, 39], seen: "seen", style } }, kept)).toEqual({ a: { box: [10, 20, 33, 40], seen: "seen", style } });
    // (A list of another length, what is new: as read)
    expect(within([1, 2, 3], [1, 2])).toEqual([1, 2, 3]);
  });
});
