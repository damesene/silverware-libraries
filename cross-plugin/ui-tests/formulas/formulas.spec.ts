// One registry of the formulas' functions for every plugin (docs/silverware-core.md, *Services* G; P1): a function a
// space's script defines once by silverware.formulas.defineFunctions is calculated in a table and in a database's
// formula, an error its helpers make told as an error by both (the engine's classes one copy in the window).
import { expect, root, test } from "../helpers.ts";

/** The functions, a module of the space: VAT (the library page's example, at 21 %) and NOPE, an error of the helpers' */
const FUNCTIONS = `export default ({ toNumber, FormulaError }) => [
  { name: "VAT", minArgs: 1, maxArgs: 1, call: ([amount]) => toNumber(amount) * 1.21 },
  { name: "NOPE", minArgs: 0, maxArgs: 0, call: () => new FormulaError("#N/A", "never") },
];
`;

test("a function defined once by silverware.formulas.defineFunctions is calculated in a table and in a database, its helpers' error told by both", async ({ page, space, library }) => {
  // The script and its module under Library/ (space-lua runs only there), Space Lua loading them as it starts
  const at = await library({ "functions.js": FUNCTIONS });
  await library({ "Functions.md": `\`\`\`space-lua\nsilverware.formulas.defineFunctions(js.importFromSpace("${at}/functions.js"))\n\`\`\`\n` });
  const properties = [
    "    price: { type: number, label: Price }",
    '    gross: { type: formula, label: Gross, formula: "=VAT([@price])" }',
    '    caught: { type: formula, label: Caught, formula: "=IFERROR(NOPE(), \\"caught\\")" }',
  ].join("\n");
  await space.open(
    {
      Page: "# Page\n\n```silverware-database\nid: prices\nview: table\n```\n",
      "Page/db-prices": root("prices", "Prices", properties),
      "Page/db-prices/Pear": "---\ntags: [db]\nprice: 100\n_database:\n  rank: a0\n---\n",
    },
    "Page",
  );
  // The database's formulas
  const cell = (key: string) => page.locator("[data-testid='swd-table'] tbody tr", { hasText: "Pear" }).locator(`td[data-key="${key}"]`);
  await expect(cell("gross")).toHaveText("121");
  await expect(cell("caught")).toHaveText("caught");
  // The table's, by its Space Lua API (a formula calculated by Silverware Table's engine, as a page's expression)
  const evaluated = (formula: string) =>
    page.evaluate(
      async (formula) => String(await (window as unknown as { client: { clientSystem: { localSyscall(name: string, args: unknown[]): Promise<unknown> } } }).client.clientSystem.localSyscall("lua.evalExpression", [`silverware.table.evaluateText(${JSON.stringify(formula)})`])),
      formula,
    );
  await expect.poll(() => evaluated("=VAT(100)")).toBe("121");
  await expect.poll(() => evaluated('=IFERROR(NOPE(), "caught")')).toBe("caught");
});
