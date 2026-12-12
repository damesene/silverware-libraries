// A view drawn once per group (Group by in ⋯, as Notion does: a list per group): the place's own, so any view gets it,
// the user's too, knowing nothing of groups (a view drawing its groups itself, the table, gets them instead:
// `groupBy.draws`). Its head, folding and an item added in a group are views/groups.tsx', the same for a view drawing
// them itself. Each group a section: its head (folded or not, its title, how many items), then the view drawn in a body
// of its own, in a frame of its own (core/viewframe.tsx: a view failing in one group says so there, the others drawn),
// given the group's host (made once per group for the drawing's life: its items those of the group, an item added there
// getting the group's value), then Load more under it. A component reading the drawing's signals: the sections follow
// the groups, each keyed by its group, so a group's view stays as the data change. A group folded is kept in the view's
// meta (`<view>.folded`), drawn as its head alone.
import type { ReadonlySignal } from "@preact/signals";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import type { ItemGroup } from "../domain/grouping.ts";
import type { Property } from "../model/database.ts";
import { foldedIn, GroupHead, setFolded } from "../views/groups.tsx";
import { MoreParts } from "../views/more.tsx";
import type { PlaceHost } from "./placehost.ts";
import { ViewFrame } from "./viewframe.tsx";
import type { ViewDefinition } from "./view.ts";

export type GroupedProps = {
  readonly view: ViewDefinition;
  readonly made: PlaceHost;
  readonly property: Property;
  readonly sources: ReadonlySignal<unknown>;
};

/** `view` drawn once per group of the drawing's items by `property` */
export function Grouped({ view, made, property, sources }: GroupedProps) {
  const { host } = made;
  const now = host.grouping.value?.groups ?? [];
  const folded = foldedIn(host.meta.value);
  // The groups as drawn: kept while a field of a group's view has the focus (a cell being typed in: what is typed would
  // go with its group), each with what it has now; as grouped now once the focus leaves them
  const sections = useRef(new Set<HTMLElement>());
  const drawn = useRef<readonly ItemGroup[]>(now);
  const [, drawAgain] = useState(0);
  const typing = () => {
    const active = sections.current.values().next().value?.ownerDocument.activeElement;
    return !!active && active.matches("input, textarea, select, [contenteditable='true']") && [...sections.current].some((one) => one.contains(active));
  };
  const keys = (groups: readonly ItemGroup[]) => groups.map((one) => one.key).join("\u0000");
  const held = keys(drawn.current) !== keys(now) && typing();
  const groups = held ? drawn.current.map((group) => now.find((one) => one.key === group.key) ?? { ...group, items: [] }) : now;
  if (!held) drawn.current = now;
  useLayoutEffect(() => {
    if (!held) return;
    const first = sections.current.values().next().value;
    const doc = first?.ownerDocument;
    if (!doc) return;
    // (Once the focus has left them, after the field's own change is handled: its value saved first)
    const left = (event: FocusEvent) => {
      if ([...sections.current].some((one) => one.contains(event.relatedTarget as Node | null))) return;
      setTimeout(() => drawAgain((count) => count + 1));
    };
    doc.addEventListener("focusout", left, true);
    return () => doc.removeEventListener("focusout", left, true);
  }, [held]);
  const sectionRef = (element: HTMLElement | null, key: string) => {
    if (element?.dataset.group === key) sections.current.add(element);
  };
  // (Sections gone taken out of those looked in)
  for (const one of [...sections.current]) if (!one.isConnected) sections.current.delete(one);
  return (
    <>
      {groups.map((group) => {
        const open = !folded.has(group.key);
        const more = open ? host.limit.more(group.items, group.key) : undefined;
        return (
          <section key={group.key} ref={(element) => sectionRef(element, group.key)} class="swd-group" aria-label={`${property.label}: ${group.label}`} data-group={group.key}>
            <GroupHead group={group} open={open} toggle={() => void setFolded(host, group.key, open)} />
            {open ? <GroupBody view={view} made={made} group={group.key} sources={sources} /> : null}
            {open ? (
              <div class="swd-load-more swd-group-more" data-group={group.key} hidden={!more}>
                {more ? <MoreParts more={more} /> : null}
              </div>
            ) : null}
          </section>
        );
      })}
    </>
  );
}

/** A group's body: its view drawn in it, in a frame of its own, given the group's host */
function GroupBody({ view, made, group, sources }: { readonly view: ViewDefinition; readonly made: PlaceHost; readonly group: string; readonly sources: ReadonlySignal<unknown> }) {
  return (
    <div class="swd-group-body">
      <ViewFrame label={view.label} sources={sources}>
        <view.component host={made.groupHost(group)} />
      </ViewFrame>
    </div>
  );
}
