// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { onResize, onScroll, onSeenChange, type SeenChange } from "./viewevents.ts";

// The visual viewport and the virtual keyboard as a window has them (jsdom has neither)
const view = new EventTarget();
const keyboard = new EventTarget();

afterEach(() => {
  vi.restoreAllMocks();
  delete (window as { visualViewport?: unknown }).visualViewport;
  delete (window.navigator as { virtualKeyboard?: unknown }).virtualKeyboard;
  document.body.replaceChildren();
});

/** The listeners of a type a target has added and taken off meanwhile, counted */
function counting(target: EventTarget, type: string): { added: () => number; removed: () => number } {
  const add = vi.spyOn(target, "addEventListener");
  const remove = vi.spyOn(target, "removeEventListener");
  return { added: () => add.mock.calls.filter(([one]) => one === type).length, removed: () => remove.mock.calls.filter(([one]) => one === type).length };
}

describe("the window's scrolls", () => {
  it("are listened to once for every follower, in capture, from the first follower to the last; each told the target, in the order they came", () => {
    const listened = counting(window, "scroll");
    const told: string[] = [];
    const box = document.createElement("div");
    document.body.append(box);
    const one = onScroll(document, (target) => told.push(`one ${target === box ? "box" : String(target)}`));
    const two = onScroll(document, (target) => told.push(`two ${target === box ? "box" : String(target)}`));
    expect(listened.added()).toBe(1);
    // (A box's scroll, which does not bubble, reaches the window's capture)
    box.dispatchEvent(new Event("scroll"));
    expect(told).toEqual(["one box", "two box"]);
    one();
    one();
    box.dispatchEvent(new Event("scroll"));
    expect(told).toEqual(["one box", "two box", "two box"]);
    expect(listened.removed()).toBe(0);
    two();
    expect(listened.removed()).toBe(1);
    box.dispatchEvent(new Event("scroll"));
    expect(told).toHaveLength(3);
    // (Followed again: listened to again)
    const three = onScroll(document, () => told.push("three"));
    document.dispatchEvent(new Event("scroll"));
    expect(told.at(-1)).toBe("three");
    expect(listened.added()).toBe(2);
    three();
  });

  it("tells each follower of the moment, one going meanwhile not told, one's error the page's alone", () => {
    const told: string[] = [];
    const errors: unknown[] = [];
    const own = window as { reportError?: unknown };
    const before = own.reportError;
    own.reportError = (error: unknown) => void errors.push(error);
    let two: () => void = () => undefined;
    const one = onScroll(document, () => {
      told.push("one");
      two();
      throw new Error("one's own");
    });
    two = onScroll(document, () => told.push("two"));
    const three = onScroll(document, () => told.push("three"));
    document.dispatchEvent(new Event("scroll"));
    expect(told).toEqual(["one", "three"]);
    expect(errors.map((error) => (error as Error).message)).toEqual(["one's own"]);
    one();
    three();
    own.reportError = before;
  });

  it("a follower coming during an event is told from the next one; the last going during one stops the listening, a new one starts it again", () => {
    const listened = counting(window, "scroll");
    const told: string[] = [];
    let late: (() => void) | undefined;
    let again: (() => void) | undefined;
    const first = onScroll(document, () => {
      told.push("first");
      late ??= onScroll(document, () => told.push("late"));
    });
    document.dispatchEvent(new Event("scroll"));
    expect(told).toEqual(["first"]);
    document.dispatchEvent(new Event("scroll"));
    expect(told).toEqual(["first", "first", "late"]);
    late!();
    const last = onScroll(document, () => {
      first();
      last();
      again ??= onScroll(document, () => told.push("again"));
    });
    document.dispatchEvent(new Event("scroll"));
    expect([listened.added(), listened.removed()]).toEqual([2, 1]);
    document.dispatchEvent(new Event("scroll"));
    expect(told.at(-1)).toBe("again");
    again!();
    expect(listened.removed()).toBe(2);
  });

  it("a function following twice is told twice, each end its own", () => {
    const listener = vi.fn();
    const one = onScroll(document, listener);
    const two = onScroll(document, listener);
    document.dispatchEvent(new Event("scroll"));
    expect(listener).toHaveBeenCalledTimes(2);
    one();
    document.dispatchEvent(new Event("scroll"));
    expect(listener).toHaveBeenCalledTimes(3);
    two();
  });
});

describe("the window's resizes", () => {
  it("are listened to once for every follower, from the first to the last", () => {
    const listened = counting(window, "resize");
    const one = vi.fn();
    const two = vi.fn();
    const stopOne = onResize(document, one);
    const stopTwo = onResize(document, two);
    window.dispatchEvent(new Event("resize"));
    expect([one.mock.calls.length, two.mock.calls.length]).toEqual([1, 1]);
    expect(listened.added()).toBe(1);
    stopOne();
    stopTwo();
    expect(listened.removed()).toBe(1);
    window.dispatchEvent(new Event("resize"));
    expect(one).toHaveBeenCalledTimes(1);
  });

  it("are nothing for a document without a window", () => {
    const stop = onResize(document.implementation.createHTMLDocument(), () => undefined);
    stop();
  });
});

describe("the part of the window seen", () => {
  it("tells the visual viewport resized or moved and the virtual keyboard's rectangle, by one listener of each for every follower", () => {
    Object.defineProperty(window, "visualViewport", { configurable: true, value: view });
    Object.defineProperty(window.navigator, "virtualKeyboard", { configurable: true, value: keyboard });
    const resizes = counting(view, "resize");
    const geometry = counting(keyboard, "geometrychange");
    const told: SeenChange[][] = [[], []];
    const one = onSeenChange(document, (change) => told[0]!.push(change));
    const two = onSeenChange(document, (change) => told[1]!.push(change));
    view.dispatchEvent(new Event("resize"));
    view.dispatchEvent(new Event("scroll"));
    keyboard.dispatchEvent(new Event("geometrychange"));
    expect(told).toEqual([
      ["resized", "moved", "keyboard"],
      ["resized", "moved", "keyboard"],
    ]);
    expect([resizes.added(), geometry.added()]).toEqual([1, 1]);
    one();
    two();
    expect([resizes.removed(), geometry.removed()]).toEqual([1, 1]);
    view.dispatchEvent(new Event("resize"));
    expect(told[0]).toHaveLength(3);
  });

  it("is followed where the window has no visual viewport nor virtual keyboard, nothing told", () => {
    const listener = vi.fn();
    const stop = onSeenChange(document, listener);
    window.dispatchEvent(new Event("resize"));
    expect(listener).not.toHaveBeenCalled();
    stop();
  });
});
