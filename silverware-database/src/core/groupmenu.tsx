// What ⋯ offers where a view is grouped (the place's own, any view's): the
// Group submenu, as Notion has it: the property grouped by (a submenu of its
// own), Hide empty groups, and the groups as a list, each with its grip
// (dragged to its place, Alt+↑ ↓) and its eye (shown or hidden), in the order
// and with the hiding the view keeps (`listing.groupArrangement`). The list is
// a component in the menu (its `content` entry): its changes are written at once
// and drawn in it, the menu staying open.
import { useLayoutEffect, useRef } from "preact/hooks";
import { reorder } from "../../../shared/drag.ts";
import type { MenuEntry } from "../../../shared/menu.tsx";
import { arrangeGroups, type GroupArrangement, groupItems, type ItemGroup } from "../domain/grouping.ts";
import type { PropertyType } from "../domain/types/type.ts";
import type { Database, Item, Property } from "../model/database.ts";
import { useHostValue } from "./hostvalue.ts";
import { ICONS } from "./icons.ts";
import type { ToAll } from "./applyall.ts";
import type { PlaceMenuBuilder } from "./placemenu.ts";
import type { ViewDefinition, ViewHost } from "./view.ts";

// A grip: six dots
const GRIP = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="currentColor"><circle cx="6" cy="4" r="1.1"/><circle cx="10" cy="4" r="1.1"/><circle cx="6" cy="8" r="1.1"/><circle cx="10" cy="8" r="1.1"/><circle cx="6" cy="12" r="1.1"/><circle cx="10" cy="12" r="1.1"/></svg>';

/** What the groups of a view are worked out of: its database, its items as listed, how it lists them, a property's type */
export type GroupSource = {
  readonly database: Database;
  readonly items: readonly Item[];
  readonly listing: { readonly group: string | undefined; readonly groupArrangement: GroupArrangement };
  type(property: Property): PropertyType;
};

/** A drawing's groups' source as its host's signals hold it now (what ⋯'s tools read as they are asked) */
export function groupSourceOf(host: ViewHost): GroupSource {
  // (Its items peeked only where read: what a view is grouped by needs none)
  return {
    database: host.database.peek(),
    get items() {
      return host.items.peek();
    },
    listing: host.listing.peek(),
    type: host.type,
  };
}

/** The properties a view may be grouped by (those of the types it groups by; every one where it names none), none of a type whose values are no groups (files) */
export function groupable(view: Pick<ViewDefinition, "groupBy">, host: Pick<GroupSource, "database" | "type">): readonly Property[] {
  const groupBy = view.groupBy;
  if (groupBy === false) return [];
  return host.database.properties.filter((one) => {
    const type = host.type(one);
    return type.groups !== false && (!groupBy?.types || groupBy.types.includes(type.name));
  });
}

/**
 * The property a view is grouped by: the one picked, of a type it groups by;
 * none picked, where it always is grouped (a board), the first of the types it
 * prefers (a select), else the first it may be grouped by
 */
export function groupedBy(view: Pick<ViewDefinition, "groupBy">, host: GroupSource): Property | undefined {
  const groupBy = view.groupBy;
  if (groupBy === false) return undefined;
  const eligible = groupable(view, host);
  const picked = eligible.find((one) => one.key === host.listing.group);
  if (picked || !groupBy?.required) return picked;
  // (Whatever the view shows: hiding a property changes no grouping)
  return eligible.find((one) => groupBy.prefer?.includes(host.type(one).name)) ?? eligible[0];
}

/** The groups of a view's items by `property`, arranged as the view keeps them: every one in order, and those shown */
export function arrangedGroups(host: GroupSource, property: Property): { readonly ordered: readonly ItemGroup[]; readonly shown: readonly ItemGroup[] } {
  return arrangeGroups(groupItems(host.items, property, host.type(property)), host.listing.groupArrangement);
}

