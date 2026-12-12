// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { type FormulaHelpers, FormulaTyping } from "./formulafield.tsx";

const helpers: FormulaHelpers = {
  complete: (formula, caret) => (formula.endsWith("SU") ? { from: caret - 2, to: caret, choices: [{ label: "SUM", insert: "SUM(", kind: "function" }] } : undefined),
  help: () => undefined,
  validate: () => undefined,
};

describe("FormulaTyping", () => {
  afterEach(() => void document.body.replaceChildren());

  /** A field followed, `SU` typed in it with the focus: the names offered */
  function typed(): { typing: FormulaTyping; input: HTMLInputElement; list: HTMLElement; stop: () => void } {
    const input = document.createElement("input");
    const list = document.createElement("ul");
    document.body.append(input, list);
    const typing = new FormulaTyping(helpers, "", () => undefined, () => undefined);
    const stop = typing.follow(input, () => list);
    input.focus();
    input.dispatchEvent(new FocusEvent("focus"));
    input.value = "SU";
    input.setSelectionRange(2, 2);
    input.dispatchEvent(new Event("input"));
    expect(typing.offered?.choices.map((one) => one.label)).toEqual(["SUM"]);
    return { typing, input, list, stop };
  }

  it("closes the names offered as what holds the field scrolls, not as the list itself scrolls", () => {
    const { typing, list } = typed();
    list.dispatchEvent(new Event("scroll"));
    expect(typing.offered).toBeDefined();
    document.body.dispatchEvent(new Event("scroll"));
    expect(typing.offered).toBeUndefined();
  });

  it("leaves the scroll alone once the field is left, and once it is no longer followed", () => {
    const { typing, input, stop } = typed();
    input.dispatchEvent(new FocusEvent("blur"));
    input.value = "SU";
    input.dispatchEvent(new Event("input"));
    expect(typing.offered).toBeDefined();
    document.body.dispatchEvent(new Event("scroll"));
    expect(typing.offered).toBeDefined();
    input.dispatchEvent(new FocusEvent("focus"));
    stop();
    document.body.dispatchEvent(new Event("scroll"));
    expect(typing.offered).toBeDefined();
  });
});
