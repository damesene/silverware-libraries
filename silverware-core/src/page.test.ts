// @vitest-environment jsdom
import { computed, effect } from "@preact/signals";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CONTENT_SCALE } from "../../shared/contentscale.ts";
import { roomVariable } from "./room.ts";
import { editorAreaOf } from "./host/silverbullet/editorarea.ts";
import { navPanelsOf } from "./host/silverbullet/navpanels.ts";
import { syntaxModeOf } from "./host/silverbullet/syntaxmode.ts";
import { page, providePage } from "./page.ts";

/** The MutationObservers made from now on, and how many are observing */
function countObservers() {
  const Real = window.MutationObserver;
  let made = 0;
  let observing = 0;
  const Counting = class extends Real {
    #on = false;
    constructor(callback: MutationCallback) {
      super(callback);
      made++;
    }
    override observe(target: Node, options?: MutationObserverInit): void {
      if (!this.#on) observing++;
      this.#on = true;
      super.observe(target, options);
    }
    override disconnect(): void {
      if (this.#on) observing--;
      this.#on = false;
      super.disconnect();
    }
  };
  vi.stubGlobal("MutationObserver", Counting);
  window.MutationObserver = Counting;
  return {
    made: () => made,
    observing: () => observing,
    restore: () => {
      window.MutationObserver = Real;
      vi.unstubAllGlobals();
    },
  };
}

/** Subscribers of a signal, each counting what it was told after its first run */
function subscribers(read: () => unknown, count: number) {
  const told = Array.from({ length: count }, () => 0);
  const ends = told.map((_, i) => {
    let first = true;
    return effect(() => {
      read();
      if (first) first = false;
      else told[i]!++;
    });
  });
  return { told, end: () => ends.forEach((end) => end()) };
}

/** A panel as SilverBullet's navigator, at a place on screen (jsdom lays nothing out) */
function panel(left: number, right: number): HTMLElement {
  const element = document.createElement("div");
  element.className = "sb-nav-root sb-nav-root-lhs";
  element.getBoundingClientRect = () => new DOMRect(left, 0, right - left, 800);
  document.body.append(element);
  return element;
}

const macrotask = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(() => {
  providePage({});
  document.body.replaceChildren();
  document.documentElement.removeAttribute("style");
});

describe("the panels over the page", () => {
  it("are none without a binding: the view whole, none over the page", () => {
    const view = { left: 0, right: 412, top: 56, bottom: 794 };
    expect(page.panels.beside(view)).toEqual(view);
    expect(page.panels.overPage()).toBe(false);
  });

  it("are measured by the binding when asked", () => {
    providePage({ panels: navPanelsOf(document) });
    const view = { left: 0, right: 412, top: 56, bottom: 794 };
    panel(0, 368);
    expect(page.panels.beside(view)).toEqual({ ...view, left: 368 });
  });

  it("are watched by one observer for three subscribers, started by the first and stopped after the last", async () => {
    const observers = countObservers();
    try {
      providePage({ panels: navPanelsOf(document) });
      expect(observers.made()).toBe(0);
      const three = subscribers(() => page.panels.changed.value, 3);
      expect(observers.made()).toBe(1);
      expect(observers.observing()).toBe(1);
      const one = panel(0, 368);
      await vi.waitFor(() => expect(three.told).toEqual([1, 1, 1]));
      one.remove();
      await vi.waitFor(() => expect(three.told).toEqual([2, 2, 2]));
      three.end();
      expect(observers.observing()).toBe(0);
      panel(0, 368);
      await macrotask();
      expect(three.told).toEqual([2, 2, 2]);
    } finally {
      observers.restore();
    }
  });

  it("watch the binding handed while they are watched", async () => {
    const told = vi.fn();
    const end = page.panels.changed.subscribe(told);
    expect(told).toHaveBeenCalledTimes(1);
    providePage({ panels: navPanelsOf(document) });
    panel(0, 368);
    await vi.waitFor(() => expect(told).toHaveBeenCalledTimes(2));
    end();
  });
});

describe("the editor's area", () => {
  /** SilverBullet's editor, its box on screen */
  function editor(): HTMLElement {
    const element = Object.assign(document.createElement("div"), { id: "sb-editor" });
    element.getBoundingClientRect = () => new DOMRect(10, 50, 600, 700);
    document.body.append(element);
    return element;
  }

  it("is none without a binding, or without an editor", () => {
    expect(page.editor.rect()).toBeUndefined();
    expect(page.editor.sheetArea().rect()).toBeUndefined();
    providePage({ editorArea: editorAreaOf(document) });
    expect(page.editor.rect()).toBeUndefined();
  });

  it("is the editor's box inside its padding", () => {
    providePage({ editorArea: editorAreaOf(document) });
    editor().style.paddingBottom = "40px";
    const rect = page.editor.sheetArea().rect()!;
    expect([rect.left, rect.top, rect.width, rect.height]).toEqual([10, 50, 600, 660]);
  });

  it("is told once a frame however often the root's style changes, to the sheet's area as to the signal, and not as its watch starts", async () => {
    providePage({ editorArea: editorAreaOf(document) });
    editor();
    const listener = vi.fn();
    const end = page.editor.sheetArea().watch(listener);
    expect(listener).not.toHaveBeenCalled();
    const before = page.editor.changed.peek();
    // (Two changes told to the observer apart, each in a microtask of its own, within one frame)
    document.documentElement.style.setProperty("--x", "1");
    await Promise.resolve();
    document.documentElement.style.setProperty("--x", "2");
    await Promise.resolve();
    await vi.waitFor(() => expect(listener).toHaveBeenCalled());
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(page.editor.changed.peek() - before).toBe(1);
    end();
    document.documentElement.style.setProperty("--x", "4");
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(page.editor.changed.peek() - before).toBe(1);
  });
});

describe("the room and the content's scale", () => {
  it("are written on the root as variables, and read back", () => {
    page.setRoom("bottom", 48);
    expect(document.documentElement.style.getPropertyValue(roomVariable("bottom"))).toBe("48px");
    expect(page.room.bottom.value).toBe(48);
    page.setRoom("bottom", undefined);
    expect(document.documentElement.style.getPropertyValue(roomVariable("bottom"))).toBe("");
    expect(page.room.bottom.value).toBeUndefined();
    page.setContentScale(1.23456);
    expect(document.documentElement.style.getPropertyValue(CONTENT_SCALE)).toBe("1.2346");
    expect(page.contentScale.value).toBe(1.2346);
    page.setContentScale(1);
    expect(document.documentElement.style.getPropertyValue(CONTENT_SCALE)).toBe("");
    expect(page.contentScale.value).toBe(1);
  });

  it("follow a variable another script sets within a microtask, read bare, derived or watched", async () => {
    const doubled = computed(() => page.contentScale.value * 2);
    expect(doubled.value).toBe(2);
    document.documentElement.style.setProperty(CONTENT_SCALE, "1.5");
    await Promise.resolve();
    expect(page.contentScale.value).toBe(1.5);
    // (A computed with no subscriber, read bare: not one of before)
    expect(doubled.value).toBe(3);
    const told: (number | undefined)[] = [];
    const end = page.room.top.subscribe((px) => told.push(px));
    document.documentElement.style.setProperty(roomVariable("top"), "120px");
    await Promise.resolve();
    expect(told).toEqual([undefined, 120]);
    page.setRoom("top", 80);
    expect(told).toEqual([undefined, 120, 80]);
    end();
  });

  it("are followed by the one observer of the root's style the core started, none made for subscribers", async () => {
    const observers = countObservers();
    try {
      const ends = [page.room.top.subscribe(() => {}), page.room.bottom.subscribe(() => {}), page.contentScale.subscribe(() => {})];
      const one = subscribers(() => page.contentScale.value, 1);
      expect(observers.made()).toBe(0);
      document.documentElement.style.setProperty(CONTENT_SCALE, "2");
      await vi.waitFor(() => expect(one.told).toEqual([1]));
      ends.forEach((end) => end());
      one.end();
      // (Nothing watching: followed all the same)
      document.documentElement.style.setProperty(CONTENT_SCALE, "3");
      await Promise.resolve();
      expect(page.contentScale.value).toBe(3);
    } finally {
      observers.restore();
    }
  });
});

describe("the markdown shown as written", () => {
  it("is asked of SilverBullet by one watcher for every follower: as its widgets are drawn anew, a burst once still, and as a press in the text comes", async () => {
    const observers = countObservers();
    try {
      let on = true;
      const asked = vi.fn(async () => on);
      providePage({ syntaxMode: syntaxModeOf(document, asked) });
      const two = subscribers(() => page.syntaxMode.value, 2);
      expect(observers.observing()).toBe(1);
      await vi.waitFor(() => expect(page.syntaxMode.value).toBe(true));
      expect(asked).toHaveBeenCalledWith("markdownSyntaxRendering");
      // (Switching the mode rebuilds the editor: its widgets drawn anew)
      on = false;
      for (let i = 0; i < 3; i++) document.body.append(Object.assign(document.createElement("div"), { className: "sb-inline-content" }));
      await vi.waitFor(() => expect(page.syntaxMode.value).toBe(false));
      expect(two.told).toEqual([2, 2]);
      // A press in the text asks again
      on = true;
      const text = Object.assign(document.createElement("div"), { className: "cm-content" });
      document.body.append(Object.assign(document.createElement("div"), { id: "sb-main" }));
      document.querySelector("#sb-main")!.append(text);
      text.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      await vi.waitFor(() => expect(page.syntaxMode.value).toBe(true));
      two.end();
      expect(observers.observing()).toBe(0);
    } finally {
      observers.restore();
    }
  });

  it("is off where the binding cannot tell, or there is none", async () => {
    providePage({ syntaxMode: syntaxModeOf(document, () => Promise.reject(new Error("no such option"))) });
    const end = page.syntaxMode.subscribe(() => undefined);
    await macrotask();
    expect(page.syntaxMode.value).toBe(false);
    end();
  });
});
