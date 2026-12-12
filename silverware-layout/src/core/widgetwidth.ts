// A widget's width (docs/silverware-layout.md, *What it does*): what its entries hold (`width`: pixels, a percent of
// the editor's pane, or `full`, the pane), what a drag of its right edge makes of it (centred on the text, so the width changes by twice the
// distance), snapped to the text's width and the guides, and named. Pure.
import { type Guide, guideName, type Percent, percentOf } from "../model/settings.ts";
import { readWidth } from "../model/width.ts";
import type { LayoutAlign } from "../../../shared/layout.ts";

/** A widget's width as kept: pixels, a percent of the editor's pane (snapped to a guide of one), or the whole pane */
export type WidgetWidth = number | Percent | "full";

/** Where a widget stays as its width changes: at the text's start (aligned left), centred, at its end (aligned right) */
export type LayoutAnchor = "start" | "center" | "end";

/** An alignment as the anchor a width is dragged from */
export const anchorOf = (align: LayoutAlign): LayoutAnchor => (align === "left" ? "start" : align === "right" ? "end" : "center");

/** An entry `align` read: left, center or right; anything else none */
export { readAlign } from "../model/settings.ts";

/** The narrowest a widget is made by a drag (px) */
export const MIN_WIDGET_WIDTH = 200;
/** How near a snap target a drag has to come to take it (px) */
export const SNAP_DISTANCE = 8;
/** What the pane keeps beside a widget as wide as it goes (px, both sides together) */
export const PANE_GUTTER = 40;

/** A widget's width from its entries' `width` (`1200`, `1200px`, `80%`, `full`); undefined for none or anything else */
export function readWidgetWidth(value: string | undefined): WidgetWidth | undefined {
  if (value === undefined) return undefined;
  if (value.trim() === "full") return "full";
  // (Read as a text's width is: one grammar of widths)
  const width = readWidth(value);
  if (!width) return undefined;
  const amount = Math.round(width.amount);
  if (width.unit === "%") return amount > 0 && amount <= 100 ? `${amount}%` : undefined;
  return amount > 0 ? amount : undefined;
}

/** The width as its entries keep it (`1200`, `80%`, `full`) */
export const keptWidgetWidth = (width: WidgetWidth): string => (typeof width === "number" ? String(Math.round(width)) : width);

// The pane's width as Silverware Layout gives it to its style page (host/marks.ts)
const PANE = "var(--swl-pane-width, 100vw)";

/** The width as the widget's CSS variable holds it: pixels, a share of the pane's width, or the pane's whole width */
export function cssWidgetWidth(width: WidgetWidth): string {
  if (width === "full") return PANE;
  if (typeof width === "string") return `calc(${PANE} * ${percentOf(width)! / 100})`;
  return `${Math.round(width)}px`;
}

/** A width in a pane (px), before the pane's gutter is taken: pixels, a share of the pane, the pane */
export const widthInPane = (width: WidgetWidth, pane: number): number => (width === "full" ? pane : typeof width === "string" ? (pane * percentOf(width)!) / 100 : width);

/** What a width comes to in a pane: the pane less its gutter at most */
export const shownWidgetWidth = (width: WidgetWidth, pane: number): number => Math.min(widthInPane(width, pane), pane - PANE_GUTTER);

/**
 * Where a drag of its handle by `moved` (outwards: right of the right edge, left of a widget at the end's left edge)
 * may take a width to: a centred widget grows on both sides (twice the move), one at the text's start or end on its
 * one side alone; not narrower than the least, nor wider than the pane less its gutter
 */
export const draggedWidth = (start: number, moved: number, pane: number, anchor: LayoutAnchor = "center", text?: number): number =>
  Math.max(MIN_WIDGET_WIDTH, Math.min(widestWidth(pane, anchor, text), start + (anchor === "center" ? 2 : 1) * moved));

/**
 * The widest a widget is shown in a pane: the pane less its gutter, centred; one at the text's start or end (`text`
 * its width, the text centred in the pane) as far as the pane's edge it grows to, less half the gutter
 */
export const widestWidth = (pane: number, anchor: LayoutAnchor = "center", text?: number): number =>
  anchor !== "center" && text !== undefined ? Math.floor((pane + text) / 2 - PANE_GUTTER / 2) : pane - PANE_GUTTER;

/**
 * With the text at the pane's left (docs/archive/silverware-layout-text-align.md), `start` px from its left edge: the widest a
 * widget is shown, as far as the pane's right edge less half the gutter (a widget wider than the text grows from the
 * text's start to the right alone, however it stands)
 */
export const widestAtLeft = (pane: number, start: number): number => Math.floor(pane - start - PANE_GUTTER / 2);

