// A grid's cell grips (docs/archive/silverware-layout-grid-handles.md): a small grip at the middle of each cell's top edge,
// half above it, shown as the pointer is over the cell (on a touch screen while the grid has the focus), its click
// the cell's menu: its markdown, moved, a cell added after it, moved out of the grid. What acts on the whole grid
// (its columns, its borders, a cell at the end, the grid taken apart) is the grid's handle's (`gridMenu`, the grid's
// provider: src/grid/provider.ts). The actions are carried out by the grids (`CellAction`), as they were from a cell's
// "…" before.
import { el } from "../../../../shared/elements.ts";
import { ERASER, TRASH } from "../../../../shared/glyphs.ts";
import type { LayoutMenuEntry } from "../../../../shared/layout.ts";
import { type MenuEntry, menuItem, menuSections, menuSegmented } from "../../../../shared/menu.tsx";
import { type Menu, type MenuContent, overlays } from "silverware-core";
import { columnCount, FIT, fitsColumns, MAX_COLUMNS, MIN_WIDTHS, type MinWidthName, minWidthChoice } from "../model/columns.ts";
import type { BorderStyle } from "../model/border.ts";
import { CELL_GRIP } from "./cellparts.ts";

// The menu's classes: Silverware Layout's
const MENU_LOOK = { base: "swl" } as const;

/** What a cell's menu or the grid's does */
export type CellAction =
  | { readonly kind: "move"; readonly by: -1 | 1 }
  | { readonly kind: "addAfter" }
  | { readonly kind: "takeOut" }
  | { readonly kind: "remove" }
  | { readonly kind: "clear" }
  | { readonly kind: "columns"; readonly columns: string | null }
  // A grid of columns as many as fit: the narrowest its columns may be (a name, or px), or asked in px
  | { readonly kind: "minWidth"; readonly minWidth: MinWidthName }
  | { readonly kind: "askMinWidth" }
  | { readonly kind: "addCell" }
  | { readonly kind: "border"; readonly style: BorderStyle }
  | { readonly kind: "ungrid" }
  | { readonly kind: "source" };

/** An item of a grid's menus: its label, what it does, why it cannot be (disabled), in the danger colour with its icon */
export type GridMenuItem = { readonly label: string; readonly run: () => void; readonly disabled?: string; readonly danger?: boolean; readonly icon?: string };

/** A grid as its menus show it: its columns attribute (and `min-width`, where they are as many as fit), its borders, its number of cells */
export type GridMenuState = { readonly columns: string | undefined; readonly minWidth?: string | undefined; readonly border: BorderStyle; readonly cells: number };

/** The cell's menu: its sections, for the cell at `index` */
export function cellMenu(index: number, now: GridMenuState, act: (action: CellAction) => void): GridMenuItem[][] {
  const item = (label: string, action: CellAction, disabled?: string): GridMenuItem => ({ label, run: () => act(action), ...(disabled ? { disabled } : {}) });
  return [
    [item("Edit markdown (Alt+click)", { kind: "source" })],
    [
      item("Move left", { kind: "move", by: -1 }, index === 0 ? "It is the first" : undefined),
      item("Move right", { kind: "move", by: 1 }, index === now.cells - 1 ? "It is the last" : undefined),
      item("Add a cell after it", { kind: "addAfter" }),
    ],
    [item("Move out of the grid", { kind: "takeOut" })],
    // (Its content emptied, the cell kept; or deleted, its content with it: each asked first, the grids' `cellAction`)
    [
      { label: "Clear cell…", danger: true, icon: ERASER, run: () => act({ kind: "clear" }) },
      { label: "Delete cell…", danger: true, icon: TRASH, run: () => act({ kind: "remove" }) },
    ],
  ];
}

// The borders' choices drawn: the lines between four cells, and the same in a ring
const INNER_LINES = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M8 2.5v11M2.5 8h11"/></svg>';
const ALL_LINES = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><rect x="2.5" y="2.5" width="11" height="11" rx="1.5"/><path d="M8 2.5v11M2.5 8h11"/></svg>';

