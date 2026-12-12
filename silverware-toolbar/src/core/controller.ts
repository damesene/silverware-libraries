// The core: follows the selection in the page's text (core/selection.ts),
// shows the toolbar by it (core/bar.tsx: the favourite actions) and the popup
// of every action under the toolbar (core/popup.tsx: the toolbar's …, the
// command and its key, which SilverBullet handles), and writes what an action
// changes: the page's text and selection read again for it (the context:
// core/context.ts), its change written as one edit (one undo step) unless the
// page changed meanwhile, the selection set after it (core/cursor.ts). The
// command without a selection shows the toolbar at the caret, its popup open:
// its buttons show the formats around the caret; it goes as the caret moves
// or text is typed. The modules (modules.ts) give the actions; the core knows
// none of them. The popup ends with the core's own item, the settings dialog.
// While another plugin shows something over the whole window (a table or a
// database in full screen: shared/overwindow.ts), no toolbar, popup or panel
// shows, docked or not, and the page is not read for one; once it ends, a
// toolbar shown always or while writing shows again (one by a selection, as
// the next selection is made). Where Silverware Core's surface focused is a
// field (Silverware Editor's editor in a grid's cell or a database's peek,
// registered with the core), the toolbar reads and writes it in place of the page.
import type { EditingSurface } from "../../../shared/editor.ts";
import { composing, keyMatches } from "../../../shared/keys.ts";
import { type Icons, iconsOf } from "../../../shared/icons.tsx";
import { overWindowOf, roomKeptOverWindow } from "../../../shared/overwindow.ts";
import { readShortcut, type Settings } from "../config.ts";
import type { Own, ToolbarHost } from "../host.ts";
import { pageDom } from "./page.ts";
import { overlays, page, surfaces } from "silverware-core";
import { ICONS } from "../icons.ts";
import { type Action, type ActionEditor, type Change, type Context, NO_ARGS, withArgs } from "./action.ts";
import { Bar, type Dock, type Shown } from "./bar.tsx";
import { contextOf } from "./context.ts";
import { Docking } from "./dock.ts";
import { isActionItem, isSeparator, type Look, orderedByPins, OWN_ICON, type Pin, type SlotRef, slotItemOf, slotOf } from "./favorites.ts";
import type { ItemKind } from "./items.ts";
import { hideKeyboard } from "./keyboard.ts";
import { switchToolbarAction } from "./switch.ts";
import { docks, type Input, inputOf, type Toolbar, toolbarFor, useToolbarFor } from "./toolbars.ts";
import { marked } from "./cursor.ts";
import type { Box } from "./place.ts";
import { Panel } from "./panel.tsx";
import { Popup } from "./popup.tsx";
import { SelectionWatcher } from "./selection.ts";
import { errorText } from "../../../shared/errors.ts";

type State = { readonly active: boolean; readonly enabled: boolean };

/** What the toolbar reads and writes: the page's editor (the core's host's), or an editing surface */
type Target = {
  getSelection(): { readonly from: number; readonly to: number } | Promise<{ readonly from: number; readonly to: number }>;
  getText(): string | Promise<string>;
  setSelection(from: number, to: number): unknown;
  replaceRange(from: number, to: number, text: string): unknown;
  focus?(): unknown;
};

// After a read of the modules' actions failed, how long before it is tried again
const RETRY_MS = 5000;

/**
 * The core's own action: the popup of every action (… in the toolbar), an item
 * of the favourites as any other; favourites without it anywhere get it pinned
 * at the toolbar's end. Not in the popup itself
 */
export const MORE_ACTION: Action = {
  id: "actions.more",
  label: "Every action",
  icon: ICONS.more,
  group: "Silverware Toolbar",
  keywords: ["search", "all", "more", "popup"],
};

/** The core's own action, the popup's icon by its search (found by it too; a favourite too): the settings dialog */
export const SETTINGS_ACTION: Action = {
  id: "actions.settings",
  label: "Silverware Toolbar settings…",
  icon: ICONS.settings,
  group: "Silverware Toolbar",
  keywords: ["preferences", "favorites", "options", "key"],
  // In the popup's head as an icon; its search finds it
  listed: false,
};

// On the root while a toolbar runs (the style page hides the host's own toolbar by a selection then)
const RUNNING_ATTRIBUTE = "data-swb-running";

