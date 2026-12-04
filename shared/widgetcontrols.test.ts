// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { longestFree, markWidgetControl, WIDGET_CONTROL_ATTRIBUTE, widgetControlBoxes } from "./widgetcontrols.ts";

describe("longestFree", () => {
  it("is the whole span where nothing is taken", () => {
    expect(longestFree(0, 100, [])).toEqual({ from: 0, to: 100 });
  });

  it("is below a control at the top, above one at the bottom", () => {
    expect(longestFree(0, 100, [{ from: -5, to: 30 }])).toEqual({ from: 30, to: 100 });
    expect(longestFree(0, 100, [{ from: 80, to: 120 }])).toEqual({ from: 0, to: 80 });
  });

  it("is the longest part between controls, in any order", () => {
    expect(longestFree(0, 100, [{ from: 60, to: 70 }, { from: 10, to: 20 }])).toEqual({ from: 20, to: 60 });
    expect(longestFree(0, 100, [{ from: 10, to: 40 }, { from: 20, to: 30 }, { from: 90, to: 95 }])).toEqual({ from: 40, to: 90 });
  });

  it("is the span itself where it is taken whole, or what is left is shorter than the least", () => {
    expect(longestFree(10, 20, [{ from: 0, to: 30 }])).toEqual({ from: 10, to: 20 });
    expect(longestFree(0, 40, [{ from: -4, to: 34 }], 16)).toEqual({ from: 0, to: 40 });
    expect(longestFree(0, 60, [{ from: -4, to: 34 }], 16)).toEqual({ from: 34, to: 60 });
  });
});

describe("widget controls", () => {
  it("marks a control and finds it within its widget, none of no size", () => {
    const widget = document.createElement("div");
    const control = document.createElement("button");
    widget.append(control);
    markWidgetControl(control, true);
    expect(control.hasAttribute(WIDGET_CONTROL_ATTRIBUTE)).toBe(true);
    // (jsdom lays nothing out: every box is of no size)
    expect(widgetControlBoxes(widget)).toEqual([]);
    control.getBoundingClientRect = () => new DOMRect(10, 0, 26, 22);
    expect(widgetControlBoxes(widget)).toHaveLength(1);
    expect(widgetControlBoxes(widget, (one) => one !== control)).toEqual([]);
    markWidgetControl(control, false);
    expect(widgetControlBoxes(widget)).toEqual([]);
  });
});
