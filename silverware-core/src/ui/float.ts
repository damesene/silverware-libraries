// What a part lays over the page while it is its own (docs/silverware-core.md, *Services* C, "Floating": an editor's
// panel, the names offered under a field, a tool's menu), made of Silverware Database's own (its views/float.ts now
// gives this its look, classes and mark alone). Taken out of where it was into the document's body while it shows, as
// every plugin's floating control: in the page it was in CodeMirror's scroller (a stacking context under the other
// plugins' controls) and in its place's own (a cell being edited, under a table's held header); in the body it is in
// the shared layers, over the overlay of the stack it came from (a dialog's, the peek's), else at its layer. Over an
// overlay, its inline z-index (the overlay's + 1) takes the place of its class's layer even where that is higher (a
// panel laid out of a sheet whose class's layer is the sheet's panels'): no caller lifts out of an overlay of the
// stack today (the database's panels are lifted only out of a place in the page), so it is left so until one does. Its keys are kept from the host (SilverBullet takes
// keys typed in fields of ours outside its editor). It takes along the look of where it came from (the computed values
// of variables its caller names, and with `font` the inherited font and colour), and is told as its holder leaves the
// page (a place drawn anew, or taken out of CodeMirror's view, by the host with no event of ours).
// `float` places a panel by its anchor, fixed to the window, followed as the page scrolls or the window resizes, opened
// upward where the room under it is short; one taken out of a place in the page leaves a mark where it was, goes with
// that mark's content drawn anew, and goes back into its place while the host takes the place out of its view (taken
// into the body again as it comes back). `useFloating` is the same for a part drawn by Preact; `useKeptFocus` gives the
// focus back where it was as a part goes.
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { composedContains, deepActiveElement } from "../../../shared/shadow.ts";
import { stack } from "./stack.ts";

// The room a panel keeps from the window's edges (px)
const MARGIN = 8;

/** The inherited look a panel takes from where it came from, with `font` (a cell's font; a menu has its own) */
const FONT = ["font-family", "font-size", "font-weight", "font-style", "line-height", "letter-spacing", "color"] as const;

export type LiftOptions = {
  /** Variables (or properties) whose computed values it takes from where it came from (`--swd-line`, `color-scheme`) */
  readonly look?: readonly string[];
  /** The inherited font and colour taken too */
  readonly font?: boolean;
  /** A class it has while it is out (its look there: `swd-lifted`) */
  readonly className?: string;
};

/**
 * `element` moved into the document's body, laid over the page (placed by the caller, fixed to the window), with the
 * look of `from` (where it came from), its keys kept from the host, over the stack's overlay `from` is in. `gone` is
 * told once `holder` (what it belongs to: its mark, its tool) has left the page. Gives the way to undo it all but
 * where it is (the caller puts it back)
 */
export function liftOut(element: HTMLElement, holder: Node, gone: () => void, from: Element, options: LiftOptions = {}): () => void {
  const doc = element.ownerDocument;
  const view = doc.defaultView;
  const taken = [...(options.look ?? []), ...(options.font ? FONT : [])];
  if (view) {
    const style = view.getComputedStyle(from);
    for (const property of taken) element.style.setProperty(property, style.getPropertyValue(property));
  }
  if (options.className) element.classList.add(options.className);
  // Over the overlay of the stack it came from (a dialog's, the peek's), its own meanwhile (a press in it not beside
  // it), its z-index as the overlay's was as it was lifted; else at the layer its class gives
  const over = stack.at(from);
  if (over) element.style.zIndex = String(over.z + 1);
  const unadopt = over?.adopt(element);
  doc.body.append(element);
  const keep = (event: Event) => event.stopPropagation();
  for (const type of ["keydown", "keyup", "keypress"]) element.addEventListener(type, keep);
  // Whether its holder is still in the page, on any change of the document while it shows: one check a change
  const watched = view?.MutationObserver
    ? new view.MutationObserver(() => {
        if (!holder.isConnected) gone();
      })
    : undefined;
  watched?.observe(doc.body, { childList: true, subtree: true });
  return () => {
    watched?.disconnect();
    unadopt?.();
    for (const type of ["keydown", "keyup", "keypress"]) element.removeEventListener(type, keep);
    if (options.className) element.classList.remove(options.className);
    if (over) element.style.removeProperty("z-index");
    for (const property of taken) element.style.removeProperty(property);
  };
}

export type FloatOptions = LiftOptions & {
  /** `over` its anchor's top left corner (a cell's choices, over the value they edit), or `under` it (a list under a field) */
  readonly at: "over" | "under";
  /**
   * The mark left where it is taken from, where that is a place in the page the host may take out of its view (none:
   * no mark, the panel followed in the body alone); the caller's node, which its place's view finds (a cell edited in
   * a panel)
   */
  readonly home?: (from: Element) => ChildNode | undefined;
  /** A class it has while it floats */
  readonly floatedClass?: string;
};

