// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { testHost } from "silverware-core/testing";
import type { IndexChange } from "../../../../shared/platform.ts";
import { databasePlatform } from "./platform.ts";
import { editorLook } from "./platform.ts";

afterEach(() => {
  document.body.replaceChildren();
});

describe("the page's editor's text, for a panel beside the page", () => {
  it("is its content's font, its column and its content's scale (a panel's files zoomed as its text is)", () => {
    document.body.innerHTML = '<div class="cm-content" style="font-size: 30px; --editor-column: 9px; --sw-content-scale: 1.6"></div>';
    expect(editorLook(document)).toMatchObject({ "font-size": "30px", "--editor-column": "9px", "--sw-content-scale": "1.6" });
  });

  it("is none where the editor is not there", () => {
    expect(editorLook(document)).toBeUndefined();
  });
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
