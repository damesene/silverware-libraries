// What Silverware Icons draws with: Preact only in the layers that draw (scripts/preactlayers.ts), none in its sets'
// shapes, manifest and registry, which draw nothing.
import { describe, expect, it } from "vitest";
import { preactIn } from "../../scripts/preactlayers.ts";

describe("Preact", () => {
  it("is in no layer that draws nothing", () => {
    expect(preactIn(["silverware-icons/src/manifest.ts", "silverware-icons/src/registry.ts", "silverware-icons/src/set.ts"])).toEqual([]);
  });
});
