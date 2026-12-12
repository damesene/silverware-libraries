import { describe, expect, it } from "vitest";
import { type SilverBulletApi, silverBulletHost } from "../../silverware-core/src/host/silverbullet/silverbullet.ts";
import { withPages } from "./index.ts";

describe("the space's pages a link is completed from", () => {
  it("are the init page's where it lists them, else the core's host's, none without either", async () => {
    const made = silverBulletHost();
    made.handed({ listPages: async () => [{ name: "Alpha" }, { name: "Beta" }] } as unknown as SilverBulletApi);
    const own = async () => ["Own"];
    expect(withPages({ listPages: own }, made.host).listPages).toBe(own);
    expect(await withPages({ historyAtWindow: true }, made.host).listPages!()).toEqual(["Alpha", "Beta"]);
    expect(withPages({}, undefined).listPages).toBeUndefined();
  });
});
