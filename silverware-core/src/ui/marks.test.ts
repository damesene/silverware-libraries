// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { markOverWindow, OVER_WINDOW_ATTRIBUTE } from "../../../shared/overwindow.ts";
import { SIDE_PANEL_ATTRIBUTE } from "../../../shared/sidepanel.ts";
import { ENDED_MS, watchMark } from "./marks.ts";

// Fake timers: the watcher's moment (ENDED_MS) passes as the test moves it, not as a loaded machine lets a real wait end
// The observer's records handled (they come in a microtask)
const settled = () => vi.advanceTimersByTimeAsync(0);
// An end told (it waits a moment: ENDED_MS)
const ended = () => vi.advanceTimersByTimeAsync(ENDED_MS);

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe("A mark's watcher: what is shown over the whole window", () => {
  it("is told at once as the first is marked, a moment after the last is marked off (not for another between), and as one is put in or taken out marked", async () => {
    const told: boolean[] = [];
    const stop = watchMark(document, OVER_WINDOW_ATTRIBUTE, (shown) => told.push(shown));
    const table = document.createElement("div");
    const database = document.createElement("div");
    document.body.append(table, database);
    markOverWindow(table, true);
    await settled();
    expect(told).toEqual([true]);
    markOverWindow(database, true);
    markOverWindow(table, false);
    await ended();
    expect(told).toEqual([true]);
    markOverWindow(database, false);
    await settled();
    expect(told).toEqual([true]);
    await ended();
    expect(told).toEqual([true, false]);
    // Put in marked (inside another element), taken out with its mark
    const board = document.createElement("div");
    board.append(document.createElement("div"));
    markOverWindow(board.firstElementChild!, true);
    document.body.append(board);
    await settled();
    board.remove();
    await ended();
    expect(told).toEqual([true, false, true, false]);
    stop();
    markOverWindow(table, true);
    await settled();
    expect(told).toEqual([true, false, true, false]);
  });

  it("does not end as its element is rendered anew: taken out, the new one marked a moment later", async () => {
    const told: boolean[] = [];
    const stop = watchMark(document, OVER_WINDOW_ATTRIBUTE, (shown) => told.push(shown));
    const before = document.createElement("div");
    document.body.append(before);
    markOverWindow(before, true);
    await settled();
    before.remove();
    await settled();
    const after = document.createElement("div");
    document.body.append(after);
    markOverWindow(after, true);
    await ended();
    expect(told).toEqual([true]);
    stop();
  });
});

const panel = () => {
  const element = document.createElement("aside");
  element.setAttribute(SIDE_PANEL_ATTRIBUTE, "");
  return element;
};

describe("A mark's watcher: a side panel", () => {
  it("is open while an element marked so is in the document, whoever's, several at once", async () => {
    const told: boolean[] = [];
    const stop = watchMark(document, SIDE_PANEL_ATTRIBUTE, (open) => told.push(open));
    const one = panel();
    const other = panel();
    document.body.append(one);
    await settled();
    expect(told).toEqual([true]);
    document.body.append(other);
    one.remove();
    await ended();
    // (The other still open: no end told)
    expect(told).toEqual([true]);
    other.remove();
    await ended();
    expect(told).toEqual([true, false]);
    stop();
  });

  it("drawn anew (the old one gone, the new one marked a moment later) is not closed", async () => {
    const told: boolean[] = [];
    const stop = watchMark(document, SIDE_PANEL_ATTRIBUTE, (open) => told.push(open));
    const one = panel();
    document.body.append(one);
    await settled();
    one.remove();
    await vi.advanceTimersByTimeAsync(ENDED_MS / 2);
    document.body.append(panel());
    await ended();
    expect(told).toEqual([true]);
    stop();
  });
});
