// A row's place by hand, from the views that list items one under another (the
// table, the list): its grip dragged among the rows (shared/drag.ts: the others
// sliding aside, by mouse or finger), or Alt+↑ ↓ on it; written as the item's
// place before or after its new neighbour (the core ranks it there). The grip
// does nothing while the view is sorted: an order by hand would not show.
//
// The rows are drawn by Preact (the view's component): what draws them is told a drag's start and end (`RowDrag`), so it
// draws none of them anew meanwhile (shared/drag.ts moves the row dragged in the document as it goes), and the row is
// put back where its drawing has it as the drag ends, the order it was let go in handed to what draws them, which shows
// it at once (no frame of the row back where it was) until its write is drawn.
import { useSignal } from "@preact/signals";
import { useMemo, useRef, useState } from "preact/hooks";
import { reorder } from "../../../shared/drag.ts";
import type { ViewHost } from "../core/view.ts";
import type { Item } from "../model/database.ts";
import { svg } from "./icons.tsx";

const GRIP = svg('<circle cx="6" cy="4" r="1.1" fill="currentColor"/><circle cx="10" cy="4" r="1.1" fill="currentColor"/><circle cx="6" cy="8" r="1.1" fill="currentColor"/><circle cx="10" cy="8" r="1.1" fill="currentColor"/><circle cx="6" cy="12" r="1.1" fill="currentColor"/><circle cx="10" cy="12" r="1.1" fill="currentColor"/>');

/** What draws the rows, told of a row dragged by its grip */
export type RowDrag = {
  /** A row taken: none of the rows drawn anew until it ends */
  started(): void;
  /**
   * The drag over, the row put back where its drawing has it: where it moved, the keys of its container's rows in the
   * order it was let go in (`order`, its group's where the view draws groups: `group`) and its write (`written`)
   */
  ended(moved?: { readonly order: readonly string[]; readonly group: string | undefined; readonly written: Promise<unknown> }): void;
};

type RowGripProps = {
  readonly host: Pick<ViewHost, "items" | "move">;
  readonly item: Item;
  // The row dragged, an element of `container`'s matched by `selector`, each with its item's key as `data-item`
  readonly row: () => HTMLElement | null;
  readonly container: () => HTMLElement | null;
  readonly selector: string;
  readonly sorted: boolean;
  readonly drag: RowDrag;
};

