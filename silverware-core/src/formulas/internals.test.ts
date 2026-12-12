// What the formulas do inside, behind the public module: an argument found in a function's syntax (the help marks
// it), the named cells a formula refers to (what autofix qualifies).
import { describe, expect, it } from "vitest";
import { argumentSpan, formulaHelp, REFERENCE_HELP } from "./help.ts";
import { namedReferences } from "./references.ts";

describe("argumentSpan", () => {
  it("finds an argument in a syntax, brackets and all", () => {
    const at = (syntax: string, index: number) => {
      const span = argumentSpan(syntax, index);
      return span && syntax.slice(span.from, span.to);
    };
    expect(at("XLOOKUP(value, lookup_range, result_range, [if_not_found])", 3)).toBe("[if_not_found]");
    expect(at("TODAY()", 0)).toBeUndefined();
    expect(at("VAT(…)", 4)).toBe("…");
  });
});

describe("the help out of any function", () => {
  it("is how references are written", () => {
    expect(formulaHelp("=A1+", 4)).toBe(REFERENCE_HELP);
    expect(formulaHelp("=", 1)).toBe(REFERENCE_HELP);
    // (A name typed: the list of functions shows instead)
    expect(formulaHelp("=SU", 3)).toBe(REFERENCE_HELP);
  });
});

describe("namedReferences", () => {
  it("finds the named cells a formula refers to, not functions, cells, rows or other tables' cell references", () => {
    const named = (formula: string) => namedReferences(formula).map(({ name, page, table }) => ({ name, ...(page ? { page } : {}), ...(table ? { table } : {}) }));
    expect(named("=SUM(A1:B2)*vat+prices!C3+[[Other]]fee+TRUE+[qty]+rates!fee+[[Other]]rates!vat")).toEqual([
      { name: "vat" },
      { name: "fee", page: "Other" },
      { name: "fee", table: { name: "rates" } },
      { name: "vat", table: { name: "rates", page: "Other" } },
    ]);
    expect(namedReferences("=pear[price]+vat").map((ref) => ref.name)).toEqual(["vat"]);
  });
});
