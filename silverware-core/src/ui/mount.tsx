// An overlay's root: what the core draws for it, made by Preact (docs/silverware-preact.md, *Two ways, one rule*) in a
// fragment of its own and laid in the stack (the stack puts it in the body), so its outer element is the one its style
// page knows (`.swt-dialog-backdrop` in the body, as shared/dialog.ts drew it), no holder round it. Its outer element
// is a plain element drawn once (a component drawn anew at the top would put its element back into the fragment); what
// changes is inside it, each component's own. Unmounted by its owner as it closes, never by its element leaving the page.
import { render, type VNode } from "preact";

/**
 * Content a caller gives an overlay: Preact's children (a root of the caller's own drawn into an empty box of the core's).
 * Narrower than Preact's `ComponentChildren`, whose `object` takes a DOM node too, which Preact draws nothing for
 */
export type Content = VNode | string | number | bigint | boolean | null | undefined | Content[];

/** A root drawn: its outer element, and the way to unmount it */
export type Mounted = { readonly element: HTMLElement; unmount(): void };

/** `vnode` (a plain element at its top) drawn by Preact, its element in no document until it is laid */
export function mount(doc: Document, vnode: VNode): Mounted {
  const fragment = doc.createDocumentFragment();
  render(vnode, fragment);
  const element = fragment.firstElementChild as HTMLElement;
  return {
    element,
    unmount: () => {
      render(null, fragment);
      // (Taken out wherever it lies, the body: Preact removes it from its parent; once more, in case it did not)
      element.remove();
    },
  };
}

/** Whether content draws anything: none given, `null`, `false` or an empty text draw nothing (no box made for it) */
export const hasContent = (content: Content | undefined): boolean => content !== undefined && content !== null && content !== false && content !== "";

/** A box of the core's holding a caller's content, Preact's children drawn in it */
export function Holding({ content, class: className, testId }: { readonly content: Content; readonly class?: string; readonly testId?: string }) {
  return (
    <div class={className} data-testid={testId}>
      {content}
    </div>
  );
}
