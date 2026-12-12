// A place where a database is shown (in SilverBullet a code block): the view
// its state names drawn into its element, a switcher of the views on above
// it, the view told as the database changes (the store's `onChanged`, the
// core's writes), the view's own data (its meta) kept in the place's state
// under its name. What makes a place and when it goes is the binding's
// (docs/silverware-database.md, *The core*).
import { takeFocus } from "./limit.ts";
import { byTouch } from "../views/pointer.ts";
import { pageSize, settingValue } from "./general.ts";
import { definedIconMarkup, type Icons, iconsOf } from "../../../shared/icons.tsx";
import { markOverWindow } from "../../../shared/overwindow.ts";
import type { Editor, Settings, UserInterface } from "../../../shared/platform.ts";
import type { TypeRegistry } from "../domain/types/registry.ts";
import type { Database, Item, Property } from "../model/database.ts";
import type { DatabaseCore } from "./core.ts";
import type { DocumentsSource } from "./documents.ts";
import { type Media, mediaHost, type MediaSource } from "./media.ts";
import { groupedBy, groupSourceOf } from "./groupmenu.tsx";
import { Grouped } from "./groups.tsx";
import { ViewFrame } from "./viewframe.tsx";
import type { ItemOpening, OpenedFrom, OpenedView, PlaceContext, PlaceTool } from "./module.ts";
import { PlaceOpener } from "./opener.ts";
import { PlaceUi } from "./placeui.ts";
import type { MenuEntry } from "../../../shared/menu.tsx";
import { Part } from "../../../shared/part.tsx";
import { type PlaceMenuBuilder, type PlaceMenuGroup, ToolMenu, viewMenuBuilder } from "./placemenu.ts";
import { PlaceChrome, type PlaceShown, type PickerShown } from "./placechrome.tsx";
import { type DrawnView, drawnView, type PlaceHost, placeHost, typingIn } from "./placehost.ts";
import { drawnNow, FilterFields, PlaceTools } from "./placetools.ts";
import { h, render } from "preact";
import type { DatabaseStore, ViewStateStore } from "./store.ts";
import { type Data, type DatabaseData, DatabasesData, type DataState } from "./data.ts";
import { batch, effect, type ReadonlySignal, type Signal, signal, untracked } from "@preact/signals";
import type { ConverterDefinition } from "./converter.ts";
import type { ViewDefinition, ViewHost } from "./view.ts";
import { HOST_TOOLS, type WithTools } from "../views/hosttools.ts";
import type { ViewRegistry } from "./views.ts";
import { errorText } from "../../../shared/errors.ts";

/** The place's own key in its state: the view shown (the views' keys are `<view>.<key>`) */
export const VIEW_KEY = "view";

export type PlaceOptions = {
  readonly element: HTMLElement;
  readonly database: string;
  readonly state: ViewStateStore;
  readonly store: DatabaseStore;
  /** Each database's data, read once for every place showing it (core/data.ts); none: the place's own, over `store` */
  readonly data?: DatabasesData;
  /**
   * What the views, types and modules defined and the settings saved are (a signal of definitions): the place drawn
   * whole as it changes
   */
  readonly definitions?: ReadonlySignal<unknown>;
  readonly core: DatabaseCore;
  readonly types: TypeRegistry;
  readonly views: ViewRegistry;
  /** The converters, those writing items back offered in the menu (*Copy as …*); none: none offered */
  readonly converters?: () => readonly ConverterDefinition[];
  readonly settings: Pick<Settings, "get">;
  readonly ui: Pick<UserInterface, "notify" | "icons">;
  readonly editor?: Pick<Editor, "open" | "openMention">;
  /** The documents references name (core/documents.ts); none: no document offered nor opened */
  readonly documents?: DocumentsSource;
  /** The files a value of files names (core/media.ts); none: shown as their names */
  readonly media?: MediaSource;
  /** What the modules on put in the place's menu (core/module.ts), asked as it opens */
  readonly moduleMenu?: (place: PlaceContext, menu: PlaceMenuBuilder) => readonly PlaceMenuGroup[];
  /** What the modules on put among the place's tools (core/module.ts), asked as it is drawn */
  readonly moduleTools?: (place: PlaceContext) => readonly PlaceTool[];
  /** Told as the place is drawn (anew: a change made elsewhere, an Undo), so what a module shows for it follows */
  readonly placeDrawn?: (place: PlaceContext) => void;
  /** The block's own text shown to edit (Edit source in ⋯), where the place is a block of a document */
  readonly editSource?: () => void;
  /** The database deleted, asked first (Delete database… in ⋯, last), where the host offers it */
  readonly deleteDatabase?: (id: string, name: string) => void;
  /**
   * An item opened by a module's own way (the peek, core/module.ts): whether one took it; else it opens where the store
   * says. `from`: the view it was opened from, followed live; `how`: one just added is opened so too (its name to give)
   */
  readonly openItem?: (item: Item, database: string, from?: OpenedFrom, how?: ItemOpening) => boolean;
  /** What it has open (core/placeui.ts), kept on its block as shown; none: its own */
  readonly placeUi?: PlaceUi;
  /**
   * What the place drawn before for the same block hands over (`handOver`: the
   * binding knows which place wrote the text this one is drawn for), asked once,
   * as the place is first in the page
   */
  readonly takeOver?: () => PlaceUi | undefined;
  /** Shown over the whole window from its first drawing (the place before it for the same block was: no frame in the page between) */
  readonly overWindow?: boolean;
};

