// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { definedIconMarkup, type Icons, iconsOf, isReference, isSvgMarkup, referenceOf } from "./icons.tsx";

describe("An icon's value", () => {
  it("a reference by its form alone: a set's name and an icon's; anything else text (an emoji, H1, a colon in text)", () => {
    expect(referenceOf("lucide:house")).toEqual({ set: "lucide", name: "house" });
    expect(referenceOf("lucide:arrow-big-down")).toEqual({ set: "lucide", name: "arrow-big-down" });
    for (const text of ["🏠", "H1", "a:b c", "Lucide:house", ":house", "lucide:", "x:y:z"]) expect(isReference(text), text).toBe(false);
  });
});

describe("The icons a plugin gets", () => {
  const api: Icons = { markup: () => "<i>", text: () => "t", pick: () => () => undefined };

  it("Silverware Icons' API where it was taken (its version the services' to check)", () => {
    expect(iconsOf(api)).toBe(api);
  });

  it("else the stand-in: text as itself (escaped), an icon of a set a dotted box saying why, as text its name", () => {
    const icons = iconsOf(undefined);
    expect(icons.markup("🏠", "swb")).toBe('<span class="swb-icon">🏠</span>');
    expect(icons.markup("<b>", "swb")).toBe('<span class="swb-icon">&lt;b&gt;</span>');
    expect(icons.markup("lucide:house", "swb")).toBe('<span class="swb-icon swb-icon-missing" title="Needs Silverware Icons"></span>');
    expect(icons.text("lucide:arrow-up")).toBe("Arrow up");
    expect(icons.text("H1")).toBe("H1");
  });

  it("its picker's place says Silverware Icons is needed, with where it is", () => {
    const into = document.createElement("div");
    into.append("before");
    iconsOf(undefined).pick(into, { picked: () => undefined });
    expect(into.textContent).toBe("Emoji and icons need Silverware Icons. Install it as you installed this plugin.");
    expect(into.querySelector("a")?.getAttribute("href")).toContain("silverware-icons/silverware-icons.md");
  });
});

describe("A definition's icon", () => {
  // (Silverware Icons' API as a fake: what it was asked to draw, marked)
  const icons: Icons = { markup: (value, base) => `<i class="${base}-icon">${value}</i>`, text: (value) => value, pick: () => () => {} };

  it("is drawn alike in every plugin: SVG's text as it is, an icon of a set or an emoji by Silverware Icons", () => {
    const svg = '<svg viewBox="0 0 24 24"><path d="M1 1"/></svg>';
    expect(isSvgMarkup(`  ${svg}`)).toBe(true);
    expect(definedIconMarkup(icons, svg, "swt-own")).toBe(svg);
    expect(definedIconMarkup(icons, "lucide:rocket", "swt-own")).toBe('<i class="swt-own-icon">lucide:rocket</i>');
    expect(definedIconMarkup(icons, "🚀", "swt-own")).toBe('<i class="swt-own-icon">🚀</i>');
  });

  it("without Silverware Icons is an emoji as itself and an icon of a set a dotted box", () => {
    expect(definedIconMarkup(iconsOf(undefined), "🚀", "swa-defined")).toBe('<span class="swa-defined-icon">🚀</span>');
    expect(definedIconMarkup(iconsOf(undefined), "lucide:rocket", "swa-defined")).toContain("swa-defined-icon-missing");
  });
});
