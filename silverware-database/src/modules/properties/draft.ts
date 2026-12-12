// The properties' dialog's draft (modules/properties/dialog.tsx): every property as edited, a select's options as
// edited, what differs from the schema as saved, and the core's edit of the schema it makes on Save. Pure: the dialog
// holds the draft and draws it; whether a type has options is its caller's to say (`hasOptions`, the types' registry).
import type { PropertyEdit, SchemaEdit } from "../../core/core.ts";
import { colorsOf, type OptionColor } from "../../domain/types/options.ts";
import type { Database, Property } from "../../model/database.ts";

/** An option as it is edited: the text it was saved with (none: added now), the text it has, its color (none: its place's) */
export type OptionDraft = { readonly was: string | undefined; text: string; color: OptionColor | undefined };

/**
 * A property as the draft has it: `id` its key as saved (a new one's `new:<n>`),
 * `saved` as it is saved (none: added now), `property` as edited (a new one's
 * key empty: made from its name on Save, unless given), a select's `options`
 * as edited, `removed` where it goes on Save (its values taken off too or not)
 */
export type Entry = {
  readonly id: string;
  readonly saved: Property | undefined;
  property: Property;
  options: OptionDraft[] | undefined;
  removed?: { values: boolean };
};

/** The options as the drafts have them: trimmed, empty ones and repeats left out */
export function optionsTyped(drafts: readonly OptionDraft[]): string[] {
  return [...new Set(drafts.map((one) => one.text.trim()).filter(Boolean))];
}

/** The options renamed, an old name to its new one (an option emptied is taken away, no rename; one added has no old name) */
export function optionsRenamed(drafts: readonly OptionDraft[]): Record<string, string> {
  const renames: Record<string, string> = Object.create(null);
  for (const draft of drafts) if (draft.was !== undefined && draft.text.trim() && draft.text.trim() !== draft.was) renames[draft.was] = draft.text.trim();
  return renames;
}

/** A value with its maps' keys in order: params compared whatever order their keys were written in */
export function sortedKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortedKeys);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sortedKeys((value as Record<string, unknown>)[key])]));
  return value;
}

function optionsOf(property: Property): readonly string[] {
  const options = property.params.options;
  return Array.isArray(options) ? options.filter((one): one is string => typeof one === "string") : [];
}

/** A property's options as drafts: each as saved, its color its own where it has one */
export function optionDrafts(property: Property): OptionDraft[] {
  const colors = colorsOf(property.params);
  return optionsOf(property).map((text) => ({ was: text, text, color: Object.hasOwn(colors, text) ? colors[text] : undefined }));
}

/** Whether a type's values are picked from options (a select's, a type of the user's so) */
export type HasOptions = (type: string) => boolean;

/** A property as the draft has it: its options and their colors in its params */
export function builtProperty(entry: Entry, hasOptions: HasOptions): Property {
  const { property, options } = entry;
  if (!options || !hasOptions(property.type)) return property;
  // (Its options a formula's: no list kept, its colors by value kept)
  if (typeof property.params.optionsFormula === "string") {
    const { options: _listed, ...rest } = property.params;
    return { ...property, params: rest };
  }
  const colors: Record<string, OptionColor> = Object.create(null);
  for (const one of options) if (one.color && one.text.trim()) colors[one.text.trim()] ??= one.color;
  const { colors: _gone, options: _was, ...rest } = property.params;
  return { ...property, params: { ...rest, options: optionsTyped(options), ...(Object.keys(colors).length ? { colors: { ...colors } } : {}) } };
}

/** Whether a property of the draft differs from it as saved (one added or removed: always) */
export function entryChanged(entry: Entry, hasOptions: HasOptions): boolean {
  if (!entry.saved || entry.removed) return true;
  const built = builtProperty(entry, hasOptions);
  return JSON.stringify(sortedKeys(built)) !== JSON.stringify(sortedKeys(entry.saved)) || (!!entry.options && typeof built.params.optionsFormula !== "string" && Object.keys(optionsRenamed(entry.options)).length > 0);
}

/** Whether a draft holds any change of the database as saved: a property changed, added, removed, or the order */
export function draftChanged(entries: readonly Entry[], database: Database | undefined, hasOptions: HasOptions): boolean {
  const saved = database?.properties.map((one) => one.key) ?? [];
  return entries.some((one) => entryChanged(one, hasOptions)) || JSON.stringify(entries.map((one) => one.id)) !== JSON.stringify(saved);
}

/** A draft as the core's edit of the schema: made of the revision it was read at, named for Undo by its database's name */
export function schemaEditOf(entries: readonly Entry[], of: { readonly revision: string; readonly name: string; readonly showsConflict: boolean }, hasOptions: HasOptions): SchemaEdit {
  const properties = entries
    .filter((entry) => !entry.removed)
    .map((entry): PropertyEdit => {
      const p = builtProperty(entry, hasOptions);
      // (Options renamed in a list kept: a list left for a formula renames nothing)
      const renames = entry.saved && entry.options && p.type === entry.saved.type && typeof p.params.optionsFormula !== "string" ? optionsRenamed(entry.options) : {};
      return {
        ...(entry.saved ? { from: entry.saved.key } : {}),
        label: p.label,
        type: p.type,
        ...(p.key && p.key !== entry.saved?.key ? { key: p.key } : {}),
        params: p.params,
        readonly: p.readonly,
        ...(p.required ? { required: true } : {}),
        ...(p.showName ? { showName: true } : {}),
        ...(p.icon !== undefined ? { icon: p.icon } : {}),
        ...(p.system !== undefined ? { system: p.system } : {}),
        ...(Object.keys(renames).length ? { renames } : {}),
      };
    });
  const removedValues = entries.filter((entry) => entry.saved && entry.removed?.values).map((entry) => entry.saved!.key);
  // (A conflict shown in the foot where the host shows one, else offered by the core)
  return { revision: of.revision, properties, ...(removedValues.length ? { removedValues } : {}), label: `Change the properties of ${of.name}`, showsConflict: of.showsConflict };
}
