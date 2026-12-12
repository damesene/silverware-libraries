// How a rendering baseline is compared with what a run reads, and written anew (scripts/ui-test-baselines.ts
// `expectBaseline`): pure, so its rules are unit-tested (ui-test-compare.test.ts).

/**
 * How far a box may move or grow, in px, and still be the same (rounding, a font's hinting); the only numbers kept.
 * In CI 2: the baselines are written on another machine, and a text's width in the same font differs by a pixel or two
 * between machines (CI's first run, 2026-12-12: a table's column 412 px against 413, a menu 2 px aside)
 */
export const TOLERANCE = process.env.CI ? 2 : 1;

/** How far past an edge an element may reach and still be seen whole (`seenOf`): a pixel's rounding, on every machine */
export const SEEN_TOLERANCE = 1;

/** Whether two baselines' values are the same: numbers (boxes alone) within `TOLERANCE`, all else exact */
export function same(a: unknown, b: unknown): boolean {
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) <= TOLERANCE;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((one, i) => same(one, b[i]));
  if (a && b && typeof a === "object" && typeof b === "object") {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    return [...keys].every((key) => same((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]));
  }
  return a === b;
}

/** The value to write over a kept baseline: its numbers within `TOLERANCE` of the kept ones kept as they were, so a rewrite shows what changed alone, never a pixel's jitter */
export function within(value: unknown, kept: unknown): unknown {
  if (typeof value === "number" && typeof kept === "number") return same(value, kept) ? kept : value;
  if (Array.isArray(value) && Array.isArray(kept)) return value.length === kept.length ? value.map((one, i) => within(one, kept[i])) : value;
  if (value && kept && typeof value === "object" && typeof kept === "object" && !Array.isArray(value) && !Array.isArray(kept)) {
    return Object.fromEntries(Object.entries(value).map(([key, one]) => [key, within(one, (kept as Record<string, unknown>)[key])]));
  }
  return value;
}