/** What had the focus in the groups' list as it changed something: a group's grip or eye, Hide empty groups, Hide all */
export type GroupFocus = { readonly part: "grip" | "eye" | "switch" | "all"; readonly group?: string };

/** The focus put back in the groups' list (the menu opened again on a place drawn anew) */
export function focusGroupList(menu: HTMLElement, focus: GroupFocus): void {
  const row = focus.group === undefined ? undefined : [...menu.querySelectorAll<HTMLElement>(".swd-group-row")].find((one) => one.dataset.group === focus.group);
  const target = focus.part === "switch" ? menu.querySelector<HTMLElement>(".swd-group-switch") : focus.part === "all" ? menu.querySelector<HTMLElement>(".swd-group-all") : row?.querySelector<HTMLElement>(focus.part === "eye" ? ".swd-group-eye" : ".swd-group-grip");
  target?.focus({ preventScroll: true });
}

/**
 * The Group submenu's entry of ⋯ (none where the view is never grouped);
 * `changing` told before the groups' list writes a change (the place may be
 * drawn anew by it, the menu with it: opened again so); `toAll`: the grouping
 * given to every other view of the place
 */
export function groupEntry(view: ViewDefinition, host: ViewHost, menu: PlaceMenuBuilder, changing?: (focus: GroupFocus) => void, toAll?: ToAll): MenuEntry | undefined {
  const groupBy = view.groupBy;
  if (groupBy === false) return undefined;
  const source = groupSourceOf(host);
  const eligible = groupable(view, source);
  const by = groupedBy(view, source);
  const none = eligible.length ? {} : { disabled: "No property of a type this view groups by" };
  const option = (key: string | undefined, label: string) => menu.item({ label, checked: by?.key === key, run: () => void host.setGroup(key) });
  const pick = () =>
    menu.submenu({ label: "Group by", value: { text: by?.label ?? "None" }, ...none }, () => [...(groupBy?.required ? [] : [option(undefined, "None")]), ...eligible.map((property) => option(property.key, property.label))]);
  const all = toAll ? [menu.separator(), menu.item({ label: "Apply to all views", hint: "Every other view of this block grouped so, as each can be", ...toAll })] : [];
  return menu.submenu({ label: "Group", icon: ICONS.group, value: { text: by?.label ?? "None" }, ...none }, () => (by ? [pick(), menu.separator(), { kind: "content", content: <GroupList host={host} by={by} changing={changing} /> }, ...all] : [pick(), ...all]));
}

/**
 * The groups as a list in the menu, after Hide empty groups (a switch): each
 * its grip, its name, how many items, its eye; Hide all or Show all. Written
 * at once and drawn anew in place, the focus kept where it was, the menu staying open
 */