/**
 * `panel` (in the document) kept by `anchor`, fixed to the window, followed until it goes (its mark's content drawn
 * anew, its anchor or itself taken out of the document) or the function given back is called. Nothing where it is laid
 * in the flow (not `position: absolute`): its style page keeps it there
 */
export function float(panel: HTMLElement, anchor: HTMLElement, options: FloatOptions): () => void {
  const doc = panel.ownerDocument;
  const view = doc.defaultView;
  if (!view || view.getComputedStyle(panel).position !== "absolute") return () => undefined;
  const from = panel.parentElement;
  const mark = from ? options.home?.(from) : undefined;
  if (mark) panel.before(mark);
  panel.style.position = "fixed";
  if (options.floatedClass) panel.classList.add(options.floatedClass);
  let frame: number | undefined;
  let lifted: (() => void) | undefined;
  const place = () => {
    frame = undefined;
    if (mark) {
      if (!mark.isConnected) return away();
      if (!lifted) lift();
    } else if (!panel.isConnected || !anchor.isConnected) return finish();
    if (!panel.isConnected) return finish();
    if (panel.hidden) return;
    const box = anchor.getBoundingClientRect();
    const [width, height] = [view.innerWidth, view.innerHeight];
    const top = options.at === "over" ? box.top : box.bottom + 2;
    const below = height - top - MARGIN;
    const above = (options.at === "over" ? box.bottom : box.top - 2) - MARGIN;
    panel.style.maxHeight = "";
    const tall = panel.offsetHeight;
    if (tall <= below || below >= above) {
      panel.style.top = `${top}px`;
      panel.style.bottom = "auto";
      if (tall > below) panel.style.maxHeight = `${Math.max(below, 0)}px`;
    } else {
      panel.style.top = "auto";
      panel.style.bottom = `${height - (options.at === "over" ? box.bottom : box.top - 2)}px`;
      if (tall > above) panel.style.maxHeight = `${Math.max(above, 0)}px`;
    }
    panel.style.left = `${Math.max(MARGIN, Math.min(box.left, width - panel.offsetWidth - MARGIN))}px`;
  };
  const later = () => {
    frame ??= view.requestAnimationFrame(place);
  };
  const follow = (on: boolean) => {
    const method = on ? "addEventListener" : "removeEventListener";
    view[method]("scroll", later, { capture: true, passive: true } as AddEventListenerOptions);
    view[method]("resize", later);
  };
  const resized = typeof view.ResizeObserver === "function" ? new view.ResizeObserver(later) : undefined;
  const lift = () => {
    lifted = liftOut(panel, mark!, away, from!, { ...options, font: options.font ?? true });
    follow(true);
  };
  // Its mark gone: with its content drawn anew (no parent), the panel too; with its place out of the page, back in it
  // until it is laid out there again
  const away = () => {
    if (!mark?.parentNode) return finish();
    lifted?.();
    lifted = undefined;
    follow(false);
    mark.after(panel);
  };
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    follow(false);
    resized?.disconnect();
    if (frame !== undefined) view.cancelAnimationFrame(frame);
    lifted?.();
    lifted = undefined;
    mark?.remove();
    panel.remove();
  };
  if (mark) lift();
  else follow(true);
  resized?.observe(panel);
  place();
  return finish;
}

/**
 * A panel drawn by Preact floated by its anchor from the part's first drawing to its end (`float`): the refs of each,
 * both drawn with the part, the options read as they were first drawn. Out of a place (`home`) the panel lies in the
 * body: it is its parent's last child, or alone in a box of its own (Preact puts a sibling before it otherwise)
 */
export function useFloating(panel: { readonly current: HTMLElement | null }, anchor: { readonly current: HTMLElement | null }, options: FloatOptions): void {
  const given = useRef(options);
  useLayoutEffect(() => {
    if (!panel.current || !anchor.current) return undefined;
    return float(panel.current, anchor.current, given.current);
  }, []);
}

/**
 * The focus given back where it was as a part was drawn, as it goes (unmounted), where it is then still in the part
 * (`within`) or at nothing: a panel of a field's, an island of a plugin's own laid in its place
 */
export function useKeptFocus(within: { readonly current: Element | null }): void {
  // (Read as it is first drawn: before what it draws focuses itself)
  const [before] = useState(() => (typeof document === "undefined" ? null : deepActiveElement(document)));
  useLayoutEffect(() => {
    const element = within.current;
    if (!element) return undefined;
    const doc = element.ownerDocument;
    return () => {
      const now = deepActiveElement(doc);
      const inside = !!now && composedContains(element, now);
      if ((inside || !now || now === doc.body || !now.isConnected) && before instanceof (doc.defaultView?.HTMLElement ?? HTMLElement) && before.isConnected) before.focus({ preventScroll: true });
    };
  }, []);
}
