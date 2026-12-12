import { describe, expect, it } from "vitest";
import { importedPath, importsOf } from "./sourcecode.ts";

describe("what a file imports, one reading for every guard", () => {
  it("reads imports, re-exports, side effects and import(), types marked, comments left out", () => {
    const text = [
      'import { a, type B } from "./a.ts";',
      'import type { C } from "../c.ts";',
      "import D, {",
      "  e,",
      "  f as g,",
      '} from "silverware-core";',
      'import * as h from "preact";',
      'import "./side.ts";',
      'export { i } from "./i.ts";',
      'export type { J } from "./j.ts";',
      'export * from "./k.ts";',
      '// import { no } from "./comment.ts";',
      '/* export { no } from "./block.ts"; */',
      'const later = () => import("./later.ts");',
      'export const text = "from nowhere";',
      'type V = typeof import("./vendor.ts");',
    ].join("\n");
    expect(importsOf(text)).toEqual([
      { spec: "./a.ts", typeOnly: false, dynamic: false },
      { spec: "../c.ts", typeOnly: true, dynamic: false },
      { spec: "silverware-core", typeOnly: false, dynamic: false },
      { spec: "preact", typeOnly: false, dynamic: false },
      { spec: "./side.ts", typeOnly: false, dynamic: false },
      { spec: "./i.ts", typeOnly: false, dynamic: false },
      { spec: "./j.ts", typeOnly: true, dynamic: false },
      { spec: "./k.ts", typeOnly: false, dynamic: false },
      { spec: "./later.ts", typeOnly: false, dynamic: true },
      { spec: "./vendor.ts", typeOnly: true, dynamic: true },
    ]);
  });

  it("gives an import's path from the repository's root, a package's as written", () => {
    expect(importedPath("silverware-chart/src/core/x.ts", "../../../shared/icons.tsx")).toBe("shared/icons.tsx");
    expect(importedPath("silverware-chart/src/core/x.ts", "preact")).toBe("preact");
  });
});
