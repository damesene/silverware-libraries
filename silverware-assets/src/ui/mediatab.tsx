// The tabs of the assets' settings in the settings window (docs/silverware-assets.md, *Settings and the Media tab*;
// docs/archive/silverware-assets-label.md, *The settings dialog*; docs/archive/silverware-assets-files-tab.md), each one thing a user
// sets, a line on top saying what: Files (all files' way of showing, inserting and opening a file, then a row per type,
// one open, its own marked; the saved previews), Appearance (how a file looks as it is shown, picked by a switch: a
// preview's label and size, a full file's label and a document's height, for all files and per type; a card; a link's
// icon; the label, the card and the link edited on a sample, ui/labeleditor.tsx and ui/cardeditor.tsx). One set of
// settings behind them all, saved once on Save: the first tab answers for the others (the window asks each tab that
// changed to save, and the settings are written whole). Each tab keeps what is typed and picked in it in signals, read by
// its `view()` where the window draws it (docs/silverware-preact.md, *State in an island*), its `changed()` read by the
// window's Save.
import { batch, type Signal, signal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import { afterDrawn } from "../../../shared/afterdrawn.ts";
import { Segments } from "../../../shared/controls.tsx";
import { CHEVRON_RIGHT } from "../../../shared/glyphs.ts";
import { type AssetSettings, type CardField, DEFAULT_ASSET_SETTINGS, type Gesture, INSERT_AS, type InsertAs, type LinkField, type PreviewLabel, type PreviewSize, sameLabel, type View, VIEWS } from "../model/settings.ts";
import { dateText } from "./card.ts";
import { cardEditor, linkEditor } from "./cardeditor.tsx";
import { labelEditor } from "./labeleditor.tsx";
import { Icon } from "./sample.tsx";

const VIEW_LABELS: Readonly<Record<View, string>> = { card: "Card", preview: "Preview", full: "Full" };
// How a file is inserted, as its pick lists say it (docs/archive/silverware-assets-insert.md)
const INSERT_LABELS: Readonly<Record<InsertAs, string>> = { shown: "Same as shown", link: "Link", ...VIEW_LABELS };
const NONE = "";
// The heights a preview may be given (px)
const MIN_HEIGHT = 40;
const MAX_HEIGHT = 2000;
const DEFAULT = "*";
// What a type's pick list says where it follows all files
const LIKE_ALL = "Like all files";

/**
 * A tab of a settings window: its panel's class and attributes, what it shows as it is now (`view`, reading its state's
 * signals; `readOnly` where settings cannot be saved here), whether it changed (read by the window's Save: its signals
 * too), its save (why not, as text)
 */
export type SettingsTab = {
  readonly id: string;
  readonly title: string;
  readonly class: string;
  readonly attrs?: Readonly<Record<`data-${string}`, string>>;
  view(readOnly: boolean): ComponentChildren;
  changed(): boolean;
  save(): Promise<string | undefined>;
};

/** A registered type as the tabs show it: its name (as kept), its label (as read), its icon, whether it is a document (its height set) */
export type RowType = { readonly name: string; readonly label: string; readonly icon: string; readonly document?: boolean; readonly storesPreview?: boolean };

export type MediaTabInput = {
  readonly settings: AssetSettings;
  // The registered types and actions (their names and labels), in the order registered
  readonly types: readonly RowType[];
  readonly actions: readonly { readonly name: string; readonly label?: string }[];
  // Clean up previews (the command's): the previews kept of files gone or changed taken away, said how many; none: no button
  readonly cleanUp?: () => Promise<void>;
};

/** A height typed (px, whole, within the bounds); anything else: the one it had */
function heightOf(typed: string, had: number): number {
  const value = Math.round(Number(typed));
  return typed.trim() && Number.isFinite(value) && value >= MIN_HEIGHT && value <= MAX_HEIGHT ? value : had;
}

/** A side of a preview's size typed (px, whole, within the bounds); empty: none (all files'); anything else: the one it had */
function sideOf(typed: string, had: number | undefined): number | undefined {
  if (!typed.trim()) return undefined;
  const value = Math.round(Number(typed));
  return Number.isFinite(value) && value >= MIN_HEIGHT && value <= MAX_HEIGHT ? value : had;
}

type Options = readonly (readonly [string, string])[];

/** A number's field (px), its text as typed, told as it is typed; `follows` its placeholder where it follows another */
function NumberField({ label, value, follows, typed, disabled }: { readonly label: string; readonly value: string; readonly follows?: string; readonly typed: (value: string) => void; readonly disabled: boolean }) {
  return (
    <input
      class="swa-settings-number swa-settings-side"
      type="number"
      min={MIN_HEIGHT}
      max={MAX_HEIGHT}
      step={10}
      placeholder={follows}
      aria-label={label}
      disabled={disabled}
      value={value}
      onInput={(event) => typed(event.currentTarget.value)}
    />
  );
}

/** A select of options, value first, told as one is picked */
function Select({ label, options, value, picked, disabled }: { readonly label: string; readonly options: Options; readonly value: string; readonly picked: (value: string) => void; readonly disabled: boolean }) {
  return (
    <select class="swa-settings-select" data-testid="swa-settings-select" aria-label={label} disabled={disabled} value={value} onChange={(event) => picked(event.currentTarget.value)}>
      {options.map(([v, text]) => (
        <option key={v} value={v}>
          {text}
        </option>
      ))}
    </select>
  );
}

/** A box ticked or not, its words after it */
function Check({ on, changed, disabled, children }: { readonly on: boolean; readonly changed: (on: boolean) => void; readonly disabled: boolean; readonly children: ComponentChildren }) {
  return (
    <label class="swa-settings-check" data-testid="swa-settings-check">
      <input type="checkbox" checked={on} disabled={disabled} onChange={(event) => changed(event.currentTarget.checked)} />
      {children}
    </label>
  );
}

/** A section: its heading, its rows */
const Section = ({ heading, children }: { readonly heading: string; readonly children?: ComponentChildren }) => (
  <section class="swa-settings-section">
    <div class="swa-settings-heading" data-testid="swa-settings-heading">{heading}</div>
    {children}
  </section>
);

/** A setting's line: its name, then its control */
const SettingLine = ({ name, children }: { readonly name: string; readonly children?: ComponentChildren }) => (
  <div class="swa-files-line">
    <span class="swa-files-name">{name}</span>
    {children}
  </div>
);

const Chevron = () => <span class="swa-type-chevron" dangerouslySetInnerHTML={{ __html: CHEVRON_RIGHT }} />;
const OwnMark = () => (
  <span class="swa-type-mark" data-testid="swa-type-mark" title="Differs from All files">
    Own
  </span>
);

/** The heads of a list's rows by name (given by their refs): one focused once a change is drawn (its button pressed, hidden by the change: the focus not lost to the page) */
function rowHeads() {
  const heads = new Map<string, HTMLElement>();
  return {
    ref: (name: string) => (element: HTMLElement | null) => void (element ? heads.set(name, element) : undefined),
    focus: (name: string) => afterDrawn(() => heads.get(name)?.focus()),
  };
}

/** A signal's map with one entry changed: a new map */
const withEntry = <V,>(map: Signal<ReadonlyMap<string, V>>, key: string, value: V) => void (map.value = new Map(map.value).set(key, value));

/** A type's four settings of the Files tab: its own, or all files' (`DEFAULT`) */
type FileChoice = { view: string; insert: string; click: string; shift: string };

export function mediaTabs(input: MediaTabInput, save: (settings: AssetSettings) => Promise<string | undefined>): SettingsTab[] {
  const { settings } = input;
  const actions: Options = [...input.actions.map(({ name, label }) => [name, label ?? name] as const), [NONE, "Nothing"] as const];
  const inserts: Options = INSERT_AS.map((as) => [as, INSERT_LABELS[as]] as const);
  const views: Options = VIEWS.map((view) => [view, VIEW_LABELS[view]] as const);
  const textOf = (options: Options, value: string) => options.find(([v]) => v === value)?.[1] ?? value;

  // Files (docs/archive/silverware-assets-files-tab.md): all files' four settings first, one under another; then a row per type,
  // closed saying what it sets of its own, one open at a time with its four and its way back to all files'
  const all = signal<FileChoice>({ view: settings.views.default, insert: settings.insert.as.default, click: settings.actions.default.click ?? NONE, shift: settings.actions.default["shift+click"] ?? NONE });
  // Files pasted, dropped and uploaded through the dialog (docs/archive/silverware-assets-insert.md), off: SilverBullet's own
  const insertOn = signal(settings.insert.enabled);
  const fileTypes = signal<ReadonlyMap<string, FileChoice>>(
    new Map(
      input.types.map((type) => {
        const own = (gesture: Gesture) => settings.actions.types[type.name]?.[gesture];
        return [type.name, { view: settings.views.types[type.name] ?? DEFAULT, insert: settings.insert.as.types[type.name] ?? DEFAULT, click: own("click") ?? DEFAULT, shift: own("shift+click") ?? DEFAULT }] as const;
      }),
    ),
  );
  const fileOpened = signal("");
  const fileHeads = rowHeads();
  /** What a type sets of its own, said: "Shown as Preview, Click Open enlarged"; none: all files' */
  const ownOf = (one: FileChoice) =>
    [
      one.view !== DEFAULT ? `Shown as ${textOf(views, one.view)}` : "",
      one.insert !== DEFAULT ? `Inserted as ${textOf(inserts, one.insert)}` : "",
      one.click !== DEFAULT ? `Click ${textOf(actions, one.click)}` : "",
      one.shift !== DEFAULT ? `Shift+click ${textOf(actions, one.shift)}` : "",
    ]
      .filter(Boolean)
      .join(", ");

  // Saved previews (docs/archive/silverware-assets-stored-previews.md): saved or not, the folder (live while saving is on), and
  // what was kept of files gone taken away (also with saving off: what was kept before)
  const storePreviews = signal(settings.storePreviews);
  // The folder they are kept in, moved there with what it holds as it is saved (host/silverbullet/index.ts)
  const previewFolder = signal(settings.previewFolder);
  const cleaning = signal(false);
  const keeping = input.types.filter((type) => type.storesPreview).map((type) => type.label);

  // Preview: a row for all files and one for each type (docs/archive/silverware-assets-label.md, *Per type*, as Silverware
  // Database's properties: one open at a time), a type's marked Own where it has a label or a size of its own; open, a
  // row holds its label and its size (a type's made its own as they are changed), and a type's way back to all files' own
  const previewHeight = signal(String(settings.preview.height));
  const previewWidth = signal(settings.preview.width === undefined ? "" : String(settings.preview.width));
  const sizes = signal<ReadonlyMap<string, { readonly width: string; readonly height: string }>>(
    new Map(
      input.types.map((type) => {
        const size = settings.preview.types[type.name] ?? {};
        return [type.name, { width: size.width === undefined ? "" : String(size.width), height: size.height === undefined ? "" : String(size.height) }] as const;
      }),
    ),
  );
  const labels = signal<Labels>({ default: settings.preview.labels.default, types: settings.preview.labels.types });
  /** A type's own preview size as it will be kept (a side typed out of bounds: the one it had); none of either: none */
  const keptOf = (type: string): PreviewSize | undefined => {
    const size = sizes.value.get(type);
    const had = settings.preview.types[type] ?? {};
    const width = size && sideOf(size.width, had.width);
    const height = size && sideOf(size.height, had.height);
    if (width === undefined && height === undefined) return undefined;
    return { ...(width === undefined ? {} : { width }), ...(height === undefined ? {} : { height }) };
  };

  // Full: a file's label for all files and per type, none shown unless one is turned on; a document's height (a PDF,
  // a Word or Excel document: no height of its own) for all files and a document type's own
  const fullLabels = signal<Labels>({ default: settings.full.labels.default, types: settings.full.labels.types });
  const fullHeight = signal(String(settings.full.height));
  const fullHeights = signal<ReadonlyMap<string, string>>(
    new Map(input.types.filter((type) => type.document).map((type) => [type.name, settings.full.types[type.name]?.height === undefined ? "" : String(settings.full.types[type.name]!.height)] as const)),
  );
  /** A document type's own height as it will be kept (typed out of bounds: the one it had); none: all files' */
  const fullKeptOf = (type: string): number | undefined => {
    const typed = fullHeights.value.get(type);
    return typed === undefined ? undefined : sideOf(typed, settings.full.types[type]?.height);
  };

  // A card (what it shows besides the file's name) and a link's icon, each edited on a sample of a PDF's
  const pdfIcon = (input.types.find((type) => type.name === "pdf") ?? input.types[0])?.icon ?? "";
  const card = signal<readonly CardField[]>([...settings.card.fields]);
  const link = signal<readonly LinkField[]>([...settings.link.fields]);
  const cardSection = cardEditor(settings.card.fields, pdfIcon, (fields) => void (card.value = fields));
  const linkSection = linkEditor(settings.link.fields.includes("icon"), pdfIcon, (shown) => void (link.value = shown ? ["icon"] : []));

  // Appearance: what is edited, a preview (its label, its size), a card or a link, picked; one shown at a time
  type Look = "link" | "card" | "preview" | "full";
  const look = signal<Look>("preview");

  const previewRows = labelRows(input.types, labels, "A preview, for all files and per type", {
    owns: (type) => keptOf(type) !== undefined,
    reset: (type) => withEntry(sizes, type, { width: "", height: "" }),
    details: (type, readOnly) => {
      const kind = type === DEFAULT;
      const width = kind ? previewWidth.value : sizes.value.get(type)!.width;
      const height = kind ? previewHeight.value : sizes.value.get(type)!.height;
      const typed = (side: "width" | "height") => (value: string) => {
        if (kind) (side === "width" ? previewWidth : previewHeight).value = value;
        else withEntry(sizes, type, { ...sizes.value.get(type)!, [side]: value });
      };
      return (
        <Section heading="Size">
          <p class="swa-settings-note">{kind ? "Width × height in px; the file fits inside, keeping its proportions. Empty width: as wide as the line." : "Width × height in px. Empty: like all files."}</p>
          <div class="swa-type-size">
            <span class="swa-settings-unit">
              {/* (A type's fields follow all files' as they change: their placeholders) */}
              <NumberField label={kind ? "A preview's width (px)" : `${labelOf(type)}: a preview's width (px)`} value={width} follows={kind ? "auto" : previewWidth.value.trim() || "auto"} typed={typed("width")} disabled={readOnly} />
              ×
              <NumberField label={kind ? "A preview's height (px)" : `${labelOf(type)}: a preview's height (px)`} value={height} {...(kind ? {} : { follows: previewHeight.value.trim() || String(settings.preview.height) })} typed={typed("height")} disabled={readOnly} />
              px
            </span>
          </div>
        </Section>
      );
    },
  });
  const fullRows = labelRows(input.types, fullLabels, "A file shown full, for all files and per type", {
    owns: (type) => fullKeptOf(type) !== undefined,
    reset: (type) => {
      if (fullHeights.value.has(type)) withEntry(fullHeights, type, "");
    },
    details: (type, readOnly) => {
      const kind = type === DEFAULT;
      if (!kind && !fullHeights.value.has(type)) return null;
      return (
        <Section heading="Document height">
          <p class="swa-settings-note">{kind ? "A PDF, a Word or Excel document shown full scrolls in a box this tall, unless its embed gives its own size (|600x800)." : "Empty: like all files."}</p>
          <span class="swa-settings-unit">
            <NumberField
              label={kind ? "Document height (px)" : `${labelOf(type)}: document height (px)`}
              value={kind ? fullHeight.value : fullHeights.value.get(type)!}
              {...(kind ? {} : { follows: fullHeight.value.trim() || String(settings.full.height) })}
              typed={(value) => {
                if (kind) fullHeight.value = value;
                else withEntry(fullHeights, type, value);
              }}
              disabled={readOnly}
            />
            px
          </span>
        </Section>
      );
    },
  });
  function labelOf(type: string): string {
    return input.types.find((one) => one.name === type)?.label ?? type;
  }

  /** The settings as the tabs have them now */
  const current = (): AssetSettings => {
    const viewTypes: Record<string, View> = {};
    const insertTypes: Record<string, InsertAs> = {};
    const actionTypes: Record<string, Partial<Record<Gesture, string>>> = {};
    for (const [name, one] of fileTypes.value) {
      if (one.view !== DEFAULT) viewTypes[name] = one.view as View;
      if (one.insert !== DEFAULT) insertTypes[name] = one.insert as InsertAs;
      const gestures: Partial<Record<Gesture, string>> = {};
      if (one.click !== DEFAULT) gestures.click = one.click;
      if (one.shift !== DEFAULT) gestures["shift+click"] = one.shift;
      if (Object.keys(gestures).length) actionTypes[name] = gestures;
    }
    const previewTypes: Record<string, PreviewSize> = {};
    for (const name of sizes.value.keys()) {
      const kept = keptOf(name);
      if (kept) previewTypes[name] = kept;
    }
    const fullTypes: Record<string, { height: number }> = {};
    for (const name of fullHeights.value.keys()) {
      const height = fullKeptOf(name);
      if (height !== undefined) fullTypes[name] = { height };
    }
    const allWidth = sideOf(previewWidth.value, settings.preview.width);
    const every = all.value;
    return {
      ...settings,
      views: { default: every.view as View, types: viewTypes },
      actions: { default: { click: every.click, "shift+click": every.shift }, types: actionTypes },
      preview: {
        ...(allWidth === undefined ? {} : { width: allWidth }),
        height: heightOf(previewHeight.value, settings.preview.height),
        types: previewTypes,
        labels: { default: labels.value.default, types: { ...labels.value.types } },
      },
      full: { height: heightOf(fullHeight.value, settings.full.height), types: fullTypes, labels: { default: fullLabels.value.default, types: { ...fullLabels.value.types } } },
      card: { fields: [...card.value] },
      link: { fields: [...link.value] },
      storePreviews: storePreviews.value,
      // (Empty: the default; its slashes at either end taken off)
      previewFolder: previewFolder.value.trim().replace(/^\/+|\/+$/g, "") || DEFAULT_ASSET_SETTINGS.previewFolder,
      insert: { enabled: insertOn.value, as: { default: every.insert as InsertAs, types: insertTypes } },
    };
  };
  // (Compared by their keys sorted: a type's own taken back to all files' and made again comes back at the end of
  // `types`, which is no change)
  const was = sortedJson(current());
  const changed = () => sortedJson(current()) !== was;

  /** The Files tab's rows of types: closed, what a type sets of its own (else "Like all files"); open, its settings */
  const fileRows = (readOnly: boolean) => (
    <div class="swa-types swa-file-types" data-testid="swa-file-types" role="list" aria-label="Each type's own: shown as, inserted as, click">
      {input.types.map((type) => {
        const one = fileTypes.value.get(type.name)!;
        const open = fileOpened.value === type.name;
        const own = ownOf(one);
        const every = all.value;
        const pick = (key: keyof FileChoice) => (value: string) => withEntry(fileTypes, type.name, { ...fileTypes.value.get(type.name)!, [key]: value });
        // ("Like all files" in a type's lists says what that gives now: all files' choice changed, said again)
        const like = (options: Options, value: string): Options => [[DEFAULT, `${LIKE_ALL} · ${textOf(options, value)}`], ...options];
        return (
          <div key={type.name} class={open ? "swa-type swa-type-open" : "swa-type"} role="listitem" data-swa-row-type={type.name}>
            <button
              ref={fileHeads.ref(type.name)}
              type="button"
              class="swa-type-head" data-testid="swa-type-head"
              aria-expanded={open}
              onClick={(event) => {
                fileOpened.value = open ? "" : type.name;
                event.currentTarget.focus();
              }}
            >
              <Icon icon={type.icon} />
              <span class="swa-type-name">{type.label}</span>
              {own ? <OwnMark /> : null}
              {open ? null : <span class={`swa-type-summary${own ? "" : " swa-type-summary-none"}`} data-testid="swa-type-summary">{own || LIKE_ALL}</span>}
              <Chevron />
            </button>
            {open ? (
              <div class="swa-type-details">
                <div class="swa-type-reset" hidden={!own}>
                  <button
                    type="button"
                    class="swa-settings-button" data-testid="swa-settings-button"
                    disabled={readOnly}
                    onClick={(event) => {
                      event.preventDefault();
                      withEntry(fileTypes, type.name, { view: DEFAULT, insert: DEFAULT, click: DEFAULT, shift: DEFAULT });
                      fileHeads.focus(type.name);
                    }}
                  >
                    ↺ Reset to all files
                  </button>
                </div>
                <div class="swa-files-settings">
                  <SettingLine name="Shown as">
                    <Select label={`${type.label}: shown as`} options={like(views, every.view)} value={one.view} picked={pick("view")} disabled={readOnly} />
                  </SettingLine>
                  <SettingLine name="Inserted as">
                    <Select label={`${type.label}: inserted as`} options={like(inserts, every.insert)} value={one.insert} picked={pick("insert")} disabled={readOnly} />
                  </SettingLine>
                  <SettingLine name="Click">
                    <Select label={`${type.label}: click`} options={like(actions, every.click)} value={one.click} picked={pick("click")} disabled={readOnly} />
                  </SettingLine>
                  <SettingLine name="Shift+click">
                    <Select label={`${type.label}: Shift+click`} options={like(actions, every.shift)} value={one.shift} picked={pick("shift")} disabled={readOnly} />
                  </SettingLine>
                </div>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );

  const filesTab = (readOnly: boolean) => {
    const every = all.value;
    const pick = (key: keyof FileChoice) => (value: string) => void (all.value = { ...all.value, [key]: value });
    const cleanUp = input.cleanUp;
    return (
      <>
        <p class="swa-settings-intro" data-testid="swa-settings-intro">How files are shown, inserted and opened: for all files, and a type's own where it differs. How one file is shown, chosen in its … menu, wins over both.</p>
        <Section heading="All files">
          <div class="swa-files-settings">
            <SettingLine name="Shown as">
              <Select label="All files: shown as" options={views} value={every.view} picked={pick("view")} disabled={readOnly} />
            </SettingLine>
            <SettingLine name="Inserted as">
              <Select label="All files: inserted as" options={inserts} value={every.insert} picked={pick("insert")} disabled={readOnly} />
            </SettingLine>
            {/* (Under Inserted as, in its control's column: its name at its pick list's height) */}
            <div class="swa-files-under">
              <Check on={insertOn.value} changed={(on) => void (insertOn.value = on)} disabled={readOnly}>
                Use the insert dialog for pasted, dropped and uploaded files
              </Check>
              <p class="swa-settings-note">A dialog to name each file and see how it is inserted. Off: SilverBullet's own prompt.</p>
            </div>
            <SettingLine name="Click">
              <Select label="All files: click" options={actions} value={every.click} picked={pick("click")} disabled={readOnly} />
            </SettingLine>
            <SettingLine name="Shift+click">
              <Select label="All files: Shift+click" options={actions} value={every.shift} picked={pick("shift")} disabled={readOnly} />
            </SettingLine>
          </div>
        </Section>
        <Section heading="Per type">{fileRows(readOnly)}</Section>
        <Section heading="Saved previews">
          <Check on={storePreviews.value} changed={(on) => void (storePreviews.value = on)} disabled={readOnly}>
            Save slow previews in the space
          </Check>
          <p class="swa-settings-note">
            {/* (Said of the types that keep one: those of Silverware Assets PDF, DOCX and XLSX, where they are installed) */}
            {keeping.length
              ? `Previews slow to make (${keeping.join(", ")}) are made once, then loaded fast on every device. Off: made each time they are shown.`
              : "No type installed makes previews slow enough to save them (Silverware Assets PDF, DOCX and XLSX do)."}
          </p>
          <div class="swa-settings-indent">
            <div class="swa-settings-fields">
              <label class="swa-settings-field">
                <span>Folder</span>
                <input
                  class="swa-settings-folder" data-testid="swa-settings-folder"
                  type="text"
                  spellcheck={false}
                  aria-label="Folder of the saved previews"
                  placeholder={DEFAULT_ASSET_SETTINGS.previewFolder}
                  disabled={readOnly || !storePreviews.value}
                  value={previewFolder.value}
                  onInput={(event) => void (previewFolder.value = event.currentTarget.value)}
                />
              </label>
            </div>
            <p class="swa-settings-note">From the space root; a name starting with _ stays hidden in SilverBullet. Changing it moves the saved previews there.</p>
            {cleanUp ? (
              <div class="swa-settings-action">
                <button
                  type="button"
                  class="swa-settings-button" data-testid="swa-settings-button"
                  disabled={cleaning.value}
                  onClick={(event) => {
                    event.preventDefault();
                    cleaning.value = true;
                    void cleanUp().finally(() => void (cleaning.value = false));
                  }}
                >
                  Clean up previews
                </button>
                <span class="swa-settings-note">Takes away saved previews whose file was deleted or has changed.</span>
              </div>
            ) : null}
          </div>
        </Section>
      </>
    );
  };

  const appearanceTab = (readOnly: boolean) => (
    <>
      <p class="swa-settings-intro" data-testid="swa-settings-intro">How each way of showing a file looks.</p>
      <div class="swa-settings-looks" data-testid="swa-settings-looks">
        <Segments<Look>
          base="swa"
          name="What is shown"
          segments={[
            { value: "link", label: "Link" },
            { value: "card", label: "Card" },
            { value: "preview", label: "Preview" },
            { value: "full", label: "Full" },
          ]}
          value={look.value}
          changed={(to) => void (look.value = to)}
        />
      </div>
      <div class="swa-settings-look" data-swa-look="preview" hidden={look.value !== "preview"}>
        <p class="swa-settings-note">A small picture of the file with an optional label; for all files, or per type (marked Own).</p>
        {previewRows(readOnly)}
      </div>
      <div class="swa-settings-look" data-swa-look="card" hidden={look.value !== "card"}>
        <p class="swa-settings-note">The file's icon and name.</p>
        {cardSection.view()}
      </div>
      <div class="swa-settings-look" data-swa-look="full" hidden={look.value !== "full"}>
        <p class="swa-settings-note">The file as SilverBullet shows it, with an optional label, and a document's height; for all files, or per type.</p>
        {fullRows(readOnly)}
      </div>
      <div class="swa-settings-look" data-swa-look="link" hidden={look.value !== "link"}>
        <p class="swa-settings-note">A link to a file in your text, like [[report.pdf]].</p>
        {linkSection.view()}
      </div>
    </>
  );

  // (The others' changes are the first tab's to tell and save: one write)
  return [
    { id: "assets", title: "Files", class: "swa-settings", attrs: { "data-swa-tab": "files" }, view: filesTab, changed, save: () => save(current()) },
    { id: "appearance", title: "Appearance", class: "swa-settings", attrs: { "data-swa-tab": "appearance" }, view: appearanceTab, changed: () => false, save: async () => undefined },
  ];
}

/** A view's labels: all files' and the types' own (a new object at each change) */
type Labels = { readonly default: PreviewLabel; readonly types: Readonly<Record<string, PreviewLabel>> };

/** What a view's rows add to a type's label (a preview's: its size) */
type RowsExtra = {
  // Whether a type has something of its own besides its label
  owns(type: string): boolean;
  // That taken back to all files' (its label is, by the rows)
  reset(type: string): void;
  // The open row's own section after its label (all files' row: `DEFAULT`)
  details(type: string, readOnly: boolean): ComponentChildren;
};

/**
 * A view's label for all files and for each type (docs/archive/silverware-assets-label.md, *Per type*, as Silverware Database's
 * properties: one row open at a time): a type's marked Own where it differs (a label of its own, or what `extra` says),
 * made its own as it is changed, taken back to all files' by one button; `labels` kept as edited. What it shows as it is now
 */
function labelRows(types: readonly RowType[], labels: Signal<Labels>, name: string, extra: RowsExtra): (readOnly: boolean) => ComponentChildren {
  // The row open, its label shown in the one editor
  const opened = signal(DEFAULT);
  const heads = rowHeads();
  const editor = labelEditor(
    (label) => {
      const { default: every, types: own } = labels.value;
      if (opened.value === DEFAULT) labels.value = { default: label, types: own };
      // (A type's own only where it differs from all files': a property dropped back where it was keeps it theirs)
      else labels.value = { default: every, types: withLabel(own, opened.value, sameLabel(label, every) ? undefined : label) };
    },
    dateText(Date.now()) ?? "",
  );
  // (All files' sample: an image's, the most common)
  const sampleType = (type: string) => types.find((one) => one.name === type) ?? types.find((one) => one.name === "image") ?? types[0];
  /** Whether a type differs from all files: a label of its own, or what the view keeps of its own */
  const isOwn = (type: string) => type in labels.value.types || extra.owns(type);
  const rows = [{ name: DEFAULT, title: "All files", icon: undefined as string | undefined }, ...types.map((type) => ({ name: type.name, title: type.label, icon: type.icon as string | undefined }))];
  /** The open row's label shown in the editor (all files', or its type's own, else all files') */
  const show = () => editor.show(opened.value === DEFAULT ? labels.value.default : (labels.value.types[opened.value] ?? labels.value.default), sampleType(opened.value));
  show();
  return (readOnly) => (
    <div class="swa-types" role="list" aria-label={name}>
      {rows.map((row) => {
        const open = opened.value === row.name;
        const all = row.name === DEFAULT;
        return (
          <div key={row.name} class={open ? "swa-type swa-type-open" : "swa-type"} role="listitem" data-swa-row-type={row.name}>
            {/* A row's head: its icon, its name, Own where it differs from all files (what, said as it is opened), a chevron */}
            <button
              ref={heads.ref(row.name)}
              type="button"
              class="swa-type-head" data-testid="swa-type-head"
              aria-expanded={open}
              onClick={(event) => {
                opened.value = open ? "" : row.name;
                if (opened.value) show();
                event.currentTarget.focus();
              }}
            >
              {row.icon ? <Icon icon={row.icon} /> : <span class="swa-icon swa-type-all" aria-hidden="true" />}
              <span class="swa-type-name">{row.title}</span>
              {!all && isOwn(row.name) ? <OwnMark /> : null}
              <Chevron />
            </button>
            {/* An open row's details: its label and what the view adds; a type's taken back to all files' by one button, shown where it differs */}
            {open ? (
              <div class="swa-type-details">
                {all ? null : (
                  <div class="swa-type-reset" hidden={!isOwn(row.name)}>
                    <button
                      type="button"
                      class="swa-settings-button" data-testid="swa-settings-button"
                      title="Use All files' settings again"
                      disabled={readOnly}
                      onClick={(event) => {
                        event.preventDefault();
                        batch(() => {
                          labels.value = { default: labels.value.default, types: withLabel(labels.value.types, row.name, undefined) };
                          extra.reset(row.name);
                          show();
                        });
                        heads.focus(row.name);
                      }}
                    >
                      ↺ Reset to all files
                    </button>
                  </div>
                )}
                <section class="swa-settings-section">
                  <div class="swa-settings-heading" data-testid="swa-settings-heading">Label</div>
                  {editor.view()}
                </section>
                {extra.details(row.name, readOnly)}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

/** The types' own labels with one set (none: taken out), a new object; a type's own kept where it was (its key's place is what Save writes and `changed()` compares) */
function withLabel(types: Readonly<Record<string, PreviewLabel>>, type: string, label: PreviewLabel | undefined): Readonly<Record<string, PreviewLabel>> {
  if (label) return { ...types, [type]: label };
  const { [type]: _gone, ...rest } = types;
  return rest;
}

/** A value as JSON, each object's keys sorted (arrays in their order): two values alike but for their keys' order alike */
function sortedJson(value: unknown): string {
  return JSON.stringify(value, (_key, part: unknown) =>
    part && typeof part === "object" && !Array.isArray(part) ? Object.fromEntries(Object.entries(part).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : part,
  );
}
