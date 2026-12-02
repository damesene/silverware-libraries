// How a rendering baseline is compared and written anew (scripts/ui-test-compare.ts).
import { describe, expect, it } from "vitest";
import { same, within } from "./ui-test-compare.ts";

const style = { color: "red" };

describe("A rendering baseline compared and written anew", () => {
  it("fails a part's look without its `seen`, or with another", () => {
    const kept = { "": { box: [0, 0, 10, 10], seen: "seen", style } };
    expect(same({ "": { box: [0, 0, 10, 10], style } }, kept)).toBe(false);
    expect(same({ "": { box: [0, 0, 10, 10], seen: "covered by div.x", style } }, kept)).toBe(false);
    expect(same({ "": { box: [1, 0, 10, 9], seen: "seen", style } }, kept)).toBe(true);
  });

  it("writes a number within the tolerance as it was kept, one beyond it as read", () => {
    const kept = { a: { box: [10, 20, 30, 40], style } };
    expect(within({ a: { box: [11, 20, 33, 39], seen: "seen", style } }, kept)).toEqual({ a: { box: [10, 20, 33, 40], seen: "seen", style } });
    // (A list of another length, what is new: as read)
    expect(within([1, 2, 3], [1, 2])).toEqual([1, 2, 3]);
  });
});
