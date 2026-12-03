// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { floatPanel } from "./float.ts";

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

// What floats, how it is placed, followed and put back, is Silverware Core's (silverware-core/src/ui/float.test.tsx);
// here what the database gives it: its look, its classes, a mark only out of a place in the page

/** A panel laid out of the flow by its style in a cell, in a place in the page (`place`), else in the peek */
function setup(place = true) {
  const holder = document.createElement("div");
  holder.className = place ? "swd-place" : "swd-peek";
  holder.style.setProperty("--swd-line", "red");
  const anchor = document.createElement("td");
  const panel = document.createElement("div");
  panel.style.position = "absolute";
  anchor.append(panel);
  holder.append(anchor);
  document.body.append(holder);
  vi.spyOn(anchor, "getBoundingClientRect").mockReturnValue({ top: 100, bottom: 130, left: 100, right: 300, width: 200, height: 30 } as DOMRect);
  return { anchor, panel };
}

describe("an editor's panel laid over the page", () => {
  it("is in the body out of a place, in the database's look, a mark where it was, and goes with its cell's content drawn anew", async () => {
    const { anchor, panel } = setup();
    floatPanel(panel, anchor, "over");
    expect([panel.parentElement, panel.style.position, panel.classList.contains("swd-lifted"), panel.classList.contains("swd-floated"), panel.style.getPropertyValue("--swd-line")]).toEqual([document.body, "fixed", true, true, "red"]);
    // (A mark where it was: what the view finds in the cell edited)
    const mark = anchor.querySelector<HTMLElement>(".swd-float-home");
    expect(mark?.hidden).toBe(true);
    anchor.replaceChildren(document.createTextNode("drawn anew"));
    await vi.waitFor(() => expect(panel.isConnected).toBe(false), { timeout: 5_000 });
  });

  it("stays in what is in the body already (the peek), no mark left, at its own layer", () => {
    const { anchor, panel } = setup(false);
    floatPanel(panel, anchor, "over");
    expect([panel.parentElement, panel.style.position, panel.classList.contains("swd-lifted"), anchor.querySelector(".swd-float-home")]).toEqual([anchor, "fixed", false, null]);
  });
});
