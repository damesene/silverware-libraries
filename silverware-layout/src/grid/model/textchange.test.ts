import { describe, expect, it } from "vitest";
import { mappedThrough } from "./textchange.ts";

describe("a place taken through a text's change", () => {
  it("keeps a place before the change, moves one after it, puts one inside it at its start", () => {
    const before = "Some *italic* words";
    const after = "Some  words";
    // (The selection of the text taken out: a caret where it was)
    expect([mappedThrough(before, after, 5), mappedThrough(before, after, 13)]).toEqual([5, 5]);
    expect(mappedThrough(before, after, 2)).toBe(2);
    expect(mappedThrough(before, after, 19)).toBe(11);
    expect(mappedThrough(before, after, 8)).toBe(5);
  });

  it("takes text put in, and a text unchanged, alike", () => {
    expect(mappedThrough("ab", "aXb", 1)).toBe(1);
    expect(mappedThrough("ab", "aXb", 2)).toBe(3);
    expect(mappedThrough("same", "same", 3)).toBe(3);
    expect(mappedThrough("aa", "a", 2)).toBe(1);
  });
});