/** The settings' path of a view's setting */
export const viewSettingPath = (view: string, key: string) => `silverware.database.views.${view}.${key}`;

// A view drawn (core/placehost.ts' `DrawnView`): its own host, made for it (its name and settings fixed in it), its
// tools, what it gave back, how it was grouped as drawn
type Drawn = DrawnView & {
  readonly view: ViewDefinition;
  tools?: PlaceTools;
  made?: PlaceHost;
  grouped?: string;
};

/** The property a view is drawn once per group by (Group by picked, of a type it is grouped by, else the first where it always is; none where the view draws its own groups) */
function groupingOf(view: ViewDefinition, host: ViewHost): Property | undefined {
  return view.groupBy && view.groupBy.draws ? undefined : groupedBy(view, groupSourceOf(host));
}

/** What decides how a view is drawn grouped: the property and its type, its values lists or not (a select's Multiple turned) (changed, the view drawn anew) */
const groupingKey = (view: ViewDefinition, host: ViewHost) => {
  const property = groupingOf(view, host);
  if (!property) return "";
  const type = host.type(property);
  return `${property.key}\u0000${type.name}\u0000${type.lists === true}`;
};

// Where each database's view is scrolled, kept as it scrolls: each box the user scrolled (the place's body, any box the
// view draws: a wide table's, a board's) by its place among the elements under the body, a path of child indexes. A view
// drawn anew (a change), or a new place of the same block (the editor drew it anew after a write), has them put back.
const scrolled = new Map<string, Map<string, readonly [number, number]>>();

// The settings as last read, by what they were read of: a place's first drawing draws by them at once, nothing awaited
// that is not there already, so the place drawn for a block a write changed is drawn before the next frame, no frame of
// the block empty (its database's data held by the place before it, core/data.ts); read anew after it
const settingsRead = new WeakMap<object, Map<string, unknown>>();
const MISSED = new Error("A setting not read yet");

/** `settings` read, what each gave kept */
function remembering(settings: Pick<Settings, "get">): Pick<Settings, "get"> {
  return {
    get: async (path, fallback) => {
      const value = await settings.get(path, fallback);
      let kept = settingsRead.get(settings);
      if (!kept) settingsRead.set(settings, (kept = new Map()));
      kept.set(path, value);
      return value;
    },
  };
}

/** `settings` as last read, nothing awaited; a setting not read yet throws */
function remembered(settings: Pick<Settings, "get">): Pick<Settings, "get"> {
  return {
    get: (path) => {
      const kept = settingsRead.get(settings);
      if (!kept?.has(path)) throw MISSED;
      return kept.get(path);
    },
  };
}

/** What a drawing reads before it shows anything: the data, the views on, the one shown, its settings, how many items a group shows at first */
type Read = {
  readonly data: Data | undefined;
  readonly on: readonly ViewDefinition[];
  readonly named: unknown;
  readonly view: ViewDefinition | undefined;
  readonly settings: ReadonlyMap<string, unknown> | undefined;
  readonly size: number;
};

/** Whether two reads show alike: the same data, views and settings */
function sameRead(one: Read, other: Read): boolean {
  const settings = (read: Read) => JSON.stringify(read.settings ? [...read.settings] : null);
  return one.data === other.data && one.view === other.view && one.named === other.named && one.size === other.size && one.on.length === other.on.length && one.on.every((view, at) => view === other.on[at]) && settings(one) === settings(other);
}


