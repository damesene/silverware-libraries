// A value read from a user's Space Lua or YAML taken as an object (a table of keys), pure.

/** Whether a value is an object one may read keys of (not null; an array is one too) */
export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Whether a value is an object of keys, not a list */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return isObject(value) && !Array.isArray(value);
}

/**
 * A list as Space Lua hands it over to JS: an array, or a Lua table given as an object with its items under 1, 2, …
 * (an empty table: an empty list); undefined where it is no list
 */
export function listOf(value: unknown): unknown[] | undefined {
  if (Array.isArray(value)) return value;
  if (!isObject(value)) return undefined;
  const entries = Object.entries(value);
  return entries.every(([key], i) => key === String(i + 1)) ? entries.map(([, item]) => item) : undefined;
}
