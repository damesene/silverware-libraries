// Enhances SilverBullet's rendered markdown tables in place: sorting, filtering,
// inline cell editing and row/column editing. Every change to the markdown is
// one write of the page writer's (the markdown store's, store/markdown/): one
// edit of the open page, so undo works as for any other edit.
import { type FeatureName, moduleOnByDefault, SETTINGS, type SettingValue } from "./config.ts";
import { type AdapterFeature, type AddressFrame, CELL_MENU_CHANGES, type Feature, type CellEditor, type RenderedEditor, type TableInfo, type CellHit, type CellRef, type ColumnsMeasure, type ColumnWidths, editorRect, type ClipboardData, type LineDrag, type DragOptions, type HandleLayer, type HandlePlace, type LineMenuBuilder, type LineMenuGroup, type LineMenuTarget, type MarkLayer, type OutlineLayer, type OutlinePiece, type Panel, type PanelAnchor, type PointerTarget, type Side, type RowHold, type PageCommand, type TableBadge, type TableHost, type InsertPlace, type TableLook, type TablePreview, type TableTarget, type WidgetInfo, type WriteOptions, type WriteDocument, type WriteEdit, type WriteResult, type NamingTarget, type KeyedTable, type OtherPages, type PendingEdits, type TableChange } from "./core/feature.ts";
import { type Dialog, type DialogOptions, type Dialogs, tableDialogs } from "./core/dialog.ts";
import { ViewAnchor } from "./core/anchor.ts";
import { placeAtEnd, TableRows } from "./core/rows.ts";
import { CellEditing } from "./core/editor.ts";
import { InsertControls, type PointerAt } from "./core/insert.ts";
import { TableMenu } from "./core/tablemenu.ts";
import { Toolbar } from "./core/toolbar.ts";
import { oncePerFrame } from "./core/frame.ts";
import { watchPress } from "./core/press.ts";
import { heldBounds, innerBox, isShown, overScrollbar, type Rect, scrollParentOf, scrollsInside, shownPart, shownRect, viewBounds } from "./core/geometry.ts";
import { TouchKeyboard } from "./core/touch-keyboard.ts";
import type { EmptyHeaders, TableAdapter } from "./core/adapter.ts";
import { mergeLooks } from "./core/looks.ts";
import { Panels } from "./core/panel.ts";
import { type DragContext, followDrag } from "./core/drag.ts";
import { confirmed } from "../../shared/ask.ts";
import { writingClipboard } from "../../shared/clipboard.ts";
import type { TablePlatform } from "./core/platform.ts";
import type { PageWriter } from "../../shared/pages/writer.ts";
import type { MetadataPart, StoredMetadata, StoredTable, TableEdit, TableRevision } from "./core/store.ts";
import { type AttributePlace, attributeIn, type ModelCell, NO_ATTRIBUTES, sameAttributes, sameCell, type TableModel, withAttributeIn, withAttributesAt } from "../../shared/table/model.ts";
import { HASHTAGS_KEY, nameEmptyHeaders } from "./columns.ts";
import { type AttributeRules, cellWrittenOver, withAttributeRules, withoutNewAttributes } from "./model/rules.ts";
import { type TableData, tableData } from "./tabledata.ts";
import { SourceStore } from "./store/sources.ts";
import { SettingsDialog } from "./settings.tsx";
import { Metadata } from "./core/metadata.ts";
import { NO_SOURCES, type SourceProvider } from "./sources.ts";
import { moduleHost } from "./core/modulehost.ts";
import {
  cellText,
  cellValue,
  sortKeyOf,
  DRAWN_CLASS,
  EDITOR_SELECTOR,
  STAND_IN_CLASS,
  INTERACTIVE_SELECTOR,
  layOutHeaderCell,
  OUT_OF_LINE_CLASS,
  renderedTable,
  UI_CLASS,
} from "./dom.ts";
import { pageMarks, widgetSelector } from "./core/page.ts";
import { overlays, page } from "silverware-core";
import { ICONS } from "./icons.ts";
import type { MenuEntry, MenuNaming } from "./menu.ts";
import { type FloatingMenu, floatingMenu, type FloatingMenuOptions } from "./core/menu.ts";
import { CORE, metaName, metaPins, metaSort, withMetaPins, withMetaSort, writtenName } from "./meta.ts";
import { CELL_NAME_KEY, type CellNameAt, LINE_NAME_KEY, modelCellName, modelCellNames, modelColumnName, modelRowName, modelRowNames, type RowName, withModelName } from "../../shared/table/names.ts";
import { ownMeta } from "./core/metaaccess.ts";
import { reorderRows } from "../../shared/table/ops.ts";
import {
  type CellValues,
  cellValues,
  cycleSort,
  DEFAULT_VIEW,
  type Pins,
  withPins,
  remapColumns,
  type ViewState,
  visibleRows,
  withoutSort,
  withSort,
} from "./view.ts";
import { type TableKey, TableRegister } from "./core/tables.ts";
import { Parts } from "./core/parts.ts";
import { underWindow } from "./core/overwindow.ts";
import { layoutOf } from "../../shared/layout.ts";
import { overWindowOf } from "../../shared/overwindow.ts";
import { deepActiveElement } from "../../shared/shadow.ts";
import type { BoundStore, TableBinding } from "./core/binding.ts";

// The cell editor as features see it, and what it takes to put the cell back

const STOPPED_EVENTS = [
  "keydown",
  "keyup",
  "keypress",
  "beforeinput",
  "input",
  "paste",
  "cut",
  "copy",
  "compositionstart",
  "compositionupdate",
  "compositionend",
] as const;

const SORT_GLYPH = { asc: "▲", desc: "▼", none: "⇅" } as const;

// A sorting is stored (metadata setting) once the clicks have settled
export const STORE_SORT_DELAY_MS = 400;

// Just above a table's header, as far: still the table hovered (its tab is there, and the pointer comes in from above)
const HOVER_ABOVE = 20;

const NOT_SAVED = "Silverware Table: the table changed in the meantime, nothing was saved";

/** A write's change: of the table as the write takes it (the edits held for it in), `read` as the page has it */
type TableWriteChange = (table: TableModel, read: TableModel) => TableModel | undefined;

// The element under the pointer while Ctrl is held in a cell editor (the move cursor, CSS)
const NAVIGATING_CLASS = "swt-navigating-here";


/** What sorting compares of body rows' cells, by row and column: a look's key of its own (data-swt-sort), else the value */
function sortKeys(rows: readonly HTMLTableRowElement[], values: CellValues): (row: number, column: number) => string {
  return (row, column) => {
    const cell = rows[row]?.cells[column];
    return cell ? sortKeyOf(cell, values.value(row, column)) : "";
  };
}

/** Body rows' cell values, each read from its cell when first asked */
function rowsValues(rows: readonly HTMLTableRowElement[], valueOf: (cell: HTMLTableCellElement) => string): CellValues {
  return cellValues(rows.length, (row, column) => {
    const cell = rows[row]?.cells[column];
    return cell ? valueOf(cell) : "";
  });
}

export class Controller implements TableHost {
  private readonly infos = new WeakMap<HTMLElement, WidgetInfo>();
  // The tables enhanced as the page was last scanned: one gone since (another page opened, a table out of CodeMirror's
  // viewport) has the features' layout follow, as what they placed for it (a table's tab) would stay otherwise
  private scanned = new Set<HTMLElement>();
  currentDocument = "";
  // The page's tables as last read (documentTables), kept while its tables are the same (noteDocumentTables)
  private shownDocument: { readonly document: string; readonly tables: readonly StoredTable[] } | undefined;

  // Tables being enhanced: a scan meanwhile waits for it instead of starting again
  private readonly enhancing = new WeakMap<HTMLElement, Promise<void>>();
  // Which table is which (keys for the session; core/tables.ts)
  private readonly register = new TableRegister();
  // The store the open page's tables are kept in: the host's (core/binding.ts)
  private readonly store: BoundStore;
  // The space's sources as tables (the sources module offers them to formulas)
  private readonly sourceStore: SourceStore;
  // The modules' parts for each table (core/parts.ts)
  private readonly parts = new Parts((key) => this.tableFor(key));
  private readonly views = new Map<TableKey, ViewState>();
  // The maximum table height setting, in pixels; 0: no limit
  private maxHeight = 0;
  // The metadata setting, for menus that offer pinning
  private metadataOn = false;
  // What modules offer others (TableHost.offer), by the module's name
  private readonly offers = new Map<FeatureName, object>();
  // What the core keeps in tables, as its host gives it (a module's host gives the module's)
  private readonly coreMeta = ownMeta(CORE, () => this.metadataOn);
  // Whose each module's data is: its name (lowercase)
  private readonly owners = new Map<Feature, string>();
  // The toolbarNames setting: the table's names in its toolbar too, not only in its ⋯ menu (always, or while Shift
  // alone is held: `shiftHeld`)
  private namesShown: "never" | "always" | "shift" = "shift";
  private shiftHeld = false;
  // Sideways scroll of each wide table, carried over to its next rendering
  private readonly scrollLefts = new Map<string, number>();
  // The same for tables taller than the maximum height setting, scrolled inside
  private readonly scrollTops = new Map<string, number>();
  // A table being written stays where it was in the page's view
  private readonly anchor: ViewAnchor;
  private readonly cellEditor: CellEditing;
  // The settings dialog while open, and while it reads the settings to open
  private settingsDialog: SettingsDialog | undefined;
  // A feature's dialog (openDialog)
  private readonly dialogs: Dialogs;
  private settingsOpening = false;
  // Countermeasures to SilverBullet and the on-screen keyboard on touch screens (a workaround, see its file)
  private readonly touchKeyboard: TouchKeyboard;
  private hoverWidget: HTMLElement | undefined;
  private hoverCell: HTMLTableCellElement | undefined;
  // Ctrl held in a cell editor, and the element under the pointer showing the move cursor
  private navigating = false;
  private navigatingAt: HTMLElement | undefined;
  private hideTimer: ReturnType<typeof setTimeout> | undefined;
  // Once per frame (oncePerFrame): looking for tables rendered; what follows scrolling; the features' layout alone
  private readonly queueScan: () => void;
  private readonly queueStickyUpdate: () => void;
  private readonly queueFeaturesLayout: () => void;
  // Set by stop(): work already scheduled then does nothing
  private stopped = false;
  // Rows are being rearranged: a cell editor losing its focus to that is not left
  private movingRows = false;
  // The row being edited (or just added), in the table with `key`: it stays
  // where it is shown until the editor leaves it, so sorting and filters do not
  // move or hide it while it is typed into
  private held: (RowHold & { readonly key: TableKey; readonly row: number }) | undefined;
  private settingsTimer: ReturnType<typeof setTimeout> | undefined;
  private settingsReadAt = 0;
  private readonly sortTimers = new Map<string, ReturnType<typeof setTimeout>>();
  // Tables whose sorting is stored once their cell editor closes
  private readonly sortsWaiting = new Set<string>();
  private warnedIncompatible = false;
  private observer: MutationObserver | undefined;
  private readonly toolbar: Toolbar;
  // Inserting rows and columns: a + on a border of the table, and the border marked
  private readonly insert: InsertControls;
  // Features that keep their own state and work through this controller
  // (core/feature.ts): those turned on, filled in when Silverware Table starts
  private readonly features: AdapterFeature[] = [];
  // The floating elements the core made (floating, panels, menus): what isFloating tells
  private readonly made = new WeakSet<Element>();
  private featuresStarted: Promise<void> | undefined;
  // The modules turned on
  private readonly modulesOn = new Set<FeatureName>();
  // The open menu of a table's toolbar (⋯, at its button) or of cells (at the pointer)
  private readonly tableMenu: TableMenu;
  // When a press was last taken (a cell menu a touch opened, a feature's: takePress): its mouse events after it are no click on the cell
  private pressTakenAt = 0;
  private stopLongPress: (() => void) | undefined;
  // The watch of the host's panels over the page (Silverware Core's `page.panels`), which the controls stay out of (viewBounds)
  private stopPanels: (() => void) | undefined;
  // The page's scrolls followed (Silverware Core's one listener of the window's)
  private stopScroll: (() => void) | undefined;
  private readonly metadata: Metadata;
  // Each table's rows as SilverBullet rendered them, in the document or not
  private readonly rows = new TableRows();
  // What renders the tables (SilverBullet's): what the core asks of the rendering goes through it
  private readonly adapter: TableAdapter;
  // The features' panels (TableHost.panel)
  private readonly panels: Panels;
  // The marks of cells (TableHost.markLayer), by mark: the cells of each table that have it
  private readonly markLayers = new Map<string, Map<string, readonly CellRef[]>>();
  // The outlines (TableHost.outlineLayer) and handles (handleLayer) shown, by layer: in which table, where
  private readonly outlines = new Map<
    string,
    { readonly pieces: (sides: readonly Side[]) => readonly OutlinePiece[]; at?: { readonly key: TableKey; readonly rows: readonly number[]; readonly columns: readonly [number, number] } }
  >();
  private readonly handleLayers = new Map<string, { at?: { readonly key: TableKey; readonly places: readonly HandlePlace[] } }>();
  private readonly dragContext: DragContext;
  // The tables marked (TableHost.tableMark), by mark
  private readonly tableMarks = new Map<string, Set<string>>();

  constructor(
    readonly doc: Document,
    public platform: TablePlatform,
    // The page writer the binding made over the platform, the store's alone (shared/pages/)
    private pages: PageWriter,
    // What the host binds the core to: its rendering's adapter, the features in their order (core/binding.ts)
    private readonly binding: TableBinding,
    // The sources of the space the host gives (the sources module offers them to formulas)
    sources: SourceProvider = NO_SOURCES,
  ) {
    this.sourceStore = new SourceStore(sources, this.register);
    this.store = binding.store({
      platform: () => this.platform,
      writer: () => this.pages,
      register: this.register,
      setting: (name) => this.setting(name),
      beforeWrite: (text, span, edit) => this.beforeWrite(text, span, edit),
    });
    this.adapter = binding.adapter(
      doc,
      this.rows,
      {
        platform: () => this.platform,
        infoOf: (widget) => this.infos.get(widget),
        rowNeeded: (info, row) => this.rowNeeded(info, row),
        holdInDocument: (info, row) => this.holdInDocument(info, row),
        floating: (className, testId) => this.floating("div", className, testId),
        place: (element, left, top) => this.place(element, left, top),
        columnsResized: (info) => {
          this.tableResized(info);
          for (const feature of this.features) feature.columnsResized?.(info);
        },
      },
      this.store,
    );
    this.dragContext = {
      doc,
      targetOf: (target) => this.targetOf(target),
      targetAt: (x, y) => this.targetOf(null, { x, y }),
      tableFor: (key) => this.tableFor(key),
      cellNear: (info, x, y) => this.adapter.cellNear(info, x, y),
      scrollNear: (info, x, y, sideways) => this.adapter.scrollNear(info, x, y, sideways),
      pageMark: (mark, on) => this.adapter.pageMark(mark, on),
    };
    this.panels = new Panels({
      doc,
      floating: (className, testId) => this.floating("div", className, testId),
      place: (element, left, top) => this.place(element, left, top),
      anchorRect: (anchor) => this.anchorRect(anchor),
      view: (anchor) => {
        const active = this.cellEditor.active;
        const info = anchor.kind === "cell" ? this.tableFor(anchor.key) : anchor.kind === "editor" && active ? this.infos.get(active.widget) : undefined;
        return this.adapter.pageView(info);
      },
    });
    this.dialogs = tableDialogs(doc);
    this.anchor = new ViewAnchor(doc, (key) => this.widgetForKey(key));
    this.metadata = new Metadata(this);
    this.cellEditor = new CellEditing(this, {
      features: this.features,
      isolate: (element) => this.isolate(element),
      endHover: () => this.hoverEdited(),
      movingRows: () => this.movingRows,
      dialogOpen: () => this.dialogs.isOpen && !this.dialogs.isPeeking,
      holdRow: (widget, info, row) => this.holdRow(widget, info, row),
      releaseRow: () => this.releaseRow(),
      editingEnded: (widget) => this.editingEnded(widget),
      // Its table has the focus: the dots of the +
      editingStarted: () => this.queueDots(),
      fieldClosing: (field) => this.touchKeyboard.keepKeyboard(field),
      navigating: (on) => {
        this.navigating = on;
        this.markNavigating();
      },
    });
    this.touchKeyboard = new TouchKeyboard({
      doc,
      tableOf: (target) => this.enhancedWidgetOf(target)?.[0],
      // (Over the page: Silverware Core's overlays, a dialog's, a menu's, a side panel's; the table's own floating parts)
      over: (element) => overlays.at(element) !== undefined || this.isFloating(element),
      editing: () => this.cellEditor.active !== undefined,
      editingCell: () => this.cellEditor.active?.cell,
      revealEditing: () => this.cellEditor.revealActive(),
      placeEditing: () => this.cellEditor.placePopup(),
      // The cell being edited wins over keeping a table written in its place:
      // the keyboard shows as the next cell opens after a write (Enter)
      viewResized: () => this.anchor.drop(),
    });
    this.tableMenu = new TableMenu((title, entries, options) => this.floatingMenu(title, entries, options), () => [this.toolbar.element]);
    this.toolbar = new Toolbar({
      host: this,
      menu: this.tableMenu,
      hovered: () => this.hoverWidget,
      stopped: () => this.stopped,
      buttons: (_widget, info) => this.features.flatMap((feature) => feature.toolbarButtons?.(info) ?? []),
      current: (widget, info) => this.current(widget, info),
      applySort: (widget, info) => void this.applySort(widget, info),
      showSource: (info) => void this.showSource(info),
      openSettings: () => void this.openSettings(),
      deleteTable: (info) => void this.deleteTable(info),
      namesShown: () => this.namesShown === "always" || (this.namesShown === "shift" && this.shiftHeld),
      placed: (widget) => {
        if (!this.stopped) for (const feature of this.features) feature.toolbarPlaced?.(widget);
      },
    });
    this.insert = new InsertControls({
      host: this,
      hovered: () => ({ widget: this.hoverWidget, cell: this.hoverCell }),
      hoverTable: (widget) => {
        if (this.hoverWidget === widget) return;
        this.hoverWidget = widget;
        // Hovered as the pointer came over it: its toolbar shows
        const info = this.infos.get(widget);
        if (info) this.toolbar.show(widget, info);
      },
      hoverAt: (widget, info, cell) => this.hoverAt(widget, info, cell),
      pointer: () => this.lastPointer,
      busy: () => this.pointerBusy(),
      menuOpen: () => this.tableMenu.kind !== undefined,
      floatingButton: (className, testId, title, icon) => this.floatingButton(className, testId, title, icon),
    });
    this.queueUncover = oncePerFrame(doc, () => this.uncover());
    this.queueScan = oncePerFrame(doc, () => {
      void this.scan();
      // The page changed (e.g. the Configuration Manager opened or closed): settings may have too
      this.queueSettingsRefresh();
    });
    this.queueStickyUpdate = oncePerFrame(doc, () => this.followLayout());
    this.queueDots = oncePerFrame(doc, () => {
      if (!this.stopped) this.insert.showDots();
    });
    this.queueFeaturesLayout = oncePerFrame(doc, () => {
      if (!this.stopped) for (const feature of this.features) feature.layoutChanged?.();
    });
  }

