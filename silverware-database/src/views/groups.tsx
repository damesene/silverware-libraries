// What a view drawn in groups shows of each group, whoever draws the groups:
// the place for any view (core/groups.tsx: the view drawn once per group) or a
// view drawing them itself (the table: one table, a part of it per group). A
// group's head (folded or not, its title, how many items), the groups folded
// (kept in the view's meta, `<view>.folded`), an item added in a group with the
// group's value.
import type { ViewHost } from "../core/view.ts";
import type { ItemGroup } from "../domain/grouping.ts";
import type { Property } from "../model/database.ts";
import { VIEW_ICONS } from "./icons.tsx";

// The view's own meta key of the groups folded
const FOLDED_KEY = "folded";

/** The groups folded, as the view's own meta keeps them (`folded`) */
export function foldedIn(meta: Readonly<Record<string, unknown>>): ReadonlySet<string> {
  const kept = meta[FOLDED_KEY];
  return new Set(Array.isArray(kept) ? kept.filter((one): one is string => typeof one === "string") : []);
}

/** A group folded or opened: kept in the view's meta (written, its signals show it) */
export async function setFolded(host: Pick<ViewHost, "meta" | "setMeta">, key: string, folded: boolean): Promise<void> {
  const now = new Set(foldedIn(host.meta.peek()));
  if (folded) now.add(key);
  else now.delete(key);
  await host.setMeta({ [FOLDED_KEY]: now.size ? [...now] : undefined });
}

/** A group's head: a button folding or opening it, its title (marked where its value is none of the property's options) and how many items it has */
export function GroupHead({ group, open, toggle }: { readonly group: ItemGroup; readonly open: boolean; readonly toggle: () => void }) {
  return (
    <button
      type="button"
      class="swd-group-head" data-testid="swd-group-head"
      aria-expanded={open}
      data-group={group.key}
      onClick={(event) => {
        event.preventDefault();
        toggle();
      }}
    >
      <span class={`swd-group-chevron${open ? " swd-group-open" : ""}`} dangerouslySetInnerHTML={{ __html: VIEW_ICONS.chevron }} />
      <span class={`swd-group-label${group.known ? "" : " swd-invalid"}`} data-testid="swd-group-label">{group.label}</span>
      <span class="swd-group-count">{String(group.items.length)}</span>
    </button>
  );
}

/** An item added in a group: with the group's value (none for the group of none, nor for a property not changed by hand, a system one's) */
export function createInGroup(host: Pick<ViewHost, "create">, property: Property, group: ItemGroup | undefined, draft: Parameters<ViewHost["create"]>[0] = {}, place?: Parameters<ViewHost["create"]>[1], how?: Parameters<ViewHost["create"]>[2]) {
  const value = group?.value;
  return host.create(value === undefined || property.readonly ? draft : { ...draft, values: { [property.key]: value, ...draft?.values } }, place, how);
}
