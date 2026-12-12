// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { keepOwnWidgets, OWN_WIDGET_ATTRIBUTE, ownWidget } from "./widgets.ts";

afterEach(() => keepOwnWidgets(() => {}));

describe("a plugin's widget", () => {
  it("is marked as ours, and handed to what the host's binding does with one", () => {
    const kept: Element[] = [];
    const widget = document.createElement("div");
    ownWidget(widget);
    expect(widget.hasAttribute(OWN_WIDGET_ATTRIBUTE)).toBe(true);
    keepOwnWidgets((one) => kept.push(one));
    ownWidget(widget);
    expect(kept).toEqual([widget]);
  });
});
