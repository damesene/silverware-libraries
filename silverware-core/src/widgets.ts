// A plugin's widget in the document, marked as ours (`data-silverware-widget`), so what the host lays beside every
// widget of its own (SilverBullet's widget menu, the core's binding) leaves it alone, one watcher for every plugin
// (docs/silverware-core.md, *Services* B). Host-free: the binding says what it does with one (`keepOwnWidgets`).
//
// A field focused in a widget of ours is revealed above the on-screen keyboard by the core (src/reveal.ts), unless the
// widget reveals its own (`revealsOwnFields`: Silverware Table's, which knows the header it holds over its rows).

/** The attribute a widget of ours carries */
export const OWN_WIDGET_ATTRIBUTE = "data-silverware-widget";

/** How a widget of ours is kept */
export type OwnWidgetOptions = {
  /**
   * The widget reveals its own focused field as the on-screen keyboard shrinks the view: the core leaves it alone.
   * Set as the widget is marked, each time
   */
  readonly revealsOwnFields?: boolean;
};

let keep: ((widget: Element) => void) | undefined;
// (Kept by the element, not by an attribute: nothing of the widget's DOM changes)
const revealing = new WeakSet<Element>();

/** A widget of a plugin's marked as ours, and kept from what the host lays beside its own widgets */
export function ownWidget(widget: Element, options: OwnWidgetOptions = {}): void {
  if (!widget.hasAttribute(OWN_WIDGET_ATTRIBUTE)) widget.setAttribute(OWN_WIDGET_ATTRIBUTE, "");
  if (options.revealsOwnFields) revealing.add(widget);
  else revealing.delete(widget);
  keep?.(widget);
}

/** Whether a widget of ours reveals its own focused field above the on-screen keyboard (`ownWidget`'s option) */
export function revealsOwnFields(widget: Element): boolean {
  return revealing.has(widget);
}

/** What the host's binding does with a widget of ours (once, as it loads) */
export function keepOwnWidgets(keeping: (widget: Element) => void): void {
  keep = keeping;
}
