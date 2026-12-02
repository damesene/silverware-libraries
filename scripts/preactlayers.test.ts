import { describe, expect, it } from "vitest";
import { preactIn, preactOf } from "./preactlayers.ts";

describe("a file drawing with Preact", () => {
  it("by a module of Preact imported, any form, or by JSX", () => {
    expect(preactOf("a.ts", 'import { useState } from "preact/hooks";\n')).toBe("preact/hooks");
    expect(preactOf("a.ts", 'import type { VNode } from "preact";\n')).toBe("preact");
    expect(preactOf("a.ts", 'import "preact";\n')).toBe("preact");
    expect(preactOf("a.ts", 'const s = await import("@preact/signals");\n')).toBe("@preact/signals");
    expect(preactOf("a.ts", 'export { signal } from "@preact/signals";\n')).toBe("@preact/signals");
    // (A module the build refuses, all the same)
    expect(preactOf("a.ts", 'import { forwardRef } from "preact/compat";\n')).toBe("preact/compat");
    expect(preactOf("a.tsx", "export const x = 1;\n")).toBe("JSX");
  });

  it("not by a name alone, a comment's or a text's word, or another package", () => {
    expect(preactOf("a.ts", '// Preact draws it later\nconst preact = "preact";\nimport { x } from "preactish";\n')).toBeUndefined();
  });

  it("found in the folders given, each from the repository's root", () => {
    // (The core's API re-exports Preact; the page's geometry, the surface focused, the overlays and the marks are signals; what it draws is in JSX)
    expect(preactIn(["silverware-core/src"]).sort()).toEqual([
      "silverware-core/src/api.ts: preact",
      "silverware-core/src/page.ts: @preact/signals",
      "silverware-core/src/surfaces.ts: @preact/signals",
      "silverware-core/src/ui/dialog.tsx: JSX",
      "silverware-core/src/ui/float.ts: preact/hooks",
      "silverware-core/src/ui/marks.ts: @preact/signals",
      "silverware-core/src/ui/menu.tsx: JSX",
      "silverware-core/src/ui/mount.tsx: JSX",
      "silverware-core/src/ui/sidepanel.tsx: JSX",
      "silverware-core/src/ui/stack.ts: @preact/signals",
    ]);
    expect(preactIn(["silverware-core/src/ui/dialog.tsx", "silverware-core/src/index.ts"])).toEqual(["silverware-core/src/ui/dialog.tsx: JSX"]);
  });

  it("fails on a folder or file not there, or a folder of no source: a layer renamed checks nothing", () => {
    expect(() => preactIn(["silverware-database/src/stores"])).toThrow(/not in the repository/);
    expect(() => preactIn(["docs"])).toThrow(/has no source/);
  });
});
