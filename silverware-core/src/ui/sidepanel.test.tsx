// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OVER_WINDOW_ATTRIBUTE } from "../../../shared/overwindow.ts";
import { SIDE_PANEL_ATTRIBUTE } from "./sidepanelmark.ts";
// @ts-expect-error: a script of the build (plain JavaScript), its functions tested as they are
import { sharedBlock } from "../../../scripts/sharedstyles.mjs";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { providePage } from "../page.ts";
import { openSidePanel, type SidePanel, type SidePanelOptions } from "./sidepanel.tsx";
import { stack } from "./stack.ts";

const KEY = "silverware.test.panelWidth";
const open: SidePanel[] = [];

function panel(more: Partial<SidePanelOptions> = {}): SidePanel {
  const made = openSidePanel(document, { base: "swa-side-panel", label: "photo.png", widthKey: KEY, content: <div class="swa-panel-body" />, ...more });
  open.push(made);
  return made;
}

/** Elements laid out as wide as their style sets them (jsdom lays out nothing), `width` where it sets none */
function laidOut(width: number): void {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const set = parseFloat(this.style.width) || width;
    return new DOMRect(1200 - set, 0, set, 800);
  });
}

beforeEach(() => {
  vi.spyOn(window, "innerWidth", "get").mockReturnValue(1200);
  vi.spyOn(window, "innerHeight", "get").mockReturnValue(800);
});

