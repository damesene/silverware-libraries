// Whether a press is a click (or a focus, a caret put) or the start of a drag: the pointer moved further than DRAG_PX
// from where it was pressed. One distance for every plugin (Silverware Assets' file's press, Silverware Layout's
// cell's, the reorder of shared/drag.ts: Silverware Toolbar's settings, Silverware Database's timeline), so a hand
// learns one.

/** How far (px) the pointer goes from where it was pressed before it drags */
export const DRAG_PX = 4;

/** Whether the pointer at (x, y) moved past DRAG_PX from where it was pressed (`from`) */
export function dragged(from: { readonly x: number; readonly y: number }, x: number, y: number): boolean {
  return Math.hypot(x - from.x, y - from.y) > DRAG_PX;
}