export class Controller {
  private readonly watcher: SelectionWatcher;
  private readonly bar: Bar;
  private readonly popup: Popup;
  // An action's own panel (the emoji picker)
  private readonly panel: Panel;
  // The selection (or the caret) the toolbar is shown by
  private range: Range | undefined;
  // Shown at the caret (the command without a selection): it goes as the caret moves or text is typed
  private atCaret = false;
  // The toolbar's reads of the selection in turn: a later one wins over one not answered yet (an action's or the popup's always go on)
  private shows = 0;
  // Stopped (a newer controller started): a read answered after it shows nothing
  private stopped = false;
  // The context the toolbar or its popup was last shown for: the state of a list's choices it opens, and what a
  // selection made while the popup or a panel is open is compared with
  private context: Context | undefined;
  // The field that context was read in (none: the page's editor)
  private contextField: EditingSurface | undefined;
  // SilverBullet's keyboard bar put in or taken out (it renders it as the keyboard comes and goes, after the events
  // that tell those): the docked toolbar placed again where its line moved, looked at once a frame at most; watched
  // only while docked
  // Where the docked toolbar goes, and what moves it (SilverBullet's editor, the keyboard)
  private readonly docking: Docking;
  // The modules' actions to read anew as the toolbar next shows: after each load of Space Lua (its scripts define
  // commands after the toolbar starts, `reloaded`), or after a read that failed, not before `retryAt`
  private stale = true;
  private retryAt = 0;
  // Watching for something shown over the whole window (shared/overwindow.ts), while started
  private stopWatchingWindow: (() => void) | undefined;
  // Watching the host's panels over the page (Silverware Core's `page.panels`: SilverBullet's space tree on a phone), while started
  private stopWatchingPanels: (() => void) | undefined;
  // The page's scrolls and the window's resizes followed (Silverware Core's one listener of each)
  private stopScroll: (() => void) | undefined;
  private stopResize: (() => void) | undefined;
  private stopWatchingPages: (() => void) | undefined;
  // The key of every action (the command's, which the page's editor runs): taken here in a surface, which keeps keys from it
  private shortcut: string | undefined;

  constructor(
    readonly doc: Document,
    // Silverware Core's host: the page's editor, the user, the host's commands
    private readonly host: ToolbarHost,
    // What the init page hands over of its own, anew when SilverBullet loads its configuration again (the settings the same)
    public own: Own,
    // (Its toolbars changed by a switch, the rest as read)
    public settings: Settings,
    // The actions offered, asked for each time they show (definitions made later count)
    private readonly actions: () => readonly Action[],
    // The kinds of favourites the modules give (core/items.ts)
    private readonly kinds: () => readonly ItemKind[],
    // The modules' actions read anew (a popup open lists them once read)
    private readonly refresh: () => Promise<void>,
    // The settings dialog opened (none: not offered)
    private readonly openSettings?: () => void,
    // The toolbars after a switch, to be kept (written to the configuration; none: the switch for this visit)
    private readonly switched?: (toolbars: readonly Toolbar[]) => void,
    // What draws the favourites' own icons (Silverware Icons, or its stand-in: shared/icons.tsx)
    private readonly icons: Icons = iconsOf(undefined),
  ) {
    this.watcher = new SelectionWatcher(
      doc,
      (range) => void this.selected(range),
      (node) => surfaces.keeps(node),
      (range) => void this.caretMoved(range),
      (node) => this.surfaceAt(node),
    );
    this.bar = new Bar(doc, {
      run: (action) => void this.run(action),
      state: (action) => (this.context ? this.state(action, this.context) : { active: false, enabled: false }),
      choices: (action) => (this.popup.isOpen ? this.popup.close() : void this.showActions(action)),
      ownIcon: (value) => this.icons.markup(value, OWN_ICON),
    });
    this.popup = new Popup(doc);
    this.panel = new Panel(doc);
    this.docking = new Docking(doc, () => (this.bar.shown ? this.bar.dockedAt : undefined), this.onScroll, () => overlays.overWindow.peek() && roomKeptOverWindow(doc));
  }

  start(): void {
    const win = this.doc.defaultView!;
    this.watcher.start();
    void readShortcut(this.host.platform.settings).then((key) => (this.shortcut = key));
    win.addEventListener("keydown", this.onKey, true);
    win.addEventListener("mousedown", this.onPress, true);
    // (Started again without a stop: followed once, as a listener added twice was)
    this.stopScroll?.();
    this.stopResize?.();
    this.stopScroll = page.onScroll(this.doc, this.onScroll);
    this.stopResize = page.onResize(this.doc, this.onScroll);
    // (In capture: the focus in a widget of the page, a grid's cell, is kept from bubbling past it, Silverware Core's
    // binding keeping it from SilverBullet: silverware-core/src/host/silverbullet/focuskept.ts)
    this.doc.addEventListener("focusin", this.onFocus, true);
    this.doc.addEventListener("focusout", this.onBlur, true);
    this.docking.start();
    // (Something shown over the window, Silverware Core's signal: told as it changes, not as the subscription starts)
    let overWindow = overlays.overWindow.peek();
    this.stopWatchingWindow = overlays.overWindow.subscribe((shown) => {
      if (shown === overWindow) return;
      overWindow = shown;
      this.windowChanged(shown);
    });
    // (A panel of the host's over the page, Silverware Core's `page.panels`, stands it back as what shows over the
    // window does: told as that changes, not on every move in the panel, a transition of its items' hover among them,
    // nor as the subscription starts: nothing has moved then)
    let panelOver = page.panels.overPage();
    let panelsSeen = false;
    this.stopWatchingPanels = page.panels.changed.subscribe(() => {
      if (!panelsSeen) {
        panelsSeen = true;
        return;
      }
      const over = page.panels.overPage();
      if (over === panelOver) return;
      panelOver = over;
      this.windowChanged(over || overlays.overWindow.peek());
    });
    // Another page opened (a link followed, history back): the popup and an action's panel, open for the page left,
    // closed with nothing given back (no selection of that page to restore in this one); the same page told again
    // (loaded anew) leaves them
    // (The name read as it starts, unless a page opened meanwhile told it first)
    let shownPage: string | undefined;
    void Promise.resolve(this.host.platform.editor.documentName()).then(
      (name) => void (shownPage ??= name),
      () => undefined,
    );
    this.stopWatchingPages = this.host.platform.editor.onOpened?.((name) => {
      const before = shownPage;
      shownPage = name;
      if (name === before) return;
      this.popup.close(true);
      this.panel.close(true);
    });
    // Running: the style page hides the host's own toolbar by a selection meanwhile (one toolbar there, this one)
    this.doc.documentElement.setAttribute(RUNNING_ATTRIBUTE, "");
    // Shown always: from the start
    void this.showStaying();
  }