/** An item's grip: its row dragged to its place among the others, or moved one up or down by Alt+↑ ↓ */
export function RowGrip({ host, item, row, container, selector, sorted, drag }: RowGripProps) {
  const keysOf = () => [...(container()?.querySelectorAll<HTMLElement>(selector) ?? [])].map((one) => one.dataset.item ?? "");
  // To `index` among the others (the order before the move: a drag moves the row as it goes); its place where it is:
  // nothing written (none given back)
  const moveTo = (index: number, keys: readonly string[]): Promise<unknown> | undefined => {
    const from = keys.indexOf(item.key);
    const others = keys.filter((key) => key !== item.key);
    const to = Math.max(0, Math.min(others.length, index));
    // (Where it was: nothing written, the row where it was)
    if (to === from) return undefined;
    const byKey = (key: string | undefined) => host.items.peek().find((one) => one.key === key);
    const before = byKey(others[to]);
    const after = byKey(others[to - 1]);
    const box = row()?.closest(".swd-place-body");
    // (In its group, where the view draws groups: an item in several, a multi-select's, has a row in each)
    const group = groupOf(row());
    return host.move(item, before ? { before } : after ? { after } : {}).then(() => {
      // The focus back on its grip, the view drawn anew (a keyboard's user goes on from there)
      const within = group === undefined ? box : box?.querySelector(`[data-group="${CSS.escape(group)}"]`);
      within?.querySelector<HTMLElement>(`[data-item="${CSS.escape(item.key)}"] .swd-row-grip`)?.focus({ preventScroll: true });
    });
  };
  const pressed = (event: PointerEvent) => {
    const dragged = row();
    const box = container();
    if (event.button !== 0 || sorted || !dragged || !box) return;
    event.preventDefault();
    const keys = keysOf();
    // Where it was: put back there as it ends, its drawing's place (the order let go in drawn by what draws the rows)
    const parent = dragged.parentElement;
    const next = dragged.nextSibling;
    // Its cells held at their widths while it is dragged: the copy following the pointer is drawn as the row is (a table's row
    // out of its table would shrink each cell to its content)
    const cells = [...dragged.children].filter((one): one is HTMLElement => one instanceof HTMLElement);
    for (const cell of cells) cell.style.width = `${cell.getBoundingClientRect().width}px`;
    const putBack = () => {
      if (dragged.isConnected && parent && dragged.parentElement === parent && dragged.nextSibling !== next) parent.insertBefore(dragged, next);
    };
    drag.started();
    reorder(event, {
      element: dragged,
      base: "swd-rows",
      flow: "block",
      containers: () => [box],
      items: (one) => [...one.querySelectorAll<HTMLElement>(selector)],
      done: (to) => {
        for (const cell of cells) cell.style.removeProperty("width");
        // The view drawn anew while it was dragged (drawn whole): where it was let go means nothing now, nothing written;
        // the drag's snapshot let go, the data drawn as they are
        if (!dragged.isConnected) return drag.ended();
        const order = keysOf();
        putBack();
        const written = to ? moveTo(to.index, keys) : undefined;
        drag.ended(written ? { order, group: groupOf(dragged), written } : undefined);
      },
    });
  };
  const keyed = (event: KeyboardEvent) => {
    if (sorted || !event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
    event.preventDefault();
    const keys = keysOf();
    const at = keys.indexOf(item.key);
    void moveTo(at + (event.key === "ArrowUp" ? -1 : 1), keys);
  };
  return (
    <button
      type="button"
      class="swd-row-grip" data-testid="swd-row-grip"
      title="Drag to move (Alt+↑ ↓)"
      aria-label={`Move ${item.name} (Alt+Up, Alt+Down)`}
      disabled={sorted}
      dangerouslySetInnerHTML={{ __html: GRIP }}
      onPointerDown={pressed}
      onKeyDown={keyed}
    />
  );
}

/** The group a row is drawn in, where the view draws groups (an item in several has a row in each) */
function groupOf(row: HTMLElement | null | undefined): string | undefined {
  return row?.closest<HTMLElement>("[data-group]")?.dataset.group;
}

/** Items in the order a row was let go in (its group's), until its write is drawn; the rest as they are */
export function inOrder(items: readonly Item[], order: readonly string[] | undefined): readonly Item[] {
  if (!order) return items;
  const at = new Map(order.map((key, index) => [key, index] as const));
  const known = items.filter((one) => at.has(one.key)).sort((a, b) => at.get(a.key)! - at.get(b.key)!);
  // (Those not among the rows let go stay where they were, the known ones in the order given)
  let next = 0;
  return items.map((one) => (at.has(one.key) ? known[next++]! : one));
}

/**
 * What a view listing rows by hand draws through a row's drag: the data it was given as the drag started (`shown`,
 * until it ends: a drawing meanwhile would take the row dragged away), then the order the row was let go in (`order`)
 * until its write is drawn; `drag` the grips' to tell
 */
export function useRowDrag<D>(data: D): { readonly shown: D; readonly order: { readonly order: readonly string[]; readonly group: string | undefined } | undefined; readonly drag: RowDrag } {
  const frozen = useSignal<{ readonly data: D } | undefined>(undefined);
  const drawn = useRef(data);
  const [order, setOrder] = useState<{ readonly order: readonly string[]; readonly group: string | undefined }>();
  // (A row being dragged, and the last write let go not drawn yet: what is shown is the drag's until neither is left, a
  // drag started before a write was drawn keeping it)
  const active = useRef(false);
  const waiting = useRef<Promise<unknown>>(undefined);
  const still = frozen.value;
  const shown = still ? still.data : data;
  drawn.current = shown;
  const drag = useMemo<RowDrag>(() => {
    // (Drawn from what it was told meanwhile)
    const release = () => {
      frozen.value = undefined;
      setOrder(undefined);
    };
    return {
      started() {
        active.current = true;
        if (!frozen.peek()) frozen.value = { data: drawn.current };
      },
      ended(moved) {
        active.current = false;
        // (Nothing written: drawn at once, unless a write let go before is still to be drawn)
        if (!moved) return void (waiting.current ? undefined : release());
        // (Drawn in the order let go in before anything is painted: the row was put back where its drawing has it)
        setOrder({ order: moved.order, group: moved.group });
        const written = moved.written;
        waiting.current = written;
        const end = () => {
          if (waiting.current !== written) return;
          waiting.current = undefined;
          if (!active.current) release();
        };
        void written.then(end, end);
      },
    };
  }, []);
  return { shown, order, drag };
}
