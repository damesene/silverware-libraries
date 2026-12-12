// The cells selected moved (Silverware Table's selection module, features/selection.ts): by the band on their edge,
// dragged with a mouse (with Ctrl: copied; the whole table, on a feature's grid that moves tables, by its frame), or
// with Move to… in their menu and a press (a click, a tap) on the cell their first one goes to. The selection gives
// what is selected and selects the cells where they went; the band, the outline where they go and its address are
// these moves' own (the core's layers).
import type { AddressFrame, CellRef, ModelHost, OutlineLayer, Panel, TableInfo, TableKey } from "../core/feature.ts";
import { watchPress } from "../core/press.ts";
import { moveCellsTo } from "../core/structure.ts";
import { columnLetters } from "silverware-core/formulas";

/** The outline layer of the band on the selection's edge: a press on it is the moves' */
export const EDGE_LAYER = "select-edge";
const TARGET_LAYER = "move-target";

/** The cells selected: their table, its rows (of the markdown) as shown, and the columns from left to right */
export type Area = { readonly info: TableInfo; readonly rows: readonly number[]; readonly left: number; readonly right: number };

/** The cells selected, to move: their place among the rows shown (`order`, `top`), their size and the cells by row */
type Block = Area & {
  readonly order: readonly number[];
  readonly top: number;
  readonly height: number;
  readonly width: number;
  readonly cells: readonly (readonly CellRef[])[];
};

/** What the selection gives its moves: the cells selected, and their selection where they went */
export type Selected = {
  area(): Area | undefined;
  selectCells(info: TableInfo, anchor: CellRef, focus: CellRef): void;
};

/** The selection's cells moved by their edge or Move to… */
export class CellMoves {
  // The band on the selection's edge a mouse drags it by; the outline where it goes, and its address
  private readonly edges: OutlineLayer;
  private readonly targetEdges: OutlineLayer;
  private readonly tip: Panel;
  // Move to…: the table whose cells selected move to the cell pressed next
  private moving: string | undefined;
  // Where Move to… outlined the cells last
  private moveAt: { row: number; column: number } | undefined;

  constructor(
    private readonly host: ModelHost,
    private readonly selected: Selected,
  ) {
    this.tip = host.panel("swt-move-tip", "swt-move-tip");
    // A band per side, which a mouse drags the cells by
    this.edges = host.outlineLayer(EDGE_LAYER, (sides) => sides.map((side) => ({ className: `swt-select-edge swt-select-edge-${side}`, testId: "swt-select-edge", sides: [side] })));
    this.targetEdges = host.outlineLayer(TARGET_LAYER, (sides) => [{ className: `swt-move-edge ${sides.map((side) => `swt-move-${side}`).join(" ")}`, testId: "swt-move-edge", sides }]);
  }

  /** Whether Move to… waits for the cell the cells go to */
  get picking(): boolean {
    return this.moving !== undefined;
  }

  /** The module stopped: Move to… ends, the tip goes */
  remove(): void {
    this.tip.remove();
    this.end();
  }

  /** The band on the edge hidden (the selection gone) */
  hideEdges(): void {
    this.edges.hide();
  }


  /** The cells selected as a block that can move: body cells of a table shown as written, changed by hand (not a pivot's) */
  block(): Block | undefined {
    const area = this.selected.area();
    if (!area || this.host.rearranged(area.info)) return undefined;
    const order = this.host.shownOrder(area.info);
    const top = order.indexOf(area.rows[0]!);
    if (top < 1) return undefined;
    const width = area.right - area.left + 1;
    const cells = area.rows.map((row) => Array.from({ length: width }, (_, j) => ({ row, column: area.left + j })));
    if (this.host.readOnly(area.info.model, cells.flat())) return undefined;
    return { ...area, order, top, height: area.rows.length, width, cells };
  }

  /**
   * The band a mouse drags the cells by: a piece on the outer side of each
   * cell on the selection's edge (CSS shows it for a mouse only, with the move
   * pointer); none where the cells cannot move
   */
  placeEdges(key: TableKey): void {
    const block = this.block();
    const whole = !block ? this.wholeTable() : undefined;
    if (block) this.edges.show(key, block.rows, [block.left, block.right]);
    else if (whole) this.edges.show(key, this.host.shownOrder(whole.info), [0, whole.info.columns - 1]);
    else this.edges.hide();
  }

