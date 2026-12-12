// What the filter's field of a property offers (docs/archive/silverware-database-filter-helpers.md): its hints and the values
// to tick, of every item of the database (not a view's list, nor what Load more drew), as the filter reads them
// (domain/listing.ts: an item's text, and a list's each element). A property with options offers all of them in their
// order, unused ones too, whatever their number; another its values where at most a few differ (shared/filterhelp.ts).
import { normalizeForFilter } from "../../../shared/filter.ts";
import { hintsFor, offeredValues, ValueCounter, type FilterHint, type FilterValue } from "../../../shared/filterhelp.ts";
import { type Database, type Item, NAME_KEY } from "../model/database.ts";
import { partsOf, textOf, typeOf } from "./listing.ts";
import { optionsOf } from "./types/options.ts";
import type { TypeRegistry } from "./types/registry.ts";

/** A field's help: its hints, and its values to tick (none: no list) */
export type FieldHelp = { readonly hints: readonly FilterHint[]; readonly values: readonly FilterValue[] };

/** The help of the filter's field of `key` (the name's too) over `items` */
export function filterHelp(items: readonly Item[], database: Database, types: TypeRegistry, key: string): FieldHelp {
  const property = key === NAME_KEY ? undefined : database.properties.find((one) => one.key === key);
  const type = property && typeOf(types, property);
  const options = type?.look === "options";
  const found = new ValueCounter();
  // (A property's options first, in their order, as the filter reads them: a person's `@ada`)
  if (options) for (const option of optionsOf(property!.params)) found.add(type.optionShown?.(option) ?? option, undefined, 0);
  for (const item of items) {
    const parts = partsOf(item, key, database, types);
    // (An element once per item, whatever its case and accents, as the values are told apart)
    if (parts.length) for (const part of new Map(parts.map((one) => [normalizeForFilter(one), one])).values()) found.add(part);
    else found.add(textOf(item, key, database, types).trim());
  }
  let values = found.values;
  // (None of an option's last, where options lead)
  if (options) values = [...values.filter((one) => one.value !== ""), ...values.filter((one) => one.value === "")];
  return { hints: hintsFor(values.filter((one) => one.count > 0).map((one) => one.value)), values: offeredValues(values, options) };
}