export class DatabasePlace {
  private drawn: Drawn | undefined;
  // What draws its items' and properties' own icons (Silverware Icons, or its stand-in), resolved once
  private readonly icons: Icons;
  // The files a value of files names, drawn and opened as the host gives them (none: shown as their names)
  private readonly media: Media | undefined;
  // The views on as the place was last drawn (its picker's): those Apply to all views gives to
  private on: readonly ViewDefinition[] = [];
  // The view picker's menu: closed as the place is drawn anew
  private picker: ToolMenu | undefined;
  // What it shows (core/placechrome.tsx, drawn from these signals): its bar, its view's body (each drawing of a view a
  // body of its own), its notes, its notes after its view's body, not in it (said while no view's body was live: a
  // failure as it is drawn anew), its tools (the last drawing's, until another draws), an undo from it being written,
  // how far (`of` 0: not told yet)
  private readonly shown = signal<Omit<PlaceShown, "tools"> | undefined>(undefined);
  private readonly notes = signal<readonly string[]>([]);
  private readonly notesAfter = signal(false);
  private readonly tools = signal<PlaceTools | undefined>(undefined);
  private readonly undoing = signal<{ readonly done: number; readonly of: number } | undefined>(undefined);
  // The filter's fields' texts and focus, from one drawing to the next (Preact keeps the fields)
  private readonly fields = new FilterFields();
  private bodies = 0;
  // Whether it drew in its element (what was there before, a place's before it, taken away first: its root made) and
  // whether it drew any view (its first drawing takes the settings as last read)
  private painted = false;
  private drewOnce = false;
  // A module's tool pressed: focused again once the place is drawn anew (it draws its pressed state so)
  private pressedTool: string | undefined;
  // What it has open (core/placeui.ts): its filter's panel and field typed in, ⋯ at a list, over the window (a module
  // asked: full screen, Esc ending it), where its items were opened from; handed itself to the place drawn after it (a
  // signal: its tools show the one it has now)
  private readonly uiNow: Signal<PlaceUi>;
  // Esc's listener while it is over the window
  private stopOverWindow: (() => void) | undefined;
  private body: HTMLElement | undefined;
  // Drawings one after another: a change while one is drawn waits for it, and changes meanwhile are one refresh
  private drawing: Promise<void> = Promise.resolve();
  private pending: Promise<void> | undefined;
  // Its database's data (core/data.ts), the store's own where none was given (stopped with the place), and its following
  private readonly data: DatabaseData;
  private readonly ownData: DatabasesData | undefined;
  private readonly stopFollowing: () => void;
  // What its own last read left (the data's state then): told of it, nothing to show; and the failure last said (its own
  // read's, or one told): said once
  private seen: DataState | undefined;
  private failed: DataState | undefined;
  private gone = false;
  // A filter's condition being written, and each field left meanwhile (by its key, the last left of each, with the view
  // it was left in): the place's, not a drawing's, so a field left as a write draws the view anew is written too
  private filterWriting = false;
  private readonly filterAgain = new Map<string, { readonly view: string; readonly input: HTMLInputElement }>();
  // The view's scroll being put back: its boxes' scroll events then are not the user's
  private puttingBack = false;
  // What it had open handed to the place drawn after it for its block: it writes nothing of its tools any more
  private handedOver = false;
  // Whether it asked the place before it for what that had open (once)
  private tookOver = false;

  /** The id of the database the place shows */
  get database(): string {
    return this.options.database;
  }

  constructor(private readonly options: PlaceOptions) {
    this.uiNow = signal(options.placeUi ?? new PlaceUi());
    this.icons = iconsOf(options.ui.icons);
    this.media = mediaHost(options.media, options.store, options.ui, options.element.ownerDocument);
    this.ownData = options.data ? undefined : new DatabasesData(options.store);
    this.data = (options.data ?? this.ownData!).use(options.database);
    // The data read anew (a change the store told, another place's read) shown, and the place drawn whole as the
    // definitions change; neither as it starts (its first drawing is asked by who made it)
    let started = false;
    const followed = [
      effect(() => {
        const told = this.data.state.value;
        if (started) untracked(() => this.follow(told));
      }),
    ];
    const { definitions } = options;
    if (definitions)
      followed.push(
        effect(() => {
          void definitions.value;
          if (started) untracked(() => void this.render());
        }),
      );
    started = true;
    this.stopFollowing = () => followed.forEach((stop) => stop());
    if (options.overWindow) this.layOverWindow(true);
  }

  private get ui(): PlaceUi {
    return this.uiNow.value;
  }

  private set ui(ui: PlaceUi) {
    this.uiNow.value = ui;
  }

  /** Whether it is shown over the whole window (the place drawn after it for the same block shown so from its start) */
  get isOverWindow(): boolean {
    return this.ui.overWindow;
  }

  /** The place drawn whole: the switcher and the view its state names */
  render(): Promise<void> {
    return this.queue(() => this.present());
  }

  /** The data read anew and given to the view drawn (its source set); asked again before it starts, one refresh */
  refresh(): Promise<void> {
    if (this.pending) return this.pending;
    const pending = this.queue(async () => {
      this.pending = undefined;
      const drawn = this.drawn;
      if (!drawn) return this.present();
      const data = await this.read();
      if (this.gone || drawn !== this.drawn) return;
      if (!data) return this.present();
      return this.showData(drawn, data);
    });
    this.pending = pending;
    return pending;
  }

  /**
   * The data read anew elsewhere (a change the store told, another place's read: core/data.ts) shown, as `refresh` shows
   * what it reads itself; nothing where the view has it already, or where a later read is told after it
   */
  private follow(told: DataState | undefined): void {
    if (!told) return;
    void this.queue(async () => {
      // (Read anew since, its own telling after this; or what it read itself, shown by the drawing that read it)
      if (this.data.state.peek() !== told || this.seen === told) return;
      if (told.problem !== undefined) {
        // (Its own read's failure is said by the drawing that read it)
        if (this.failed === told) return;
        this.failed = told;
        throw new Error(told.problem);
      }
      const drawn = this.drawn;
      if (drawn?.source.peek() === told.data) return;
      if (!drawn || !told.data) return this.present();
      return this.showData(drawn, told.data);
    });
  }

  /** A drawing given its data anew (its source set: what read it drawn again), or drawn anew where it is grouped otherwise now */
  private async showData(drawn: Drawn, data: Data): Promise<void> {
    const focused = this.focusedItem();
    // (Its data, and the block's state read again: written elsewhere meanwhile, as SilverBullet's write of another block)
    batch(() => {
      drawn.source.value = data;
      drawn.kept.value++;
    });
    // (Its tools and count as the data are now)
    drawn.tools?.sync();
    // (Grouped otherwise now: by another property, its type changed, or none: drawn anew)
    if (drawn.made && groupingKey(drawn.view, drawn.made.host) !== drawn.grouped) return this.present();
    await this.settle(drawn, focused);
  }

