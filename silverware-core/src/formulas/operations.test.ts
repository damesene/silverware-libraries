// The formulas' operations a plugin calls whole (the public module's): whether a formula reads as one, what a formula
// and a table's formulas read besides the table, what a formula's field offers as a name is typed. Silverware Table
// and Database each call these instead of the steps they are made of.
import { describe, expect, it } from "vitest";
import { attributeIn, type ModelCell, NO_ATTRIBUTES, type TableModel, withAttributeIn } from "../../../shared/table/model.ts";
import { modelCellNames, modelRowNames } from "../../../shared/table/names.ts";
import { fieldCompletion, type FormulaCells, formulaReads, tableReads, validateFormula } from "../formulas.ts";

const cells: FormulaCells = {
  formulaOf: (cell) => {
    const formula = attributeIn(cell.attributes, "test", "f");
    return formula === undefined ? undefined : { formula, value: cell.content };
  },
  formulaCell: (value, formula, from) => ({ content: value, attributes: withAttributeIn(from?.attributes ?? NO_ATTRIBUTES, "test", "f", formula) }),
  withoutFormula: (cell) => ({ content: cell.content, attributes: withAttributeIn(cell.attributes, "test", "f", undefined) }),
  rowNames: modelRowNames,
  cellNames: modelCellNames,
};

const formula = (text: string): ModelCell => cells.formulaCell("", text);
const table = (...formulas: string[]): TableModel => ({
  attributes: NO_ATTRIBUTES,
  columns: [{ header: "A", align: "", attributes: NO_ATTRIBUTES }],
  rows: formulas.map((text) => ({ cells: [formula(text)], attributes: NO_ATTRIBUTES })),
});

describe("validateFormula", () => {
  it("says why a formula does not read, nothing where it does; its = may be left out", () => {
    expect(validateFormula("=SUM(A1:A3)")).toBeUndefined();
    expect(validateFormula("SUM(A1:A3)")).toBeUndefined();
    expect(validateFormula("  =1+2  ")).toBeUndefined();
    expect(validateFormula("=1+")).toBe("the formula ends too early");
    expect(validateFormula("1+")).toBe("the formula ends too early");
    expect(validateFormula("")).toBe("the formula is empty");
  });
});

describe("formulaReads", () => {
  it("names the page's tables (lowercase, a deleted reference's too), the other pages and the sources as written", () => {
    const reads = formulaReads("=SORT(People![name]) & [[Other]]x!A1 & tasks!#REF! & COUNTA(@Todo) & [[Notes]]vat");
    expect(reads.tables).toEqual(["people", "tasks"]);
    expect(reads.pages).toEqual(["Other", "Notes"]);
    expect(reads.sources).toEqual(["Todo"]);
  });

  it("tells a call of a function not built in (it may be defined later) and a result not of what it reads alone", () => {
    expect(formulaReads("=SUM([a]) + ROUND(1.5, 0)")).toMatchObject({ customFunctions: false, pure: true });
    expect(formulaReads("=TODAY() + 1")).toMatchObject({ customFunctions: false, pure: false });
    expect(formulaReads("=MYTAX([a])")).toMatchObject({ customFunctions: true, pure: false });
    expect(formulaReads("1+2")).toMatchObject({ tables: [], pages: [], sources: [], customFunctions: false, pure: true });
  });
});

describe("tableReads", () => {
  it("is what every formula of a table reads, together: tables and sources lowercase, pages as written", () => {
    const reads = tableReads(cells, table("=Prices!B1+[[Other]]stock!A1", "=SUM(@Tasks[n])", "=B1"));
    expect(reads.tables).toEqual(new Set(["prices"]));
    expect(reads.pages).toEqual(new Set(["Other"]));
    expect(reads.sources).toEqual(new Set(["tasks"]));
    expect(reads.customFunctions).toBe(false);
    expect(tableReads(cells, table("=1", "=VAT(2)")).customFunctions).toBe(true);
  });

  it("reads a calculated table's formulas and those it holds, as its cells'", () => {
    const own = table();
    const reads = tableReads({ ...cells, calculated: () => ({ formulas: ["=SORT(tasks![#Data])"], calculate: () => own, follow: () => own }), held: () => ({ formulas: ["=@people[name]"], follow: () => own }) }, own);
    expect(reads.tables).toEqual(new Set(["tasks"]));
    expect(reads.sources).toEqual(new Set(["people"]));
  });
});

describe("fieldCompletion", () => {
  it("offers functions as a name is typed, each shown without its ( and put in with it, its place in the text as typed", () => {
    const made = fieldCompletion("SUMI", 4);
    expect(made?.from).toBe(0);
    expect(made?.to).toBe(4);
    expect(made?.choices).toContainEqual({ label: "SUMIFS", insert: "SUMIFS(", kind: "function" });
    expect(fieldCompletion("=SUMI", 5)?.from).toBe(1);
  });

  it("offers the columns given in [ ], by their names, put in by their ids", () => {
    const made = fieldCompletion("=[@un", 5, { columns: [{ name: "Unit price", id: "unit_price" }, { name: "Qty", id: "qty" }] });
    expect(made?.choices).toEqual([{ label: "Unit price", insert: "unit_price]", kind: "column" }]);
  });

  it("offers the names given, a table with its !, a cell of another table with its table's, the whole name typed first", () => {
    const made = fieldCompletion("=pr", 3, { names: [{ kind: "table", name: "prices" }, { kind: "cell", name: "pr", table: "rates" }] });
    expect(made?.choices.slice(0, 2)).toEqual([
      { label: "rates!pr", insert: "rates!pr", kind: "cell" },
      { label: "prices", insert: "prices!", kind: "table" },
    ]);
  });

  it("offers nothing in a text in quotes or where nothing starts so", () => {
    expect(fieldCompletion('="SU', 4)).toBeUndefined();
    expect(fieldCompletion("=ZZZZ", 5)).toBeUndefined();
  });
});
