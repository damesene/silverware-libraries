// A press beside a database's block, on its lines (left or right of the widget, its margins, the closing fence hidden
// under it), taken from SilverBullet's editor, which would put its cursor there and show the block's markdown. Listened
// to by the binding (index.ts) at the document while Silverware Database runs.
// When a press beside a block was taken at its mousedown: its mouseup and click taken too, within PRESS_MS, no other
let pressTaken = 0;
const PRESS_MS = 1500;

/**
 * A press beside a block, on its lines (left or right of the widget, its
 * margins, the closing fence hidden under it): SilverBullet's editor would put its cursor there and show the
 * block's markdown, as in 2.12.1 only the widget's own element keeps presses
 * from it. Taken here, its mouseup and click too (SilverBullet's main takes a
 * click without its mousedown for one on a widget, which shows the markdown
 * too), as Silverware Table takes a press beside a table; Alt still shows the
 * markdown, Shift still extends a selection there.
 */
/** Whether a line of the editor is a database block's: the one holding its widget, or its closing fence SilverBullet hides under it (after the block's other lines, hidden too) */
function blockLine(line: Element): boolean {
  if (line.querySelector(".swd-widget")) return true;
  if (!line.classList.contains("sb-fenced-code-hide")) return false;
  let before = line.previousElementSibling;
  while (before?.classList.contains("sb-line-table-outside")) before = before.previousElementSibling;
  return !!before?.querySelector(".swd-widget");
}

/**
 * The editor's line at a height, for a press in the editor on none of its
 * lines: left or right of them (the content's padding, the scroller's room
 * beside it), which CodeMirror puts on the line beside it
 */
function lineAt(target: Element, y: number): Element | undefined {
  const content = target.closest(".cm-editor")?.querySelector(".cm-content");
  if (!content) return undefined;
  for (const line of content.children) {
    if (!line.classList.contains("cm-line")) continue;
    const box = line.getBoundingClientRect();
    if (y >= box.top && y < box.bottom) return line;
  }
  return undefined;
}

export function pressBeside(event: MouseEvent): void {
  if (event.type !== "mousedown") {
    // (Only the mouseup and click of a press taken: a selection dragged onto the line ends as CodeMirror sees it)
    // (A press released outside the window ends with neither: one taken long ago takes nothing more)
    if (!pressTaken || Date.now() - pressTaken > PRESS_MS) return;
    if (event.type === "click") pressTaken = 0;
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  pressTaken = 0;
  if (event.altKey || event.shiftKey || event.button !== 0 || !(event.target instanceof Element)) return;
  const widget = event.target.closest(".swd-widget");
  if (widget) {
    // A press on what takes no focus in it (a view's margin, a table's header) moves the focus, where a field or a menu of
    // it had it, to the nearest element that takes it: the editor's content, the caret put at the press, in the block, which
    // shows its markdown. Focusable itself (out of the tab order), the widget takes it: set as the press comes, before the
    // browser moves the focus (SilverBullet makes the widget's element; its class is the init page's)
    if (!widget.hasAttribute("tabindex")) widget.setAttribute("tabindex", "-1");
    return;
  }
  const line = event.target.closest(".cm-line") ?? lineAt(event.target, event.clientY);
  if (!line || !blockLine(line)) return;
  pressTaken = Date.now();
  event.preventDefault();
  event.stopPropagation();
}
