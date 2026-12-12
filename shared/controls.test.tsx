// @vitest-environment jsdom
import { render } from "preact";
import { describe, expect, it } from "vitest";
import { Segments } from "./controls.tsx";

describe("A segmented control", () => {
  const units = [
    { value: "px", label: "px", title: "Pixels" },
    { value: "%", label: "%", title: "Percent of the pane" },
  ] as const;
  type Unit = (typeof units)[number]["value"];

  // Its owner's state: the value it gives, drawn again as one is told
  const make = () => {
    const told: string[] = [];
    let value: Unit = "px";
    let owner = true;
    const root = document.createElement("div");
    document.body.replaceChildren(root);
    const draw = () =>
      render(
        <Segments
          base="swl"
          name="Unit"
          segments={units}
          value={value}
          changed={(to) => {
            told.push(to);
            if (!owner) return;
            value = to;
            draw();
          }}
        />,
        root,
      );
    draw();
    const element = root.firstElementChild as HTMLElement;
    const buttons = [...element.querySelectorAll("button")];
    // (Its owner giving another value of its own, none told; or keeping the one it has, whatever is pressed)
    const give = (to: Unit) => ((value = to), draw());
    const keep = () => (owner = false);
    return { element, told, buttons, give, keep };
  };

  it("is a radio group of joined buttons, the value given pressed", () => {
    const { element, buttons } = make();
    expect(element.className).toBe("swl-segments");
    expect(element.getAttribute("role")).toBe("radiogroup");
    expect(element.getAttribute("aria-label")).toBe("Unit");
    expect(buttons.map((b) => [b.className, b.getAttribute("role"), b.textContent, b.getAttribute("aria-checked"), b.tabIndex])).toEqual([
      ["swl-segment", "radio", "px", "true", 0],
      ["swl-segment", "radio", "%", "false", -1],
    ]);
    expect(buttons[1]!.title).toBe("Percent of the pane");
  });

  it("a click presses another and tells it, once", () => {
    const { told, buttons } = make();
    buttons[1]!.click();
    buttons[1]!.click();
    expect(told).toEqual(["%"]);
    expect(buttons.map((b) => b.getAttribute("aria-checked"))).toEqual(["false", "true"]);
  });

  it("the arrow keys move the choice round, the focus with it", () => {
    const { told, buttons } = make();
    buttons[0]!.focus();
    buttons[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(told).toEqual(["%"]);
    expect(document.activeElement).toBe(buttons[1]);
    buttons[1]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(told).toEqual(["%", "px"]);
  });

  it("presses the value its owner gives, none told; pressed only as its owner gives it", () => {
    const { told, buttons, give, keep } = make();
    give("%");
    expect(told).toEqual([]);
    expect(buttons.map((b) => [b.getAttribute("aria-checked"), b.tabIndex])).toEqual([
      ["false", -1],
      ["true", 0],
    ]);
    keep();
    buttons[0]!.click();
    expect(told).toEqual(["px"]);
    expect(buttons.map((b) => b.getAttribute("aria-checked"))).toEqual(["false", "true"]);
  });
});
