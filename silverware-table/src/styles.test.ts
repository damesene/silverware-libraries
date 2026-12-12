import { describe, expect, it } from "vitest";
import stylePage from "../silverware-table-style.md?raw";

// The rules of the style page's space-style block: [selectors, declarations],
// the innermost blocks (rules inside @media too)
function rules(): [string[], string][] {
  const css = /```space-style\r?\n([\s\S]*?)```/.exec(stylePage)![1]!.replace(/\/\*[\s\S]*?\*\//g, "");
  return Array.from(css.matchAll(/([^{}]+)\{([^{}]*)\}/g), (m) => [m[1]!.split(",").map((s) => s.trim()), m[2]!]);
}

describe("The style page's CSS", () => {
  it("decorates a body cell's text on its content box too, which a decoration on the cell does not reach (an inline block)", () => {
    const decorating = rules().filter(([, body]) => /(^|;)\s*text-decoration(-line)?\s*:/.test(body));
    expect(decorating.length).toBeGreaterThan(0);
    for (const [selectors] of decorating) {
      for (const selector of selectors) {
        // A selector ending at a cell (`… td.swt-formula:not(.swt-editing)`)
        if (!/(^|[\s>+~])td(?=[.:[]|$)[^\s>+~]*$/.test(selector)) continue;
        expect(selectors, selector).toContain(`${selector} > .swt-cell-content`);
      }
    }
  });

  it("underlines a formula's result", () => {
    const rule = rules().find(([selectors]) => selectors.includes(".sb-table-widget.swt-table td.swt-formula:not(.swt-editing) > .swt-cell-content"));
    expect(rule?.[1]).toMatch(/text-decoration:\s*underline dotted/);
  });
});

describe("A table's variables (Table 4.0.0)", () => {
  it("are named for a table, not as the controls' variables of the other plugins: the names of before read nowhere", () => {
    const css = /```space-style\r?\n([\s\S]*?)```/.exec(stylePage)![1]!;
    expect(css.match(/--swt-(color|font|border|line|invalid)(?![-\w])/g)).toBeNull();
    for (const name of ["--swt-cell-color", "--swt-cell-font", "--swt-line-color", "--swt-sheet-handle-line", "--swt-sheet-invalid"]) expect(css, name).toContain(`var(${name}`);
  });
});
