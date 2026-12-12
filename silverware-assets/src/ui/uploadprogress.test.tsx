// @vitest-environment jsdom
// Files being uploaded told in a panel: a row each with its state, how many are done; gone a moment after the last.
import { afterEach, describe, expect, it, vi } from "vitest";
import { drawnUntil } from "../../../shared/testing/drawn.ts";
import { SHOWN_AFTER, showUploadProgress } from "./uploadprogress.tsx";

/** The panels shown, in the column's order */
const panels = () => [...document.querySelectorAll<HTMLElement>(".swa-upload-progress-stack > .swa-upload-progress")];
const headOf = (panel: HTMLElement | undefined) => panel?.querySelector(".swa-upload-progress-head")?.textContent;

const entries = [
  { name: "a.png", icon: "<svg></svg>" },
  { name: "b.pdf", icon: "<svg></svg>" },
];

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe("files being uploaded, told", () => {
  it("are a row each, their states and how many are done", async () => {
    const progress = showUploadProgress(document, entries);
    const head = () => headOf(panels()[0]);
    const rows = () => [...panels()[0]!.querySelectorAll(".swa-upload-progress-row")].map((row) => [row.querySelector(".swa-upload-progress-name")!.textContent, row.getAttribute("data-swa-upload")]);
    await drawnUntil(() => head() === "Uploading 1 of 2…");
    progress.state(0, "uploading");
    progress.state(0, "done");
    progress.state(1, "uploading");
    await drawnUntil(() => head() === "Uploading 2 of 2…");
    expect(rows()).toEqual([
      ["a.png", "done"],
      ["b.pdf", "uploading"],
    ]);
    progress.state(1, "done");
    await drawnUntil(() => head() === "All 2 uploaded");
    progress.remove();
    expect(panels()).toEqual([]);
  });

  it("stacks uploads at once in one column, taken away with the last; tells the line of how many are done alone", async () => {
    const first = showUploadProgress(document, entries);
    const second = showUploadProgress(document, entries.slice(0, 1));
    const stacks = () => document.querySelectorAll(".swa-upload-progress-stack");
    expect(stacks()).toHaveLength(1);
    await drawnUntil(() => panels().length === 2);
    expect(panels().map(headOf)).toEqual(["Uploading 1 of 2…", "Uploading…"]);
    expect([...panels()[0]!.querySelectorAll("[role=status]")].map((one) => one.className)).toEqual(["swa-upload-progress-head"]);
    first.remove();
    await drawnUntil(() => panels().length === 1);
    expect(stacks()).toHaveLength(1);
    second.remove();
    expect(stacks()).toHaveLength(0);
  });

  it("goes a moment after the last is done, later where one failed", async () => {
    vi.useFakeTimers();
    const done = showUploadProgress(document, entries.slice(0, 1));
    done.state(0, "done");
    await drawnUntil(() => headOf(panels()[0]) === "Uploaded");
    done.finish();
    vi.advanceTimersByTime(SHOWN_AFTER.done + 300);
    expect(panels()).toEqual([]);
    const failed = showUploadProgress(document, entries);
    failed.state(0, "done");
    failed.state(1, "failed");
    await drawnUntil(() => headOf(panels()[0]) === "1 of 2 uploaded");
    failed.finish();
    vi.advanceTimersByTime(SHOWN_AFTER.done + 300);
    expect(panels()).toHaveLength(1);
    vi.advanceTimersByTime(SHOWN_AFTER.failed);
    expect(panels()).toEqual([]);
  });
});