function GroupList({ host, by, changing }: { readonly host: ViewHost; readonly by: Property; readonly changing?: ((focus: GroupFocus) => void) | undefined }) {
  const box = useRef<HTMLDivElement>(null);
  // The arrangement shown, taken again once a change of it is written
  const [arrangement, take] = useHostValue(host, (one) => one.listing.peek().groupArrangement);
  // What had the focus as a change was written: given back once the list is drawn after it
  const refocus = useRef<GroupFocus | undefined>(undefined);
  useLayoutEffect(() => {
    const focus = refocus.current;
    refocus.current = undefined;
    if (focus && box.current) focusGroupList(box.current, focus);
  });
  const set = (change: Partial<GroupArrangement>, focus: GroupFocus) => {
    changing?.(focus);
    return host.setGroupArrangement(change).then(() => {
      refocus.current = focus;
      take();
    });
  };
  const ordered = arrangeGroups(groupItems(host.items.peek(), by, host.type(by)), arrangement).ordered;
  const hidden = new Set(arrangement.hidden);
  // (Each change read against the arrangement as it is when it is made: one written meanwhile, a click before the list was drawn anew, kept)
  const now = () => ({ keys: arrangedGroups(groupSourceOf(host), by).ordered.map((group) => group.key), hidden: host.listing.peek().groupArrangement.hidden });
  const move = (key: string, step: number) => {
    const order = [...now().keys];
    const from = order.indexOf(key);
    const to = from + step;
    // (Nowhere to go: nothing written, nothing drawn)
    if (from < 0 || to < 0 || to >= order.length || step === 0) return;
    const [moved] = order.splice(from, 1);
    order.splice(to, 0, moved!);
    // (Its grip keeps the focus, in its new place)
    void set({ order }, { part: "grip", group: moved });
  };
  const allHidden = ordered.length > 0 && ordered.every((group) => hidden.has(group.key));
  return (
    <div ref={box} class="swd-group-list">
      <button class="swd-group-switch" data-testid="swd-group-switch" type="button" role="switch" aria-checked={arrangement.hideEmpty} onClick={(event) => (event.preventDefault(), void set({ hideEmpty: !host.listing.peek().groupArrangement.hideEmpty }, { part: "switch" }))}>
        <span class="swd-group-switch-label">Hide empty groups</span>
        <span class="swd-group-switch-track" aria-hidden="true" />
      </button>
      <div class="swd-group-list-head">
        <span>Groups</span>
        <button class="swd-group-all" type="button" onClick={(event) => (event.preventDefault(), void set({ hidden: allHidden ? [] : now().keys }, { part: "all" }))}>
          {allHidden ? "Show all" : "Hide all"}
        </button>
      </div>
      <div class="swd-group-rows" role="list" aria-label={`Groups by ${by.label}`}>
        {ordered.map((group, at) => {
          const shown = !hidden.has(group.key);
          return (
            <div key={group.key} class={`swd-group-row${shown ? "" : " swd-group-off"}`} data-testid="swd-group-row" role="listitem" data-group={group.key}>
              <button
                class="swd-group-grip" data-testid="swd-group-grip"
                type="button"
                title="Drag to move (Alt+↑ ↓)"
                aria-label={`Move ${group.label} (Alt+Up, Alt+Down)`}
                dangerouslySetInnerHTML={{ __html: GRIP }}
                onPointerDown={(event) => {
                  if (event.button !== 0) return;
                  event.preventDefault();
                  const grip = event.currentTarget;
                  const row = grip.parentElement;
                  const list = row?.parentElement;
                  if (!row || !list || !box.current) return;
                  grip.focus({ preventScroll: true });
                  // (Where it was: put back there as it ends, the order let go in drawn as written)
                  const next = row.nextSibling;
                  reorder(event, {
                    element: row,
                    base: "swd-props",
                    layer: box.current,
                    flow: "block",
                    containers: () => [list],
                    items: (container) => [...container.querySelectorAll<HTMLElement>(":scope > .swd-group-row")],
                    done: (to) => {
                      // (Put back first: what Preact drew is where it was, the order written drawn by it)
                      if (row.parentElement === list && row.nextSibling !== next) list.insertBefore(row, next);
                      if (to) move(group.key, to.index - at);
                    },
                  });
                }}
                onKeyDown={(event) => {
                  if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
                  event.preventDefault();
                  event.stopPropagation();
                  move(group.key, event.key === "ArrowUp" ? -1 : 1);
                }}
              />
              <span class={`swd-group-row-label${group.known ? "" : " swd-invalid"}`} data-testid="swd-group-row-label">{group.label}</span>
              <span class="swd-group-row-count">{String(group.items.length)}</span>
              <button
                class="swd-group-eye" data-testid="swd-group-eye"
                type="button"
                title={shown ? `Hide ${group.label}` : `Show ${group.label}`}
                aria-pressed={shown}
                aria-label={`Show ${group.label}`}
                dangerouslySetInnerHTML={{ __html: shown ? ICONS.shown : ICONS.hidden }}
                onClick={(event) => {
                  event.preventDefault();
                  const kept = now().hidden.filter((one) => one !== group.key);
                  void set({ hidden: shown ? [...kept, group.key] : kept }, { part: "eye", group: group.key });
                }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
