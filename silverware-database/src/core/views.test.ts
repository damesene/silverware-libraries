import { describe, expect, it } from "vitest";
import type { ViewDefinition } from "./view.ts";
import { validateView } from "./views.ts";

const VIEW: ViewDefinition = { name: "mine", label: "Mine", icon: "M", component: () => null };

describe("a view's definition", () => {
  it("takes properties as false or { hiddenByDefault }, colors as false, and says what else is wrong", () => {
    expect(validateView(VIEW)).toBeUndefined();
    expect(validateView({ ...VIEW, properties: false, colors: false })).toBeUndefined();
    expect(validateView({ ...VIEW, properties: { hiddenByDefault: true } })).toBeUndefined();
    expect(validateView({ ...VIEW, properties: null as unknown as false })).toMatch(/its properties is false or \{ hiddenByDefault/);
    expect(validateView({ ...VIEW, properties: { hiddenByDefault: "yes" } as unknown as false })).toMatch(/its properties/);
    expect(validateView({ ...VIEW, colors: true as unknown as false })).toMatch(/its colors is false/);
  });

  it("refuses the names a block keeps for its other lines (layout's entries among them)", () => {
    for (const name of ["layout", "id", "view"]) expect(validateView({ ...VIEW, name })).toBe(`"${name}" is reserved: a view cannot take the names layout, id, view`);
    expect(validateView({ ...VIEW, name: "layouts" })).toBeUndefined();
  });

  it("takes a component, refuses a view of 2.x naming the guide, and draws one giving both by its component", () => {
    const { component: _none, ...without } = VIEW;
    expect(validateView(without as ViewDefinition)).toBe('the view "mine" has no component');
    expect(validateView({ ...without, component: "Names" } as unknown as ViewDefinition)).toBe('the view "mine" has no component');
    expect(validateView({ ...without, render: () => {} } as unknown as ViewDefinition)).toBe('the view "mine" is written for Silverware Database 2 (render(host, element)): give it a component, see "Moving a view to 3.0" in Silverware Database\'s page');
    expect(validateView({ ...VIEW, render: () => {} } as unknown as ViewDefinition)).toBeUndefined();
  });
});
