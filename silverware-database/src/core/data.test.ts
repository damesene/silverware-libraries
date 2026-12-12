import { describe, expect, it } from "vitest";
import { effect } from "@preact/signals";
import type { Database } from "../model/database.ts";
import { MemoryStore } from "../store/memory.ts";
import { DatabasesData } from "./data.ts";

const TASKS: Database = { id: "tasks", name: "Tasks", properties: [{ key: "status", label: "Status", type: "text", params: {}, readonly: false }] };

function counted() {
  const store = new MemoryStore([{ database: TASKS, items: [{ name: "Fix login", values: { status: "Todo" }, rank: "a0" }] }]);
  const reads = { items: 0 };
  const items = store.items.bind(store);
  store.items = async (id) => {
    reads.items++;
    return items(id);
  };
  return { store, reads };
}

describe("a database's data", () => {
  it("is read once for every holder, a read asked while one waits being that one, and told to each as it changes", async () => {
    const { store, reads } = counted();
    const data = new DatabasesData(store);
    const one = data.use("tasks");
    const two = data.use("tasks");
    const told: string[][] = [];
    const stop = effect(() => void told.push(one.state.value?.data?.items.map((item) => item.name) ?? []));
    // (Asked together before the first started: one read)
    await Promise.all([one.read(), two.read(), one.read()]);
    expect(reads.items).toBe(1);
    expect(two.state.value?.data?.items.map((item) => item.name)).toEqual(["Fix login"]);
    // Changed outside the core: read once, for both
    reads.items = 0;
    store.changeOutside("tasks", (await store.items("tasks")).value[0]!.key, { values: { status: "Done" } });
    reads.items = 0;
    await expect.poll(() => one.state.value?.data?.items[0]?.values.status).toBe("Done");
    expect(reads.items).toBe(1);
    expect(told).toEqual([[], ["Fix login"], ["Fix login"]]);
    stop();
  });

  it("keeps what it read while the revisions are the same, telling nothing", async () => {
    const { store } = counted();
    const data = new DatabasesData(store);
    const one = data.use("tasks");
    const first = await one.read();
    let told = 0;
    const stop = effect(() => void (one.state.value, told++));
    expect(await one.read()).toBe(first);
    expect(told).toBe(1);
    stop();
  });

  it("reads anew what is asked while a read goes on, after it, and lands reads in the order asked", async () => {
    const { store } = counted();
    let release: () => void = () => {};
    const items = store.items.bind(store);
    let slow = true;
    // (The first read's items read as they are, given only once released: what it gives is of before the change)
    store.items = async (id) => {
      const now = items(id);
      if (slow) {
        slow = false;
        await new Promise<void>((resolve) => (release = resolve));
      }
      return now;
    };
    const one = new DatabasesData(store).use("tasks");
    const first = one.read();
    await expect.poll(() => slow).toBe(false);
    const key = (await items("tasks")).value[0]!.key;
    store.changeOutside("tasks", key, { values: { status: "Done" } });
    const second = one.read();
    // (The first going, held: the second waits for it, a third asked meanwhile is the second)
    expect(one.read()).toBe(second);
    release();
    expect((await first)?.items[0]?.values.status).toBe("Todo");
    expect((await second)?.items[0]?.values.status).toBe("Done");
    expect(one.state.value?.data?.items[0]?.values.status).toBe("Done");
  });

  it("tells a database missing, and why a read for a change told failed", async () => {
    const { store } = counted();
    const items = store.items.bind(store);
    const data = new DatabasesData(store);
    const missing = data.use("nothing");
    expect(await missing.read()).toBeUndefined();
    expect(missing.state.value).toEqual({ data: undefined });
    const one = data.use("tasks");
    store.items = async () => {
      throw new Error("index gone");
    };
    // (A holder's own read: its failure its own, nothing told)
    await expect(one.read()).rejects.toThrow("index gone");
    expect(one.state.value).toBeUndefined();
    // A change the store told failing: told to every holder
    store.changeOutside("tasks", (await items("tasks")).value[0]!.key, { values: { status: "Done" } });
    await expect.poll(() => one.state.value).toEqual({ problem: "index gone" });
  });

  it("lets a database go with its last holder: no read for it then, the next holder reading it anew", async () => {
    const { store, reads } = counted();
    const data = new DatabasesData(store);
    const one = data.use("tasks");
    await one.read();
    one.release();
    one.release();
    reads.items = 0;
    store.changeOutside("tasks", (await store.items("tasks")).value[0]!.key, { values: { status: "Done" } });
    reads.items = 0;
    await Promise.resolve();
    expect(reads.items).toBe(0);
    const again = data.use("tasks");
    expect(again.state.value).toBeUndefined();
    expect((await again.read())?.items[0]?.values.status).toBe("Done");
  });
});
