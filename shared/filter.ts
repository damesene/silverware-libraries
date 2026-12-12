import { errorText } from "./errors.ts";
// Filters as typed into a filter field: what a field's text matches. Pure,
// no DOM, shared by the plugins: Silverware Table's filters module types them
// and hides the rows they do not match.

// Smart filters (a setting): comparisons, regular expressions, `=` and `!`
export type FilterOptions = { readonly smart: boolean };

export const DEFAULT_FILTER_OPTIONS: FilterOptions = { smart: true };

// Case and diacritics do not matter when filtering: "cesky" finds "Český"
export function normalizeForFilter(s: string): string {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

type Match = (value: string) => boolean;

// A parsed filter field: `match` undefined means no filtering; `error` explains
// a filter that cannot be used (an invalid regular expression)
export type ParsedFilter = { readonly match?: Match; readonly error?: string };

// Flags: JavaScript's i, m, s, u, plus c for case-sensitive. Exported for
// whoever writes a filter in another language (Silverware Table's Excel form)
export const REGEX_RE = /^\/(.*)\/([cimsu]*)$/s;
export const COMPARISON_RE = /^(<=|>=|<|>)\s*(.*)$/s;

// A number with an optional currency symbol in front and a unit after it:
// "12,99 €", "$5", "15 %", "3 kg", "1 000"
const NUMBER_RE = /^\p{Sc}?\s*([-+]?(?:\d{1,3}(?:[ \u00a0]\d{3})+|\d+)(?:[.,]\d+)?)\s*[\p{L}\p{Sc}%°]*$/u;

/** A text as a number, as filters compare and sorting orders it */
export function asNumber(s: string): number | undefined {
  const m = NUMBER_RE.exec(s.trim());
  return m ? Number(m[1]!.replace(/[ \u00a0]/g, "").replace(",", ".")) : undefined;
}

/**
 * What a filter field accepts. Plain text is found anywhere in a cell, case
 * and diacritics ignored. With smart filters:
 * - `>10`, `<10`, `>=10`, `<=10` compare the cells as numbers (others are hidden)
 * - `/pattern/flags` is a regular expression, case-insensitive unless the flags
 *   include `c`; it is matched against the cell text as shown
 * - `=text` matches whole cells (case and diacritics ignored); `=a|b` cells
 *   that are a or b, `=|a` also empty cells
 * - `a|b` matches cells either alternative matches (each one a filter: `<2|>10`)
 * - `!filter` hides the cells the rest matches
 * A filter still being typed (only an operator, a regular expression without
 * its closing slash and flags) does not filter yet.
 */
export function parseFilter(filter: string, options = DEFAULT_FILTER_OPTIONS): ParsedFilter {
  const text = filter.trim();
  if (text === "") return {};
  if (options.smart) {
    if (text.startsWith("!")) {
      const inner = parseFilter(text.slice(1), options);
      const match = inner.match;
      return match ? { match: (value) => !match(value) } : inner;
    }
    if (text.startsWith("=")) {
      const rest = text.slice(1);
      // Only "=": still being typed. With "|" an alternative may be empty: empty cells
      if (rest.trim() === "") return {};
      const wholes = new Set(rest.split("|").map((part) => normalizeForFilter(part.trim())));
      return { match: (value) => wholes.has(normalizeForFilter(value.trim())) };
    }
    const regex = REGEX_RE.exec(text);
    if (regex) return parseRegex(regex[1]!, regex[2]!);
    // A regular expression still being typed: wait for its closing slash
    if (text.startsWith("/")) return {};
    if (text.includes("|")) return anyOf(text.split("|").map((part) => parseFilter(part, options)));
    const comparison = COMPARISON_RE.exec(text);
    if (comparison) {
      const [, operator, rest] = comparison;
      if (rest!.trim() === "") return {};
      const limit = asNumber(rest!);
      if (limit !== undefined) {
        return {
          match: (value) => {
            const n = asNumber(value);
            if (n === undefined) return false;
            if (operator === ">") return n > limit;
            if (operator === "<") return n < limit;
            if (operator === ">=") return n >= limit;
            return n <= limit;
          },
        };
      }
    }
  }
  const needle = normalizeForFilter(text);
  return { match: (value) => normalizeForFilter(value).includes(needle) };
}

/** Alternatives: a cell any of them matches; those still being typed (empty) are left out */
function anyOf(parts: readonly ParsedFilter[]): ParsedFilter {
  const error = parts.find((part) => part.error)?.error;
  if (error) return { error };
  const matches = parts.flatMap((part) => (part.match ? [part.match] : []));
  return matches.length === 0 ? {} : { match: (value) => matches.some((match) => match(value)) };
}

function parseRegex(pattern: string, flags: string): ParsedFilter {
  if (pattern === "") return {};
  const caseSensitive = flags.includes("c");
  const jsFlags = [...new Set(flags.replace(/[ci]/g, "") + (caseSensitive ? "" : "i"))].join("");
  try {
    const re = new RegExp(pattern, jsFlags);
    return { match: (value) => re.test(value) };
  } catch (e) {
    return { error: errorText(e) };
  }
}

/**
 * A filter over a value of several (a list: a multiple select's options, tags, files): it holds where it holds for
 * the whole text (`a, b`) or for any one part; `!filter` where the rest holds for neither (`!=a|b`: none of them).
 * Only a leading `!` is the list's: one inside alternatives (`x|!red`) holds for an element, so a list of `red, green`
 * is kept by it (green is not red)
 */
export function listMatcher(filter: string, options = DEFAULT_FILTER_OPTIONS): ((whole: string, parts: readonly string[]) => boolean) | undefined {
  const text = filter.trim();
  if (options.smart && text.startsWith("!")) {
    const inner = listMatcher(text.slice(1), options);
    return inner && ((whole, parts) => !inner(whole, parts));
  }
  const match = parseFilter(text, options).match;
  return match && ((whole, parts) => match(whole) || parts.some(match));
}

export function filterMatcher(filter: string, options = DEFAULT_FILTER_OPTIONS): Match | undefined {
  return parseFilter(filter, options).match;
}
