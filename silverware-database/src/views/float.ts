// What a place lays over the page from its own elements (an editor's panel, the
// names offered under a field) is Silverware Core's floating (`overlays.float`:
// taken out of the place into the document's body while it shows, in the shared
// layers, placed by its anchor, followed, back in its place while CodeMirror
// takes the place out of its view). What is the database's is here: the look it
// takes along and has in the body (`.swd-lifted`, the place's values), its class
// while it floats, and the mark left where it was, only out of a place in the
// page (what the peek lays over its own is in the body already, at its own
// layer). A tool's menu takes the same look (core/placemenu.ts).
import { useLayoutEffect, useRef } from "preact/hooks";
import { overlays } from "silverware-core";

/** The class of what is laid over the page from a place, its look there (the style page's) */
export const LIFTED_CLASS = "swd-lifted";
/** The place's look taken along (its values a space-style may set on it; SilverBullet's dark look for the browser's controls) */
export const PLACE_LOOK = ["--swd-line-now", "--swd-quiet", "--swd-hover", "--swd-surface", "--swd-accent-now", "color-scheme"] as const;

/** The mark left where a panel is taken from, where that is a place in the page (not the peek, in the body already) */
function home(from: Element): HTMLElement | undefined {
  if (!from.closest(".swd-place")) return undefined;
  const mark = from.ownerDocument.createElement("span");
  mark.className = "swd-float-home";
  mark.hidden = true;
  return mark;
}

/**
 * `panel` (in the document) kept by `anchor`: `over` its top left corner (a
 * cell's choices, over the value they edit), or `under` it (a list under a
 * field), by Silverware Core's `overlays.float` in the database's look; it goes
 * with its mark's content drawn anew (the edit ended), or as it is taken out of
 * the document, or as the function given back is called. Nothing where the
 * style page keeps it in the flow (the peek's choices)
 */
export function floatPanel(panel: HTMLElement, anchor: HTMLElement, at: "over" | "under"): () => void {
  return overlays.float(panel, anchor, floatOptions(at));
}

/**
 * `floatPanel` for a panel drawn by Preact, from its first drawing to its end: the refs of each, both drawn with the
 * part, `at` read as they were first drawn. Nothing is drawn before it in its parent while it floats (Preact would put
 * it before the panel, out in the body): an editor's panel is alone in its cell, or first in a table's cell that draws
 * nothing anew until the edit ends
 */
export function useFloatPanel(panel: { readonly current: HTMLElement | null }, anchor: { readonly current: HTMLElement | null }, at: "over" | "under"): void {
  const given = useRef(at);
  useLayoutEffect(() => {
    if (!panel.current || !anchor.current) return undefined;
    return floatPanel(panel.current, anchor.current, given.current);
  }, []);
}

const floatOptions = (at: "over" | "under") => ({ at, look: PLACE_LOOK, font: true, className: LIFTED_CLASS, floatedClass: "swd-floated", home });
