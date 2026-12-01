// What Silverware Editor (docs/silverware-editor.md) and the plugins editing markdown in a field of their own agree on: a
// `TextEditor` (the text, the selection, a range replaced, read-only, focus, where the selection is on screen), made by
// Silverware Editor's API as the init page hands it over (`silverware.editor.api`), or, without it, by the stand-in
// here: the same editor drawn as a `<textarea>`. A plugin writes against `TextEditor` alone and works the same either
// way; no plugin needs Silverware Editor. What draws the editor (CodeMirror) is never seen through it. An editor that
// Silverware Toolbar may act on is an `EditingSurface`, found by `surfaceOf` (the stand-in's none).
import { keyMatches } from "./keys.ts";

/** The version of the editor's API this file is written for: another is taken as none (updated apart) */
export const EDITOR_VERSION = 1;

/** A selection: from, to (the same: a caret), which way it was made */
export type TextSelection = { readonly from: number; readonly to: number; readonly backward?: boolean };

/**
 * Keys of the editor's user's own, by CodeMirror's names (`Mod-Enter`, `Escape`, `Shift-Tab`; Mod: Ctrl, Cmd on a Mac),
 * each run before the editor's own: true where it took the key
 */
export type EditorKeys = Readonly<Record<string, () => boolean>>;

/**
 * An embed drawn in an editor in place of its markdown, by its user's plugin (or the plugin drawing files that it
 * hands it over from): into an element the editor gives it, in the editor's own root (a shadow root: the page's rules
 * of the classes and data attributes drawn, by their prefix, are put in there for it. The prefix is the name's first
 * word and dash, `swa-` of `swa-frame` and of `swa-pdf-preview` alike, so every plugin's rules under it come along; a
 * plugin marking what is drawn there (Silverware Layout's `data-swl-width`) has its own rules put in by the same)
 */
export type EditorEmbed = {
  // Which drawing it is: the same key, the drawing kept as the text around it changes
  readonly key: string;
  // Drawn into the container (synchronously or later); what it started ends with the signal (the caret come into its
  // markdown, the editor gone). `edit`, where the editor gives it: its markdown replaced in the editor's text
  draw(container: HTMLElement, signal: AbortSignal, edit?: EmbedEdit): void;
  // Whether it takes its own presses (a menu, a click's action): the editor leaves them to it, an Alt+press the
  // editor's (the caret put there, its markdown shown); else every press is the editor's
  readonly interactive?: boolean;
};

/**
 * What a plugin draws in another's editor field, as the page draws it (Silverware Assets' files): an embed in place of
 * its markdown (`![[photo.png|Alt|200]]`, `![Alt](photo.png)`), something before a link's text and after it
 * (`[[report.pdf]]`, `[the report](report.pdf)`: a file's icon before, its menu's arrow after); each none for markdown
 * it does not draw, which the editor shows as it does without it. Its drawing's `edit` replaces the whole markdown it
 * was given (a link's drawing: the link's)
 */
export type FieldDrawing = {
  readonly embed?: (markdown: string) => EditorEmbed | undefined;
  readonly linkIcon?: (markdown: string) => EditorEmbed | undefined;
  readonly linkAfter?: (markdown: string) => EditorEmbed | undefined;
};

/** How a link pressed in an editor is to be followed: in a new tab (Ctrl, Cmd or the middle button) or in place */
export type LinkOpening = { readonly newTab: boolean };

/** What an embed drawn in an editor may do to its own markdown there */
export type EmbedEdit = {
  // Its markdown replaced by `markdown` (none: taken out) in the editor's text, one edit (undone as any); false where it
  // is not found there as it was drawn (the text changed meanwhile)
  replace(markdown: string): boolean;
};

