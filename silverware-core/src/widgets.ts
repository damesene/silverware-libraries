// A plugin's widget in the document, marked as ours (`data-silverware-widget`), so what the host lays beside every
// widget of its own (SilverBullet's widget menu, the core's binding) leaves it alone, one watcher for every plugin
// (docs/silverware-core.md, *Services* B). Host-free: the binding says what it does with one (`keepOwnWidgets`).

/** The attribute a widget of ours carries */
export const OWN_WIDGET_ATTRIBUTE = "data-silverware-widget";

let keep: ((widget: Element) => void) | undefined;

/** A widget of a plugin's marked as ours, and kept from what the host lays beside its own widgets */
export function ownWidget(widget: Element): void {
  if (!widget.hasAttribute(OWN_WIDGET_ATTRIBUTE)) widget.setAttribute(OWN_WIDGET_ATTRIBUTE, "");
  keep?.(widget);
}

/** What the host's binding does with a widget of ours (once, as it loads) */
export function keepOwnWidgets(keeping: (widget: Element) => void): void {
  keep = keeping;
}