  /** Load more pressed in a drawing: the first item it draws focused, at once where drawn already, else once drawn */
  private pressedMore(drawn: Drawn): void {
    if (this.gone || drawn !== this.drawn) return;
    this.focusLoaded();
    void this.queue(() => this.settle(drawn, undefined));
  }

  /** Once what a drawing's sources changed is drawn: its scroll, the focus Load more gives and the focus it had put back */
  private async settle(drawn: Drawn, focused: ReturnType<DatabasePlace["focusedItem"]>): Promise<void> {
    await drawnNow();
    if (this.gone || drawn !== this.drawn) return;
    this.putScroll();
    this.focusLoaded();
    this.focusAgain(focused);
  }

  /**
   * What it has open, handed itself to the place drawn after it for the same
   * block: its tools stopped (a filter typed and not applied yet is the next
   * place's to apply), so it writes nothing of them after, and what it keeps of
   * itself from then on another's (over the window as it was, nothing open)
   */
  handOver(): PlaceUi | undefined {
    if (this.handedOver) return undefined;
    // (Gone already: its tools with it, where its items were opened from alone handed on)
    if (this.gone) {
      this.handedOver = true;
      const opener = this.ui.opener;
      this.ui.opener = undefined;
      return opener ? Object.assign(new PlaceUi(), { opener }) : undefined;
    }
    this.drawn?.tools?.settle();
    this.handedOver = true;
    this.filterAgain.clear();
    this.drawn?.tools?.stop();
    const ui = this.ui;
    this.ui = Object.assign(new PlaceUi(), { overWindow: ui.overWindow });
    return ui;
  }

  /** The next field left while a filter's condition was written, written by the drawing of its view there is now (one that writes nothing, the next) */
  private nextFilter(): void {
    // (Over a copy, one write at a time: a field queued again meanwhile waits for the write it would go after)
    for (const [key, left] of [...this.filterAgain]) {
      if (this.filterWriting) return;
      this.filterAgain.delete(key);
      const now = this.drawn;
      if (this.gone || this.handedOver || !now || now.ended || now.view.name !== left.view) continue;
      if (now.tools?.apply(left.input)) return;
    }
  }

  /** The place gone: its view told, nothing listened to any more, nothing drawn after */
  destroy(): void {
    // (Its opener keeps the view as it last was, told nothing: SilverBullet lets the place go before the one drawn after it
    // for its block takes the opener over, and an item's peek marked nothing for that moment, then marked it all again)
    const last = this.openedView();
    this.ui.opener?.follow(() => last, { quiet: true });
    this.gone = true;
    this.filterAgain.clear();
    this.stopFollowing();
    this.data.release();
    this.ownData?.stop();
    this.layOverWindow(false);
    this.endView();
    // What it drew stays until a place is drawn anew in its element (a reload of Space Lua, an element back after
    // writing, an element given back by the widget cache), so no frame of it is empty: a copy, nothing of it listening,
    // the root unmounted under it
    const { element } = this.options;
    if (!this.painted) return;
    const still = [...element.childNodes].map((node) => node.cloneNode(true));
    render(null, element);
    element.append(...still);
  }

  /**
   * Its root made, once, as it first shows something: drawn at once from its signals (what was in its element before, a
   * place's before it left as a still copy, replaced in the same step), and again by Preact as they change
   */
  private mount(): void {
    if (this.painted || this.gone) return;
    this.painted = true;
    const { element } = this.options;
    render(null, element);
    element.replaceChildren();
    render(h(Part, { part: () => this.chrome() }), element);
  }

  /** What it shows, read from its signals (the chrome's subscriptions) */
  private chrome() {
    const shown = this.shown.value;
    const tools = this.tools.value;
    return h(PlaceChrome, { shown: shown && { ...shown, tools: tools?.shown() }, notes: this.notes.value, inBody: !this.notesAfter.value });
  }

  /** What its tools are given of it */
  private toolsPlace(): ConstructorParameters<typeof PlaceTools>[0] {
    const place = this;
    return {
      options: this.options,
      icons: this.icons,
      get ui() {
        return place.ui;
      },
      get handedOver() {
        return place.handedOver;
      },
      get on() {
        return place.on;
      },
      fields: this.fields,
      filterWrites: {
        get writing() {
          return place.filterWriting;
        },
        set writing(writing: boolean) {
          place.filterWriting = writing;
        },
        again: this.filterAgain,
        next: () => this.nextFilter(),
      },
      undoing: this.undoing,
      undo: (host) => void this.undo(host),
      pressed: (key) => void (this.pressedTool = key),
      render: () => this.render(),
      counted: (count) => {
        const shown = this.shown.peek();
        if (shown && shown.count !== count) this.shown.value = { ...shown, count };
      },
      context: (doc, database) => this.context(doc, database),
    };
  }

  /** The database's last change undone from this place, how far it is shown on its Undo (one at a time) */
  private async undo(host: ViewHost & WithTools): Promise<void> {
    if (this.undoing.peek()) return;
    this.undoing.value = { done: 0, of: 0 };
    const drawn = this.drawn;
    try {
      await host[HOST_TOOLS].undo((done, of) => void (this.undoing.value = { done, of }));
      // (Drawn anew meanwhile: the view the undo was asked from ended, so it showed nothing of it; the one drawn since shows it)
      if (this.drawn !== drawn && !this.gone) await this.refresh();
    } finally {
      this.undoing.value = undefined;
    }
  }

