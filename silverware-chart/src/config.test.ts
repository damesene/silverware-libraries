import { describe, expect, it } from "vitest";
import { type Configured, PATHS, readSettings } from "./config.ts";

/** Settings configured by path, the rest their fallbacks */
const configured = (values: Record<string, unknown>): Configured => ({ get: async (path, fallback) => (path in values ? values[path] : fallback) }) as Configured;

describe("Chart's settings", () => {
  it("read a chart's height as CSS, or a number as px, as every plugin's lengths read", async () => {
    expect((await readSettings(configured({}))).height).toBe("300px");
    expect((await readSettings(configured({ [PATHS.height]: "20em" }))).height).toBe("20em");
    expect((await readSettings(configured({ [PATHS.height]: 250 }))).height).toBe("250px");
    expect((await readSettings(configured({ [PATHS.height]: " " }))).height).toBe("300px");
  });
});

describe("Chart's commands", () => {
  it("name its settings as every plugin's, Silverware Chart: Settings, opening its own dialog", async () => {
    const { readFileSync } = await import("node:fs");
    const page = readFileSync(new URL("../silverware-chart-init.md", import.meta.url), "utf8");
    expect(page).toMatch(/name = "Silverware Chart: Settings",\n\s+run = function\(\)\n\s+silverwareChartJs\.openSettings\(\)/);
  });
});
