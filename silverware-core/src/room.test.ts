import { describe, expect, it } from "vitest";
import { roomVariable } from "./room.ts";

describe("the room a bar docked at an edge takes", () => {
  it("is a variable of the root by its edge (set by Silverware Core's page.setRoom)", () => {
    expect(roomVariable("top")).toBe("--sw-room-top");
    expect(roomVariable("bottom")).toBe("--sw-room-bottom");
  });
});