  /**
   * The whole table selected (its header, every row shown, every column) where
   * a feature lays it out on a grid that moves tables (the sheet's frame): its
   * edge drags the table on the grid, not its cells within it
   */
  private wholeTable(): { info: TableInfo; frame: AddressFrame } | undefined {
    const area = this.selected.area();
    if (!area || area.left !== 0 || area.right !== area.info.columns - 1) return undefined;
    if (area.rows.length !== this.host.shownOrder(area.info).length) return undefined;
    const frame = this.host.addressFrame(area.info);
    return frame?.movable ? { info: area.info, frame } : undefined;
  }

  /** A press on the selection's edge: the cells dragged, or the whole table on its frame's grid */
  dragFrom(e: MouseEvent, pressed: CellRef): void {
    const whole = this.wholeTable();
    if (whole) this.dragTable(e, whole.info, whole.frame);
    else this.dragCells(e, pressed);
  }

  /**
   * The whole table dragged by its edge on the frame's grid: its outline where
   * it would go (the cell under the pointer takes the place of the one
   * pressed), let go it moves there (the frame's rule: never over another
   * table); Esc cancels
   */
  private dragTable(e: MouseEvent, info: TableInfo, frame: AddressFrame): void {
    const { origin } = frame;
    const pressed = frame.cellAt({ x: e.clientX, y: e.clientY }) ?? origin;
    let at: CellRef | undefined;
    this.host.drag(e, {
      key: info.key,
      events: "mouse",
      byPoint: true,
      escape: true,
      autoscroll: true,
      pageMark: "moving-table",
      onMove: (point) => {
        const cell = frame.cellAt(point);
        if (cell) at = { row: Math.max(0, origin.row + cell.row - pressed.row), column: Math.max(0, origin.column + cell.column - pressed.column) };
        frame.previewPlace(at && (at.row !== origin.row || at.column !== origin.column) ? at : undefined);
      },
      onEnd: (_point, cancelled) => {
        frame.previewPlace(undefined);
        if (!cancelled && at && (at.row !== origin.row || at.column !== origin.column)) void frame.moveTo(at);
      },
    });
  }

  /** Where the block goes with its first cell at the row (as shown) and column given, kept within the table's body */
  private placeOf(block: Block, row: number, column: number): { row: number; column: number } {
    return {
      row: Math.max(1, Math.min(block.order.length - block.height, row)),
      column: Math.max(0, Math.min(block.info.columns - block.width, column)),
    };
  }

  /** The cells where the block would go outlined, dashed, and its address (A1 as formulas count rows) by the pointer */
  private showTarget(block: Block, at: { row: number; column: number } | undefined, copy: boolean, x: number, y: number): void {
    if (!at || (at.row === block.top && at.column === block.left)) {
      this.targetEdges.hide();
      this.tip.hide();
      return;
    }
    this.targetEdges.show(block.info.key, block.order.slice(at.row, at.row + block.height), [at.column, at.column + block.width - 1]);
    const name = (row: number, column: number) => `${columnLetters(column)}${row}`;
    const range = block.height * block.width > 1 ? `${name(at.row, at.column)}:${name(at.row + block.height - 1, at.column + block.width - 1)}` : name(at.row, at.column);
    this.tip.element.textContent = copy ? `+ ${range}` : range;
    this.placeTip(x, y);
  }

  /** The tip by the pointer */
  private placeTip(x: number, y: number): void {
    this.tip.show({ kind: "point", x: x + 14, y: y + 14 }, { gap: 0 });
  }

  /**
   * The cells dragged by their edge: the cell under the pointer takes the
   * place of the one pressed, the cells where they go outlined; let go, they
   * move there (with Ctrl, as in a spreadsheet: copied), as one edit. Esc
   * cancels. Within the table's body: no rows or columns added.
   */
  private dragCells(e: MouseEvent, pressed: CellRef): void {
    const block = this.block();
    if (!block) return;
    const pressedRow = block.order.indexOf(pressed.row) - block.top;
    const pressedColumn = pressed.column - block.left;
    let at: { row: number; column: number } | undefined;
    let copy = false;
    let last = { x: e.clientX, y: e.clientY };
    this.host.drag(e, {
      key: block.info.key,
      events: "mouse",
      byPoint: true,
      escape: true,
      pageMark: "moving-cells",
      onMove: (point) => {
        copy = point.ctrl;
        last = point;
        if (point.cell) {
          const row = block.order.indexOf(point.cell.row);
          if (row >= 0) at = this.placeOf(block, row - pressedRow, point.cell.column - pressedColumn);
        }
        this.showTarget(block, at, copy, point.x, point.y);
      },
      // Ctrl pressed or let go on the way changes a move into a copy and back
      onKey: (ev) => {
        if (ev.key !== "Control" && ev.key !== "Meta") return;
        copy = ev.type === "keydown";
        this.showTarget(block, at, copy, last.x, last.y);
      },
      onEnd: (point, cancelled) => {
        if (point) copy = point.ctrl;
        this.showTarget(block, undefined, false, 0, 0);
        if (!cancelled && at && (at.row !== block.top || at.column !== block.left)) void this.moveBlock(block, at, copy);
      },
    });
  }