  stop(): void {
    this.stopped = true;
    const win = this.doc.defaultView!;
    this.watcher.stop();
    win.removeEventListener("keydown", this.onKey, true);
    win.removeEventListener("mousedown", this.onPress, true);
    this.stopScroll?.();
    this.stopResize?.();
    this.stopScroll = this.stopResize = undefined;
    this.doc.removeEventListener("focusin", this.onFocus, true);
    this.doc.removeEventListener("focusout", this.onBlur, true);
    this.docking.stop();
    this.stopWatchingWindow?.();
    this.stopWatchingWindow = undefined;
    this.stopWatchingPanels?.();
    this.stopWatchingPanels = undefined;
    this.stopWatchingPages?.();
    this.stopWatchingPages = undefined;
    this.doc.documentElement.removeAttribute(RUNNING_ATTRIBUTE);
    this.bar.remove();
    this.popup.remove();
    this.panel.remove();
  }

  /** Space Lua loaded again (the init page's init with the same settings): the modules' actions read anew as the toolbar next shows */
  reloaded(): void {
    this.stale = true;
  }

  /** The popup of every action under the toolbar (the toolbar's …, the command): by the selection, else the toolbar at the caret; `choices`: open at that action's */
  async showActions(choices?: Action): Promise<void> {
    // The popup in a panel's place (the toolbar's … or a list's button while it is open): the panel done
    this.panel.close(true);
    // (Not over what another plugin shows over the whole window)
    if (this.standsBack()) return;
    // (Also where no toolbar shows: no selection, no caret)
    this.refreshIfStale();
    const context = await this.read();
    // (Shown over the window while it was read: nothing)
    if (!context || this.stopped || this.standsBack()) return;
    const range = this.watcher.current() ?? this.watcher.caret();
    this.shows++;
    this.atCaret = context.from === context.to;
    this.showBar(context, range);
    // (The popup opened for this context, the bar shown or not: a selection made while it is open is compared with it)
    this.context = context;
    this.contextField = this.field();
    this.popup.open({
      actions: this.listed(),
      state: (action) => this.state(action, context),
      rect: () => (this.bar.shown ? this.bar.rect() : undefined),
      above: this.bar.docked && !this.bar.dockedTop,
      viewTop: pageDom().viewTopOf(range?.startContainer ?? this.doc.querySelector(pageDom().contentSelector)),
      run: (action) => void this.run(action),
      tools: this.openSettings ? [SETTINGS_ACTION] : [],
      closed: (beside) => this.closedBeside(beside),
      keeps: [this.bar.element],
      ...(choices ? { choices } : {}),
    });
  }

  /**
   * The modules' actions read anew (nothing waits for it): once read, the popup
   * open lists them and the toolbar is shown again by the selection as it is
   * then (a favourite of a script's command); a read that failed is tried again
   * as the toolbar next shows
   */
  refreshActions(): void {
    this.stale = false;
    this.refresh().then(
      () => {
        if (this.stopped) return;
        if (this.popup.isOpen) this.popup.setActions(this.listed());
        // (Not under an action's panel: its button stays as it is)
        else if (this.bar.shown && !this.panel.isOpen) void this.again();
      },
      (e: unknown) => {
        // Tried again as the toolbar shows, not sooner than RETRY_MS
        this.stale = true;
        this.retryAt = Date.now() + RETRY_MS;
        console.error("Silverware Toolbar: the actions could not be read anew", e);
      },
    );
  }

  /** The actions read anew where they may lack some (`stale`), not before a failed read's retry is due */
  private refreshIfStale(): void {
    if (this.stale && Date.now() >= this.retryAt) this.refreshActions();
  }

  /** The actions the popup lists: the offered ones but … itself */
  private listed(): readonly Action[] {
    return this.offered().filter((action) => action !== MORE_ACTION);
  }

  /** The modules' actions, and the core's own (… and, where it has them, the settings) */
  private offered(): readonly Action[] {
    return [...this.actions(), this.switchAction(), MORE_ACTION, ...(this.openSettings ? [SETTINGS_ACTION] : [])];
  }

  /**
   * The toolbar switched (`actions.switchToolbar`, the command Switch toolbar;
   * core/switch.ts): every toolbar to pick from, or the one a favourite gives;
   * one picked is this way of working's, at once (`switchTo`)
   */
  switchAction(): Action {
    return switchToolbarAction(this.settings.toolbars, this.toolbar(), (name) => this.switchTo(name));
  }

  /**
   * This way of working's toolbar switched to another: shown at once (its rows,
   * where and when), then kept (`switched`: the configuration written in the
   * background; the toolbar started anew for it finds the same, and goes on)
   */
  switchTo(name: string): void {
    const index = this.settings.toolbars.findIndex((toolbar) => toolbar.name === name);
    if (index < 0 || this.settings.toolbars[index] === this.toolbar()) return;
    const toolbars = useToolbarFor(this.settings.toolbars, index, this.device());
    this.settings = { ...this.settings, toolbars };
    // (Its room given back where the one before was docked: the next shows as it shows)
    this.panel.close(true);
    this.bar.hide();
    this.switched?.(toolbars);
    this.showAsSet();
  }