export type EditorOptions = {
  readonly text: string;
  // Classes of the editor's element (the plugin's look of it)
  readonly className?: string;
  // What a screen reader names it
  readonly label?: string;
  readonly placeholder?: string;
  readonly readOnly?: boolean;
  // Where the caret is, or a selection (none: at the text's end)
  readonly selection?: number | TextSelection;
  readonly keys?: EditorKeys;
  // The keys it does not take go on to its user's elements, which keep them from the page's editor themselves (a panel
  // stopping keys at its own element, its Esc closing it); none: kept at the editor (the page's editor takes none)
  readonly passKeys?: boolean;
  readonly spellcheck?: boolean;
  // What a plugin draws in it as the page draws it (an embed, a link's icon), its markdown where the caret is (none:
  // its markdown, as an editor without a preview shows it)
  readonly drawing?: FieldDrawing;
  // A link pressed (its markdown, `[[Page]]`, `[[photo.png|Photo]]`, `[text](url)`): followed by the editor's user, as
  // the page follows one; an Alt+press puts the caret in it, its markdown shown. None: a press puts the caret there
  readonly openLink?: (markdown: string, how: LinkOpening) => void;
  // How what it draws as rendered looks where its user knows the page's look (a task's box, a hashtag): as the page's
  // own rendering (none, or a part none: the editor's own look)
  readonly look?: EditorLook;
  // Told of each change of the text, of the focus come and gone
  readonly onChange?: (text: string) => void;
  readonly onFocus?: () => void;
  readonly onBlur?: () => void;
};

/** CSS properties by their names (`border-top-width`), their values as computed */
export type LookProperties = Readonly<Record<string, string>>;

/**
 * The page's look of what an editor draws as rendered, read of the page's own rendering (the properties computed): a
 * task's box, checked too, a checked box's mark (its `::after`, where the page draws one of its own), a hashtag, a
 * table's header cells and its other cells (their text, room, ground and lines; the card round it the editor's own, by
 * the theme's variables). Where a
 * list's marks and text stand and a done task's text are the editor's own rules, as the page draws them in its editor
 * (its rendering strikes no done task through, nor hangs a task's text as its editor does). What the page's editor draws
 * of its own (its rendering differs: shared/silverbullet/editorsample.ts): headings (a line's size, weight, spaces, its
 * text's colour), a strong text, inline code, a code block's line (its font, ground, inset), a rule's line
 */
export type EditorLook = {
  readonly checkbox?: LookProperties;
  readonly checkboxChecked?: LookProperties;
  readonly checkedMark?: LookProperties;
  readonly hashtag?: LookProperties;
  readonly tableHead?: LookProperties;
  readonly tableCell?: LookProperties;
  readonly heading1?: LookProperties;
  readonly heading2?: LookProperties;
  readonly heading3?: LookProperties;
  readonly strong?: LookProperties;
  readonly inlineCode?: LookProperties;
  readonly codeBlock?: LookProperties;
  readonly rule?: LookProperties;
};

/** What Silverware Toolbar acts on: an editor's text and selection, where the selection is, its element */
export type EditingSurface = {
  // The element the editor is drawn in (what is focused, what a press in it is in)
  readonly element: HTMLElement;
  getText(): string;
  getSelection(): TextSelection;
  setSelection(from: number, to?: number, backward?: boolean): void;
  replaceRange(from: number, to: number, text: string): void;
  // Where the selection is on screen (none: not drawn)
  selectionRect(): DOMRect | undefined;
  focus(): void;
  // Optional: whether it takes no edit now (none said: it takes them)
  readonly readOnly?: boolean;
};

export type TextEditor = EditingSurface & {
  // Whether it shows the markdown as the page shows it (its marks hidden, a task's box): its user draws it in the look
  // of the rendering around it, not as source (the stand-in's none: a `<textarea>` shows the source)
  readonly preview: boolean;
  setText(text: string): void;
  readOnly: boolean;
  // What it shows while it is empty
  setPlaceholder(text: string): void;
  hasFocus(): boolean;
  // Optional: an Alt+press in it, handed over by a user that took it before the editor could (where its host would take
  // it first): done as the editor does one, an embed's markdown shown (the caret at its start), else the caret put where
  // it was; whether it was its
  readonly altPress?: (event: MouseEvent) => boolean;
  // Taken out of its element's listeners and the editor's own; its element left to its user to take away
  destroy(): void;
};

