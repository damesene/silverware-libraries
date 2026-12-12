// A plugin's own elements (menus, toolbars, dialogs, panels) made in one
// expression: a tag, its class, text or markup, attributes, listeners and
// children. Synchronous, as the code making them measures and places them at
// once. Not for SilverBullet's DOM, which the plugins only decorate. Bundled
// into each plugin apart: nothing is shared at run time.

/** What an element gets; a string in its place is its class */
export type ElementProps = {
  readonly class?: string;
  readonly text?: string;
  // The plugin's own markup only (its icons), never text of a page
  readonly html?: string;
  readonly title?: string;
  // Attributes as written (aria-*, role, data-*, id, tabindex, hidden: ""); one undefined is left out
  readonly attrs?: Readonly<Record<string, string | number | undefined>>;
  readonly on?: { readonly [K in keyof HTMLElementEventMap]?: (event: HTMLElementEventMap[K]) => void };
  // A click, its default prevented (a button's: a press in a menu changes nothing else)
  readonly run?: () => void;
};

/** A child to append: an element or a text; nothing for null, undefined or false */
export type ElementChild = Node | string | null | undefined | false;

/** aria-pressed or aria-checked of a state: "true" or "false", none where it has none */
export const pressed = (state: boolean | undefined): string | undefined => (state === undefined ? undefined : String(state));

// The listeners el() gave each element, by type: called through one listener of the element's own per type, so an
// element kept in place of one made alike takes the new one's (`keepAlike`). (So, within a type, a handler's
// `stopImmediatePropagation` or a throw stops the rest of that element's el() handlers too, which none relies on)
const listeners = new WeakMap<Element, Map<string, EventListener[]>>();

function listen(e: Element, type: string, listener: EventListener): void {
  let own = listeners.get(e);
  if (!own) listeners.set(e, (own = new Map()));
  dispatch(e, type);
  own.set(type, [...(own.get(type) ?? []), listener]);
}

// The types each element has its one listener for
const dispatched = new WeakMap<Element, Set<string>>();

/** The element's one listener of a type, calling those el() gave it now */
function dispatch(e: Element, type: string): void {
  let types = dispatched.get(e);
  if (!types) dispatched.set(e, (types = new Set()));
  if (types.has(type)) return;
  types.add(type);
  e.addEventListener(type, (event) => listeners.get(e)?.get(type)?.forEach((one) => one(event)));
}

/** An element of the document; a button is of type button (no form to submit) */
export function el<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  props?: ElementProps | string,
  ...children: readonly ElementChild[]
): HTMLElementTagNameMap[K] {
  const e = doc.createElement(tag);
  if (tag === "button") (e as HTMLButtonElement).type = "button";
  const p: ElementProps = typeof props === "string" ? { class: props } : (props ?? {});
  if (p.class) e.className = p.class;
  if (p.html !== undefined) e.innerHTML = p.html;
  if (p.text !== undefined) e.textContent = p.text;
  if (p.title !== undefined) e.title = p.title;
  for (const [name, value] of Object.entries(p.attrs ?? {})) if (value !== undefined) e.setAttribute(name, String(value));
  for (const [type, listener] of Object.entries(p.on ?? {})) listen(e, type, listener as EventListener);
  const run = p.run;
  if (run)
    listen(e, "click", (event) => {
      event.preventDefault();
      run();
    });
  for (const child of children) if (child !== null && child !== undefined && child !== false) e.append(child);
  return e;
}

/**
 * A parent's children made anew by el() (an island drawn again whole as what it shows changes), its nodes kept where
 * they are alike: an element of the same tag and name (its `aria-label`, else its `title`, else its class) keeps its
 * node, given the new one's attributes, listeners (el()'s alone: another's on a node kept stays the old one's) and
 * children the same way; a text keeps its node, given the new text. What is not alike is put in, what is left taken
 * out, a node kept moved only where the order changed. Gives, for each new node, the node in the page in its stead
 */
export function keepAlike(parent: Element, fresh: readonly Node[]): Map<Node, Node> {
  const kept = new Map<Node, Node>();
  keepChildren(parent, fresh, kept);
  return kept;
}

const nameOf = (e: Element): string => `${e.namespaceURI} ${e.tagName} ${e.getAttribute("aria-label") ?? e.getAttribute("title") ?? e.getAttribute("class") ?? ""}`;

function keepChildren(parent: Element, fresh: readonly Node[], kept: Map<Node, Node>): void {
  const old = [...parent.childNodes];
  const used = new Set<Node>();
  const shown = fresh.map((node) => {
    const match = old.find((one) => !used.has(one) && alike(one, node));
    if (!match) return node;
    used.add(match);
    if (match instanceof Element) keepElement(match, node as Element, kept);
    else if (match.nodeValue !== node.nodeValue) match.nodeValue = node.nodeValue;
    kept.set(node, match);
    return match;
  });
  shown.forEach((node, at) => {
    const there = parent.childNodes[at];
    if (there !== node) parent.insertBefore(node, there ?? null);
  });
  while (parent.childNodes.length > shown.length) parent.lastChild!.remove();
}

function alike(a: Node, b: Node): boolean {
  if (a.nodeType !== b.nodeType) return false;
  if (a instanceof Element) return nameOf(a) === nameOf(b as Element);
  return a.nodeType === Node.TEXT_NODE;
}

function keepElement(old: Element, fresh: Element, kept: Map<Node, Node>): void {
  for (const attribute of [...old.attributes]) if (!fresh.hasAttributeNS(attribute.namespaceURI, attribute.localName)) old.removeAttributeNS(attribute.namespaceURI, attribute.localName);
  for (const attribute of [...fresh.attributes]) if (old.getAttributeNS(attribute.namespaceURI, attribute.localName) !== attribute.value) old.setAttributeNS(attribute.namespaceURI, attribute.name, attribute.value);
  const given = listeners.get(fresh);
  if (given) {
    for (const type of given.keys()) dispatch(old, type);
    listeners.set(old, given);
  } else listeners.delete(old);
  keepChildren(old, [...fresh.childNodes], kept);
}