  /**
   * The toolbar shown as its settings say, not waiting for the caret to move:
   * shown always, at once; shown while writing, the caret in the text, at the
   * caret (a selection: `perform`'s `again` shows it by the selection)
   */
  private showAsSet(): void {
    void this.showStaying();
    const caret = this.watcher.caret();
    if (caret && !this.watcher.current() && this.persistent() && this.writing()) void this.caretMoved(caret);
  }

  // Something shown over the whole window by another plugin (a table, a database in full screen), or a panel of
  // SilverBullet's over the page: the toolbar, its popup and panel go, the room kept for it docked given back; once it
  // ends, the toolbar shows as set
  private windowChanged = (shown: boolean): void => {
    if (!shown) {
      this.showAsSet();
      return;
    }
    // (Its field the one written in, in what shows over the window: shown there)
    if (!this.standsBack()) return;
    this.shows++;
    this.popup.close(true);
    this.hideBar();
  };

  /**
   * Whether the toolbar stands back: while another plugin shows something over the whole window (a full screen, a
   * database's peek), unless the field written in is in it (the peek's content): shown over it then, marked so on the
   * root (`data-swb-over-sheet`: its layer over the sheet's); and while a panel of SilverBullet's lies over the page (its
   * space tree on a phone, whose items the toolbar docked at the bottom lay over)
   */
  private standsBack(): boolean {
    if (page.panels.overPage()) return true;
    const over = overlays.overWindow.peek();
    let inside = false;
    if (over) {
      // (The field focused now, as the target reads it)
      const field = this.field();
      inside = !!field && !!overWindowOf(field.element);
    }
    this.doc.documentElement.toggleAttribute("data-swb-over-sheet", inside);
    return over && !inside;
  }

  /** The field a node is in (Silverware Core's editing surfaces: Silverware Editor's editor), none where it is in none */
  private surfaceAt(node: Node | null): EditingSurface | undefined {
    const surface = node ? surfaces.at(node) : undefined;
    return surface?.kind === "field" ? surface.field : undefined;
  }

  /** The field Silverware Core says is focused, where it is still in the page; none: the page's editor */
  private field(): EditingSurface | undefined {
    const focused = surfaces.focused.peek();
    return focused.kind === "field" && focused.field.element.isConnected ? focused.field : undefined;
  }

  /** Whether a node is in text the toolbar acts on: the page's, or an editing surface's */
  private inText(node: Node | null): boolean {
    return !!pageDom().pageContentOf(node) || !!this.surfaceAt(node);
  }

  /**
   * What the toolbar reads and writes now: Silverware Core's surface focused (kept while the focus is in the toolbar's
   * own fields, any companion, the host's command palette, or nothing), a field while it is in the page; else the
   * page's editor
   */
  private target(surface = this.field()): Target {
    if (!surface) {
      const { editor } = this.host.platform;
      return {
        getSelection: () => editor.selection!(),
        getText: () => editor.text(),
        setSelection: (from, to) => editor.select!(from, to),
        // (The page's text written as the user would: the toolbar's editing tool)
        replaceRange: (from, to, text) => this.host.writer.replace(from, to, text),
        focus: () => editor.focus!(),
      };
    }
    return {
      getSelection: () => surface.getSelection(),
      getText: () => surface.getText(),
      setSelection: (from, to) => surface.setSelection(from, to),
      replaceRange: (from, to, text) => surface.replaceRange(from, to, text),
      focus: () => surface.focus(),
    };
  }

  /** An action's state for a context; one whose own functions fail is off and not offered */
  private state(action: Action, context: Context): State {
    try {
      return { active: !!action.active?.(context, NO_ARGS), enabled: action.enabled?.(context, NO_ARGS) ?? true };
    } catch (e) {
      console.error(`Silverware Toolbar: ${action.label}:`, e);
      return { active: false, enabled: false };
    }
  }

  /** The selection's context, read anew (undefined: reading failed) */
  private async read(): Promise<Context | undefined> {
    try {
      const field = this.field();
      const target = this.target(field);
      const selection = await target.getSelection();
      const text = await target.getText();
      return { ...contextOf(text, selection.from, selection.to), ...(field ? { inField: true } : {}), ...(field?.inline ? { inline: true } : {}) };
    } catch (e) {
      console.error("Silverware Toolbar: could not read the selection", e);
      return undefined;
    }
  }

