// What a place draws a view in (docs/archive/silverware-database-views-preact.md, *Loading, failure and errors*): a boundary,
// not keyed, a view that throws while drawing (its first drawing too, a part of the kit inside it) showing why in the
// place's body, logged to the console, the rest of the place and the page working on. Its error is cleared by the first
// new value of any of the drawing's sources (its data, the block's state, the conditions typed, Load more), so a
// transient failure recovers and the same sources never draw again.
import { Component, type ComponentChildren } from "preact";
import { effect, type ReadonlySignal } from "@preact/signals";
import { errorText } from "../../../shared/errors.ts";

type BoundaryProps = {
  /** The view's label, as the note names it */
  readonly label: string;
  /** The drawing's sources: a new value as any changes */
  readonly sources: ReadonlySignal<unknown>;
  readonly children?: ComponentChildren;
};

/** A view drawn, a failure while it draws shown in its place until the drawing's sources change */
export class ViewFrame extends Component<BoundaryProps, { readonly problem?: string }> {
  private stopWatching: (() => void) | undefined;

  override componentDidCatch(error: unknown): void {
    console.error(error);
    this.setState({ problem: `The view "${this.props.label}" failed: ${errorText(error)}` });
    // (Cleared by the first new value of its sources: drawn again then)
    this.stopWatching?.();
    const at = this.props.sources.peek();
    let first = true;
    const stop = effect(() => {
      const now = this.props.sources.value;
      if (first || now === at) {
        first = false;
        return;
      }
      this.stopWatching?.();
      this.stopWatching = undefined;
      this.setState({ problem: undefined });
    });
    this.stopWatching = stop;
  }

  override componentWillUnmount(): void {
    this.stopWatching?.();
  }

  override render() {
    const { problem } = this.state;
    return problem === undefined ? this.props.children : <p class="swd-place-note">{problem}</p>;
  }
}
