// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { type SilverBulletApi, silverBulletHost } from "../../../../silverware-core/src/host/silverbullet/silverbullet.ts";
import { bridgeOf } from "./index.ts";

describe("Silverware Chart's bridge, of the core's host", () => {
  it("picks a table by the filter box, each option's hint and the field's own given, the option picked's index given back", async () => {
    const asked: unknown[] = [];
    const made = silverBulletHost();
    made.handed({ filterBox: async (...args: unknown[]) => (asked.push(...args), { index: 1 }) } as unknown as SilverBulletApi);
    const picked = await bridgeOf(made.host, {}).filterBox!("Table", [
      { name: "prices", hint: "above", index: 0 },
      { name: "costs", hint: "below", index: 1 },
    ]);
    expect(picked).toEqual({ index: 1 });
    expect(asked).toEqual(["Table", [{ name: "prices", hint: "above", index: 0 }, { name: "costs", hint: "below", index: 1 }], "Type to find a table"]);
  });

  it("keeps what the init page hands over of its own", () => {
    const tables = () => [];
    expect(bridgeOf(silverBulletHost().host, { tables, layout: "layout" })).toMatchObject({ tables, layout: "layout" });
  });
});
