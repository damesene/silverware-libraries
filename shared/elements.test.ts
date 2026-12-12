// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { el, keepAlike } from "./elements.ts";

describe("keepAlike", () => {
  it("keeps the nodes alike, given the new attributes, text and listeners; puts in what is new, takes out what is left", () => {
    const parent = document.createElement("div");
    const calls: string[] = [];
    const draw = (round: string, extra: boolean) => [
      el(document, "button", { attrs: { "aria-label": "Filter", "aria-pressed": round }, run: () => calls.push(`filter ${round}`) }, "F"),
      ...(extra ? [el(document, "span", "chip", `chip ${round}`)] : []),
      el(document, "button", { attrs: { "aria-label": "More" }, run: () => calls.push(`more ${round}`) }),
    ];
    parent.replaceChildren(...draw("1", false));
    const [filter, more] = [...parent.children] as HTMLElement[];
    const fresh = draw("2", true);
    const kept = keepAlike(parent, fresh);
    const [filterNow, chip, moreNow] = [...parent.children] as HTMLElement[];
    expect(filterNow).toBe(filter);
    expect(moreNow).toBe(more);
    expect(kept.get(fresh[0]!)).toBe(filter);
    expect(kept.get(fresh[2]!)).toBe(more);
    expect(chip).toBe(fresh[1]);
    expect(filter!.getAttribute("aria-pressed")).toBe("2");
    expect(chip!.textContent).toBe("chip 2");
    filter!.click();
    more!.click();
    expect(calls).toEqual(["filter 2", "more 2"]);
    keepAlike(parent, draw("3", false));
    expect(parent.children).toHaveLength(2);
    expect(parent.children[1]).toBe(more);
    more!.click();
    expect(calls).toEqual(["filter 2", "more 2", "more 3"]);
  });

  it("takes an attribute the new node has not off the kept one", () => {
    const parent = document.createElement("div");
    parent.append(el(document, "button", { attrs: { "aria-label": "A", "aria-pressed": "true" } }));
    const old = parent.firstElementChild;
    keepAlike(parent, [el(document, "button", { attrs: { "aria-label": "A" } })]);
    expect(parent.firstElementChild).toBe(old);
    expect(old!.hasAttribute("aria-pressed")).toBe(false);
  });
});
