// @vitest-environment jsdom
// What `seenOf` reads of a part's elements (jsdom lays nothing out: each element's box, its padding box and the element
// at a point are given by the test, as Chromium would measure them; its computed style does not expand `overflow` into
// `overflow-x` and `overflow-y`, as Chromium does, so a test writes those).
import { afterEach, describe, expect, it } from "vitest";
import { seenOf } from "./ui-test-seen.ts";

type Rect = readonly [left: number, top: number, width: number, height: number];

/** An element's box as the browser would give it, and its padding box (`client*`) the same less `scrollbar` px on its right and bottom */
function place(element: Element, [left, top, width, height]: Rect, scrollbar = 0): void {
  const rect = { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top };
  Object.defineProperty(element, "getBoundingClientRect", { value: () => ({ ...rect, toJSON: () => rect }), configurable: true });
  for (const [name, value] of [["clientLeft", 0], ["clientTop", 0], ["clientWidth", width - scrollbar], ["clientHeight", height - scrollbar]] as const)
    Object.defineProperty(element, name, { value, configurable: true });
}

/** The element at a point, as the document (or a shadow root) would give it: the last of `on` whose box holds it */
function pointsAt(at: Document | ShadowRoot, on: Element[]): void {
  Object.defineProperty(at, "elementFromPoint", {
    value: (x: number, y: number) =>
      on.findLast((one) => {
        const box = one.getBoundingClientRect();
        return x >= box.left && x < box.right && y >= box.top && y < box.bottom;
      }) ?? null,
    configurable: true,
  });
}

