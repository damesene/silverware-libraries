import { describe, expect, it } from "vitest";
import { beyondOverlays, overlayNames } from "./coreoverlays.ts";

describe("the core's overlays alone", () => {
  const overlays = overlayNames();

  it("reads the overlays' names of the core's public module", () => {
    expect([...overlays]).toEqual(expect.arrayContaining(["overlays", "Dialogs", "DialogLook"]));
    expect(overlays.has("page")).toBe(false);
  });

  it("finds what is taken of silverware-core beyond them, imported or re-exported", () => {
    expect(beyondOverlays('import { type Dialogs, overlays } from "silverware-core";', overlays)).toEqual([]);
    expect(beyondOverlays('import { overlays, page } from "silverware-core";', overlays)).toEqual(["page"]);
    expect(beyondOverlays('export { page } from "silverware-core";', overlays)).toEqual(["page"]);
    expect(beyondOverlays('export * from "silverware-core";', overlays)).toHaveLength(1);
    expect(beyondOverlays('import * as core from "silverware-core";', overlays)).toHaveLength(1);
    expect(beyondOverlays('import { el } from "../shared/elements.ts";', overlays)).toEqual([]);
    expect(beyondOverlays('export const NAME = "silverware-core";', overlays)).toEqual([]);
    expect(beyondOverlays('import "silverware-core";', overlays)).toHaveLength(1);
  });
});
