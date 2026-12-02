// An overlay's root: what the core draws for it, made by Preact (docs/silverware-preact.md, *Two ways, one rule*) in a
// fragment of its own and laid in the stack (the stack puts it in the body), so its outer element is the one its style
// page knows (`.swt-dialog-backdrop` in the body, as shared/dialog.ts drew it), no holder round it. Its outer element
// is a plain element drawn once (a component drawn anew at the top would put its element back into the fragment); what
// changes is inside it, each component's own. Unmounted by its owner as it closes, never by its element leaving the page.
import { type ComponentChildren, render, type VNode } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";

/** Content a caller gives an overlay: a DOM node (what the plugins draw until step 10) or Preact's children */
export type Content = Node | ComponentChildren;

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

/** Whether content is a DOM node */
export const isNode = (content: Content | undefined): content is Node => !!content && typeof content === "object" && typeof (content as Partial<Node>).nodeType === "number";

/** Whether content draws anything: none given, `null`, `false` or an empty text draw nothing (no box made for it) */
export const hasContent = (content: Content | undefined): boolean => content !== undefined && content !== null && content !== false && content !== "";

/**
 * A box of the core's holding a caller's content: a DOM node put into it as it is drawn (Preact gives it no children
 * of its own, so it never touches the node), or Preact's children drawn in it
 */
export function Holding({ content, class: className }: { readonly content: Content; readonly class?: string }) {
  const node = isNode(content) ? content : undefined;
  const at = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (node && at.current && node.parentNode !== at.current) at.current.append(node);
  }, [node]);
  return node ? <div ref={at} class={className} /> : <div class={className}>{content as ComponentChildren}</div>;
}
