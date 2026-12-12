// How a database is kept in pages, by version (docs/silverware-database.md,
// *The pages store*, *Decided* 26): each version reads its root page and its
// items from what the index gives of them, and writes them through the page
// writer's builder. The store reads every version it knows and writes only
// the latest; a database of an older version is migrated first, one of a
// newer version read (by the latest reader, as best it can) and never written.
import type { PageBuilder } from "../../../../shared/pages/changes.ts";
import type { YamlMap } from "../../../../shared/yaml/tree.ts";
import type { IndexedObject } from "../../../../shared/platform.ts";
import type { Property, Value } from "../../model/database.ts";
import { calculated } from "../../domain/calculated.ts";
import { readLook } from "../../domain/look.ts";
import type { ItemState, RecordState } from "../transaction.ts";
import { isRecord } from "../../../../shared/objects.ts";

/** A root page as a version reads it: its record, or why it cannot be read (the database then not shown) */
export type RootRead = { readonly record: RecordState } | { readonly problem: string };

/** An item's page as a version reads it (its key given by the store) */
export type ItemRead = Omit<ItemState, "key">;

export type PagesVersion = {
  readonly version: number;
  /** The root page's record, from its index object */
  readRoot(object: IndexedObject, version: number): RootRead;
  /** An item, from its page's index object and its name in the database's folder */
  readItem(object: IndexedObject, name: string, record: RecordState): ItemRead;
  /** The root page made (`before` none) or changed to `after`, in this version's form */
  writeRoot(page: PageBuilder, before: RecordState | undefined, after: RecordState): void;
  /** An item's page made (`before` none) or changed to `after` (its name is the store's: a rename) */
  writeItem(page: PageBuilder, before: ItemState | undefined, after: ItemState): void;
};

/** The tags pages of a database have: the root page's, an item's */
export const ROOT_TAG = "db-root";
export const ITEM_TAG = "db";
/** The key a database's own data is under in its pages (*Decided* 16) */
export const SYSTEM_KEY = "_database";

/** The system's data of a page (its `_database`), none where it has none */
export function systemOf(object: IndexedObject): Readonly<Record<string, unknown>> {
  const system = object[SYSTEM_KEY];
  return isRecord(system) ? system : {};
}

/**
 * The version a root page is kept in, its `_database.version` (none written:
 * 1, what exists before versions; `format`, its name until 2026-11-07, holds
 * only 1, so it reads the same)
 */
// old-form: database-format-key (docs/silverware-migrations.md)
export function versionOf(object: IndexedObject): number {
  const version = systemOf(object).version;
  return typeof version === "number" && Number.isInteger(version) ? version : 1;
}

/**
 * A value as the index gives it, as the model holds it: a scalar as it is, a
 * list of scalars as texts; what the model cannot hold (a map, a list of
 * maps) as its JSON text, shown as kept and never written back unless the
 * user changes it (each value is written by its own key)
 */
export function modelValue(value: unknown): Value | undefined {
  if (value === undefined) return undefined;
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : String(value);
  if (Array.isArray(value) && value.every((one) => one === null || ["string", "number", "boolean"].includes(typeof one))) return value.map((one) => String(one));
  return JSON.stringify(value);
}

// A property's settings in the root page beside its params: what the model has as fields
const PROPERTY_FIELDS = new Set(["type", "label", "readonly", "required", "showName", "icon", "system"]);

/** A property as the root page keeps it under its key: its type, label, flags, a system property's kind, its params beside them */
export function schemaEntry(property: Property): YamlMap {
  // (A param named as a field of its own, which the core refuses, left out: it would take the field's place as read)
  // (`icon` kept as a param where the property has no icon of its own: a value there that is no text, written as it was read)
  const params = Object.fromEntries(Object.entries(property.params as YamlMap).filter(([name]) => (name === "icon" ? property.icon === undefined : !PROPERTY_FIELDS.has(name))));
  return {
    type: property.type,
    label: property.label,
    // (A calculated property's read only, a system property's or a formula's, is forced as it is read, so not written)
    ...(property.readonly && !calculated(property) ? { readonly: true } : {}),
    ...(property.required ? { required: true } : {}),
    ...(property.showName ? { showName: true } : {}),
    ...(property.icon !== undefined ? { icon: property.icon } : {}),
    ...(property.system ? { system: property.system } : {}),
    ...params,
  };
}

