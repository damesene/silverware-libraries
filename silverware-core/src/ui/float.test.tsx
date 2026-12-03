// @vitest-environment jsdom
import { render } from "preact";
import { useRef } from "preact/hooks";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { float, liftOut, useFloating, useKeptFocus } from "./float.ts";
import { stack } from "./stack.ts";

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** A box as a browser would lay it out (jsdom lays nothing out), on the element itself */
function boxed(element: HTMLElement, box: { left: number; top: number; width: number; height: number }) {
  Object.defineProperty(element, "getBoundingClientRect", { configurable: true, value: () => new DOMRect(box.left, box.top, box.width, box.height) });
  Object.defineProperty(element, "offsetHeight", { configurable: true, get: () => box.height });
  Object.defineProperty(element, "offsetWidth", { configurable: true, get: () => box.width });
}

/** A place in the page with a cell, a field in it and a panel laid out of the flow under it */
function place() {
  document.body.innerHTML = `<div class="place" style="--x-line: red; font-size: 13px"><div class="cell"><input class="field"><div class="panel" style="position: absolute">Choices</div></div></div>`;
  const panel = document.querySelector<HTMLElement>(".panel")!;
  const field = document.querySelector<HTMLElement>(".field")!;
  boxed(field, { left: 100, top: 200, width: 120, height: 20 });
  boxed(panel, { left: 0, top: 0, width: 150, height: 100 });
  return { panel, field, cell: document.querySelector<HTMLElement>(".cell")! };
}

const home = () => Object.assign(document.createElement("span"), { className: "home", hidden: true });