  /** What a module is told of the place: its database, whether it is over the window and the way to put it so */
  private context(doc: Document, database: Database): PlaceContext {
    const isOver = () => this.ui.overWindow;
    return {
      document: doc,
      database,
      get overWindow() {
        return isOver();
      },
      setOverWindow: (on) => void this.setOverWindow(on),
    };
  }

  /**
   * The place shown over the whole window (its box laid over it: the style
   * page's `swd-over-window`), or back in its document; drawn anew, so its
   * tools show it. Esc in it ends it, where nothing in it took the key first
   * (a menu, a field's editor: theirs)
   */
  private async setOverWindow(on: boolean): Promise<void> {
    if (on === this.ui.overWindow || this.gone) return;
    this.layOverWindow(on);
    await this.render();
  }

  /**
   * Its element laid over the window or not (the class, and Esc's listener on
   * the document while so: the focus may be on the block's wrapper or the page's
   * body after a press in the place's empty room); Esc a key of the place, or
   * of what holds it, nothing having taken it first (a menu, an editor, a field)
   */
  private layOverWindow(on: boolean): void {
    const { element } = this.options;
    this.ui.overWindow = on;
    element.classList.toggle("swd-over-window", on);
    // (And the mark every plugin knows: shared/overwindow.ts, the others stand back while it shows)
    markOverWindow(element, on);
    this.stopOverWindow?.();
    this.stopOverWindow = undefined;
    if (!on) return;
    const doc = element.ownerDocument;
    const escape = (event: KeyboardEvent) => {
      const target = event.target instanceof Node ? event.target : null;
      const ours = !!target && (element.contains(target) || target.contains(element));
      if (event.key !== "Escape" || event.defaultPrevented || !ours) return;
      event.preventDefault();
      void this.setOverWindow(false);
    };
    doc.addEventListener("keydown", escape);
    this.stopOverWindow = () => doc.removeEventListener("keydown", escape);
  }

  private queue(work: () => Promise<void>): Promise<void> {
    this.drawing = this.drawing.then(() => (this.gone ? undefined : work().then(() => this.ui.opener?.changed()))).catch((error: unknown) => this.note(`The database could not be shown: ${errorText(error)}`));
    return this.drawing;
  }

  /** The place drawn whole: what it shows read anew, the view its state names drawn */
  private async present(): Promise<void> {
    const { element } = this.options;
    const doc = element.ownerDocument;
    // (Drawn anew itself: what its tools had open shown again, the field typed in where the focus went nowhere else)
    this.drawn?.tools?.settle();
    const own = !this.handedOver && !!this.drawn;
    // (Drawn anew itself, the same view: the condition of the field still typed in shown by the drawing after it too, as
    // it was; another typed and left without being kept, one that does not read, goes with the drawing)
    const typing = this.ui.typing;
    const typedNow = own && typing ? this.drawn?.typed.peek()[typing.key] : undefined;
    const typedBefore = typing && typedNow !== undefined ? { view: this.drawn!.view.name, typed: { [typing.key]: typedNow } } : undefined;
    const viewBefore = own ? this.drawn?.view.name : undefined;
    // (Nothing drawn before it, its tools none: what they had open let go, as a drawing of no view shows none of it)
    if (!own) Object.assign(this.ui, { filterOpen: false, typing: undefined, menu: undefined });
    const focused = this.focusedItem();
    this.endView();
    this.body = undefined;
    // (Its first drawing by what is there already, its database's data held and the settings as last read, so the
    // block is drawn before the next frame: read anew after it, drawn again only where that differs)
    const quick = this.drewOnce ? undefined : await this.readQuickly();
    // (All it reads read before what shows is taken away: what was drawn, or what stands for it, replaced in one step, no
    // frame of it empty)
    const read = quick ?? (await this.readAll(this.options.settings));
    if (this.gone) return;
    this.drewOnce = true;
    await this.showRead(read, own, focused, doc, typedBefore, viewBefore);
    // (The settings of every view on read and kept, nothing awaited: a view picked, written into the block, is drawn by
    // the place drawn for it before the next frame too)
    if (read.data) void Promise.all(read.on.map((view) => this.settingsOf(view, remembering(this.options.settings)))).catch(() => {});
    if (!quick) return;
    const now = await this.readAll(this.options.settings);
    if (this.gone || sameRead(now, quick)) return;
    return this.present();
  }

  /** What a drawing reads, the settings read through `settings` */
  private async readAll(settings: Pick<Settings, "get">): Promise<Read> {
    const data = await this.read();
    const on = await this.viewsOn(remembering(settings));
    const named = this.options.state.get(VIEW_KEY);
    const view = typeof named === "string" ? on.find((one) => one.name === named) : on[0];
    const viewSettings = data && view ? await this.settingsOf(view, remembering(settings)) : undefined;
    const size = data && view ? await pageSize(remembering(settings)) : 0;
    return { data, on, named, view, settings: viewSettings, size };
  }

