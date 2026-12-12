// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { afterPress, followPresses, pressHeld } from "./press.ts";

const fire = (type: string) => document.body.dispatchEvent(new Event(type, { bubbles: true }));

describe("a press under way", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("runs at once where no press is under way, else after the press's click", () => {
    vi.useFakeTimers();
    followPresses(document);
    const run = vi.fn();
    afterPress(document, run);
    expect(run).toHaveBeenCalledTimes(1);
    fire("pointerdown");
    expect(pressHeld(document)).toBe(true);
    afterPress(document, run);
    fire("pointerup");
    // (A finger's tap moves the focus after its pointerup: still under way until its click)
    expect(pressHeld(document)).toBe(true);
    fire("click");
    expect(run).toHaveBeenCalledTimes(1);
    vi.runAllTimers();
    expect(run).toHaveBeenCalledTimes(2);
    expect(pressHeld(document)).toBe(false);
  });

  it("ends where no click comes (a press moved away), and waits for another press begun meanwhile", () => {
    vi.useFakeTimers();
    followPresses(document);
    const run = vi.fn();
    fire("pointerdown");
    afterPress(document, run);
    fire("pointerup");
    vi.advanceTimersByTime(399);
    expect(run).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    vi.runOnlyPendingTimers();
    expect(run).toHaveBeenCalledTimes(1);
    fire("pointerdown");
    afterPress(document, run);
    fire("click");
    fire("pointerdown");
    vi.runOnlyPendingTimers();
    expect(run).toHaveBeenCalledTimes(1);
    fire("pointercancel");
    vi.runOnlyPendingTimers();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("ends as the window is left during a press (its end never comes to the document)", () => {
    vi.useFakeTimers();
    followPresses(document);
    const run = vi.fn();
    fire("pointerdown");
    afterPress(document, run);
    window.dispatchEvent(new Event("blur"));
    vi.runOnlyPendingTimers();
    expect(run).toHaveBeenCalledTimes(1);
    expect(pressHeld(document)).toBe(false);
  });
});
