// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { followKeyboard, KEYBOARD_INSET, type KeyboardRise, seenBand } from "./keyboard.ts";

// jsdom lays nothing out: the window's size, the visual viewport and the virtual keyboard are set here
let height = 800;
let width = 400;
let keyboardHeight = 0;
const keyboard = new EventTarget();
Object.defineProperty(keyboard, "boundingRect", { get: () => new DOMRect(0, height - keyboardHeight, width, keyboardHeight) });
Object.defineProperty(window, "innerHeight", { configurable: true, get: () => height });
Object.defineProperty(window, "innerWidth", { configurable: true, get: () => width });

afterEach(() => {
  height = 800;
  width = 400;
  keyboardHeight = 0;
  delete (window.navigator as { virtualKeyboard?: unknown }).virtualKeyboard;
  delete (window as { visualViewport?: unknown }).visualViewport;
});

/** The rises told while `run` changes the window */
function risesOf(run: () => void): KeyboardRise[] {
  const told: KeyboardRise[] = [];
  const stop = followKeyboard(window, (rise) => told.push(rise));
  try {
    run();
  } finally {
    stop();
  }
  return told;
}

const resized = (to: number) => {
  height = to;
  window.dispatchEvent(new Event("resize"));
};

describe("the on-screen keyboard rising", () => {
  it("is measured on the window's part seen: the visual viewport, above the virtual keyboard where it covers the page; pinch zoom no keyboard", () => {
    Object.defineProperty(window.navigator, "virtualKeyboard", { configurable: true, get: () => keyboard });
    expect(seenBand(window)).toEqual({ top: 0, bottom: 800 });
    keyboardHeight = 300;
    expect(seenBand(window)).toEqual({ top: 0, bottom: 500 });
    keyboardHeight = 0;
    Object.defineProperty(window, "visualViewport", { configurable: true, value: { offsetTop: 10, height: 400, scale: 1 } });
    expect(seenBand(window)).toEqual({ top: 10, bottom: 410 });
    Object.defineProperty(window, "visualViewport", { configurable: true, value: { offsetTop: 10, height: 400, scale: 2 } });
    expect(seenBand(window)).toEqual({ top: 0, bottom: 800 });
  });

  it("is told as the window shrinks by a keyboard's height (over http: the layout resized), each step from the part seen before it rose", () => {
    const told = risesOf(() => {
      // Its animation: the first steps under a keyboard's height not told, the part before them kept
      resized(750);
      resized(700);
      resized(600);
      resized(500);
    });
    expect(told.map((rise) => [rise.before.bottom, rise.after.bottom])).toEqual([
      [800, 600],
      [600, 500],
    ]);
  });

  it("is not told as a phone's address bar shows or goes (a shrink under a keyboard's), nor as the keyboard goes down", () => {
    expect(
      risesOf(() => {
        resized(744);
        resized(800);
        resized(744);
        resized(800 - KEYBOARD_INSET + 1);
      }),
    ).toEqual([]);
    expect(
      risesOf(() => {
        resized(500);
        resized(800);
      }),
    ).toHaveLength(1);
  });

  it("is not told as the window turns (its width changed: another window, its height measured anew)", () => {
    expect(
      risesOf(() => {
        width = 800;
        resized(400);
        resized(390);
      }),
    ).toEqual([]);
  });

  it("is told as the virtual keyboard covers the page, whatever its height", () => {
    Object.defineProperty(window.navigator, "virtualKeyboard", { configurable: true, get: () => keyboard });
    const told = risesOf(() => {
      keyboardHeight = 100;
      keyboard.dispatchEvent(new Event("geometrychange"));
    });
    expect(told.map((rise) => [rise.before.bottom, rise.after.bottom])).toEqual([[800, 700]]);
  });

  it("says whether an element was seen whole in the part seen before it rose", () => {
    const element = document.createElement("div");
    let top = 650;
    element.getBoundingClientRect = () => new DOMRect(0, top, 100, 30);
    const [rise] = risesOf(() => resized(500));
    expect(rise!.seenBefore(element)).toBe(true);
    top = 790;
    expect(rise!.seenBefore(element)).toBe(false);
    top = -20;
    expect(rise!.seenBefore(element)).toBe(false);
  });

  it("is told once where the window's and the visual viewport's resize both tell one change", () => {
    const view = Object.assign(new EventTarget(), { offsetTop: 0, height: 800, scale: 1 });
    Object.defineProperty(window, "visualViewport", { configurable: true, value: view });
    const told = risesOf(() => {
      height = 500;
      view.height = 500;
      window.dispatchEvent(new Event("resize"));
      view.dispatchEvent(new Event("resize"));
    });
    expect(told).toHaveLength(1);
  });

  it("is told again as the keyboard comes again after it went, and not as the window turns with it up", () => {
    const told = risesOf(() => {
      resized(500);
      resized(800);
      resized(500);
      width = 800;
      resized(300);
    });
    expect(told.map((rise) => [rise.before.bottom, rise.after.bottom])).toEqual([
      [800, 500],
      [800, 500],
    ]);
  });

  it("is told by its height, not its bottom (WebKit pans the visual viewport down as its keyboard comes); nothing while pinch zoomed", () => {
    const view = Object.assign(new EventTarget(), { offsetTop: 0, height: 800, scale: 1 });
    Object.defineProperty(window, "visualViewport", { configurable: true, value: view });
    const told = risesOf(() => {
      view.offsetTop = 200;
      view.height = 500;
      view.dispatchEvent(new Event("resize"));
    });
    expect(told).toHaveLength(1);
    const view2 = Object.assign(new EventTarget(), { offsetTop: 0, height: 800, scale: 1 });
    Object.defineProperty(window, "visualViewport", { configurable: true, value: view2 });
    expect(
      risesOf(() => {
        view2.scale = 2;
        view2.height = 400;
        view2.dispatchEvent(new Event("resize"));
      }),
    ).toEqual([]);
  });

  it("keeps the part seen before the whole rise for its later steps, until the user touches the page", () => {
    const element = document.createElement("div");
    element.getBoundingClientRect = () => new DOMRect(0, 560, 100, 30);
    const seen: boolean[] = [];
    const stop = followKeyboard(window, (rise) => seen.push(rise.seenBefore(element)));
    try {
      // (Not revealed by its first step: seen at its start all the same)
      resized(600);
      resized(500);
      window.dispatchEvent(new Event("pointerdown"));
      resized(450);
    } finally {
      stop();
    }
    expect(seen).toEqual([true, true, false]);
  });
});
