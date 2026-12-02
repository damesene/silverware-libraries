// Whether a part's key elements are seen (docs/silverware-core-work.md, step 6, unit 1): what the rendering baselines'
// boxes and styles do not show, an element covered by another (a layer's z-index, another plugin's overlay) or clipped
// by the window or an ancestor. Read in the page by `lookOf` (scripts/ui-test-baselines.ts) beside each part's box.
//
// `seenOf` is handed to Playwright's `evaluate` whole, so it uses nothing from outside its own body: what it reads of
// shadow roots is shared/shadow.ts' reading (`deepElementFromPoint`, `composedContains`), written again here, as
// scripts/ui-test-helpers.ts `onTopAt` does.

/**
 * For each of `parts` (a name, a selector within `root`, "" for `root` itself; the first element matching, as `lookOf`
 * reads it), whether it is seen, as a line of text:
 * - `hidden (<why>)`: hidden on purpose (`display: none` on it or an ancestor, `visibility` hidden, `opacity: 0` on it
 *   or an ancestor, or a box of no size), not measured further;
 * - `clipped <sides> by the window` and `clipped <sides> by <tag.classes>`: its box not whole within the window, or
 *   within an ancestor clipping it (`overflow` other than `visible` on that axis, or `contain` of paint, the ancestor
 *   holding its containing block: a fixed or absolute element escapes those that do not), past a shadow root to its
 *   host; more than `tolerance` px out on a side. The window and the page's own scrollers count: a part's lines
 *   follow where the page is scrolled as it is read. A part holding text, whose width `lookOf` keeps not (it follows
 *   the machine's fonts), is read by its box all the same: one whose line changes between machines is narrowed in its
 *   spec alone (the user's rule of 2026-11-28, docs/silverware-core-work.md). An ancestor's clip is read unscaled
 *   (its box with its client size: a scaled ancestor's would be off; none clips a part today);
 * - `covered by <tag.classes>`: the element at its box's centre (through open shadow roots) is neither it, nor inside
 *   it, nor one of its ancestors (an ancestor there: nothing taking a pointer lies over it, the element an inline box
 *   whose lines miss its box's centre; a child of a negative `z-index`, drawn under its ancestor's background, is not
 *   told). Named by the outermost element of what covers it that holds not the element
 *   (the branch over it, not the line of text under the centre, which follows the machine's fonts). Not read where the
 *   centre itself is clipped (what is there is not over it), nor where the element takes no pointer
 *   (`pointer-events: none`: the browser finds what is under it there), said as `covered not read (pointer-events:
 *   none)`; what takes no pointer itself and lies over it is not seen by this reading;
 * - `seen`: none of these.
 * Several findings are joined by "; ". A part whose selector matches nothing is left out (`lookOf` says "none").
 */
