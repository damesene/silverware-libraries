// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { TouchKeyboard } from "./touch-keyboard.ts";

describe("the field keeping the on-screen keyboard between two cells' fields", () => {
  let keyboard: TouchKeyboard | undefined;
  afterEach(() => {
    keyboard?.stop();
    document.body.replaceChildren();
  });

  /** A cell's field closed while it has the focus after a touch: the keeper focused in its place */
  function kept(): HTMLInputElement {
    keyboard = new TouchKeyboard({ doc: document, tableOf: () => undefined, over: () => false, editing: () => false, editingCell: () => undefined, revealEditing: () => undefined, placeEditing: () => undefined, viewResized: () => undefined });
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

describe("the cell edited revealed as the on-screen keyboard rises", () => {
  let keyboard: TouchKeyboard | undefined;
  let height = 800;
  const innerHeight = Object.getOwnPropertyDescriptor(window, "innerHeight");
  beforeAll(() => Object.defineProperty(window, "innerHeight", { configurable: true, get: () => height }));
  afterAll(() => {
    if (innerHeight) Object.defineProperty(window, "innerHeight", innerHeight);
    else Reflect.deleteProperty(window, "innerHeight");
  });
  afterEach(() => {
    keyboard?.stop();
    document.body.replaceChildren();
    height = 800;
  });

  /** A cell edited at `top` in the window, its field focused (held in view, as the popup's), the revealings counted */
  function editing(top: number): { revealed: () => number; placed: () => number } {
    let revealed = 0;
    let placed = 0;
    const cell = document.createElement("td");
    cell.getBoundingClientRect = () => new DOMRect(0, top, 100, 30);
    keyboard = new TouchKeyboard({
      doc: document,
      tableOf: () => undefined,
      over: () => false,
      editing: () => true,
      editingCell: () => cell,
      revealEditing: () => void revealed++,
      placeEditing: () => void placed++,
      viewResized: () => undefined,
    });
    keyboard.start();
    const field = document.createElement("input");
    field.getBoundingClientRect = () => new DOMRect(0, 100, 100, 30);
    document.body.append(cell, field);
    field.focus();
    return { revealed: () => revealed, placed: () => placed };
  }
  const resized = (to: number) => {
    height = to;
    window.dispatchEvent(new Event("resize"));
  };

  it("reveals a cell seen before the keyboard rose", () => {
    const { revealed } = editing(650);
    resized(500);
    expect(revealed()).toBe(1);
  });

  it("leaves a cell the user scrolled away, and does nothing as the window resizes otherwise (a phone's address bar)", () => {
    const away = editing(-300);
    resized(500);
    expect(away.revealed()).toBe(0);
    keyboard!.stop();
    document.body.replaceChildren();
    height = 800;
    const seen = editing(650);
    resized(744);
    resized(800);
    expect(seen.revealed()).toBe(0);
    // (Its editor placed again all the same: a popup by its cell and the view)
    expect(seen.placed()).toBe(2);
  });
});
