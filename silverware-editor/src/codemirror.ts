// A `TextEditor` (shared/editor.ts) drawn by CodeMirror (docs/silverware-editor.md): markdown, highlighted in the
// theme's colours and shown as SilverBullet shows it (src/livepreview.ts), a list continued on Enter, brackets closed, its own history, `[[links]]` completed from the space's
// pages; the plugin's keys first. Built over the CodeMirror module loaded beside the bundle (src/vendor.ts: its types
// alone here), never shown to the plugin. Its presses and keys its own (the page's editor takes none, the entry
// takes its undo and redo at the window, where SilverBullet holds them back). Drawn in a shadow root of its own: the
// page's rules for SilverBullet's editor (`#sb-main .cm-editor .cm-scroller` and the like) reached ours and stretched
// it by 360 px (2026-11-14); what it inherits (the font, the colours, the theme's variables) still reaches it.
import type { Completion, CompletionContext, CompletionResult } from "@codemirror/autocomplete";
import type { Extension } from "@codemirror/state";
import type { Tag } from "@lezer/highlight";
import type { EditorView as View, KeyBinding } from "@codemirror/view";
import { type CodePart, companionBlur, type EditorOptions, inCompanion, type LookProperties, type TextEditor } from "../../shared/editor.ts";
import { highlights, livePreview, PREVIEW_THEME, wikiLinks } from "./livepreview.ts";
import { listEnter } from "./listenter.ts";
import { lookRules } from "./look.ts";

/** The CodeMirror module beside the bundle (src/vendor.ts) */
export type CodeMirror = typeof import("./vendor.ts");

/** What an editor drawn by CodeMirror is given besides its options */
export type CodeMirrorHost = {
  // The space's pages, for `[[links]]` (none: nothing completed)
  readonly pages?: () => Promise<readonly string[]>;
  // Told of an editor made and taken off (the editing surfaces, registered with Silverware Core)
  readonly made: (editor: TextEditor, view: View) => void;
  readonly gone: (editor: TextEditor) => void;
  // Whether the focus at a node is no editor left (a companion, the host's command palette: Silverware Core's
  // `surfaces.keeps`; none: a companion alone)
  readonly keeps?: (node: EventTarget | null) => boolean;
};

/** The look: the page's font, colours and selection (SilverBullet's CSS variables where it has them), no frame of its own */
function theme(cm: CodeMirror): Extension {
  return cm.EditorView.theme({
    "&": { color: "inherit", backgroundColor: "transparent", fontSize: "inherit", height: "100%" },
    "&.cm-focused": { outline: "none" },
    ".cm-scroller": { fontFamily: "inherit", lineHeight: "inherit", overflow: "visible" },
    ".cm-content": { padding: "0", caretColor: "var(--editor-caret-color, currentColor)" },
    // (The caret drawn by CodeMirror, the browser's hidden: its own black, unseen on a dark theme)
    ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--editor-caret-color, currentColor)" },
    ".cm-line": { padding: "0" },
    "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection": {
      backgroundColor: "var(--editor-selection-background-color, color-mix(in srgb, var(--ui-accent-color, #464cfc) 25%, transparent)) !important",
    },
    ".cm-placeholder": { opacity: "0.5" },
    // (A control of ours: the styling variables every plugin reads, silverware-core.md's Styling; the text's own look,
    // its selection and a task's box, stays the page's)
    ".cm-tooltip": {
      color: "var(--sw-color, var(--root-color))",
      backgroundColor: "var(--sw-background, var(--root-background-color))",
      border: "1px solid color-mix(in srgb, var(--sw-color, var(--root-color)) 20%, transparent)",
    },
    ...PREVIEW_THEME,
  });
}

/** Markdown highlighted as SilverBullet's editor shows it, near enough: headings, emphasis, links, code (a quote's colours its line's, livepreview.ts) */
function highlight(cm: CodeMirror): Extension {
  const t = cm.tags;
  return cm.syntaxHighlighting(
    cm.HighlightStyle.define([
      // (A heading's look on its line, a strong text's on its mark, src/livepreview.ts: the page's look of them written
      // there, src/look.ts, which a span's own would outweigh)
      { tag: t.emphasis, fontStyle: "italic" },
      { tag: t.strikethrough, textDecoration: "line-through" },
      { tag: [t.link, t.url], color: "var(--editor-link-color, var(--link-color, #0969da))" },
      // (Inline code's font and ground on its mark, src/livepreview.ts)
      { tag: [t.processingInstruction, t.meta], color: "color-mix(in srgb, currentColor 50%, transparent)" },
      ...codeTokens(cm).map(({ tag, look }) => ({ tag, ...look })),
    ]),
  );
}

