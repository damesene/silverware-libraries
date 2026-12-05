// The SilverBullet API Silverware Chart uses: in SilverBullet the core's host
// and what it takes of the other plugins through the core's services
// (Silverware Table's, Silverware Layout's, where they are installed:
// host/silverbullet/index.ts `bridgeOf`), so no SilverBullet internals are
// needed.

import type { PositionOf } from "../../shared/placed.ts";
import type { Layout } from "../../shared/layout.ts";
import type { Tables } from "../../shared/tables.ts";

export type Bridge = {
  readonly getText: () => string | Promise<string>;
  readonly getCurrentPage: () => string | Promise<string>;
  readonly readPage: (name: string) => string | Promise<string>;
  // Optional: one edit of the page open (Update data); without it, a chart's data are not written
  readonly replaceRange?: (from: number, to: number, text: string) => unknown;
  // Optional: the cursor's offset, putting it somewhere (Edit source), a notification
  readonly getCursor?: () => unknown;
  readonly moveCursor?: (at: number) => unknown;
  readonly flash?: (message: string, type?: "info" | "error") => unknown;
  // Optional: SilverBullet's filter box (editor.filterBox), the option picked or nothing
  readonly filterBox?: (label: string, options: readonly Record<string, unknown>[]) => unknown;
  // Optional: without it, settings keep their defaults
  readonly getConfig?: (path: string, defaultValue: unknown) => unknown;
  // Where an element of the editor is in the page's text (the core's host's: which of two charts written alike a widget shows)
  readonly positionOf?: PositionOf;
  // Optional: `listener` told as the page's look may have changed (the core's host's `look`), the function given back stopping it
  readonly onLookChanged?: (listener: () => void) => () => void;
  // Optional: Silverware Table's API (a text's tables, its writes told), where it is installed
  readonly table?: Tables;
  // Optional: Silverware Layout's API, where it is installed: the charts laid out at the width their blocks keep
  readonly layout?: Layout;
};

/** The bridge's functions it cannot work without, missing from what the init page gave */
export function missingBridgeFunctions(bridge: Partial<Bridge>): string[] {
  return (["getText", "getCurrentPage", "readPage"] as const).filter((name) => typeof bridge[name] !== "function");
}

/** The modules: the parts that can be turned off with `silverware.chart.modules.<name>.enabled` (default on) */
export const MODULE_NAMES = ["mermaid", "types", "settings", "tables", "silverwareTable", "insert"] as const;
export type ModuleName = (typeof MODULE_NAMES)[number];

/** A module's name and what it does (the init page's config.define says the same) */
export const MODULE_LABELS: Readonly<Record<ModuleName, string>> = { mermaid: "Mermaid", types: "Chart types", settings: "Chart settings", tables: "Tables as sources", silverwareTable: "Silverware Table", insert: "Insert a chart" };
export const MODULE_DESCRIPTIONS: Readonly<Record<ModuleName, string>> = {
  mermaid: "Charts written as Mermaid (```mermaid blocks of xychart-beta and pie), which GitHub and other Mermaid renderers draw too.",
  types: "The built-in types of charts: bar, line, area, scatter, pie, doughnut, polar area, radar.",
  settings: "The settings every chart has, in its settings dialog: title, height, legend, stacked, smooth lines, the axes, each series' name, color and how it is drawn.",
  tables: "A markdown table as a chart's data, found by its place (above or below the chart, under a heading), followed as it is edited.",
  silverwareTable: "Where Silverware Table is installed: a table it named as a chart's data, and the chart's data written into its block with each edit of the table.",
  insert: "The command Silverware Chart: Insert chart (a chart under a table of the page) and the slash command /chart (a chart at the cursor), the table picked from a list.",
};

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
export async function readSettings(bridge: Partial<Bridge>): Promise<Settings> {
  const get = async (path: string, fallback: unknown) => {
    try {
      return await bridge.getConfig?.(path, fallback);
    } catch {
      return fallback;
    }
  };
  const modules = new Set<ModuleName>();
  for (const name of MODULE_NAMES) if ((await get(PATHS.module(name), true)) !== false) modules.add(name);
  const height = await get(PATHS.height, "300px");
  return { modules, height: typeof height === "string" && height.trim() ? height.trim() : "300px" };
}

