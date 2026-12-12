// Icons as markup (docs/silverware-icons.md, *The API other plugins get*): the plugins draw their icons as markup, so
// an icon is markup too. Text (an emoji, "H1") is itself; an icon of a set an element of its own, `<swi-icon>`
// (element.ts), its SVG where its set is loaded, else a placeholder of its size that draws itself as its set comes in,
// whenever and wherever it is put in (kept out of the page a while, in a shadow root). A plugin knows nothing of loading.
import { escapeMarkup, iconLabelOf, referenceOf } from "../../shared/icons.tsx";
import { defineIconElement, ICON_TAG } from "./element.ts";
import type { Registry } from "./registry.ts";
import { ALLOWED_ATTRIBUTES, ALLOWED_ELEMENTS, type IconNode } from "./set.ts";

const STATE = "data-swi-state";
const ICON = "data-swi-icon";
const BASE_RE = /^[a-z][a-z0-9-]*$/;

export class Drawing {
  // The icons in a page now (defined on the window as the first drawing is made: none without a document)
  private readonly shown: ReadonlySet<HTMLElement>;

  constructor(
    private readonly registry: Registry,
    doc: () => Document | undefined,
  ) {
    const win = doc()?.defaultView;
    this.shown = win?.customElements ? defineIconElement(win, { connected: (element) => this.connected(element) }) : new Set();
  }

  /** A value's markup in `<base>-icon` (an emoji as text; a set's icon its element: its SVG, a placeholder or a stand-in) */
  markup(value: string, base: string): string {
    const box = BASE_RE.test(base) ? `${base}-icon swi-icon` : "swi-icon";
    const reference = referenceOf(value);
    if (!reference) return `<span class="${box}">${escapeMarkup(value)}</span>`;
    const found = this.registry.find(reference);
    const at = `${ICON}="${escapeMarkup(value)}"`;
    if ("nodes" in found) return `<${ICON_TAG} class="${box}" ${at} ${STATE}="drawn">${svgOf(found.nodes)}</${ICON_TAG}>`;
    if ("loading" in found) return `<${ICON_TAG} class="${box}" ${at} ${STATE}="pending"></${ICON_TAG}>`;
    return `<${ICON_TAG} class="${box} swi-missing" ${at} ${STATE}="missing" title="${escapeMarkup(found.missing)}"></${ICON_TAG}>`;
  }

  /** A value as text: itself, an icon its label (its set's, else made of its name) */
  text(value: string): string {
    const reference = referenceOf(value);
    if (!reference) return value;
    const own = this.registry.search(reference.set)?.icons.find((icon) => icon[0] === reference.name);
    return own?.[1] ?? iconLabelOf(reference.name);
  }

  /** Every icon in a page drawn as it is now (a set loaded, a user's defined, replaced) */
  fill(): void {
    for (const element of [...this.shown]) this.redraw(element);
  }

  /** An icon come into a page: drawn where it waited for its set (or its set was missing, defined since) */
  private connected(element: HTMLElement): void {
    if (element.getAttribute(STATE) !== "drawn") this.redraw(element);
  }

  /** An icon's element drawn anew from its value, its classes and place kept */
  private redraw(element: HTMLElement): void {
    const value = element.getAttribute(ICON) ?? "";
    const reference = referenceOf(value);
    if (!reference) return;
    const found = this.registry.find(reference);
    const state = "nodes" in found ? "drawn" : "loading" in found ? "pending" : "missing";
    if (state === "pending" && element.getAttribute(STATE) === "pending") return;
    element.setAttribute(STATE, state);
    element.classList.toggle("swi-missing", state === "missing");
    if ("missing" in found) element.title = found.missing;
    else element.removeAttribute("title");
    element.innerHTML = "nodes" in found ? svgOf(found.nodes) : "";
  }
}

/** An icon's SVG: 24×24, stroked in the text's color, its nodes of the elements and attributes allowed only */
export function svgOf(nodes: readonly IconNode[]): string {
  const body = nodes
    .map((node) => {
      const [tag, attrs] = typeof node === "string" ? ["path", { d: node }] : node;
      if (!ALLOWED_ELEMENTS.has(tag)) return "";
      const own = Object.entries(attrs)
        .filter(([key]) => ALLOWED_ATTRIBUTES.has(key))
        .map(([key, value]) => ` ${key}="${escapeMarkup(String(value))}"`)
        .join("");
      return `<${tag}${own}/>`;
    })
    .join("");
  return `<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}