  /** What a drawing reads as it is there already (its database's data held, the settings as last read); none where any is not */
  private async readQuickly(): Promise<Read | undefined> {
    const told = this.data.state.peek();
    if (!told?.data) return undefined;
    const settings = remembered(this.options.settings);
    try {
      const on = await this.viewsOn(settings);
      const named = this.options.state.get(VIEW_KEY);
      const view = typeof named === "string" ? on.find((one) => one.name === named) : on[0];
      const viewSettings = view ? await this.settingsOf(view, settings) : undefined;
      const size = view ? await pageSize(settings) : 0;
      // (What it shows is what it read: told of it, nothing to follow)
      this.seen = told;
      return { data: told.data, on, named, view, settings: viewSettings, size };
    } catch (error) {
      if (error === MISSED) return undefined;
      throw error;
    }
  }

  /**
   * What was read shown: the bar, the tools and the view, the view drawn into its body as the body is drawn (in the
   * same step: nothing sees it empty); once drawn, its tools as they were open, its scroll and focus put back
   */
  private async showRead({ data, on, named, view, settings, size }: Read, own: boolean, focused: ReturnType<DatabasePlace["focusedItem"]>, doc: Document, typedBefore?: { readonly view: string; readonly typed: Readonly<Record<string, string>> }, viewBefore?: string): Promise<void> {
    this.on = on;
    // (Another view picked: the field typed in was the view's before, its text and the condition it shows none of this one's)
    if (own && viewBefore !== undefined && viewBefore !== view?.name) this.ui.typing = undefined;
    this.notes.value = [];
    this.notesAfter.value = false;
    this.tools.value = undefined;
    if (!data) {
      this.shown.value = undefined;
      return this.note(`No database "${this.options.database}"`);
    }
    // One bar: the database's name and how many items show, quietly, then the view shown (its picker), the tools
    // at its end (a note, not a heading: a heading over it is the page's own, written in its markdown)
    const body = ++this.bodies;
    const bodyRef = (element: HTMLDivElement | null) => {
      if (!element || body !== this.bodies) return;
      this.body = element;
      // (A scroll does not bubble: caught on its way down)
      element.addEventListener("scroll", (event) => this.keepScroll(event.target), { capture: true, passive: true });
    };
    const shown = { name: data.database.name, count: String(data.items.length), picker: this.switcher(doc, on, view?.name), body, bodyRef, view: null };
    if (!view || !settings) {
      this.shown.value = shown;
      this.mount();
      return this.note(typeof named === "string" ? `No view "${named}" is on here: pick one above` : "No view is on: turn one on in the settings");
    }
    const drawn: Drawn = Object.assign(drawnView(view, data, size, typedBefore && typedBefore.view === view.name ? typedBefore.typed : undefined), { view });
    this.drawn = drawn;
    const made = placeHost({ options: this.options, icons: this.icons, media: this.media, data: this.data, refresh: () => this.refresh(), render: () => this.render(), pressed: () => this.pressedMore(drawn), openerOf: () => this.openerOf() }, drawn, settings);
    drawn.made = made;
    const { host } = made;
    const tools = new PlaceTools(this.toolsPlace(), host, view, () => drawn.source.peek(), (key, condition) => {
      // (Shown so already: nothing drawn anew, its tools then showing the field as typed again, which would draw it again)
      if (drawn.ended || drawn.typed.peek()[key] === condition) return false;
      // (Drawn in the place's turn, as its data are: not at the key itself, its tools' badge with it)
      void this.queue(async () => {
        if (this.gone || drawn !== this.drawn || drawn.typed.peek()[key] === condition) return;
        const focused = this.focusedItem();
        drawn.typed.value = { ...drawn.typed.peek(), [key]: condition };
        drawn.tools?.sync();
        await this.settle(drawn, focused);
      });
      return true;
    }, (menu) => view.menu?.(made.host, viewMenuBuilder(menu)));
    drawn.tools = tools;
    this.tools.value = tools;
    // The view drawn in its body as the body is drawn, in the same step (nothing sees it empty): once per group where it
    // is grouped by the place, each group in a frame of its own
    const grouping = groupingOf(view, host);
    drawn.grouped = groupingKey(view, host);
    const content = grouping
      ? h(Grouped, { view, made, property: grouping, sources: drawn.sources })
      : h(ViewFrame, { label: view.label, sources: drawn.sources }, h(view.component, { host: made.host }));
    this.shown.value = { ...shown, view: content };
    // (Its count and controls as the view's state has them, over what was shown first)
    tools.sync();
    this.mount();
    // (The bar and the view's body drawn, the view in it: the tools' buttons and fields are there)
    await drawnNow();
    if (this.gone || this.drawn !== drawn) return;
    // (The module's tool pressed has the focus again, drawn anew: the keys go on from there)
    if (this.pressedTool !== undefined) {
      tools.focusTool(this.pressedTool);
      this.pressedTool = undefined;
    }
    if (own) {
      if (!this.handedOver) await tools.restore(this.ui);
    } else if (!this.tookOver && this.options.takeOver) {
      // The place before it for this block: what it had open, once this one is in the page (SilverBullet renders a block twice,
      // one element never put in the page: that one asks nothing)
      this.tookOver = true;
      whenInPage(this.options.element, () => {
        // (Drawn anew meanwhile, its first drawing's read anew differing: shown by the drawing there is now, or the next)
        if (this.gone) return;
        const kept = this.options.takeOver?.();
        if (!kept) return;
        // (Taken itself: over the window as this one is now, put so where the one before was; where its items were
        // opened from that one's, else this one's)
        const wanted = kept.overWindow;
        kept.overWindow = this.ui.overWindow;
        kept.opener ??= this.ui.opener;
        this.ui = kept;
        kept.opener?.follow(() => this.openedView());
        // (Shown as it was open first, then over the window: drawn anew then, it shows what it took)
        void (this.drawn?.tools?.restore(kept) ?? Promise.resolve()).then(() => (wanted ? this.setOverWindow(true) : undefined));
      });
    }
    if (this.gone || this.drawn !== drawn) return;
    this.putScroll();
    this.focusLoaded();
    this.focusAgain(focused);
  }

