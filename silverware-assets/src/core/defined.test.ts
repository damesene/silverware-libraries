// What Space Lua defines with Silverware Assets (`silverware.assets.defineTypes`, `defineActions`): checked, registered,
// made anew each load of Space Lua without drawing a type given alike anew, those no longer given taken off as it ends.
import { describe, expect, it, vi } from "vitest";
import type { AssetAction, AssetType } from "../../../shared/assets.ts";
import { LuaDefinitions } from "./defined.ts";
import { AssetRegistry } from "./registry.ts";

const ICON = "<svg xmlns='http://www.w3.org/2000/svg'></svg>";
const type = (name: string, ext = name): AssetType => ({ name, match: { kind: ["file"], ext: [ext] }, icon: ICON });
const action = (name: string): AssetAction => ({ name, fits: () => true, run: () => undefined });

function setUp() {
  const problems: string[] = [];
  const registry = new AssetRegistry((message) => problems.push(message));
  // (A built-in one, which a definition of its name replaces and which comes back as that is taken off)
  const builtin = type("pdf");
  registry.types.registerDefault(builtin);
  const changed = vi.fn();
  registry.onChange(changed);
  return { registry, builtin, changed, problems, defined: new LuaDefinitions(registry) };
}

describe("Space Lua's definitions of Silverware Assets", () => {
  it("registers each type and action given: one, a list, a module's default, a Lua table's items", () => {
    const { registry, defined } = setUp();
    expect(defined.types.define(type("one"))).toBeUndefined();
    expect(defined.types.define([type("two"), type("three")])).toBeUndefined();
    expect(defined.types.define({ default: [type("four")] })).toBeUndefined();
    expect(defined.types.define({ 1: type("five"), 2: type("six") })).toBeUndefined();
    expect(defined.actions.define({ default: action("shout") })).toBeUndefined();
    expect(registry.types.all.map((one) => one.name)).toEqual(["pdf", "one", "two", "three", "four", "five", "six"]);
    expect(registry.actions.get("shout")?.name).toBe("shout");
  });

  it("tells what is wrong with a definition, the others defined, none told by the registry itself", () => {
    const { registry, defined, problems } = setUp();
    expect(defined.types.define([type("good"), { name: "bad", match: { kind: [] }, icon: ICON }, { match: { kind: ["file"] }, icon: ICON }])).toBe(
      "Silverware Assets: types of file not defined: the type bad matches no kind of asset; a type has no name",
    );
    expect(registry.types.get("good")).toBeDefined();
    expect(registry.types.get("bad")).toBeUndefined();
    expect(defined.actions.define({ name: "noRun", fits: () => true })).toBe("Silverware Assets: actions on files not defined: the action noRun has no fits or run");
    expect(defined.types.define(undefined)).toBe("Silverware Assets: types of file not defined: nothing was given to define");
    expect(problems).toEqual([]);
  });

  it("of a name defined twice in one load the last counts, told within one call alone; taken off, what the first replaced comes back", () => {
    const { registry, builtin, defined } = setUp();
    const first = type("pdf");
    const last = type("pdf");
    expect(defined.types.define([type("pdf"), first])).toBe("Silverware Assets: types of file defined again (the last definition counts): pdf");
    // (Another call's, as a user's script over a viewer's type: replaced quietly, the later counting)
    expect(defined.types.define(last)).toBeUndefined();
    expect(registry.types.get("pdf")).toBe(last);
    // (The same object given again is no second definition)
    expect(defined.types.define([last, last])).toBeUndefined();
    defined.anew();
    defined.done();
    expect(registry.types.get("pdf")).toBe(builtin);
  });

  it("a load of Space Lua giving the same definition again keeps it as it is: nothing registered anew, no file drawn anew", () => {
    const { registry, defined, changed } = setUp();
    const pdf = type("pdf");
    defined.types.define(pdf);
    changed.mockClear();
    defined.anew();
    // (Kept meanwhile: the files drawn before the scripts define again keep it)
    expect(registry.types.get("pdf")).toBe(pdf);
    expect(defined.types.define(pdf)).toBeUndefined();
    defined.done();
    expect(registry.types.get("pdf")).toBe(pdf);
    expect(changed).not.toHaveBeenCalled();
  });

  it("a load giving another definition of a name replaces the one before, not beside it; taken off later, the built-in one comes back", () => {
    const { registry, builtin, defined } = setUp();
    defined.types.define(type("pdf"));
    defined.anew();
    const again = type("pdf", "PDF");
    expect(defined.types.define(again)).toBeUndefined();
    defined.done();
    expect(registry.types.all.filter((one) => one.name === "pdf")).toEqual([again]);
    defined.anew();
    defined.done();
    expect(registry.types.get("pdf")).toBe(builtin);
  });

  it("those a load does not give again are taken off as it ends, not before", () => {
    const { registry, defined } = setUp();
    defined.types.define(type("gone"));
    defined.actions.define(action("goneToo"));
    defined.anew();
    defined.types.define(type("other"));
    expect(registry.types.get("gone")).toBeDefined();
    defined.done();
    expect(registry.types.get("gone")).toBeUndefined();
    expect(registry.actions.get("goneToo")).toBeUndefined();
    expect(registry.types.get("other")).toBeDefined();
  });
});

describe("a type's wide element", () => {
  // The attribute is public (the library page, *Your own types and actions*): under Assets' prefix, and the style page
  // lays out what carries it
  it("is data-swa-wide, and the style page reads it", async () => {
    const { readFileSync } = await import("node:fs");
    const { ASSET_WIDE_ATTRIBUTE } = await import("../../../shared/assets.ts");
    expect(ASSET_WIDE_ATTRIBUTE).toBe("data-swa-wide");
    const style = readFileSync(new URL("../../silverware-assets-style.md", import.meta.url), "utf8");
    expect(style).toContain(`[${ASSET_WIDE_ATTRIBUTE}]`);
    expect(style).not.toContain("data-asset-wide");
    const page = readFileSync(new URL("../../silverware-assets.md", import.meta.url), "utf8");
    expect(page).toContain(`\`${ASSET_WIDE_ATTRIBUTE}\``);
  });
});
