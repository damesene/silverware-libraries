import { describe, expect, it } from "vitest";
import { Handovers } from "./handovers.ts";

describe("Handovers", () => {
  it("one never taken is let go once it is no longer recent, as another is told or as the binding tidies", () => {
    let now = 0;
    const handovers = new Handovers<string>(10_000, () => now);
    handovers.tell("a", "first");
    now = 5_000;
    handovers.tell("b", "second");
    expect(handovers.size).toBe(2);
    now = 12_000;
    handovers.tell("c", "third");
    // (a: told at 0, no longer recent at 10 s; b still recent)
    expect(handovers.get("a")).toBeUndefined();
    expect(handovers.size).toBe(2);
    now = 30_000;
    handovers.prune();
    expect(handovers.size).toBe(0);
  });

  it("taken once while recent; taken late, nothing", () => {
    let now = 0;
    const handovers = new Handovers<string>(10_000, () => now);
    handovers.tell("a", "first");
    expect(handovers.take("a")?.from).toBe("first");
    expect(handovers.take("a")).toBeUndefined();
    handovers.tell("b", "second");
    now = 10_000;
    expect(handovers.take("b")).toBeUndefined();
    expect(handovers.size).toBe(0);
  });

  it("forgotten only where it is still the same place's", () => {
    const handovers = new Handovers<string>(10_000, () => 0);
    handovers.tell("a", "first");
    handovers.forget("a", "other");
    expect(handovers.get("a")?.from).toBe("first");
    handovers.forget("a", "first");
    expect(handovers.size).toBe(0);
  });
});
