// The page's look (docs/silverware-core.md, *Services* I), one per window for every plugin: what a plugin's markdown
// editor or a panel beside the page needs of the page's look to look as the page does (shared/editor.ts `EditorLook`:
// a task's box, a hashtag, a table's cells as the page renders them; the page's editor's headings, strong text, code
// and rule; the page's text's font), read once and kept until the look may have changed (a theme switched, a style
// added, the editor's font drawn at another size), the markdown sample rendered once a load of the host's scripts.
// Host-free: the core's binding hands what knows the host's DOM and renders its markdown (`pageLook(side, render)`, as
// it makes its host); the reading of a rendered sample is the core's alone, its parts found by what they are (a box is
// an `<input>` of the type, a hashtag the element whose text it is alone), no host's names. Which properties make each
// part's look is the editor's live preview's to need (silverware-editor/src/look.ts writes them).
import type { EditorLook, LookProperties } from "../../shared/editor.ts";

/** The page's look as every plugin reads it, one per window (the core's host's `look`) */
export type PageLook = {
  /**
   * `listener` told as the page's look may have changed (a theme switched, a style added or changed, the window resized
   * so the text is drawn otherwise), at most once a frame: what keeps a look read reads it again; the function given back
   * stops it
   */
  onChanged(listener: () => void): () => void;
  /** The look of what the page's editor draws of its own (headings, a strong text, code, a rule), read once and kept until the look changes; none of what it does not have */
  editor(): EditorLook;
  /** How the page's text looks (CSS properties: its font, size, line height, colour, column, the content's scale), for what is shown beside the page; none where the host's editor is not there */
  text(): Readonly<Record<string, string>> | undefined;
  /**
   * The look of what the page renders (a task's box, a hashtag, a table's cells: a sample rendered by the host once a
   * load, read as computed in `place`, else in the page's text, where the page's rules apply) with the editor's own
   * (`editor()`); none where nothing could be read (no place, `place` taken out of the page meanwhile)
   */
  at(place?: HTMLElement): Promise<EditorLook | undefined>;
};

/** What the host's binding hands the page's look: what knows its DOM */
export type LookSide = {
  /** The page's text's element (the host's editor's content), where the rendered sample is read by default; none where it is not there */
  content(): HTMLElement | undefined;
  /** The look of what the host's editor draws of its own */
  editor(): EditorLook;
  /** How the page's text looks, as CSS properties */
  text(): Readonly<Record<string, string>> | undefined;
  /** What tells the look apart from another (the theme, the text's computed font): a look read keeps until it differs */
  fingerprint(): string;
  /** `listener` told as the look may have changed (the root's theme, the page's styles, the window resized); for the window's life */
  watch(listener: () => void): void;
};

// The sample: an open task, a done one, a hashtag on a line of its own (none of a done task's look on it), a table
const HASHTAG = "#swlsample";
export const LOOK_SAMPLE = `- [ ] a\n- [x] b\n\n${HASHTAG}\n\n| c |\n|---|\n| d |`;

// What makes a box's look, and its mark's
const BOX: readonly string[] = [
  "appearance", "box-sizing", "display", "position", "width", "height", "margin-top", "margin-right", "margin-bottom", "margin-left",
  "padding-top", "padding-right", "padding-bottom", "padding-left", "border-top-width", "border-right-width", "border-bottom-width",
  "border-left-width", "border-top-style", "border-right-style", "border-bottom-style", "border-left-style", "border-top-color",
  "border-right-color", "border-bottom-color", "border-left-color", "border-top-left-radius", "border-top-right-radius",
  "border-bottom-right-radius", "border-bottom-left-radius", "background-color", "background-image", "color", "accent-color",
  "vertical-align", "font-size",
];
const MARK: readonly string[] = [
  "content", "display", "position", "box-sizing", "left", "top", "right", "bottom", "width", "height", "border-top-width",
  "border-right-width", "border-bottom-width", "border-left-width", "border-top-style", "border-right-style",
  "border-bottom-style", "border-left-style", "border-top-color", "border-right-color", "border-bottom-color",
  "border-left-color", "background-color", "transform",
];
// What makes a hashtag's look (its place in the line too: padding, margin)
const TAG: readonly string[] = [
  "color", "background-color", "border-top-width", "border-right-width", "border-bottom-width", "border-left-width", "border-top-style",
  "border-right-style", "border-bottom-style", "border-left-style", "border-top-color", "border-right-color", "border-bottom-color",
  "border-left-color", "border-top-left-radius", "border-top-right-radius", "border-bottom-right-radius", "border-bottom-left-radius",
  "padding-top", "padding-right", "padding-bottom", "padding-left", "margin-top", "margin-right", "margin-bottom", "margin-left",
  "font-size", "font-weight", "text-decoration-line",
];

// What makes a table's cell's look (its header's alike): its text, its room, its ground, its line under it
const TABLE_CELL: readonly string[] = [
  "font-size", "font-weight", "line-height", "color", "background-color", "padding-top", "padding-right", "padding-bottom", "padding-left",
  "border-bottom-width", "border-bottom-style", "border-bottom-color", "text-transform", "letter-spacing",
];

// (No ground: a colour of none, as computed)
const CLEAR = /^(transparent|rgba\(0, 0, 0, 0\))$/;