  /**
   * The favourites' rows as shown for a context: each action by its id (an
   * action, or one of a list's choices; ids no action has left out), the
   * separators between them (none at a row's ends, none twice), rows left
   * empty left out
   */
  private favorites(context: Context): Shown[][] {
    const actions = this.offered();
    const all = [...actions, ...actions.flatMap((a) => a.choices ?? [])];
    const kinds = this.kinds();
    // (In the order its pins say: docked, they are the line's ends; by the selection the row's first and last)
    return this.toolbar()
      .rows.map((row) => orderedByPins(row))
      .map((row) => {
        const items = row.flatMap((item): Shown[] => {
          if (isSeparator(item)) return [{ separator: true }];
          if (isActionItem(item)) {
            // (With its parameters' values where the item gives them)
            const found = all.find((a) => a.id === item.id);
            const action = found && withArgs(found, item.args);
            return action ? [{ action, ...lookOf(item), ...(item.icon ? { ownIcon: item.icon } : {}), ...(item.label ? { ownLabel: item.label } : {}), ...this.state(action, context) }] : [];
          }
          // A kind's: a kind no module on gives, or a slot without an action, left out
          const kind = kinds.find((k) => k.type === item.type);
          if (!kind || kind.check?.(item)) return [];
          // A slot's action with its own icon and label where the slot has them: the kind draws it as it is given
          // (An item of a kind that is one action in a slot: that action, where nothing is wrong with it)
          const slots = kind.slots.map(({ key, optional }) => {
            const inner = slotItemOf(item[key]);
            if (inner) {
              const of = kinds.find((k) => k.type === inner.type);
              return { key, optional, action: of?.action && !of.check?.(inner) ? of.action(inner) : undefined };
            }
            const ref = slotOf(item[key]);
            const found = ref && all.find((a) => a.id === ref.id);
            return { key, optional, action: found && ref ? withOwnLook(withArgs(found, ref.args), ref, this.icons) : found };
          });
          if (slots.some(({ optional, action }) => !optional && !action)) return [];
          const found = Object.fromEntries(slots.flatMap(({ key, action }) => (action ? [[key, action]] : [])));
          return [{ item: { kind, actions: found as Record<string, Action>, ...lookOf(item), item } }];
        });
        return items.filter((item, i) => !("separator" in item) || (i > 0 && i < items.length - 1 && !("separator" in items[i - 1]!)));
      })
      .filter((row) => row.some((item) => !("separator" in item)));
  }

  /** The toolbar shown for a context, by the selection or the caret */
  private showBar(context: Context, range: Range | undefined): void {
    // (None over what another plugin shows over the whole window)
    if (this.standsBack()) range = undefined;
    this.range = range;
    if (!range) {
      // (Nothing shown by a context: none kept, a safeguard so no selection made later is compared with an old one)
      this.context = undefined;
      this.contextField = undefined;
      this.bar.hide();
      this.panel.close(true);
      return;
    }
    this.context = context;
    this.contextField = this.field();
    // The first show after Space Lua loaded: the actions read anew (a script's commands), shown once read
    this.refreshIfStale();
    const rows = this.favorites(context);
    // Favourites without … anywhere (an item of it, or a slot of a kind's): pinned at the end
    const more = rows.some((row) => row.some((item) => ("action" in item && item.action === MORE_ACTION) || ("item" in item && Object.values(item.item.actions).some((a) => a.id === MORE_ACTION.id))))
      ? undefined
      : { action: MORE_ACTION, active: false, enabled: true, labeled: false };
    if (this.docks()) {
      // (Shown while writing or always: room kept for it, so it covers no text; shown by a selection alone, the
      // editor would jump with each)
      this.bar.dock(rows, this.dockAt(), more, this.persistent());
      this.docking.follow(true);
    } else this.bar.show(rows, rectOf(range), pageDom().viewTopOf(range.startContainer), more);
  }

  /**
   * The popup or a panel closed without running anything: the editor focused; closed by a press beside, the toolbar
   * shown by the selection as it is now (the press may have made one while it was open, which it did not follow: a
   * finger's tap closes it only at its click)
   */
  private closedBeside(beside: boolean): void {
    this.focusEditor();
    if (beside) void this.again();
  }

  /** Whether the focus is in the popup or a panel (its search, an emoji's field) */
  private focusInOwn(): boolean {
    const active = this.doc.activeElement;
    return !!active && (this.popup.owns(active) || this.panel.owns(active));
  }

  /** Whether a context is the selection the toolbar was shown by: the same field, the same place in its text */
  private shownBy(context: Context): boolean {
    const shown = this.context;
    return !!shown && shown.from === context.from && shown.to === context.to && this.contextField === this.field();
  }

  /** A selection made in the page's text: the toolbar by it; none: the toolbar goes (unless shown at the caret) */
  private async selected(range: Range | undefined): Promise<void> {
    const show = ++this.shows;
    // A selection made while the popup or a panel is open with the focus out of it (a finger's long press in the text,
    // sending no click to close it): it is done, the toolbar by the selection. Not the one the toolbar was shown by,
    // told again as the focus goes back to the text (a command run from the host's palette), nor its text drawn anew:
    // compared by where it is in the text
    let now: Context | undefined;
    if (range && (this.popup.isOpen || this.panel.isOpen) && !this.focusInOwn()) {
      now = await this.read();
      if (!now || show !== this.shows || this.stopped) return;
      if (!this.shownBy(now)) {
        this.popup.close();
        this.panel.close();
      }
    }
    if (!range) {
      // Shown always while writing: it goes to the caret once it settles (caretMoved)
      if (!this.atCaret && !(this.persistent() && (this.writing() || this.stays()))) {
        this.range = undefined;
        this.bar.hide();
        this.panel.close(true);
      }
      return;
    }
    this.atCaret = false;
    if (this.popup.isOpen || this.standsBack()) return;
    // (Read just above where a popup or panel was open: the same, not read twice)
    const context = now ?? (await this.read());
    if (!context || show !== this.shows || this.stopped) return;
    // The editor's selection is a caret (the page's selection is not its own, or was just changed): no toolbar
    // (shown always: it stays as it is)
    if (context.from === context.to) {
      if (this.stays()) return;
      this.bar.hide();
      this.panel.close(true);
      return;
    }
    this.showBar(context, range);
  }