describe("floating", () => {
  it("lifts an element into the body with the look of where it came from, its keys kept from the host, told as its holder leaves", async () => {
    const { panel, cell } = place();
    const gone = vi.fn();
    const back = liftOut(panel, cell, gone, cell, { look: ["--x-line"], font: true, className: "lifted" });
    expect([panel.parentElement, panel.classList.contains("lifted"), panel.style.getPropertyValue("--x-line"), panel.style.fontSize]).toEqual([document.body, true, "red", "13px"]);
    const heard = vi.fn();
    document.addEventListener("keydown", heard);
    panel.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
    document.removeEventListener("keydown", heard);
    expect(heard).not.toHaveBeenCalled();
    cell.remove();
    await vi.waitFor(() => expect(gone).toHaveBeenCalled(), { timeout: 5_000 });
    back();
    expect([panel.classList.contains("lifted"), panel.style.getPropertyValue("--x-line")]).toEqual([false, ""]);
  });

  it("lies over the overlay of the stack it came from", () => {
    const dialog = document.createElement("div");
    const opened = stack.open(dialog, { kind: "dialog" });
    const panel = dialog.appendChild(document.createElement("div"));
    const back = liftOut(panel, dialog, () => {}, dialog);
    expect(panel.style.zIndex).toBe(String(opened.z + 1));
    // (Its own meanwhile: a press in it is not beside the dialog)
    panel.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    expect([opened.isOpen, stack.at(panel)]).toEqual([true, opened]);
    back();
    expect(stack.at(panel)).toBeUndefined();
    expect(panel.style.zIndex).toBe("");
    opened.close();
  });

  it("places a panel under its anchor, fixed, or over it where the room under it is short", () => {
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(800);
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(1000);
    const { panel, field } = place();
    const stop = float(panel, field, { at: "under" });
    expect([panel.style.position, panel.style.top, panel.style.left]).toEqual(["fixed", "222px", "100px"]);
    stop();
    expect(panel.isConnected).toBe(false);
    const low = place();
    boxed(low.field, { left: 900, top: 750, width: 120, height: 20 });
    float(low.panel, low.field, { at: "under" });
    expect([low.panel.style.top, low.panel.style.bottom, low.panel.style.left]).toEqual(["auto", `${800 - 748}px`, `${1000 - 150 - 8}px`]);
    // (Room enough on neither side: under it, cut to the room there, where it is the larger)
    const tall = place();
    boxed(tall.field, { left: 100, top: 380, width: 120, height: 20 });
    boxed(tall.panel, { left: 0, top: 0, width: 150, height: 900 });
    float(tall.panel, tall.field, { at: "under" });
    expect([tall.panel.style.top, tall.panel.style.maxHeight]).toEqual(["402px", `${800 - 402 - 8}px`]);
    // (Room enough on neither side, the larger over it: over it, cut to the room there)
    const high = place();
    boxed(high.field, { left: 100, top: 600, width: 120, height: 20 });
    boxed(high.panel, { left: 0, top: 0, width: 150, height: 900 });
    float(high.panel, high.field, { at: "under" });
    expect([high.panel.style.top, high.panel.style.bottom, high.panel.style.maxHeight]).toEqual(["auto", `${800 - 598}px`, `${598 - 8}px`]);
  });

  it("leaves a panel in the flow where its page keeps it there", () => {
    const { panel, field } = place();
    panel.style.position = "static";
    float(panel, field, { at: "under" });
    expect(panel.style.position).toBe("static");
  });

  it("takes a panel out of a place into the body, a mark where it was; back beside it as the place leaves the page, into the body again as it comes back, gone with the mark's content", async () => {
    // (Laid out again in the page: what the browser's observer of its size tells)
    const observers: (() => void)[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(told: () => void) {
          observers.push(told);
        }
        observe() {}
        disconnect() {}
      },
    );
    const { panel, field, cell } = place();
    float(panel, field, { at: "under", home: (from) => (from.closest(".place") ? home() : undefined), floatedClass: "floated", className: "lifted" });
    expect([panel.parentElement, cell.querySelector(".home")?.nextSibling, panel.classList.contains("floated"), panel.classList.contains("lifted")]).toEqual([document.body, null, true, true]);
    // (The place taken out of the page with the mark: the panel back in it, beside the mark, not lifted)
    const placeElement = document.querySelector(".place")!;
    placeElement.remove();
    await vi.waitFor(() => expect(panel.parentElement).toBe(cell), { timeout: 5_000 });
    expect([panel.previousSibling, panel.classList.contains("lifted")]).toEqual([cell.querySelector(".home"), false]);
    // (The place back in the page, laid out there: into the body again, lifted)
    document.body.append(placeElement);
    for (const told of observers) told();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect([panel.parentElement, panel.classList.contains("lifted")]).toEqual([document.body, true]);
    // (Its content drawn anew while it floats: the mark gone from its parent, the panel with it)
    const again = place();
    float(again.panel, again.field, { at: "under", home: () => home() });
    expect(again.panel.parentElement).toBe(document.body);
    again.cell.querySelector(".home")!.remove();
    await vi.waitFor(() => expect(again.panel.isConnected).toBe(false), { timeout: 5_000 });
  });

  it("floats a panel drawn by Preact while both are drawn, and gives the focus back as a part goes", () => {
    const host = document.body.appendChild(document.createElement("div"));
    const outside = document.body.appendChild(document.createElement("input"));
    outside.focus();
    function Part() {
      const panel = useRef<HTMLDivElement>(null);
      const anchor = useRef<HTMLInputElement>(null);
      const box = useRef<HTMLDivElement>(null);
      useFloating(panel, anchor, { at: "under" });
      useKeptFocus(box);
      return (
        <div ref={box}>
          <input ref={anchor} class="anchor" />
          <div ref={panel} class="list" style={{ position: "absolute" }} />
        </div>
      );
    }
    act(() => render(<Part />, host));
    const list = document.querySelector<HTMLElement>(".list")!;
    expect(list.style.position).toBe("fixed");
    document.querySelector<HTMLElement>(".anchor")!.focus();
    act(() => render(null, host));
    expect(document.activeElement).toBe(outside);
  });

  it("places a panel over its anchor's corner, none while hidden; stopped from outside, it and its mark gone", () => {
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(800);
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(1000);
    const { panel, field, cell } = place();
    const stop = float(panel, field, { at: "over", home: () => home() });
    expect([panel.style.top, panel.style.left, panel.style.bottom, panel.style.maxHeight]).toEqual(["200px", "100px", "auto", ""]);
    stop();
    expect([panel.isConnected, cell.querySelector(".home")]).toEqual([false, null]);
    const hidden = place();
    hidden.panel.hidden = true;
    float(hidden.panel, hidden.field, { at: "under" });
    expect(hidden.panel.style.top).toBe("");
  });

  it("keeps a Preact part's panel floated as the part is drawn again", () => {
    const host = document.body.appendChild(document.createElement("div"));
    function Part({ n }: { readonly n: number }) {
      const panel = useRef<HTMLDivElement>(null);
      const anchor = useRef<HTMLInputElement>(null);
      useFloating(panel, anchor, { at: "under" });
      return (
        <div>
          <input ref={anchor} />
          <div ref={panel} class="list" style={{ position: "absolute" }}>{n}</div>
        </div>
      );
    }
    act(() => render(<Part n={1} />, host));
    act(() => render(<Part n={2} />, host));
    const list = document.querySelector<HTMLElement>(".list")!;
    expect([list.isConnected, list.style.position, list.textContent]).toEqual([true, "fixed", "2"]);
    act(() => render(null, host));
  });

  it("gives the focus back where it was before a part focused its own field as it was drawn", () => {
    const host = document.body.appendChild(document.createElement("div"));
    const outside = document.body.appendChild(document.createElement("input"));
    outside.focus();
    function Part() {
      const box = useRef<HTMLDivElement>(null);
      useKeptFocus(box);
      return (
        <div ref={box}>
          <input ref={(field) => field?.focus()} />
        </div>
      );
    }
    act(() => render(<Part />, host));
    expect(document.activeElement).not.toBe(outside);
    act(() => render(null, host));
    expect(document.activeElement).toBe(outside);
  });

  it("hands Esc in what floats out of an overlay to the stack's top one, gives the focus back from it, and takes a press in it as beside the one over it", () => {
    const outside = document.body.appendChild(document.createElement("input"));
    outside.focus();
    const dialog = document.createElement("div");
    const opened = stack.open(dialog, { kind: "dialog" });
    const panel = dialog.appendChild(document.createElement("div"));
    const field = panel.appendChild(document.createElement("input"));
    liftOut(panel, dialog, () => {}, dialog);
    const menu = stack.open(document.createElement("div"), { kind: "menu", escapeAnywhere: true });
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    expect([menu.isOpen, opened.isOpen]).toEqual([false, true]);
    const over = stack.open(document.createElement("div"), { kind: "menu" });
    field.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    expect([over.isOpen, opened.isOpen]).toEqual([false, true]);
    field.focus();
    opened.close();
    expect(document.activeElement).toBe(outside);
  });

  it("leaves Tab in what floats out of a dialog to the browser, and its keys' listening ends with it", () => {
    const dialog = document.createElement("div");
    const opened = stack.open(dialog, { kind: "dialog", tabWithin: true });
    const panel = dialog.appendChild(document.createElement("div"));
    const field = panel.appendChild(document.createElement("input"));
    Object.defineProperty(field, "offsetParent", { get: () => document.body });
    const back = liftOut(panel, dialog, () => {}, dialog);
    field.focus();
    expect(field.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true }))).toBe(true);
    back();
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    expect(opened.isOpen).toBe(true);
    opened.close();
  });
});
