// What helps a filter field be typed (docs/archive/silverware-database-filter-helpers.md): what the field understands, each a
// press away (the hints), and a property's or a column's few values to tick into `=a|b`. Pure, shared by Silverware
// Table's filter bubble and Silverware Database's filter panel; drawn by shared/filterhelp.tsx.
import { asNumber, normalizeForFilter } from "./filter.ts";

/** A column or property with at most this many different values offers them to tick */
export const MAX_VALUES = 12;

/** What a field understands, a press away: what the press does to the field's text */
export type FilterHint = { readonly code: string; readonly text: string; readonly apply: (value: string) => string };

const OPERATOR_RE = /^(!|=|>=|<=|>|<)\s*/;
const bare = (value: string) => value.replace(OPERATOR_RE, "");
const NUMBER_HINTS: readonly FilterHint[] = [
  { code: ">10", text: "above", apply: (v) => `>${bare(v)}` },
  { code: "<10", text: "below", apply: (v) => `<${bare(v)}` },
  { code: ">=10", text: "at least", apply: (v) => `>=${bare(v)}` },
];
const TEXT_HINTS: readonly FilterHint[] = [
  { code: "=text", text: "exactly", apply: (v) => `=${bare(v)}` },
  { code: "!text", text: "not", apply: (v) => (v.startsWith("!") ? v : `!${v}`) },
  { code: "a|b", text: "either", apply: (v) => (v === "" || v.endsWith("|") ? v : `${v}|`) },
  { code: "/^a.*z$/", text: "regular expression", apply: (v) => (v.startsWith("/") ? v : `/${bare(v)}/`) },
];

/** The hints for values (as filters read them): comparing first where at least half of those filled are numbers */
export function hintsFor(values: readonly string[]): readonly FilterHint[] {
  const filled = values.filter((value) => value !== "");
  const numeric = filled.length > 0 && filled.filter((value) => asNumber(value) !== undefined).length * 2 >= filled.length;
  return numeric ? [...NUMBER_HINTS, ...TEXT_HINTS.slice(0, 3)] : TEXT_HINTS;
}

/** A value to tick: as filters see it, what it shows, how many have it */
export type FilterValue = { readonly value: string; readonly label: string; readonly count: number };

/** Values counted as they come: each different one (case and diacritics aside) once, in the order it first comes */
export class ValueCounter {
  private readonly found = new Map<string, { value: string; label: string; count: number }>();

  /** A value seen (`label` what it shows, its value where none); `count` 0 lists it unseen (an option nobody has) */
  add(value: string, label = value, count = 1): void {
    const normalized = normalizeForFilter(value);
    const known = this.found.get(normalized);
    if (known) known.count += count;
    else this.found.set(normalized, { value, label: label || value, count });
  }

  get values(): FilterValue[] {
    return [...this.found.values()];
  }
}

/**
 * The values offered to tick: none where one holds a `|` (it cannot be listed) or, unless `always` (a property's
 * options), where more than MAX_VALUES differ
 */
export function offeredValues(values: readonly FilterValue[], always = false): readonly FilterValue[] {
  const pickable = values.filter((one) => !one.value.includes("|"));
  if (!pickable.length || (!always && values.length > MAX_VALUES)) return [];
  return pickable;
}

/** The values a field's `=a|b` names (as filters compare them): those ticked */
export function tickedOf(text: string): ReadonlySet<string> {
  const trimmed = text.trim();
  return new Set(trimmed.startsWith("=") ? trimmed.slice(1).split("|").map((one) => normalizeForFilter(one.trim())) : []);
}

/** The field's text with `value` ticked (`on`) or unticked among `values`, those ticked before kept: `=a|b`, empty where none */
export function ticked(text: string, values: readonly FilterValue[], value: string, on: boolean): string {
  const before = tickedOf(text);
  const changed = normalizeForFilter(value);
  const chosen = values.filter((one) => {
    const normalized = normalizeForFilter(one.value);
    return normalized === changed ? on : before.has(normalized);
  });
  // One empty value alone is "=|", which "=" alone (still being typed) is not
  return chosen.length === 0 ? "" : chosen.length === 1 && chosen[0]!.value === "" ? "=|" : `=${chosen.map((one) => one.value).join("|")}`;
}

/**
 * A filter with `values` added to its list of whole values: `=a|b` (`prefix`
 * "=") or `!=a|b` (none of them), what it lists of that kind kept. An empty
 * value is an empty alternative (`=|a`; alone `=|`).
 */
export function withValues(current: string, prefix: "=" | "!=", values: readonly string[]): string {
  const text = current.trim();
  const listed = text.startsWith(prefix) && (prefix === "!=" || !text.startsWith("!")) ? text.slice(prefix.length).split("|").map((v) => v.trim()) : [];
  const all = [...listed];
  for (const value of values) if (!all.some((v) => normalizeForFilter(v) === normalizeForFilter(value))) all.push(value);
  return `${prefix}${all.length === 1 && all[0] === "" ? "|" : all.join("|")}`;
}
