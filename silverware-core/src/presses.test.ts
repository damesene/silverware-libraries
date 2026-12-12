// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { presses } from "./presses.ts";

const pressed = (doc: Document, pointerType: string) => doc.body.dispatchEvent(Object.assign(new Event("pointerdown", { bubbles: true }), { pointerType }));
const typed = (doc: Document, key: string) => doc.body.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));

describe("the last press", () => {
  it("is none before any, a pointer's kind as it begins, the keyboard's for a key typed since; a modifier alone no key", () => {
    const doc = document.implementation.createHTMLDocument();
    expect(presses.last(doc)).toBeUndefined();
    pressed(doc, "touch");
    expect(presses.last(doc)).toBe("touch");
    typed(doc, "Shift");
    typed(doc, "Control");
    expect(presses.last(doc)).toBe("touch");
    typed(doc, "a");
    expect(presses.last(doc)).toBe("keyboard");
    pressed(doc, "mouse");
    expect(presses.last(doc)).toBe("mouse");
    pressed(doc, "pen");
    expect(presses.last(doc)).toBe("pen");
    // (A pointer of no kind told: none known)
    pressed(doc, "");
    expect(presses.last(doc)).toBeUndefined();
  });

  it("of the window's own document, followed as the core is evaluated", () => {
    pressed(document, "mouse");
    expect(presses.last(document)).toBe("mouse");
    typed(document, "Tab");
    expect(presses.last(document)).toBe("keyboard");
  });
});
