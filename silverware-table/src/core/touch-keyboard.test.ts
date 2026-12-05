// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { TouchKeyboard } from "./touch-keyboard.ts";

describe("the field keeping the on-screen keyboard between two cells' fields", () => {
  let keyboard: TouchKeyboard | undefined;
  afterEach(() => {
    keyboard?.stop();
    document.body.replaceChildren();
  });

  /** A cell's field closed while it has the focus after a touch: the keeper focused in its place */
  function kept(): HTMLInputElement {
    keyboard = new TouchKeyboard({ doc: document, tableOf: () => undefined, over: () => false, editing: () => false, revealEditing: () => undefined, viewResized: () => undefined });
    keyboard.start();
    const field = document.createElement("input");
    document.body.append(field);
    field.focus();
    const down = new Event("pointerdown", { bubbles: true });
    Object.defineProperty(down, "pointerType", { value: "touch" });
    window.dispatchEvent(down);
    keyboard.keepKeyboard(field);
    const keeper = document.activeElement as HTMLInputElement;
    expect(keeper).not.toBe(field);
    expect(keeper.matches("input[aria-hidden='true']")).toBe(true);
    return keeper;
  }

  it("says its Enter is done, not next (Android's next moves the focus to the next field, SilverBullet's page title)", () => {
    expect(kept().getAttribute("enterkeyhint")).toBe("done");
  });

  it("does nothing with Enter typed in it and lets the focus go, the keeping ended; another key keeps it", () => {
    const keeper = kept();
    keeper.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(keeper);
    const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    keeper.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(document.body);
  });
});
