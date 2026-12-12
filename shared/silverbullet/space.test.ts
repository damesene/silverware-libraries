import { describe, expect, it } from "vitest";
import { documentUrl, namesOf } from "./space.ts";

describe("SilverBullet's space", () => {
  it("gives a file's URL as SilverBullet serves it", () => {
    expect(documentUrl("Pics/my cat.png")).toBe(".fs/Pics/my%20cat.png");
    expect(documentUrl("/a.pdf")).toBe(".fs/a.pdf");
  });

  it("lists the names, as Space Lua hands them over", () => {
    expect(namesOf([{ name: "A" }, "B", { other: 1 }])).toEqual(["A", "B"]);
    expect(namesOf({ 1: { name: "C" } })).toEqual(["C"]);
    expect(namesOf({})).toEqual([]);
  });
});
