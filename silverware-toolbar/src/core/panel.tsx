// A panel an action fills with its own UI (the emoji picker), shown where the
// popup of every action is: under the toolbar, over it where it is docked at
// the bottom. The core places it, lays it in Silverware Core's overlays' stack
// (its Esc and a press elsewhere close it, the stack's; the toolbar's own
// presses kept: the action's button closes it again), and writes what it
// changes of the page's text (core/action.ts ActionPanel); the action knows
// nothing of where it is shown. Its frame is a plain element drawn once by
// Preact; what is in it is the action's own (its `fill`, an element it is given:
// Silverware Icons' picker), by design.
import { render } from "preact";
import type { Action } from "./action.ts";
import { type Box, placeByToolbar, roomAbove } from "./place.ts";
import { type Overlay, overlays, surfaces } from "silverware-core";

export type PanelOptions = {
  // The toolbar's place (undefined: none on screen, the panel at the top of the view)
  readonly rect: Box | undefined;
  readonly viewTop: number;
  // Over the toolbar (docked at the bottom)
  readonly above: boolean;
  // What a press in does not close it (the toolbar)
  readonly keeps: readonly Node[];
  // Closed without writing (Esc, a press elsewhere: `beside`, the press may have made a selection meanwhile; the action's button again)
  readonly closed: (beside: boolean) => void;
};

export class Panel {
  readonly element: HTMLElement;
  private shown: { readonly action: Action; readonly options: PanelOptions; readonly ended?: () => void } | undefined;
  // Its place in the overlays' stack while it is open
  private overlay: Overlay | undefined;

  constructor(doc: Document) {
    const holder = doc.createDocumentFragment();
    render(<div class="swb-floating swb-panel" data-testid="swb-panel" role="dialog" />, holder);
    this.element = holder.firstElementChild as HTMLElement;
    // (Its fields focused are not the editor it acts on left: shared/editor.ts)
    surfaces.markCompanion(this.element);
  }

  get isOpen(): boolean {
    return !!this.shown;
  }

  /** Whether it is open for an action (its button again closes it) */
  isOpenFor(action: Action): boolean {
    // (By its id: the toolbar drawn anew, or a slot's own look, gives the same action as another object)
    return this.shown?.action.id === action.id;
  }

  owns(node: Node): boolean {
    return this.element.contains(node);
  }

  /** Emptied and opened for an action, which fills it (`fill`, given the element; what it gives back runs as it closes) */
  open(action: Action, options: PanelOptions, fill: (element: HTMLElement) => void | (() => void)): void {
    this.close(true);
    this.element.replaceChildren();
    this.element.setAttribute("aria-label", action.label);
    // (Laid in the body on top: its keys kept from the host, Esc and a press beside it closing it)
    const overlay = overlays.open(this.element, {
      kind: "menu",
      oneOpen: true,
      keeps: options.keeps,
      escapeAnywhere: true,
      // (The focus given back by its owner, to what it acts on: written, the writer focuses it; closed, `closed`)
      returnFocus: null,
      // (A finger's press beside closes it as its tap ends: a finger scrolling the page beside it leaves it open; a
      // mouse's as it begins, so the bar sees the selection that press makes)
      besideOnRelease: "touch",
      // (Closed by the stack: Esc, a press beside, another menu opened)
      beside: () => this.close(false, true),
      closed: () => {
        if (this.overlay === overlay) this.close();
      },
    });
    this.overlay = overlay;
    this.element.classList.add("swb-visible");
    this.shown = { action, options };
    let ended: void | (() => void);
    try {
      ended = fill(this.element);
    } catch (e) {
      // Not left on screen half made
      this.close();
      throw e;
    }
    if (this.shown?.action.id === action.id) this.shown = { action, options, ...(ended ? { ended } : {}) };
    this.place(options.rect, options.viewTop, options.above);
  }

  /** Placed again: by the toolbar (it moved), or as it was (its content's size changed) */
  place(rect = this.shown?.options.rect, viewTop = this.shown?.options.viewTop ?? 0, above = this.shown?.options.above ?? false): void {
    if (!this.shown) return;
    this.shown = { ...this.shown, options: { ...this.shown.options, rect, viewTop, above } };
    // Over the toolbar: as tall as the room above it leaves
    if (above && rect) this.element.style.maxHeight = `${Math.max(160, roomAbove(rect, viewTop))}px`;
    else this.element.style.removeProperty("max-height");
    placeByToolbar(this.element, rect, viewTop, above);
  }

  /** Closed; `written`: by what it wrote (the writer goes on), else the owner is told (`beside`: by a press beside it) */
  close(written = false, beside = false): void {
    const shown = this.shown;
    if (!shown) return;
    this.shown = undefined;
    this.element.classList.remove("swb-visible");
    const overlay = this.overlay;
    this.overlay = undefined;
    overlay?.close();
    shown.ended?.();
    if (!written) shown.options.closed(beside);
  }

  remove(): void {
    this.close();
    this.element.remove();
  }
}
