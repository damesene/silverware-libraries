// Which series AutoFill tries: the built-in ones (builtin/) and the custom
// ones the user defines (custom.ts), and what fills a line when none fits: its
// values over again, as a spreadsheet does.
import { BUILT_IN_SERIES } from "./builtin/index.ts";
import type { Generator, Series } from "./series.ts";
import { LoadDefinitions } from "../../../shared/definitions.ts";

// The custom series over the loads of Space Lua (shared/definitions.ts: those of the load before kept until it gives
// them again or ends, calls in one load adding up)
const custom = new LoadDefinitions<Series>({ key: (series) => series.name });

/**
 * Every series, in the order they are tried: the custom ones first (so they
 * can take values a built-in one would), except one with a built-in one's
 * name, which is tried in its place
 */
export function allSeries(): readonly Series[] {
  const own = custom.values();
  const replacing = new Map(own.map((s) => [s.name, s]));
  return [...own.filter((s) => !BUILT_IN_SERIES.some((b) => b.name === s.name)), ...BUILT_IN_SERIES.map((s) => replacing.get(s.name) ?? s)];
}

/** What the values go on with: the first series that fits them, else the values over again */
export function seriesFor(values: readonly string[]): { readonly name: string; readonly next: Generator } {
  for (const series of allSeries()) {
    const next = series.match(values);
    if (next) return { name: series.name, next };
  }
  const k = values.length;
  return { name: "repeat", next: (i) => values[((i % k) + k) % k] ?? "" };
}

/** Custom series, added to those this load defined (one of the same name replaced: the last of a name) */
export function defineCustomSeries(series: readonly Series[]): void {
  custom.define(series);
}

/**
 * Space Lua is loaded again: the scripts define the series anew. Those of
 * before are kept until this load defines them again or ends.
 */
export function customSeriesAnew(): void {
  custom.anew();
}

/** Space Lua has loaded: the series of before it did not define again taken off; whether there were any */
export function customSeriesDone(): boolean {
  return custom.done();
}

/** Forgets the custom series */
export function clearCustomSeries(): void {
  custom.clear();
}
