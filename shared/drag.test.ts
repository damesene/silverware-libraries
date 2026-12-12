// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { reorder } from "./drag.ts";

// jsdom lays nothing out: a list's box, its rows' and its scroll are given here
function rect(top: number, bottom: number): DOMRect {
  return { top, bottom, left: 0, right: 200, width: 200, height: bottom - top, x: 0, y: top, toJSON: () => ({}) } as DOMRect;
}

function longList() {
  const list = document.createElement("div");
  list.style.overflowY = "auto";
  let scrollTop = 1000;
  Object.defineProperty(list, "scrollTop", { get: () => scrollTop, set: (v: number) => (scrollTop = Math.max(0, v)) });
  Object.defineProperty(list, "scrollHeight", { get: () => 2000 });
  Object.defineProperty(list, "clientHeight", { get: () => 200 });
  list.getBoundingClientRect = () => rect(100, 300);
  const rows = Array.from({ length: 3 }, (_, i) => {
    const row = document.createElement("div");
    row.getBoundingClientRect = () => rect(100 + i * 30, 130 + i * 30);
    list.append(row);
    return row;
  });
  document.body.append(list);
  return { list, rows };
}

function pointer(type: string, x: number, y: number): MouseEvent {
  return new MouseEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true, cancelable: true });
}

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("reorder: a list scrolled near its edge", () => {
  it("scrolls by the time its frames took, not by their count: a slow machine's few frames as far as many", () => {
    const { list, rows } = longList();
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((run) => frames.push(run));
    const start = 1_000;
    vi.spyOn(window.performance, "now").mockReturnValue(start);
    const done = vi.fn();
    reorder(pointer("pointerdown", 100, 250) as PointerEvent, { element: rows[2]!, containers: () => [list], items: (c) => Array.from(c.children) as HTMLElement[], flow: "block", base: "t", done });
    // Held at its top, within its edge as far as can be: the full speed
    window.dispatchEvent(pointer("pointermove", 100, 100));
    // The move's own step, a frame's time (12 px at 60 frames a second)
    expect(list.scrollTop).toBe(1000 - 12);
    // The scroll's next frame is asked for last, after any slide of the rows its step moved
    const frame = (time: number) => {
      const scroll = frames.pop()!;
      frames.length = 0;
      scroll(time);
    };
    // A frame 50 ms after: three frames' worth
    frame(start + 50);
    expect(list.scrollTop).toBe(988 - 36);
    // A stall of a second: no further than a frame of 100 ms
    frame(start + 1050);
    expect(list.scrollTop).toBe(952 - 72);
    window.dispatchEvent(pointer("pointerup", 100, 100));
    expect(done).toHaveBeenCalled();
  });
});

describe("reorder: a finger's press with hold", () => {
  const touch = (type: string, x: number, y: number) => Object.assign(pointer(type, x, y), { pointerType: "touch", pointerId: 7 }) as PointerEvent;

  it("tells it was never taken, nothing dragged, where the finger moved before it was held (the list's scroll)", () => {
    const { list, rows } = longList();
    const [done, notTaken] = [vi.fn(), vi.fn()];
    reorder(touch("pointerdown", 100, 110), { element: rows[0]!, containers: () => [list], items: (c) => Array.from(c.children) as HTMLElement[], flow: "block", base: "t", hold: true, done, notTaken });
    window.dispatchEvent(touch("pointermove", 100, 140));
    expect(notTaken).toHaveBeenCalledOnce();
    // (Its listeners gone with it: the browser's cancel after its scroll tells nothing again)
    window.dispatchEvent(touch("pointercancel", 100, 140));
    expect(notTaken).toHaveBeenCalledOnce();
    expect(done).not.toHaveBeenCalled();
  });

  it("tells it was never taken, nothing dragged, where the browser cancelled the press before it was held", () => {
    const { list, rows } = longList();
    const [done, notTaken] = [vi.fn(), vi.fn()];
    reorder(touch("pointerdown", 100, 110), { element: rows[0]!, containers: () => [list], items: (c) => Array.from(c.children) as HTMLElement[], flow: "block", base: "t", hold: true, done, notTaken });
    window.dispatchEvent(touch("pointercancel", 100, 112));
    expect(notTaken).toHaveBeenCalledOnce();
    expect(done).not.toHaveBeenCalled();
  });
});
