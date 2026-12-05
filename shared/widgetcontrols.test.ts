// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { longestFree, markWidgetControl, placedClear, WIDGET_CONTROL_ATTRIBUTE, widgetControlBoxes } from "./widgetcontrols.ts";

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

describe("placedClear", () => {
  it("is centred on the span where it meets nothing taken, however much is free elsewhere", () => {
    expect(placedClear(0, 300, 120, [])).toEqual({ at: 90, height: 120 });
    expect(placedClear(0, 300, 120, [{ from: 2, to: 28 }], 16)).toEqual({ at: 90, height: 120 });
    expect(placedClear(0, 300, 120, [{ from: 270, to: 290 }], 16)).toEqual({ at: 90, height: 120 });
  });

  it("is moved the least it must be where centred it meets a span taken, its height kept where it fits", () => {
    expect(placedClear(0, 160, 120, [{ from: 2, to: 28 }], 16)).toEqual({ at: 28, height: 120 });
    expect(placedClear(0, 160, 120, [{ from: 130, to: 150 }], 16)).toEqual({ at: 10, height: 120 });
  });

  it("is no taller than the part left, and centred as if nothing were taken where too little is", () => {
    expect(placedClear(0, 100, 80, [{ from: -4, to: 34 }], 16)).toEqual({ at: 34, height: 66 });
    expect(placedClear(0, 40, 24, [{ from: -4, to: 34 }], 16)).toEqual({ at: 8, height: 24 });
  });

  it("is centred past a span shorter than itself, nothing left to move it into", () => {
    expect(placedClear(0, 10, 24, [{ from: 2, to: 8 }], 16)).toEqual({ at: -7, height: 24 });
  });

  it("is moved within the longest part several controls leave, the upper of two alike", () => {
    expect(placedClear(0, 300, 120, [{ from: 2, to: 28 }, { from: 140, to: 160 }], 16)).toEqual({ at: 160, height: 120 });
    expect(placedClear(0, 200, 120, [{ from: 90, to: 110 }], 16)).toEqual({ at: 0, height: 90 });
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
