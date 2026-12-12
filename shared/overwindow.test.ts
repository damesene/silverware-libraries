// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { markOverWindow, OVER_WINDOW_ATTRIBUTE, overWindowOf } from "./overwindow.ts";

describe("What is shown over the whole window", () => {
  afterEach(() => document.body.replaceChildren());

  it("is an element marked, marked off again", () => {
    const view = document.createElement("div");
    document.body.append(view);
    expect(view.hasAttribute(OVER_WINDOW_ATTRIBUTE)).toBe(false);
    markOverWindow(view, true);
    expect(view.hasAttribute(OVER_WINDOW_ATTRIBUTE)).toBe(true);
    markOverWindow(view, false);
    expect(view.hasAttribute(OVER_WINDOW_ATTRIBUTE)).toBe(false);
  });

  it("that a node is in is the marked element round it, none outside every one", () => {
    const view = document.createElement("div");
    const cell = document.createElement("span");
    cell.append("text");
    view.append(cell);
    const outside = document.createElement("p");
    document.body.append(view, outside);
    markOverWindow(view, true);
    expect(overWindowOf(cell)).toBe(view);
    expect(overWindowOf(cell.firstChild)).toBe(view);
    expect(overWindowOf(view)).toBe(view);
    expect(overWindowOf(outside)).toBeUndefined();
    expect(overWindowOf(null)).toBeUndefined();
  });
});