export function seenOf(root: Element, { parts, tolerance }: { parts: Readonly<Record<string, string>>; tolerance: number }): Record<string, string> {
  const doc = root.ownerDocument;
  const win = doc.defaultView!;
  const nameOf = (element: Element) => `${element.tagName.toLowerCase()}${[...element.classList].sort().map((one) => `.${one}`).join("")}`;
  // (The element a node is drawn in: its parent, or past a shadow root its host)
  const parentOf = (element: Element): Element | null => element.parentElement ?? ((element.parentNode as Partial<ShadowRoot> | null)?.host ?? null);
  const within = (node: Element | null, ancestor: Element) => {
    for (let at: Element | null = node; at; at = parentOf(at)) if (at === ancestor) return true;
    return false;
  };
  const deepest = (x: number, y: number) => {
    let found = doc.elementFromPoint(x, y);
    while (found?.shadowRoot) {
      const inner = found.shadowRoot.elementFromPoint(x, y);
      if (!inner || inner === found) break;
      found = inner;
    }
    return found;
  };
  const hiddenWhy = (element: Element, width: number, height: number) => {
    for (let at: Element | null = element; at; at = parentOf(at)) {
      const css = win.getComputedStyle(at);
      if (css.display === "none") return "display: none";
      if (css.opacity === "0") return "opacity: 0";
    }
    const visibility = win.getComputedStyle(element).visibility;
    if (visibility === "hidden" || visibility === "collapse") return `visibility: ${visibility}`;
    if (width === 0 || height === 0) return "no size";
    return undefined;
  };
  // (What makes an element the containing block of a fixed descendant, and so its overflow clip it; a value left empty,
  // as a computed style without layout leaves it (jsdom's), taken as its initial one)
  const holdsFixed = (css: CSSStyleDeclaration) =>
    (css.transform || "none") !== "none" ||
    (css.perspective || "none") !== "none" ||
    (css.filter || "none") !== "none" ||
    (css.backdropFilter || "none") !== "none" ||
    /paint|layout|strict|content/.test(css.contain || "") ||
    /transform|perspective|filter/.test(css.willChange || "") ||
    (css.containerType || "normal") !== "normal";

  const seen = (element: Element): string => {
    const box = element.getBoundingClientRect();
    const hidden = hiddenWhy(element, box.width, box.height);
    if (hidden) return `hidden (${hidden})`;
    const found: string[] = [];
    const centre = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    let centreOut = false;
    const clip = (by: string, rect: { left: number; top: number; right: number; bottom: number }, across: boolean, down: boolean) => {
      const sides = [
        down && box.top < rect.top - tolerance ? "top" : "",
        across && box.right > rect.right + tolerance ? "right" : "",
        down && box.bottom > rect.bottom + tolerance ? "bottom" : "",
        across && box.left < rect.left - tolerance ? "left" : "",
      ].filter(Boolean);
      if (sides.length) found.push(`clipped ${sides.join(", ")} by ${by}`);
      if ((across && (centre.x < rect.left || centre.x >= rect.right)) || (down && (centre.y < rect.top || centre.y >= rect.bottom))) centreOut = true;
    };
    clip("the window", { left: 0, top: 0, right: win.innerWidth, bottom: win.innerHeight }, true, true);
    // (The root's and the body's overflow may be the window's: the window read above stands for them)
    let position = win.getComputedStyle(element).position;
    for (let at = parentOf(element); at && at !== doc.documentElement && at !== doc.body; at = parentOf(at)) {
      const css = win.getComputedStyle(at);
      // (A box of `display: contents` has none: it holds no containing block and clips nothing)
      if (css.display === "contents") continue;
      const holds = position === "fixed" ? holdsFixed(css) : position === "absolute" ? (css.position || "static") !== "static" || holdsFixed(css) : true;
      if (!holds) continue;
      // (Overflow applies to a block, a flex or a grid box and a table's cell: an inline box, a table's row or the
      // table itself clip nothing)
      const boxed = !/^(inline|table|table-row|table-row-group|table-header-group|table-footer-group|table-column|table-column-group)$/.test(css.display);
      const paints = /paint|strict|content/.test(css.contain || "");
      const across = boxed && (css.overflowX !== "visible" || paints);
      const down = boxed && (css.overflowY !== "visible" || paints);
      if (across || down) {
        // (Clipped at its padding box: within its borders, its scrollbars left out)
        const outer = at.getBoundingClientRect();
        const left = outer.left + at.clientLeft;
        const top = outer.top + at.clientTop;
        clip(nameOf(at), { left, top, right: left + at.clientWidth, bottom: top + at.clientHeight }, across, down);
      }
      position = css.position;
    }
    if (!centreOut && win.getComputedStyle(element).pointerEvents === "none") found.push("covered not read (pointer-events: none)");
    else if (!centreOut) {
      const over = deepest(centre.x, centre.y);
      if (over && !within(over, element) && !within(element, over)) {
        let branch = over;
        for (let up = parentOf(branch); up && !within(element, up); up = parentOf(up)) branch = up;
        found.push(`covered by ${nameOf(branch)}`);
      }
    }
    return found.length ? found.join("; ") : "seen";
  };

  const out: Record<string, string> = {};
  for (const [name, selector] of Object.entries(parts)) {
    const element = selector ? root.querySelector(selector) : root;
    if (element) out[name] = seen(element);
  }
  return out;
}