  /**
   * The item whose element has the focus in the view (a row, a card, a bar: `data-item`) and its group, kept as the view
   * is drawn anew (a change shown, the index catching up with a write), which replaces that element
   */
  private focusedItem(): { readonly item: string; readonly group: string } | undefined {
    const active = this.options.element.ownerDocument.activeElement;
    if (!this.body || !(active instanceof HTMLElement) || !this.body.contains(active)) return undefined;
    const element = active.closest<HTMLElement>("[data-item]");
    const item = element?.dataset.item;
    if (!element || item === undefined) return undefined;
    return { item, group: element.dataset.inGroup ?? element.closest<HTMLElement>("[data-group]")?.dataset.group ?? "" };
  }

  /**
   * The focus back on the item that had it before the view was drawn anew, where it went nowhere else meanwhile; not on
   * a device worked by a finger (no keys go on from it, and the focus in the page's editor scrolls it to its cursor)
   */
  private focusAgain(focused: { readonly item: string; readonly group: string } | undefined): void {
    if (!focused) return;
    const doc = this.options.element.ownerDocument;
    if (byTouch(doc.defaultView)) return;
    const active = doc.activeElement;
    if (active && active !== doc.body && active.isConnected) return;
    this.focusItem(focused.item, focused.group, { scroll: false });
  }

  /** Where its items are opened from: one for the place, made as the first is */
  private openerOf(): PlaceOpener {
    return (this.ui.opener ??= new PlaceOpener(() => this.openedView()));
  }

  /** The view shown, as an item opened from it sees it (its label, the properties it hides); none where none is drawn */
  private openedView(): OpenedView | undefined {
    const drawn = this.drawn;
    if (this.gone || !drawn?.made || drawn.ended) return undefined;
    return { label: drawn.view.label, hidden: drawn.made.host.look.peek().hiddenProperties };
  }

  /**
   * The first item a Load more drew has the focus, once drawn, for the keys to go on from there; let go where the user
   * has gone on elsewhere meanwhile, and on a device worked by a finger (no keys: the focus in the page's editor makes it
   * scroll to its cursor)
   */
  private focusLoaded(): void {
    const limit = this.drawn?.limit;
    if (!limit) return;
    const doc = this.options.element.ownerDocument;
    takeFocus(limit, (focus) => {
      if (byTouch(doc.defaultView)) return true;
      // (The button pressed is gone with its drawing: the focus on the body, or still on something of the view's)
      const active = doc.activeElement;
      const free = !active || active === doc.body || !active.isConnected || (!!this.body?.contains(active) && !typingIn(doc));
      return !free || this.focusItem(focus.item, focus.group);
    });
  }

  /** An item drawn given the focus (itself where it takes it, else what it holds that does), in `group` where given: whether it is drawn */
  private focusItem(key: string, group = "", { scroll = true }: { readonly scroll?: boolean } = {}): boolean {
    if (!this.body) return false;
    // (In its group, where the view draws it in one, or among rows marked as of it (a timeline's): an item of several
    // values may be in another group too)
    const item = `[data-item="${CSS.escape(key)}"]`;
    const escaped = CSS.escape(group);
    const element = group
      ? (this.body.querySelector<HTMLElement>(`[data-group="${escaped}"] ${item}`) ?? this.body.querySelector<HTMLElement>(`${item}[data-in-group="${escaped}"]`))
      : this.body.querySelector<HTMLElement>(item);
    if (!element) return false;
    const target = element.matches("button, a, [tabindex]") ? element : (element.querySelector<HTMLElement>("button, a, [tabindex]") ?? element);
    target.focus({ preventScroll: !scroll });
    return true;
  }

  /** The key a view's scroll is kept by */
  private scrollKey(): string | undefined {
    return this.drawn ? `${this.options.database}\u0000${this.drawn.view.name}` : undefined;
  }

  /** A box's path under the body: its child indexes, from the body down ("" the body itself) */
  private pathOf(box: Element): string | undefined {
    const at: number[] = [];
    for (let one: Element | null = box; one && one !== this.body; one = one.parentElement) {
      if (!one.parentElement) return undefined;
      at.unshift([...one.parentElement.children].indexOf(one));
    }
    return at.join(".");
  }

  private boxAt(path: string): HTMLElement | undefined {
    let one: Element | undefined = this.body;
    for (const index of path ? path.split(".").map(Number) : []) one = one?.children[index];
    return one instanceof HTMLElement ? one : undefined;
  }