  /** An action run on the selection: its change written as one edit, the selection set after it */
  private async run(action: Action): Promise<void> {
    // …: the popup opened, or closed again
    // (By its id: a gesture button's slot gives it with an icon or label of its own, another object)
    if (action.id === MORE_ACTION.id) {
      if (this.popup.isOpen) this.popup.close();
      else void this.showActions();
      return;
    }
    // Run from the toolbar while the popup is open: the popup is done
    this.popup.close(true);
    if (action.panel) {
      this.togglePanel(action);
      return;
    }
    this.panel.close(true);
    if (action === SETTINGS_ACTION) {
      this.hideBar();
      // The text acted on focused first, as the command opens the dialog from there: the dialog gives the focus back
      // to what had it as it opened, here the popup's search or the bar's button, gone or hidden (the focus then at
      // nothing, typing lost). Not given (the field taken out meanwhile), the dialog opens all the same
      try {
        await this.target().focus?.();
      } catch {
        // (The text not focusable: the dialog opens all the same, as by the command)
      }
      this.openSettings?.();
      return;
    }
    const context = await this.read();
    if (context && action.perform && this.state(action, context).enabled) {
      await this.perform(action, context);
      return;
    }
    if (!context || !this.state(action, context).enabled || !action.edit) {
      this.focusEditor();
      return;
    }
    try {
      const change = action.edit(context, NO_ARGS);
      if (change) await this.write(change, context);
    } catch (e) {
      this.flash(`Silverware Toolbar: ${action.label} failed: ${errorText(e)}`, "error");
    }
    this.focusEditor();
    // The toolbar shows what the change made (a format now on), once the editor has the selection set
    this.doc.defaultView!.requestAnimationFrame(() => void this.again());
  }

  /** An action's own panel opened (by the toolbar, as the popup is), or closed again by its button */
  private togglePanel(action: Action): void {
    if (this.panel.isOpenFor(action)) {
      this.panel.close();
      return;
    }
    const range = this.range;
    this.panel.open(
      action,
      {
        rect: this.bar.shown ? this.bar.rect() : undefined,
        viewTop: pageDom().viewTopOf(range?.startContainer ?? this.doc.querySelector(pageDom().contentSelector)),
        above: this.bar.docked && !this.bar.dockedTop,
        keeps: [this.bar.element],
        closed: (beside) => this.closedBeside(beside),
      },
      (element) =>
        action.panel!({
          doc: this.doc,
          element,
          docked: this.bar.docked,
          write: (edit) => void this.panelWrite(edit),
          close: () => this.panel.close(),
          place: () => this.panel.place(),
        }),
    );
  }

  /** What a panel writes: the selection read anew, its change written as an action's */
  private async panelWrite(edit: (context: Context) => Change | undefined): Promise<void> {
    this.panel.close(true);
    const context = await this.read();
    if (context) {
      try {
        const change = edit(context);
        if (change) await this.write(change, context);
      } catch (e) {
        this.flash(`Silverware Toolbar: writing failed: ${errorText(e)}`, "error");
      }
    }
    this.focusEditor();
    this.doc.defaultView!.requestAnimationFrame(() => void this.again());
  }

  /** Something an action does that is no change (a command): the editor focused first, as it is what it acts on; the toolbar shown again after */
  private async perform(action: Action, context: Context): Promise<void> {
    this.hideBar();
    this.focusEditor();
    const { host, own } = this;
    const field = this.field();
    const target = this.target(field);
    // (SilverBullet's completion is its editor's alone)
    const surface = !!field;
    // The selection set again once the editor has the keyboard back (from the popup's search): a phone did not show
    // it selected again by itself, which an action done on it (the keyboard hidden) then lost
    await new Promise((resolve) => this.doc.defaultView!.requestAnimationFrame(resolve));
    await target.setSelection(context.from, context.to);
    const missing = (what: string) => new Error(`the init page did not hand over ${what}`);
    const editor: ActionEditor = {
      invokeCommand: (name) => host.runCommand(name),
      navigate: async (page) => {
        if (!host.platform.editor.open) throw new Error("the host opens no page here");
        await host.platform.editor.open(page);
      },
      flash: (message, type) => this.flash(message, type),
      select: (from, to) => void target.setSelection(from, to),
      // (The selection set again once the keyboard has gone: a phone may drop it as it goes)
      hideKeyboard: () =>
        hideKeyboard(
          (surface ? field?.element : undefined) ?? pageDom().pageContentOf(this.doc.activeElement) ?? this.doc.querySelector<HTMLElement>(pageDom().contentSelector),
          () => void target.setSelection(context.from, context.to),
        ),
      write: async (from, to, text) => {
        await target.replaceRange(from, to, text);
        await target.setSelection(from + text.length, from + text.length);
      },
      startCompletion: async () => {
        if (surface) throw new Error("completion is the page's editor's alone");
        if (!own.startCompletion) throw missing("startCompletion");
        await own.startCompletion();
      },
      completes: !surface && !!own.startCompletion,
      ...(surface && field ? { field } : {}),
    };
    try {
      await action.perform!(context, editor, NO_ARGS);
    } catch (e) {
      this.flash(`Silverware Toolbar: ${action.label} failed: ${errorText(e)}`, "error");
    }
    this.doc.defaultView!.requestAnimationFrame(() => void this.again());
  }

