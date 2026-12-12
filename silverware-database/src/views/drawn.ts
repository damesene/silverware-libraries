// What decides whether a view's part is drawn again: a component drawn again only where its props changed (`memo`, the
// kit's). An item is compared by identity: the database's data keep an item's object while it shows the same
// (core/data.ts).
import { Component, type ComponentChild, type ComponentType, h } from "preact";
/** Each prop the same object (or value) as before, and no prop added or taken */
function sameProps(before: object, now: object): boolean {
  const was = before as Record<string, unknown>;
  const is = now as Record<string, unknown>;
  const keys = Object.keys(is);
  return keys.length === Object.keys(was).length && keys.every((key) => key === "children" || Object.is(was[key], is[key]));
}

/**
 * `Inner` drawn again only where `same` says its props changed (by default each prop compared by identity), or where a
 * signal or a hook's state it read changed: `Inner` is drawn as the memo's child, a component of its own, so what it
 * reads redraws it alone (a memo calling it in its own render would stop a signal's redraw at the memo)
 */
export function memo<P extends object>(Inner: ComponentType<P>, same: (before: P, now: P) => boolean = sameProps): ComponentType<P> {
  class Memo extends Component<P> {
    override shouldComponentUpdate(now: P): boolean {
      return !same(this.props, now);
    }
    override render(): ComponentChild {
      return h(Inner, this.props);
    }
  }
  (Memo as { displayName?: string }).displayName = `memo(${Inner.displayName ?? Inner.name ?? "component"})`;
  return Memo;
}