  /** Where a box the user scrolled is, kept for the view (a box out of the page is left as kept; not while the view is put back: what it reports then is where it could go, laid out or not) */
  private keepScroll(box: EventTarget | null): void {
    const key = this.scrollKey();
    if (this.puttingBack || !key || !this.body?.isConnected || !(box instanceof HTMLElement) || !this.body.contains(box)) return;
    // (A box whose scroll its view keeps itself, its own way: marked so)
    if (box.hasAttribute("data-own-scroll")) return;
    const path = this.pathOf(box);
    if (path === undefined) return;
    const kept = scrolled.get(key) ?? new Map<string, readonly [number, number]>();
    kept.set(path, [box.scrollLeft, box.scrollTop]);
    scrolled.set(key, kept);
  }

  /** The view's boxes scrolled where they were kept, now and once laid out (a block the editor puts in the page after it is drawn) */
  private putScroll(): void {
    const key = this.scrollKey();
    const kept = key ? scrolled.get(key) : undefined;
    if (!kept) return;
    // (Its own copy: a box scrolled by `put` before it is laid out reports where it could go, kept meanwhile)
    const wanted = [...kept];
    const put = () => {
      if (key !== this.scrollKey()) return;
      for (const [path, [left, top]] of wanted) {
        const box = this.boxAt(path);
        if (!box) continue;
        if (box.scrollLeft !== left) box.scrollLeft = left;
        if (box.scrollTop !== top) box.scrollTop = top;
      }
    };
    const view = this.options.element.ownerDocument.defaultView;
    this.puttingBack = true;
    put();
    view?.requestAnimationFrame(() => {
      put();
      // (The scroll events of what was put back come before the next frame: the user's after it)
      view.requestAnimationFrame(() => (this.puttingBack = false));
    });
    if (!view) this.puttingBack = false;
  }

  /**
   * Its database's data read anew (with every other place's of it: core/data.ts) to be shown: what it leaves is the
   * drawing's to show, told of it nothing to follow
   */
  private async read(): Promise<Data | undefined> {
    try {
      return await this.data.read();
    } catch (error) {
      this.failed = this.data.state.peek();
      throw error;
    } finally {
      this.seen = this.data.state.peek();
    }
  }

  /** The views registered and on (`silverware.database.views.<view>.enabled`) */
  private async viewsOn(settings: Pick<Settings, "get">): Promise<ViewDefinition[]> {
    const on: ViewDefinition[] = [];
    for (const view of this.options.views.all()) if ((await settings.get(viewSettingPath(view.name, "enabled"), true)) !== false) on.push(view);
    return on;
  }

  private async settingsOf(view: ViewDefinition, settings: Pick<Settings, "get">): Promise<ReadonlyMap<string, unknown>> {
    const values = new Map<string, unknown>();
    for (const setting of view.settings ?? []) values.set(setting.key, await settingValue(settings, setting, viewSettingPath(view.name, setting.key)));
    return values;
  }

  /**
   * The view shown, a button: its icon, its label and a mark of a list (none
   * shown: Pick a view); pressed, the views on in a menu (the shared one, as
   * Sort and ⋯), the one shown checked, a view picked shown
   */
  private switcher(doc: Document, views: readonly ViewDefinition[], current: string | undefined): PickerShown {
    const shown = views.find((view) => view.name === current);
    // (None on: nothing to pick, said why)
    const title = shown ? `View: ${shown.label} (pick another)` : views.length ? "Pick a view" : "No view is on: turn one on in the settings";
    // (Its menu under it from its left edge: the picker is at the bar's start, the tools' menus open from their right one)
    const menu = new ToolMenu(
      doc,
      () => "Views",
      () => views.map((view): MenuEntry => ({ kind: "item", label: view.label, icon: definedIconMarkup(this.icons, view.icon, "swd-own"), checked: view.name === current, run: () => void (view.name === current ? undefined : this.show(view.name)) })),
      { align: "start" },
    );
    this.picker = menu;
    return { shown: shown && { name: shown.name, label: shown.label, icon: definedIconMarkup(this.icons, shown.icon, "swd-own") }, title, disabled: !views.length, menu };
  }

  /** Another view picked: written into the place's state, drawn */
  private async show(name: string): Promise<void> {
    if (this.drawn && !this.drawn.ended && this.drawn.view.name === name) return;
    await this.options.state.set({ [VIEW_KEY]: name });
    await this.render();
  }

  private endView(): void {
    this.picker?.close();
    this.picker = undefined;
    const drawn = this.drawn;
    this.drawn = undefined;
    if (!drawn) return;
    drawn.ended = true;
    drawn.tools?.stop();
    // What it drew stays until the place is drawn anew, taking no presses meanwhile: its writes would go on, unseen
    this.body?.setAttribute("inert", "");
  }

  private note(text: string): void {
    if (!this.body) this.notesAfter.value = true;
    this.notes.value = [...this.notes.peek(), text];
    this.mount();
  }
}

/** `run` once `element` is in the page: at once after this task, else in one of the next frames (a block the editor puts in the page after it is drawn); never where it is not */
function whenInPage(element: HTMLElement, run: () => void, frames = 20): void {
  queueMicrotask(() => {
    if (element.isConnected) return run();
    const view = element.ownerDocument.defaultView;
    if (!view || frames <= 0) return;
    view.requestAnimationFrame(() => whenInPage(element, run, frames - 1));
  });
}