  /** The platform made anew (Space Lua loaded again: the core's host and the table's own handed over anew), its page writer with it */
  setPlatform(platform: TablePlatform, pages: PageWriter): void {
    this.platform = platform;
    this.pages = pages;
    this.registerLayout();
  }

  /**
   * The tables registered with Silverware Layout, where its API is handed over (else nothing): it lays them out at the
   * width their metadata keeps. Again with each platform (Space Lua loaded again): a provider of the same name replaces it
   */
  private registerLayout(): void {
    layoutOf(this.platform.layout).register(
      this.binding.layoutProvider({
        // (Read, not taken: its observer may see a table rendered anew before the core's, which takes it)
        renderedRows: (table) => this.rows.readRows(table),
        tableOf: (widget) => {
          const info = this.infos.get(widget);
          return info && { key: info.key, revision: info.revision };
        },
        write: (table, change) => this.writeTable(table, change),
        metadataOn: () => this.metadataOn,
      }),
    );
  }

  start(): void {
    const win = this.doc.defaultView!;
    this.registerLayout();
    // Before the controller's own listeners: a press that opens a cell's editor holds it in view after it ends the hold
    this.touchKeyboard.start();
    win.addEventListener("mousedown", this.onMouseDown, true);
    win.addEventListener("click", this.onClick, true);
    win.addEventListener("contextmenu", this.onContextMenu, true);
    win.addEventListener("pointerdown", this.onPointerDown, true);
    win.addEventListener("dblclick", this.onDoubleClick, true);
    // (Started again without a stop: followed once, as a listener added twice was)
    this.stopScroll?.();
    this.stopScroll = page.onScroll(this.doc, this.onScroll);
    win.addEventListener("keydown", this.onKeyDown, true);
    win.addEventListener("keyup", this.onKeyUp, true);
    win.addEventListener("copy", this.onClipboard, true);
    win.addEventListener("cut", this.onClipboard, true);
    win.addEventListener("blur", this.onBlur);
    this.doc.addEventListener("pointermove", this.onPointerMove, { passive: true });
    this.doc.addEventListener("mousemove", this.onMouseMove, { passive: true });
    this.doc.addEventListener("pointerout", this.onPointerOut, { passive: true });
    win.addEventListener("mouseup", this.onMouseUp, true);
    // The user scrolls: a table written is no longer kept in its place
    win.addEventListener("wheel", this.anchor.drop, { capture: true, passive: true });
    win.addEventListener("touchstart", this.anchor.drop, { capture: true, passive: true });

    this.observer = new MutationObserver((records) => {
      this.tablesAdded(records);
      this.queueScan();
    });
    this.observer.observe(this.doc.body, { childList: true, subtree: true });
    // A panel of SilverBullet's opened over the page (its space tree) scrolls and resizes nothing: the controls placed
    // again, out of it, as the core's page tells it (not as the subscription starts: nothing has moved then)
    let panelsSeen = false;
    this.stopPanels = page.panels.changed.subscribe(() => {
      if (panelsSeen) this.queueStickyUpdate();
      panelsSeen = true;
    });
    this.featuresStarted = this.startFeatures();
    void this.scan();
    void this.refreshSettings();
  }

  /**
   * Creates and starts the features, but the modules turned off
   * (`silverware.table.modules.<name>.enabled`). Read once: a change applies when the
   * page is loaded again.
   */
  private async startFeatures(): Promise<void> {
    const all = this.binding.features(this.metadata, this.sourceStore, this.store);
    const enabled = await Promise.all(all.map(({ name }) => (name ? this.featureEnabled(name) : true)));
    if (this.stopped) return;
    all.forEach(({ name }, i) => {
      if (name && enabled[i]) this.modulesOn.add(name);
    });
    // A module with parts for tables as one feature: its hooks about a table go to that table's part
    // Each module with a host of its own (one per name: the sheet's two parts share theirs)
    const hosts = new Map<FeatureName, TableHost>();
    const own = (name: FeatureName) => ({ offer: (api: object) => void this.offers.set(name, api), ...ownMeta(name.toLowerCase(), () => this.metadataOn) });
    const hostOf = (name: FeatureName) => hosts.get(name) ?? hosts.set(name, moduleHost<TableHost>(this, own(name))).get(name)!;
    const features = all
      .filter((_, i) => enabled[i])
      .map(({ name, create }) => {
        const feature = this.parts.routed(create(name ? hostOf(name) : this));
        if (name) this.owners.set(feature, name.toLowerCase());
        return feature;
      });
    this.features.push(...features);
    for (const feature of features) feature.start?.();
  }

  private async featureEnabled(name: FeatureName): Promise<boolean> {
    try {
      const value = await this.platform.settings.get(`silverware.table.modules.${name}.enabled`, moduleOnByDefault(name));
      return typeof value === "boolean" ? value : moduleOnByDefault(name);
    } catch {
      return moduleOnByDefault(name);
    }
  }

  /** Detaches from the page: listeners, observer and floating controls */
  stop(): void {
    this.stopped = true;
    const win = this.doc.defaultView!;
    win.removeEventListener("mousedown", this.onMouseDown, true);
    win.removeEventListener("click", this.onClick, true);
    win.removeEventListener("contextmenu", this.onContextMenu, true);
    win.removeEventListener("pointerdown", this.onPointerDown, true);
    this.stopLongPress?.();
    this.stopPanels?.();
    delete this.doc.documentElement.dataset.swtPointer;
    win.removeEventListener("dblclick", this.onDoubleClick, true);
    this.stopScroll?.();
    this.stopScroll = undefined;
    win.removeEventListener("keydown", this.onKeyDown, true);
    win.removeEventListener("copy", this.onClipboard, true);
    win.removeEventListener("cut", this.onClipboard, true);
    for (const feature of this.features) feature.stop?.();
    win.removeEventListener("keyup", this.onKeyUp, true);
    win.removeEventListener("blur", this.onBlur);
    this.doc.removeEventListener("pointermove", this.onPointerMove);
    this.doc.removeEventListener("mousemove", this.onMouseMove);
    this.doc.removeEventListener("pointerout", this.onPointerOut);
    win.removeEventListener("mouseup", this.onMouseUp, true);
    // An editor open in its popup (in the page's body) goes too
    this.cellEditor.close();
    win.removeEventListener("wheel", this.anchor.drop, true);
    win.removeEventListener("touchstart", this.anchor.drop, true);
    this.touchKeyboard.stop();
    this.anchor.drop();
    this.observer?.disconnect();
    clearTimeout(this.settingsTimer);
    for (const timer of this.sortTimers.values()) clearTimeout(timer);
    this.tableMenu.close();
    this.toolbar.remove();
    this.insert.remove();
    this.settingsDialog?.close();
    this.dialogs.close();
    this.panels.removeAll();
    this.adapter.stop();
  }

  private onBlur = (): void => {
    this.cellEditor.setNavigating(false);
    this.holdShift(false);
  };

  /**
   * Shift held alone, or no longer (another key with it: Shift+A typed, Shift+click's arrows; let go; the window
   * left): with the toolbarNames setting "shift", the toolbar shows the table's names while it is
   */
  private holdShift(held: boolean): void {
    if (held === this.shiftHeld) return;
    this.shiftHeld = held;
    if (this.namesShown === "shift") this.toolbar.changed();
  }

  /**
   * A cell editor opened: the grips go to the edited cell and stay there while
   * it is edited, so its row's and column's menus are a click away (and on a
   * touch screen, where nothing hovers, the way to them)
   */
  private hoverEdited(): void {
    const active = this.cellEditor.active;
    const info = active && this.infos.get(active.widget);
    if (!active || !info) {
      this.endHover(false);
      return;
    }
    this.hoverCell = active.cell;
    this.cellHovered(active.widget, info, active.cell);
  }

  /** Refreshes the settings at most once a second, the last request always served */
  private queueSettingsRefresh(): void {
    if (this.settingsTimer !== undefined) return;
    const wait = Math.max(0, this.settingsReadAt + 1000 - Date.now());
    this.settingsTimer = setTimeout(() => {
      this.settingsTimer = undefined;
      this.settingsReadAt = Date.now();
      if (!this.stopped) void this.refreshSettings();
    }, wait);
  }

  /**
   * Whether a sorting may be stored in this table: the metadata setting is
   * on, or a sorting is stored already (it may change, its column too, or go)
   */
  private sortStorable(table: TableModel): boolean {
    return this.metadataOn || this.coreMeta.columnAttributes(table, "sort").size > 0;
  }

  /** Asks before a destructive change (in SilverBullet its dialog, else the browser's) */
  async ask(question: string): Promise<boolean> {
    return confirmed(this.platform.ui, question, { destructive: true, win: this.doc.defaultView });
  }

  /** Asks a question answered yes or no, nothing destroyed by the yes (in SilverBullet its dialog, else the browser's) */
  async confirm(question: string): Promise<boolean> {
    return confirmed(this.platform.ui, question, { win: this.doc.defaultView });
  }

  /** Tells the user (a notification); `timeout` 0: shown until closed */
  notify(message: string, type: "info" | "error" = "info", options?: { readonly timeout?: number }): void {
    this.platform.ui.notify(message, { type, ...options });
  }

  /** Opens a reference (a page, a hashtag's page) where the platform opens one */
  navigate(ref: string): void {
    void this.platform.editor.open?.(ref);
  }

  tables(document: string): Promise<readonly StoredTable[] | null> {
    return this.store.tables(document);
  }

  plainMarkdown(table: TableModel, rows: readonly number[], read?: TableModel): string {
    return this.store.plainMarkdown(table, rows, read);
  }

  tableData(info: TableInfo): TableData {
    const place = this.store.placeOf(this.currentDocument, info.key) ?? { from: 0, to: 0 };
    return tableData(info.model, place, this.tableName(info.model));
  }

  /**
   * The other tables the features change with a write, in their order, each feature seeing the page as the ones
   * before it changed it (a table two change: the later one's on the earlier one's); never the written table itself
   */
  private othersWritten(edited: WriteDocument, of: (feature: Feature, edited: WriteDocument) => readonly KeyedTable[] | undefined): { readonly written: Map<TableKey, TableModel>; readonly edited: WriteDocument } {
    const written = new Map<TableKey, TableModel>();
    let editedNow = edited;
    for (const feature of this.features) {
      for (const other of of(feature, editedNow) ?? []) {
        if (other.key === edited.key) continue;
        written.set(other.key, other.model);
        editedNow = { ...editedNow, tables: editedNow.tables.map((t) => (t.key === other.key ? other : t)) };
      }
    }
    return { written, edited: editedNow };
  }

  documentTables(): readonly StoredTable[] {
    return this.shownDocument?.document === this.currentDocument ? this.shownDocument.tables : [];
  }

  /**
   * The open document's tables as read last (by a rendered table's pairing, after a write): the list kept where its
   * tables are the same (their keys and revisions), so a module's state kept for it stays
   */
  private noteDocumentTables(document: string, tables: readonly StoredTable[]): readonly StoredTable[] {
    const kept = this.shownDocument;
    const same = kept?.document === document && kept.tables.length === tables.length && kept.tables.every((table, i) => table.key === tables[i]!.key && table.revision === tables[i]!.revision);
    if (!same) this.shownDocument = { document, tables };
    return tables;
  }

  /** After a write of the open page: its tables as the store has them now */
  private async readDocumentAfterWrite(document: string): Promise<void> {
    this.noteDocumentTables(document, (await this.store.tables(document)) ?? []);
  }

  async documentNameNow(): Promise<string> {
    return this.platform.editor.documentName();
  }

  async replaceTables(document: string, changes: readonly TableChange[]): Promise<WriteResult> {
    // One transaction of the store's: each table written where it is still as read now
    const tables = await this.store.tables(document);
    const edits: TableEdit[] = [];
    for (const { key, change } of changes) {
      const table = tables?.find((one) => one.key === key);
      if (!table) return "failed";
      edits.push({ kind: "write", key, expects: table.revision, model: change(table.model) });
    }
    const report = await this.store.apply(await this.store.plan({ document, edits }));
    return report.written ? "written" : report.skipped ? "failed" : "unchanged";
  }

  storedMetadata(table: TableModel, part: MetadataPart | "all"): StoredMetadata {
    return this.store.metadataOf(table, part);
  }

  withoutStoredMetadata(table: TableModel, part: MetadataPart | "all"): TableModel {
    return this.store.withoutMetadata(table, part);
  }

  get undoEdit(): (() => Promise<void>) | undefined {
    const { editor } = this.platform;
    return editor.undo ? async () => void (await editor.undo!()) : undefined;
  }

  get readsOtherPages(): boolean {
    return !!this.platform.space;
  }

  async pageNames(): Promise<readonly string[]> {
    return (await this.platform.space?.list()) ?? [];
  }

  async configured(path: string, fallback: unknown): Promise<unknown> {
    return this.platform.settings.get(path, fallback);
  }

  otherPages(): OtherPages | undefined {
    for (const feature of this.features) {
      const pages = feature.otherPages?.();
      if (pages) return pages;
    }
    return undefined;
  }

  selectCells(info: WidgetInfo, anchor: CellRef, focus: CellRef): void {
    // Cells selected with no cell edited (a tap selecting one as the edit before is saved): no cell's field is to come,
    // so the keyboard kept up for one goes now, not after its wait
    if (!this.cellEditor.active) this.touchKeyboard.letGoOfKeeper();
    for (const feature of this.features) feature.selectCells?.(info, anchor, focus);
  }

  editCell(info: WidgetInfo, ref: CellRef, how?: "replace" | "select", popup = false): void {
    const widget = this.widgetForKey(info.key);
    const current = widget && this.infos.get(widget);
    const cell = current && this.cellAt(current, ref);
    if (widget && current && cell) this.cellEditor.open(widget, current, cell, how === "select" ? true : undefined, how === "replace", popup ? {} : undefined);
  }

  editBeyond(widget: HTMLElement, info: WidgetInfo, at: CellRef, cell: HTMLTableCellElement, place?: (typed: string) => Promise<WriteResult>): void {
    if (at.row < info.rows && at.column < info.columns) return;
    this.cellEditor.open(widget, info, cell, false, false, undefined, at, place);
  }

  editInPopup(): void {
    this.cellEditor.toPopup();
  }

  selectsCells(): boolean {
    return this.features.some((f) => f.selectCells);
  }

  selectedCells(info: WidgetInfo): readonly CellRef[] {
    for (const feature of this.features) {
      const cells = feature.selected?.(info);
      if (cells) return cells;
    }
    return [];
  }

  moduleOn(name: FeatureName): boolean {
    return this.modulesOn.has(name);
  }

  offer(): void {
    throw new Error("Silverware Table: only a module offers an API (its own host)");
  }

  offered<T extends object>(name: FeatureName): T | undefined {
    return this.offers.get(name) as T | undefined;
  }

  // ---- what tables keep: the core's own, and the names every part reads --------------

  attribute(table: TableModel, key: string, at?: AttributePlace): string | undefined;
  attribute(cell: ModelCell, key: string): string | undefined;
  attribute(table: TableModel | ModelCell, key: string, at?: AttributePlace): string | undefined {
    return "content" in table ? this.coreMeta.attribute(table, key) : this.coreMeta.attribute(table, key, at);
  }

  withAttribute(table: TableModel, key: string, value: string | undefined, at?: AttributePlace): TableModel;
  withAttribute(cell: ModelCell, key: string, value: string | undefined): ModelCell;
  withAttribute(table: TableModel | ModelCell, key: string, value: string | undefined, at?: AttributePlace): TableModel | ModelCell {
    return "content" in table ? this.coreMeta.withAttribute(table, key, value) : this.coreMeta.withAttribute(table, key, value, at);
  }

  attributes(table: TableModel): ReadonlyMap<string, string> {
    return this.coreMeta.attributes(table);
  }

  columnAttributes(table: TableModel, key: string): Map<number, string> {
    return this.coreMeta.columnAttributes(table, key);
  }

  withColumnAttributes(table: TableModel, key: string, values: ReadonlyMap<number, string>): TableModel {
    return this.coreMeta.withColumnAttributes(table, key, values);
  }

  canStore(table: TableModel, key: string, at?: AttributePlace): boolean;
  canStore(cell: ModelCell, key: string): boolean;
  canStore(table: TableModel | ModelCell, key: string, at?: AttributePlace): boolean {
    return "content" in table ? this.coreMeta.canStore(table, key) : this.coreMeta.canStore(table, key, at);
  }

  canName(table: TableModel, target: NamingTarget): boolean {
    if (this.metadataOn) return true;
    switch (target.kind) {
      case "table":
        return this.writtenTableName(table) !== undefined;
      case "row":
        return this.rowName(table, target.row) !== undefined;
      case "cell":
        return this.cellName(table, target.row, target.column) !== undefined;
      case "column":
        return this.columnName(table, target.column) !== undefined;
    }
  }

