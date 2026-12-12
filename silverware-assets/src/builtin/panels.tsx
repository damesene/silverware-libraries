// Two of Silverware Assets' own actions (docs/silverware-assets.md, *Actions*), registered as anyone's: the
// asset shown in a panel at the window's right (`open-panel`: the page beside it still used) or enlarged over the page
// (`open-enlarged`), each rendered as the core renders it (`render`: the type's own view, else the host's drawing, else its
// card). One of each at a time: another shown takes its place. Esc, ×, or (the enlarged view) a click beside it closes it.
// The side panel is Silverware Core's (`overlays.openSidePanel`: its frame, place, width and Esc, marked a side panel and
// over the window); the enlarged view lies in the core's stack as a dialog does (its Esc, over what is under it). Drawn
// by Preact: the head and the body's box; what the body shows is the type's (DOM it draws), in a box Preact gives no
// children but where it cannot be shown.
import { render, type VNode } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { overlays } from "silverware-core";
import { type ActionContext, type Asset, type AssetAction, assetName, type Capabilities } from "../../../shared/assets.ts";

// What a panel shows: an asset drawn larger than its card (a card alone is no more than the card in the page)
const shows = (_asset: Asset, can: Capabilities) => can.views.includes("full") || can.views.includes("preview");

/** The one shown now of a kind (side panel, enlarged), closed as another takes its place */
const open = new Map<string, () => void>();

/**
 * A panel's body: its box given as it is first drawn (`given`, with what says it cannot be shown), the file drawn into
 * it by its type once the panel is laid; where it cannot, what was drawn of it taken away and that said
 */
function PanelBody({ given }: { readonly given: (body: HTMLElement, failed: () => void) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useLayoutEffect(() => {
    const body = box.current;
    if (!body) return;
    given(body, () => {
      // (The type's own nodes, none of Preact's: taken out before the words are drawn in their place)
      body.replaceChildren();
      setFailed(true);
    });
  }, []);
  return (
    <div class="swa-panel-body" data-testid="swa-panel-body" ref={box}>
      {failed ? <div class="swa-panel-failed">This file cannot be shown here</div> : null}
    </div>
  );
}

/**
 * A panel of a kind shown: the one of its kind before closed, its body drawn by the file's type; what was started for the
 * drawing ended as it closes (a document still read, its size watched), whichever way. `lay` lays it in the stack
 * (given its body, what closes it, and what to tell as it is closed), giving back what closes it
 */
function show(kind: "side-panel" | "enlarged", context: ActionContext, lay: (body: VNode, close: () => void, closed: () => void) => () => void): void {
  open.get(kind)?.();
  const drawing = new AbortController();
  let closeLaid: (() => void) | undefined;
  const close = () => closeLaid?.();
  // (The file drawn once the panel is laid, its body in the page: a type measuring its room as it starts finds the
  // panel's, as before Preact, not a box out of the page)
  let start: (() => void) | undefined;
  const body = <PanelBody given={(element, failed) => (start = () => void context.render("full", element, drawing.signal).catch(failed))} />;
  closeLaid = lay(body, close, () => {
    drawing.abort();
    if (open.get(kind) === close) open.delete(kind);
  });
  open.set(kind, close);
  if (!drawing.signal.aborted) start?.();
}

/** The head of a panel: the asset's name, Open in a new tab (where it has a URL), × (first in the side panel, as a
 * database's peek has it: at the edge it opened from) */
function head(context: ActionContext, close: () => void, closeFirst = false) {
  const name = assetName(context.asset);
  const url = "url" in context.asset ? context.asset.url : undefined;
  const closeButton = (
    <button type="button" class="swa-panel-close" data-testid="swa-panel-close" title="Close (Esc)" aria-label="Close" onClick={() => close()}>
      ×
    </button>
  );
  const tab =
    url === undefined ? null : (
      <button type="button" class="swa-panel-button" data-testid="swa-panel-button" onClick={() => context.open(url)}>
        Open in a new tab
      </button>
    );
  const title = (
    <span class="swa-panel-title" data-testid="swa-panel-title" title={name}>
      {name}
    </span>
  );
  return (
    <div class="swa-panel-head" data-testid="swa-panel-head">
      {closeFirst ? closeButton : null}
      {title}
      {tab}
      {closeFirst ? null : closeButton}
    </div>
  );
}

// The key the side panel's width dragged is kept by on this device (as Silverware Database's peek keeps its own)
const WIDTH_KEY = "silverware.assets.peekWidth";

export const sidePanel: AssetAction = {
  name: "open-panel",
  label: "Open in side panel",
  fits: shows,
  run: (context) =>
    show("side-panel", context, (body, close, closed) => {
      // (At the right of the editor's area, the page beside it still used: a press there leaves it open)
      const panel = overlays.openSidePanel(document, {
        base: "swa-side-panel",
        label: assetName(context.asset),
        widthKey: WIDTH_KEY,
        content: (
          <>
            {head(context, close, true)}
            {body}
          </>
        ),
        overWindow: true,
        closed,
      });
      return () => panel.close();
    }),
};

export const enlarged: AssetAction = {
  name: "open-enlarged",
  label: "Open enlarged",
  fits: shows,
  run: (context) =>
    show("enlarged", context, (body, close, closed) => {
      // (Its root drawn by Preact in a holder of its own, laid in the stack, unmounted as it closes)
      const holder = document.createDocumentFragment();
      render(
        // A click beside the box (on the dimmed page) closes it: the backdrop is its own, no press beside the stack sees
        // biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: the backdrop, a press beside the box closing it as Esc does
        <div
          class="swa-enlarged" data-testid="swa-enlarged"
          onClick={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          {/* (Focusable as a dialog's box of Silverware Core's: a press on the file, which takes no focus, leaves the focus
              in it, not on the page's body, where the stack keeps its keys from SilverBullet) */}
          <div class="swa-enlarged-box" data-testid="swa-enlarged-box" role="dialog" aria-modal="true" aria-label={assetName(context.asset)} tabIndex={-1}>
            {head(context, close)}
            {body}
          </div>
        </div>,
        holder,
      );
      const root = holder.firstElementChild as HTMLElement;
      const overlay = overlays.open(root, {
        kind: "dialog",
        escapeAnywhere: true,
        beside: "none",
        overWindow: true,
        closed: () => {
          render(null, holder);
          root.remove();
          closed();
        },
      });
      return () => overlay.close();
    }),
};