/** What a plugin makes editors with */
export type Editors = {
  readonly version: number;
  create(doc: Document, options: EditorOptions): TextEditor;
  // The editing surface a node is in (an editor focused, for Silverware Toolbar), none where it is in none
  surfaceOf(node: Node): EditingSurface | undefined;
  // A code's text highlighted in its language (a code block's info, `csharp`), as the editor highlights a code block:
  // its parts in order, none where the language is not known. Optional: an editor that highlights none has none
  highlightCode?(code: string, language: string): Promise<readonly CodePart[] | undefined>;
};

/** A part of a code's text as it is highlighted: its text, the look it is drawn in (CSS properties; none: the text's own) */
export type CodePart = { readonly text: string; readonly look?: LookProperties };

/**
 * Marks an element that acts on an editor from outside it (Silverware Toolbar's bar, its popup, its panel): the focus
 * going there (the popup's search) is not the editor left, its `onBlur` told only once the focus is out of both
 */
export const COMPANION_ATTRIBUTE = "data-silverware-editor-companion";

/** Whether a node is in an element acting on an editor (`COMPANION_ATTRIBUTE`) */
export function inCompanion(node: EventTarget | null): boolean {
  const element = node instanceof Element ? node : node instanceof Node ? node.parentElement : null;
  return !!element?.closest(`[${COMPANION_ATTRIBUTE}]`);
}

/**
 * An editor's blur told to its user as the editor is left: at once, or, the focus gone to a companion, once it goes
 * from there elsewhere (not back into the editor: then nothing), or to nothing. What the editor's own blur listener
 * calls with its event; `inside` says whether a node is the editor's; `keeps` whether the focus at a node is no editor
 * left (a companion; Silverware Editor's, by Silverware Core's surfaces: its host's command palette too)
 */
export function companionBlur(doc: Document, inside: (node: EventTarget | null) => boolean, told: () => void, signal: AbortSignal, keeps: (node: EventTarget | null) => boolean = inCompanion): (event: FocusEvent) => void {
  let waiting: AbortController | undefined;
  return (event) => {
    if (!keeps(event.relatedTarget)) {
      told();
      return;
    }
    if (waiting) return;
    const wait = (waiting = new AbortController());
    const done = (left: boolean) => {
      if (waiting !== wait) return;
      wait.abort();
      clearInterval(look);
      waiting = undefined;
      if (left) told();
    };
    doc.addEventListener("focusin", (focus) => !keeps(focus.target) && done(!inside(focus.target)), { capture: true, signal: wait.signal });
    // Where the focus is, looked at as it leaves an element and a while after: gone to nothing (a press beside the
    // companion; the companion taken away while it had the focus, which tells nothing at all), the editor left
    const check = () => {
      const active = doc.activeElement;
      const at = active && active !== doc.body ? active : null;
      if (at && inside(at)) done(false);
      // (Nothing kept by `keeps` alone: Silverware Core's host's palette closing, before it gives the focus back)
      else if (!keeps(at)) done(true);
    };
    doc.addEventListener("focusout", () => setTimeout(check, 0), { capture: true, signal: wait.signal });
    const look = setInterval(check, COMPANION_LOOK_MS);
    // (The editor destroyed meanwhile: nothing told; the listener goes with the wait)
    signal.addEventListener("abort", () => done(false), { once: true, signal: wait.signal });
  };
}

// While the focus is in a companion, how often where it is is looked at (the companion taken away tells nothing)
export const COMPANION_LOOK_MS = 500;

/**
 * How the page an editor is in behaves, where an editor allows for it: told by the plugin's binding to its host (its
 * SilverBullet's), never assumed here. None said: a page that leaves the editor its keys
 */
export type EditorHost = {
  // The page takes undo and redo at the window, before an editor gets them: the editor takes them there after it
  // (`ownHistory`)
  readonly historyAtWindow?: boolean;
};

/** Silverware Editor's API as handed over, where it is of this version; else the stand-in, a `<textarea>` each, in a page that behaves as `host` says */
export function editorsOf(given: unknown, host: EditorHost = {}): Editors {
  if (given && typeof given === "object") {
    const api = given as Partial<Editors>;
    if (api.version === EDITOR_VERSION && typeof api.create === "function" && typeof api.surfaceOf === "function") return api as Editors;
  }
  return host.historyAtWindow ? STAND_IN_HISTORY_AT_WINDOW : STAND_IN;
}