  /** The block moved (copied) to start at a row as shown and a column; selected there, before the write (shown again once rendered) */
  private async moveBlock(block: Block, at: { row: number; column: number }, copy: boolean): Promise<void> {
    const to = { row: block.order[at.row]!, column: at.column };
    this.selected.selectCells(block.info, to, { row: block.order[at.row + block.height - 1]!, column: at.column + block.width - 1 });
    const result = await moveCellsTo(this.host, block.info, block.cells, to, copy);
    if (result !== "written") this.selected.selectCells(block.info, block.cells[0]![0]!, block.cells[block.cells.length - 1]![block.width - 1]!);
  }

  /** Move to…: the next press on a cell of the table (a click, a tap) moves the cells there */
  start(info: TableInfo): void {
    this.moving = info.key;
    this.host.pageMark("move-picking", true);
    // Where they would go outlined under the pointer, as while dragging them
    this.host.doc.defaultView!.addEventListener("mousemove", this.showMoveTarget, true);
    const press = this.host.pressedWith === "touch" ? "tap the cell where the first one goes (a tap outside the table cancels)" : "click the cell where the first one goes; Esc cancels";
    this.host.notify(`Silverware Table: ${press}`, "info");
  }

  end(): void {
    this.moving = undefined;
    this.moveAt = undefined;
    this.host.pageMark("move-picking", false);
    this.host.doc.defaultView!.removeEventListener("mousemove", this.showMoveTarget, true);
    this.targetEdges.hide();
    this.tip.hide();
  }

  /** The block's place for a press on a body cell of its table: where its first cell goes */
  private placeAt(block: Block, target: EventTarget | null): { row: number; column: number } | undefined {
    const on = this.host.targetOf(target);
    if (on.kind !== "cell" && on.kind !== "outline") return undefined;
    if (on.key !== block.info.key) return undefined;
    const row = block.order.indexOf(on.row);
    return row >= 1 ? this.placeOf(block, row, on.column) : undefined;
  }

  /**
   * While Move to… waits: the cells where the block would go with its first
   * cell under the pointer, outlined (again only when that place changes: the
   * outline in the cells lays the table out anew); the cells no longer selected
   * as a block, Move to… ends
   */
  private showMoveTarget = (e: MouseEvent): void => {
    const block = this.block();
    if (!block || block.info.key !== this.moving) {
      this.end();
      return;
    }
    const at = this.placeAt(block, e.target);
    const sameAt = at && this.moveAt && at.row === this.moveAt.row && at.column === this.moveAt.column && this.targetEdges.shown;
    this.moveAt = at;
    if (sameAt) this.placeTip(e.clientX, e.clientY);
    else this.showTarget(block, at, false, e.clientX, e.clientY);
  };

  /** A press while Move to… waits: on a body cell of the table the cells move there (the press taken); elsewhere it ends and goes on */
  movedBy(e: MouseEvent): boolean {
    if (e.button !== 0) {
      this.end();
      return false;
    }
    const taken = this.moveCellsAt(e.target);
    if (taken) {
      e.preventDefault();
      e.stopPropagation();
    }
    return taken;
  }

  /**
   * A touch while Move to… waits: a tap is a press (told by its pointer
   * events: a browser may fire no mouse events for a tap after scrolling); a
   * touch that moves scrolls the page, Move to… goes on; what ends the watch of the touch given
   */
  touch(e: PointerEvent): (() => void) | undefined {
    if (e.pointerType !== "touch" || e.button !== 0 || !e.isPrimary) return undefined;
    const target = e.target;
    return watchPress(this.host.doc.defaultView!, e, {
      tap: () => {
        if (this.moving) this.moveCellsAt(target);
      },
    });
  }

  /** Move to… ends; on a body cell of the table, the cells move there (true: the press is taken, its mouse events with it) */
  private moveCellsAt(target: EventTarget | null): boolean {
    const key = this.moving;
    this.end();
    const block = this.block();
    if (!block || block.info.key !== key) return false;
    const at = this.placeAt(block, target);
    if (!at) return false;
    // Its click would follow a link in the cell, its mouse events select the cell
    this.host.takePress();
    if (at.row !== block.top || at.column !== block.left) void this.moveBlock(block, at, false);
    return true;
  }
}
