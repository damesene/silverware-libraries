// @vitest-environment jsdom
import { h, render } from "preact";
import { describe, expect, it } from "vitest";
import type { ItemLooks } from "../core/view.ts";
import type { Property } from "../model/database.ts";
import { PropertyIcon } from "./icons.tsx";

// The looks as the core gives them: an icon of the user's drawn in a span of the class given, hidden from a screen
// reader (its value as an attribute here)
const looks: Pick<ItemLooks, "ownIcon"> = {
  ownIcon: (value, own) => h("span", { class: own?.class, "aria-hidden": "true", "data-own": value }),
};
const property = (icon?: string) => ({ key: "status", label: "Status", type: "select", ...(icon ? { icon } : {}) }) as unknown as Property;

/** The icon drawn, as the views draw it */
function drawn(props: Parameters<typeof PropertyIcon>[0]): HTMLElement {
  const box = document.createElement("div");
  render(PropertyIcon(props), box);
  return box.firstElementChild as HTMLElement;
}

describe("A property's icon", () => {
  it("its own (an emoji, an icon of Silverware Icons) drawn by the looks, as an item's is", () => {
    for (const own of ["🚀", "lucide:rocket"]) {
      const made = drawn({ looks, property: property(own), type: { name: "select" }, className: "swd-prop-icon" });
      expect([made.dataset.own, made.className]).toEqual([own, "swd-prop-icon swd-prop-own-icon"]);
    }
  });

  it("else its type's: a custom type's icon of Silverware Icons drawn by the looks, a built-in one's by name", () => {
    expect(drawn({ looks, property: property(), type: { name: "mine", icon: "lucide:star" }, className: "swd-prop-icon" }).dataset.own).toBe("lucide:star");
    const builtIn = drawn({ looks, property: property(), type: { name: "select" }, className: "swd-prop-icon" });
    expect([builtIn.dataset.own, builtIn.querySelector("svg") !== null, builtIn.hasAttribute("aria-hidden")]).toEqual([undefined, true, false]);
  });

  it("hidden from a screen reader where what names it says it, its own or its type's", () => {
    expect(drawn({ looks, property: property("🚀"), type: { name: "select" }, className: "swd-formula-property-icon", hidden: true }).getAttribute("aria-hidden")).toBe("true");
    expect(drawn({ looks, property: property(), type: { name: "select" }, className: "swd-formula-property-icon", hidden: true }).getAttribute("aria-hidden")).toBe("true");
  });
});
