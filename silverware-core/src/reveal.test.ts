// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { fieldToReveal, REVEAL_MARGIN, revealBy, revealField, revealFieldsAboveKeyboard } from "./reveal.ts";
import { ownWidget } from "./widgets.ts";

// jsdom lays nothing out: the window's height, the visual viewport, the virtual keyboard and the boxes are set here
const HEIGHT = 800;
let keyboardHeight = 0;
const keyboard = new EventTarget();
Object.defineProperty(keyboard, "boundingRect", { get: () => new DOMRect(0, HEIGHT - keyboardHeight, 400, keyboardHeight) });

function standIns(): void {
  Object.defineProperty(window, "innerHeight", { configurable: true, value: HEIGHT });
  Object.defineProperty(window.navigator, "virtualKeyboard", { configurable: true, get: () => keyboard });
}

afterEach(() => {
  document.body.replaceChildren();
  keyboardHeight = 0;
  delete (window.navigator as { virtualKeyboard?: unknown }).virtualKeyboard;
  delete (window as { visualViewport?: unknown }).visualViewport;
});

/** A box of the window an element is laid at (moved by its scroller's scrollTop where it has one) */
function laidAt(element: Element, top: number, height: number, scroller?: HTMLElement): void {
  element.getBoundingClientRect = () => {
    const at = top - (scroller?.scrollTop ?? 0);
    return new DOMRect(0, at, 300, height);
  };
}

/** SilverBullet's scroller (the window's height, pinned above the keyboard) holding a widget of ours with a field */
function page(fieldTop: number): { scroller: HTMLElement; widget: HTMLElement; field: HTMLInputElement } {
  const scroller = document.createElement("div");
  scroller.style.overflowY = "auto";
  Object.defineProperty(scroller, "scrollHeight", { value: 5000 });
  Object.defineProperty(scroller, "clientHeight", { get: () => HEIGHT - keyboardHeight });
  // (Above the keyboard, as SilverBullet pins its root)
  scroller.getBoundingClientRect = () => new DOMRect(0, 0, 400, HEIGHT - keyboardHeight);
  const widget = document.createElement("div");
  const field = document.createElement("input");
  widget.append(field);
  scroller.append(widget);
  document.body.append(scroller);
  laidAt(field, fieldTop, 30, scroller);
  ownWidget(widget);
  return { scroller, widget, field };
}

describe("a field of ours revealed above the on-screen keyboard", () => {
  it("is scrolled by what the band lacks, to its nearest edge, a margin from the band's: nothing where it is seen whole", () => {
    const band = { top: 50, bottom: 500 };
    expect(revealBy({ top: 100, bottom: 130 }, band)).toBe(0);
    expect(revealBy({ top: 100, bottom: 500 }, band)).toBe(0);
    // Under the band's bottom (the keyboard risen over it): up by what it lacks and the margin
    expect(revealBy({ top: 600, bottom: 630 }, band)).toBe(630 - (500 - REVEAL_MARGIN));
    expect(revealBy({ top: 480, bottom: 510 }, band)).toBe(510 - (500 - REVEAL_MARGIN));
    // Above it: down to its top
    expect(revealBy({ top: 20, bottom: 70 }, band)).toBe(20 - (50 + REVEAL_MARGIN));
    // Taller than the band: its top
    expect(revealBy({ top: 300, bottom: 1000 }, band)).toBe(300 - (50 + REVEAL_MARGIN));
    // Over the whole band already: nothing nearer to bring
    expect(revealBy({ top: 0, bottom: 1000 }, band)).toBe(0);
  });

  it("is the field focused in a widget of ours, a text one; none in a widget revealing its own, shown over the window, or no widget of ours", () => {
    const { widget, field } = page(100);
    field.focus();
    expect(fieldToReveal(document)).toBe(field);
    field.type = "checkbox";
    expect(fieldToReveal(document)).toBeUndefined();
    field.type = "text";
    ownWidget(widget, { revealsOwnFields: true });
    expect(fieldToReveal(document)).toBeUndefined();
    // (Marked again without it: the core's again)
    ownWidget(widget);
    expect(fieldToReveal(document)).toBe(field);
    widget.setAttribute("data-silverware-over-window", "");
    expect(fieldToReveal(document)).toBeUndefined();
    widget.removeAttribute("data-silverware-over-window");
    const plain = document.createElement("input");
    document.body.append(plain);
    plain.focus();
    expect(fieldToReveal(document)).toBeUndefined();
  });

  it("scrolls its scroller just enough for it to be seen above the keyboard", () => {
    standIns();
    const { scroller, field } = page(600);
    keyboardHeight = 300;
    revealField(field);
    expect(scroller.scrollTop).toBe(630 - (500 - REVEAL_MARGIN));
    // (Seen now: nothing more)
    revealField(field);
    expect(scroller.scrollTop).toBe(630 - (500 - REVEAL_MARGIN));
  });

  it("follows the keyboard rising, as its events tell it: the field it covers revealed, once it covers it", () => {
    standIns();
    const { scroller, field } = page(600);
    const stop = revealFieldsAboveKeyboard(document);
    try {
      field.focus();
      // Rising in steps, as it animates: covered only at the last one
      for (const height of [100, 200, 300]) {
        keyboardHeight = height;
        keyboard.dispatchEvent(new Event("geometrychange"));
      }
      expect(scroller.scrollTop).toBe(630 - (500 - REVEAL_MARGIN));
    } finally {
      stop();
    }
  });

  it("leaves a field the user scrolled away where it is, the keyboard rising on after (a taller one: emoji, suggestions)", () => {
    standIns();
    // (At 300 in the window, the page scrolled by 600)
    const { scroller, field } = page(900);
    scroller.scrollTop = 600;
    const stop = revealFieldsAboveKeyboard(document);
    try {
      field.focus();
      keyboardHeight = 300;
      keyboard.dispatchEvent(new Event("geometrychange"));
      expect(scroller.scrollTop).toBe(600);
      // Scrolled away above the window by the user (a finger on the page first), the keyboard rising on: left there
      window.dispatchEvent(new Event("pointerdown"));
      scroller.scrollTop = 1300;
      keyboardHeight = 350;
      keyboard.dispatchEvent(new Event("geometrychange"));
      expect(scroller.scrollTop).toBe(1300);
      // Scrolled down under the keyboard by the user (at 700), the keyboard rising on: left there too
      window.dispatchEvent(new Event("pointerdown"));
      scroller.scrollTop = 200;
      keyboardHeight = 400;
      keyboard.dispatchEvent(new Event("geometrychange"));
      expect(scroller.scrollTop).toBe(200);
    } finally {
      stop();
    }
  });

  it("leaves a field the keyboard does not cover where it is", () => {
    standIns();
    const { scroller, field } = page(200);
    const stop = revealFieldsAboveKeyboard(document);
    try {
      field.focus();
      keyboardHeight = 300;
      keyboard.dispatchEvent(new Event("geometrychange"));
      expect(scroller.scrollTop).toBe(0);
    } finally {
      stop();
    }
  });

  it("leaves a widget's field that reveals its own where it is", () => {
    standIns();
    const { scroller, widget, field } = page(600);
    ownWidget(widget, { revealsOwnFields: true });
    const stop = revealFieldsAboveKeyboard(document);
    try {
      field.focus();
      keyboardHeight = 300;
      keyboard.dispatchEvent(new Event("geometrychange"));
      expect(scroller.scrollTop).toBe(0);
    } finally {
      stop();
    }
  });
});