/** The grid's own sections of its handle's menu (after Layout's Align and Width) */
export function gridMenu(now: GridMenuState, act: (action: CellAction) => Promise<void>): LayoutMenuEntry[][] {
  const fit = fitsColumns(now.columns);
  // (Widths of their own, as dragged: no count of them set)
  const count = fit ? undefined : columnCount(now.columns, now.cells);
  const counts = Array.from({ length: MAX_COLUMNS - 1 }, (_, i) => i + 2);
  const columns: LayoutMenuEntry = {
    kind: "segmented",
    label: "Columns",
    options: [
      // (The menu left open: its min width is chosen next)
      { icon: "Auto", title: "As many as fit, each as wide as the others, none under the min width (a gallery)", active: fit, keepsOpen: true, run: () => act({ kind: "columns", columns: FIT }) },
      ...counts.map((n) => ({ icon: String(n), title: `${n} columns`, active: count === n, run: () => act({ kind: "columns", columns: String(n) }) })),
    ],
  };
  const sized: LayoutMenuEntry[] = [];
  if (fit) {
    const min = minWidthChoice(now.minWidth);
    // (Its own width in px the row's last choice: asked, or the one set shown)
    sized.push({
      kind: "segmented",
      label: "Min width",
      options: [
        ...(Object.keys(MIN_WIDTHS) as MinWidthName[]).map((name) => ({
          icon: name.toUpperCase(),
          title: `Columns at least ${MIN_WIDTHS[name]} px wide`,
          active: "name" in min && min.name === name,
          run: () => act({ kind: "minWidth", minWidth: name }),
        })),
        { icon: "custom" in min ? `${min.custom}px` : "px…", title: "Columns at least as wide as you give, in px", active: "custom" in min, run: () => act({ kind: "askMinWidth" }) },
      ],
    });
  }
  return [
    [columns, ...sized],
    [
      // (Its lines a row of two choices: between its cells alone, or all; the one chosen chosen again takes them off)
      {
        kind: "segmented",
        label: "Borders",
        options: (
          [
            ["inner", INNER_LINES, "Lines between the cells alone"],
            ["all", ALL_LINES, "Lines round the grid and between its cells"],
          ] as const
        ).map(([style, icon, title]) => ({ icon, title, active: now.border === style, run: () => act({ kind: "border", style: now.border === style ? "none" : style }) })),
      },
      { label: "Add a cell at the end", run: () => act({ kind: "addCell" }) },
    ],
    [{ label: "Unwrap grid", run: () => act({ kind: "ungrid" }) }],
  ];
}

/**
 * The grid's own menu shown by a grip (its handle not shown: a phone's narrow pane, no handle beside a widget as wide
 * as the screen), its sections as made now; a choice that keeps it open (Auto) shown anew once it is done
 */
function showGridMenu(doc: Document, at: HTMLElement, sections: () => readonly (readonly LayoutMenuEntry[])[]): void {
  const content = (): MenuContent => ({
    title: "Grid",
    entries: menuSections(
      sections().map((section) =>
        section.map((entry) =>
          "kind" in entry
            ? menuSegmented({ ...entry, options: entry.options.map((option) => ({ ...option, run: () => void Promise.resolve(option.run()).then(() => option.keepsOpen && menu.show(content())) })) })
            : menuItem({ ...entry, run: () => void entry.run() }),
        ),
      ),
    ),
  });
  const menu: Menu = overlays.menu(doc, { look: MENU_LOOK, at, ...content() });
}

/**
 * A grip on each cell of a grid drawn: `state` the grid as now, `act` what is chosen in a cell's menu; `gridSections`
 * the grid's own sections where its handle is not shown (none where it is), a "Grid…" of the cell's menu opening them
 * (the cell's own actions alone in it, deleting it last)
 */
export function addCellGrips(
  doc: Document,
  grid: HTMLElement,
  state: () => GridMenuState,
  act: (cell: number, action: CellAction) => void,
  gridSections: () => readonly (readonly LayoutMenuEntry[])[] = () => [],
): void {
  grid.querySelectorAll<HTMLElement>(":scope > .swl-grid-cell").forEach((cell, index) => {
    const grip = el(doc, "button", { class: CELL_GRIP, title: "Cell…", attrs: { "data-testid": CELL_GRIP, type: "button", "aria-label": `Cell ${index + 1}: its menu` } });
    overlays.opensMenu(doc, grip, () => {
      const now = state();
      const sections: GridMenuItem[][] = cellMenu(index, now, (action) => act(index, action));
      if (gridSections().length) sections.splice(sections.length - 1, 0, [{ label: "Grid…", run: () => showGridMenu(doc, grip, gridSections) }]);
      return { look: MENU_LOOK, title: `Cell ${index + 1} of ${now.cells}`, entries: menuSections(sections.map((section) => section.map((item): MenuEntry => menuItem(item)))) };
    });
    cell.append(grip);
  });
}
