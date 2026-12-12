// @vitest-environment jsdom
import { effect } from "@preact/signals";
import { afterEach, describe, expect, it, vi } from "vitest";
import { COMPANION_ATTRIBUTE } from "../../../shared/editor.ts";
import { LAYERS, layerVariable } from "./layers.ts";
import { OVER_WINDOW_ATTRIBUTE } from "../../../shared/overwindow.ts";
import { SIDE_PANEL_ATTRIBUTE } from "./sidepanelmark.ts";
import { overlaysSideOf } from "../host/silverbullet/overlays.ts";
import { ENDED_MS, marks } from "./marks.ts";
import { type Overlay, type OverlayOptions, provideOverlays, stack } from "./stack.ts";

const made: Overlay[] = [];

/** An overlay of a caller's: a box with a field and a button, laid in the stack */
function overlay(options: OverlayOptions, name = "box"): Overlay & { field: HTMLInputElement; button: HTMLButtonElement } {
  const element = document.createElement("div");
  element.className = name;
  const field = document.createElement("input");
  const button = document.createElement("button");
  element.append(field, button);
  const opened = stack.open(element, options);
  made.push(opened);
  return Object.assign(opened, { field, button });
}

function key(target: Element, key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, composed: true, ...init });
  target.dispatchEvent(event);
  return event;
}

function press(target: Element): PointerEvent {
  const event = new PointerEvent("pointerdown", { bubbles: true, cancelable: true, composed: true });
  target.dispatchEvent(event);
  return event;
}

afterEach(() => {
  for (const one of made.splice(0)) one.close();
  provideOverlays(undefined);
  document.body.innerHTML = "";
});