/** A code's tokens' looks, in the theme's colours of code as SilverBullet's editor draws them (a code block's, here and highlighted for others: `highlightCode`) */
function codeTokens(cm: CodeMirror): readonly { readonly tag: Tag | readonly Tag[]; readonly look: LookProperties }[] {
  const t = cm.tags;
  return [
    { tag: t.keyword, look: { "font-weight": "bold" } },
    { tag: [t.atom, t.bool], look: { color: "var(--editor-code-atom-color, inherit)" } },
    { tag: [t.string, t.regexp, t.escape, t.special(t.string)], look: { color: "var(--editor-code-string-color, inherit)" } },
    { tag: t.number, look: { color: "var(--editor-code-number-color, inherit)" } },
    { tag: t.operator, look: { color: "var(--editor-code-operator-color, inherit)" } },
    { tag: t.variableName, look: { color: "var(--editor-code-variable-color, inherit)" } },
    { tag: t.typeName, look: { color: "var(--editor-code-typename-color, inherit)" } },
    { tag: t.comment, look: { color: "var(--editor-code-comment-color, color-mix(in srgb, currentColor 55%, transparent))" } },
  ];
}

/** A code's text highlighted in a language of a code block's (`codeLanguage`), its parts as an editor's code block draws them; none where the language is not known */
export async function highlightCode(cm: CodeMirror, code: string, language: string): Promise<readonly CodePart[] | undefined> {
  const described = cm.codeLanguage(language);
  if (!described) return undefined;
  const support = await described.load();
  const tokens = codeTokens(cm);
  // (Each token's look by its index: a part's classes name the tokens it is)
  const highlighter = cm.tagHighlighter(tokens.map(({ tag }, index) => ({ tag: tag as Tag | Tag[], class: `t${index}` })));
  const parts: CodePart[] = [];
  let at = 0;
  cm.highlightTree(support.language.parser.parse(code), highlighter, (from, to, classes) => {
    if (from > at) parts.push({ text: code.slice(at, from) });
    const look = Object.assign({}, ...classes.split(" ").map((name) => tokens[Number(name.slice(1))]?.look ?? {})) as LookProperties;
    parts.push({ text: code.slice(from, to), look });
    at = to;
  });
  if (at < code.length) parts.push({ text: code.slice(at) });
  return parts;
}

/** `[[links]]` completed from the space's pages: what is typed after `[[` matched anywhere in a page's name */
function pageCompletion(pages: () => Promise<readonly string[]>) {
  return async (context: CompletionContext): Promise<CompletionResult | null> => {
    const typed = context.matchBefore(/\[\[[^\]\n|]*$/);
    if (!typed) return null;
    const names = await pages();
    const options: Completion[] = names.map((name) => ({ label: name, apply: `${name}]]`, type: "text" }));
    return { from: typed.from + 2, options, validFor: /^[^\]\n|]*$/ };
  };
}

