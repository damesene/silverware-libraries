// @vitest-environment jsdom
// The shared reader of Silverware Assets DOCX and XLSX: its zoom's steps, its shell (as wide as its line, its height or filling
// a panel, its presses and keys its own, its zoom asked and drawn), drawn again in place as its owner's state changes.
import { signal } from "@preact/signals";
import { describe, expect, it, vi } from "vitest";
import { ASSET_WIDE_ATTRIBUTE } from "./assets.ts";
import { nextZoom, readerRoot, readerShell, ZOOMS } from "./docreader.tsx";

/** What a change draws drawn (Preact draws it in a microtask) */
const drawn = () => new Promise((resolve) => setTimeout(resolve, 0));

/** A shell drawn at a height (none: filling its panel), its zoom kept as its buttons ask */
function shellOf(height: number | undefined) {
  const zoom = signal(1);
  const asked = vi.fn();
  const root = readerRoot(document, () =>
    readerShell({
      base: "swz",
      name: "a.docx",
      height,
      label: "…",
      state: "opening",
      zoom: zoom.value,
      zoomTo: (to) => {
        asked(to);
        zoom.value = to;
      },
    }),
  );
  return { root, asked, zoom: () => zoom.value };
}

describe("a document's reader", () => {
  it("zooms by steps, held to the first and the last, from a zoom between steps to the next each way", () => {
    expect(nextZoom(1, 1)).toBe(1.25);
    expect(nextZoom(1, -1)).toBe(0.75);
    expect(nextZoom(ZOOMS.at(-1)!, 1)).toBe(ZOOMS.at(-1));
    expect(nextZoom(ZOOMS[0]!, -1)).toBe(ZOOMS[0]);
    expect(nextZoom(1.1, 1)).toBe(1.25);
    expect(nextZoom(1.1, -1)).toBe(1);
  });

  it("is as wide as its line, its height in the page or filling a panel, its zoom said and asked", async () => {
    const inPage = shellOf(480);
    const root = inPage.root;
    expect(root.hasAttribute(ASSET_WIDE_ATTRIBUTE)).toBe(true);
    // (As the content's scale makes it: shared/contentscale.ts)
    expect(root.style.height).toBe("calc(480px * var(--sw-content-scale, 1))");
    expect(shellOf(undefined).root.classList.contains("swz-reader-fills")).toBe(true);
    root.querySelector<HTMLButtonElement>('[aria-label="Zoom in"]')!.click();
    await drawn();
    expect(inPage.asked).toHaveBeenCalledWith(1.25);
    expect(root.querySelector(".swz-reader-fit")!.textContent).toBe("125%");
    root.querySelector<HTMLButtonElement>('[aria-label="Fit the width"]')!.click();
    await drawn();
    expect(inPage.zoom()).toBe(1);
    expect(root.querySelector(".swz-reader-fit")!.textContent).toBe("100%");
  });

  it("keeps a press and a key in it its own (the editor around it moves no cursor, shows no markdown), Esc going on", () => {
    const { root } = shellOf(480);
    const holder = document.createElement("div");
    const outside = vi.fn();
    for (const type of ["mousedown", "pointerdown", "keydown"]) holder.addEventListener(type, outside);
    holder.append(root);
    const scroller = root.querySelector(".swz-reader-scroll")!;
    scroller.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    scroller.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    scroller.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    expect(outside).not.toHaveBeenCalled();
    // (But Esc: the overlay it lies in closes by it)
    scroller.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(outside).toHaveBeenCalledTimes(1);
  });

  it("is drawn again in place where its owner put it, as often as its owner's state changes", async () => {
    const { root } = shellOf(480);
    const holder = document.createElement("div");
    holder.append(root);
    const zoomOut = async () => {
      root.querySelector<HTMLButtonElement>('[aria-label="Zoom out"]')!.click();
      await drawn();
    };
    await zoomOut();
    expect(holder.firstElementChild).toBe(root);
    expect(root.querySelector(".swz-reader-fit")!.textContent).toBe("75%");
    await zoomOut();
    expect(holder.firstElementChild).toBe(root);
    expect(root.querySelector(".swz-reader-fit")!.textContent).toBe("50%");
  });
});