/** A cell's look with the ground it is drawn on: its own, else its row's or its part's (a page may give a header's row its ground, its cells none) */
function grounded(win: Window, cell: Element, look: LookProperties): LookProperties {
  if (!CLEAR.test(look["background-color"] ?? "")) return look;
  for (let up = cell.parentElement; up && up.tagName !== "TABLE"; up = up.parentElement) {
    const ground = win.getComputedStyle(up).backgroundColor;
    if (!CLEAR.test(ground)) return { ...look, "background-color": ground };
  }
  return look;
}

/** Properties of a computed style by their names, as computed */
export const readProperties = (style: CSSStyleDeclaration, names: readonly string[]): LookProperties => Object.fromEntries(names.map((name) => [name, style.getPropertyValue(name)]));
const read = readProperties;

/**
 * A sample's look read: an element of `html` put in `place` (made as `made` says, its classes and style before it is
 * hidden), out of sight, `reading` it as computed, taken out at once (nothing drawn between); none where the document
 * has no window
 */
export function readSample<Look>(place: HTMLElement, html: string, reading: (sample: HTMLElement, win: Window) => Look, made?: (sample: HTMLElement) => void): Look | undefined {
  const win = place.ownerDocument.defaultView;
  if (!win) return undefined;
  const sample = place.ownerDocument.createElement("div");
  made?.(sample);
  sample.setAttribute("aria-hidden", "true");
  sample.style.cssText += "; position: absolute; visibility: hidden; pointer-events: none; left: 0; top: 0; width: 100%;";
  sample.innerHTML = html;
  place.append(sample);
  try {
    return reading(sample, win);
  } finally {
    sample.remove();
  }
}

/** The look of the sample rendered (`html`) where an editor will be (`place`), as computed there; none of what it does not have */
export function sampleLook(place: HTMLElement, html: string): EditorLook {
  return readSample(place, html, (sample, win) => renderedLook(sample, win)) ?? {};
}

/** The look of a rendered sample, its parts found by what they are (a box, a hashtag's text, a table) */
function renderedLook(sample: HTMLElement, win: Window): EditorLook {
  const boxes = [...sample.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
  const open = boxes.find((box) => !box.checked);
  const done = boxes.find((box) => box.checked);
  const tag = [...sample.querySelectorAll<HTMLElement>("*")].reverse().find((one) => one.textContent?.trim() === HASHTAG);
  const mark = done ? win.getComputedStyle(done, "::after") : undefined;
  const table = sample.querySelector("table");
  const head = table?.querySelector("thead :is(th, td)");
  const cell = table?.querySelector("tbody td");
  return {
    ...(open ? { checkbox: read(win.getComputedStyle(open), BOX) } : {}),
    ...(done ? { checkboxChecked: read(win.getComputedStyle(done), BOX) } : {}),
    ...(mark && mark.getPropertyValue("content") !== "none" ? { checkedMark: read(mark, MARK) } : {}),
    ...(tag ? { hashtag: read(win.getComputedStyle(tag), TAG) } : {}),
    ...(head ? { tableHead: grounded(win, head, read(win.getComputedStyle(head), TABLE_CELL)) } : {}),
    ...(cell ? { tableCell: read(win.getComputedStyle(cell), TABLE_CELL) } : {}),
  };
}

/**
 * The page's look over the host's side (`side`, none: no host's DOM, nothing read) and its markdown rendered (`render`,
 * none where it could not be); `loading` called as the host's scripts load again: the sample rendered anew next time
 */
export function pageLook(side: LookSide | undefined, render: (markdown: string) => Promise<string | undefined>): { readonly look: PageLook; loading(): void } {
  // The changes told, counted (what was read is kept for one count), and who is told
  let changes = 0;
  const listeners = new Set<() => void>();
  let watching = false;
  // (Watched from the first read or follower on, for the window's life: one watcher of the document)
  const watch = () => {
    if (watching || !side) return;
    watching = true;
    side.watch(() => {
      changes++;
      for (const listener of [...listeners]) listener();
    });
  };
  // What was read, by the fingerprint and the changes counted as it was read
  let kept: { readonly key: string; editor?: EditorLook; text?: Readonly<Record<string, string>> | undefined; textRead?: boolean } | undefined;
  const current = () => {
    watch();
    const key = `${changes}|${side?.fingerprint() ?? ""}`;
    if (kept?.key !== key) kept = { key };
    return kept;
  };
  let rendered: Promise<string | undefined> | undefined;
  const look: PageLook = {
    onChanged: (listener) => {
      watch();
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    editor: () => {
      if (!side) return {};
      const now = current();
      return (now.editor ??= side.editor());
    },
    text: () => {
      if (!side) return undefined;
      const now = current();
      if (!now.textRead) {
        now.text = side.text();
        now.textRead = true;
      }
      return now.text;
    },
    at: async (place) => {
      const rendering = (rendered ??= render(LOOK_SAMPLE).catch(() => undefined));
      const html = await rendering;
      // (Not rendered: rendered again next time)
      if (html === undefined && rendered === rendering) rendered = undefined;
      const where = place ?? side?.content();
      if (!where?.isConnected) return undefined;
      // (The editor's own read with it, nothing drawn between)
      const found = { ...(html === undefined ? {} : sampleLook(where, html)), ...look.editor() };
      return Object.keys(found).length ? found : undefined;
    },
  };
  return {
    look,
    loading: () => {
      rendered = undefined;
    },
  };
}
