// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { COMPANION_ATTRIBUTE } from "../../../shared/editor.ts";
import { type MenuEntry, menuItem, menuSeparator } from "../../../shared/menu.tsx";
import { type Menu, opensMenu, prefersSheet, showMenu } from "./menu.tsx";
import { providePage } from "../page.ts";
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

/** What a change of a menu's state asked drawn (Preact draws it in a microtask: a task after it) */
const drawn = () => new Promise((resolve) => setTimeout(resolve, 0));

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
  it("draw MenuView in the plugin's box, on top of the stack as a menu, focused", () => {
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

  it("on a coarse pointer give the focus back to their anchor or field alone, never to what else had it (no keyboard raised)", () => {
    // (jsdom has no matchMedia: a finger's answer given)
    Object.defineProperty(window, "matchMedia", { configurable: true, value: (query: string) => ({ matches: query === "(pointer: coarse)" }) });
    try {
      const text = document.body.appendChild(document.createElement("textarea"));
      const choose = (one: Menu) => one.element.querySelector<HTMLElement>(".swl-menu-item")!.click();
      // The page's text focused, the anchor pressed (an opener holds the press): the focus is left at nothing
      text.focus();
      choose(menu([menuItem({ label: "Go", run: () => {} })]));
      expect(document.activeElement).toBe(document.body);
      text.focus();
      const escaped = menu([menuItem({ label: "Go", run: () => {} })]);
      escaped.element.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
      expect([escaped.isOpen, document.activeElement]).toEqual([false, document.body]);
      // The anchor focused (pressed by a key): back to it
      const opener = anchor();
      opener.focus();
      choose(showMenu(document, { look: LOOK, title: "Grid", at: opener, entries: [menuItem({ label: "Go", run: () => {} })] }));
      expect(document.activeElement).toBe(opener);
      // A field had it (a grid's cell edited, in an editor's shadow root): back to it, its editing kept
      const host = document.body.appendChild(document.createElement("div"));
      const field = host.attachShadow({ mode: "open" }).appendChild(document.createElement("textarea"));
      field.focus();
      choose(menu([menuItem({ label: "Go", run: () => {} })]));
      expect(host.shadowRoot!.activeElement).toBe(field);
      // An input in an overlay had it (a dialog's): back to it, the focus kept in the dialog
      const dialog = document.body.appendChild(document.createElement("div"));
      const input = dialog.appendChild(document.createElement("input"));
      const laid = stack.open(dialog, { kind: "dialog" });
      try {
        input.focus();
        choose(menu([menuItem({ label: "Go", run: () => {} })]));
        expect(document.activeElement).toBe(input);
      } finally {
        laid.close();
      }
    } finally {
      delete (window as Partial<Window>).matchMedia;
    }
  });

  it("opened by a mouse's press give the focus back to the page's editor on a window whose pointer is coarse (a touch screen's laptop); by a finger's, on one whose pointer is fine, to nothing", () => {
    const coarse = (matches: boolean) => Object.defineProperty(window, "matchMedia", { configurable: true, value: (query: string) => ({ matches: matches && query === "(pointer: coarse)" }) });
    try {
      const text = document.body.appendChild(document.createElement("textarea"));
      const choose = (one: Menu) => one.element.querySelector<HTMLElement>(".swl-menu-item")!.click();
      coarse(true);
      text.focus();
      document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "mouse" }));
      choose(menu([menuItem({ label: "Go", run: () => {} })]));
      expect(document.activeElement).toBe(text);
      coarse(false);
      document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }));
      text.focus();
      choose(menu([menuItem({ label: "Go", run: () => {} })]));
      expect(document.activeElement).toBe(document.body);
    } finally {
      delete (window as Partial<Window>).matchMedia;
      document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "" }));
    }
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

  it("close a popup of a plugin's own laid as one of them (`oneOpen`) as they open, but one they open from inside", () => {
    const popup = document.createElement("div");
    const inside = popup.appendChild(document.createElement("button"));
    boxed(inside, { left: 300, top: 100, width: 24, height: 20 });
    const laid = stack.open(popup, { kind: "menu", oneOpen: true });
    const within = menu([menuItem({ label: "A", run: () => {} })], { at: inside });
    expect([laid.isOpen, within.isOpen]).toEqual([true, true]);
    within.close();
    const elsewhere = menu([menuItem({ label: "B", run: () => {} })]);
    expect([laid.isOpen, elsewhere.isOpen]).toEqual([false, true]);
  });

  it("close by Esc wherever the focus is, a press beside, their ×; not by a press on what opened them", () => {
    const page = document.body.appendChild(document.createElement("input"));
    const esc = menu([menuItem({ label: "A", run: () => {} })]);
    page.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    const at = anchor();
    const pressed = showMenu(document, { look: LOOK, title: "Grid", entries: [menuItem({ label: "A", run: () => {} })], at });
    shown.push(pressed);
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
    // (A point with no room at its right: the menu leftwards from it, as a context menu)
    expect([point.element.style.top, point.element.style.left]).toEqual(["10px", `${390 - 200}px`]);
    const sheet = showMenu(document, { look: LOOK, title: "T", entries: [], at: button, sheet: true });
    shown.push(sheet);
    expect([sheet.element.className, sheet.element.style.left, sheet.element.style.width, sheet.element.style.top]).toEqual(["swl-popup swl-menu swl-popup-sheet", "8px", "384px", `${300 - 8 - 120}px`]);
  });

  it("are placed as their caller asks: from the anchor's left, centred under it, at its right, over it; by a box; in its classes, its values taken from the anchor; placed again by another anchor", () => {
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(400);
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(300);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const height = this.classList.contains("swl-menu") ? 120 : 0;
      return { left: 0, top: 0, width: 100, height, right: 100, bottom: height, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    });
    const button = document.body.appendChild(document.createElement("button"));
    boxed(button, { left: 100, top: 100, width: 40, height: 20 });
    button.style.setProperty("--swl-line", "red");
    const placed = (more: Partial<Parameters<typeof showMenu>[1]>) => {
      const one = showMenu(document, { look: LOOK, title: "T", entries: [], at: button, ...more });
      shown.push(one);
      return [one.element.style.left, one.element.style.top];
    };
    expect(placed({ placement: { align: "start" } })).toEqual(["100px", "124px"]);
    expect(placed({ placement: { align: "center" } })).toEqual(["70px", "124px"]);
    expect(placed({ placement: { side: "right" } })).toEqual(["144px", "100px"]);
    // (Over it, from its left: a tab's; under it where no room is over it)
    expect(placed({ placement: { side: "above", align: "start" }, at: { left: 100, top: 250, right: 140, bottom: 270 } })).toEqual(["100px", `${250 - 4 - 120}px`]);
    expect(placed({ placement: { side: "above", align: "start" } })).toEqual(["100px", "124px"]);
    // (At its right, near the bottom: moved up to be whole in the window)
    expect(placed({ placement: { side: "right" }, at: { left: 10, top: 250, right: 30, bottom: 270 } })).toEqual(["34px", `${300 - 120 - 8}px`]);
    const classed = showMenu(document, { look: LOOK, title: "T", entries: [], at: button, classes: "swl-floating swl-menu swl-visible", takes: ["--swl-line"] });
    shown.push(classed);
    expect([classed.element.className, classed.element.style.getPropertyValue("--swl-line")]).toEqual(["swl-floating swl-menu swl-visible", "red"]);
    classed.place({ x: 20, y: 30 });
    expect([classed.element.style.left, classed.element.style.top]).toEqual(["20px", "30px"]);
  });

  it("follow their anchor as the page scrolls where they ask, closed as it leaves the page", async () => {
    const button = anchor();
    const one = showMenu(document, { look: LOOK, title: "T", entries: [], at: button, follows: true });
    shown.push(one);
    const before = one.element.style.top;
    boxed(button, { left: 300, top: 40, width: 24, height: 20 });
    document.body.dispatchEvent(new Event("scroll"));
    await vi.waitFor(() => expect(one.element.style.top).toBe("64px"), { timeout: 5_000 });
    expect(before).toBe("124px");
    // (Its anchor out of the page: closed)
    button.remove();
    await vi.waitFor(() => expect(one.isOpen).toBe(false), { timeout: 5_000 });
  });

  it("handed on: placed by a box nothing closes them as their anchor leaves the page, then by another anchor kept and given the focus back as the first", async () => {
    const button = anchor();
    button.focus();
    const one = showMenu(document, { look: LOOK, title: "T", entries: [menuItem({ label: "A", run: () => {} })], at: button, follows: true });
    shown.push(one);
    one.place(button.getBoundingClientRect());
    button.remove();
    // (The anchor gone, the body changed again after: still open)
    document.body.append(document.createElement("div"));
    await new Promise((settled) => setTimeout(settled, 0));
    expect(one.isOpen).toBe(true);
    const next = anchor();
    boxed(next, { left: 300, top: 40, width: 24, height: 20 });
    one.place(next);
    expect(one.element.style.top).toBe("64px");
    // (A press on the new anchor is not beside it)
    next.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    next.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    expect(one.isOpen).toBe(true);
    // (Closed, the focus back to the anchor it is opened from now, the first gone)
    one.element.querySelector<HTMLElement>(".swl-menu-item")!.focus();
    one.close();
    expect(document.activeElement).toBe(next);
  });

  it("draw their content anew in place as it is updated: the same entries' nodes, the focus kept", async () => {
    const one = menu([menuItem({ label: "A", run: () => {} }), menuItem({ label: "B", run: () => {} })], { closesOnRun: false });
    const [a, b] = [...one.element.querySelectorAll<HTMLElement>(".swl-menu-item")];
    b!.focus();
    one.update({ title: "Grid", entries: [menuItem({ label: "A", run: () => {} }), menuItem({ label: "B", checked: true, run: () => {} })] });
    await drawn();
    const after = [...one.element.querySelectorAll<HTMLElement>(".swl-menu-item")];
    expect(after).toEqual([a, b]);
    expect(b!.getAttribute("aria-checked")).toBe("true");
    expect(document.activeElement).toBe(b);
  });

  it("close as Tab goes past their last control or Shift+Tab past their first, the focus back where it was; not within", () => {
    const opener = anchor();
    opener.focus();
    const one = showMenu(document, { look: LOOK, title: "T", entries: [menuItem({ label: "A", run: () => {} }), menuItem({ label: "B", run: () => {} })], at: opener });
    shown.push(one);
    const tab = (shift: boolean) => (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: shift, bubbles: true, cancelable: true }));
    const controls = [...one.element.querySelectorAll<HTMLElement>("button")];
    controls[1]!.focus();
    tab(false);
    expect(one.isOpen).toBe(true);
    controls[controls.length - 1]!.focus();
    tab(false);
    expect([one.isOpen, document.activeElement]).toEqual([false, opener]);
    const two = showMenu(document, { look: LOOK, title: "T", entries: [menuItem({ label: "A", run: () => {} })], at: opener });
    shown.push(two);
    two.element.querySelector<HTMLElement>("button")!.focus();
    tab(true);
    expect([two.isOpen, document.activeElement]).toEqual([false, opener]);
  });

  it("close as the focus goes elsewhere (another plugin's popup outside the stack), not into what opened them, what they keep or an overlay", () => {
    const opener = anchor();
    const kept = document.body.appendChild(document.createElement("button"));
    const elsewhere = document.body.appendChild(document.createElement("input"));
    const one = showMenu(document, { look: LOOK, title: "T", entries: [menuItem({ label: "A", run: () => {} })], at: opener, keeps: [kept] });
    shown.push(one);
    opener.focus();
    kept.focus();
    expect(one.isOpen).toBe(true);
    one.element.querySelector<HTMLElement>("button")!.focus();
    elsewhere.focus();
    expect(one.isOpen).toBe(false);
  });

  it("close as Shift+Tab is pressed on the menu itself, as it opened focused (its first control's edge too)", () => {
    const opener = anchor();
    opener.focus();
    const one = showMenu(document, { look: LOOK, title: "T", entries: [menuItem({ label: "A", run: () => {} })], at: opener });
    shown.push(one);
    const itself = one.element.querySelector<HTMLElement>("[role=menu]")!;
    expect(document.activeElement).toBe(itself);
    itself.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true, cancelable: true }));
    expect([one.isOpen, document.activeElement]).toEqual([false, opener]);
  });

  it("keep where they were scrolled as they are placed again, from their top as they show other content", async () => {
    const one = menu([menuItem({ label: "A", run: () => {} })]);
    one.element.scrollTop = 40;
    one.place();
    expect(one.element.scrollTop).toBe(40);
    one.show({ title: "B", entries: [menuItem({ label: "B", run: () => {} })] });
    await drawn();
    expect(one.element.scrollTop).toBe(0);
  });

  it("give the focus back to their anchor where nothing had it as they opened (a button a click left unfocused, Safari's)", () => {
    (document.activeElement as HTMLElement | null)?.blur();
    const opener = anchor();
    const one = showMenu(document, { look: LOOK, title: "T", entries: [menuItem({ label: "A", run: () => {} })], at: opener });
    one.element.querySelector<HTMLElement>("[role=menu]")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    expect([one.isOpen, document.activeElement]).toEqual([false, opener]);
  });

  it("are no finger's once a key is typed after a tap (a menu opened by a key gives the focus back to the page's editor)", () => {
    Object.defineProperty(window, "matchMedia", { configurable: true, value: () => ({ matches: false }) });
    try {
      const text = document.body.appendChild(document.createElement("textarea"));
      document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }));
      text.focus();
      text.dispatchEvent(new KeyboardEvent("keydown", { key: "m", bubbles: true }));
      const one = menu([menuItem({ label: "Go", run: () => {} })]);
      one.element.querySelector<HTMLElement>(".swl-menu-item")!.click();
      expect(document.activeElement).toBe(text);
    } finally {
      delete (window as Partial<Window>).matchMedia;
    }
  });

  it("by an anchor in the editor's area: never over the host's bar above that area (an anchor partly under it too), a tall one scrolled within the window, over the bar only where the room under it is too short", () => {
    providePage({ editorArea: { rect: () => new DOMRect(0, 50, 1200, 750), watch: () => () => {} } });
    try {
      vi.spyOn(window, "innerWidth", "get").mockReturnValue(1200);
      const high = (height: number) => vi.spyOn(window, "innerHeight", "get").mockReturnValue(height);
      high(800);
      // (The menu as tall as its content, or its max-height where one is set)
      let tall = 760;
      vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
        const height = this.classList.contains("swl-menu") ? Math.min(tall, parseFloat(this.style.maxHeight) || Infinity) : 0;
        return { left: 0, top: 0, width: 200, height, right: 200, bottom: height, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
      });
      const button = document.body.appendChild(document.createElement("button"));
      const placed = () => {
        const one = showMenu(document, { look: LOOK, title: "T", entries: [], at: button });
        shown.push(one);
        return one.element.style;
      };
      // Taller than the room under the bar: from under the bar to the window's bottom, scrolled (the window's whole
      // height without the area: 784)
      boxed(button, { left: 300, top: 400, width: 24, height: 20 });
      const scrolled = placed();
      expect([scrolled.top, scrolled.maxHeight, scrolled.overflowY]).toEqual(["58px", `${800 - 50 - 16}px`, "auto"]);
      // No room under it, room over it: over it (no bar in the way)
      tall = 200;
      boxed(button, { left: 300, top: 700, width: 24, height: 20 });
      expect(placed().top).toBe(`${700 - 4 - 200}px`);
      // No room under it, room over it only over the bar: held under the bar (36px, over the bar, without the area)
      high(400);
      boxed(button, { left: 300, top: 240, width: 24, height: 20 });
      expect(placed().top).toBe("192px");
      // Its anchor partly scrolled under the bar: still held under it (42px, over the bar, were it taken as outside)
      high(250);
      boxed(button, { left: 300, top: 40, width: 24, height: 20 });
      expect(placed().top).toBe("58px");
      // The room under the bar too short to use (a window made short): over the bar, the window's whole height its room
      high(180);
      boxed(button, { left: 300, top: 100, width: 24, height: 20 });
      const short = placed();
      expect([short.top, short.maxHeight, short.overflowY]).toEqual(["8px", `${180 - 16}px`, "auto"]);
      // The room under the bar short, but the menu fitting there whole: kept under it (16px, over the bar, were the room
      // alone judged)
      high(160);
      tall = 60;
      boxed(button, { left: 300, top: 80, width: 24, height: 20 });
      expect(placed().top).toBe("92px");
      // A point at the area's top edge is in the area: from it, scrolled in the room under the bar (12px, over it,
      // were it taken as outside)
      high(220);
      tall = 200;
      const point = showMenu(document, { look: LOOK, title: "T", entries: [], at: { x: 300, y: 50 } });
      shown.push(point);
      expect([point.element.style.top, point.element.style.maxHeight]).toEqual(["50px", `${220 - 50 - 16}px`]);
      // At its right, near the area's top: from under the bar
      high(800);
      const right = showMenu(document, { look: LOOK, title: "T", entries: [], at: { left: 10, top: 52, right: 30, bottom: 72 }, placement: { side: "right" } });
      shown.push(right);
      expect(right.element.style.top).toBe("58px");
    } finally {
      providePage({});
    }
  });

  it("flip where the room under their anchor keeps no 8 px from the window's edge, and hold that much from its top as they do", () => {
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(400);
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(300);
    let tall = 22;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const height = this.classList.contains("swl-popup") ? tall : 0;
      return { left: 0, top: 0, width: 200, height, right: 200, bottom: height, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    });
    const button = document.body.appendChild(document.createElement("button"));
    const placed = () => {
      const one = showMenu(document, { look: LOOK, title: "T", entries: [], at: button });
      shown.push(one);
      return one.element.style.top;
    };
    // Under it it would end at 296, 4 px from the window's bottom: over it (274 without the margin)
    boxed(button, { left: 300, top: 250, width: 24, height: 20 });
    expect(placed()).toBe(`${250 - 4 - 22}px`);
    // Over it it would start at 4 px from the window's top: not there, held in the window by the margin (4 without it)
    tall = 200;
    boxed(button, { left: 300, top: 208, width: 24, height: 20 });
    expect(placed()).toBe(`${300 - 200 - 8}px`);
  });

  it("show a submenu in their place, focused", async () => {
    const one = menu([menuItem({ label: "Type", submenu: true, run: () => {} })], { closesOnRun: false });
    one.show({ title: "Type", entries: [menuItem({ label: "Stars", checked: true, run: () => {} })], back: { icon: "<svg></svg>", run: () => {} } });
    await drawn();
    expect([...one.element.querySelectorAll(".swl-menu-item")].map((item) => item.textContent)).toEqual(["Stars"]);
    expect(one.element.querySelector(".swl-menu-back")).not.toBeNull();
    expect(document.activeElement?.textContent).toBe("Stars");
  });

  it("are a field's by their anchor in its shadow root, their opener (rule (d)), no companion's mark of their own", () => {
    const host = document.body.appendChild(document.createElement("div"));
    const inner = host.attachShadow({ mode: "open" }).appendChild(document.createElement("button"));
    const one = showMenu(document, { look: LOOK, title: "File", entries: [], at: inner });
    shown.push(one);
    expect(one.element.hasAttribute(COMPANION_ATTRIBUTE)).toBe(false);
    expect(stack.origin(one.element)).toBe(inner);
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

  it("keep open for an item opening a submenu, and a row's option that keeps it, the others closing it", async () => {
    const { menuSegmented } = await import("../../../shared/menu.tsx");
    let one: Menu;
    one = menu([
      menuItem({ label: "Type", submenu: true, run: () => one.show({ title: "Type", entries: [menuItem({ label: "Stars", run: () => {} })] }) }),
      menuSegmented({ label: "Width", options: [{ icon: "<svg></svg>", title: "Wider", keepsOpen: true, run: () => {} }, { icon: "<svg></svg>", title: "Full", run: () => {} }] }),
    ]);
    const options = () => [...one.element.querySelectorAll<HTMLElement>("[title='Wider'], [title='Full']")];
    options()[0]!.click();
    expect(one.isOpen).toBe(true);
    options()[1]!.click();
    expect(one.isOpen).toBe(false);
    one = menu([menuItem({ label: "Type", submenu: true, run: () => one.show({ title: "Type", entries: [menuItem({ label: "Stars", run: () => {} })] }) })]);
    one.element.querySelector<HTMLElement>(".swl-menu-item")!.click();
    await drawn();
    expect([one.isOpen, one.element.querySelector(".swl-menu-item")?.textContent]).toEqual([true, "Stars"]);
  });

  it("close the one open only where it is on top: one under a dialog it opened stays", () => {
    const first = menu([menuItem({ label: "A", run: () => {} })], { closesOnRun: false });
    const dialog = document.createElement("div");
    const over = stack.open(dialog, { kind: "dialog" });
    const second = menu([menuItem({ label: "B", run: () => {} })]);
    expect([first.isOpen, over.isOpen, second.isOpen]).toEqual([true, true, true]);
    over.close();
  });

  it("give the focus back to a field they were opened from, after a press beside too", () => {
    const host = document.body.appendChild(document.createElement("div"));
    const inner = host.attachShadow({ mode: "open" }).appendChild(document.createElement("input"));
    inner.focus();
    const one = showMenu(document, { look: LOOK, title: "File", entries: [], at: inner });
    shown.push(one);
    const page = document.body.appendChild(document.createElement("p"));
    page.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    expect([one.isOpen, host.shadowRoot!.activeElement]).toEqual([false, inner]);
  });

  it("lie over a plugin's element shown over the window outside the stack (a table in full screen)", () => {
    const full = document.body.appendChild(document.createElement("div"));
    full.setAttribute("data-silverware-over-window", "");
    const button = full.appendChild(document.createElement("button"));
    const one = showMenu(document, { look: LOOK, title: "T", entries: [], at: button });
    shown.push(one);
    expect(one.element.style.zIndex).toBe("calc(var(--sw-layer-sheet-panel) + 1)");
  });

  it("are a sheet where the window is narrow and its pointer coarse", () => {
    // (jsdom has no matchMedia: a browser's answer given)
    const matching = (matches: boolean) => Object.defineProperty(window, "matchMedia", { configurable: true, value: () => ({ matches }) });
    matching(true);
    expect(prefersSheet(window)).toBe(true);
    matching(false);
    expect(prefersSheet(window)).toBe(false);
    delete (window as Partial<Window>).matchMedia;
  });

  it("open by a touch ending on the trigger, not by one that moved (a scroll)", () => {
    const trigger = document.body.appendChild(document.createElement("button"));
    opensMenu(document, trigger, () => ({ look: LOOK, title: "More", entries: [] }));
    const touch = (type: string) => trigger.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
    touch("touchstart");
    touch("touchmove");
    touch("touchend");
    expect(stack.top.value).toBeUndefined();
    touch("touchstart");
    touch("touchend");
    expect(stack.top.value?.kind).toBe("menu");
    stack.top.value!.close();
  });

  it("are one open still where one stayed under a dialog: closing what was over it, the next closes it", () => {
    const first = menu([menuItem({ label: "A", run: () => {} })], { closesOnRun: false });
    const dialog = stack.open(document.createElement("div"), { kind: "dialog" });
    menu([menuItem({ label: "B", run: () => {} })]);
    dialog.close();
    expect(first.isOpen).toBe(true);
    menu([menuItem({ label: "C", run: () => {} })]);
    expect(first.isOpen).toBe(false);
  });

  it("are one open still after a chain over a dialog: a menu closing another gives back the one under the dialog", () => {
    const first = menu([menuItem({ label: "A", run: () => {} })], { closesOnRun: false });
    const dialog = stack.open(document.createElement("div"), { kind: "dialog" });
    menu([menuItem({ label: "B", run: () => {} })]);
    const third = menu([menuItem({ label: "C", run: () => {} })]);
    third.close();
    dialog.close();
    expect(first.isOpen).toBe(true);
    menu([menuItem({ label: "D", run: () => {} })]);
    expect(first.isOpen).toBe(false);
  });

  it("close by Esc on themselves, though their markup keeps every key from what holds them", () => {
    const one = menu([menuItem({ label: "A", run: () => {} })]);
    expect(one.element.contains(document.activeElement)).toBe(true);
    document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    expect(one.isOpen).toBe(false);
  });
});
