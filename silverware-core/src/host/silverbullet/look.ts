// SilverBullet's side of the page's look (src/look.ts): its editor's content, the theme and styles watched, its text's
// font, and its editor's look of what a plugin's markdown editor draws as SilverBullet's editor does (shared/editor.ts
// `EditorLook`: headings, a strong text, code, a code block, a rule), read of lines drawn as SilverBullet's editor
// draws them: its class names, the one place that knows them (2.12.1 and edge alike, 2026-11-18: client/style.ts,
// client/codemirror/editor_state.ts, client/styles/editor.scss), put beside its editor's content as a content of its
// own (its rules reach it; not in its content, whose changes CodeMirror reads, nor in a widget, whose rules may differ:
// a database's place drew inline code with no ground), hidden, read as computed and taken out at once (nothing drawn
// between). What differs between SilverBullet's versions (2.12.1's strong text 900, edge's code block inset, its
// headings' sizes) is so the page's to tell (docs/archive/silverware-look-fixes.md). Its sizes in em of the text round them: a
// field's font zoomed while it is open zooms them with it.
import type { EditorLook, LookProperties } from "../../../../shared/editor.ts";
import { CONTENT_SCALE } from "../../../../shared/contentscale.ts";
import { type LookSide, readProperties, readSample } from "../../look.ts";
import { onResize } from "../../viewevents.ts";

// SilverBullet's editor's content: the page's text
const CONTENT = "#sb-main .cm-editor .cm-content";
// What its root says of the theme (light or dark, `data-sb-scheme`; a theme picked, `data-theme`: probed 2026-11-26)
const THEME_ATTRIBUTES: readonly string[] = ["data-sb-scheme", "data-theme"];
// What the page's text's look is told apart by, as computed
const TEXT: readonly string[] = ["font-family", "font-size", "line-height", "color"];

// What makes a heading's line, its text's colour on its own element
const HEADING: readonly string[] = ["font-size", "font-weight", "letter-spacing", "line-height", "padding-top", "padding-bottom"];
const STRONG: readonly string[] = ["font-weight"];
// (No colour of code's: SilverBullet's is a code block's text in no language, not its language's parts nor inline code)
const INLINE_CODE: readonly string[] = [
  "font-family", "font-size", "font-size-adjust", "line-height", "background-color", "border-top-left-radius", "border-top-right-radius",
  "border-bottom-right-radius", "border-bottom-left-radius", "padding-top", "padding-right", "padding-bottom", "padding-left",
];
const CODE_LINE: readonly string[] = ["font-family", "font-size-adjust", "background-color", "padding-left", "padding-right"];
const RULE: readonly string[] = ["border-top-width", "border-top-style", "border-top-color", "margin-top", "margin-bottom"];
// Sizes taken in em: a font's of the text round it, the rest of the element's own font
const EM: ReadonlySet<string> = new Set(["font-size", "letter-spacing", "line-height", "padding-top", "padding-right", "padding-bottom", "padding-left", "margin-top", "margin-bottom"]);

const SAMPLE = [
  '<div class="cm-line sb-line-h1"><span class="sb-h1">a</span></div>',
  '<div class="cm-line sb-line-h2"><span class="sb-h2">a</span></div>',
  '<div class="cm-line sb-line-h3"><span class="sb-h3">a</span></div>',
  '<div class="cm-line"><span class="sb-strong">a</span> <span class="sb-code">a</span></div>',
  '<div class="cm-line sb-line-fenced-code"><span class="sb-code">a</span></div>',
  '<div class="cm-line sb-line-hr"><br></div>',
].join("");

/** A size in px in em of a font's size (`base`); another value as it is */
function inEm(value: string, base: number): string {
  const px = /^(-?[\d.]+)px$/.exec(value);
  return px && base > 0 ? `${Number((Number(px[1]) / base).toFixed(4))}em` : value;
}

/** An element's properties, its sizes in em (its font's of its parent's, the rest of its own) */
function readRelative(win: Window, element: Element, names: readonly string[]): LookProperties {
  const style = win.getComputedStyle(element);
  const own = parseFloat(style.fontSize);
  const parent = element.parentElement ? parseFloat(win.getComputedStyle(element.parentElement).fontSize) : own;
  return Object.fromEntries(Object.entries(readProperties(style, names)).map(([name, value]) => [name, EM.has(name) ? inEm(value, name === "font-size" ? parent : own) : value]));
}

/** The page's editor's look (none where its editor is not there) */
export function editorSampleLook(doc: Document): EditorLook {
  const content = doc.querySelector<HTMLElement>(CONTENT);
  const scroller = content?.parentElement;
  if (!content || !scroller) return {};
  // (A content as its own: its classes and what it sets on itself, a column, a zoom's size)
  const made = (sample: HTMLElement) => {
    sample.className = content.className;
    sample.setAttribute("style", content.getAttribute("style") ?? "");
  };
  return (
    readSample(
      scroller,
      SAMPLE,
      (sample, win) => {
        const [h1, h2, h3, text, code, rule] = [...sample.children] as HTMLElement[];
        const heading = (line: HTMLElement): LookProperties => ({ ...readRelative(win, line, HEADING), color: win.getComputedStyle(line.firstElementChild!).color });
        const drawn = readProperties(win.getComputedStyle(rule!), RULE);
        return {
          heading1: heading(h1!),
          heading2: heading(h2!),
          heading3: heading(h3!),
          strong: readProperties(win.getComputedStyle(text!.querySelector(".sb-strong")!), STRONG),
          inlineCode: readRelative(win, text!.querySelector(".sb-code")!, INLINE_CODE),
          codeBlock: readRelative(win, code!, CODE_LINE),
          // (A rule's line only where the page draws one: else the editor's own kept)
          ...(drawn["border-top-style"] !== "none" && parseFloat(drawn["border-top-width"] ?? "0") > 0 ? { rule: readRelative(win, rule!, RULE) } : {}),
        };
      },
      made,
    ) ?? {}
  );
}

