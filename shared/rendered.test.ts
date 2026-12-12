// The contract of markdown rendered outside the editor: the API as taken from Silverware Layout's, else a stand-in that
// has nothing drawn and tells nothing.
import { describe, expect, it } from "vitest";
import { renderedOf } from "./rendered.ts";

describe("renderedOf", () => {
  it("gives the API taken", () => {
    const api = { items: () => [], ranges: () => [{ from: 1, to: 2 }], onChange: () => () => undefined, drawInFields: () => () => undefined };
    expect(renderedOf(api)).toBe(api);
  });

  it("gives a stand-in where none was taken", () => {
    const rendered = renderedOf(undefined);
    expect(rendered.items()).toEqual([]);
    expect(rendered.ranges("text")).toEqual([]);
    expect(typeof rendered.onChange(() => undefined)).toBe("function");
  });
});