afterEach(() => {
  for (const one of open.splice(0)) one.close();
  providePage({});
  localStorage.clear();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("the core's side panels", () => {
  it("draw their frame as Silverware Assets' panel: an aside, its grip first, the caller's content after it", () => {
    const one = panel();
    expect(one.element.outerHTML).toMatch(/^<aside class="swa-side-panel" role="dialog" aria-label="photo.png"[^>]*><div class="swa-side-panel-resize" data-testid="swa-side-panel-resize" title="Drag to set the panel's width \(a double click: its default\)" role="separator" aria-orientation="vertical" aria-label="The panel's width" aria-valuenow="\d+" aria-valuemin="320" aria-valuemax="\d+" tabindex="0"><\/div><div class="swa-panel-body"><\/div><\/aside>$/);
    expect([one.element.parentElement, one.element.hasAttribute(SIDE_PANEL_ATTRIBUTE), one.element.hasAttribute(OVER_WINDOW_ATTRIBUTE)]).toEqual([document.body, true, false]);
    expect([stack.top.value?.element, stack.top.value?.kind]).toEqual([one.element, "sheet"]);
    expect(panel({ overWindow: true }).element.hasAttribute(OVER_WINDOW_ATTRIBUTE)).toBe(true);
  });

  it("lie at the right of the editor's area, the window's where the host gives none", () => {
    const one = panel();
    expect([one.element.style.top, one.element.style.right, one.element.style.height, one.element.style.maxWidth]).toEqual(["0px", "0px", "800px", "1200px"]);
    one.close();
    providePage({ editorArea: { rect: () => new DOMRect(200, 50, 900, 750), watch: () => () => {} } });
    const placed = panel();
    expect([placed.element.style.top, placed.element.style.right, placed.element.style.height, placed.element.style.maxWidth]).toEqual(["50px", "100px", "750px", "900px"]);
  });

  it("are the whole window on a phone", () => {
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(390);
    const one = panel();
    expect([one.element.style.top, one.element.style.right, one.element.style.width]).toEqual(["0px", "0px", "390px"]);
  });

  it("keep their width by their kind: keyed, taken back by a double click, read as the next opens", () => {
    laidOut(560);
    const one = panel();
    const grip = one.element.querySelector<HTMLElement>(".swa-side-panel-resize")!;
    grip.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true, cancelable: true }));
    expect([one.element.style.width, localStorage.getItem(KEY)]).toEqual(["600px", "600"]);
    one.close();
    expect(panel().element.style.width).toBe("600px");
    const again = open.at(-1)!;
    again.element.querySelector<HTMLElement>(".swa-side-panel-resize")!.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    expect([again.element.style.width, localStorage.getItem(KEY)]).toEqual(["", null]);
    // (Another kind's width is its own)
    localStorage.setItem(KEY, "700");
    expect(panel({ widthKey: "silverware.test.other" }).element.style.width).toBe("");
  });

  it("lie a second on top of the first: Esc takes the top one off, the first as it was; a press beside closes the top one alone where they ask", () => {
    const first = panel({ closesBeside: true });
    const second = panel({ label: "other.png", closesBeside: true });
    expect([first.element.style.zIndex, second.element.style.zIndex]).toEqual(["", "76"]);
    const page = document.body.appendChild(document.createElement("input"));
    page.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    expect([first.isOpen, second.isOpen, first.element.isConnected]).toEqual([true, false, true]);
    const third = panel({ closesBeside: true });
    page.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    expect([first.isOpen, third.isOpen]).toEqual([true, false]);
    // (Else the page beside it is the user's: Silverware Assets' panel)
    const kept = panel();
    page.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    expect(kept.isOpen).toBe(true);
  });

  it("take their width from a drag of the grip, kept as it is let go; on a phone the grip does nothing", () => {
    laidOut(560);
    const one = panel();
    const grip = one.element.querySelector<HTMLElement>(".swa-side-panel-resize")!;
    grip.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, clientX: 640 }));
    grip.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: 540 }));
    expect([one.element.style.width, localStorage.getItem(KEY)]).toEqual(["660px", null]);
    grip.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    expect(localStorage.getItem(KEY)).toBe("660");
    one.close();
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(390);
    const phone = panel();
    phone.element.querySelector<HTMLElement>(".swa-side-panel-resize")!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true, cancelable: true }));
    expect([phone.element.style.width, localStorage.getItem(KEY)]).toEqual(["390px", "660"]);
  });

  it("keep their width where the caller keeps it, in place of a key (a setting of its own)", () => {
    laidOut(600);
    const kept: (number | undefined)[] = [];
    const one = panel({ widthKey: undefined, widthKept: { read: () => 600, keep: (width) => void kept.push(width) } });
    expect(one.element.style.width).toBe("600px");
    const grip = one.element.querySelector<HTMLElement>(".swa-side-panel-resize")!;
    grip.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true, cancelable: true }));
    grip.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    expect([kept, one.element.style.width, localStorage.length]).toEqual([[640, undefined], "", 0]);
    // (Too narrow: the narrowest a panel may be; none: its style page's)
    expect(panel({ widthKey: undefined, widthKept: { read: () => 100, keep: () => {} } }).element.style.width).toBe("320px");
    expect(panel({ widthKey: undefined, widthKept: { read: () => undefined, keep: () => {} } }).element.style.width).toBe("");
  });

  it("keep the width shown as a drag ends, not one past the editor's area that holds them narrower", () => {
    providePage({ editorArea: { rect: () => new DOMRect(0, 0, 700, 800), watch: () => () => {} } });
    const one = panel();
    const grip = one.element.querySelector<HTMLElement>(".swa-side-panel-resize")!;
    // (Dragged to 900 px; the area's room, its max-width, shows it 700 px wide)
    vi.spyOn(one.element, "getBoundingClientRect").mockReturnValue(new DOMRect(500, 0, 600, 800));
    grip.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, clientX: 500 }));
    grip.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: 200 }));
    expect(one.element.style.width).toBe("900px");
    const computed = window.getComputedStyle;
    vi.spyOn(window, "getComputedStyle").mockImplementation((element) => (element === one.element ? ({ width: "700px" } as CSSStyleDeclaration) : computed(element)));
    grip.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    expect(localStorage.getItem(KEY)).toBe("700");
  });

  it("are named by what is in them where asked (`labelledBy`), and do what the caller asks at Esc and a press beside, the focus given back by it", () => {
    const opener = document.body.appendChild(document.createElement("button"));
    opener.focus();
    const escaped = vi.fn();
    const pressed = vi.fn();
    const one = panel({ label: undefined, labelledBy: "swk-name", escape: escaped, closesBeside: pressed, returnFocus: null });
    expect([one.element.getAttribute("aria-labelledby"), one.element.hasAttribute("aria-label")]).toEqual(["swk-name", false]);
    const page = document.body.appendChild(document.createElement("div"));
    page.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    const down = new PointerEvent("pointerdown", { bubbles: true });
    page.dispatchEvent(down);
    expect([escaped.mock.calls.length, pressed.mock.calls, one.isOpen]).toEqual([1, [[down]], true]);
    // The focus in it as it closes: not sent back to what had it as it opened (the caller gives it back)
    const inside = one.element.querySelector<HTMLElement>(".swa-side-panel-resize")!;
    inside.focus();
    one.close();
    expect(document.activeElement).not.toBe(opener);
    // (Without it, the stack's rule: back to the opener)
    opener.focus();
    const other = panel();
    other.element.querySelector<HTMLElement>(".swa-side-panel-resize")!.focus();
    other.close();
    expect(document.activeElement).toBe(opener);
  });

  it("are told closed once, and follow the window no more after", () => {
    const closed = vi.fn();
    const one = panel({ closed });
    one.close();
    one.element.style.top = "7px";
    window.dispatchEvent(new Event("resize"));
    expect([closed.mock.calls.length, one.element.style.top]).toEqual([1, "7px"]);
  });

  it("have their frame's CSS a template, written for a base as the shared styles are", () => {
    const template = readFileSync(join(import.meta.dirname, "../../../shared/sidepanel.css"), "utf8");
    const block = sharedBlock(template, "shared-sidepanel", "swk-test-panel");
    for (const part of [" {", "-resize {", "-resize::before {"]) expect(block).toContain(`.swk-test-panel${part}`);
    expect(block).not.toContain("__base__");
  });
});
