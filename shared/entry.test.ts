import { afterEach, describe, expect, it, vi } from "vitest";
import { createServices } from "../silverware-core/src/services.ts";
import { followedOnce, startPlugin, windowSlot } from "./entry.ts";
import type { ServiceKey } from "./services.ts";

const ONE: ServiceKey<{ readonly one: number }> = { name: "one", version: "1.0", title: "One" };
const KEYS = ["__swTestSlot", "__swTestFollowed", "__swTestEvents"];

afterEach(() => {
  for (const key of KEYS) delete (globalThis as Record<string, unknown>)[key];
});

describe("a plugin's start", () => {
  it("keeps a value for the window by its key, found again by another slot of the key (a module evaluated anew)", () => {
    const slot = windowSlot<{ readonly n: number }>("__swTestSlot");
    expect(slot.get()).toBeUndefined();
    const kept = { n: 1 };
    expect(slot.set(kept)).toBe(kept);
    expect(windowSlot<{ readonly n: number }>("__swTestSlot").get()).toBe(kept);
    slot.set(undefined);
    expect(slot.get()).toBeUndefined();
  });

  it("follows something once per window: the following of before stopped as it is followed again", () => {
    const stops: number[] = [];
    followedOnce("__swTestFollowed", () => () => stops.push(1));
    followedOnce("__swTestFollowed", () => () => stops.push(2));
    expect(stops).toEqual([1]);
    followedOnce("__swTestFollowed", () => () => stops.push(3));
    expect(stops).toEqual([1, 2]);
  });

  it("without the core's host, says so and starts nothing", () => {
    const start = vi.fn();
    const follow = vi.fn();
    expect(() => startPlugin({ title: "Silverware Test", host: undefined, services: createServices(), wants: {}, events: { key: "__swTestEvents", follow }, start })).toThrow(
      "Silverware Test: Silverware Core gave no host (its API page did not run)",
    );
    expect(start).not.toHaveBeenCalled();
    expect(follow).not.toHaveBeenCalled();
  });

  it("starts on the host with the services offered now, again with one offered later; its events followed once per window", async () => {
    const services = createServices();
    const host = { name: "host" };
    const starts: unknown[] = [];
    const stopped: string[] = [];
    let resolve!: () => void;
    const first = new Promise<void>((done) => (resolve = done));
    const started = startPlugin({
      title: "Silverware Test",
      host,
      services,
      wants: { one: ONE },
      events: { key: "__swTestEvents", follow: () => () => stopped.push("first") },
      start: (on, taken) => {
        starts.push([on, taken]);
        return starts.length === 1 ? first : undefined;
      },
    });
    expect(starts).toEqual([[host, {}]]);
    // (The first start's promise given back: settled as it is)
    let settled = false;
    void started.then(() => (settled = true));
    await Promise.resolve();
    expect(settled).toBe(false);
    resolve();
    await vi.waitFor(() => expect(settled).toBe(true));
    services.offer(ONE, { one: 1 });
    expect(starts).toEqual([
      [host, {}],
      [host, { one: { one: 1 } }],
    ]);
    // Started again (Space Lua loaded again): the events of before stopped
    await startPlugin({ title: "Silverware Test", host, services, wants: {}, events: { key: "__swTestEvents", follow: () => () => stopped.push("second") }, start: () => undefined });
    expect(stopped).toEqual(["first"]);
  });

  it("gives back the first start's own promise, its failure the init page's", async () => {
    const services = createServices();
    const failed = Promise.reject(new Error("broken"));
    const started = startPlugin({ title: "Silverware Test", host: {}, services, wants: {}, start: () => failed });
    expect(started).toBe(failed);
    await expect(started).rejects.toThrow("broken");
  });
});