/**
 * How the page's text looks in SilverBullet's editor (its content: the theme's font, size, line height, colour), for a
 * panel beside the page that is no part of it (one in the document's body, where none of the editor's rules reach: the
 * browser's Times showed): as CSS properties, none where the editor is not there
 */
export function textLook(doc: Document): Readonly<Record<string, string>> | undefined {
  const content = doc.querySelector(CONTENT);
  const view = doc.defaultView;
  if (!content || !view) return undefined;
  const style = view.getComputedStyle(content);
  // (Its column too, where SilverBullet sets one: what a list's marks are laid out by, in the page and a panel's field)
  const column = style.getPropertyValue("--editor-column").trim();
  // (And the content's scale, shared/contentscale.ts: what is over the window keeps 1, but a panel's text is the page's
  // editor's size, so its files are zoomed as the page's are)
  const scale = style.getPropertyValue(CONTENT_SCALE).trim();
  return {
    ...Object.fromEntries(TEXT.map((name) => [name, style.getPropertyValue(name)])),
    ...(column ? { "--editor-column": column } : {}),
    ...(scale ? { [CONTENT_SCALE]: scale } : {}),
  };
}

/** SilverBullet's side of the page's look: its editor's content, its theme on the root, its styles in the head */
export function lookSideOf(doc: Document): LookSide {
  const content = () => doc.querySelector<HTMLElement>(CONTENT) ?? undefined;
  return {
    content,
    editor: () => editorSampleLook(doc),
    text: () => textLook(doc),
    // (The theme, the text's own look and the page's styles counted: a zoom or a theme read anew as it is asked, before
    // any watcher is told)
    fingerprint: () => {
      const root = doc.documentElement;
      const element = content();
      const style = element ? doc.defaultView?.getComputedStyle(element) : undefined;
      return [
        ...THEME_ATTRIBUTES.map((name) => root.getAttribute(name) ?? ""),
        doc.styleSheets.length,
        // (A rule of the window's width may draw headings or code otherwise, the text as it was)
        doc.defaultView?.innerWidth ?? 0,
        element?.className ?? "",
        element?.getAttribute("style") ?? "",
        ...TEXT.map((name) => style?.getPropertyValue(name) ?? ""),
        style?.getPropertyValue("--editor-column") ?? "",
        style?.getPropertyValue(CONTENT_SCALE) ?? "",
      ].join("|");
    },
    watch: (listener) => {
      const win = doc.defaultView;
      if (!win) return;
      // (Told once a frame at most: a style page loaded is several changes at once)
      let queued = false;
      const tell = () => {
        if (queued) return;
        queued = true;
        win.requestAnimationFrame(() => {
          queued = false;
          // (The text as told: a resize after a style changed it compared with it)
          last = textNow();
          listener();
        });
      };
      // (Of the head, its styles alone: SilverBullet writes the page's name into its title as each page opens)
      const styles = (node: Node | null) => node instanceof win.Element && (node.tagName === "STYLE" || (node.tagName === "LINK" && (node as HTMLLinkElement).relList.contains("stylesheet")));
      const styleOf = (node: Node) => (styles(node) ? node : styles(node.parentNode) ? node.parentNode! : undefined);
      // (A style's text as last seen: a plugin writing its style's text again as it was (Silverware Table's hidden
      // header tags, as its tables change) is no change of the look)
      const texts = new WeakMap<Node, string>();
      for (const style of doc.head?.querySelectorAll("style") ?? []) texts.set(style, style.textContent ?? "");
      const changed = (record: MutationRecord) => {
        if (record.type === "attributes") return true;
        const added = [...record.addedNodes].filter(styles);
        for (const style of added) texts.set(style, style.textContent ?? "");
        if (added.length || [...record.removedNodes].some(styles)) return true;
        const style = styleOf(record.target);
        if (!style || style.textContent === texts.get(style)) return false;
        texts.set(style, style.textContent ?? "");
        return true;
      };
      const observer = new win.MutationObserver((records) => {
        // (Each record looked at: the texts kept for every style it touched)
        if (records.map(changed).includes(true)) tell();
      });
      // (Not the root's style: other plugins keep variables of theirs there, a bar's room as it docks; the text's size
      // they set is told by a resize or read anew as asked, its fingerprint)
      observer.observe(doc.documentElement, { attributes: true, attributeFilter: [...THEME_ATTRIBUTES] });
      if (doc.head) observer.observe(doc.head, { childList: true, subtree: true, characterData: true });
      // (A rule of the window's width may draw the text otherwise: told where its look differs)
      const textNow = () => {
        const element = content();
        const style = element ? win.getComputedStyle(element) : undefined;
        return TEXT.map((name) => style?.getPropertyValue(name) ?? "").join("|");
      };
      let last = textNow();
      onResize(doc, () => {
        const now = textNow();
        if (now !== last) {
          last = now;
          tell();
        }
      });
    },
  };
}
