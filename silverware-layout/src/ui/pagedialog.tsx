// The settings dialog (the command "Silverware Layout: Settings"), three tabs, each row named by where it holds
// (this page, all pages, this device), the same in each: a slider, the value typed and ↺, and under them what it
// follows while it has no value of its own (the field empty, that value its placeholder); moved or typed in, it is its
// own, ↺ takes it back:
// - Page: the text's width, this page's (or all pages') and all pages' (or the theme's), in px or % of the pane, the
//   sliders marked with the guides and snapping to them; and where the text stands (docs/archive/silverware-layout-text-align.md),
//   all pages' (or centred) and this page's (or all pages'), each a pick list.
// - Font: the editor's font size for all pages (or the theme's) and this device's zoom (or the size of all pages), as
//   Ctrl + scroll sets it, with whether Ctrl + scroll zooms at all (docs/archive/silverware-layout-font-size.md).
//   While a slider is held, the dialog all but goes, its slider alone shown: the page under it seen as it changes
//   (on a phone the dialog takes the screen).
//   What is set shows on the page at once (the dialog held at the window's top, the page seen under it).
// - Guides: the widths a drag snaps to (a widget's bar, these sliders), each typed in its own row, in px or % of the
//   pane (the same switch as a width's), or by its slider, which held shows them on the page as it moves; Full width
//   the list's last row, a box. A line on top says what guides are, the list with none says so. Preview, held,
//   shows them on the page as typed, the dialog all but gone meanwhile; Restore defaults puts the
//   default ones back, once confirmed (saved, as all, on Save). Ascending as the tab is drawn, left in the order typed
//   until it is drawn again.
// Save writes what changed (the page's into its frontmatter, the default, the guides and the font into Library/Config), Cancel
// or Esc puts the page back. Silverware Core's dialog, the shared tabs and controls (shared/), classes `swl-dialog-*`.
// Drawn by Preact once, from its state (signals its parts read: docs/silverware-preact.md, *State in an island*).
import { SettingsForm } from "../../../shared/settingsform.ts";
import { type Signal, signal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import { type Dialog, type Dialogs, overlays } from "silverware-core";
import { afterDrawn } from "../../../shared/afterdrawn.ts";
import { Button } from "../../../shared/button.tsx";
import { Segments } from "../../../shared/controls.tsx";
import { Part } from "../../../shared/part.tsx";
import { TabButtons, TabPanel } from "../../../shared/tabs.tsx";
import { DEFAULT_GUIDES, FONT_SIZE_LIMITS, GUIDE_LIMITS, type Guide, guideName, guideOf, percentOf, readTextAlign, TEXT_ALIGN_NAMES, TEXT_ALIGNS, type TextAlign, validateFontSize, validateGuide } from "../model/settings.ts";
import { sameWidth, TEXT_WIDTH_LIMITS, validateTextWidth, type Width, type WidthUnit } from "../model/width.ts";
import { widthInPane } from "../core/widgetwidth.ts";
import { ICONS } from "./icons.ts";

const BASE = "swl-dialog";
// The segmented controls' base: shared/segments.css in the style page by the plugin's own
const SEGMENTS_BASE = "swl";
// How near a guide a slider's value snaps to it: px, and % of the pane
const SNAP: Readonly<Record<WidthUnit, number>> = { px: 12, "%": 1 };

const UNITS = [
  { value: "px", label: "px", title: "Pixels" },
  { value: "%", label: "%", title: "Percent of the editor's width" },
] as const;

/**
 * A tab of the dialog of another part of Silverware Layout's (the media's): the dialog knows none by name; it shows
 * its panel, asks whether it changed, and saves it with the rest on Save
 */
export type DialogTabPart = {
  readonly id: string;
  readonly title: string;
  /** Its panel's own class, beside the dialog's */
  readonly class: string;
  /** What its panel shows, drawn as the dialog is drawn; `changed` told as the user changes something in it */
  view(): ComponentChildren;
  changed(): boolean;
  // Saved; why not, as text
  save(): Promise<string | undefined>;
};

export type PageDialogStore = {
  readonly page: string;
  // As saved now: the page's own width, the default, the guides
  readonly pageWidth: Width | undefined;
  readonly defaultWidth: Width | undefined;
  // Where the text stands: the page's own, all pages' (each none: what it follows)
  readonly pageAlign: TextAlign | undefined;
  readonly defaultAlign: TextAlign | undefined;
  readonly guides: readonly Guide[];
  // Whether settings can be saved here (else only this page's width)
  readonly canSaveSettings: boolean;
  // Narrower than this (px), the pane gets no width of Silverware Layout's (a phone): said on the Page tab
  readonly minPaneWidth: number;
  // The editor's pane now (px): a slider's room, and what % are of
  paneWidth(): number;
  // The text's width the theme gives (px), Silverware Layout's own set aside
  themeWidth(): number;
  // The editor's font size for every page (none: the theme's), whether Font zoom is on, this device's zoom (none: none)
  readonly fontSize: number | undefined;
  readonly fontZoom: boolean;
  // Whether a pinch with two fingers zooms (the setting `fontZoom.pinch`), whether the files zoom with the font
  readonly fontPinch: boolean;
  readonly fontScaleFiles: boolean;
  readonly zoom: number | undefined;
  // The font size the theme gives (px)
  themeFontSize(): number;
  // The page shown as it would be with these, until `restore`
  preview(shown: Preview): void;
  restore(): void;
  // Each saved; why not, as text
  savePage(layout: { readonly width: Width | undefined; readonly align: TextAlign | undefined }): Promise<string | undefined>;
  saveDefault(width: Width | undefined): Promise<string | undefined>;
  saveDefaultAlign(align: TextAlign | undefined): Promise<string | undefined>;
  saveGuides(guides: readonly Guide[]): Promise<string | undefined>;
  saveFont(font: { readonly fontSize: number | undefined; readonly fontZoom: boolean; readonly fontPinch: boolean; readonly fontScaleFiles: boolean }): Promise<string | undefined>;
  // This device's zoom kept (none: taken off)
  saveZoom(size: number | undefined): void;
  // The guides shown on the page as a drag shows them (the page's width with them), until the function given back
  previewGuides(guides: readonly Guide[]): () => void;
  confirm(question: string): Promise<boolean>;
  flash(message: string, type: "info" | "error"): void;
  // Tabs of other parts, after its own (saved only where settings can be)
  readonly tabs?: readonly DialogTabPart[];
};

/** What the page is shown with while the dialog is open */
export type Preview = {
  readonly pageWidth: Width | undefined;
  readonly defaultWidth: Width | undefined;
  // Where the text stands: the page's own, all pages' (each none: what it follows)
  readonly pageAlign: TextAlign | undefined;
  readonly defaultAlign: TextAlign | undefined;
  readonly fontSize: number | undefined;
  readonly fontZoom: boolean;
  // Whether the files zoom with the font (none said: no)
  readonly scaleFiles?: boolean;
  readonly zoom: number | undefined;
};

/** All pages' alignment as saved, centred (its default) as none: what its pick list shows and is compared with */
const savedDefaultAlign = (store: PageDialogStore): TextAlign | undefined => (store.defaultAlign === "center" ? undefined : store.defaultAlign);

/** The font size being set: its own (or the theme's), its number as typed */
type FontField = { readonly own: boolean; readonly amount: string };

/** The font size of a field: none where it follows the theme, else its number, or why it is none */
function fontSizeOf(field: FontField): { readonly size?: number; readonly problem?: string } {
  if (!field.own) return {};
  const text = field.amount.trim();
  if (!text) return {};
  const size = Number(text);
  const problem = validateFontSize(size);
  return problem ? { problem } : { size };
}

/** A width being set: its own (or what it follows), its number as typed and its unit */
type Field = { readonly own: boolean; readonly amount: string; readonly unit: WidthUnit };

const fieldOf = (width: Width | undefined): Field => ({ own: !!width, amount: width ? String(width.amount) : "", unit: width?.unit ?? "px" });

/** A field's width: none where it follows another, else its number and unit, or why it is no width */
function widthOf(field: Field): { readonly width?: Width; readonly problem?: string } {
  if (!field.own) return {};
  const text = field.amount.trim();
  if (!text) return {};
  const amount = Number(text);
  const width = { amount, unit: field.unit };
  const problem = Number.isFinite(amount) ? validateTextWidth(width) : "A width is a number";
  return problem ? { problem } : { width };
}

/** A width in the other unit, of a pane: px as % of it and back, whole */
const converted = (amount: number, to: WidthUnit, pane: number, limits = TEXT_WIDTH_LIMITS): number => {
  const value = to === "%" ? Math.round((amount / pane) * 100) : Math.round((amount * pane) / 100);
  const { min, max } = limits[to];
  return Math.min(max, Math.max(min, value));
};

/** A guide in a pane (px): its pixels, its share of the pane, the pane (as a widget's width is) */
const guidePixels = widthInPane;

/** A guide as a slider in `unit` has it, in a pane */
const guideAt = (guide: Guide, unit: WidthUnit, pane: number): number => {
  if (unit === "px") return Math.round(guidePixels(guide, pane));
  return guide === "full" ? 100 : typeof guide === "string" ? percentOf(guide)! : Math.round((guide / pane) * 100);
};

/** A guide as a tick under a slider names it */
const tickName = (guide: Guide): string => (guide === "full" ? "Full" : typeof guide === "string" ? `${percentOf(guide)}%` : String(guide));

/** A guide's row of the Guides tab: its key, its number as typed, its unit, where its slider stands (kept while the number is none) */
type GuideRow = { readonly key: number; readonly value: string; readonly unit: WidthUnit; readonly slider: string };

/** Why a guide's row holds no guide (empty: none, nothing to say) */
const rowProblem = (row: GuideRow): string | undefined => (row.value.trim() ? validateGuide(Number(row.value), row.unit) : undefined);

/** Whether a guide's number as typed is one (a slider can stand at it) */
const isNumber = (text: string): boolean => !!text.trim() && Number.isFinite(Number(text));

const escaped = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export class PageDialog {
  private readonly dialogs: Dialogs;
  private dialog: Dialog | undefined;
  private store: PageDialogStore | undefined;
  // Whether it saves, closing it asked first (shared/settingsform.ts); its save its own: each part that changed in turn,
  // what could not be saved told together
  private readonly form = new SettingsForm({
    changed: () => this.changed(),
    question: "Close the settings without saving your changes?",
    ask: (question) => this.store!.confirm(question),
    failed: () => undefined,
  });
  // What it shows, signals its parts read
  private readonly saving = this.form.saving;
  // The tab shown
  private readonly tab = signal("page");
  // This page's width and all pages' (each its own or what it follows)
  private readonly pageField = signal<Field>(fieldOf(undefined));
  private readonly fallbackField = signal<Field>(fieldOf(undefined));
  // Where the text stands: this page's and all pages' pick lists (empty: what each follows)
  private readonly pageAlign = signal("");
  private readonly fallbackAlign = signal("");
  private readonly guideRows = signal<readonly GuideRow[]>([]);
  private guideKeys = 0;
  private readonly full = signal(false);
  // The font size of all pages, this device's zoom (none: the size of all pages), whether Ctrl + scroll zooms
  private readonly fontField = signal<FontField>({ own: false, amount: "" });
  private readonly device = signal<FontField>({ own: false, amount: "" });
  private readonly fontZoom = signal(false);
  private readonly fontPinch = signal(false);
  private readonly fontScaleFiles = signal(false);
  // Whether the screen was too narrow for widths as the dialog opened (its note said then, as it was before)
  private narrow = false;
  // What is held now (a slider's controls, Preview: their keys), the dialog all but gone meanwhile; the guides'
  // sliders keep their room (px) while anything is held
  private readonly held = signal<ReadonlySet<string>>(new Set());
  private readonly room = signal(0);
  // While a guide's slider is held, the end of the guides shown on the page, by its row's key
  private readonly guidePreviews = new Map<number, () => void>();
  // The dialog's openings counted (what is let go after it opened again is the last opening's)
  private openings = 0;
  // The guides' fields drawn, by their rows' keys (a new one focused)
  private readonly guideInputs = new Map<number, HTMLInputElement>();

  constructor(private readonly doc: Document) {
    this.dialogs = overlays.dialogs(doc, { base: BASE, closeIcon: ICONS.close });
  }

  get isOpen(): boolean {
    return this.dialogs.isOpen;
  }

  /**
   * The font as set in the dialog now, for the font zoom while it is open (Ctrl + scroll and Ctrl+0 then set This
   * device's row, as its slider does, kept on Save): whether Ctrl + scroll zooms, the size of all pages (none: the
   * theme's), this device's zoom (none: none)
   */
  get font(): { readonly zooms: boolean; readonly pinches: boolean; readonly size: number | undefined; readonly zoom: number | undefined } {
    if (!this.store) return { zooms: false, pinches: false, size: undefined, zoom: undefined };
    return { zooms: this.fontZoom.value, pinches: this.fontPinch.value, size: fontSizeOf(this.fontField.value).size, zoom: fontSizeOf(this.device.value).size };
  }

  /** This device's zoom set (none: the size of all pages again), as its row's slider sets it */
  setZoom(size: number | undefined): void {
    this.device.value = { own: size !== undefined, amount: size === undefined ? "" : String(size) };
    this.update();
  }

  open(store: PageDialogStore): void {
    if (this.isOpen) return;
    this.store = store;
    this.saving.value = false;
    this.tab.value = "page";
    this.pageField.value = fieldOf(store.pageWidth);
    this.fallbackField.value = fieldOf(store.defaultWidth);
    this.pageAlign.value = store.pageAlign ?? "";
    this.fallbackAlign.value = savedDefaultAlign(store) ?? "";
    this.fontField.value = { own: store.fontSize !== undefined, amount: store.fontSize === undefined ? "" : String(store.fontSize) };
    this.device.value = { own: store.zoom !== undefined, amount: store.zoom === undefined ? "" : String(store.zoom) };
    this.fontZoom.value = store.fontZoom;
    this.fontPinch.value = store.fontPinch;
    this.fontScaleFiles.value = store.fontScaleFiles;
    this.openings++;
    this.held.value = new Set();
    this.guidePreviews.clear();
    this.narrow = store.paneWidth() < store.minPaneWidth;
    this.guideInputs.clear();
    this.showGuides(store.guides);
    this.room.value = this.guideRoom();
    this.render();
    this.update();
  }

  private render(): void {
    const store = this.store!;
    const tabs = [{ id: "page", title: "Page" }, { id: "font", title: "Font" }, { id: "guides", title: "Guides" }, ...(store.tabs ?? []).map(({ id, title }) => ({ id, title }))];
    this.dialog = this.dialogs.open({
      title: "Silverware Layout",
      subtitle: store.page,
      anchor: "top",
      bar: (
        <div class={`${BASE}-tabs`} role="tablist">
          <Part part={() => <TabButtons base={BASE} prefix="swl" tabs={tabs} selected={this.tab.value} select={(id) => (this.tab.value = id)} />} />
        </div>
      ),
      content: <Part part={() => this.body(store)} />,
      footer: <Part part={() => this.foot()} />,
      dismiss: () => this.form.dismiss(),
      closed: () => {
        if (!this.saving.peek()) store.restore();
      },
    });
  }

  private body(store: PageDialogStore): ComponentChildren {
    const tab = this.tab.value;
    return (
      <>
        <TabPanel base={BASE} prefix="swl" id="page" selected={tab} class={`${BASE}-widths`}>
          {this.pagePanel()}
        </TabPanel>
        <TabPanel base={BASE} prefix="swl" id="font" selected={tab} class={`${BASE}-widths`}>
          {this.fontPanel()}
        </TabPanel>
        <TabPanel base={BASE} prefix="swl" id="guides" selected={tab} class={this.readonly ? `${BASE}-guides ${BASE}-readonly` : `${BASE}-guides`}>
          {this.guidesPanel()}
        </TabPanel>
        {(store.tabs ?? []).map((part) => (
          <TabPanel key={part.id} base={BASE} prefix="swl" id={part.id} selected={tab} class={part.class}>
            {/* (A tab of another part changed: Save and the note as for the dialog's own, by the signals it reads) */}
            {part.view()}
          </TabPanel>
        ))}
      </>
    );
  }

  private foot(): ComponentChildren {
    const problem = this.problem();
    const saving = this.saving.value;
    return (
      <>
        <div class={problem ? `${BASE}-note ${BASE}-problem` : `${BASE}-note`} data-testid={`${BASE}-note`}>{problem ?? null}</div>
        {/* (Cancel asked for: closed without asking, the page put back; Esc, × or a press beside it ask where changes would be lost) */}
        <Button class={`${BASE}-cancel`} data-testid={`${BASE}-cancel`} run={() => !this.saving.peek() && this.close()}>
          Cancel
        </Button>
        <Button class={`${BASE}-save`} data-testid={`${BASE}-save`} disabled={saving || !!problem || !this.changed()} run={() => void this.save()}>
          {saving ? "Saving…" : "Save"}
        </Button>
      </>
    );
  }

  /** Settings that cannot be saved here cannot be changed either (Save would leave them as they are) */
  private get readonly(): boolean {
    return !this.store!.canSaveSettings;
  }

  /** The Page tab: the widths (all pages', this page's) and where the text stands (all pages', this page's) */
  private pagePanel(): ComponentChildren {
    const store = this.store!;
    return (
      <>
        {/* On a screen too narrow for widths (a phone): said first, that what is set here shows on a wider one */}
        {this.narrow ? (
          <p class={`${BASE}-notice`} data-testid={`${BASE}-notice`} role="note">
            <span class={`${BASE}-notice-icon`} dangerouslySetInnerHTML={{ __html: ICONS.info }} />
            <span>{`Widths apply on screens wider than ${store.minPaneWidth} px. On this one, the text fills the screen.`}</span>
          </p>
        ) : null}
        <h3 class={`${BASE}-section`} data-testid={`${BASE}-section`}>Width</h3>
        {/* (All pages first, as on the Font tab: what holds everywhere, then what holds here alone) */}
        {this.widthRow("all", "All pages", "your theme's width", this.fallbackField, () => this.inherited("fallback"), this.readonly)}
        {this.widthRow("page", "This page", "all pages' width", this.pageField, () => this.inherited("page"), false)}
        <h3 class={`${BASE}-section`} data-testid={`${BASE}-section`}>Alignment</h3>
        {this.alignRows()}
      </>
    );
  }

  /**
   * The rows of where the text stands: all pages' (centred, its default, or its own) and this page's (all pages', or its
   * own), each a pick list; this page's first entry names what all pages' is set to now
   */
  private alignRows(): ComponentChildren {
    // (All pages: centred its default, no entry of its own; this page: centred too, over all pages' other one)
    const select = (name: string, value: string, first: string, centred: boolean, disabled: boolean, set: (value: string) => void) => (
      <select
        class={`${BASE}-align`} data-testid={`${BASE}-align`}
        aria-label={`${name}: where the text stands`}
        disabled={disabled}
        value={value}
        onChange={(event) => {
          set(event.currentTarget.value);
          this.update();
        }}
      >
        <option value="">{first}</option>
        {TEXT_ALIGNS.filter((align) => centred || align !== "center").map((align) => (
          <option key={align} value={align}>
            {TEXT_ALIGN_NAMES[align]}
          </option>
        ))}
      </select>
    );
    const all = readTextAlign(this.fallbackAlign.value) ?? "center";
    return (
      <>
        {this.rowOf(
          "All pages",
          this.readonly ? `${BASE}-readonly` : undefined,
          <div class={`${BASE}-align-controls`}>{select("All pages", this.fallbackAlign.value, `${TEXT_ALIGN_NAMES.center} (default)`, false, this.readonly, (value) => (this.fallbackAlign.value = value))}</div>,
          "Left while a panel is open: centred, and at the left while a file or an item is open in a side panel.",
        )}
        {this.rowOf(
          "This page",
          undefined,
          <div class={`${BASE}-align-controls`}>{select("This page", this.pageAlign.value, `Same as all pages (${TEXT_ALIGN_NAMES[all]})`, true, false, (value) => (this.pageAlign.value = value))}</div>,
          "",
        )}
      </>
    );
  }

  /** What a row follows where it has no width of its own, in px: the default (else the theme's), the theme's */
  private inherited(row: "page" | "fallback"): number {
    const store = this.store!;
    const pane = store.paneWidth();
    const px = (width: Width | undefined) => (width ? (width.unit === "px" ? width.amount : (width.amount * pane) / 100) : store.themeWidth());
    return row === "page" ? px(widthOf(this.fallbackField.value).width) : store.themeWidth();
  }

  /** Rows of these guides (those typed before gone), ascending in the pane now; Full width ticked where full is one */
  private showGuides(guides: readonly Guide[]): void {
    const pane = this.store!.paneWidth();
    this.guideRows.value = [];
    // (Ascending as shown in the pane now: pixels and percents among each other)
    const rows = guides.filter((guide) => guide !== "full").sort((a, b) => guidePixels(a, pane) - guidePixels(b, pane));
    for (const guide of rows) this.addGuide(typeof guide === "string" ? String(percentOf(guide)) : String(guide), typeof guide === "string" ? "%" : "px", false);
    this.full.value = guides.includes("full");
  }

  /** Restore defaults pressed: asked, then the default guides in the rows (the sliders marked with them), Save to keep */
  private async defaultGuides(): Promise<void> {
    const store = this.store!;
    const names = DEFAULT_GUIDES.map(guideName).join(", ");
    if (!(await store.confirm(`Replace your guides with the defaults (${names})? Nothing changes until you Save.`))) return;
    this.showGuides(DEFAULT_GUIDES);
    this.update();
  }

  /** The guides as typed now, in pixels or percents (those that are no guide left out), and Full width */
  private currentGuides(): Guide[] {
    const guides: Guide[] = [];
    for (const row of this.guideRows.value) {
      if (!row.value.trim() || rowProblem(row)) continue;
      const guide = guideOf(Number(row.value), row.unit);
      if (!guides.includes(guide)) guides.push(guide);
    }
    if (this.full.value) guides.push("full");
    return guides;
  }

  /**
   * A row of a value: its name (what it is for: this page, all pages, this device) beside a slider, the value typed and
   * ↺; under them what it follows while it has no value of its own (the field empty, the followed value its
   * placeholder). Moved or typed in, it is its own; ↺ (shown while it is) takes it back
   */
  private rowOf(name: string, classes: string | undefined, controls: ComponentChildren, note: string, more?: ComponentChildren, attrs?: Readonly<Record<`data-${string}`, string>>): ComponentChildren {
    return (
      <div data-testid={`${BASE}-row`} {...attrs} class={classes ? `${BASE}-row ${classes}` : `${BASE}-row`}>
        <span class={`${BASE}-row-name`}>{name}</span>
        {controls}
        <div class={`${BASE}-row-note`} data-testid={`${BASE}-row-note`}>{note || null}</div>
        {more}
      </div>
    );
  }

  /** ↺: the value of its own taken back, what the row follows again */
  private resetButton(title: string, disabled: boolean, run: () => void): ComponentChildren {
    return <Button class={`${BASE}-reset`} html={ICONS.reset} aria-label={title} title={title} disabled={disabled} run={run} />;
  }

  /** A slider's controls held (by a finger or a mouse) as it is pressed: the dialog all but goes, they alone shown */
  private slides(key: string): (event: PointerEvent) => void {
    return () => this.hold(key);
  }

  /** The classes of a slider's controls, held or not */
  private heldClass(classes: string, key: string): string {
    return this.held.value.has(key) ? `${classes} ${BASE}-held` : classes;
  }

  /** One width's row of the Page tab: what it follows or its own, a slider marked with the guides, a number and unit */
  private widthRow(id: "all" | "page", name: string, follows: string, edited: Signal<Field>, inherited: () => number, readonly: boolean): ComponentChildren {
    const store = this.store!;
    const field = edited.value;
    const pane = store.paneWidth();
    const guides = this.currentGuides();
    const range = () => {
      if (field.unit === "%") return { min: TEXT_WIDTH_LIMITS["%"].min, max: 100 };
      const widest = Math.max(pane, Number(field.amount) || 0, ...guides.map((guide) => guidePixels(guide, pane)));
      return { min: TEXT_WIDTH_LIMITS.px.min, max: Math.ceil(widest / 100) * 100 };
    };
    const { min, max } = range();
    const followed = Math.round(field.unit === "px" ? inherited() : converted(inherited(), "%", pane));
    const shown = field.own ? Number(field.amount) : followed;
    const key = `width-${id}`;
    const classes = [`${BASE}-width-row`, readonly ? `${BASE}-readonly` : "", field.own ? "" : `${BASE}-follows`].filter(Boolean).join(" ");
    return this.rowOf(
      name,
      classes,
      <div class={this.heldClass(`${BASE}-width-controls`, key)}>
        <div class={`${BASE}-slider-box`}>
          <input
            class={`${BASE}-slider`} data-testid={`${BASE}-slider`}
            type="range"
            step="1"
            aria-label={`${name}: width`}
            min={String(min)}
            max={String(max)}
            disabled={readonly}
            value={Number.isFinite(shown) ? String(Math.round(shown)) : undefined}
            onPointerDown={this.slides(key)}
            onInput={(event) => {
              // Near a guide: on it, as a widget's bar snaps
              let value = Number(event.currentTarget.value);
              for (const guide of this.currentGuides()) {
                const at = guideAt(guide, field.unit, store.paneWidth());
                if (Math.abs(at - value) <= SNAP[field.unit]) value = at;
              }
              edited.value = { ...edited.peek(), own: true, amount: String(value) };
              this.update();
            }}
          />
          {/* The guides as marks under the slider, where their values are on it */}
          <div class={`${BASE}-ticks`} aria-hidden="true">
            {guides.flatMap((guide) => {
              const at = guideAt(guide, field.unit, pane);
              if (at < min || at > max) return [];
              return [
                <span key={tickName(guide)} class={`${BASE}-tick`} data-testid={`${BASE}-tick`} style={`left: ${((at - min) / (max - min)) * 100}%`}>
                  {tickName(guide)}
                </span>,
              ];
            })}
          </div>
        </div>
        <div class={`${BASE}-width-value`}>
          <input
            class={`${BASE}-amount`} data-testid={`${BASE}-amount`}
            type="number"
            inputMode="numeric"
            step="1"
            aria-label={`${name}: width in ${field.unit}`}
            placeholder={String(followed)}
            disabled={readonly}
            value={field.own ? field.amount : ""}
            onInput={(event) => {
              // Typed in: its own width; emptied: the one it follows again
              edited.value = { ...edited.peek(), own: !!event.currentTarget.value.trim(), amount: event.currentTarget.value };
              this.update();
            }}
          />
          <Segments
            base={SEGMENTS_BASE}
            name={`${name}: unit`}
            segments={UNITS}
            value={field.unit}
            disabled={readonly}
            changed={(value) => {
              // (The width it follows converted too: the field shows it, the slider starts from it)
              const now = field.own ? Number(field.amount) : NaN;
              edited.value = { ...edited.peek(), ...(Number.isFinite(now) ? { amount: String(converted(now, value, store.paneWidth())) } : {}), unit: value };
              this.update();
            }}
          />
          {this.resetButton(`Use ${follows}`, readonly, () => {
            edited.value = { ...edited.peek(), own: false, amount: "" };
            this.update();
          })}
        </div>
      </div>,
      field.own ? "" : `Uses ${follows}`,
      undefined,
      { "data-swl-row": id },
    );
  }

  /**
   * The Font tab: the editor's font size for all pages (the theme's, or its own), and this device's zoom (the size of
   * all pages, or its own, as Ctrl + scroll sets it), with whether Ctrl + scroll zooms at all; each a slider (5 to 40
   * px), the size typed and ↺
   */
  private fontPanel(): ComponentChildren {
    const store = this.store!;
    const readonly = this.readonly;
    const controls = (key: string, label: string, edited: Signal<FontField>, followed: number, disabled: boolean, reset: ComponentChildren) => {
      const field = edited.value;
      const shown = field.own ? Number(field.amount) : followed;
      return (
        <div class={this.heldClass(`${BASE}-width-controls`, key)}>
          <div class={`${BASE}-slider-box ${BASE}-slider-plain`}>
            <input
              class={`${BASE}-slider`} data-testid={`${BASE}-slider`}
              type="range"
              step="1"
              min={String(FONT_SIZE_LIMITS.min)}
              max={String(FONT_SIZE_LIMITS.max)}
              aria-label={label}
              disabled={disabled}
              value={Number.isFinite(shown) ? String(Math.round(shown)) : undefined}
              onPointerDown={this.slides(key)}
              onInput={(event) => {
                edited.value = { own: true, amount: event.currentTarget.value };
                this.update();
              }}
            />
          </div>
          <div class={`${BASE}-width-value`}>
            <input
              class={`${BASE}-amount`} data-testid={`${BASE}-amount`}
              type="number"
              inputMode="numeric"
              step="1"
              aria-label={`${label} in px`}
              placeholder={String(followed)}
              disabled={disabled}
              value={field.own ? field.amount : ""}
              onInput={(event) => {
                edited.value = { own: !!event.currentTarget.value.trim(), amount: event.currentTarget.value };
                this.update();
              }}
            />
            <span class={`${BASE}-unit`}>px</span>
            {reset}
          </div>
        </div>
      );
    };
    const box = (title: string, on: boolean, set: (on: boolean) => void, label: string) => (
      <label class={`${BASE}-zoom`} title={title}>
        <input
          type="checkbox"
          checked={on}
          disabled={readonly}
          onChange={(event) => {
            set(event.currentTarget.checked);
            this.update();
          }}
        />
        {label}
      </label>
    );
    const field = this.fontField.value;
    const device = this.device.value;
    const fallback = fontSizeOf(field).size ?? store.themeFontSize();
    const on = this.fontZoom.value;
    return (
      <>
        {/* All pages: the theme's size, or its own */}
        {this.rowOf(
          "All pages",
          [`${BASE}-font-row`, readonly ? `${BASE}-readonly` : "", field.own ? "" : `${BASE}-follows`].filter(Boolean).join(" "),
          controls(
            "font-all",
            "Font size",
            this.fontField,
            store.themeFontSize(),
            readonly,
            this.resetButton("Use your theme's size", readonly, () => {
              this.fontField.value = { own: false, amount: "" };
              this.update();
            }),
          ),
          field.own ? "" : "Uses your theme's size",
          undefined,
          { "data-testid": `${BASE}-font-row` },
        )}
        {/* This device: the size of all pages, or its own (as Ctrl + scroll sets it); Ctrl + scroll on or off, its row there
            either way (off: quiet, kept as it is) */}
        {this.rowOf(
          "This device",
          [`${BASE}-device`, device.own ? "" : `${BASE}-follows`, on ? "" : `${BASE}-off`].filter(Boolean).join(" "),
          controls(
            "font-device",
            "This device's font size",
            this.device,
            fallback,
            !on,
            this.resetButton("Use the size of all pages", !on, () => {
              this.device.value = { own: false, amount: "" };
              this.update();
            }),
          ),
          device.own ? "" : "Uses the size of all pages",
          <>
            {box("Ctrl+0 resets the zoom", this.fontZoom.value, (value) => (this.fontZoom.value = value), "Ctrl + scroll zooms the text")}
            {/* A pinch with two fingers zooms too, where asked (the host's own gesture of two fingers then held back, a tap
                of two fingers given back to it) */}
            {box("A two-finger tap still opens the page picker", this.fontPinch.value, (value) => (this.fontPinch.value = value), "Pinch with two fingers zooms the text")}
            {/* The files zoomed with it, where asked (images, previews, PDFs: their sizes times the zoom's share of the size
                of all pages), shown at once as the box is ticked */}
            {box("Images and previews grow and shrink with the text; sizes saved in your pages don't change", this.fontScaleFiles.value, (value) => (this.fontScaleFiles.value = value), "Files zoom with the text")}
          </>,
        )}
      </>
    );
  }

  /**
   * The Guides tab: what guides are on top, Preview and Restore defaults over the list (found at once, not under a list
   * of any length), the guides each its row, Full width the list's last row (the widest, the whole pane), a box for its
   * number; + Add guide under them
   */
  private guidesPanel(): ComponentChildren {
    const store = this.store!;
    const readonly = this.readonly;
    const guides = this.currentGuides();
    // Preview: held (a press, a finger, Space or Enter), the guides as typed on the page, the dialog all but gone; its
    // text says it is held (a click alone shows nothing)
    const startPreview = (byKey: boolean) => this.hold("preview", store.previewGuides(this.currentGuides()), byKey);
    return (
      <>
        <p class={`${BASE}-guides-lead`}>Widths a table, a file or a grid snaps to as you drag its width, marked under the width's slider too.</p>
        {/* (Preview held shows its own box alone: Restore defaults beside it, not in it) */}
        <div class={`${BASE}-guide-actions`}>
          <div class={this.heldClass(`${BASE}-preview-box`, "preview")}>
            <button
              class={`${BASE}-preview`}
              type="button"
              title="Hold to see the guides on the page"
              dangerouslySetInnerHTML={{ __html: `${ICONS.eye}Hold to preview` }}
              onPointerDown={(event) => {
                event.preventDefault();
                startPreview(false);
              }}
              onKeyDown={(event) => {
                if ((event.key !== " " && event.key !== "Enter") || event.repeat) return;
                event.preventDefault();
                startPreview(true);
              }}
            />
          </div>
          {/* Restore defaults: the default ones back in the rows, once confirmed (the user's own would go); saved on Save */}
          <Button
            class={`${BASE}-guides-reset`}
            html={`${ICONS.reset}${escaped("Restore defaults")}`}
            title={`Restore the default guides: ${DEFAULT_GUIDES.map(guideName).join(", ")}`}
            disabled={readonly || (guides.length === DEFAULT_GUIDES.length && DEFAULT_GUIDES.every((guide) => guides.includes(guide)))}
            run={() => void this.defaultGuides()}
          />
        </div>
        {/* (No numbered guides and Full width off: no guide at all, said where the list is; a row being typed in is a guide
            on its way: said only with no row) */}
        <p class={`${BASE}-guides-empty`} hidden={this.guideRows.value.length > 0 || this.full.value}>
          No guides: a drag does not snap.
        </p>
        <div class={`${BASE}-guide-list`} role="list">
          {this.guideRows.value.map((row) => this.guideRow(row, readonly))}
          <div class={`${BASE}-full-row`} role="listitem">
            <label class={`${BASE}-full`}>
              <input
                type="checkbox"
                checked={this.full.value}
                disabled={readonly}
                onChange={(event) => {
                  this.full.value = event.currentTarget.checked;
                  this.update();
                }}
              />
              Full width
              <span class={`${BASE}-full-note`}>(the whole pane)</span>
            </label>
          </div>
        </div>
        <Button class={`${BASE}-add`} disabled={readonly} run={() => this.addGuide("", "px", true)}>
          + Add guide
        </Button>
      </>
    );
  }

  /**
   * A guide's row: a slider (held: the guides on the page as it moves, the dialog all but gone), its number typed
   * straight in, its unit switched (px or % of the pane: the number converted, as a width's), a × taking it out
   */
  private guideRow(row: GuideRow, readonly: boolean): ComponentChildren {
    const store = this.store!;
    const { min, max } = GUIDE_LIMITS[row.unit];
    const key = `guide-${row.key}`;
    return (
      <div key={row.key} class={this.heldClass(`${BASE}-guide-row`, key)} data-testid={`${BASE}-guide-row`} role="listitem">
        <div class={`${BASE}-guide-slider-box`}>
          <input
            class={`${BASE}-slider ${BASE}-guide-slider`} data-testid={`${BASE}-guide-slider`}
            type="range"
            step="1"
            aria-label={`Guide width (${row.unit})`}
            min={String(min)}
            max={String(row.unit === "%" ? max : this.room.value)}
            disabled={readonly}
            value={row.slider}
            onPointerDown={() => {
              this.guidePreviews.set(row.key, store.previewGuides(this.currentGuides()));
              this.hold(key, () => {
                this.guidePreviews.get(row.key)?.();
                this.guidePreviews.delete(row.key);
              });
            }}
            onInput={(event) => {
              this.changeRow(row.key, { value: event.currentTarget.value, slider: event.currentTarget.value });
              this.update();
              const stop = this.guidePreviews.get(row.key);
              if (!stop) return;
              stop();
              this.guidePreviews.set(row.key, store.previewGuides(this.currentGuides()));
            }}
          />
        </div>
        <input
          ref={(input) => void (input ? this.guideInputs.set(row.key, input) : this.guideInputs.delete(row.key))}
          class={rowProblem(row) ? `${BASE}-guide-amount ${BASE}-invalid` : `${BASE}-guide-amount`} data-testid={`${BASE}-guide-amount`}
          type="number"
          inputMode="numeric"
          step="1"
          min={String(min)}
          max={String(max)}
          aria-label={`Guide width in ${row.unit}`}
          disabled={readonly}
          value={row.value}
          onInput={(event) => {
            const value = event.currentTarget.value;
            this.changeRow(row.key, isNumber(value) ? { value, slider: value } : { value });
            this.update();
          }}
        />
        <Segments
          base={SEGMENTS_BASE}
          name="Guide's unit"
          segments={UNITS}
          value={row.unit}
          disabled={readonly}
          changed={(to) => {
            const now = Number(row.value);
            const pane = store.paneWidth();
            const value = row.value.trim() && Number.isFinite(now) && pane > 0 ? String(converted(now, to, pane, GUIDE_LIMITS)) : row.value;
            this.changeRow(row.key, { value, unit: to, slider: this.sliderAt({ ...row, value, unit: to }) });
            this.update();
          }}
        />
        <Button
          class={`${BASE}-remove`}
          html={ICONS.close}
          aria-label="Remove this guide"
          disabled={readonly}
          run={() => {
            this.guideRows.value = this.guideRows.peek().filter((one) => one.key !== row.key);
            this.update();
          }}
        />
      </div>
    );
  }

  /** Where a guide's slider stands: at its number, else 80 % of the pane */
  private sliderAt(row: GuideRow): string {
    if (isNumber(row.value)) return row.value;
    return String(row.unit === "%" ? 80 : Math.round(this.store!.paneWidth() * 0.8));
  }

  /**
   * While something of the dialog is held (a slider by a finger or a mouse, Preview), the dialog all but goes, what is
   * held alone shown (`${BASE}-sliding` on the dialog, `${BASE}-held` on the controls held): what it changes is seen on
   * the page under the dialog, which on a phone takes the whole screen. Back as it is let go: the pointer up or taken
   * away, or, held by a key (Preview by Space or Enter), the key up; `ended` then
   */
  private hold(key: string, ended?: () => void, byKey = false): void {
    const box = this.dialog?.element;
    if (!box) return;
    box.classList.add(`${BASE}-sliding`);
    // (This opening's: one let go after the dialog was opened again leaves the new one's alone)
    const opening = this.openings;
    this.held.value = new Set(this.held.peek()).add(key);
    const view = this.doc.defaultView;
    const types = byKey ? ["keyup", "pointercancel"] : ["pointerup", "pointercancel"];
    const end = () => {
      const rest = new Set(opening === this.openings ? this.held.peek() : []);
      rest.delete(key);
      if (opening === this.openings) this.held.value = rest;
      if (!rest.size) box.classList.remove(`${BASE}-sliding`);
      for (const type of types) view?.removeEventListener(type, end, true);
      ended?.();
      // (The guides' sliders fitted to what was set meanwhile; not where the dialog closed while it was held: the page
      // would show again what it put back)
      if (this.isOpen) this.update();
    };
    for (const type of types) view?.addEventListener(type, end, true);
  }

  /**
   * The room of the guides' sliders in px: one for all, so their places compare (on a phone too), to the pane's width or
   * the widest guide typed now, whichever is wider, in whole hundreds
   */
  private guideRoom(): number {
    const pane = this.store!.paneWidth();
    const widest = Math.max(pane, ...this.currentGuides().map((guide) => guidePixels(guide, pane)));
    return Math.min(GUIDE_LIMITS.px.max, Math.ceil(widest / 100) * 100);
  }

  /** A guide's row added (`focus`: the new one, to type in) */
  private addGuide(value: string, unit: WidthUnit, focus: boolean): void {
    const key = ++this.guideKeys;
    const row: GuideRow = { key, value, unit, slider: this.sliderAt({ key, value, unit, slider: "" }) };
    // (Before Full width, the widest, the list's last row)
    this.guideRows.value = [...this.guideRows.peek(), row];
    if (!focus) return;
    this.update();
    afterDrawn(() => this.guideInputs.get(row.key)?.focus());
  }

  /** A guide's row changed (a new row: what reads the rows drawn again) */
  private changeRow(key: number, change: Partial<Omit<GuideRow, "key">>): void {
    this.guideRows.value = this.guideRows.peek().map((row) => (row.key === key ? { ...row, ...change } : row));
  }

  /** What is wrong (said in the foot, Save off; none: nothing) */
  private problem(): string | undefined {
    const badGuide = this.guideRows.value.find((row) => !!rowProblem(row));
    return widthOf(this.pageField.value).problem ?? widthOf(this.fallbackField.value).problem ?? fontSizeOf(this.fontField.value).problem ?? fontSizeOf(this.device.value).problem ?? (badGuide ? rowProblem(badGuide) : undefined);
  }

  /** The values changed: the guides' sliders given their room, the page shown as it would be (what is wrong and what changed drawn by the signals read) */
  private update(): void {
    const store = this.store;
    if (!store) return;
    const page = widthOf(this.pageField.peek());
    const fallback = widthOf(this.fallbackField.peek());
    // (The guides' sliders in px given the room of the guides as typed now; not while one is held: it would jump)
    if (!this.held.peek().size) this.room.value = this.guideRoom();
    const font = fontSizeOf(this.fontField.peek());
    const zoom = fontSizeOf(this.device.peek());
    if (!page.problem && !fallback.problem && !font.problem && !zoom.problem) {
      store.preview({ pageWidth: page.width, defaultWidth: fallback.width, pageAlign: readTextAlign(this.pageAlign.peek()), defaultAlign: readTextAlign(this.fallbackAlign.peek()), fontSize: font.size, fontZoom: this.fontZoom.peek(), scaleFiles: this.fontScaleFiles.peek(), zoom: zoom.size });
    }
  }

  private changed(): boolean {
    const store = this.store;
    if (!store) return false;
    const guides = this.currentGuides();
    const sameGuides = guides.length === store.guides.length && guides.every((guide) => store.guides.includes(guide));
    return (
      !sameWidth(widthOf(this.pageField.value).width, store.pageWidth) ||
      !sameWidth(widthOf(this.fallbackField.value).width, store.defaultWidth) ||
      readTextAlign(this.pageAlign.value) !== store.pageAlign ||
      readTextAlign(this.fallbackAlign.value) !== savedDefaultAlign(store) ||
      !sameGuides ||
      this.fontChanged() ||
      this.zoomChanged() ||
      (store.tabs ?? []).some((tab) => tab.changed())
    );
  }

  /** Whether the font size or Font zoom differ from what is saved */
  private fontChanged(): boolean {
    const store = this.store!;
    return fontSizeOf(this.fontField.value).size !== store.fontSize || this.fontZoom.value !== store.fontZoom || this.fontPinch.value !== store.fontPinch || this.fontScaleFiles.value !== store.fontScaleFiles;
  }

  /** Whether this device's zoom is set otherwise than it is kept (its slider moved, typed, ↺) */
  private zoomChanged(): boolean {
    return fontSizeOf(this.device.value).size !== this.store!.zoom;
  }

  close(): void {
    this.dialog?.close();
    this.dialog = undefined;
  }

  /** Saves what changed (the guides, the default, the page's width), closes */
  private async save(): Promise<void> {
    const store = this.store;
    if (!store || this.saving.value) return;
    const page = widthOf(this.pageField.value);
    const fallback = widthOf(this.fallbackField.value);
    const font = fontSizeOf(this.fontField.value);
    if (page.problem || fallback.problem || font.problem || fontSizeOf(this.device.value).problem) return;
    this.saving.value = true;
    this.update();
    const problems: string[] = [];
    const guides = this.currentGuides();
    const sameGuides = guides.length === store.guides.length && guides.every((guide) => store.guides.includes(guide));
    if (!sameGuides && store.canSaveSettings) {
      const problem = await store.saveGuides(guides).catch((e: unknown) => String(e));
      if (problem) problems.push(`the guides: ${problem}`);
    }
    if (!sameWidth(fallback.width, store.defaultWidth) && store.canSaveSettings) {
      const problem = await store.saveDefault(fallback.width).catch((e: unknown) => String(e));
      if (problem) problems.push(`the default: ${problem}`);
    }
    const defaultAlign = readTextAlign(this.fallbackAlign.value);
    if (defaultAlign !== savedDefaultAlign(store) && store.canSaveSettings) {
      const problem = await store.saveDefaultAlign(defaultAlign).catch((e: unknown) => String(e));
      if (problem) problems.push(`the alignment of all pages: ${problem}`);
    }
    if (this.fontChanged() && store.canSaveSettings) {
      const problem = await store.saveFont({ fontSize: font.size, fontZoom: this.fontZoom.value, fontPinch: this.fontPinch.value, fontScaleFiles: this.fontScaleFiles.value }).catch((e: unknown) => String(e));
      if (problem) problems.push(`the font size: ${problem}`);
    }
    if (this.zoomChanged()) store.saveZoom(fontSizeOf(this.device.value).size);
    for (const tab of store.tabs ?? []) {
      if (!tab.changed() || !store.canSaveSettings) continue;
      const problem = await tab.save().catch((e: unknown) => String(e));
      if (problem) problems.push(`${tab.title}: ${problem}`);
    }
    const pageAlign = readTextAlign(this.pageAlign.value);
    if (!sameWidth(page.width, store.pageWidth) || pageAlign !== store.pageAlign) {
      const problem = await store.savePage({ width: page.width, align: pageAlign }).catch((e: unknown) => String(e));
      if (problem) problems.push(`this page: ${problem}`);
    }
    if (problems.length) store.flash(`Silverware Layout could not save ${problems.join("; ")}`, "error");
    this.close();
    this.saving.value = false;
    // What is saved is shown (what could not be, as it was)
    store.restore();
  }
}
