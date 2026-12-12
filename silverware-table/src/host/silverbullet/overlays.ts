// What the SilverBullet adapter draws over the cells it was asked to, in
// SilverBullet's rendered tables: outlines of areas (pieces in the edge cells,
// core/outline.ts), handles in cells (on a corner, or in the middle of the
// part of a whole row or column in view), and what a pointer is on among
// them. Pieces and handles are Silverware Table's own elements in the cells
// (UI_CLASS, OUT_OF_LINE_CLASS), so they scroll, stick and are cut with them.
import { OUT_OF_LINE_CLASS, UI_CLASS } from "../../dom.ts";
import { WIDGET_SELECTOR } from "./dom.ts";
import type { HandlePlace, OutlinePiece, PointerTarget, Side, WidgetInfo } from "../../core/feature.ts";
import { heldBounds, intersect, isEmpty, shownRect, viewBounds } from "../../core/geometry.ts";
import { Outline } from "../../core/outline.ts";
import type { TableRows } from "../../core/rows.ts";
import type { TableKey } from "../../core/tables.ts";

// A finger's room, in px, between a handle in the middle of a whole row (column) and its line's ends
const MID_CLEAR = 40;
// Half such a handle's size (its 40px area, the style page's swt-select-mid): what centres it, with no layout read
const MID_HALF = 20;

type PieceOf = { readonly layer: string; readonly key: TableKey; readonly row: number; readonly column: number };
type HandleOf = { readonly layer: string; readonly key: TableKey; readonly className: string; readonly row: number; readonly column: number };

export class Overlays {
  private readonly outlines = new Map<string, Outline>();
  private readonly pieces = new WeakMap<Element, PieceOf>();
  // Each layer's handles, by class: made once, put into the cells they are placed in
  private readonly handles = new Map<string, Map<string, HTMLElement>>();
  private readonly handleOf = new WeakMap<Element, HandleOf>();

  constructor(
    private readonly doc: Document,
    private readonly rows: TableRows,
  ) {}

  showOutline(name: string, info: WidgetInfo, rows: readonly number[], columns: readonly [number, number], pieces: (sides: readonly Side[]) => readonly OutlinePiece[]): void {
    let outline = this.outlines.get(name);
    if (!outline) this.outlines.set(name, (outline = new Outline(this.doc, pieces)));
    const [from, to] = columns;
    outline.show(
      rows.length,
      to - from + 1,
      (i, j) => this.rows.cellAt(info, { row: rows[i]!, column: from + j }, true),
      (piece, i, j) => this.pieces.set(piece, { layer: name, key: info.key, row: rows[i]!, column: from + j }),
    );
  }

  hideOutline(name: string): void {
    this.outlines.get(name)?.clear();
  }

  /** Whether a layer's outline is in the tables shown (not rendered anew since) */
  outlineShown(name: string): boolean {
    const outline = this.outlines.get(name);
    return !!outline && outline.shown;
  }

  placeHandles(name: string, info: WidgetInfo, places: readonly HandlePlace[]): void {
    let made = this.handles.get(name);
    if (!made) this.handles.set(name, (made = new Map()));
    const placed = new Set<string>();
    const shown = this.rows.shownRows(info);
    const firstRow = shown[0] && this.rows.rowOf(info, shown[0]);
    const lastRow = shown.length ? this.rows.rowOf(info, shown[shown.length - 1]!) : undefined;
    // The first row under the header: a handle on its top lies half over the header, which is held over the rows
    const underHead = shown[1] && this.rows.rowOf(info, shown[1]);
    for (const place of places) {
      let handle = made.get(place.className);
      if (!handle) {
        handle = this.doc.createElement("div");
        handle.className = `${UI_CLASS} ${OUT_OF_LINE_CLASS} ${place.className}`;
        handle.dataset.testid = place.testId;
        made.set(place.className, handle);
      }
      placed.add(place.className);
      if (place.title !== undefined) handle.title = place.title;
      handle.classList.toggle("swt-active", !!place.active);
      handle.toggleAttribute("data-swt-active", !!place.active);
      handle.classList.remove("swt-at-mid", "swt-at-top", "swt-at-bottom", "swt-at-left", "swt-at-right", "swt-under-head");
      // (Its state, as tests read it: a whole line's handle in the middle of its edge, placed there)
      handle.toggleAttribute("data-swt-mid", !!place.mid);
      handle.removeAttribute("data-swt-at-mid");
      handle.style.left = handle.style.top = handle.style.right = handle.style.bottom = "";
      this.handleOf.set(handle, { layer: name, key: info.key, className: place.className, row: place.row, column: place.column });
      // (A whole column's in its middle: by the row it is put in, placeMid)
      handle.classList.toggle("swt-under-head", place.mid !== "column" && place.row === underHead);
      // On a whole row (column) in its middle: inside the cell on the table's edges across that line too
      if (place.mid === "row") {
        handle.classList.toggle("swt-at-top", place.row === firstRow);
        handle.classList.toggle("swt-at-bottom", place.row === lastRow);
      } else if (place.mid === "column") {
        handle.classList.toggle("swt-at-left", place.column === 0);
        handle.classList.toggle("swt-at-right", place.column === info.columns - 1);
      }
      // Where no room is left for it in view, none: the corners' handles are there
      if (place.mid) {
        if (!this.placeMid(info, handle, place, underHead)) handle.remove();
        continue;
      }
      const cell = this.rows.cellAt(info, place, true);
      if (!cell) {
        handle.remove();
        continue;
      }
      // On the table's edges: inside the cell, where the table's box would cut what is past it
      handle.classList.toggle("swt-at-top", place.row === firstRow);
      handle.classList.toggle("swt-at-bottom", place.row === lastRow);
      handle.classList.toggle("swt-at-left", place.column === 0);
      handle.classList.toggle("swt-at-right", place.column === info.columns - 1);
      cell.append(handle);
    }
    for (const [className, handle] of made) if (!placed.has(className)) handle.remove();
  }

