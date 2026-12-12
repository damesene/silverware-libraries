// A host's mode showing the page's markdown as written (SilverBullet's "Editor: Toggle Markdown Syntax Rendering"),
// followed for a plugin: while it is on, the root marked as the plugin's settings say (its style page hides what it
// draws or decorates there, SilverBullet drawing an embed's and a custom syntax's widget in that mode still), and,
// where the plugin asks, a plain click in the text placing the cursor alone. Whether the mode is on is Silverware
// Core's (`page.syntaxMode`, one watcher of the document per window, its binding asking the host as it draws its
// widgets anew and as a press in the text comes); the plugin's settings are read again as it changes. The host's
// elements are given (`page`): this file names none.
//
// A click held back: the host follows a link, a hashtag, any `page:click` on its `click` in the editor (SilverBullet's
// `client/codemirror/editor_state.ts`, read in its main of 2026-12-08), on all of a wiki link's text, `![[` too, which
// left no way to put the cursor before an embed. Its click is held back as it comes (the cursor is placed by the press
// before it, the editor's); Ctrl or Cmd held, it follows as before; a click in a widget (a query's buttons) is the widget's.

/** The host's elements, as its own part of a plugin names them */
export type SyntaxModePage = {
  // The editor's text, and what in it is no text of the page (a widget)
  readonly text: string;
  readonly notText: string;
};

/** Whether the host shows the markdown as written, told now and at each change (Silverware Core's `page.syntaxMode`) */
export type SyntaxModeSource = { subscribe(listener: (on: boolean) => void): () => void };

export type SyntaxModeOptions<S> = {
  readonly page: SyntaxModePage;
  readonly mode: SyntaxModeSource;
  // The plugin's settings, as configured
  readonly read: () => Promise<S> | S;
  readonly same: (a: S, b: S) => boolean;
  // The root's attributes while the mode is on, each set where it is true
  readonly marks: (settings: S) => Readonly<Record<string, boolean>>;
  // Whether a plain click in the text places the cursor alone while the mode is on (none: the host's as ever)
  readonly placesCursor?: (settings: S) => boolean;
  // Before any read: the defaults
  readonly initial: S;
};

export type SyntaxModeWatcher<S> = {
  readonly stop: () => void;
  // The settings read again (the plugin started again as Space Lua loads: its configuration may have changed)
  readonly readAgain: () => void;
  // The settings just saved: shown at once, held until the configuration read gives them (a while at most)
  readonly settingsChanged: (settings: S) => void;
};

const SAVED_HELD_MS = 10_000;

/** The host's markdown shown as written followed from now on, as the plugin's settings say (read as the mode changes and as asked again; told when they change) */
export function watchSyntaxMode<S>(doc: Document, options: SyntaxModeOptions<S>): SyntaxModeWatcher<S> {
  const { page } = options;
  // Whether the host shows the markdown as written now, and the settings, as last read (again with each change of the
  // mode: the configuration read as the plugin starts again after a save may be the one before it)
  let on = false;
  let settings = options.initial;
  // The settings just saved, held until the configuration read gives them (SilverBullet loads it again a moment after
  // a save: read before, it is the one before), a while at most
  let saved: { readonly settings: S; readonly until: number } | undefined;
  // Every attribute this plugin may set, to take off what no longer holds
  const names = Object.keys(options.marks(options.initial));
  const mark = () => {
    const wanted = options.marks(settings);
    for (const name of new Set([...names, ...Object.keys(wanted)])) {
      const set = on && wanted[name] === true;
      if (doc.documentElement.hasAttribute(name) !== set) doc.documentElement.toggleAttribute(name, set);
    }
  };
  // (Reads in turn: the last one's settings count)
  let reads = 0;
  const readSettings = async () => {
    const turn = ++reads;
    const [given] = await Promise.allSettled([options.read()]);
    if (turn !== reads) return;
    if (given.status === "fulfilled") {
      if (saved && (options.same(given.value, saved.settings) || Date.now() > saved.until)) saved = undefined;
      settings = saved ? saved.settings : given.value;
    }
    mark();
  };
  const stopMode = options.mode.subscribe((now) => {
    on = now;
    mark();
    void readSettings();
  });
  const targetOf = (event: Event) => (event.target instanceof Element ? event.target : (event.target as Node | null)?.parentElement);
  // A plain click in the text while the markdown is shown as written: the cursor's alone
  const click = (event: MouseEvent) => {
    if (!on || !options.placesCursor?.(settings) || event.button !== 0 || event.ctrlKey || event.metaKey) return;
    const target = targetOf(event);
    if (!target?.closest(page.text) || target.closest(page.notText)) return;
    event.stopPropagation();
  };
  if (options.placesCursor) doc.addEventListener("click", click, true);
  return {
    stop: () => {
      stopMode();
      doc.removeEventListener("click", click, true);
    },
    readAgain: () => void readSettings(),
    settingsChanged: (given) => {
      settings = given;
      saved = { settings: given, until: Date.now() + SAVED_HELD_MS };
      mark();
    },
  };
}
