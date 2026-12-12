import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { Definitions, type DefinitionsReader, defineSource, readSources } from "./definitions.ts";

/** A reader keeping what it was told, in order; `refuse` its answer to a definition */
function reader(refuse = (_: unknown): string | undefined => undefined): DefinitionsReader & { told: unknown[] } {
  const told: unknown[] = [];
  return { told, define: (d) => (told.push(d), refuse(d)), anew: () => void told.push("anew"), done: () => void told.push("done") };
}

describe("the formulas' definitions, kept as given", () => {
  it("go to the reader as they come, its answer given back", () => {
    const definitions = new Definitions();
    const one = reader((d) => (d === "bad" ? "why" : undefined));
    definitions.read(one);
    expect(definitions.define("a")).toBeUndefined();
    expect(definitions.define("bad")).toBe("why");
    definitions.anew();
    expect(one.told).toEqual(["a", "bad", "anew"]);
  });

  it("without a reader are kept, and given to the one that comes, as of the last load", () => {
    const definitions = new Definitions();
    expect(definitions.define("old")).toBeUndefined();
    definitions.anew();
    definitions.define("new");
    definitions.define("more");
    const late = reader();
    definitions.read(late);
    expect(late.told).toEqual(["new", "more"]);
  });

  it("of before are kept while a load has defined none yet, the reader told it loaded after them", () => {
    const definitions = new Definitions();
    definitions.define("kept");
    definitions.anew();
    const late = reader();
    definitions.read(late);
    // (The reader keeps them until the load gives them again or ends, as the registry does: customFunctionsAnew)
    expect(late.told).toEqual(["kept", "anew"]);
  });

  it("of before go as a load that gave none ends; the reader told", () => {
    const definitions = new Definitions();
    const one = reader();
    definitions.read(one);
    definitions.define("gone");
    definitions.anew();
    definitions.done();
    expect(one.told).toEqual(["gone", "anew", "done"]);
    const late = reader();
    definitions.read(late);
    expect(late.told).toEqual([]);
  });

  it("go to the newest reader alone", () => {
    const definitions = new Definitions();
    const [first, second] = [reader(), reader()];
    definitions.read(first);
    definitions.read(second);
    definitions.define("x");
    expect(first.told).toEqual([]);
    expect(second.told).toEqual(["x"]);
  });
});

describe("silverware.formulas.defineSource", () => {
  it("takes one source or a list of them (a Lua list too), each read alone, the mistakes said together", () => {
    const read = reader((d) => ((d as { name?: string }).name === "bad" ? "bad is no source." : undefined));
    readSources(read);
    expect(defineSource({ name: "one" })).toBeUndefined();
    expect(defineSource([{ name: "two" }, { name: "bad" }, { name: "three" }])).toBe("bad is no source.");
    expect(defineSource({ 1: { name: "four" }, 2: { name: "bad" } })).toBe("bad is no source.");
    expect(read.told).toEqual([{ name: "one" }, { name: "two" }, { name: "bad" }, { name: "three" }, { name: "four" }, { name: "bad" }]);
  });
});

// docs/silverware-core.md, *Services* G: the core's API page makes them anew once per load, before the plugins' pages
describe("who makes the formulas' definitions anew", () => {
  const root = resolve(import.meta.dirname, "..", "..");
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return name === "node_modules" || name === "ui-tests" ? [] : files(path);
      return /\.(md|ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
    });
  const plugins = readdirSync(root).filter((name) => /^silverware-/.test(name) && name !== "silverware-core");
  // (The core's reset, the registry's, and the sources' provider's own: Silverware Table's, which the core's reset reaches)
  const resetting = /\b(formulasAnew|formulasDone|customFunctionsAnew|customFunctionsDone)\b|\b[sS]ources\.(anew|done)\(/;

  it("is the core's API page alone: no plugin's page nor code", () => {
    expect(plugins.length).toBeGreaterThan(10);
    const found = plugins.flatMap((plugin) => files(join(root, plugin))).filter((path) => resetting.test(readFileSync(path, "utf8")));
    expect(found.map((path) => relative(root, path).split(sep).join("/"))).toEqual([]);
    const page = readFileSync(join(root, "silverware-core", "silverware-core-api.md"), "utf8");
    expect(page).toMatch(/-- priority: 60\n[\s\S]*silverwareCoreJs\.formulasAnew\(\)/);
    expect(page).toMatch(/-- priority: -900\n[\s\S]*\.formulasDone\(\)/);
  });
});