  /** A change written, unless the page changed since it was read: one edit, the selection it marks (else its own, else the text inserted) set */
  private async write(change: Change, context: Context): Promise<void> {
    const { text, select: marks } = marked(change.insert);
    const target = this.target();
    if ((await target.getText()) !== context.text) {
      this.flash("Silverware Toolbar: the page changed meanwhile, nothing was written: try again", "error");
      return;
    }
    await target.replaceRange(change.from, change.to, text);
    const select = marks ? { from: change.from + marks.from, to: change.from + marks.to } : (change.select ?? { from: change.from, to: change.from + text.length });
    await target.setSelection(select.from, select.to);
    change.after?.({ select: (from, to) => void target.setSelection(from, to) }, text);
  }

  /** The toolbar again after an action: by the selection, or at the caret where it was shown so */
  private async again(): Promise<void> {
    const range = this.watcher.current();
    if (range || !this.atCaret) {
      await this.selected(range);
      return;
    }
    const context = await this.read();
    if (!context || this.stopped || !this.atCaret) return;
    this.showBar(context, this.caretOrDock());
  }

  /**
   * Where a toolbar at the caret shows: the caret, else, shown always and docked, nowhere in the text (its place is its
   * edge's: shown again after an action or the actions read anew, the page's text without the focus, it stays)
   */
  private caretOrDock(): Range | undefined {
    return this.watcher.caret() ?? (this.stays() && this.docks() ? this.doc.createRange() : undefined);
  }

  private focusEditor(): void {
    const target = this.target();
    if (target.focus) void target.focus();
    else this.doc.querySelector<HTMLElement>(pageDom().contentSelector)?.focus({ preventScroll: true });
  }

  /** The user told (the host's notification) */
  private flash(message: string, type?: "info" | "error"): void {
    this.host.platform.ui.notify(message, type ? { type } : undefined);
  }

  private hideBar(keepRoom = false): void {
    this.atCaret = false;
    this.range = undefined;
    this.bar.hide(keepRoom);
    this.panel.close(true);
  }

  // Esc hides the toolbar (the popup's own Esc closes the popup first); shown at the caret, any key typed hides it
  private onKey = (e: KeyboardEvent): void => {
    // The command's key in an editing surface: the surface keeps its keys from the page's editor (shared/editor.ts),
    // so the page's command never gets it there
    if (this.shortcut && e.target instanceof Node && this.surfaceAt(e.target) && keyMatches(this.shortcut, e)) {
      e.preventDefault();
      e.stopPropagation();
      void this.showActions();
      return;
    }
    // (A panel's keys its own: its Esc closes it alone)
    if (this.popup.isOpen || this.panel.isOpen) return;
    // (Esc an overlay of the stack's took, or one on top over what the toolbar acts on: Turn into's list, another
    // plugin's menu or panel, theirs alone; Esc closes the top one alone)
    // (An Esc ending an input method's composition is the composition's)
    if (e.key === "Escape" && composing(e)) return;
    if (e.key === "Escape" && (e.defaultPrevented || this.overlayOver())) return;
    // (Shown always: it stays, Esc is the editor's. Else a selection or a caret still to be told is not: hidden, or not
    // shown yet, the toolbar stays so)
    if (e.key === "Escape" && !this.persistent()) this.watcher.dismiss();
    if (!this.bar.shown) return;
    if (e.key === "Escape") {
      if (this.persistent()) return;
      this.hideBar();
      // Pressed in a field it acts on: the toolbar's Esc alone, as an overlay's (a grid's cell still edited, a database's
      // peek still open: the next Esc theirs). In the page's own editor it goes on as before, to the keymaps of its own
      // (Vim's leaving its mode by it; SilverBullet's leaves the selection as it is)
      const from = e.composedPath()[0];
      if (from instanceof Node && this.surfaceAt(from)) {
        e.preventDefault();
        e.stopPropagation();
      }
    } else if (this.atCaret && !this.persistent() && !["Shift", "Control", "Alt", "Meta"].includes(e.key)) this.hideBar();
  };

  /**
   * Whether an overlay of Silverware Core's stack is on top over what the toolbar acts on: none holds the field focused
   * (the page's editor is under every overlay; a field in the top one, a database's peek's content, is over it)
   */
  private overlayOver(): boolean {
    const top = overlays.top.peek();
    if (!top) return false;
    const field = this.field();
    return !field || overlays.at(field.element) !== top;
  }

  // Shown at the caret, a press elsewhere hides it (shown always: it stays)
  private onPress = (e: MouseEvent): void => {
    if (!this.atCaret || !this.bar.shown || this.stays() || (e.target instanceof Node && surfaces.keeps(e.target))) return;
    // Shown always, a press in the page's text moves the caret it follows
    if (this.persistent() && e.target instanceof Node && this.inText(e.target)) return;
    // (Docked, a press elsewhere in the editor, a table's: the room kept for it stays, the editor does not jump)
    this.hideBar(e.target instanceof Node && pageDom().inEditor(e.target));
  };

  /** Whether the toolbar shows while the page's text is edited, with nothing selected too (the toolbar's show: writing, always) */
  private persistent(): boolean {
    return this.toolbar().show !== "selection";
  }