describe("the overlays' stack", () => {
  it("sets every layer's variable as it is evaluated", () => {
    for (const [layer, z] of Object.entries(LAYERS)) expect(document.documentElement.style.getPropertyValue(layerVariable(layer as keyof typeof LAYERS))).toBe(String(z));
  });

  it("lays an overlay in the body on top, and takes it out as it closes, told once", () => {
    const closed = vi.fn();
    const one = overlay({ kind: "menu", closed });
    expect(one.element.parentElement).toBe(document.body);
    expect([one.isOpen, one.onTop, stack.top.value, stack.count.value]).toEqual([true, true, one, 1]);
    one.close();
    one.close();
    expect([one.isOpen, one.element.isConnected, stack.top.value, stack.count.value]).toEqual([false, false, undefined, 0]);
    expect(closed).toHaveBeenCalledOnce();
  });

  it("orders the layers by the place in the stack: a menu over a dialog, a dialog over that; alone, its own layer and no inline z-index", () => {
    const dialog = overlay({ kind: "dialog" });
    const menu = overlay({ kind: "menu" });
    const second = overlay({ kind: "dialog" });
    expect([dialog.z, menu.z, second.z]).toEqual([LAYERS.dialog, LAYERS.dialog + 1, LAYERS.dialog + 2]);
    expect([dialog.element.style.zIndex, menu.element.style.zIndex, second.element.style.zIndex]).toEqual(["", "101", "102"]);
    second.close();
    menu.close();
    const alone = overlay({ kind: "menu" });
    expect([dialog.z, alone.z, alone.element.style.zIndex]).toEqual([LAYERS.dialog, LAYERS.dialog + 1, "101"]);
    dialog.close();
    // (The one under it gone: closed with it, as an overlay closes those over it)
    expect(alone.isOpen).toBe(false);
  });

  it("lays what opens over a sheet over the sheet's own panels too", () => {
    const sheet = overlay({ kind: "sheet" });
    const menu = overlay({ kind: "menu" });
    expect([sheet.z, menu.z]).toEqual([LAYERS.sheet, LAYERS.sheetPanel + 1]);
  });

  it("gives Esc to the top one alone, wherever in the stack it is pressed", () => {
    const first = overlay({ kind: "dialog" });
    const second = overlay({ kind: "menu" });
    key(first.field, "Escape");
    expect([first.isOpen, second.isOpen]).toEqual([true, false]);
    const event = key(first.field, "Escape");
    expect([first.isOpen, event.defaultPrevented]).toEqual([false, true]);
  });

  it("leaves Esc to what has the focus first: one whose default it prevented is not the overlay's", () => {
    const one = overlay({ kind: "dialog" });
    one.field.addEventListener("keydown", (event) => event.preventDefault());
    key(one.field, "Escape");
    expect(one.isOpen).toBe(true);
  });

  it("runs its own Esc where it gives one, else closes", () => {
    const escape = vi.fn();
    const one = overlay({ kind: "dialog", escape });
    key(one.button, "Escape");
    expect([escape.mock.calls.length, one.isOpen]).toEqual([1, true]);
  });

  it("takes Esc from anywhere for a top one asking for it, and from within the stack alone otherwise", () => {
    const outside = document.body.appendChild(document.createElement("input"));
    const one = overlay({ kind: "dialog" });
    key(outside, "Escape");
    expect(one.isOpen).toBe(true);
    const menu = overlay({ kind: "menu", escapeAnywhere: true });
    const seen = vi.fn();
    document.addEventListener("keydown", seen);
    key(outside, "Escape");
    document.removeEventListener("keydown", seen);
    expect([menu.isOpen, one.isOpen, seen.mock.calls.length]).toEqual([false, true, 0]);
  });

  it("leaves an Esc anywhere to a field of ours outside the stack first (a cell's being edited): one it takes is its alone, one it leaves closes the top one; the page's editor none of ours", () => {
    const menu = overlay({ kind: "sheet", escapeAnywhere: true });
    const cell = document.body.appendChild(document.createElement("textarea"));
    const ends = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
    };
    cell.addEventListener("keydown", ends);
    cell.focus();
    key(cell, "Escape");
    expect(menu.isOpen).toBe(true);
    // (Left by the field: the top one's as it reaches the window)
    cell.removeEventListener("keydown", ends);
    key(cell, "Escape");
    expect(menu.isOpen).toBe(false);
    // The host's page's editor (an editable element, but no field of ours): the top one's at once
    const sheet = overlay({ kind: "sheet", escapeAnywhere: true });
    const page = Object.assign(document.body.appendChild(document.createElement("div")), { contentEditable: "true", tabIndex: 0 });
    provideOverlays({ ownsNode: () => false, isPageEditor: (node) => node === page });
    page.addEventListener("keydown", ends);
    page.focus();
    key(page, "Escape");
    expect(sheet.isOpen).toBe(false);
  });

  it("gives an Esc to an overlay opened from the field outside the stack the focus is in (a list over a grid's cell), the field kept edited; not to one opened from what holds it, keeping it or not", () => {
    const cell = document.body.appendChild(document.createElement("textarea"));
    const leaves = vi.fn();
    cell.addEventListener("keydown", (event) => event.key === "Escape" && leaves());
    cell.focus();
    const list = overlay({ kind: "menu", escapeAnywhere: true });
    key(cell, "Escape");
    expect([list.isOpen, leaves.mock.calls.length]).toEqual([false, 0]);
    // (A menu's shape: its anchor holding the field, its opener and kept: the field's first, as the anchor is no part of it)
    const bar = document.body.appendChild(document.createElement("div"));
    bar.append(cell);
    cell.focus();
    const anchored = overlay({ kind: "menu", escapeAnywhere: true, opener: bar, keeps: [bar] });
    key(cell, "Escape");
    expect([anchored.isOpen, leaves.mock.calls.length]).toEqual([false, 1]);
    // (One opened elsewhere keeping what holds the field: the field's first, what it keeps not counted)
    const keeping = overlay({ kind: "menu", escapeAnywhere: true, opener: document.body.appendChild(document.createElement("button")), keeps: [bar] });
    cell.focus();
    key(cell, "Escape");
    expect([keeping.isOpen, leaves.mock.calls.length]).toEqual([false, 2]);
    // (One opened from what holds the field, a page's editor a cell is drawn in: the field's first)
    const holder = overlay({ kind: "menu", escapeAnywhere: true, opener: bar });
    cell.focus();
    key(cell, "Escape");
    expect([holder.isOpen, leaves.mock.calls.length]).toEqual([false, 3]);
    // (One opened from elsewhere: the field's first)
    const other = overlay({ kind: "menu", escapeAnywhere: true, opener: document.body.appendChild(document.createElement("button")) });
    cell.focus();
    key(cell, "Escape");
    expect([other.isOpen, leaves.mock.calls.length]).toEqual([false, 4]);
  });

  it("gives an Esc to an overlay opened at a companion of an editor (a handle's box) or from its field's host, the focus in a field in a shadow root", () => {
    const host = document.body.appendChild(document.createElement("div"));
    const shadow = host.attachShadow({ mode: "open" });
    const content = Object.assign(document.createElement("div"), { contentEditable: "true", tabIndex: 0 });
    shadow.append(content);
    const leaves = vi.fn();
    content.addEventListener("keydown", (event) => event.key === "Escape" && leaves());
    // (jsdom has no isContentEditable: the element taken as editable as a browser takes it)
    Object.defineProperty(content, "isContentEditable", { value: true });
    const box = document.body.appendChild(document.createElement("div"));
    box.setAttribute(COMPANION_ATTRIBUTE, "");
    content.focus();
    const menu = overlay({ kind: "menu", escapeAnywhere: true, opener: box, keeps: [box] });
    key(content, "Escape");
    expect([menu.isOpen, leaves.mock.calls.length]).toEqual([false, 0]);
    // (From the field's host: an editor's content drawn anew keeps it)
    content.focus();
    const fromHost = overlay({ kind: "menu", escapeAnywhere: true, opener: host });
    key(content, "Escape");
    expect([fromHost.isOpen, leaves.mock.calls.length]).toEqual([false, 0]);
  });

  it("tells a key kept in an overlay to the host's side (told once whichever surface tells it: shared/silverbullet/keptkeys.ts)", () => {
    const told: string[] = [];
    provideOverlays({ ownsNode: () => false, keyKept: (event) => void told.push(event.key) });
    const one = overlay({ kind: "dialog" });
    key(one.field, "k", { ctrlKey: true });
    expect(told).toEqual(["k"]);
  });

  it("keeps every key typed in an overlay from the host (no listener of the document hears it)", () => {
    const one = overlay({ kind: "dialog" });
    const heard = vi.fn();
    document.addEventListener("keydown", heard);
    document.addEventListener("keyup", heard);
    key(one.field, "k", { ctrlKey: true });
    one.field.dispatchEvent(new KeyboardEvent("keyup", { key: "k", bubbles: true }));
    document.removeEventListener("keydown", heard);
    document.removeEventListener("keyup", heard);
    expect(heard).not.toHaveBeenCalled();
  });

  it("keeps Tab within the top one where it asks", () => {
    const one = overlay({ kind: "dialog", tabWithin: true });
    // (jsdom lays nothing out: every element has no offsetParent; given one, as a browser does to what is shown)
    for (const el of [one.field, one.button]) Object.defineProperty(el, "offsetParent", { get: () => document.body });
    one.button.focus();
    expect(key(one.button, "Tab").defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(one.field);
    expect(key(one.field, "Tab", { shiftKey: true }).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(one.button);
    const loose = overlay({ kind: "menu" });
    for (const el of [loose.field, loose.button]) Object.defineProperty(el, "offsetParent", { get: () => document.body });
    loose.button.focus();
    expect(key(loose.button, "Tab").defaultPrevented).toBe(false);
  });

  it("keeps Tab within a dialog under an overlay asking nothing, laid in it (an option's colors in its flow), where the focus is in the dialog", () => {
    const dialog = overlay({ kind: "dialog", tabWithin: true });
    const inner = document.createElement("div");
    const swatch = inner.appendChild(document.createElement("button"));
    dialog.element.insertBefore(inner, dialog.button);
    const colors = stack.open(inner, { kind: "menu" });
    made.push(colors);
    expect(stack.top.value).toBe(colors);
    for (const el of [dialog.field, swatch, dialog.button]) Object.defineProperty(el, "offsetParent", { get: () => document.body });
    dialog.button.focus();
    expect(key(dialog.button, "Tab").defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(dialog.field);
    // (From within the one laid in it too: the dialog's stops, the swatch among them)
    swatch.focus();
    expect(key(swatch, "Tab").defaultPrevented).toBe(false);
    dialog.button.focus();
    expect(key(dialog.field, "Tab", { shiftKey: true }).defaultPrevented).toBe(false);
    dialog.field.focus();
    expect(key(dialog.field, "Tab", { shiftKey: true }).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(dialog.button);
    // (A dialog over it asks for itself: the one under it keeps no Tab)
    const over = overlay({ kind: "dialog", tabWithin: true }, "over");
    dialog.button.focus();
    expect(key(dialog.button, "Tab").defaultPrevented).toBe(false);
    over.close();
  });

  it("closes one asking it as a press beside ends, at its click, not as it begins (an overlay in a flow); a press given up closes nothing", () => {
    const page = document.body.appendChild(document.createElement("p"));
    const one = overlay({ kind: "menu", besideOnRelease: true });
    press(page);
    expect(one.isOpen).toBe(true);
    page.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, cancelable: true }));
    // (A tap's click comes after the finger is up: the overlay still there until it does)
    expect(one.isOpen).toBe(true);
    const seen: boolean[] = [];
    page.addEventListener("click", () => seen.push(one.isOpen), { once: true });
    page.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));
    // (Gone before the click reaches its target, hit while it was there)
    expect([one.isOpen, seen]).toEqual([false, [false]]);
    const two = overlay({ kind: "menu", besideOnRelease: true });
    press(page);
    page.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true }));
    page.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, cancelable: true }));
    expect(two.isOpen).toBe(true);
    // (A press in it is none beside it, ended or not)
    press(two.button);
    two.button.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, cancelable: true }));
    two.button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));
    expect(two.isOpen).toBe(true);
  });

  it("closes one asking it at once where the press sends no click (a button not the primary one); a click never come, the next press decides alone", () => {
    const page = document.body.appendChild(document.createElement("p"));
    const one = overlay({ kind: "menu", besideOnRelease: true });
    page.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, button: 2 }));
    expect(one.isOpen).toBe(true);
    page.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, cancelable: true, button: 2 }));
    expect(one.isOpen).toBe(false);
    // (Ended beside it, no click: a press in it then closes nothing, the overlay never gone under that press)
    const two = overlay({ kind: "menu", besideOnRelease: true });
    press(page);
    page.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, cancelable: true }));
    press(two.button);
    two.button.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, cancelable: true }));
    two.button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));
    expect(two.isOpen).toBe(true);
    // (A press beside it then: followed as the first, closed at its own click alone; what is under it, the one in the
    // stack under it, not closed by the same press)
    const under = overlay({ kind: "dialog" }, "under");
    const three = overlay({ kind: "menu", besideOnRelease: true });
    press(page);
    page.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, cancelable: true }));
    press(under.button);
    expect([three.isOpen, under.isOpen]).toEqual([true, true]);
    under.button.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, cancelable: true }));
    under.button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));
    expect([three.isOpen, under.isOpen]).toEqual([false, true]);
    // (A click no press sent, a key's on a control in it, never closes it, nor a click landing in it)
    const four = overlay({ kind: "menu", besideOnRelease: true });
    press(page);
    page.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, cancelable: true }));
    four.button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 0 }));
    expect(four.isOpen).toBe(true);
    // (The press's own click beside it after that one: still followed, it closes it)
    page.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));
    expect(four.isOpen).toBe(false);
    const five = overlay({ kind: "menu", besideOnRelease: true });
    press(page);
    page.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, cancelable: true }));
    five.button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));
    expect(five.isOpen).toBe(true);
    // (A key typed: the press over, a click after it none of its)
    press(page);
    page.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, cancelable: true }));
    key(five.field, "a");
    page.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));
    expect(five.isOpen).toBe(true);
  });

  it("closes the top one alone on a press beside it; a press on another overlay of the stack is beside the top one, not that one", () => {
    const page = document.body.appendChild(document.createElement("p"));
    const first = overlay({ kind: "sheet" });
    const second = overlay({ kind: "menu" });
    press(first.button);
    expect([first.isOpen, second.isOpen]).toEqual([true, false]);
    const third = overlay({ kind: "menu" });
    press(third.button);
    expect(third.isOpen).toBe(true);
    press(page);
    expect([first.isOpen, third.isOpen]).toEqual([true, false]);
    press(page);
    expect(first.isOpen).toBe(false);
  });

  it("hears no press in what it keeps (its opener), in a companion where a field's, a dialog element or the host's own elements", () => {
    // (Opened from a field: an editor's, in its shadow root)
    const field = document.body.appendChild(document.createElement("div")).attachShadow({ mode: "open" }).appendChild(document.createElement("textarea"));
    const opener = document.body.appendChild(document.createElement("button"));
    const companion = document.body.appendChild(document.createElement("div"));
    companion.setAttribute(COMPANION_ATTRIBUTE, "");
    const native = document.body.appendChild(document.createElement("dialog"));
    document.body.insertAdjacentHTML("beforeend", `<div class="sb-notifications"><div class="sb-notification"><button>OK</button></div></div>`);
    const notification = document.querySelector<HTMLElement>(".sb-notification button")!;
    provideOverlays(overlaysSideOf());
    const one = overlay({ kind: "menu", keeps: [opener], opener: field });
    for (const at of [opener, companion, native, notification]) press(at);
    expect(one.isOpen).toBe(true);
    provideOverlays(undefined);
    press(notification);
    expect(one.isOpen).toBe(false);
    // Opened elsewhere (a database's ⋯ in the page): a press on a companion (the toolbar) is beside it
    const elsewhere = overlay({ kind: "menu", keeps: [opener], opener });
    press(companion);
    expect(elsewhere.isOpen).toBe(false);
    // But not where the focus is in a field inside it (a menu holding an editor: the toolbar acts on it)
    const holding = overlay({ kind: "menu", opener });
    const inside = holding.element.appendChild(document.createElement("div")).attachShadow({ mode: "open" }).appendChild(document.createElement("textarea"));
    inside.focus();
    press(companion);
    expect(holding.isOpen).toBe(true);
    holding.close();
    // Nor for a sheet (a side panel beside the page: the bar's chrome over both), the focus anywhere; a press on the page is
    const peek = overlay({ kind: "sheet", opener });
    peek.field.focus();
    press(companion);
    peek.field.blur();
    press(companion);
    expect(peek.isOpen).toBe(true);
    press(document.body.appendChild(document.createElement("p")));
    expect(peek.isOpen).toBe(false);
  });

  it("runs its own press beside where it gives one, and none where it asks for none", () => {
    const page = document.body.appendChild(document.createElement("p"));
    const beside = vi.fn();
    const one = overlay({ kind: "sheet", beside });
    press(page);
    expect([beside.mock.calls.length, one.isOpen]).toEqual([1, true]);
    one.close();
    const kept = overlay({ kind: "sheet", beside: "none" });
    press(page);
    expect(kept.isOpen).toBe(true);
  });

  it("gives the focus back where it was as it opened, in the one under it too; a focus moved elsewhere stays", () => {
    const outside = document.body.appendChild(document.createElement("input"));
    outside.focus();
    const first = overlay({ kind: "dialog" });
    first.field.focus();
    const second = overlay({ kind: "menu" });
    second.button.focus();
    second.close();
    expect(document.activeElement).toBe(first.field);
    first.close();
    expect(document.activeElement).toBe(outside);
    const third = overlay({ kind: "menu" });
    third.field.focus();
    const elsewhere = document.body.appendChild(document.createElement("input"));
    elsewhere.focus();
    third.close();
    expect(document.activeElement).toBe(elsewhere);
  });

  it("closes the overlays over one closed first, the focus back down the stack", () => {
    const outside = document.body.appendChild(document.createElement("input"));
    outside.focus();
    const order: string[] = [];
    const first = overlay({ kind: "dialog", closed: () => order.push("first") });
    first.field.focus();
    overlay({ kind: "menu", closed: () => order.push("second") }).button.focus();
    first.close();
    expect(order).toEqual(["second", "first"]);
    expect(document.activeElement).toBe(outside);
  });

  it("puts one aside out of the order: its Esc its own, the top one the one under it, presses not its", () => {
    const page = document.body.appendChild(document.createElement("p"));
    const under = overlay({ kind: "sheet" });
    const back = vi.fn();
    const aside = overlay({ kind: "dialog", escape: back });
    aside.setAside(true);
    expect([stack.top.value, aside.onTop, aside.z]).toEqual([under, false, LAYERS.dialog]);
    key(aside.button, "Escape");
    expect([back.mock.calls.length, under.isOpen]).toEqual([1, true]);
    const menu = overlay({ kind: "menu" });
    expect(menu.z).toBe(LAYERS.sheetPanel + 1);
    press(page);
    expect([menu.isOpen, aside.isOpen, under.isOpen]).toEqual([false, true, true]);
    aside.setAside(false);
    expect(stack.top.value).toBe(aside);
  });

  it("marks one shown over the window or a side panel as it asks, the marks' signals following them", async () => {
    const seen: [boolean, boolean][] = [];
    const stop = effect(() => void seen.push([marks.overWindow.value, marks.sidePanel.value]));
    const panel = overlay({ kind: "sheet", sidePanel: true, overWindow: true });
    expect([panel.element.hasAttribute(SIDE_PANEL_ATTRIBUTE), panel.element.hasAttribute(OVER_WINDOW_ATTRIBUTE)]).toEqual([true, true]);
    await vi.waitFor(() => expect(seen.at(-1)).toEqual([true, true]), { timeout: 5_000 });
    panel.close();
    await vi.waitFor(() => expect(seen.at(-1)).toEqual([false, false]), { timeout: 5_000 });
    // (Its end told a moment after the last went: an element drawn anew is not an end)
    expect(ENDED_MS).toBeGreaterThan(0);
    stop();
    // A plugin's own mark (a table in full screen) alike, read bare
    const own = document.body.appendChild(document.createElement("div"));
    own.setAttribute(OVER_WINDOW_ATTRIBUTE, "");
    await vi.waitFor(() => expect(marks.overWindow.value).toBe(true), { timeout: 5_000 });
  });
  it("keeps one opened from what another's closing tells, and tells every one closed though one fails", () => {
    let later: Overlay | undefined;
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const told = vi.fn();
    const first = overlay({ kind: "dialog", closed: told });
    overlay({ kind: "menu", closed: () => {
      later = overlay({ kind: "dialog" });
      throw new Error("a caller's");
    } });
    first.close();
    expect([later?.isOpen, stack.top.value, told.mock.calls.length, errors.mock.calls.length]).toEqual([true, later, 1, 1]);
    errors.mockRestore();
  });

  it("leaves Esc anywhere to the host's prompt, a dialog element, and to a composition", () => {
    document.body.insertAdjacentHTML("beforeend", `<div class="sb-modal-box"><input class="prompt"></div><dialog open><input class="native"></dialog><div ${COMPANION_ATTRIBUTE}><input class="companion"></div>`);
    provideOverlays(overlaysSideOf());
    const menu = overlay({ kind: "menu", escapeAnywhere: true });
    for (const at of [".prompt", ".native"]) expect(key(document.querySelector(at)!, "Escape").defaultPrevented, at).toBe(false);
    key(menu.field, "Escape", { isComposing: true });
    expect(menu.isOpen).toBe(true);
    const outside = document.body.appendChild(document.createElement("input"));
    key(outside, "Escape", { isComposing: true });
    expect(menu.isOpen).toBe(true);
  });

  it("lays an element once: opened again, the overlay it is", () => {
    const one = overlay({ kind: "menu" });
    expect(stack.open(one.element, { kind: "dialog" })).toBe(one);
    expect(stack.count.value).toBe(1);
  });

  it("puts the caret of an editable element back as its focus is, where a field in it took the selection; not where its node went", () => {
    const editor = document.body.appendChild(document.createElement("div"));
    editor.contentEditable = "true";
    editor.tabIndex = 0;
    editor.innerHTML = "<p>Hello there</p><p>More</p>";
    const at = (node: Node, offset: number) => getSelection()!.setBaseAndExtent(node, offset, node, offset);
    const text = editor.firstChild!.firstChild!;
    editor.focus();
    at(text, 5);
    // (The selection as the editor is focused: what a browser keeps where it lies in it, and an editor reads)
    let seen: [Node | null, number] | undefined;
    editor.focus = (options?: FocusOptions) => {
      seen = [getSelection()!.anchorNode, getSelection()!.anchorOffset];
      HTMLElement.prototype.focus.call(editor, options);
    };
    const one = overlay({ kind: "dialog" });
    one.field.focus();
    // (The browser's selection moved out of the editor: what a dialog's field does)
    at(one.element, 0);
    one.close();
    expect(document.activeElement).toBe(editor);
    expect(seen).toEqual([text, 5]);
    // Its node gone as it showed (the editor drew its line anew): the selection left as it was
    at(text, 5);
    const two = overlay({ kind: "dialog" });
    two.field.focus();
    at(two.element, 0);
    (editor.firstChild as HTMLElement).replaceChildren("Hello again");
    two.close();
    expect(document.activeElement).toBe(editor);
    expect(seen![0]).not.toBe(text);
    // Its text written meanwhile (its offset another place now): not put back either
    const more = editor.lastChild!.firstChild!;
    editor.focus();
    at(more, 2);
    const three = overlay({ kind: "dialog" });
    three.field.focus();
    at(three.element, 0);
    more.nodeValue = "Much more";
    three.close();
    expect(document.activeElement).toBe(editor);
    expect(seen![0]).not.toBe(more);
    editor.remove();
  });

  it("gives the focus back where the caller says, or nowhere (null)", () => {
    const there = document.body.appendChild(document.createElement("input"));
    const one = overlay({ kind: "dialog", returnFocus: there });
    one.field.focus();
    one.close();
    expect(document.activeElement).toBe(there);
    const outside = document.body.appendChild(document.createElement("input"));
    outside.focus();
    const none = overlay({ kind: "dialog", returnFocus: null });
    none.field.focus();
    none.close();
    expect(document.activeElement).toBe(document.body);
  });

  it("leaves the focus a press beside moved, and gives it back where the press left it at nothing", async () => {
    const opener = document.body.appendChild(document.createElement("input"));
    const field = document.body.appendChild(document.createElement("input"));
    opener.focus();
    const one = overlay({ kind: "menu" });
    one.button.focus();
    const openerFocused = vi.fn();
    opener.addEventListener("focus", openerFocused);
    press(field);
    field.focus();
    expect(openerFocused).not.toHaveBeenCalled();
    await new Promise((done) => setTimeout(done, 0));
    expect(document.activeElement).toBe(field);
    opener.focus();
    const two = overlay({ kind: "menu" });
    two.button.focus();
    press(document.body.appendChild(document.createElement("p")));
    expect(document.activeElement).not.toBe(opener);
    await vi.waitFor(() => expect(document.activeElement).toBe(opener), { timeout: 5_000 });
  });

  it("keeps Tab within past a field in a shadow root, the last stop", () => {
    const one = overlay({ kind: "dialog", tabWithin: true });
    const host = one.element.appendChild(document.createElement("div"));
    const inner = host.attachShadow({ mode: "open" }).appendChild(document.createElement("input"));
    for (const el of [one.field, one.button, host, inner]) Object.defineProperty(el, "offsetParent", { get: () => document.body });
    inner.focus();
    expect(key(inner, "Tab").defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(one.field);
    expect(key(one.field, "Tab", { shiftKey: true }).defaultPrevented).toBe(true);
    expect(host.shadowRoot!.activeElement).toBe(inner);
    // (A root holding nothing to stop at is no stop: a reader's drawing)
    const empty = one.element.appendChild(document.createElement("div"));
    empty.attachShadow({ mode: "open" }).appendChild(document.createElement("p"));
    Object.defineProperty(empty, "offsetParent", { get: () => document.body });
    one.field.focus();
    key(one.field, "Tab", { shiftKey: true });
    expect(host.shadowRoot!.activeElement).toBe(inner);
  });

  it("puts back an inline z-index the caller had set, and follows the top one as a signal", () => {
    const seen: (Overlay | undefined)[] = [];
    const stop = effect(() => void seen.push(stack.top.value));
    const dialog = overlay({ kind: "dialog" });
    const element = document.createElement("div");
    element.style.zIndex = "61";
    const menu = stack.open(element, { kind: "menu" });
    made.push(menu);
    expect(element.style.zIndex).toBe("101");
    dialog.setAside(true);
    expect(element.style.zIndex).toBe("61");
    stop();
    expect(seen).toEqual([undefined, dialog, menu]);
    dialog.setAside(false);
    menu.close();
    expect([element.style.zIndex, element.isConnected]).toEqual(["61", false]);
  });

  it("stops Tab at a focusable shadow root's host holding nothing to stop at", () => {
    const one = overlay({ kind: "dialog", tabWithin: true });
    const host = one.element.appendChild(document.createElement("div"));
    host.tabIndex = 0;
    host.attachShadow({ mode: "open" }).appendChild(document.createElement("p"));
    for (const el of [one.field, one.button, host]) Object.defineProperty(el, "offsetParent", { get: () => document.body });
    host.focus();
    expect(key(host, "Tab").defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(one.field);
    key(one.field, "Tab", { shiftKey: true });
    expect(document.activeElement).toBe(host);
  });

  it("gives Esc in a companion to a menu asking for Esc anywhere (a menu opened from a toolbar's bar)", () => {
    const companion = document.body.appendChild(document.createElement("input"));
    companion.setAttribute(COMPANION_ATTRIBUTE, "");
    const menu = overlay({ kind: "menu", escapeAnywhere: true });
    key(companion, "Escape");
    expect(menu.isOpen).toBe(false);
  });

  it("stops Tab within a shadow root at what is shown alone", () => {
    const one = overlay({ kind: "dialog", tabWithin: true });
    const host = one.element.appendChild(document.createElement("div"));
    const root = host.attachShadow({ mode: "open" });
    const hidden = root.appendChild(document.createElement("input"));
    const shown = root.appendChild(document.createElement("input"));
    for (const el of [one.field, one.button, host, shown]) Object.defineProperty(el, "offsetParent", { get: () => document.body });
    shown.focus();
    key(shown, "Tab");
    key(one.field, "Tab", { shiftKey: true });
    expect([root.activeElement, hidden === root.activeElement]).toEqual([shown, false]);
  });

  it("knows what each was opened from, through overlays opened from overlays", () => {
    const field = document.body.appendChild(document.createElement("input"));
    field.focus();
    const dialog = overlay({ kind: "dialog" });
    const menu = overlay({ kind: "menu", opener: dialog.button });
    expect([dialog.opener, menu.opener, stack.origin(menu.field), stack.origin(dialog.field), stack.origin(field)]).toEqual([field, dialog.button, field, field, undefined]);
    const loose = overlay({ kind: "menu", opener: null });
    expect(stack.origin(loose.field)).toBeUndefined();
  });

  it("gives no focus back where its owner closes it as the focus leaves for somewhere (Tab on past it), and as the stack says where it leaves for nothing", () => {
    const before = document.body.appendChild(document.createElement("button"));
    const after = document.body.appendChild(document.createElement("button"));
    before.focus();
    const one = overlay({ kind: "menu" });
    one.element.addEventListener("focusout", () => one.close());
    one.field.focus();
    after.focus();
    expect([one.isOpen, document.activeElement]).toEqual([false, after]);
    // (Left for nothing: back where it was as it opened)
    const two = overlay({ kind: "menu" });
    two.element.addEventListener("focusout", () => two.close());
    two.field.focus();
    two.field.blur();
    expect([two.isOpen, document.activeElement]).toEqual([false, after]);
  });

  it("tells a node in an overlay opened from within an element, through overlays opened from overlays, the element in an overlay itself or not", () => {
    // (A plugin's popup in the page, and one laid in a side panel: a dialog opened from each, a menu of that dialog's)
    const popup = document.body.appendChild(document.createElement("div"));
    const upload = popup.appendChild(document.createElement("button"));
    const dialog = overlay({ kind: "dialog", opener: upload });
    const menu = overlay({ kind: "menu", opener: dialog.button });
    expect([stack.openedFrom(dialog.field, popup), stack.openedFrom(menu.field, popup), stack.openedFrom(upload, popup)]).toEqual([true, true, false]);
    const panel = overlay({ kind: "sheet", opener: null }, "panel");
    const inner = panel.element.appendChild(document.createElement("div"));
    const button = inner.appendChild(document.createElement("button"));
    const over = overlay({ kind: "dialog", opener: button });
    expect([stack.openedFrom(over.field, inner), stack.openedFrom(button, inner), stack.openedFrom(panel.field, inner)]).toEqual([true, false, false]);
    // (Opened elsewhere, or from nothing: none of it)
    const elsewhere = overlay({ kind: "menu", opener: document.body.appendChild(document.createElement("button")) });
    const loose = overlay({ kind: "menu", opener: null });
    expect([stack.openedFrom(elsewhere.field, popup), stack.openedFrom(loose.field, popup), stack.openedFrom(document.body, popup)]).toEqual([false, false, false]);
  });

  it("closes one asking it as a finger's press beside ends at its click, a mouse's or a pen's as it begins, where it asks for a finger's alone; a finger's scroll beside closes nothing, nor a long press sending no click until the next press", () => {
    const page = document.body.appendChild(document.createElement("p"));
    const down = (pointerType: string, pointerId: number) => page.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, composed: true, pointerType, pointerId, button: 0 }));
    const one = overlay({ kind: "menu", besideOnRelease: "touch" });
    down("touch", 7);
    expect(one.isOpen).toBe(true);
    // (Given up: a scroll)
    page.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true, pointerId: 7 }));
    expect(one.isOpen).toBe(true);
    down("touch", 8);
    page.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 8, button: 0 }));
    expect(one.isOpen).toBe(true);
    page.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));
    expect(one.isOpen).toBe(false);
    const two = overlay({ kind: "menu", besideOnRelease: "touch" });
    down("mouse", 1);
    expect(two.isOpen).toBe(false);
    // (A pen selects by a drag, as a mouse: closed as it begins)
    const three = overlay({ kind: "menu", besideOnRelease: "touch" });
    down("pen", 2);
    expect(three.isOpen).toBe(false);
    // A finger's press up with no click (a long press, selecting a word): open until the next press, which decides
    const four = overlay({ kind: "menu", besideOnRelease: "touch" });
    down("touch", 9);
    page.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 9, button: 0 }));
    expect(four.isOpen).toBe(true);
    down("touch", 10);
    expect(four.isOpen).toBe(true);
    page.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 10, button: 0 }));
    page.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));
    expect(four.isOpen).toBe(false);
  });

  it("keeps one menu open across plugins: one asking it closes the top one asking it too, before the focus is read; not one under another, nor one it is laid in, nor one not asking", () => {
    const field = document.body.appendChild(document.createElement("input"));
    field.focus();
    const first = overlay({ kind: "menu", oneOpen: true });
    first.field.focus();
    const second = overlay({ kind: "menu", oneOpen: true });
    // (The first's focus given back to the field before the second read it: the field is where the second gives it back)
    expect([first.isOpen, second.isOpen, document.activeElement, second.opener]).toEqual([false, true, field, field]);
    // (Laid in it: an option's colors in its flow)
    const inner = second.element.appendChild(document.createElement("div"));
    const within = stack.open(inner, { kind: "menu", oneOpen: true });
    made.push(within);
    expect([second.isOpen, within.isOpen]).toEqual([true, true]);
    within.close();
    // (A dialog over it: the menu under the dialog stays as one opens over the dialog)
    const dialog = overlay({ kind: "dialog" });
    const over = overlay({ kind: "menu", oneOpen: true });
    expect([second.isOpen, dialog.isOpen, over.isOpen]).toEqual([true, true, true]);
    // (One not asking neither closes the one open nor is closed by one asking)
    const plain = overlay({ kind: "menu" });
    expect(over.isOpen).toBe(true);
    const last = overlay({ kind: "menu", oneOpen: true });
    expect([plain.isOpen, last.isOpen]).toEqual([true, true]);
    // (Closed by the stack's own call too: what opens a menu of its own)
    stack.closeOneOpen();
    expect([last.isOpen, plain.isOpen]).toEqual([false, true]);
  });
});
