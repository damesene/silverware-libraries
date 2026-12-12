// Silverware Chart's settings as configured: the modules, where each setting is (`PATHS`), and the settings read once
// it starts, through the platform's settings (in SilverBullet the core's host's: its configuration).
import type { Platform } from "../../shared/platform.ts";

/** Where the settings are read from: the platform's settings (SilverBullet's configuration) */
export type Configured = Pick<Platform["settings"], "get">;

/** The modules: the parts that can be turned off with `silverware.chart.modules.<name>.enabled` (default on) */
export const MODULE_NAMES = ["mermaid", "types", "settings", "tables", "silverwareTable", "insert"] as const;
export type ModuleName = (typeof MODULE_NAMES)[number];

/**
 * Each module as the settings dialog and the Configuration Manager name it (silverware-chart-init.md's `ui` labels and
 * descriptions say the same, src/settings.test.ts)
 */
export const MODULE_LABELS: Readonly<Record<ModuleName, string>> = {
  mermaid: "Mermaid charts",
  types: "Built-in chart types",
  settings: "Each chart's Settings…",
  tables: "Tables as data",
  silverwareTable: "Silverware Table's tables",
  insert: "Insert a chart",
};
export const MODULE_DESCRIPTIONS: Readonly<Record<ModuleName, string>> = {
  mermaid: "Draws ```mermaid blocks of xychart-beta and pie as charts.",
  types: "Bar, line, area, scatter, pie, doughnut, polar area and radar.",
  settings: "What a chart's own Settings… dialog offers: its title, height, legend and axes, the rows of its table, each series' name, color and look.",
  tables: "A markdown table as a chart's data (above or below the chart, or under a heading, on this page or another), followed as you edit it.",
  silverwareTable: "Where Silverware Table is installed: a table it names as a chart's data, the chart's data written with each edit of the table.",
  insert: "The command Silverware Chart: Insert chart and the slash command /chart.",
};

/** The height's name and description, as the settings dialog and the Configuration Manager give them */
export const HEIGHT_LABEL = "Default height";
export const HEIGHT_DESCRIPTION = "For a chart whose block sets no height: a number is pixels, or CSS such as 20em.";
export const DEFAULT_HEIGHT = "300px";

/** A height as configured, as CSS: a number (or a text of digits alone) in pixels; none where it is no length */
export function heightOf(value: unknown): string | undefined {
  if (typeof value === "number") return Number.isFinite(value) && value > 0 ? `${value}px` : undefined;
  if (typeof value !== "string" || !value.trim()) return undefined;
  const text = value.trim();
  return /^\d+(\.\d+)?$/.test(text) ? (Number(text) > 0 ? `${text}px` : undefined) : text;
}

/** Where each setting is in SilverBullet's configuration */
export const PATHS = {
  height: "silverware.chart.height",
  module: (name: ModuleName) => `silverware.chart.modules.${name}.enabled`,
} as const;

/** Silverware Chart's settings, read as it starts (a change applies on reload) */
export type Settings = {
  readonly modules: ReadonlySet<ModuleName>;
  // A chart's height where its block says none (CSS)
  readonly height: string;
};

/** The settings as configured, each its default where it is not set or not valid */
export async function readSettings(configured: Configured): Promise<Settings> {
  const get = async (path: string, fallback: unknown) => {
    try {
      return await configured.get(path, fallback);
    } catch {
      return fallback;
    }
  };
  const modules = new Set<ModuleName>();
  for (const name of MODULE_NAMES) if ((await get(PATHS.module(name), true)) !== false) modules.add(name);
  // (A number is px, as every plugin's lengths read: 300 is 300px, "300" too)
  return { modules, height: heightOf(await get(PATHS.height, DEFAULT_HEIGHT)) ?? DEFAULT_HEIGHT };
}

