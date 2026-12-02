// How a rendering baseline is compared with what a run reads, and written anew (scripts/ui-test-baselines.ts
// `expectBaseline`): pure, so its rules are unit-tested (ui-test-compare.test.ts).

/** How far a box may move or grow, in px, and still be the same (rounding, a font's hinting); the only numbers kept */
export const TOLERANCE = 1;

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

/** What a part's look holds that its baselines written before it did not (`lookOf`'s `seen`, step 6's unit 1) */
const ADDED = ["seen"];

/**
 * The value as a baseline written before `ADDED` holds it: each of those keys of a part's look (an object with a
 * `style`, `lookOf`'s) taken out where the kept look has none, so a baseline is checked by them only once written anew
 * with them (and, written, fails without them); a key of that name anywhere else is kept
 */
export function asKept(value: unknown, kept: unknown): unknown {
  if (Array.isArray(value) && Array.isArray(kept)) return value.map((one, i) => asKept(one, kept[i]));
  if (value && kept && typeof value === "object" && typeof kept === "object" && !Array.isArray(value) && !Array.isArray(kept)) {
    const look = "style" in value && "style" in kept;
    const entries = Object.entries(value).filter(([key]) => !look || !ADDED.includes(key) || key in kept);
    return Object.fromEntries(entries.map(([key, one]) => [key, asKept(one, (kept as Record<string, unknown>)[key])]));
  }
  return value;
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