  canPin(table: TableModel, edge: "top" | "bottom" | "left" | "right"): boolean {
    return this.coreMeta.canStore(table, `pin-${edge}`);
  }

  pinsOf(table: TableModel): Pins {
    return metaPins(table);
  }

  withPins(table: TableModel, pins: Pins): TableModel {
    const was = metaPins(table);
    const edge = (side: keyof Pins) => (pins[side] === was[side] || this.canPin(table, side) ? pins[side] : was[side]);
    return withMetaPins(table, { top: edge("top"), bottom: edge("bottom"), left: edge("left"), right: edge("right") });
  }

  /**
   * The core's step of a write: the pins it sets stored, at the edges they may
   * be stored at (the metadata setting off: only where the table has pins
   * there already); the columns' attributes are on their columns in the model
   */
  private withPinsStored(before: TableModel, after: TableModel, options: Pick<WriteOptions, "pins">): TableModel {
    const { pins } = options;
    if (!pins) return after;
    const kept = metaPins(after);
    const edge = (side: keyof Pins) => (this.coreMeta.canStore(before, `pin-${side}`) ? pins[side] : kept[side]);
    return withMetaPins(after, { top: edge("top"), bottom: edge("bottom"), left: edge("left"), right: edge("right") });
  }

  /**
   * The last step of a write with the metadata setting off: the attributes it
   * would add to a table's columns, rows and cells (model/rules.ts,
   * withoutNewAttributes) are taken off, counted in `taken` (the write's own:
   * writes may run at once), said once the write is made. Checked on the
   * table as its store reads it back once written: a tag typed or pasted into
   * a cell is its content in the model, and an attribute once the page is read
   */
  private asMetadataAllows(before: TableModel, after: TableModel, options: Pick<WriteOptions, "rowMap" | "columnMap">, taken: { n: number }): TableModel {
    if (this.metadataOn) return after;
    const read = this.store.asRead(after);
    const result = withoutNewAttributes(before, read, options.rowMap, options.columnMap, after);
    if (!result.taken) return after;
    taken.n += result.taken;
    // What the check changed taken from it (as read back), the rest as the edit made it (written as read where unchanged)
    const kept = result.table;
    return {
      ...after,
      columns: after.columns.map((column, c) => (kept.columns[c] !== read.columns[c] ? kept.columns[c]! : column)),
      rows: after.rows.map((row, r) => {
        const keptRow = kept.rows[r]!;
        const readRow = read.rows[r]!;
        if (keptRow === readRow) return row;
        return {
          attributes: keptRow.attributes !== readRow.attributes ? keptRow.attributes : row.attributes,
          cells: row.cells.map((cell, c) => (keptRow.cells[c] !== readRow.cells[c] ? keptRow.cells[c]! : cell)),
        };
      }),
    };
  }

  /** Before a write of the open page (the markdown store's hook): the features told (the history marker), what they do after it */
  private async beforeWrite(
    text: string,
    span: { readonly from: number; readonly to: number },
    edit: { readonly from: number; readonly to: number },
  ): Promise<((moved: (position: number, after: boolean) => number) => void) | undefined> {
    const after: ((moved: (position: number, after: boolean) => number) => void)[] = [];
    for (const feature of this.features) {
      const then = await feature.beforeWrite?.(text, span.from, span.to, edit);
      if (then) after.push(then);
    }
    return after.length ? (moved) => after.forEach((then) => then(moved)) : undefined;
  }

  /** Says how many hidden values a write left out (the metadata setting off) */
  private sayTaken(taken: { n: number }): void {
    const { n } = taken;
    if (n) this.notify(`Silverware Table: ${n} new hidden value${n === 1 ? " (a formula, a name) was" : "s (formulas, names) were"} not stored: the Store table metadata setting is off`, "info");
  }

  tableName(table: TableModel): string | undefined {
    return metaName(table);
  }

  tableBadges(info: TableInfo): readonly TableBadge[] {
    return this.features.flatMap((feature) => feature.tableBadges?.(info) ?? []);
  }

  writtenTableName(table: TableModel): string | undefined {
    return writtenName(table);
  }

  withTableName(table: TableModel, name: string | undefined): TableModel {
    return this.coreMeta.withAttribute(table, "name", name);
  }

  columnName(table: TableModel, column: number): string | undefined {
    return modelColumnName(table, column);
  }

  withColumnName(table: TableModel, column: number, name: string | undefined): TableModel {
    return withModelName(table, { column }, name);
  }

  rowName(table: TableModel, row: number): string | undefined {
    return row === 0 ? undefined : modelRowName(table, row);
  }

  withRowName(table: TableModel, row: number, name: string | undefined): TableModel {
    return withModelName(table, { row }, name);
  }

  cellName(table: TableModel, row: number, column: number): string | undefined {
    return row === 0 ? undefined : modelCellName(table, row, column);
  }

  withCellName(table: TableModel, row: number, column: number, name: string | undefined): TableModel {
    return withModelName(table, { row, column }, name);
  }

  rowNames(table: TableModel): readonly RowName[] {
    return modelRowNames(table);
  }

  columnHashtags(table: TableModel, column: number): string | undefined {
    return attributeIn(table.columns[column]?.attributes ?? NO_ATTRIBUTES, CORE, HASHTAGS_KEY);
  }

  withColumnHashtags(table: TableModel, column: number, hashtags: string | undefined): TableModel {
    return withAttributesAt(table, { column }, (attributes) => withAttributeIn(attributes, CORE, HASHTAGS_KEY, hashtags?.trim() || undefined));
  }

  cellNames(table: TableModel): readonly CellNameAt[] {
    return modelCellNames(table);
  }

  tablesChanged(): void {
    for (const feature of this.features) feature.tablesChanged?.();
  }

  /**
   * Deletes a table from the page, asked first (what goes with it: the
   * features' tableDeleteWarning): in one edit, so Ctrl+Z brings it back, with
   * the blank line after it, the other tables the features change for it
   * (otherTablesWritten with no table after: formulas referring to it, a
   * sheet's data handed on) in the same edit. Edits held for it go with it.
   * `unasked`: asked only when something goes with it.
   */
  async deleteTable(shown: TableInfo, options: { readonly unasked?: boolean } = {}): Promise<WriteResult> {
    await this.saveEditing();
    const info = this.tableFor(shown.key) ?? shown;
    const name = metaName(info.model);
    const rows = info.model.rows.length;
    const lost = this.features.flatMap((f) => f.tableDeleteWarning?.(info) ?? []);
    const what = `the table${name ? ` ${name}` : ""} (${rows} ${rows === 1 ? "row" : "rows"})`;
    const question = `Delete ${what} from the page?${lost.length ? ` ${lost.map((l) => l[0]!.toUpperCase() + l.slice(1)).join(". ")}.` : ""} Ctrl+Z brings it back.`;
    if ((!options.unasked || lost.length) && !(await this.ask(question))) return "unchanged";
    try {
      for (const feature of this.features) await feature.prepareWrite?.(info);
      // The page open as its tables are read: what the write writes
      const document = await this.platform.editor.documentName();
      const tables = await this.store.tables(document);
      // By its key (not as last shown: an edit saved just before may not be rendered yet)
      const stored = tables?.find((table) => table.key === info.key);
      if (!tables || !stored) {
        this.notify(NOT_SAVED.replace(", nothing was saved", ", nothing was deleted"), "error");
        return "failed";
      }
      const held = this.features.flatMap((f) => f.pendingEdits?.(info) ?? []);
      const edited: WriteDocument = { tables, read: tables, key: info.key, formulas: (await this.store.pageFormulas(document)) ?? [] };
      // The other tables the features change for it, each seeing the earlier ones' changes
      const others = this.othersWritten(edited, (feature, editedNow) => feature.otherTablesWritten?.(stored.model, undefined, editedNow));
      // The table with the blank line after it (the store's): one edit with the others
      const edits: TableEdit[] = [{ kind: "remove", key: info.key, expects: stored.revision }];
      for (const [key, model] of others.written) edits.push({ kind: "write", key, expects: tables.find((table) => table.key === key)!.revision, model });
      this.hideFloating(true);
      const report = await this.store.apply(await this.store.plan({ document, edits }));
      if (report.skipped) {
        this.notify(`Silverware Table: the table was not deleted (${report.skipped.reason})`, "error");
        return "failed";
      }
      await this.readDocumentAfterWrite(document);
      for (const pending of held) pending.written();
      return "written";
    } catch (e) {
      console.error("Silverware Table: could not delete the table", e);
      this.notify(`Silverware Table: could not delete the table (${String(e)})`, "error");
      return "failed";
    }
  }

  columnDeleteWarnings(info: WidgetInfo, column: number): string[] {
    return this.features.flatMap((f) => f.columnDeleteWarning?.(info, column) ?? []);
  }

  /** The attributes their owners declare a rule for: the modules' bound to their cell's content, the core's names unique */
  private attributeRules(): AttributeRules {
    return {
      boundToContent: this.features.flatMap((f) => (f.boundToContent?.() ?? []).map((key) => ({ owner: this.ownerOf(f), key }))),
      unique: [
        { owner: CORE, key: LINE_NAME_KEY },
        { owner: CORE, key: CELL_NAME_KEY },
      ],
    };
  }

  /** Whose a feature's data is: its module's (by the module's name), else the core's */
  private ownerOf(feature: Feature): string {
    return this.owners.get(feature) ?? CORE;
  }

  tableResized(info: WidgetInfo): void {
    // Pinned columns stick at offsets from the widths of those further out
    this.pinColumns(info);
    this.queueStickyUpdate();
  }

  toolbarChanged(): void {
    this.toolbar.changed();
    // The tables' tabs too, next frame: what the features say a table is (Out of date) changes with it. Only the
    // features' layout: following the hover again (followScroll) hid the toolbar of a table the sheet had just drawn anew
    this.queueFeaturesLayout();
  }

  /**
   * Sorts the rows in the markdown as the view sorts them (the shown values;
   * rows a filter hides too, pinned rows staying where they are), once
   * confirmed, then ends the sorting view: the table now is in that order.
   */
  private async applySort(shownWidget: HTMLElement, shownInfo: WidgetInfo): Promise<void> {
    const view = this.viewOf(shownInfo);
    if (!view.sort) return;
    const name = cellText(shownInfo.table.rows[0]!.cells[view.sort.column]!) || `column ${view.sort.column + 1}`;
    const arrow = view.sort.direction === "asc" ? "\u2191" : "\u2193";
    const question = `Sort the rows in the markdown by ${name} ${arrow}? This changes the order of the rows in the file. Ctrl+Z brings it back.`;
    if (!(await this.ask(question))) return;
    // A sorting still to be stored would undo this
    clearTimeout(this.sortTimers.get(shownInfo.key));
    this.sortTimers.delete(shownInfo.key);
    this.sortsWaiting.delete(shownInfo.key);
    const [widget, info] = this.current(shownWidget, shownInfo);
    const rows = this.bodyRows(info);
    const values = rowsValues(rows, cellValue);
    const { top, bottom } = info.pins;
    const middle = visibleRows(values, withPins(view, info.pins), undefined, sortKeys(rows, values));
    const order = [
      ...rows.slice(0, top).map((_, i) => i + 1),
      ...middle.map((i) => i + 1),
      ...rows.slice(rows.length - bottom).map((_, i) => rows.length - bottom + i + 1),
    ];
    this.views.set(info.key, withoutSort(view));
    const position = new Map(order.map((row, i) => [row, i + 1]));
    await this.writeTable(info, (t) => withMetaSort(reorderRows(t, order), undefined), {
      rowMap: (r) => (r === 0 ? 0 : position.get(r)),
    });
    this.focusEditor(widget);
  }

  /**
   * The view a table's metadata stored ends with the metadata, so the rows
   * show as written: forgotten, so Ctrl+Z (the metadata back) shows it again
   */
  forgetStoredView(key: TableKey): void {
    clearTimeout(this.sortTimers.get(key));
    this.sortTimers.delete(key);
    this.sortsWaiting.delete(key);
    this.views.delete(key);
    for (const feature of this.features) feature.viewForgotten?.(key);
  }

  /**
   * The table as rendered now: a write (e.g. of a stored sorting) re-renders
   * it, so controls made for the earlier rendering look it up when used
   */
  private current(widget: HTMLElement, info: WidgetInfo): [HTMLElement, WidgetInfo] {
    const now = this.widgetForKey(info.key);
    const nowInfo = now && this.infos.get(now);
    return now && nowInfo ? [now, nowInfo] : [widget, info];
  }

  /** Re-reads settings the view depends on, and re-applies the views if they changed */
  private async refreshSettings(): Promise<void> {
    const maxHeight = await this.setting("maxHeight");
    this.metadataOn = await this.setting("metadata");
    this.cellEditor.selectOnClick = await this.setting("selectOnClick");
    const namesShown = await this.setting("toolbarNames");
    if (namesShown !== this.namesShown) {
      this.namesShown = namesShown;
      this.toolbar.changed();
    }
    if (this.stopped || maxHeight === this.maxHeight) return;
    this.maxHeight = maxHeight;
    for (const widget of Array.from(this.doc.querySelectorAll<HTMLElement>(`${widgetSelector()}.swt-table`))) {
      const info = this.infos.get(widget);
      if (info && renderedTable(widget) === info.table) this.applyView(widget, info);
    }
    this.queueStickyUpdate();
  }

  rearranged(info: WidgetInfo): boolean {
    return !!this.viewOf(info).sort || this.features.some((f) => f.hidesRows?.(info));
  }

  // ---- discovering rendered tables --------------------------------------

  /**
   * Tables SilverBullet just put into the page (a mutation observer's callback
   * runs before the browser lays them out): their rows kept, and the features
   * told, so they may take rows out of the document before they cost a layout
   */
  private tablesAdded(records: readonly MutationRecord[]): void {
    // (The binding told of each too, whatever modules are on: SilverBullet's binding marks it a widget of ours, which
    // Silverware Core keeps from SilverBullet's widget menu and its taking its editor for focused; its rows taken and its
    // look given only for the modules that want them)
    const watched = this.features.some((f) => f.tableAdded || f.tableLook);
    if (!this.binding.tableFound && !watched) return;
    for (const record of records) {
      for (const node of Array.from(record.addedNodes)) {
        if (!(node instanceof HTMLElement)) continue;
        // Inside a table: its own content (Silverware Table's decorations), not a new table
        const tables = node instanceof HTMLTableElement ? [node] : node.closest("table") ? [] : Array.from(node.getElementsByTagName("table"));
        for (const table of tables) {
          const widget = table.closest<HTMLElement>(widgetSelector());
          if (!widget || this.rows.knows(table) || this.ownTable(widget)) continue;
          this.binding.tableFound?.(widget);
          if (!watched) continue;
          const rows = this.rows.renderedRows(table);
          // How it looks as a whole, from its metadata as rendered, before the browser lays it out
          this.binding.markRendered(widget, rows, (table) => this.tableLook(table));
          for (const feature of this.features) feature.tableAdded?.(widget, table, rows);
        }
      }
    }
  }

  /** A table in one of Silverware Table's floating elements (a theme's preview in a menu), or a stand-in: not one of the page's */
  private ownTable(widget: HTMLElement): boolean {
    return this.isFloating(widget) || widget.classList.contains(STAND_IN_CLASS);
  }

  /** Enhances every rendered table that is not enhanced yet */
  async scan(): Promise<void> {
    if (this.stopped) return;
    // Tables are enhanced by the features that are on
    await this.featuresStarted;
    if (this.stopped) return;
    const pending: Promise<void>[] = [];
    for (const widget of Array.from(this.doc.querySelectorAll<HTMLElement>(widgetSelector()))) {
      const table = renderedTable(widget);
      if (!table || table.rows.length === 0 || this.ownTable(widget)) continue;
      // (A table drawn before Silverware Table started, never told added: told now; marked again, nothing changes)
      this.binding.tableFound?.(widget);
      if (this.infos.get(widget)?.table === table || widget.dataset.swtUnsupported) continue;
      pending.push(this.enhance(widget, table));
    }
    await Promise.all(pending);
    const shown = new Set(this.enhancedWidgets());
    if ([...this.scanned].some((widget) => !shown.has(widget))) {
      this.queueFeaturesLayout();
      // The table with the focus may be among them: its dots go
      this.queueDots();
    }
    this.scanned = shown;
  }

  private enhance(widget: HTMLElement, table: HTMLTableElement): Promise<void> {
    const running = this.enhancing.get(widget);
    if (running) return running;
    const done = this.enhanceNow(widget, table).finally(() => this.enhancing.delete(widget));
    this.enhancing.set(widget, done);
    return done;
  }

  private async enhanceNow(widget: HTMLElement, table: HTMLTableElement): Promise<void> {
    try {
      // The table of the page it is: the adapter's pairing
      const paired = await this.adapter.pair(widget, table);
      if (this.stopped || !paired || renderedTable(widget) !== table) return;
      if ("unpaired" in paired) {
        if (paired.unpaired === "unfound" && paired.emptyHeaders) this.offerHeaderFix(widget, paired.emptyHeaders);
        // No place to find it by (it shows as rendered, never asked again); none of the page's (a table in a block quote):
        // it stays a plain SilverBullet table
        this.markUnsupported(widget, paired.unpaired === "unplaced");
        return;
      }
      this.noteDocumentTables(paired.document, paired.tables);
      this.currentDocument = paired.document;
      const { model } = paired;
      const info: WidgetInfo = {
        table,
        model,
        revision: paired.revision,
        key: paired.key,
        columns: model.columns.length,
        metaRow: paired.metaRow,
        rows: model.rows.length + 1,
        pins: metaPins(model),
      };
      // The sorting stored in the table is the view the first time the table shows
      const stored = metaSort(model);
      if (stored && !this.views.has(info.key)) this.views.set(info.key, withSort(DEFAULT_VIEW, stored.column, stored.direction));
      // The table under the pointer was rendered anew (after a write): its toolbar moves over
      const replaced = this.hoverWidget && !this.hoverWidget.isConnected && this.infos.get(this.hoverWidget)?.key === info.key;
      this.infos.set(widget, info);
      if (replaced) this.hoverWidget = widget;
      // SilverBullet's table under one Silverware Table drew for its key (the sheet's): not decorated nor viewed while
      // that one stands for it (each write would lay both out), only the features told (it follows the page);
      // shown as itself once the drawn one is gone (windowChanged)
      if (!widget.classList.contains(DRAWN_CLASS) && this.drawnFor(info.key)) {
        // (The ones rendered anew since are gone: not kept, with their rows, until the board ends)
        for (const old of this.covered) if (!old.isConnected) this.covered.delete(old);
        this.covered.add(widget);
        for (const feature of this.features) feature.enhanced?.(info);
        return;
      }
      this.showEnhanced(widget, info);
    } catch (e) {
      console.error("Silverware Table: could not enhance a table", e);
    }
  }

