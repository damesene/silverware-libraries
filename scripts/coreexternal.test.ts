// A plugin's bundle takes Silverware Core and Preact from the core's bundle beside it, never a copy of its own
// (scripts/coreexternal.mjs): built as scripts/build.mjs builds a plugin, from a component in JSX.
import * as esbuild from "esbuild";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { coreBeside, preactOfCore } from "./coreexternal.mjs";

const ROOT = join(import.meta.dirname, "..");

async function bundle(contents: string, plugin = coreBeside) {
  const result = await esbuild.build({
    stdin: { contents, loader: "tsx", resolveDir: ROOT, sourcefile: "plugin.tsx" },
    tsconfig: join(ROOT, "tsconfig.json"),
    bundle: true,
    format: "esm",
    target: "es2022",
    minify: true,
    write: false,
    logLevel: "silent",
    alias: { "silverware-core": "./silverware-core/src/api.ts" },
    plugins: [plugin],
  });
  return result.outputFiles[0]!.text;
}

describe("a plugin's bundle", () => {
  it("imports JSX, hooks, signals and the core from the core's bundle, and bundles none of Preact", async () => {
    const built = await bundle(
      'import { VERSION } from "silverware-core";\nimport { FormulaError } from "silverware-core/formulas";\nconsole.log(FormulaError);\nimport { useState } from "preact/hooks";\nimport { signal } from "@preact/signals";\nimport { render } from "preact";\nconst s = signal(VERSION);\nfunction A() { const [n] = useState(1); return <><b>{n}</b>{s}</>; }\nrender(<A />, document.body);\n',
    );
    const imported = [...built.matchAll(/import\{([^}]*)\}from"([^"]+)"/g)];
    // (A statement per module written, each the one module: evaluated once)
    expect(new Set(imported.map(([, , from]) => from))).toEqual(new Set(["./silverware-core.js", "./silverware-core-formulas.js"]));
    const names = imported.flatMap(([, list]) => list!.split(",").map((one) => one.split(" as ")[0]!.trim()));
    expect(names.sort()).toEqual(["FormulaError", "Fragment", "VERSION", "jsx", "jsxs", "render", "signal", "useState"].sort());
    // (Nothing of Preact's own code: the bundle is the component alone)
    expect(built.length).toBeLessThan(500);
  });

  it("refuses a module of Preact the core does not re-export: bundled, it would be a second Preact", async () => {
    await expect(bundle('import { forwardRef } from "preact/compat";\nconsole.log(forwardRef);\n')).rejects.toThrow(/preact\/compat is not re-exported by Silverware Core/);
    await expect(bundle('import { signal } from "@preact/signals-core";\nconsole.log(signal);\n')).rejects.toThrow(/second Preact/);
  });

  it("refuses the core's test host: a SilverBullet in memory is for tests and the playground alone", async () => {
    await expect(bundle('import { testHost } from "silverware-core/testing";\nconsole.log(testHost);\n')).rejects.toThrow(/silverware-core\/testing is Silverware Core's test host/);
  });
});

describe("a page of the playground", () => {
  it("bundles the core with Preact, Preact's own packages taking theirs (@preact/signals its signals-core)", async () => {
    const built = await bundle('import { signal } from "@preact/signals";\nimport { VERSION } from "silverware-core";\nconsole.log(signal(VERSION));\n', preactOfCore);
    expect(built).not.toContain("import");
  });

  it("refuses a module of Preact the core does not re-export, in our code", async () => {
    await expect(bundle('import { forwardRef } from "preact/compat";\nconsole.log(forwardRef);\n', preactOfCore)).rejects.toThrow(/preact\/compat is not re-exported by Silverware Core/);
    await expect(bundle('import { signal } from "@preact/signals-core";\nconsole.log(signal);\n', preactOfCore)).rejects.toThrow(/second Preact/);
  });
});
