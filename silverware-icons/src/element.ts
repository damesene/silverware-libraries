// An icon of a set as an element of its own, `<swi-icon>` (docs/silverware-icons.md, *The API other plugins get*): it
// draws itself as it comes into a page (a document's or a shadow root's) where its set is in, else as its set comes in,
// wherever and whenever its markup is put in (a view drawn out of the page and shown on a scroll, a bar built and
// shown later): no watch of the page, no time after a load. A custom element is defined once per window
// (`customElements.define` cannot be done again), so the class is a shell, and what it does is the current drawing's:
// the one of the bundle evaluated last, kept on the window by a key of its own.

/** What draws an icon's element: as it comes into a page, it is drawn where it is not as its set is now */
export type IconDrawer = { readonly connected: (element: HTMLElement) => void };

/** The tag of an icon of a set */
export const ICON_TAG = "swi-icon";

/** What a window keeps: the current drawer, and the icons in a page now (drawn anew as a set comes in) */
type Kept = { drawer: IconDrawer | undefined; readonly shown: Set<HTMLElement> };

const KEPT = Symbol.for("silverware.icons.element");

type Holding = { [KEPT]?: Kept };

/**
 * `<swi-icon>` defined in `win` (once), `drawer` its drawer from now on; the icons in a page now given back, a set that
 * comes in drawing them anew
 */
export function defineIconElement(win: Window & typeof globalThis, drawer: IconDrawer): ReadonlySet<HTMLElement> {
  const holding = win as unknown as Holding;
  const kept = (holding[KEPT] ??= { drawer: undefined, shown: new Set() });
  kept.drawer = drawer;
  if (!win.customElements.get(ICON_TAG)) {
    win.customElements.define(
      ICON_TAG,
      class extends win.HTMLElement {
        connectedCallback(): void {
          kept.shown.add(this);
          kept.drawer?.connected(this);
        }
        disconnectedCallback(): void {
          kept.shown.delete(this);
        }
      },
    );
  }
  return kept.shown;
}