/**
 * Undo and redo an editor's own, as the window gets them, for a page that takes Ctrl+Z (Ctrl+Y, Ctrl+Shift+Z) at the
 * window before the field (`EditorHost.historyAtWindow`): taken after it, at the window too, and done in the editor by
 * `run`. What takes the listener off given back
 */
export function ownHistory(win: Window, inside: (target: EventTarget | null) => boolean, run: (redo: boolean) => void): () => void {
  const history = (event: KeyboardEvent) => {
    if (!inside(event.target) || !(event.ctrlKey || event.metaKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    const redo = key === "y" || (key === "z" && event.shiftKey);
    if (key !== "z" && !redo) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    run(redo);
  };
  win.addEventListener("keydown", history, true);
  return () => win.removeEventListener("keydown", history, true);
}

/** The stand-in's editor: a `<textarea>`, as tall as its text, its keys and history its own (at the window where the page takes them there) */
export function textareaEditor(doc: Document, options: EditorOptions, host: EditorHost = {}): TextEditor {
  const field = doc.createElement("textarea");
  if (options.className) field.className = options.className;
  if (options.label) field.setAttribute("aria-label", options.label);
  if (options.placeholder) field.placeholder = options.placeholder;
  field.spellcheck = options.spellcheck ?? true;
  field.value = options.text;
  field.readOnly = !!options.readOnly;
  const grow = () => {
    if (!field.isConnected) return;
    field.style.height = "auto";
    field.style.height = `${field.scrollHeight}px`;
  };
  const win = doc.defaultView;
  const stopHistory = win && host.historyAtWindow ? ownHistory(win, (target) => target === field, (redo) => doc.execCommand(redo ? "redo" : "undo")) : () => undefined;
  const control = new AbortController();
  const signal = control.signal;
  field.addEventListener("input", () => {
    grow();
    options.onChange?.(field.value);
  }, { signal });
  field.addEventListener("focus", () => options.onFocus?.(), { signal });
  field.addEventListener("blur", companionBlur(doc, (node) => node === field, () => options.onBlur?.(), signal), { signal });
  field.addEventListener("keydown", (event) => {
    // (The page's editor takes no key typed here, its shortcuts, its own handling of a widget's keys; or its user's
    // elements keep them from it, where they pass on)
    if (!options.passKeys) event.stopPropagation();
    for (const [name, run] of Object.entries(options.keys ?? {})) {
      if (keyMatches(name, event) && run()) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
    }
  }, { signal });
  const within = (offset: number) => Math.max(0, Math.min(field.value.length, offset));
  const editor: TextEditor = {
    element: field,
    preview: false,
    getText: () => field.value,
    setText: (text) => {
      field.value = text;
      grow();
    },
    getSelection: () => ({ from: field.selectionStart, to: field.selectionEnd, backward: field.selectionDirection === "backward" }),
    setSelection: (from, to = from, backward = false) => field.setSelectionRange(within(Math.min(from, to)), within(Math.max(from, to)), backward ? "backward" : "forward"),
    replaceRange: (from, to, text) => {
      field.setRangeText(text, within(from), within(to), "end");
      grow();
      options.onChange?.(field.value);
    },
    get readOnly() {
      return field.readOnly;
    },
    set readOnly(readOnly: boolean) {
      field.readOnly = readOnly;
    },
    setPlaceholder: (text) => void (field.placeholder = text),
    selectionRect: () => undefined,
    focus: () => field.focus(),
    hasFocus: () => doc.activeElement === field,
    destroy: () => {
      control.abort();
      stopHistory();
    },
  };
  const at = options.selection;
  if (at === undefined || typeof at === "number") editor.setSelection(at ?? options.text.length);
  else editor.setSelection(at.from, at.to, at.backward);
  // (As tall as its text once it is in the page: its user puts it there)
  queueMicrotask(grow);
  return editor;
}

const standIn = (host: EditorHost): Editors => ({
  version: EDITOR_VERSION,
  create: (doc, options) => textareaEditor(doc, options, host),
  surfaceOf: () => undefined,
});
const STAND_IN = standIn({});
const STAND_IN_HISTORY_AT_WINDOW = standIn({ historyAtWindow: true });