/** A `TextEditor` drawn by CodeMirror */
export function codeMirrorEditor(cm: CodeMirror, doc: Document, options: EditorOptions, host: CodeMirrorHost): TextEditor {
  const element = doc.createElement("div");
  element.className = `swe-editor${options.className ? ` ${options.className}` : ""}`;
  const shadow = element.attachShadow({ mode: "open" });
  const box = doc.createElement("div");
  // (As tall as its element where that has a height of its own, a peek's field: a press under the text still the editor's)
  box.style.height = "100%";
  shadow.append(box);
  // (The page's look of a task's box and a hashtag, where its user gave it)
  const look = options.look ? lookRules(doc, options.look) : "";
  if (look) shadow.append(Object.assign(doc.createElement("style"), { textContent: look }));
  const control = new AbortController();
  // (Left where the focus goes out of it and of what keeps it focused: Silverware Toolbar's popup is not, nor the host's
  // command palette)
  const blurred = companionBlur(doc, (node) => node instanceof Node && (element.contains(node) || shadow.contains(node)), () => options.onBlur?.(), control.signal, host.keeps);
  const readOnly = new cm.Compartment();
  const shownEmpty = new cm.Compartment();
  // The plugin's keys first, then a list continued on Enter, the history, the rest of the usual keys (Ctrl+/ toggling a
  // comment left out: no markdown of its own to toggle)
  // (A key its run did not take goes on, as in the stand-in: CodeMirror prevents a key's default where run takes it)
  const own: KeyBinding[] = Object.entries(options.keys ?? {}).map(([key, run]) => ({ key, run: () => run() }));
  // (Esc taken only where it closes completions shown: else it goes on to the plugin, a panel closed by it; CodeMirror's
  // own bindings of it take it also where nothing is shown, completions pending or a caret's selection already simple;
  // the completion's own keymap, which autocompletion adds itself, is left out of it for these)
  const noEscape = (binding: KeyBinding) => binding.key !== "Escape";
  const escape: KeyBinding = { key: "Escape", run: (view) => cm.completionStatus(view.state) === "active" && cm.closeCompletion(view) };
  const usual = cm.defaultKeymap.filter((binding) => binding.key !== "Mod-/" && binding.key !== "Alt-A" && noEscape(binding));
  // (The caret a press beside what is drawn put: what is drawn there kept so until it moves, `keepsDrawn`)
  const keptAt = options.keepsDrawn && (options.selection === undefined || typeof options.selection === "number") ? Math.max(0, Math.min(options.text.length, options.selection ?? options.text.length)) : undefined;
  const extensions: Extension[] = [
    // (Esc closing the completion shown before the plugin's Esc: a grid's cell left with `[[Pro` typed, else)
    cm.Prec.highest(cm.keymap.of([escape, ...own])),
    cm.history(),
    cm.drawSelection(),
    // (GitHub's markdown, its tasks and strikethrough, as SilverBullet reads them; wiki links read too, for the preview)
    // (Its keys ours below, Enter as listenter.ts has it: its own keymap, of a higher precedence, left out)
    // (A fenced code block highlighted in its language, by the names SilverBullet's editor knows, src/vendor.ts)
    cm.markdown({ base: cm.markdownLanguage, codeLanguages: cm.codeLanguage, extensions: [wikiLinks, highlights], addKeymap: false }),
    livePreview(cm, options.drawing, options.openLink, keptAt),
    cm.closeBrackets(),
    // (Enter continuing a list as SilverBullet's page does: no blank line put in a loose list, listenter.ts)
    cm.keymap.of([...cm.closeBracketsKeymap, { key: "Enter", run: listEnter(cm) }, ...cm.markdownKeymap.filter((binding) => binding.key !== "Enter"), ...cm.historyKeymap, ...cm.completionKeymap.filter(noEscape), cm.indentWithTab, ...usual]),
    cm.EditorView.lineWrapping,
    theme(cm),
    highlight(cm),
    readOnly.of([cm.EditorState.readOnly.of(!!options.readOnly), cm.EditorView.editable.of(!options.readOnly)]),
    cm.EditorView.contentAttributes.of({ spellcheck: String(options.spellcheck ?? true), ...(options.label ? { "aria-label": options.label } : {}) }),
    cm.EditorView.updateListener.of((update) => {
      if (update.docChanged) options.onChange?.(update.state.doc.toString());
    }),
    cm.EditorView.domEventHandlers({
      focus: () => void options.onFocus?.(),
      blur: (event) => void blurred(event),
    }),
    shownEmpty.of(options.placeholder ? [cm.placeholder(options.placeholder)] : []),
    ...(host.pages ? [cm.autocompletion({ override: [pageCompletion(host.pages)], icons: false, defaultKeymap: false })] : []),
  ];
  const length = options.text.length;
  const at = options.selection;
  const within = (offset: number, of = view?.state.doc.length ?? length) => Math.max(0, Math.min(of, offset));
  const selection =
    at === undefined || typeof at === "number"
      ? cm.EditorSelection.cursor(within(at ?? length, length))
      : at.backward
        ? cm.EditorSelection.range(within(at.to, length), within(at.from, length))
        : cm.EditorSelection.range(within(at.from, length), within(at.to, length));
  let view: View | undefined;
  view = new cm.EditorView({ parent: box, root: shadow, state: cm.EditorState.create({ doc: options.text, selection, extensions }) });
  const shown = view;
  // (The page's editor takes no press or key of ours: its shortcuts, its cursor put in the widget, its markdown shown.
  // Keys it does not take go on to its user's elements where they say they keep them themselves, `passKeys`)
  for (const type of ["mousedown", "pointerdown", "click"]) element.addEventListener(type, (event) => event.stopPropagation(), { signal: control.signal });
  // On Android CodeMirror takes what is typed through an EditContext (Chromium's): a press moving the focus out of the
  // shadow root leaves that context the keyboard's target, what is typed then going into this editor though another
  // field has the focus and the caret, or nowhere once the editor is gone; a blur of the content ends it, a press then
  // moving the focus as ever (2026-12-07). So a press outside the editor with the focus in it blurs it first, at the
  // window as the press has gone through the page (before its default moves the focus): not one held back on the way,
  // which keeps the focus where it is (a button keeping it in the field: a peek's "Load the content as it is now"), nor
  // one where what is pressed keeps the editor focused (a companion: Silverware Toolbar's bar)
  const content = shown.contentDOM;
  doc.defaultView?.addEventListener(
    "mousedown",
    (event) => {
      if (event.defaultPrevented || !("editContext" in content && content.editContext) || !shown.hasFocus) return;
      const path = event.composedPath();
      if (path.includes(element) || (host.keeps ?? inCompanion)(path[0] ?? null)) return;
      content.blur();
    },
    { signal: control.signal },
  );
  element.addEventListener("keydown", (event) => !(options.passKeys && !event.defaultPrevented) && event.stopPropagation(), { signal: control.signal });
  const editor: TextEditor = {
    element,
    preview: true,
    getText: () => shown.state.doc.toString(),
    // (Not in the history: undone, the text a plugin put in (a peek's item read) went back to the empty one before)
    setText: (text) => shown.dispatch({ changes: { from: 0, to: shown.state.doc.length, insert: text }, annotations: cm.Transaction.addToHistory.of(false) }),
    getSelection: () => {
      const main = shown.state.selection.main;
      return { from: main.from, to: main.to, backward: main.head < main.anchor };
    },
    setSelection: (from, to = from, backward = false) => {
      const [start, end] = [within(Math.min(from, to)), within(Math.max(from, to))];
      shown.dispatch({ selection: backward ? cm.EditorSelection.range(end, start) : cm.EditorSelection.range(start, end), scrollIntoView: true });
    },
    replaceRange: (from, to, text) => shown.dispatch({ changes: { from: within(from), to: within(to), insert: text } }),
    get readOnly() {
      return shown.state.readOnly;
    },
    set readOnly(value: boolean) {
      shown.dispatch({ effects: readOnly.reconfigure([cm.EditorState.readOnly.of(value), cm.EditorView.editable.of(!value)]) });
    },
    setPlaceholder: (text) => shown.dispatch({ effects: shownEmpty.reconfigure(text ? [cm.placeholder(text)] : []) }),
    selectionRect: () => {
      const main = shown.state.selection.main;
      const start = shown.coordsAtPos(main.from);
      const end = shown.coordsAtPos(main.to, -1) ?? start;
      if (!start || !end) return undefined;
      const left = Math.min(start.left, end.left);
      const top = Math.min(start.top, end.top);
      return new DOMRect(left, top, Math.max(start.right, end.right) - left, Math.max(start.bottom, end.bottom) - top);
    },
    focus: () => shown.focus(),
    hasFocus: () => shown.hasFocus,
    altPress: (event) => {
      // (Its real target, in the editor's shadow root: the event's own is the root's host where it was taken)
      const target = event.composedPath()[0];
      if (!(target instanceof Node) || !shown.contentDOM.contains(target)) return false;
      try {
        const embed = target instanceof Element ? target.closest(".swe-embed") : target.parentElement?.closest(".swe-embed");
        const at = embed ? shown.posAtDOM(embed) : shown.posAtCoords({ x: event.clientX, y: event.clientY });
        if (at !== null) shown.dispatch({ selection: { anchor: at } });
        shown.focus();
      } catch {
        // (Gone from the editor meanwhile)
      }
      return true;
    },
    destroy: () => {
      control.abort();
      host.gone(editor);
      shown.destroy();
    },
  };
  host.made(editor, shown);
  return editor;
}
