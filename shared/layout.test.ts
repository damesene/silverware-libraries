import { describe, expect, it } from "vitest";
import { type Layout, type LayoutProvider, layoutOf } from "./layout.ts";

describe("The layout a widget's plugin registers with", () => {
  const api: Layout = { register: () => () => undefined };
  const provider: LayoutProvider = { name: "table", selector: ".sb-table-widget", read: () => ({}), write: async () => undefined };

  it("Silverware Layout's API where it was taken (its version the services' to check)", () => {
    expect(layoutOf(api)).toBe(api);
  });

  it("else the stand-in: a provider registered lays nothing out, and unregisters", () => {
    const layout = layoutOf(undefined);
    expect(() => layout.register(provider)()).not.toThrow();
  });
});