  hideHandles(name: string): void {
    for (const handle of this.handles.get(name)?.values() ?? []) handle.remove();
  }

  /**
   * A handle on a whole row (column) in the middle of what is in view of the
   * table, at the cell of the line the middle is in: in reach however far the
   * page or the table scrolled. Kept a finger's room from the line's ends,
   * where the corners' handles are, and a column's below its header, where the
   * header's own are. False when no room is left in view.
   */
  private placeMid(info: WidgetInfo, handle: HTMLElement, place: HandlePlace, underHead: number | undefined): boolean {
    const widget = info.table.closest<HTMLElement>(WIDGET_SELECTOR);
    if (!widget) return false;
    const shown = intersect(shownRect(widget, info), viewBounds(widget));
    if (isEmpty(shown)) return false;
    const axis = place.mid!;
    const line = (
      axis === "row"
        ? Array.from({ length: info.columns }, (_, column) => this.rows.cellAt(info, { row: place.row, column }, true))
        : this.rows.shownRows(info).map((tr) => tr.cells[place.column])
    ).filter((cell): cell is HTMLTableCellElement => !!cell?.isConnected);
    if (!line.length) return false;
    const first = line[0]!.getBoundingClientRect();
    const last = line[line.length - 1]!.getBoundingClientRect();
    // What is held over the body (the header, pinned rows and columns): a handle there would lie under it
    const held = heldBounds(info);
    // Along the line, the room left for the handle's middle: a row's between its ends' corners and clear of pinned
    // columns; a column's below its header (the first of its cells: its width handle at least 40px tall, centred) and
    // pinned rows, and clear of its last corner
    const [low, high] =
      axis === "row"
        ? [Math.max(first.left + MID_CLEAR, held.left + MID_HALF, shown.left), Math.min(last.right - MID_CLEAR, held.right - MID_HALF, shown.right)]
        : [Math.max(first.bottom + Math.max(MID_HALF, MID_CLEAR - first.height / 2), held.top + MID_HALF, shown.top), Math.min(last.bottom - MID_CLEAR, held.bottom - MID_HALF, shown.bottom)];
    if (low > high) return false;
    const middle = (low + high) / 2;
    for (const cell of line) {
      const r = cell.getBoundingClientRect();
      const [start, end] = axis === "row" ? [r.left, r.right] : [r.top, r.bottom];
      if (middle < start || middle >= end) continue;
      handle.classList.add("swt-at-mid");
      handle.setAttribute("data-swt-at-mid", "");
      // (On the first row under the header: over the header, as a handle in a cell of that row)
      if (axis === "column") handle.classList.toggle("swt-under-head", underHead !== undefined && cell.parentElement instanceof HTMLTableRowElement && this.rows.rowOf(info, cell.parentElement) === underHead);
      if (axis === "row") {
        handle.style.left = `${middle - start - MID_HALF}px`;
        handle.style.right = "auto";
      } else {
        handle.style.top = `${middle - start - MID_HALF}px`;
        handle.style.bottom = "auto";
      }
      cell.append(handle);
      return true;
    }
    return false;
  }

  /** What an element is among the pieces and handles, if it is (in) one */
  targetOf(element: Element): PointerTarget | undefined {
    for (let el: Element | null = element; el; el = el.parentElement) {
      const piece = this.pieces.get(el);
      if (piece && el.isConnected) return { kind: "outline", ...piece };
      const handle = this.handleOf.get(el);
      if (handle && el.isConnected) return { kind: "handle", ...handle };
      if (el.matches("td, th")) return undefined;
    }
    return undefined;
  }

  /** Whether a node is in one of the pieces or handles */
  owns(node: Node): boolean {
    for (const outline of this.outlines.values()) if (outline.contains(node)) return true;
    for (const made of this.handles.values()) for (const handle of made.values()) if (handle.contains(node)) return true;
    return false;
  }

  stop(): void {
    for (const outline of this.outlines.values()) outline.clear();
    for (const made of this.handles.values()) for (const handle of made.values()) handle.remove();
  }
}