/**
 * With the text at the left: where a widget of a width stands, px from the text's start: within the text as it stands
 * (centred, at the end) while it is narrower, from the text's start once it is wider (as the style page lays it out)
 */
export const offsetAtLeft = (width: number, text: number, anchor: LayoutAnchor): number =>
  anchor === "start" ? 0 : Math.max(0, anchor === "center" ? (text - width) / 2 : text - width);

/**
 * With the text at the left: where a drag of a widget's right edge by `moved` takes its width. Centred, it grows on both
 * sides while it is narrower than the text (its right edge moves half its growth), from the text's start alone once it
 * is wider; at the start, by the move. Not narrower than the least, nor wider than `widest` (`widestAtLeft`)
 */
export function draggedAtLeft(start: number, moved: number, anchor: LayoutAnchor, text: number, widest: number): number {
  let width = start + moved;
  if (anchor === "center") {
    // (Where its right edge is from the text's start, at a width; and the width whose edge is the pointer's)
    const edge = (w: number) => (w < text ? (text + w) / 2 : w);
    const to = edge(start) + moved;
    width = to < text ? 2 * to - text : to;
  }
  return Math.max(MIN_WIDGET_WIDTH, Math.min(widest, width));
}

/** What a width may snap to: the text's (the widget then keeps no width, or its pixels where it is of its own size without one), a guide (its own width) */
export type SnapTarget = { readonly width: number; readonly kept: WidgetWidth | undefined; readonly name: string };

/**
 * The snap targets in a pane: the text's width first, then each guide as shown there (full: the pane less its gutter).
 * Only those a drag can reach (a guide of pixels wider than the pane, one under the narrowest a drag makes: none), and
 * one of a width (to the pixel): the first, so the line shown, the name said and the width kept are one guide's
 */
export function snapTargets(textWidth: number, guides: readonly Guide[], pane: number, unsized: "text" | "own" = "text"): SnapTarget[] {
  const targets: SnapTarget[] = [{ width: textWidth, kept: unsized === "own" ? Math.round(textWidth) : undefined, name: "Page width" }];
  const widths = new Set([Math.round(textWidth)]);
  for (const guide of guides) {
    if (typeof guide === "number" && guide > pane - PANE_GUTTER) continue;
    const width = shownWidgetWidth(guide, pane);
    if (width < MIN_WIDGET_WIDTH || widths.has(Math.round(width))) continue;
    widths.add(Math.round(width));
    // (A widget of its own size, a file, keeps a guide's width as its pixels: a share of the pane is none of a file's,
    // whose own sizes are SilverBullet's pixels; a share of a room is: roomTargets)
    targets.push({ width, kept: unsized === "own" ? Math.round(width) : guide, name: guideName(guide) });
  }
  return targets;
}

/** The narrowest a widget in a room of its own is made by a drag (px): a small image in a cell */
export const MIN_ROOM_WIDTH = 40;

/** Where a drag of the right edge by `moved` may take a width in a room (a cell): not narrower than the least, nor wider than the room */
export const draggedRoomWidth = (start: number, moved: number, room: number, anchor: LayoutAnchor = "center"): number =>
  Math.max(Math.min(MIN_ROOM_WIDTH, room), Math.min(room, start + (anchor === "center" ? 2 : 1) * moved));

/**
 * The snap targets in a room of a widget's own (a cell): its quarters, each kept as its share (`50%`), so the widget
 * follows its room as it changes (a grid's columns, the window: docs/archive/silverware-layout-room-handles.md); a width not
 * snapped, its pixels
 */
export function roomTargets(room: number): SnapTarget[] {
  return [25, 50, 75, 100].map((share) => ({ width: Math.round((room * share) / 100), share })).filter(({ width }) => width >= MIN_ROOM_WIDTH).map(({ width, share }) => ({ width, kept: `${share}%` as Percent, name: `${share} %` }));
}

/** A width dragged to: the target it came within SNAP_DISTANCE of (the nearest), else its own pixels */
export function snapped(width: number, targets: readonly SnapTarget[]): { readonly width: number; readonly kept: WidgetWidth | undefined; readonly name?: string } {
  let best: SnapTarget | undefined;
  for (const target of targets) if (Math.abs(target.width - width) <= SNAP_DISTANCE && (!best || Math.abs(target.width - width) < Math.abs(best.width - width))) best = target;
  return best ? { width: best.width, kept: best.kept, name: best.name } : { width: Math.round(width), kept: Math.round(width) };
}

/** A width kept, as it is named where it shows: the text's, Full width, else its pixels or percent */
export const widthName = (kept: WidgetWidth | undefined): string => (kept === undefined ? "Page width" : guideName(kept));