  /** A table enhanced shown as such: decorated, its view applied, what follows it across a write given back, the features told */
  private showEnhanced(widget: HTMLElement, info: WidgetInfo): void {
    try {
      if (widget.classList.contains(DRAWN_CLASS)) this.drawnKeys.add(info.key);
      this.decorate(widget, info);
      this.applyView(widget, info);
      // A table under one Silverware Table drew for its key (the sheet's) keeps its place and its own scroll:
      // what follows a table across a write is the drawn one's
      const standsFor = this.widgetForKey(info.key) === widget;
      if (standsFor && !widget.classList.contains(DRAWN_CLASS)) {
        const scrollLeft = this.scrollLefts.get(info.key);
        if (scrollLeft) widget.scrollLeft = scrollLeft;
        const scrollTop = this.scrollTops.get(info.key);
        if (scrollTop) widget.scrollTop = scrollTop;
      }
      // Where it was in the page's view, then the cell to edit next scrolled into view from there
      if (standsFor) this.anchor.keep(info.key, widget);
      // The cell to edit next opens in the table that stands for its key (a table drawn by Silverware Table
      // over SilverBullet's, which is rendered anew first)
      if (standsFor) this.cellEditor.takePending(widget, info);
      if (standsFor) this.anchor.again(widget, info.key);
      for (const feature of this.features) feature.enhanced?.(info);
      // Rendered as written: writes find it where it is now
      if (this.ownWrites.get(info.key)?.revision === info.revision) this.ownWrites.delete(info.key);
      // The cell showing the move cursor was rendered anew (Ctrl+arrows saved a cell)
      if (this.navigating) this.markNavigating();
      this.insert.tableEnhanced(widget, info);
      // Known as enhanced at once: gone before the scan that enhanced it ends, it still has the features' layout follow
      this.scanned.add(widget);
      this.queueStickyUpdate();
      void this.refreshSettings();
    } catch (e) {
      console.error("Silverware Table: could not show a table", e);
    }
  }

  /** The table Silverware Table drew for a key (the sheet's), enhanced and in the page */
  private drawnFor(key: TableKey): HTMLElement | undefined {
    const widget = this.widgetForKey(key);
    return widget?.classList.contains(DRAWN_CLASS) ? widget : undefined;
  }

  /** SilverBullet's tables a drawn one stood for, shown as themselves where that one is gone */
  private uncover(): void {
    for (const widget of [...this.covered]) {
      const info = this.infos.get(widget);
      if (!widget.isConnected || !info || renderedTable(widget) !== info.table) {
        this.covered.delete(widget);
        continue;
      }
      if (this.drawnFor(info.key)) continue;
      this.covered.delete(widget);
      this.drawnKeys.delete(info.key);
      this.showEnhanced(widget, info);
    }
    // Not rendered anew while the drawn one stood for it (the table the sheet view was opened from): shown again too
    for (const key of [...this.drawnKeys]) {
      if (this.drawnFor(key)) continue;
      this.drawnKeys.delete(key);
      const widget = this.widgetForKey(key);
      const info = widget && this.infos.get(widget);
      if (widget && info && widget.isConnected && renderedTable(widget) === info.table) this.showEnhanced(widget, info);
    }
  }

  private markUnsupported(widget: HTMLElement, incompatible: boolean): void {
    widget.dataset.swtUnsupported = "true";
    if (!incompatible || this.warnedIncompatible) return;
    this.warnedIncompatible = true;
    const message =
      "Silverware Table is inactive: this SilverBullet version renders tables differently than expected";
    console.warn(message);
    this.notify(message, "error");
  }

  /**
   * A table with unnamed columns renders with its header shifted against its
   * data, so Silverware Table leaves it alone and offers to name those columns
   */
  private offerHeaderFix(widget: HTMLElement, found: EmptyHeaders): void {
    if (widget.querySelector(".swt-notice")) return;
    const notice = this.doc.createElement("div");
    notice.className = `${UI_CLASS} swt-notice`;
    notice.textContent =
      "Some columns of this table have no name, so SilverBullet shifts the header against the data. ";
    const button = this.doc.createElement("button");
    button.type = "button";
    button.textContent = "Name them";
    // Handled here: the table is not enhanced, so the click must not reach SilverBullet
    for (const type of ["mousedown", "mouseup", "click"]) {
      button.addEventListener(type, (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (type === "click") void this.fixHeaders(found);
      });
    }
    notice.append(button);
    widget.prepend(notice);
  }

  /** A table's empty headers named (NAMED_COLUMN…), where it is still as it was found */
  private async fixHeaders(found: EmptyHeaders): Promise<void> {
    try {
      const tables = await this.store.tables(found.document);
      const table = tables?.find((one) => one.key === found.key);
      const report =
        table &&
        (await this.store.apply(await this.store.plan({ document: found.document, edits: [{ kind: "write", key: found.key, expects: found.revision, model: nameEmptyHeaders(table.model) }] })));
      if (!report) this.notify(NOT_SAVED, "error");
      else if (report.skipped) this.notify(`Silverware Table: could not name the columns (${report.skipped.reason})`, "error");
    } catch (e) {
      console.error("Silverware Table: could not name the columns", e);
      this.notify(`Silverware Table: could not name the columns (${String(e)})`, "error");
    }
  }

  private decorate(widget: HTMLElement, info: WidgetInfo): void {
    widget.classList.add("swt-table");
    widget.dataset.testid = "swt-table";
    const rows = [...this.rows.renderedRows(info.table)];
    const metaRow = info.metaRow ? rows.pop() : undefined;
    this.rows.setBodyRows(info.table, rows.slice(1));
    metaRow?.classList.add("swt-meta-row");
    // Pinned rows and columns carry the pin icon of their menu item
    const mark = (icon: string, title: string) => {
      const span = this.doc.createElement("span");
      span.className = `${UI_CLASS} ${OUT_OF_LINE_CLASS} swt-pin-mark`;
      span.title = title;
      span.innerHTML = icon;
      return span;
    };
    const { top, bottom, left, right } = info.pins;
    rows.slice(1).forEach((tr, i) => {
      const row = i + 1;
      tr.dataset.swtRow = String(row);
      if (row <= top) tr.cells[0]?.append(mark(ICONS.pinTop, "Pinned to the top"));
      else if (row > rows.length - 1 - bottom) tr.cells[0]?.append(mark(ICONS.pinBottom, "Pinned to the bottom"));
    });
    Array.from(rows[0]!.cells).forEach((cell, column) => {
      if (column < left) cell.append(mark(ICONS.pinLeft, "Pinned to the left"));
      else if (column >= info.columns - right) cell.append(mark(ICONS.pinRight, "Pinned to the right"));
      const button = this.doc.createElement("button");
      button.type = "button";
      button.tabIndex = -1;
      button.className = `${UI_CLASS} swt-sort`;
      button.dataset.testid = "swt-sort";
      button.dataset.swtAction = "sort";
      button.dataset.swtColumn = String(column);
      cell.append(button);
    });
    for (const feature of this.features) feature.decorate?.(widget, info);
    this.adapter.applyTableLook(info, this.tableLook(info.model));
    this.applyLooks(info);
    this.marksAgain(info);
    // Last: the header's name on one line with the icons the features added
    for (const cell of Array.from(rows[0]!.cells)) layOutHeaderCell(cell);
  }

  // ---- view: sort and filter --------------------------------------------

  viewOf(info: TableTarget): ViewState {
    return this.views.get(info.key) ?? DEFAULT_VIEW;
  }

  clickSelects(): boolean {
    return this.features.some((f) => f.clickSelects?.());
  }

  menuNaming(info: WidgetInfo, target: NamingTarget): MenuNaming | undefined {
    // A row's or a cell's name is a tag in its cells: none offered where they are not changed by hand (a pivot's)
    const table = this.tableOf(info);
    const cells = target.kind === "cell" ? [{ row: target.row, column: target.column }] : target.kind === "row" ? table.columns.map((_, column) => ({ row: target.row, column })) : [];
    if (cells.length && this.readOnly(table, cells)) return undefined;
    for (const feature of this.features) {
      const naming = feature.menuNaming?.(info, target);
      if (naming) return naming;
    }
    return undefined;
  }

  openTableMenu(target: TableInfo | HTMLElement, naming = false): void {
    const widget = "key" in target ? this.widgetForKey(target.key) : target;
    if (widget) this.toolbar.openMenu(widget, naming);
  }

  headerRenamed(original: ModelCell, name: string): ModelCell {
    for (const feature of this.features) {
      const kept = feature.headerRenamed?.(original, name);
      if (kept !== undefined) return kept;
    }
    return { ...original, content: name };
  }

  fillCell(info: WidgetInfo, cell: ModelCell, from: CellRef, to: CellRef): ModelCell | undefined {
    for (const feature of this.features) {
      const copy = feature.fillCell?.(info, cell, from, to);
      if (copy !== undefined) return copy;
    }
    return undefined;
  }

  cellWrittenOver(cell: ModelCell, over: ModelCell): ModelCell {
    return cellWrittenOver(cell, over, this.attributeRules());
  }

  cellKeptBy(cell: ModelCell): string | undefined {
    for (const feature of this.features) {
      const reason = feature.keepsCell?.(cell);
      if (reason) return reason;
    }
    return undefined;
  }

  readOnly(table: TableModel, cells: readonly CellRef[]): string | undefined {
    for (const cell of cells) {
      for (const feature of this.features) {
        const reason = feature.readOnly?.(table, cell);
        if (reason) return reason;
      }
    }
    return undefined;
  }

  editRefused(info: TableInfo, cell: CellRef): void {
    for (const feature of this.features) feature.editRefused?.(info, cell);
  }

  readOnlyBody(table: TableModel): string | undefined {
    let reason: string | undefined;
    for (let row = 1; row <= table.rows.length; row++) {
      for (let column = 0; column < table.columns.length; column++) {
        // (The first cell that may be changed ends it: a usual table asks one)
        reason = this.readOnly(table, [{ row, column }]);
        if (!reason) return undefined;
      }
    }
    return reason;
  }

  fixedShape(table: TableModel): string | undefined {
    for (const feature of this.features) {
      const reason = feature.fixedShape?.(table);
      if (reason) return reason;
    }
    return undefined;
  }

  /**
   * Why an edit must not be written: it changes a cell not changed by hand
   * (Feature.readOnly), or adds, deletes or moves rows or columns of a table
   * whose shape is fixed (Feature.fixedShape); whatever offered it (a key, a
   * menu, a paste, a drag): what offers edits asks first, this is what holds
   */
  private changesFixed(before: TableModel, edited: TableModel, options: WriteOptions): string | undefined {
    const shape = this.fixedShape(before);
    if (shape) {
      const moved = (map: ((at: number) => number | undefined) | undefined, count: number) => !!map && Array.from({ length: count }, (_, i) => i).some((i) => map(i) !== i);
      // (The row map counts the header as row 0, the body from 1)
      if (edited.rows.length !== before.rows.length || edited.columns.length !== before.columns.length || moved(options.rowMap, before.rows.length + 1) || moved(options.columnMap, before.columns.length)) return shape;
    }
    // The cells changed, by their row in the markdown (header 0)
    const changed: CellRef[] = [];
    edited.columns.forEach((column, c) => {
      const was = before.columns[c];
      if (!was || column.header !== was.header || !sameAttributes(column.attributes, was.attributes)) changed.push({ row: 0, column: c });
    });
    edited.rows.forEach((row, r) => {
      const was = before.rows[r];
      // (A row's own attributes, its name: written in one of its cells, its first where it has none)
      if (!was || !sameAttributes(row.attributes, was.attributes)) changed.push({ row: r + 1, column: 0 });
      row.cells.forEach((cell, c) => {
        const wasCell = was?.cells[c];
        if (!wasCell || !sameCell(cell, wasCell)) changed.push({ row: r + 1, column: c });
      });
    });
    return changed.length ? this.readOnly(before, changed) : undefined;
  }

  viewChanged(widget: HTMLElement, info: WidgetInfo): void {
    this.setView(widget, info, this.viewOf(info));
  }

  viewChangedFor(key: TableKey): void {
    const widget = this.widgetForKey(key);
    const info = widget && this.infos.get(widget);
    if (widget && info) this.viewChanged(widget, info);
  }

  setView(widget: HTMLElement, info: WidgetInfo, view: ViewState): void {
    this.views.set(info.key, view);
    // A new sorting or filter places every row, the one being edited too,
    // which is then held where it shows
    if (this.held?.key === info.key) this.held = undefined;
    this.applyView(widget, info);
    const active = this.cellEditor.active;
    if (active?.widget === widget) this.holdRow(widget, info, active.row);
  }

  /**
   * A view change that may change the sorting. With the metadata setting on,
   * the sorting is also stored in the table, so it is the table's view next time.
   */
  setSort(info: WidgetInfo, view: ViewState): void {
    this.setView(this.widgetOf(info), info, view);
    this.scheduleSortStore(info.key);
  }

  /**
   * Stores a table's sorting a moment after it changed: clicks in a row store
   * only where they end, in the table as rendered then. Not while a cell of the
   * table is edited (writing would render the table anew under the editor): then
   * once the editor closes.
   */
  private scheduleSortStore(key: TableKey): void {
    clearTimeout(this.sortTimers.get(key));
    this.sortTimers.set(
      key,
      setTimeout(() => {
        this.sortTimers.delete(key);
        const active = this.cellEditor.active;
        if (active && this.infos.get(active.widget)?.key === key) this.sortsWaiting.add(key);
        else void this.storeSort(key);
      }, STORE_SORT_DELAY_MS),
    );
  }

  /** The cell editor closed: a sorting waiting for it is stored; the dots of the + go where nothing else keeps the focus */
  private editingEnded(widget: HTMLElement): void {
    this.queueDots();
    const key = this.infos.get(widget)?.key;
    if (key && this.sortsWaiting.delete(key)) this.scheduleSortStore(key);
  }

  private async storeSort(key: TableKey): Promise<void> {
    const widget = this.widgetForKey(key);
    const info = widget && this.infos.get(widget);
    if (this.stopped || !widget || !info || !this.sortStorable(info.model)) return;
    const view = this.views.get(key) ?? DEFAULT_VIEW;
    const sort = view.sort ? { column: view.sort.column, direction: view.sort.direction } : undefined;
    await this.writeTable(info, (t) => (sort && !this.sortStorable(t) ? t : withMetaSort(t, sort)));
  }

  // ---- host API for features (core/feature.ts) ----------------------------

  infoOf(widget: HTMLElement): WidgetInfo | undefined {
    return this.infos.get(widget);
  }

  tablePart<P extends object>(owner: Feature, key: TableKey): P | undefined {
    return this.parts.of<P>(owner, key);
  }

  tableParts<P extends object>(owner: Feature): readonly P[] {
    return this.parts.all<P>(owner);
  }

  pageOf(key: TableKey): string | undefined {
    return this.register.pageOf(key);
  }

  tableFor(key: TableKey): WidgetInfo | undefined {
    const widget = this.widgetForKey(key);
    return widget && this.infos.get(widget);
  }

  shownTables(): WidgetInfo[] {
    // One per table: a table drawn by Silverware Table (DRAWN_CLASS) in place of SilverBullet's of its key
    const shown = new Map<string, WidgetInfo>();
    for (const widget of this.enhancedWidgets()) {
      const info = this.infos.get(widget)!;
      if (!shown.has(info.key) || widget.classList.contains(DRAWN_CLASS)) shown.set(info.key, info);
    }
    return [...shown.values()];
  }

  /** The tables enhanced and shown as rendered now, in the document's order */
  private enhancedWidgets(): HTMLElement[] {
    return Array.from(this.doc.querySelectorAll<HTMLElement>(`${widgetSelector()}.swt-table`)).filter((widget) => {
      const info = this.infos.get(widget);
      return !!info && renderedTable(widget) === info.table;
    });
  }

  shownOrder(info: WidgetInfo): number[] {
    return this.rows.shownRows(info).map((tr) => this.rows.rowOf(info, tr));
  }

  rowHidden(info: WidgetInfo, row: number): boolean {
    return row > 0 && !!this.rows.rowAt(info, row)?.classList.contains("swt-hidden");
  }

  shownText(info: WidgetInfo, ref: CellRef): string | undefined {
    return this.adapter.renderedText(info, ref);
  }

  shownValue(info: WidgetInfo, ref: CellRef): string | undefined {
    const cell = this.cellAt(info, ref, true);
    return cell && this.cellValue(cell);
  }

  looksChanged(info: WidgetInfo, cells?: readonly CellRef[]): void {
    const widget = this.widgetForKey(info.key);
    const now = widget && this.infos.get(widget);
    if (!widget || !now) return;
    // Only the cells changed: the view (sorting, rows placed, the layout) is a whole table's work
    this.applyLooks(now, cells);
  }

  /** How a table looks as a whole: the features' (Feature.tableLook), a later one's attribute winning */
  private tableLook(table: TableModel): TableLook {
    return Object.assign({}, ...this.features.map((f) => f.tableLook?.(table) ?? {})) as TableLook;
  }

