// Two of Silverware Assets' own actions (docs/silverware-assets.md, *Actions*), registered as anyone's: the
// asset shown in a panel at the window's right (`open-panel`: the page beside it still used) or enlarged over the page
// (`open-enlarged`), each rendered as the core renders it (`render`: the type's own view, else the host's drawing, else its
// card). One of each at a time: another shown takes its place. Esc, ×, or (the enlarged view) a click beside it closes it.
// The side panel is Silverware Core's (`overlays.openSidePanel`: its frame, place, width and Esc, marked a side panel and
// over the window); the enlarged view lies in the core's stack as a dialog does (its Esc, over what is under it).
import { overlays } from "silverware-core";
import { type ActionContext, type Asset, type AssetAction, assetName, type Capabilities } from "../../../shared/assets.ts";
import { el } from "../../../shared/elements.ts";

// What a panel shows: an asset drawn larger than its card (a card alone is no more than the card in the page)
const shows = (_asset: Asset, can: Capabilities) => can.views.includes("full") || can.views.includes("preview");

/** The one shown now of a kind (side panel, enlarged), closed as another takes its place */
const open = new Map<string, () => void>();

/**
 * A panel of a kind shown: the one of its kind before closed, its body drawn by the file's type; what was started for the
 * drawing ended as it closes (a document still read, its size watched), whichever way. `lay` lays it in the stack
 * (given what closes it, and what to tell as it is closed), giving back what closes it
 */
function show(kind: "side-panel" | "enlarged", context: ActionContext, lay: (body: HTMLElement, close: () => void, closed: () => void) => () => void): void {
  open.get(kind)?.();
  const doc = document;
  const drawing = new AbortController();
  const body = el(doc, "div", { class: "swa-panel-body" });
  let closeLaid: (() => void) | undefined;
  const close = () => closeLaid?.();
  closeLaid = lay(body, close, () => {
    drawing.abort();
    if (open.get(kind) === close) open.delete(kind);
  });
  open.set(kind, close);
  void context.render("full", body, drawing.signal).catch(() => body.replaceChildren(el(doc, "div", { class: "swa-panel-failed", text: "This file cannot be shown here" })));
}

/** The head of a panel: the asset's name, Open in a new tab (where it has a URL), × (first in the side panel, as a
 * database's peek has it: at the edge it opened from) */
function head(context: ActionContext, close: () => void, closeFirst = false): HTMLElement {
  const doc = document;
  const name = assetName(context.asset);
  const closeButton = el(doc, "button", { class: "swa-panel-close", title: "Close (Esc)", text: "×", attrs: { "aria-label": "Close" } });
  closeButton.addEventListener("click", () => close());
  const tab = "url" in context.asset ? el(doc, "button", { class: "swa-panel-button", text: "Open in a new tab" }) : null;
  const url = "url" in context.asset ? context.asset.url : undefined;
  tab?.addEventListener("click", () => url && context.open(url));
  const title = el(doc, "span", { class: "swa-panel-title", text: name, title: name });
  return el(doc, "div", { class: "swa-panel-head" }, ...(closeFirst ? [closeButton, title, tab] : [title, tab, closeButton]));
}

// The key the side panel's width dragged is kept by on this device (as Silverware Database's peek keeps its own)
const WIDTH_KEY = "silverware.assets.peekWidth";

export const sidePanel: AssetAction = {
  name: "open-panel",
  label: "Open in side panel",
  fits: shows,
  run: (context) =>
    show("side-panel", context, (body, close, closed) => {
      const content = document.createDocumentFragment();
      content.append(head(context, close, true), body);
      // (At the right of the editor's area, the page beside it still used: a press there leaves it open)
      const panel = overlays.openSidePanel(document, { base: "swa-side-panel", label: assetName(context.asset), widthKey: WIDTH_KEY, content, overWindow: true, closed });
      return () => panel.close();
    }),
};

export const enlarged: AssetAction = {
  name: "open-enlarged",
  label: "Open enlarged",
  fits: shows,
  run: (context) =>
    show("enlarged", context, (body, close, closed) => {
      // (Focusable as a dialog's box of Silverware Core's: a press on the file, which takes no focus, leaves the focus in
      // it, not on the page's body, where the stack keeps its keys from SilverBullet)
      const box = el(document, "div", { class: "swa-enlarged-box", attrs: { role: "dialog", "aria-modal": "true", "aria-label": assetName(context.asset), tabindex: "-1" } }, head(context, close), body);
      const root = el(document, "div", { class: "swa-enlarged" }, box);
      // A click beside the box (on the dimmed page) closes it: the backdrop is its own, no press beside the stack sees
      root.addEventListener("click", (event) => {
        if (event.target === root) close();
      });
      const overlay = overlays.open(root, { kind: "dialog", escapeAnywhere: true, beside: "none", overWindow: true, closed });
      return () => overlay.close();
    }),
};