function html(markup: string): HTMLElement {
  document.body.innerHTML = markup;
  return document.body.firstElementChild as HTMLElement;
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("Whether a part's elements are seen", () => {
  it("names what lies over one at its centre by its branch; an element inside it or one of its ancestors there is no cover", () => {
    const part = html(`<div class="part"><button class="b-close x">Close</button><span class="label"><b>Name</b></span><i class="mark"></i><em class="through"></em></div><div class="z-over cover"><span class="line">text</span></div>`);
    const [close, label, bold, mark, through] = [".b-close", ".label", "b", ".mark", ".through"].map((one) => part.querySelector(one)!);
    const cover = document.querySelector(".cover")!;
    const line = document.querySelector(".line")!;
    place(part, [0, 0, 300, 100]);
    place(close!, [10, 10, 80, 30]);
    place(label!, [100, 10, 80, 30]);
    place(bold!, [100, 10, 80, 30]);
    place(cover, [0, 0, 95, 50]);
    place(line, [0, 0, 95, 50]);
    // (Left out of what the point finds: an inline box whose lines miss its box's centre, its parent found there)
    place(mark!, [200, 10, 40, 30]);
    place(through!, [250, 10, 40, 30]);
    (through as HTMLElement).style.pointerEvents = "none";
    pointsAt(document, [part, close!, label!, bold!, cover, line]);
    expect(seenOf(part, { parts: { close: ".b-close", label: ".label", mark: ".mark", through: ".through", part: "" }, tolerance: 1 })).toEqual({
      // (The covering branch, not its line of text under the centre)
      close: "covered by div.cover.z-over",
      label: "seen",
      mark: "seen",
      through: "covered not read (pointer-events: none)",
      // (Its centre at 150, 50: the part itself, nothing over it)
      part: "seen",
    });
  });

  it("names the window's sides and each clipping ancestor's an element goes past, a fixed or absolute one escaping those not holding it", () => {
    const part = html(`
      <div class="dialog" style="overflow-x: hidden; overflow-y: hidden">
        <div class="scroller" style="overflow-x: auto; overflow-y: auto">
          <div class="row"></div>
          <div class="pinned" style="position: fixed"></div>
          <div class="loose" style="position: absolute"></div>
        </div>
        <div class="wide"></div>
      </div>`);
    const scroller = part.querySelector(".scroller")!;
    const [row, pinned, loose, wide] = [".row", ".pinned", ".loose", ".wide"].map((one) => part.querySelector(one)!);
    place(part, [0, 0, 400, 300]);
    // (Its padding box 190 by 90, a scrollbar of 10 px at its right and bottom)
    place(scroller, [0, 0, 200, 100], 10);
    place(row!, [0, 70, 50, 40]);
    place(pinned!, [60, 70, 50, 40]);
    place(loose!, [120, 70, 50, 40]);
    // (Past the window's right, 1024 px wide in jsdom, and the dialog's)
    place(wide!, [300, 200, 800, 50]);
    pointsAt(document, [part, scroller, row!, pinned!, loose!, wide!]);
    const parts = { row: ".row", pinned: ".pinned", loose: ".loose", wide: ".wide", missing: ".none" };
    expect(seenOf(part, { parts, tolerance: 1 })).toEqual({
      row: "clipped bottom by div.scroller",
      pinned: "seen",
      // (Neither static ancestor holds it: its containing block the page's)
      loose: "seen",
      // (Its centre, at 700, out of the dialog: what is there is not over it)
      wide: "clipped right by the window; clipped right by div.dialog",
    });
    (scroller as HTMLElement).style.position = "relative";
    (part as HTMLElement).style.transform = "translateX(0)";
    // (Past the dialog, made the fixed one's containing block by its transform)
    place(pinned!, [350, 250, 100, 100]);
    expect(seenOf(part, { parts: { pinned: ".pinned", loose: ".loose" }, tolerance: 1 })).toEqual({ pinned: "clipped right, bottom by div.dialog", loose: "clipped bottom by div.scroller" });
    (part as HTMLElement).style.transform = "";
    expect(seenOf(part, { parts: { pinned: ".pinned" }, tolerance: 1 })).toEqual({ pinned: "seen" });
    // (Paint contained: clipped as by its overflow)
    (part as HTMLElement).style.cssText = "contain: paint";
    expect(seenOf(part, { parts: { wide: ".wide" }, tolerance: 1 })).toEqual({ wide: "clipped right by the window; clipped right by div.dialog" });
    // (A box of `display: contents` has none to clip by)
    (part as HTMLElement).style.cssText = "display: contents; overflow-x: hidden; overflow-y: hidden";
    expect(seenOf(part, { parts: { wide: ".wide" }, tolerance: 1 })).toEqual({ wide: "clipped right by the window" });
    // (Within the tolerance: rounding, not a clip)
    place(row!, [0, 50, 50, 41]);
    expect(seenOf(part, { parts: { row: ".row" }, tolerance: 1 })).toEqual({ row: "seen" });
  });

  it("reads an element in an open shadow root: the element over it there, an ancestor past its host clipping it", () => {
    const part = html(`<div class="cell" style="overflow-x: hidden; overflow-y: hidden"><div class="field"></div></div>`);
    const host = part.querySelector(".field")!;
    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = `<div class="cm-content"><span class="cm-line">text</span></div><div class="cm-panel"></div>`;
    const [content, line, panel] = [".cm-content", ".cm-line", ".cm-panel"].map((one) => shadow.querySelector(one)!);
    place(part, [0, 0, 300, 60]);
    place(host, [0, 0, 300, 60]);
    place(content!, [0, 0, 300, 80]);
    place(line!, [0, 0, 100, 20]);
    place(panel!, [0, 0, 60, 20]);
    pointsAt(document, [part, host]);
    pointsAt(shadow, [content!, line!, panel!]);
    // (`querySelector` does not reach into a shadow root: the part is read from the field's own root)
    expect(seenOf(content!, { parts: { content: "", line: ".cm-line" }, tolerance: 1 })).toEqual({
      content: "clipped bottom by div.cell",
      line: "covered by div.cm-panel",
    });
  });

  it("records an element hidden on purpose as such, unmeasured", () => {
    const part = html(`<div class="part"><div class="closed" style="display: none"><span class="inner"></span></div><div class="faded" style="opacity: 0"></div><div class="unseen" style="visibility: hidden"></div><div class="empty"></div></div>`);
    place(part, [0, 0, 300, 100]);
    for (const one of part.querySelectorAll(".closed, .inner, .faded, .unseen")) place(one, [-50, 0, 100, 20]);
    place(part.querySelector(".empty")!, [0, 0, 100, 0]);
    pointsAt(document, [part]);
    expect(seenOf(part, { parts: { closed: ".closed", inner: ".inner", faded: ".faded", unseen: ".unseen", empty: ".empty" }, tolerance: 1 })).toEqual({
      closed: "hidden (display: none)",
      inner: "hidden (display: none)",
      faded: "hidden (opacity: 0)",
      unseen: "hidden (visibility: hidden)",
      empty: "hidden (no size)",
    });
  });
});