  tableLooksChanged(): void {
    for (const info of this.shownTables()) this.adapter.applyTableLook(info, this.tableLook(info.model));
  }

  previewTable(header: readonly string[], rows: readonly (readonly string[])[], look: TableLook): TablePreview {
    return this.adapter.previewTable(header, rows, look);
  }

  /** The features' looks of the table's cells and headers (core/looks.ts), applied by the adapter */
  private applyLooks(info: WidgetInfo, only?: readonly CellRef[]): void {
    const table = this.tableOf(info);
    const active = this.cellEditor.active;
    const editing = active && this.infos.get(active.widget)?.key === info.key ? { row: active.row, column: active.column } : undefined;
    this.adapter.applyLooks(info, mergeLooks(this.features.map((f) => f.looks?.(info, table))), editing, only);
  }

  panel(className: string, testId: string): Panel {
    return this.panels.create(className, testId);
  }

  hideHeaderTags(owner: string, tags: { readonly exact: readonly string[]; readonly prefixes: readonly string[] }): void {
    this.adapter.hideHeaderTags(owner, tags);
  }

  markLayer(mark: string): MarkLayer {
    const tables = new Map<TableKey, readonly CellRef[]>();
    this.markLayers.set(mark, tables);
    const show = (key: TableKey, cells: readonly CellRef[]) => {
      const info = this.tableFor(key);
      if (info) this.adapter.markCells(info, mark, cells);
    };
    return {
      set: (key, cells) => {
        if (cells.length) tables.set(key, cells);
        else tables.delete(key);
        show(key, cells);
      },
      clear: () => {
        for (const key of [...tables.keys()]) show(key, []);
        tables.clear();
      },
    };
  }

  /** A table rendered anew: the marks its cells had show again, its outlines and handles too */
  private marksAgain(info: WidgetInfo): void {
    for (const [mark, tables] of this.markLayers) {
      const cells = tables.get(info.key);
      if (cells) this.adapter.markCells(info, mark, cells);
    }
    for (const [name, layer] of this.outlines) {
      if (layer.at?.key === info.key) this.adapter.showOutline(name, info, layer.at.rows, layer.at.columns, layer.pieces);
    }
    for (const [name, layer] of this.handleLayers) if (layer.at?.key === info.key) this.adapter.placeHandles(name, info, layer.at.places);
    for (const [mark, tables] of this.tableMarks) if (tables.has(info.key)) this.adapter.tableMark(info, mark, true);
  }

  outlineLayer(name: string, pieces: (sides: readonly Side[]) => readonly OutlinePiece[]): OutlineLayer {
    const layer: { pieces: typeof pieces; at?: { key: TableKey; rows: readonly number[]; columns: readonly [number, number] } } = { pieces };
    this.outlines.set(name, layer);
    return {
      show: (key, rows, columns) => {
        layer.at = { key, rows, columns };
        const info = this.tableFor(key);
        if (info) this.adapter.showOutline(name, info, rows, columns, pieces);
        else this.adapter.hideOutline(name);
      },
      hide: () => {
        layer.at = undefined;
        this.adapter.hideOutline(name);
      },
      get shown() {
        return layer.at !== undefined;
      },
    };
  }

  handleLayer(name: string): HandleLayer {
    const layer: { at?: { key: TableKey; places: readonly HandlePlace[] } } = {};
    this.handleLayers.set(name, layer);
    return {
      place: (key, places) => {
        layer.at = { key, places };
        const info = this.tableFor(key);
        if (info) this.adapter.placeHandles(name, info, places);
        else this.adapter.hideHandles(name);
      },
      hide: () => {
        layer.at = undefined;
        this.adapter.hideHandles(name);
      },
    };
  }

  targetOf(target: EventTarget | null, point?: { readonly x: number; readonly y: number }): PointerTarget {
    const element = point ? this.adapter.elementAt(point.x, point.y) : target;
    if (!(element instanceof Element)) return { kind: "none" };
    return this.adapter.targetOf(element) ?? (this.isFloating(element) ? { kind: "control" } : { kind: "none" });
  }

  drag(start: MouseEvent | PointerEvent, options: DragOptions): () => void {
    if (!options.escape) return followDrag(this.dragContext, start, options);
    // A drag Esc cancels (its own listener): meanwhile Esc goes to no feature (a selection cleared, a board closed)
    this.escapableDrags++;
    let over = false;
    const done = () => {
      if (over) return;
      over = true;
      this.escapableDrags--;
    };
    const stop = followDrag(this.dragContext, start, {
      ...options,
      onEnd: (at, cancelled) => {
        done();
        options.onEnd(at, cancelled);
      },
    });
    return () => {
      done();
      stop();
    };
  }

  pageMark(mark: string, on: boolean): void {
    this.adapter.pageMark(mark, on);
  }

  tableMark(key: TableKey, mark: string, on: boolean): void {
    let tables = this.tableMarks.get(mark);
    if (!tables) this.tableMarks.set(mark, (tables = new Set()));
    if (on) tables.add(key);
    else tables.delete(key);
    const info = this.tableFor(key);
    if (info) this.adapter.tableMark(info, mark, on);
  }

  revealCell(info: WidgetInfo, ref: CellRef): void {
    this.adapter.revealCell(this.tableFor(info.key) ?? info, ref);
  }

  shownBetween(info: WidgetInfo, a: number, b: number): number[] {
    const order = this.shownOrder(info);
    const from = order.indexOf(a);
    const to = order.indexOf(b);
    return from < 0 || to < 0 ? [] : order.slice(Math.min(from, to), Math.max(from, to) + 1);
  }

