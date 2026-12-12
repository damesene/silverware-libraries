// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { testHost } from "silverware-core/testing";
import type { IndexChange } from "../../../../shared/platform.ts";
import { databasePlatform } from "./platform.ts";

afterEach(() => {
  document.body.replaceChildren();
});

describe("the index, from the core's host", () => {
  it("tells a page indexed early, and whole once the index queue empties; a page deleted whole at once", async () => {
    let idle = false;
    const made = testHost({ overrides: { indexIdle: async () => idle } });
    const platform = databasePlatform(made.host, () => ({}));
    const told: IndexChange[] = [];
    platform.index.onChanged((change) => told.push(change));
    made.told("page:index", "db/A");
    made.told("page:deleted", "db/B");
    expect(told).toEqual([
      { document: "db/A", deleted: false, early: true },
      { document: "db/B", deleted: true, early: true },
      { document: "db/B", deleted: true },
    ]);
    idle = true;
    made.told("mq:emptyQueue:indexQueue");
    await vi.waitFor(() => expect(told).toContainEqual({ document: "db/A", deleted: false }));
  });
});
