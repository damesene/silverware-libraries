// The elements of a plugin's Preact island it focuses, measures or drags, each known by a key of its own, given by its
// `ref` as Preact draws it and taken off as it goes: what a change asks focused once drawn (a field, a button) is found
// by its key, not by a selector over the island's classes (Silverware Toolbar's settings, Silverware Tags' workspace).
// (Each plugin's copy: a dialog's own state.)

export class ElementRefs<K extends string = string> {
  private readonly elements = new Map<K, HTMLElement>();

  /**
   * The `ref` of the element known as `key`: set as it is drawn; taken off as it goes, unless another element has the key
   * by then (Preact calls a ref of before with null as it gives the new one, in either order)
   */
  ref(key: K): (element: HTMLElement | null) => void {
    let mine: HTMLElement | null = null;
    return (element) => {
      if (element) {
        mine = element;
        this.elements.set(key, element);
      } else if (mine) {
        if (this.elements.get(key) === mine) this.elements.delete(key);
        mine = null;
      }
    };
  }

  /** The element known as `key`, where it is drawn */
  get(key: K): HTMLElement | undefined {
    const element = this.elements.get(key);
    return element?.isConnected ? element : undefined;
  }

  /** The elements whose keys start with `prefix`, in the document's order */
  all(prefix: string): HTMLElement[] {
    const found = [...this.elements].filter(([key, element]) => key.startsWith(prefix) && element.isConnected).map(([, element]) => element);
    return found.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  }

  /** The element known as `key` focused (the page not scrolled to it), where it is drawn; it, or none */
  focus(key: K | undefined): HTMLElement | undefined {
    const element = key === undefined ? undefined : this.get(key);
    element?.focus({ preventScroll: true });
    return element;
  }
}