  /**
   * A copy or a cut (Ctrl+C, Ctrl+X): a field's when it has text selected (a
   * cut: when it has the focus) or is in a menu, else what a feature puts on
   * the clipboard (the cells selected); every feature hears of it. A copy from
   * a menu (Copy, Copy as CSV) puts its own text there.
   */
  private onClipboard = (e: ClipboardEvent): void => {
    if (writingClipboard()) return;
    const kind = e.type === "cut" ? "cut" : "copy";
    const active = this.doc.activeElement;
    const field = active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement;
    const fields = kind === "cut" ? field : (field && active.selectionStart !== active.selectionEnd) || !!active?.closest(".swt-menu");
    let data: ClipboardData | undefined;
    if (!fields && e.clipboardData) {
      for (const feature of this.features) {
        data = feature.clipboardData?.(kind);
        if (data) break;
      }
    }
    if (data && e.clipboardData) {
      e.clipboardData.setData("text/plain", data.text);
      if (data.html !== undefined) e.clipboardData.setData("text/html", data.html);
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    for (const feature of this.features) feature.copied?.(kind, data);
  };

  /** Where a panel's anchor is in the window, while it is in view */
  private anchorRect(anchor: PanelAnchor): Rect | undefined {
    if (anchor.kind === "point") return { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y };
    if (anchor.kind === "element") return anchor.element.isConnected ? anchor.element.getBoundingClientRect() : undefined;
    if (anchor.kind === "cell") {
      const info = this.tableFor(anchor.key);
      return info && this.adapter.cellRect(info, anchor);
    }
    const active = this.cellEditor.active;
    const info = active && this.infos.get(active.widget);
    if (!active || !info) return undefined;
    const rect = editorRect(active);
    // Not laid out (in tests): where it is; else only while the cell shows
    if (rect.width === 0 && rect.height === 0) return rect;
    return this.shownPart(active.widget, info, active.cell) ? rect : undefined;
  }

  focusPage(): void {
    // Not after a touch (core/touch-keyboard.ts)
    if (this.touchKeyboard.letGoOfFocus()) return;
    // The editor the tables are in: another CodeMirror may come before it in the document (SilverBullet's workbench input)
    const shown = this.shownTables().find((info) => info.table.isConnected);
    const editor = shown?.table.closest<HTMLElement>(EDITOR_SELECTOR) ?? this.doc.querySelector<HTMLElement>(EDITOR_SELECTOR);
    if (!editor) return;
    // The document's selection now is no cursor of the page (a field's, or where a cell editor was in a table
    // rendered anew since): CodeMirror would take it for its cursor, in the table, and show the table's markdown
    if (this.doc.activeElement !== editor) this.doc.getSelection()?.removeAllRanges();
    editor.focus({ preventScroll: true });
  }

  get editing(): RenderedEditor | undefined {
    return this.cellEditor.active;
  }

  rendered(editor: CellEditor): RenderedEditor {
    // The controller's editor is the one rendered (CellEditing's)
    return editor as RenderedEditor;
  }

  takePress(): void {
    this.pressTakenAt = Date.now();
  }

  /** The mouse events now are those of a press taken (until the next press, at most a second) */
  pressTaken(): boolean {
    return Date.now() - this.pressTakenAt < 1000;
  }

  get pressedWith(): string {
    return this.doc.documentElement.dataset.swtPointer ?? "";
  }

  lineMenu(info: WidgetInfo, target: LineMenuTarget, menu: LineMenuBuilder): readonly LineMenuGroup[] {
    return this.features.flatMap((f) => f.lineMenu?.(info, target, menu) ?? []);
  }

  /** The element a table's info was rendered in (the hooks that still take it: docs/archive/silverware-table-isolation.md) */
  widgetOf(info: WidgetInfo): HTMLElement {
    return info.table.closest<HTMLElement>(widgetSelector()) ?? info.table;
  }

  rectOf(info: WidgetInfo, part: { readonly row: number; readonly column: number } | { readonly row: number } | { readonly column: number } | "table" | "view"): Rect | undefined {
    return this.adapter.rectOf(info, part);
  }

  dragLines(info: WidgetInfo, axis: "row" | "column", block: { readonly first: number; readonly last: number }, pressedAt: number, blockTo: (asked: number) => number): LineDrag | undefined {
    return this.adapter.dragLines(info, axis, block, pressedAt, blockTo);
  }

  areaRect(info: WidgetInfo, first: CellRef, last: CellRef): Rect | undefined {
    return this.adapter.areaRect(info, first, last);
  }

  cellAtPoint(info: WidgetInfo, x: number, y: number): CellRef | undefined {
    return this.adapter.cellAtPoint(info, x, y);
  }

  /** The widths of a table's columns: the first feature's that has them */
  private columnWidths(info: WidgetInfo): ColumnWidths {
    for (const feature of this.features) {
      const widths = feature.columnWidths?.(info);
      if (widths) return widths;
    }
    return { widths: new Map() };
  }

  showColumnWidths(info: WidgetInfo, widths: ColumnWidths | undefined): void {
    const now = this.tableFor(info.key) ?? info;
    this.adapter.applyColumnWidths(now, widths ?? this.columnWidths(now));
    this.tableResized(now);
  }

  measureColumns(info: WidgetInfo): ColumnsMeasure {
    return this.adapter.measureColumns(this.tableFor(info.key) ?? info);
  }

  columnContentWidth(info: WidgetInfo, column: number): number {
    return this.adapter.columnContentWidth(this.tableFor(info.key) ?? info, column);
  }

  get metadataEnabled(): boolean {
    return this.metadataOn;
  }

  saveEditing(): Promise<void> {
    return this.cellEditor.finish(true, undefined, false);
  }

  takeEditor(): { key: TableKey; row: number; column: number; save: (table: TableModel) => TableModel | undefined } | undefined {
    const closed = this.cellEditor.close();
    const key = closed && this.infos.get(closed.widget)?.key;
    return closed && key !== undefined ? { key, row: closed.row, column: closed.column, save: (t) => this.cellEditor.withSaved(t, closed) } : undefined;
  }

  /** The settings dialog (the table's ⋯ menu, the "Silverware Table: Settings" command) */
  async openSettings(): Promise<void> {
    if (this.settingsDialog?.isOpen || this.settingsOpening) return;
    this.settingsOpening = true;
    // Made anew each time: with the platform as it is now (made anew as SilverBullet loads the configuration again)
    const { platform } = this;
    this.settingsDialog = new SettingsDialog({
      doc: this.doc,
      platform,
      canSave: !!platform.settings.save,
      save: (values) => this.saveSettings(values),
      saved: () => {
        // Read at once, not after the usual second
        this.settingsReadAt = 0;
        void this.refreshSettings();
      },
    });
    try {
      await this.settingsDialog.open();
    } finally {
      this.settingsOpening = false;
    }
  }

  /** Settings saved where the platform keeps them (in SilverBullet the configuration page's managed block) */
  private async saveSettings(values: Readonly<Record<string, unknown>>): Promise<void> {
    const { save } = this.platform.settings;
    if (!save) throw new Error("no configuration page to save to");
    await save(values);
  }

  /** The "Silverware Table: Remove table metadata" command */
  removeAllMetadata(): Promise<void> {
    return this.metadata.removeFromPage();
  }

  /** A page indexed, told once the index has it whole (Silverware Core's settled index) */
  async pageIndexed(name: string): Promise<void> {
    for (const feature of this.features) await feature.pageIndexed?.(name);
  }

  /** SilverBullet's `editor:pageLoaded` event: another page is in the editor */
  async pageLoaded(): Promise<void> {
    const name = await this.platform.editor.documentName();
    for (const feature of this.features) await feature.pageLoaded?.(name);
  }

  /** A shown table's model with the edits features hold (as the core and the looks' hooks read it) */
  tableOf(info: WidgetInfo): TableModel {
    return this.withHeld(info.model, this.features.flatMap((f) => f.pendingEdits?.(info) ?? []));
  }

  /**
   * A table as read with the edits features hold for it, as a write would put them: the rules of an edit applied
   * (a value held over a formula ends it, model/rules.ts); the same table where none is held
   */
  private withHeld(before: TableModel, held: readonly PendingEdits[]): TableModel {
    if (!held.length) return before;
    const after = held.reduce((table, pending) => pending.apply(table), before);
    return withAttributeRules(before, after, this.attributeRules());
  }

  cancelEditing(): void {
    this.cellEditor.dropPending();
    if (this.cellEditor.active) void this.cellEditor.finish(false);
  }

  /** The rendered table a view key belongs to, if it is enhanced and on screen */
  widgetForKey(key: TableKey): HTMLElement | undefined {
    // A table drawn by Silverware Table stands for SilverBullet's of its key while it is shown
    const widgets = this.enhancedWidgets().filter((widget) => this.infos.get(widget)!.key === key);
    return widgets.find((widget) => widget.classList.contains(DRAWN_CLASS)) ?? widgets[0];
  }

  bodyRows(info: WidgetInfo): HTMLTableRowElement[] {
    return this.rows.bodyRows(info);
  }

  rowNeeded(info: WidgetInfo, row: HTMLTableRowElement): void {
    if (row.isConnected) return;
    for (const feature of this.features) feature.rowNeeded?.(info, row);
  }

  holdInDocument(info: WidgetInfo, row: HTMLTableRowElement | undefined): void {
    this.rows.holdInDocument(info, row);
  }

  heldInDocument(info: WidgetInfo): HTMLTableRowElement | undefined {
    return this.rows.heldInDocument(info);
  }

  rowsAttached(info: WidgetInfo, rows: readonly HTMLTableRowElement[]): void {
    for (const feature of this.features) feature.rowsAttached?.(info, rows);
    // Pinned columns' cells of those rows get their offsets
    this.pinColumns(info);
  }

  /**
   * The rows shown (indexes of the body rows), with the held row of this table
   * shown beside its anchors, whether the sorting and filters would show it there or not
   */
  private withHeldRow(info: WidgetInfo, order: number[], count: number): number[] {
    const held = this.held;
    const { top, bottom } = info.pins;
    if (held?.key !== info.key || held.row - 1 < top || held.row - 1 >= count - bottom) return order;
    const index = held.row - 1;
    const rest = order.filter((i) => i !== index);
    const after = held.after === undefined ? -1 : rest.indexOf(held.after - 1);
    const before = held.before === undefined ? -1 : rest.indexOf(held.before - 1);
    const at = after >= 0 ? after + 1 : before >= 0 ? before : rest.length;
    return [...rest.slice(0, at), index, ...rest.slice(at)];
  }

  /** A row is entered in the cell editor: held where it is shown now, beside the rows shown next to it */
  private holdRow(widget: HTMLElement, info: WidgetInfo, row: number): void {
    if (this.held?.key === info.key && this.held.row === row) return;
    this.releaseRow();
    if (row === 0) return;
    const { top, bottom } = info.pins;
    // The rows shown, but those pinned (they are not sorted or filtered)
    const shown = this.shownRows(info)
      .slice(1)
      .map((tr) => Number(tr.dataset.swtRow))
      .filter((r) => r > top && r <= info.rows - 1 - bottom);
    const at = shown.indexOf(row);
    if (at < 0) return;
    this.held = {
      key: info.key,
      row,
      ...(at > 0 ? { after: shown[at - 1] } : {}),
      ...(at < shown.length - 1 ? { before: shown[at + 1] } : {}),
    };
  }

  /** The held row is left: the sorting and filters place it */
  private releaseRow(): void {
    const held = this.held;
    if (!held) return;
    this.held = undefined;
    const widget = this.widgetForKey(held.key);
    const info = widget && this.infos.get(widget);
    // Rows as written (not sorted nor filtered): the held row is where it goes already
    if (widget && info && renderedTable(widget) === info.table && this.rearranged(info)) this.applyView(widget, info);
  }

  /** After a write: a new row focused is held beside the rows asked */
  private holdAfterWrite(key: TableKey, options: WriteOptions): void {
    if (options.hold && options.focus) {
      this.held = { key, row: options.focus.row, ...options.hold };
      return;
    }
    // Rows moved, inserted or deleted: the row is held anew where it shows once the editor is back in it
    if (this.held?.key === key && options.rowMap) this.held = undefined;
  }

  /**
   * A cell's value for sorting and filtering: the edited cell shows the
   * editor, not its text, so its value is what is typed (a type's value stays)
   */
  cellValue(cell: HTMLTableCellElement): string {
    const active = this.cellEditor.active;
    return active?.cell === cell && cell.dataset.swtValue === undefined ? active.field.value : cellValue(cell);
  }

  /**
   * Each body cell's content in a box of its own (Silverware Table's own elements
   * stay outside it), as wide as its text: what modules size and limit (the
   * longText module: wrapped or cut at a maximum width; widths: a width set).
   * Idempotent: run again after a feature replaced a cell's content.
   */
  private layOutCells(info: WidgetInfo): void {
    for (const tr of this.bodyRows(info)) {
      for (const cell of Array.from(tr.cells)) {
        if (cell.classList.contains("swt-editing")) continue;
        // One pass through the cell's children (every cell, on every view): its box, and what is not in it yet
        let box: HTMLElement | undefined;
        const loose: Node[] = [];
        for (let n = cell.firstChild; n; n = n.nextSibling) {
          if (n instanceof HTMLElement && n.classList.contains("swt-cell-content") && !box) box = n;
          else if (!(n instanceof Element && n.classList.contains(UI_CLASS))) loose.push(n);
        }
        if (loose.length === 0) continue;
        if (!box) {
          box = this.doc.createElement("div");
          box.className = "swt-cell-content";
          box.dataset.testid = "swt-cell-content";
          cell.prepend(box);
        }
        box.append(...loose);
      }
    }
  }

  applyView(widget: HTMLElement, info: WidgetInfo): void {
    this.layOutCells(info);
    const view = this.viewOf(info);
    const { top, bottom } = info.pins;
    const rows = this.bodyRows(info);
    const values = rowsValues(rows, (cell) => this.cellValue(cell));
    // The rows features hide (filters)
    const hidden = new Set<number>();
    for (const feature of this.features) for (const i of feature.hiddenRows?.(info, values) ?? []) hidden.add(i);
    const order = this.withHeldRow(info, visibleRows(values, withPins(view, info.pins), hidden, sortKeys(rows, values)), rows.length);
    const shown = new Set(order);
    const body = info.table.tBodies[0] ?? info.table;
    rows.forEach((tr, i) => {
      const pinned = i < top || i >= rows.length - bottom;
      const hidden = !pinned && !shown.has(i);
      tr.classList.toggle("swt-hidden", hidden);
      tr.toggleAttribute("data-swt-hidden", hidden);
    });
    // Rows pinned to the top go with the header, rows pinned to the bottom into
    // the footer: both stay in view (features/sticky.ts). Then the shown rows,
    // the hidden ones and the (hidden) metadata row, last as in the markdown.
    const metaRow = info.table.querySelector<HTMLTableRowElement>("tr.swt-meta-row");
    const middle = rows.filter((_, i) => i >= top && i < rows.length - bottom);
    const bodyRows = [
      ...order.map((i) => rows[i]!),
      ...middle.filter((tr) => tr.classList.contains("swt-hidden")),
      ...(metaRow ? [metaRow] : []),
    ];
    // Moving the row of an open cell editor would take its focus: restored below
    const editing = this.cellEditor.active?.widget === widget ? this.cellEditor.active : undefined;
    const selection = editing && [editing.field.selectionStart, editing.field.selectionEnd];
    const shownBody = order.map((i) => rows[i]!);
    this.rows.setShownRows(info.table, [info.table.rows[0]!, ...rows.slice(0, top), ...shownBody, ...rows.slice(rows.length - bottom)]);
    this.movingRows = true;
    try {
      const head = info.table.tHead;
      if (head) placeAtEnd(head, rows.slice(0, top));
      // A feature may place the shown rows itself (only those in view of a large table)
      const placed = body instanceof HTMLTableSectionElement && this.features.some((f) => f.placeRows?.(widget, info, body, shownBody));
      if (!placed) placeAtEnd(body, bodyRows);
      if (bottom > 0) placeAtEnd(info.table.tFoot ?? info.table.createTFoot(), rows.slice(rows.length - bottom));
    } finally {
      this.movingRows = false;
    }
    if (editing && this.cellEditor.active === editing && this.doc.activeElement !== editing.field) {
      editing.field.focus({ preventScroll: true });
      if (selection) editing.field.setSelectionRange(selection[0] ?? null, selection[1] ?? null);
    }

    const header = info.table.rows[0]!;
    Array.from(header.cells).forEach((cell, column) => {
      const direction = view.sort?.column === column ? view.sort.direction : undefined;
      const button = cell.querySelector<HTMLElement>(".swt-sort");
      if (button) {
        button.textContent = SORT_GLYPH[direction ?? "none"];
        button.classList.toggle("swt-active", !!direction);
        button.title =
          direction === "asc" ? "Sorted ascending" : direction === "desc" ? "Sorted descending" : "Sort";
      }
      if (direction) cell.setAttribute("aria-sort", direction === "asc" ? "ascending" : "descending");
      else cell.removeAttribute("aria-sort");
    });

    for (const feature of this.features) feature.viewApplied?.(info);
    // The columns' widths (the widths module's), once the cells are laid out (their content boxes made)
    this.adapter.applyColumnWidths(info, this.columnWidths(info));
    // The features' rows of their own UI under the header (the filter row)
    if (this.features.some((f) => f.headerRow)) this.adapter.placeHeaderRows(info, this.features.flatMap((f) => (f.headerRow ? [f.headerRow(info)] : [])));
    this.pinColumns(info);
    widget.classList.toggle("swt-rearranged", this.rearranged(info));
    // A taller table scrolls inside its own box (the table box already has overflow: auto)
    widget.style.maxHeight = this.maxHeight > 0 ? `${this.maxHeight}px` : "";
    if (this.hoverWidget === widget) this.toolbar.show(widget, info, false);
  }

  /**
   * Columns pinned to the left (right) stay at that edge while the table
   * scrolls sideways: CSS sticky, offset by the widths of the pinned columns
   * further out.
   */
  private pinColumns(info: WidgetInfo): void {
    for (const cell of Array.from(info.table.querySelectorAll<HTMLElement>(".swt-pin-left, .swt-pin-right"))) {
      cell.classList.remove("swt-pin-left", "swt-pin-right", "swt-pin-edge");
      delete cell.dataset.swtPin;
      cell.style.left = "";
      cell.style.right = "";
    }
    const { left, right } = info.pins;
    if (left + right === 0) return;
    const header = info.table.rows[0]!;
    const rows = this.rows.renderedRows(info.table).filter((tr) => !tr.classList.contains("swt-meta-row"));
    // Read before the cells are written: a read between writes lays the whole table out again
    const widths = Array.from(header.cells, (cell) => cell.getBoundingClientRect().width);
    const pin = (column: number, side: "left" | "right", offset: number, edge: boolean) => {
      for (const tr of rows) {
        const cell = tr.cells[column];
        if (!cell) continue;
        cell.classList.add(side === "left" ? "swt-pin-left" : "swt-pin-right");
        cell.dataset.swtPin = side;
        cell.classList.toggle("swt-pin-edge", edge);
        cell.style[side] = `${offset}px`;
      }
    };
    let offset = 0;
    for (let c = 0; c < left; c++) {
      pin(c, "left", offset, c === left - 1);
      offset += widths[c] ?? 0;
    }
    offset = 0;
    for (let c = info.columns - 1; c >= info.columns - right; c--) {
      pin(c, "right", offset, c === info.columns - right);
      offset += widths[c] ?? 0;
    }
  }

  // ---- event routing -----------------------------------------------------

  // Keyboard and input events from Silverware Table's own fields must not reach the editor
  isolate(element: HTMLElement): void {
    for (const type of STOPPED_EVENTS) element.addEventListener(type, (e) => e.stopPropagation());
  }

  enhancedWidgetOf(target: EventTarget | null): [HTMLElement, WidgetInfo] | undefined {
    if (!(target instanceof Element)) return undefined;
    const widget = target.closest<HTMLElement>(widgetSelector());
    const info = widget && this.infos.get(widget);
    return widget && info && renderedTable(widget) === info.table ? [widget, info] : undefined;
  }

  tableCellOf(info: WidgetInfo, target: EventTarget | null): HTMLTableCellElement | undefined {
    if (!(target instanceof Element)) return undefined;
    const cell = target.closest<HTMLTableCellElement>("td, th");
    if (!cell || cell.closest("table") !== info.table) return undefined;
    const row = cell.parentElement?.classList;
    // Rows Silverware Table adds (a feature's: the filter row) and the metadata row are no table cells
    return row?.contains(UI_CLASS) || row?.contains("swt-meta-row") ? undefined : cell;
  }

  /**
   * A press on the page while a feature's dialog is open over it: it selects, edits or opens nothing (the dialog's
   * backdrop takes presses, but not every one reaches it); put aside (peek), the page is the user's again
   */
  private besideDialog(e: Event): boolean {
    if (!this.dialogs.isOpen || this.dialogs.isPeeking || (e.target instanceof Node && this.dialogs.contains(e.target))) return false;
    if (e.cancelable && e.type !== "pointerdown") e.preventDefault();
    e.stopPropagation();
    return true;
  }

  private onMouseDown = (e: MouseEvent): void => {
    if (this.besideDialog(e)) return;
    this.anchor.drop();
    this.insert.pressStarted();
    // The mouse events of a press taken, as a touch screen fires them after a tap (they would close the menu it opened, or select or edit the cell)
    if (this.pressTaken()) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    for (const feature of this.features) if (feature.mouseDown?.(e)) return;
    // A press on a + or in the band beside the table is the +'s (SilverBullet would show the table's markdown)
    if (this.insert.mouseDown(e)) return;
    if (e.button !== 0) return;
    for (const feature of this.features) feature.beforeMouseDown?.(e);
    if (e.altKey) {
      this.onAltMouseDown(e);
      return;
    }
    const hit = this.enhancedWidgetOf(e.target);
    if (!hit) return;
    const [widget, info] = hit;
    const element = e.target as Element;
    if (element.closest(pageMarks().nativeActionSelector)) return;
    // Keep SilverBullet from moving the cursor into the table, which shows its markdown
    e.stopPropagation();
    if (element.closest("[data-swt-action]")) {
      e.preventDefault();
      // A feature may take a press on a control in a cell first (pointing at a header while a formula waits for a
      // reference); taken, its click does not reach the control (the sort it would do)
      const cell = this.tableCellOf(info, element);
      const ref = cell && this.cellRef(info, cell);
      if (ref && this.features.some((feature) => feature.beforeActionPress?.(info, ref, e))) this.takePress();
      return;
    }
    if (element.closest(`.swt-cell-editor, tr.${UI_CLASS}`) || element.closest(INTERACTIVE_SELECTOR)) {
      return;
    }
    e.preventDefault();
    const cell = this.tableCellOf(info, element);
    if (!cell || this.cellEditor.active?.cell === cell) return;
    const ref = this.cellRef(info, cell);
    if (!ref) return;
    this.leaveOwnField();
    for (const feature of this.features) {
      if (!feature.beforeCellPress?.(info, ref, e)) continue;
      // Taken with no cell edited after it (a cell selected as the edit before is saved): no cell's field is to come
      if (!this.cellEditor.active) this.touchKeyboard.letGoOfKeeper();
      return;
    }
    // The selectOnClick setting selects the cell's text; Shift the reverse (where no feature took Shift+click to select cells)
    const select = e.shiftKey !== this.cellEditor.selectOnClick;
    if (this.cellEditor.active) void this.cellEditor.finish(true, { widget, ...ref, select });
    else this.cellEditor.open(widget, info, cell, select);
    for (const feature of this.features) feature.afterCellPress?.(info, ref, e);
  };

  /**
   * A press on a cell is taken with its default prevented (SilverBullet would move its cursor into the table), which
   * also keeps the browser from moving the focus: a field of the table's own that has it (a filter's, in its row or
   * under its header) would keep it, its help shown and its caret in it, while the press only selects the cell. It
   * leaves the focus as a press anywhere else would take it, its blur doing what a blur does (a filter stored). Not the
   * cell editor's field, which its press saves or keeps, nor what lies over the page (a menu, a dialog: Silverware
   * Core's overlays, which a press beside them closes or keeps), nor anything outside the table (SilverBullet's text)
   */
  private leaveOwnField(): void {
    const active = deepActiveElement(this.doc);
    if (!(active instanceof HTMLElement) || active === this.doc.body) return;
    if (active.closest(".swt-cell-editor, .swt-menu") || overlays.at(active) || this.dialogs.contains(active)) return;
    const inOwnRow = !!this.enhancedWidgetOf(active) && !!active.closest(`tr.${UI_CLASS}`);
    if (inOwnRow || this.isFloating(active)) active.blur();
  }

  /**
   * Alt+click shows the markdown, as in SilverBullet, but with the cursor in
   * the clicked cell instead of at the start of the table
   */
  private onAltMouseDown(e: MouseEvent): void {
    const hit = this.enhancedWidgetOf(e.target);
    const cell = hit && this.tableCellOf(hit[1], e.target);
    if (!hit || !cell) return;
    e.preventDefault();
    e.stopPropagation();
    const info = hit[1];
    if (this.cellEditor.active) {
      void this.cellEditor.finish(true, undefined, false);
      return;
    }
    const ref = this.cellRef(info, cell);
    if (!ref) return;
    // Where it was clicked (a plain cell's character)
    void this.showSource(info, { ref, cell, x: e.clientX, y: e.clientY });
  }

  // The end of a press that inserted with the +, or of a press taken: it reaches nothing
  private onMouseUp = (e: MouseEvent): void => {
    if (this.pressTaken()) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (!this.insert.endsInsertingPress(e)) return;
    e.preventDefault();
    e.stopPropagation();
  };

  private onClick = (e: MouseEvent): void => {
    if (this.besideDialog(e)) return;
    // The click of a press taken: it would run the menu item that opened under the finger, follow a link, tick a task, sort
    if (e.detail !== 0 && this.pressTaken()) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    // detail 0: a click from the keyboard, no press
    if (e.detail !== 0 && this.insert.endsInsertingPress(e)) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const hit = this.enhancedWidgetOf(e.target);
    if (!hit) return;
    const [, info] = hit;
    const target = e.target as Element;
    if (e.altKey) {
      if (this.tableCellOf(info, target)) {
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }
    if (target.closest(pageMarks().nativeActionSelector)) return;
    e.stopPropagation();
    const action = target.closest<HTMLElement>("[data-swt-action]");
    if (action?.dataset.swtAction === "sort") {
      e.preventDefault();
      this.setSort(info, cycleSort(this.viewOf(info), Number(action.dataset.swtColumn)));
    } else if (action?.dataset.swtAction) {
      const name = action.dataset.swtAction;
      if (this.features.some((f) => f.action?.(name, info, action.dataset.swtColumn === undefined ? undefined : Number(action.dataset.swtColumn)))) e.preventDefault();
    }
  };

  private onDoubleClick = (e: MouseEvent): void => {
    if (e.altKey) return;
    const hit = this.enhancedWidgetOf(e.target);
    if (hit && !(e.target as Element).closest(pageMarks().nativeActionSelector)) e.stopPropagation();
  };

  private onScroll = (target: EventTarget | null): void => {
    this.queueStickyUpdate();
    // Remember a wide table's sideways scroll: the editor re-renders tables
    // after edits and when they scroll far out of view
    const scrolled = target instanceof HTMLElement ? this.infos.get(target) : undefined;
    // A table drawn by Silverware Table (the sheet's box) scrolls as its own: the page's table keeps its scroll
    if (scrolled && target instanceof HTMLElement && !target.classList.contains(DRAWN_CLASS)) {
      this.scrollLefts.set(scrolled.key, target.scrollLeft);
      this.scrollTops.set(scrolled.key, target.scrollTop);
    }
    this.anchor.scrolled(target);
  };

  /**
   * Keeps the toolbar, grips and an open menu on what they belong to while the
   * page or the table scrolls; hides them only once that is out of view
   */
  private followScroll(): void {
    if (this.features.some((f) => f.pointerBusy?.() === "drag")) return;
    const widget = this.hoverWidget;
    const info = widget && this.infos.get(widget);
    if (!widget || !info || renderedTable(widget) !== info.table || !isShown(widget, info, info.table)) {
      this.hideFloating(true);
      return;
    }
    this.toolbar.show(widget, info);
    const cell = this.hoverCell;
    if (cell && cell.isConnected && isShown(widget, info, cell)) {
      this.cellHovered(widget, info, cell);
    }
    // A cell gone with its table rendered anew (an edit) did not leave the view: menus open on it stay (a header's, opened as the edit was saved)
    else this.endHover(!cell || cell.isConnected);
    // The table moved under a pointer that did not: the + where the pointer is now
    this.insert.followPointer();
    // Another cell under a pointer that did not move
    if (this.navigating) this.markNavigating();
  }

  windowChanged(): void {
    this.hideFloating(true);
    // What the board drew is taken away after it: the tables it covered once that is done
    this.queueUncover();
  }

  shownPart(widget: HTMLElement, info: WidgetInfo, cell: HTMLElement): Rect | undefined {
    return shownPart(widget, info, cell);
  }

  // ---- layout: what follows scrolling ------------------------------------------

  /** After scrolling or rendering (queued once per frame): the sticky header, then what points at it */
  private followLayout(): void {
    if (this.stopped) return;
    // The cell's popup stays over its cell, before what is placed by it (a formula's help)
    this.cellEditor.placePopup();
    // The features' panels follow what they are anchored to (a formula's help: the popup placed first)
    this.panels.placeAll();
    for (const feature of this.features) feature.layoutChanged?.();
    this.insert.showDots();
    // After the header has moved: controls that point at it follow
    this.followScroll();
  }

  innerBox(widget: HTMLElement): Rect {
    return innerBox(widget);
  }

  scrollsInside(widget: HTMLElement): boolean {
    return scrollsInside(widget);
  }

  scrollBoxAt(target: EventTarget | null): HTMLElement | undefined {
    for (const feature of this.features) {
      const box = feature.scrollBox?.(target);
      if (box) return box;
    }
    return undefined;
  }

  scrollParentOf(element: HTMLElement): HTMLElement | undefined {
    return scrollParentOf(element);
  }

  viewBounds(element: HTMLElement, besidePanels?: boolean): Rect {
    return viewBounds(element, besidePanels);
  }

  heldBounds(info: WidgetInfo): Rect {
    return heldBounds(info);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    this.holdShift(e.key === "Shift" && !e.ctrlKey && !e.altKey && !e.metaKey);
    // The settings dialog's keys are its own (not a selected cell's, not the table menu's), a feature's dialog's too
    if (e.target instanceof Node && this.dialogs.contains(e.target)) return;
    if (this.settingsDialog?.isOpen && e.target instanceof Node && this.settingsDialog.contains(e.target)) return;
    // Keys may scroll (PageDown, a cell editor moving to the next cell): a table written is not held in place against them
    this.anchor.drop();
    // Esc during a drag that Esc cancels is the drag's (its own listener)
    if (e.key === "Escape" && this.escapableDrags > 0) return;
    // Ctrl held over cells selected (select mode), not in a field: Ctrl+arrows move the selection as they move a cell
    // editor, so the move cursor shows as it does there (Ctrl let go, the window left: no more)
    const inField = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
    if (e.key === "Control" && !e.repeat && !inField && !this.cellEditor.active && this.shownTables().some((info) => this.selectedCells(info).length > 0)) {
      this.navigating = true;
      this.markNavigating();
    }
    // Keys typed in an overlay of Silverware Core's stack are its own, any plugin's (Silverware Toolbar's popup over a
    // column selected: its Esc closes it, the selection kept), not the selection's under it
    const from = e.composedPath()[0];
    if (from instanceof Node && overlays.at(from)) return;
    // (An Esc an overlay asking it from anywhere took, Silverware Core's stack's: not the selection's too)
    if (e.key === "Escape" && e.defaultPrevented) return;
    // A name typed in a menu's title: its keys are the field's (Esc leaves the name, not the menu)
    if (e.target instanceof HTMLInputElement && e.target.closest(".swt-menu")) return;
    // A menu's keys are its own (arrows go along it, Enter runs a button, Esc closes it: Silverware Core's), not the
    // selection's under it
    if (e.target instanceof Element && e.target.closest(".swt-menu")) return;
    if (this.cellMenuKey(e)) return;
    // A feature picking a place with the next press (Move table…) has the keys first
    const picking = this.features.find((f) => f.pointerBusy?.() === "pick");
    if (picking?.keyDown?.(e)) return;
    for (const feature of this.features) if (feature !== picking && feature.keyDown?.(e)) return;
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    if (e.key === "Control") this.cellEditor.setNavigating(false);
    if (e.key === "Shift") this.holdShift(false);
  };

  // SilverBullet's tables a drawn one stands for (not decorated meanwhile), and their showing once it is gone
  private readonly covered = new Set<HTMLElement>();
  // The keys a drawn table has stood for (DRAWN_CLASS): once it is gone, SilverBullet's table of the key is shown as
  // itself again, rendered anew meanwhile or not (what the features placed in the table standing for the key, a
  // width handle, was in the drawn one)
  private readonly drawnKeys = new Set<TableKey>();
  private readonly queueUncover: () => void;
  // The dots of the + placed anew in the next frame (InsertControls.showDots)
  private readonly queueDots: () => void;

  // A write of each table going on: the next of the table waits for it
  private readonly writing = new Map<TableKey, Promise<void>>();
  // What the last writes of a table wrote (its text, where, its pins) and the texts they replaced, until it is
  // rendered so: a write from the table as it was (rendered before those) writes it as they left it
  private readonly ownWrites = new Map<TableKey, { readonly revision: TableRevision; readonly pins: Pins; readonly replaced: ReadonlySet<TableRevision> }>();

  // Drags going on that Esc cancels (host.drag with `escape`)
  private escapableDrags = 0;

  // Where a hovering pointer was last
  private lastPointer: PointerAt | undefined;

  // The pointer left the window: the + goes (no move tells it so)
  private onPointerOut = (e: PointerEvent): void => {
    if (e.relatedTarget !== null) return;
    this.lastPointer = undefined;
    this.insert.pointerLeft();
  };

  /**
   * While Ctrl is held in a cell editor the pointer shows the move cursor over
   * a table: on the cell under it only (the table where it is between cells),
   * moved with it. A class on an ancestor of every cell (body) made the browser
   * recalculate the whole page's style on every press and release of Ctrl.
   */
  private markNavigating(): void {
    const pointer = this.lastPointer;
    const under = this.navigating && pointer ? this.doc.elementFromPoint?.(pointer.clientX, pointer.clientY) : null;
    const table = `${widgetSelector()}.swt-table`;
    const target = under?.closest<HTMLElement>(`${table} td, ${table} th`) ?? under?.closest<HTMLElement>(table) ?? undefined;
    if (target === this.navigatingAt) return;
    this.navigatingAt?.classList.remove(NAVIGATING_CLASS);
    this.navigatingAt?.removeAttribute(`data-${NAVIGATING_CLASS}`);
    target?.classList.add(NAVIGATING_CLASS);
    target?.setAttribute(`data-${NAVIGATING_CLASS}`, "");
    this.navigatingAt = target;
  }

  private onPointerMove = (e: PointerEvent): void => {
    this.lastPointer = { pointerType: e.pointerType, clientX: e.clientX, clientY: e.clientY };
    if (this.navigating) this.markNavigating();
    // Over another plugin's over the window (a database's peek): no + of a table under it
    if (this.underOthers(e.target)) this.insert.pointerLeft();
    else this.insert.pointerMoved(e);
  };

  /**
   * Whether a node is in something another plugin shows over the window (a database's peek, a chart's full screen):
   * marked so (shared/overwindow.ts), and holding no table (a table in full screen, the sheet's board, are ours). The
   * controls placed by the pointer stand back there, as a table may lie under it
   */
  private underOthers(target: EventTarget | null): boolean {
    const over = overWindowOf(target);
    return !!over && !over.matches(widgetSelector()) && !over.querySelector(widgetSelector());
  }

  private onMouseMove = (e: MouseEvent): void => {
    // A pressed button: dragging a scrollbar or selecting; the controls stay where they are
    const busy = this.pointerBusy();
    // The toolbar's ⋯ menu keeps the controls where they are; with a cell's menu open the grips follow the pointer
    if (this.tableMenu.kind === "table" || busy === "drag" || e.buttons !== 0) return;
    const target = e.target;
    if ((target instanceof Node && this.isFloating(target)) || this.insert.inBand) {
      this.cancelHide();
      return;
    }
    if (this.underOthers(target)) {
      if (!busy) this.scheduleHide();
      return;
    }
    // Over the table, or just above its header (where its tab is, and the pointer comes in from above)
    const above = this.enhancedWidgetOf(target) ? undefined : this.aboveHeader(e);
    const hit = above ? ([above.widget, above.info] as const) : this.enhancedWidgetOf(target);
    if (!hit) {
      if (!busy && !overScrollbar(e)) this.scheduleHide();
      return;
    }
    const [widget, info] = hit;
    this.cancelHide();
    if (this.hoverWidget !== widget) {
      // A menu open: the controls stay in its table (its grips follow the pointer there)
      if (busy) return;
      this.hoverWidget = widget;
      this.toolbar.show(widget, info);
    }
    // The grips stay with the edited cell (hoverEdited)
    if (this.cellEditor.active) return;
    // Not over a cell (e.g. the table's own scrollbar): the grips stay on the last cell; above the header, its cell there
    const cell = above ? above.cell : this.tableCellOf(info, target);
    if (cell && cell !== this.hoverCell) {
      this.hoverCell = cell;
      this.cellHovered(widget, info, cell);
    }
  };

  // ---- cell editing ------------------------------------------------------

  cellRef(info: WidgetInfo, cell: HTMLTableCellElement): CellRef | undefined {
    return this.rows.cellRef(info, cell);
  }

  cellUnder(target: EventTarget | null, key?: TableKey): CellHit | undefined {
    const hit = this.enhancedWidgetOf(target);
    if (!hit || (key !== undefined && hit[1].key !== key)) return undefined;
    const [widget, info] = hit;
    const cell = this.tableCellOf(info, target);
    const ref = cell && this.cellRef(info, cell);
    return cell && ref ? { widget, info, cell, ref } : undefined;
  }

  rowOf(info: WidgetInfo, tr: HTMLTableRowElement): number {
    return this.rows.rowOf(info, tr);
  }

  /** The header row and the shown body rows, in display order */
  shownRows(info: WidgetInfo): HTMLTableRowElement[] {
    return this.rows.shownRows(info);
  }

  /** A setting's value, falling back to its default when unset or not valid */
  async setting<K extends keyof typeof SETTINGS>(name: K): Promise<SettingValue<K>> {
    const { path, parse } = SETTINGS[name];
    const fallback = SETTINGS[name].default as SettingValue<K>;
    try {
      const value = (parse as (v: unknown) => SettingValue<K> | undefined)(
        await this.platform.settings.get(path, fallback),
      );
      return value ?? fallback;
    } catch {
      return fallback;
    }
  }

  cellAt(info: WidgetInfo, ref: CellRef, includeHidden = false): HTMLTableCellElement | undefined {
    return this.rows.cellAt(info, ref, includeHidden);
  }

  focusEditor(widget: HTMLElement): void {
    // Not after a touch (core/touch-keyboard.ts)
    if (this.touchKeyboard.letGoOfFocus()) return;
    widget.closest<HTMLElement>(EDITOR_SELECTOR)?.focus({ preventScroll: true });
  }

  // ---- writing tables -----------------------------------------------------

  writeTable(target: TableTarget, change: (table: TableModel) => TableModel | undefined, options: WriteOptions = {}): Promise<WriteResult> {
    return this.writeTo(target, this.modelChange(change, options), options);
  }

  /** A write of a table by its target */
  private writeTo(target: TableTarget, change: TableWriteChange, options: WriteOptions): Promise<WriteResult> {
    // Rendered: written as its widget's, so the view stays where it was
    const widget = this.widgetForKey(target.key);
    const info = widget && this.infos.get(widget);
    return info && info.revision === target.revision ? this.writeAt(info, widget, change, options) : this.writeAt(target, undefined, change, options);
  }

  /**
   * A change of the model as the write pipeline takes it: made on its model,
   * what an edit does with attributes their owners declare a rule for applied
   * (model/rules.ts)
   */
  private modelChange(change: (table: TableModel) => TableModel | undefined, options: WriteOptions): TableWriteChange {
    return (before) => {
      const edited = change(before);
      return edited && withAttributeRules(before, edited, this.attributeRules(), options.rowMap, options.columnMap);
    };
  }

  newTableKey(): TableKey {
    return this.register.reserve(this.currentDocument);
  }

  /** The features' commands, once they started: a module turned off gives none */
  async commands(): Promise<readonly PageCommand[]> {
    await this.featuresStarted;
    return this.features.flatMap((feature) => feature.commands?.() ?? []);
  }

  async insertTable(table: TableModel, place?: InsertPlace, also?: TableChange, key?: TableKey): Promise<WriteResult> {
    const result = await this.insertTableNow(table, place, also, key);
    // Not written: no table gets the key made for it
    if (key && result !== "written") this.register.release(key);
    return result;
  }

  private async insertTableNow(model: TableModel, place: InsertPlace | undefined, also: TableChange | undefined, key: TableKey | undefined): Promise<WriteResult> {
    try {
      // The page open as its tables are read: what the write writes
      const document = await this.platform.editor.documentName();
      const tables = (await this.store.tables(document)) ?? [];
      // After the table (where it is now; gone: at the page's end), at the cursor as it is now (the editor moved it with
      // any edit made meanwhile, a dialog open), else at the page's end; an empty line around it
      const after = place && "after" in place && tables.some((table) => table.key === place.after.key) ? place.after.key : undefined;
      const at = place && "at" in place ? await this.store.placeAtCursor?.(document) : undefined;
      const changed = also && tables.find((table) => table.key === also.key);
      if (also && !changed) {
        this.notify(NOT_SAVED, "error");
        return "failed";
      }
      const edits: TableEdit[] = [{ kind: "insert", model, ...(after ? { after } : {}), ...(at ? { at } : {}), ...(key ? { key } : {}) }];
      if (also && changed) edits.push({ kind: "write", key: also.key, expects: changed.revision, model: also.change(changed.model) });
      const report = await this.store.apply(await this.store.plan({ document, edits }));
      if (report.skipped) {
        this.notify(`Silverware Table: the table was not written (${report.skipped.reason})`, "error");
        return "failed";
      }
      await this.readDocumentAfterWrite(document);
      return "written";
    } catch (e) {
      console.error("Silverware Table: could not write the table", e);
      this.notify(`Silverware Table: could not write the table (${String(e)})`, "error");
      return "failed";
    }
  }

  /**
   * A table written where `given` says it is in the page; `shown` its table
   * rendered, if it is. A table's writes one after the other: each waits for
   * the one before and writes the table as that one wrote it (SilverBullet
   * renders the table anew later, or not at all where it is far out of view);
   * else it would find the table changed since the caller saw it. A cell
   * editor open in the table written with a cell to edit after it (a +
   * pressed, Insert row) is saved first, as a press elsewhere would: kept
   * open, a table drawn for its key (the sheet's) would not be drawn anew
   * under it
   */
  private async writeAt(given: TableTarget, shown: HTMLElement | undefined, change: TableWriteChange, options: WriteOptions): Promise<WriteResult> {
    const key = given.key;
    if (options.focus && this.cellEditor.active?.key === key) await this.saveEditing();
    const before = this.writing.get(key);
    let release!: () => void;
    const mine = new Promise<void>((resolve) => (release = resolve));
    this.writing.set(key, mine);
    if (before) await before;
    try {
      return await this.writeNow(given, this.widgetForKey(key) ?? shown, change, options);
    } finally {
      if (this.writing.get(key) === mine) this.writing.delete(key);
      release();
    }
  }

  /**
   * The table a write is for, among the page's tables read now: as the caller
   * saw it (its revision), else (the caller's from before the table's last
   * writes, not rendered anew yet) as those writes left it, the pins the
   * caller set moved by what they changed in them, as pins are set whole
   */
  private writeTarget(tables: readonly StoredTable[], given: TableTarget, options: WriteOptions): { stored: StoredTable; options: WriteOptions } | undefined {
    const stored = tables.find((table) => table.key === given.key);
    if (!stored) return undefined;
    if (given.revision === stored.revision) return { stored, options };
    const own = this.ownWrites.get(given.key);
    if (!own || own.revision !== stored.revision || !own.replaced.has(given.revision)) return undefined;
    const was = "pins" in given ? (given as TableInfo).pins : undefined;
    const set = options.pins;
    if (set && was) {
      const moved = (side: keyof typeof set) => Math.max(0, set[side] + own.pins[side] - was[side]);
      options = { ...options, pins: { top: moved("top"), bottom: moved("bottom"), left: moved("left"), right: moved("right") } };
    }
    return { stored, options };
  }

  private async writeNow(given: TableTarget, widget: HTMLElement | undefined, change: TableWriteChange, asked: WriteOptions): Promise<WriteResult> {
    // The row held as it was before this write set it: put back where the write is left
    let heldBefore: typeof this.held | "unset" = "unset";
    try {
      // What the write needs read is read before the page's tables (other
      // pages, which take a while), so the tables the edit is made from are
      // not stale by the time it is written
      for (const feature of this.features) await feature.prepareWrite?.(given);
      // The page open as its tables are read: what the write writes
      const document = await this.platform.editor.documentName();
      const tables = await this.store.tables(document);
      const target = tables && this.writeTarget(tables, given, asked);
      if (!tables || !target) {
        this.notify(NOT_SAVED, "error");
        return "failed";
      }
      const { stored, options } = target;
      const key = given.key;
      const taken = { n: 0 };
      const { focus, columnMap } = options;
      // The edits features hold for the table go into it first: the change applies to the table as shown
      const held = this.features.flatMap((f) => f.pendingEdits?.(given) ?? []);
      const beforeModel = this.withHeld(stored.model, held);
      const editedModel = change(beforeModel, stored.model);
      if (!editedModel) {
        this.notify(NOT_SAVED, "error");
        return "failed";
      }
      const fixed = this.changesFixed(beforeModel, editedModel, options);
      if (fixed) {
        this.notify(`Silverware Table: ${fixed}`, "info");
        return "failed";
      }
      const edited: WriteDocument = { tables, read: tables, key, formulas: (await this.store.pageFormulas(document)) ?? [] };
      for (const feature of this.features) await feature.prepareEdit?.(editedModel, edited);
      // The features' write steps (formulas), then the core's (pins, metadata)
      const edit: WriteEdit = { ...options, ...edited };
      let stepped = editedModel;
      for (const feature of this.features) if (feature.writeStep) stepped = feature.writeStep(beforeModel, stepped, edit);
      stepped = this.withPinsStored(beforeModel, stepped, options);
      const changedModel = this.asMetadataAllows(beforeModel, stepped, options, taken);
      // (Unchanged: written as the page has it, its store says, formatted as asked)
      if (await this.store.writesSame(document, stored, changedModel, options)) {
        for (const pending of held) pending.written();
        // (What was left out may be all the write had: said all the same)
        this.sayTaken(taken);
        return "unchanged";
      }
      for (const feature of this.features) {
        const why = feature.refusesWrite?.(beforeModel, changedModel, edit);
        if (why) {
          this.notify(`Silverware Table: ${why}`, "info");
          return "failed";
        }
      }
      // Other tables the features change with it (those whose formulas refer
      // to it), in the same edit: one Ctrl+Z undoes it all
      // A table two features change: the later one sees the earlier one's change (the page's tables as changed so far)
      const others = this.othersWritten(edited, (feature, editedNow) => feature.otherTablesWritten?.(beforeModel, changedModel, { ...edit, ...editedNow }));
      const editedNow = others.edited;
      // Other tables the caller changes with it
      for (const changed of options.also ?? []) {
        const also = tables.find((table) => table.key === changed.key);
        if (!also || changed.key === key) {
          this.notify(NOT_SAVED, "error");
          return "failed";
        }
        others.written.set(changed.key, changed.change(others.written.get(changed.key) ?? also.model));
      }
      const edits: TableEdit[] = [
        {
          kind: "write",
          key,
          expects: stored.revision,
          model: changedModel,
          ...(columnMap ? { columnMap } : {}),
          ...(options.tidy ? { tidy: true } : {}),
        },
      ];
      for (const [other, model] of others.written) {
        const read = tables.find((table) => table.key === other)!;
        edits.push({ kind: "write", key: other, expects: read.revision, model: this.asMetadataAllows(read.model, model, {}, taken) });
      }
      // The page's formulas in its text that the features change with them (their references to the table)
      const formulas = this.features.flatMap((feature) => feature.pageFormulasWritten?.(beforeModel, changedModel, { ...edit, ...editedNow }) ?? []);
      const plan = await this.store.plan({ document, edits, ...(formulas.length ? { formulas } : {}) });
      if (plan.skipped) {
        this.cellEditor.dropPending();
        this.notify(`Silverware Table: the table was not saved (${plan.skipped.reason})`, "error");
        return "failed";
      }
      if (!plan.changes) {
        for (const pending of held) pending.written();
        this.sayTaken(taken);
        return "unchanged";
      }
      const left = plan.formulasLeft ?? [];
      if (left.length) {
        const which = left.length === 1 ? "a formula" : `${left.length} formulas`;
        this.notify(`Silverware Table: ${which} written in the page (silverware.table.evaluate) did not follow the table, left as written (${left.join("; ")})`, "info");
      }
      // What follows the table once it is rendered anew (the cell to edit, the row held), set before it is written: put
      // back where the write is left
      heldBefore = this.held;
      if (focus) this.cellEditor.editAfterWrite(key, focus);
      this.holdAfterWrite(key, options);
      if (widget && !widget.classList.contains(DRAWN_CLASS)) {
        this.scrollLefts.set(key, widget.scrollLeft);
        this.scrollTops.set(key, widget.scrollTop);
      }
      // (A table Silverware Table draws is its feature's to place, in a box whose scroll the write does not move)
      if (widget && !widget.classList.contains(DRAWN_CLASS)) this.anchor.set(widget, key);
      const report = await this.store.apply(plan);
      if (report.skipped) {
        this.cellEditor.dropPending();
        this.held = heldBefore;
        this.notify(`Silverware Table: the table was not saved (${report.skipped.reason})`, "error");
        return "failed";
      }
      // Its columns moved: the view and the features follow them, once they are (a table rendered anew already, as
      // written, applying the view anew; one rendered later applies it as it shows)
      if (columnMap) {
        this.views.set(key, remapColumns(this.viewOf(given), columnMap));
        for (const feature of this.features) feature.columnsMoved?.(key, columnMap);
        const shown = this.widgetForKey(key);
        const now = shown && this.infos.get(shown);
        if (shown && now && now.revision === report.revisions.get(key)) this.viewChanged(shown, now);
      }
      // What this write made of the table: a caller from before it finds the table as it left it (writeTarget)
      const revision = report.revisions.get(key);
      const last = this.ownWrites.get(key);
      if (revision) this.ownWrites.set(key, { revision, pins: metaPins(changedModel), replaced: new Set(last?.revision === stored.revision ? last.replaced : []).add(stored.revision) });
      await this.readDocumentAfterWrite(document);
      for (const pending of held) pending.written();
      this.sayTaken(taken);
      return "written";
    } catch (e) {
      this.cellEditor.dropPending();
      if (heldBefore !== "unset") this.held = heldBefore;
      console.error("Silverware Table: could not save the table", e);
      this.notify(`Silverware Table: could not save the table (${String(e)})`, "error");
      return "failed";
    }
  }

  /** Shows the table's markdown by moving the cursor into it: to its start, or into a cell */
  private async showSource(info: WidgetInfo, at?: { readonly ref: CellRef; readonly cell: HTMLTableCellElement; readonly x: number; readonly y: number }): Promise<void> {
    this.hideFloating(true);
    if (!(await this.adapter.showSource(info, at))) this.notify(NOT_SAVED.replace(", nothing was saved", ""), "error");
  }

  /** What holds the pointer, if anything (Feature.pointerBusy): a drag, a menu open */
  private pointerBusy(): "drag" | "menu" | "pick" | undefined {
    return this.features.map((f) => f.pointerBusy?.()).find(Boolean);
  }

  /**
   * The table whose header the pointer is just above (HOVER_ABOVE), across
   * the table's width, and the header's cell under it; not a table under what
   * is over the window
   */
  private aboveHeader(e: MouseEvent): { widget: HTMLElement; info: WidgetInfo; cell: HTMLTableCellElement | undefined } | undefined {
    for (const info of this.shownTables()) {
      const widget = this.widgetOf(info);
      const header = info.table.rows[0];
      if (!header || !widget.isConnected || underWindow(widget)) continue;
      const top = header.getBoundingClientRect().top;
      const { left, right } = info.table.getBoundingClientRect();
      if (e.clientY < top - HOVER_ABOVE || e.clientY >= top || e.clientX < left || e.clientX >= right) continue;
      const cell = Array.from(header.cells).find((c) => {
        const r = c.getBoundingClientRect();
        return e.clientX >= r.left && e.clientX < r.right;
      });
      return { widget, info, cell };
    }
    return undefined;
  }

  /** As if the pointer were over this cell: the grips go to its row and column */
  private hoverAt(widget: HTMLElement, info: WidgetInfo, cell: HTMLTableCellElement | undefined): void {
    if (!cell || cell === this.hoverCell || this.cellEditor.active) return;
    this.hoverCell = cell;
    this.cellHovered(widget, info, cell);
  }

  /** A cell is hovered or edited (or the page moved under it): the features follow it */
  private cellHovered(widget: HTMLElement, info: WidgetInfo, cell: HTMLTableCellElement): void {
    const ref = this.cellRef(info, cell);
    for (const feature of this.features) {
      feature.cellHovered?.(widget, info, cell);
      if (ref) feature.hovered?.(info, ref);
    }
  }

  selectionChanged(): void {
    // In the next frame: a selection shown again as its table is enhanced would measure it amid the features' writes
    this.queueDots();
    for (const feature of this.features) feature.selectionChanged?.();
  }

  selectionLeaves(info: WidgetInfo, from: CellRef, step: readonly [number, number]): ((edit: boolean) => void) | undefined {
    for (const feature of this.features) {
      const go = feature.selectionLeaves?.(info, from, step);
      if (go) return go;
    }
    return undefined;
  }

  addressFrame(info: WidgetInfo): AddressFrame | undefined {
    for (const feature of this.features) {
      const frame = feature.addressFrame?.(info);
      if (frame) return frame;
    }
    return undefined;
  }

  // ---- floating UI: the toolbar ----------------------------------------------

  floating<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className: string,
    testId: string,
  ): HTMLElementTagNameMap[K] {
    const element = this.doc.createElement(tag);
    element.className = `swt-floating ${className}`;
    // (Its kind, given by its maker: what a test finds it by, apart from its classes)
    element.dataset.testid = testId;
    this.made.add(element);
    element.addEventListener("mousedown", (e) => {
      // keep the focus where it is (e.g. in a filter field); a field takes the press
      if (!(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) e.preventDefault();
    });
    this.doc.body.append(element);
    return element;
  }

  private floatingButton(className: string, testId: string, title: string, icon: string): HTMLButtonElement {
    const button = this.floating("button", className, testId);
    button.type = "button";
    button.tabIndex = -1;
    button.title = title;
    button.setAttribute("aria-label", title);
    button.innerHTML = icon;
    return button;
  }

  openDialog(options: DialogOptions): Dialog {
    return this.dialogs.open(options);
  }

  floatingMenu(title: string, entries: readonly MenuEntry[], options: FloatingMenuOptions): FloatingMenu {
    // (One menu at a time, across plugins: Silverware Core's closes the one open as another opens)
    const menu = floatingMenu(this.doc, title, entries, options);
    this.made.add(menu.element);
    return menu;
  }

  download(file: string, data: Uint8Array, type: string): void {
    const win = this.doc.defaultView!;
    const url = win.URL.createObjectURL(new Blob([data as BlobPart], { type }));
    // A link clicked at once: the browser's download, under the file's name. Not put into the page: its click would
    // reach the window's listeners, and with a dialog open (Export to Excel's) a click beside it is cancelled
    const link = this.doc.createElement("a");
    link.href = url;
    link.download = file;
    link.click();
    // Once the browser has taken the file
    win.setTimeout(() => win.URL.revokeObjectURL(url), 60_000);
  }

  isFloating(node: Node): boolean {
    // In what the core made floating (floating, the panels, menus), whoever fills it; a dialog (the settings' too, of
    // their own: a press in them is no press beside the tables), the adapter's marks inside cells
    for (let el: Node | null = node; el; el = el.parentNode) if (el instanceof Element && this.made.has(el)) return true;
    return this.dialogs.contains(node) || !!this.settingsDialog?.contains(node) || this.adapter.owns(node);
  }

  place(element: HTMLElement, left: number, top: number): void {
    const win = this.doc.defaultView!;
    // Measured at the window's left edge: placed further right, a box of no set width is as narrow as the room
    // left of it, and placing it again by that width would move it left and widen it on every call
    element.style.left = "0px";
    const maxLeft = Math.max(4, win.innerWidth - element.offsetWidth - 4);
    element.style.left = `${Math.round(Math.max(4, Math.min(left, maxLeft)))}px`;
    element.style.top = `${Math.round(top)}px`;
    element.classList.add("swt-visible");
  }

  private cancelHide(): void {
    clearTimeout(this.hideTimer);
    this.hideTimer = undefined;
  }

  private scheduleHide(): void {
    if (!this.hoverWidget || this.hideTimer) return;
    this.hideTimer = setTimeout(() => {
      this.hideTimer = undefined;
      this.hideFloating();
    }, 300);
  }

  /** No cell is hovered: the grips go, and with `closeMenus` an open menu */
  private endHover(closeMenus: boolean): void {
    this.hoverCell = undefined;
    for (const feature of this.features) feature.hoverEnded?.(closeMenus);
  }

  private hideFloating(closeMenus = false): void {
    this.endHover(closeMenus);
    this.tableMenu.close();
    this.toolbar.hide();
    this.insert.hidePointers();
    this.hoverWidget = undefined;
  }

  // ---- the cell menu: right click, a long press, the Menu key ------------------

  /**
   * The menu of a cell, or of the cells selected when it is one of them: what
   * the features offer (Feature.cellMenuEntries), in their groups' order.
   * False when none offers anything: the browser's menu stays.
   */
  openCellMenu(info: WidgetInfo, at: CellRef, point: { x: number; y: number }): boolean {
    const widget = this.widgetForKey(info.key);
    const now = widget && this.infos.get(widget);
    return !!widget && !!now && this.openCellMenuAt(widget, now, at, point);
  }

  /** A feature's own menu at a point in no table's cell, and that feature; none where no feature has one */
  private pointMenuAt(target: Element, point: { x: number; y: number }): { readonly feature: AdapterFeature; readonly open: () => void } | undefined {
    for (const feature of this.features) {
      const open = feature.pointMenu?.(target, point);
      if (open) return { feature, open };
    }
    return undefined;
  }

  /** Opens a feature's own menu (pointMenuAt); the others' menus end, as for the cell menu */
  private openPointMenu(menu: { readonly feature: AdapterFeature; readonly open: () => void } | undefined): boolean {
    if (!menu) return false;
    this.tableMenu.close();
    for (const feature of this.features) if (feature !== menu.feature) feature.cellMenuOpened?.();
    if (this.pressedWith === "touch") this.takePress();
    menu.open();
    return true;
  }

  private openCellMenuAt(widget: HTMLElement, info: WidgetInfo, at: CellRef, point: { x: number; y: number }): boolean {
    // A feature's own menu there instead (rows selected whole: theirs); the others' menus and picking end, as for the cell menu
    const taker = this.features.find((f) => f.cellMenu?.(info, at, point));
    if (taker) {
      for (const feature of this.features) if (feature !== taker) feature.cellMenuOpened?.();
      if (this.pressedWith === "touch") this.takePress();
      return true;
    }
    let cells: readonly CellRef[] = [at];
    for (const feature of this.features) {
      const selected = feature.selectedCells?.(info, at);
      if (selected) {
        cells = selected;
        break;
      }
    }
    // Cells not changed by hand (a pivot's): nothing that changes them offered
    const fixed = this.readOnly(this.tableOf(info), cells);
    const groups = this.features
      .flatMap((f) => [f.cellMenuEntries?.(info, cells) ?? []].flat())
      .filter((group) => group.entries.length > 0 && !(fixed && CELL_MENU_CHANGES.has(group.order)))
      .sort((a, b) => a.order - b.order);
    if (groups.length === 0) return false;
    const entries = groups.flatMap((group, i): MenuEntry[] => [...(i ? [{ kind: "separator" as const }] : []), ...group.entries]);
    if (this.pressedWith === "touch") this.takePress();
    const header = cellText(info.table.rows[0]!.cells[at.column]!) || `column ${at.column + 1}`;
    // One cell: its name (a header's: its column's) in the title, a pencil to change it
    const naming =
      cells.length === 1
        ? this.menuNaming(info, at.row === 0 ? { kind: "column", column: at.column } : { kind: "cell", row: at.row, column: at.column })
        : undefined;
    const title =
      cells.length > 1
        ? `${cells.length} cells`
        : at.row === 0
          ? naming?.name
            ? `Column: ${naming.name}`
            : `Column: ${header}`
          : naming?.name
            ? `Cell: ${naming.name}`
            : `Cell: ${header}, row ${at.row}`;
    for (const feature of this.features) feature.cellMenuOpened?.();
    // The grips at the cell the menu is for (a long press, the Menu key: no pointer moved there)
    const cell = this.cellAt(info, at);
    if (cell && !this.cellEditor.active && cell !== this.hoverCell) {
      if (this.hoverWidget !== widget) {
        this.hoverWidget = widget;
        this.toolbar.show(widget, info);
      }
      this.hoverCell = cell;
      this.cellHovered(widget, info, cell);
    }
    this.tableMenu.show(widget, title, entries, { kind: "cell", point }, undefined, naming);
    return true;
  }

  /** The cell a pointer event is on, in an enhanced table; not in the cell editor (its menu is the browser's) */
  private cellOfEvent(target: EventTarget | null): [HTMLElement, WidgetInfo, CellRef] | undefined {
    if (!(target instanceof Element) || target.closest(".swt-cell-editor")) return undefined;
    const hit = this.cellUnder(target);
    return hit && [hit.widget, hit.info, hit.ref];
  }

  /** Right click (Shift+right click: the browser's menu) */
  private onContextMenu = (e: MouseEvent): void => {
    if (this.besideDialog(e)) return;
    if (e.shiftKey) return;
    // A long press opened it already (Android fires this too)
    if (this.pressTaken()) {
      e.preventDefault();
      return;
    }
    const point = { x: e.clientX, y: e.clientY };
    const hit = this.cellOfEvent(e.target);
    if (hit && this.openCellMenuAt(hit[0], hit[1], hit[2], point)) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (!hit && e.target instanceof Element && this.openPointMenu(this.pointMenuAt(e.target, point))) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    // Its press saved a cell being edited and the table was rendered anew, not enhanced yet: the menu once it is
    const widget = !hit && e.target instanceof Element ? e.target.closest<HTMLElement>(widgetSelector()) : null;
    const table = widget && renderedTable(widget);
    if (!widget || !table || this.infos.get(widget)?.table === table || this.ownTable(widget) || widget.dataset.swtUnsupported) return;
    e.preventDefault();
    e.stopPropagation();
    void this.enhance(widget, table).then(() => {
      const again = this.cellOfEvent(this.doc.elementFromPoint?.(point.x, point.y) ?? null);
      if (again) this.openCellMenuAt(again[0], again[1], again[2], point);
    });
  };

  /** What pressed (pressedWith); a long press on a touch screen: the cell menu, where no right click is (iOS fires no contextmenu) */
  private onPointerDown = (e: PointerEvent): void => {
    // (Not prevented: a touch scrolls the page under the dialog looked under)
    if (this.besideDialog(e)) return;
    this.stopLongPress?.();
    // What pressed, for CSS (set only when it changes: the page's style is worked out again)
    const root = this.doc.documentElement;
    if (e.pointerType && root.dataset.swtPointer !== e.pointerType) root.dataset.swtPointer = e.pointerType;
    // A new press: the mouse events of the press taken are over
    this.pressTakenAt = 0;
    // A feature's own element in a cell (the fill handle) is no long press on the cell
    if (e.pointerType !== "touch" || (e.target instanceof Node && this.isFloating(e.target))) return;
    const hit = this.cellOfEvent(e.target);
    const point = { x: e.clientX, y: e.clientY };
    // In no table's cell: a feature's own menu there, where one has one
    const menu = !hit && e.target instanceof Element ? this.pointMenuAt(e.target, point) : undefined;
    if (!hit && !menu) return;
    this.stopLongPress = watchPress(this.doc.defaultView!, e, {
      longPress: () => {
        if (hit && this.tableMenu.kind !== "cell") this.openCellMenuAt(hit[0], hit[1], hit[2], point);
        else this.openPointMenu(menu);
      },
    });
  };

  /** The Menu key or Shift+F10 in a cell editor: the menu of the edited cell (or of the cells selected) */
  private cellMenuKey(e: KeyboardEvent): boolean {
    if (e.key !== "ContextMenu" && !(e.key === "F10" && e.shiftKey)) return false;
    const editing = this.cellEditor.active;
    const info = editing && this.infos.get(editing.widget);
    if (!editing || !info) return false;
    const rect = editing.cell.getBoundingClientRect();
    if (!this.openCellMenuAt(editing.widget, info, { row: editing.row, column: editing.column }, { x: rect.left, y: rect.bottom })) return false;
    e.preventDefault();
    e.stopPropagation();
    return true;
  }

  shownRect(widget: HTMLElement, info: WidgetInfo): Rect {
    return shownRect(widget, info);
  }
}