/** Version 1: the schema under `_database.properties` by key, each property's params beside its type and label */
export const VERSION_1: PagesVersion = {
  version: 1,
  readRoot(object, version) {
    const system = systemOf(object);
    if (typeof system.id !== "string" || !system.id) return { problem: "its _database has no id" };
    const properties: Property[] = [];
    const schema = system.properties ?? {};
    if (!isRecord(schema)) return { problem: "its _database.properties are no map" };
    for (const [key, raw] of Object.entries(schema)) {
      if (!isRecord(raw)) return { problem: `its property ${key} is no map` };
      // (`icon` the property's own only where it is a text: anything else written there kept as a param, as it was, not lost)
      const ownIcon = typeof raw.icon === "string" && raw.icon !== "";
      // old-form: database-hidden-properties (docs/silverware-migrations.md)
      // (`hidden`, the schema's before each view had its own (2026-11-09): left out, so a schema written drops it)
      const params = Object.fromEntries(Object.entries(raw).filter(([field]) => field !== "hidden" && (field === "icon" ? !ownIcon : !PROPERTY_FIELDS.has(field))));
      const system = typeof raw.system === "string" && raw.system ? raw.system : undefined;
      const type = typeof raw.type === "string" ? raw.type : "text";
      properties.push({
        key,
        label: typeof raw.label === "string" ? raw.label : key,
        type,
        params,
        // (A calculated property, a system one or a formula, is read only, whatever is written)
        readonly: raw.readonly === true || calculated({ type, system }),
        ...(raw.required === true ? { required: true } : {}),
        ...(raw.showName === true ? { showName: true } : {}),
        // (Its icon kept as written, one that is none too: the schema is written whole, so dropped here it would be lost)
        ...(ownIcon ? { icon: raw.icon as string } : {}),
        ...(system ? { system } : {}),
      });
    }
    const name = typeof system.name === "string" && system.name ? system.name : system.id;
    return { record: { database: { id: system.id, name, properties }, version } };
  },
  readItem(object, name, record) {
    const values: Record<string, Value> = {};
    // (A calculated property's values are none of the page's: its key in a page is the user's own, left as it is)
    for (const property of record.database.properties) {
      if (calculated(property)) continue;
      const { key } = property;
      const value = modelValue(object[key]);
      if (value !== undefined) values[key] = value;
    }
    // Its other keys, kept apart (none of the database's own: its data, the page's name and tags, a key starting `_`, another
    // tool's data by its own rule; the index's own keys the store leaves out)
    const schema = new Set(record.database.properties.map((one) => one.key));
    const loose: Record<string, Value> = {};
    for (const [key, raw] of Object.entries(object)) {
      if (schema.has(key) || key.startsWith("_") || key.startsWith("$") || key === "name" || key === "tags") continue;
      const value = modelValue(raw);
      if (value !== undefined) loose[key] = value;
    }
    const system = systemOf(object);
    const rank = system.rank;
    // How it looks: a part that reads as none (typed by hand) kept as written, apart, so no write loses it
    const look = readLook(system);
    const lookKept: Record<string, Value> = {};
    for (const part of ["icon", "color"] as const) {
      const value = system[part] === undefined || look?.[part] !== undefined ? undefined : modelValue(system[part]);
      if (value !== undefined) lookKept[part] = value;
    }
    return { name, values, rank: typeof rank === "string" ? rank : undefined, ...(look ? { look } : {}), ...(Object.keys(lookKept).length ? { lookKept } : {}), ...(Object.keys(loose).length ? { loose } : {}) };
  },
  writeRoot(page, before, after) {
    if (!before) page.tags.add(ROOT_TAG).properties.set([SYSTEM_KEY, "id"], after.database.id);
    if (before?.database.name !== after.database.name) page.properties.set([SYSTEM_KEY, "name"], after.database.name);
    // Its version written with each write of the root page, and `format`, the name it had, taken off (none there: nothing)
    page.properties.set([SYSTEM_KEY, "version"], after.version);
    page.properties.remove([SYSTEM_KEY, "format"]);
    const schema = (record: RecordState | undefined) => (record ? JSON.stringify(record.database.properties) : undefined);
    if (schema(before) !== schema(after)) {
      const map = Object.fromEntries(after.database.properties.map((one) => [one.key, schemaEntry(one)]));
      page.properties.set([SYSTEM_KEY, "properties"], map);
    }
  },
  writeItem(page, before, after) {
    if (!before) page.tags.add([ITEM_TAG, ...(after.tags ?? [])]);
    for (const [key, value] of Object.entries(after.values)) if (JSON.stringify(before?.values[key]) !== JSON.stringify(value)) page.properties.set(key, value);
    for (const key of Object.keys(before?.values ?? {})) if (!(key in after.values)) page.properties.remove(key);
    // (A key the schema has none of, taken off)
    for (const key of Object.keys(before?.loose ?? {})) if (!(key in (after.loose ?? {}))) page.properties.remove(key);
    if (after.rank !== before?.rank) {
      if (after.rank === undefined) page.properties.remove([SYSTEM_KEY, "rank"]);
      else page.properties.set([SYSTEM_KEY, "rank"], after.rank);
    }
    // Its look, each part written only where it changed (what was there and is none: taken off)
    for (const part of ["icon", "color"] as const) {
      const was = before?.look?.[part] ?? before?.lookKept?.[part];
      const now = after.look?.[part] ?? after.lookKept?.[part];
      if (JSON.stringify(now) === JSON.stringify(was)) continue;
      if (now === undefined) page.properties.remove([SYSTEM_KEY, part]);
      else page.properties.set([SYSTEM_KEY, part], now);
    }
    // (The body as read with it: the writer leaves a page whose body changed since)
    if (after.body !== undefined && after.body !== before?.body) page.body(after.body, before?.body);
  },
};

/** The versions the store knows, the latest last */
export const VERSIONS: readonly PagesVersion[] = [VERSION_1];