  /** Whether the toolbar shows always, the page's text edited or not (the toolbar's show) */
  private stays(): boolean {
    return this.toolbar().show === "always";
  }

  /** Shown always: the toolbar at once, as the caret is (docked, also where the page's text has no focus) */
  private async showStaying(): Promise<void> {
    if (!this.stays() || this.bar.shown || this.standsBack()) return;
    const show = ++this.shows;
    const context = await this.read();
    if (!context || show !== this.shows || this.stopped || this.bar.shown) return;
    const range = this.caretOrDock();
    if (!range) return;
    this.atCaret = context.from === context.to;
    this.showBar(context, range);
  }

  /** The way this device is worked, as the toolbars tell them apart (by a finger or not) */
  private device(): Input {
    return inputOf(this.doc.defaultView);
  }

  /** Whether the page's text has the keyboard (its editor focused) */
  private writing(): boolean {
    return this.inText(this.doc.activeElement);
  }

  /** The caret moved (or came into the page's text): shown always, the toolbar goes with it, its buttons the formats around it */
  private async caretMoved(range: Range): Promise<void> {
    if (!this.persistent() || !(this.writing() || this.stays()) || this.popup.isOpen || this.standsBack()) return;
    const show = ++this.shows;
    const context = await this.read();
    if (!context || show !== this.shows || this.stopped || context.from !== context.to) return;
    this.atCaret = true;
    this.showBar(context, range);
  }

  // The page's text focused: shown always, the toolbar at the caret
  private onFocus = (e: FocusEvent): void => {
    const caret = this.watcher.caret();
    if (this.inText(e.target instanceof Node ? e.target : null) && caret) void this.caretMoved(caret);
  };

  // The page's text left (not for the toolbar's own controls): shown while writing, it goes until the page has the
  // keyboard again; the focus still in SilverBullet's editor (a table's cell edited), the room kept for it docked
  // stays, else the editor would jump under the finger each time
  private onBlur = (): void => {
    this.doc.defaultView!.setTimeout(() => {
      const active = this.doc.activeElement;
      if (!this.bar.shown) {
        if (!this.docking.stillEditing(active)) this.bar.dropRoom();
        return;
      }
      if (!this.persistent() || this.stays() || this.writing() || this.popup.isOpen || surfaces.keeps(active)) return;
      this.hideBar(this.docking.stillEditing(active));
    });
  };

  /** The toolbar this way of working it uses (a mouse's, a finger's): its rows, where and when it shows */
  private toolbar(): Toolbar {
    return toolbarFor(this.settings.toolbars, this.device());
  }

  /** Whether the toolbar docks, at the bottom or the top (the toolbar's placement) */
  private docks(): boolean {
    return docks(this.toolbar().placement);
  }

  /** Where the toolbar docks now (the toolbar's placement's edge) */
  private dockAt(): Dock {
    return this.docking.at(this.toolbar().placement === "top" ? "top" : "bottom");
  }

  // The page scrolled or the window resized: the toolbar and the popup under it follow the selection (docked: the keyboard)
  private onScroll = (): void => {
    if (this.bar.shown && this.bar.docked) {
      this.bar.placeDocked(this.dockAt());
      const above = !this.bar.dockedTop;
      if (this.popup.isOpen) this.popup.place(this.bar.rect(), pageDom().viewTopOf(this.range?.startContainer ?? null), above);
      if (this.panel.isOpen) this.panel.place(this.bar.rect(), pageDom().viewTopOf(this.range?.startContainer ?? null), above);
      return;
    }
    const range = this.range;
    if (!range || !this.inText(range.startContainer) || !this.bar.shown) return;
    const viewTop = pageDom().viewTopOf(range.startContainer);
    this.bar.place(rectOf(range), viewTop);
    if (this.popup.isOpen) this.popup.place(this.bar.rect(), viewTop);
    if (this.panel.isOpen) this.panel.place(this.bar.rect(), viewTop, false);
  };
}

/** Where a selection (or a caret) is on screen: the box around its parts that have a width, else its own */
function rectOf(range: Range): Box {
  const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0);
  if (!rects.length) {
    const box = range.getBoundingClientRect();
    // A caret some browsers give no box: its line's
    if (box.height === 0 && box.width === 0) {
      const element = range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement;
      return element?.getBoundingClientRect() ?? box;
    }
    return box;
  }
  return {
    left: Math.min(...rects.map((r) => r.left)),
    top: Math.min(...rects.map((r) => r.top)),
    right: Math.max(...rects.map((r) => r.right)),
    bottom: Math.max(...rects.map((r) => r.bottom)),
  };
}

/** How an item shows: with its label (and that label's fixed width), pinned at an end where docked */
function lookOf(item: Look): { labeled: boolean; width?: number; pin?: Pin } {
  const labeled = item.show === "label";
  return { labeled, ...(labeled && item.width ? { width: item.width } : {}), ...(item.pin ? { pin: item.pin } : {}) };
}

/** An action as a slot shows it: its own icon (a character, an emoji) and label in place of the action's, the rest the action's */
function withOwnLook(action: Action, ref: SlotRef, icons: Icons): Action {
  if (!ref.icon && !ref.label) return action;
  return { ...action, ...(ref.icon ? { icon: icons.markup(ref.icon, OWN_ICON) } : {}), ...(ref.label ? { label: ref.label } : {}) };
}
