// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { COMPANION_ATTRIBUTE } from "../../../shared/editor.ts";
import { type MenuEntry, menuItem, menuSeparator } from "../../../shared/menu.ts";
import { type Menu, opensMenu, showMenu } from "./menu.tsx";
import { stack } from "./stack.ts";

const LOOK = { base: "swl" };
const shown: Menu[] = [];

afterEach(() => {
  for (const one of shown.splice(0)) one.close();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

/** An element's box as a browser would lay it out (jsdom lays nothing out) */
function boxed(element: Element, box: { left: number; top: number; width: number; height: number }) {
  // (On the element itself: a spy would take the prototype's, every element's)
  Object.defineProperty(element, "getBoundingClientRect", { configurable: true, value: () => ({ ...box, x: box.left, y: box.top, right: box.left + box.width, bottom: box.top + box.height, toJSON: () => box }) });
}

function anchor(): HTMLButtonElement {
  const button = document.body.appendChild(document.createElement("button"));
  boxed(button, { left: 300, top: 100, width: 24, height: 20 });
  return button;
}

function menu(entries: readonly MenuEntry[], more: Partial<Parameters<typeof showMenu>[1]> = {}): Menu {
  const made = showMenu(document, { look: LOOK, title: "Grid", entries, at: anchor(), ...more });
  shown.push(made);
  return made;
}

describe("the core's menus", () => {
  it("draw shared/menu.ts' markup in the plugin's box, on top of the stack as a menu, focused", () => {
    const one = menu([menuItem({ label: "Align left", run: () => {} }), menuSeparator(), menuItem({ label: "Remove", run: () => {} })]);
    expect(one.element.className).toBe("swl-popup swl-menu");
    expect(one.element.parentElement).toBe(document.body);
    expect([...one.element.querySelectorAll(".swl-menu-item")].map((item) => item.textContent)).toEqual(["Align left", "Remove"]);
    expect([stack.top.value?.element, stack.top.value?.kind]).toEqual([one.element, "menu"]);
    expect(one.element.contains(document.activeElement)).toBe(true);
  });

  it("run an entry after closing, the focus back where it was", () => {
    const opener = anchor();
    opener.focus();
    const order: string[] = [];
    const one = showMenu(document, { look: LOOK, title: "Grid", at: opener, entries: [menuItem({ label: "Go", run: () => order.push(`run, open ${one.isOpen}`) })], closed: () => order.push("closed") });
    one.element.querySelector<HTMLElement>(".swl-menu-item")!.click();
    expect(order).toEqual(["closed", "run, open false"]);
    expect(document.activeElement).toBe(opener);
  });

  it("stay open as an entry runs where the caller asks", () => {
    const one = menu([menuItem({ label: "Go", run: () => {} })], { closesOnRun: false });
    one.element.querySelector<HTMLElement>(".swl-menu-item")!.click();
    expect(one.isOpen).toBe(true);
  });

  it("are one open across plugins: one opening closes the one open", () => {
    const first = menu([menuItem({ label: "A", run: () => {} })]);
    const second = menu([menuItem({ label: "B", run: () => {} })], { look: { base: "swa" } });
    expect([first.isOpen, second.isOpen, first.element.isConnected]).toEqual([false, true, false]);
  });

  it("close by Esc wherever the focus is, a press beside, their ×; not by a press on what opened them", () => {
    const page = document.body.appendChild(document.createElement("input"));
    const esc = menu([menuItem({ label: "A", run: () => {} })]);
    page.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    const pressed = menu([menuItem({ label: "A", run: () => {} })]);
    const at = document.body.lastElementChild!.previousElementSibling!;
    at.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    expect(pressed.isOpen).toBe(true);
    page.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    const crossed = menu([menuItem({ label: "A", run: () => {} })]);
    crossed.element.querySelector<HTMLElement>(".swl-menu-close")!.click();
    expect([esc.isOpen, pressed.isOpen, crossed.isOpen]).toEqual([false, false, false]);
  });

  it("are placed under their anchor, its right edge by the anchor's, held in the window, flipped over it where no room is under it", () => {
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(400);
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(300);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const height = this.classList.contains("swl-popup") ? 120 : 0;
      return { left: 0, top: 0, width: 200, height, right: 200, bottom: height, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    });
    const button = document.body.appendChild(document.createElement("button"));
    boxed(button, { left: 300, top: 100, width: 24, height: 20 });
    const under = showMenu(document, { look: LOOK, title: "T", entries: [], at: button });
    shown.push(under);
    expect([under.element.style.top, under.element.style.left]).toEqual(["124px", "124px"]);
    boxed(button, { left: 300, top: 250, width: 24, height: 20 });
    const over = showMenu(document, { look: LOOK, title: "T", entries: [], at: button });
    shown.push(over);
    expect(over.element.style.top).toBe(`${250 - 4 - 120}px`);
    const point = showMenu(document, { look: LOOK, title: "T", entries: [], at: { x: 390, y: 10 } });
    shown.push(point);
    expect([point.element.style.top, point.element.style.left]).toEqual(["10px", `${400 - 200 - 8}px`]);
    const sheet = showMenu(document, { look: LOOK, title: "T", entries: [], at: button, sheet: true });
    shown.push(sheet);
    expect([sheet.element.className, sheet.element.style.left, sheet.element.style.width, sheet.element.style.top]).toEqual(["swl-popup swl-menu swl-popup-sheet", "8px", "384px", `${300 - 8 - 120}px`]);
  });

  it("show a submenu in their place, focused", () => {
    const one = menu([menuItem({ label: "Type", submenu: true, run: () => {} })], { closesOnRun: false });
    one.show({ title: "Type", entries: [menuItem({ label: "Stars", checked: true, run: () => {} })], back: { icon: "<svg></svg>", run: () => {} } });
    expect([...one.element.querySelectorAll(".swl-menu-item")].map((item) => item.textContent)).toEqual(["Stars"]);
    expect(one.element.querySelector(".swl-menu-back")).not.toBeNull();
    expect(document.activeElement?.textContent).toBe("Stars");
  });

  it("are a companion where opened from a field's shadow root", () => {
    const host = document.body.appendChild(document.createElement("div"));
    const inner = host.attachShadow({ mode: "open" }).appendChild(document.createElement("button"));
    const one = showMenu(document, { look: LOOK, title: "File", entries: [], at: inner });
    shown.push(one);
    expect(one.element.hasAttribute(COMPANION_ATTRIBUTE)).toBe(true);
  });

  it("open from an element pressed, a second press closing; gone as its signal aborts", () => {
    const trigger = document.body.appendChild(document.createElement("button"));
    const abort = new AbortController();
    opensMenu(document, trigger, () => ({ look: LOOK, title: "More", entries: [menuItem({ label: "A", run: () => {} })] }), abort.signal);
    trigger.click();
    expect([trigger.getAttribute("aria-expanded"), stack.top.value?.kind]).toEqual(["true", "menu"]);
    trigger.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    trigger.click();
    expect([trigger.getAttribute("aria-expanded"), stack.top.value]).toEqual(["false", undefined]);
    trigger.click();
    abort.abort();
    expect(stack.top.value).toBeUndefined();
  });
});
