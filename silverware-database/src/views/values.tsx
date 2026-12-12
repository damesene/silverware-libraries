// A value as the views draw it, the same in every view and the peek: a select's
// and a multi-select's values as pills, each option in a color of its own (by its
// place among the property's options, as Notion colors them), a value that is
// none of the options a pill of no color marked as not one; any other value as
// its type's text. The colors are the style page's, read from SilverBullet's own
// so they follow its light and dark looks.
//
// Drawn by Preact: `Value`, `Field` and the pills are functions without hooks giving vnodes, which the views call
// (`{Field({ … })}`), not components: a component of each part would cost a first drawing of thousands of items as much
// again; a view of the user's may draw them either way (the kit's, docs/archive/silverware-database-views-preact.md). A file's
// button alone is a component (what the media draws is put in by it). What they read of a host beyond the view's
// contract (files, pages, mentions) is the kit's part of it (views/hosttools.ts).
import { useLayoutEffect, useRef } from "preact/hooks";
import { scaledPx } from "../../../shared/contentscale.ts";
import { wholePercent } from "../domain/types/builtin/progress.ts";
import { fullAddress, isOpenable, prettyUrl, readLink } from "../domain/types/link.ts";
import { pathOf } from "../domain/folders.ts";
import { linkedDocument, type Reference, readReferences } from "../domain/types/reference.ts";
import { type FileEntry, fileLabel, readFiles } from "../domain/types/files.ts";
import type { Media, MediaBox } from "../core/media.ts";
import type { ViewHost } from "../core/view.ts";
import { hostTools, toolsFor } from "./hosttools.ts";
import { type Color, COLORS, colorShown, isColor } from "../domain/colors.ts";
import { colorsOf, optionColor } from "../domain/types/options.ts";
import { formulaProblemOf } from "../domain/formulas/calculate.ts";
import type { PropertyType } from "../domain/types/type.ts";
import { isEmpty, type Item, type Property, type Value as ItemValue } from "../model/database.ts";

/**
 * Why an item's value of a property is wrong, as the views mark it: a formula's error (its value its code) why it is one;
 * none where it is required, else its type's reason; none where it is right
 */
export function problemOf(host: Pick<ViewHost, "type">, item: Item, property: Property): string | undefined {
  const failed = formulaProblemOf(item, property.key);
  if (failed) return `${failed.code}: ${failed.detail}`;
  const value = item.values[property.key];
  if (value === undefined || isEmpty(value)) return missing(host, item, property) ? `${property.label} is required` : undefined;
  return host.type(property).validate(value, property.params);
}

/** Whether an item lacks the value of a property required (a checkbox never does: unticked is its value) */
export function missing(host: Pick<ViewHost, "type">, item: Item, property: Property): boolean {
  // (A value turned by a press is never missing: unticked is its value)
  return !!property.required && host.type(property).editor !== "toggle" && isEmpty(item.values[property.key]);
}

/** A required value missing, as a line of values shows it: a pill of no color saying so */
export function MissingPill({ property }: { readonly property: Property }) {
  return <span class="swd-pill swd-pill-missing" data-testid="swd-pill" title={`${property.label} is required: no value yet`}>{`${property.label} required`}</span>;
}

/**
 * A pill as an option's: `color` one of the palette's by name (`gray`, `blue`, `green`, `yellow`, `orange`, `red`, `purple`,
 * `pink`) or the user's own (`#rrggbb`), none where it is none of the options (or not a color)
 */
export function Pill({ text, color, title }: { readonly text: string; readonly color?: string | undefined; readonly title?: string | undefined }) {
  return PillDrawn({ text, color: isColor(color) ? colorShown(color) : undefined, title });
}

/**
 * A pill: a value of a select, in a color of the palette (by its place) or
 * one of the user's own (`#rrggbb`: mixed with the page's colors as the
 * palette's are); none where it is none of the options. The views' own: a
 * person's pressed, shown as a mention (`Pill`, the kit's, takes none of it)
 */
export function PillDrawn({ text, color, title, mention, ...pressed }: PillProps) {
  return (
    <span
      class={`swd-pill${color === undefined ? " swd-pill-none" : ""}${mention ? " swd-mention" : ""}`} data-testid="swd-pill"
      data-swd-mention={mention ? "" : undefined}
      title={title || undefined}
      data-color={color === undefined ? undefined : color.startsWith("#") ? "own" : color}
      style={color?.startsWith("#") ? { "--swd-pill": readableColor(color) } : undefined}
      {...pressed}
    >
      {text}
    </span>
  );
}

type PillProps = {
  readonly text: string;
  readonly color: Color | undefined;
  readonly title?: string | undefined;
  // Shown as the page's mentions are (a person's)
  readonly mention?: boolean;
  // A pill pressed (a person's, showing where they are mentioned)
  readonly role?: "link";
  readonly tabIndex?: number;
  readonly onClick?: (event: MouseEvent) => void;
  readonly onKeyDown?: (event: KeyboardEvent) => void;
};

// What a pill mixes an own color with (the style page's rule: its text 55 % the color, its ground 16 %), as
// SilverBullet's own light and dark looks have them: a color is made to read in both
const LOOKS: readonly { readonly text: readonly number[]; readonly ground: readonly number[] }[] = [
  { text: [55, 53, 47], ground: [255, 255, 255] },
  { text: [230, 230, 230], ground: [30, 30, 30] },
];
// The contrast a pill's text keeps against its ground (WCAG's for text: 4.5, a little room above it)
const CONTRAST = 4.6;

// Own colors made readable, by their text: a table draws a pill of the same color on every row
const readableOf = new Map<string, string>();

/** An own color (`#rrggbb`) as the palette's are drawn (a color, a pill's `--swd-pill`, an item's `--swd-item`), made readable once */
export function readableColor(color: string): string {
  let made = readableOf.get(color);
  if (made === undefined) {
    made = `rgb(${readable([1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16)) as [number, number, number]).join(", ")})`;
    readableOf.set(color, made);
  }
  return made;
}

/** An own color as a pill takes it: its hue and saturation, the lightness nearest its own at which the pill reads in light and dark */
function readable([r, g, b]: [number, number, number]): [number, number, number] {
  const [h, s, l] = toHsl(r / 255, g / 255, b / 255);
  const at = (lightness: number) => fromHsl(h, s, lightness).map((one) => one * 255);
  const reads = (color: number[]) => LOOKS.every(({ text, ground }) => contrast(mixed(color, 0.55, text), mixed(color, 0.16, ground)) >= CONTRAST);
  for (let step = 0; step <= 100; step++)
    for (const lightness of [l - step / 100, l + step / 100]) {
      if (lightness < 0 || lightness > 1) continue;
      const color = at(lightness);
      if (reads(color)) return color.map(Math.round) as [number, number, number];
    }
  return at(0.45).map(Math.round) as [number, number, number];
}

const mixed = (color: readonly number[], share: number, other: readonly number[]) => color.map((one, at) => one * share + other[at]! * (1 - share));

function contrast(a: readonly number[], b: readonly number[]): number {
  const luminance = (rgb: readonly number[]) => {
    const [r, g, b2] = rgb.map((one) => {
      const c = one / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b2!;
  };
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}

function toHsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}

function fromHsl(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t: number) => {
    const at = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
    if (at < 1 / 6) return p + (q - p) * 6 * at;
    if (at < 1 / 2) return q;
    if (at < 2 / 3) return p + (q - p) * (2 / 3 - at) * 6;
    return p;
  };
  return [channel(h + 1 / 3), channel(h), channel(h - 1 / 3)];
}

/**
 * A value's color among a property's options: the one given its option, else its option's place's; one none of them but
 * taken by its type (a person's with Anyone) a color of the palette by its name; none where it is none of them
 */
export function choiceColor(property: Property, value: string, type?: PropertyType): Color | undefined {
  const listed = optionColor(property.params, value);
  if (listed !== undefined || type === undefined) return listed;
  return type.validate(type.lists ? [value] : value, property.params) === undefined ? nameColor(value) : undefined;
}

/**
 * A select's or a person's value as a pill, shown as its type shows an option (`@ada`), in its color (`choiceColor`); marked
 * where it is none of the options and not taken. A person's (`PropertyType.mentions`) looks as the page's mentions do
 * unless its option was given a color of its own (Auto: the page's look), and where `openMention` is given a press or Enter
 * on it shows where that person is mentioned, editing nothing
 */
export function OptionPill({ property, value, type, openMention }: OptionPillProps) {
  const color = choiceColor(property, value, type);
  const text = type?.optionShown?.(value) ?? value;
  const none = color === undefined ? `${text}: none of ${property.label}'s options` : undefined;
  if (!type?.mentions) return PillDrawn({ text, color, title: none });
  // (A color given its option: its own; else the page's mentions' look)
  const mention = !Object.hasOwn(colorsOf(property.params), value);
  if (!openMention) return PillDrawn({ text, color, title: none, mention });
  const opened = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
    void openMention(value);
  };
  return PillDrawn({
    text,
    color,
    title: color === undefined ? none : `Where ${text} is mentioned`,
    mention,
    role: "link",
    tabIndex: 0,
    onClick: opened,
    onKeyDown: (event) => {
      if (event.key === "Enter") opened(event);
    },
  });
}

type OptionPillProps = { readonly property: Property; readonly value: string; readonly type?: PropertyType | undefined; readonly openMention?: ((name: string) => unknown) | undefined };

/** A color of the palette for a name none of the options, the same for the same name */
function nameColor(name: string): Color {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
  return COLORS[hash % COLORS.length]!;
}

/** The values of a select or a multi-select, as kept (a list, or one value of another kind as its text) */
function chosen(value: ItemValue | undefined): string[] {
  if (value === undefined || value === null || value === "") return [];
  return Array.isArray(value) ? value.map(String) : [String(value)];
}

/**
 * How files are drawn where a view draws them (the look `media`): `small` in a line of a fixed height (a table's cell, a
 * list's row, a card's line), the first few and the rest counted; `large` each larger (the peek's row). None: their
 * names, as text (a calendar's or a timeline's line, which opens its item)
 */
export type FilesSize = "small" | "large";
export type ValueOptions = { readonly files?: FilesSize };

/** The box each file is drawn in (px): it fits in it, an image too narrow or too low cropped to its least side */
export const FILE_BOXES: Readonly<Record<FilesSize, MediaBox>> = { small: { width: 84, height: 28, min: 14 }, large: { width: 240, height: 180, min: 90 } };
/** How many files a small line draws, the rest counted (`+2`) */
export const FILES_IN_LINE = 3;

/** What drawing a value reads of its host (files, pages and mentions from the kit's part of it, where it carries one) */
export type ValueHost = Pick<ViewHost, "type" | "text">;

/** A value's props: `files` how large its files are drawn (none: their names) */
export type ValueProps = { readonly host: ValueHost; readonly item: Item; readonly property: Property; readonly files?: FilesSize | undefined };

/**
 * A value drawn as its type's look says (`PropertyType.look`): its options as
 * pills, a share as a bar beside its percent, a link to open, links to the
 * documents it names, labels as quiet pills, files as themselves where
 * `options.files` says how large (else their names); else its type's text;
 * nothing where it is empty. A checkbox is the view's own (a box to tick, or
 * its property's name on a card).
 */
export function Value({ host, item, property, files: size }: ValueProps) {
  const tools = toolsFor(host, "Value");
  // (A host built by hand: the value as text alone)
  if (!tools) return host.text(item, property.key) || null;
  const type = host.type(property);
  const value = item.values[property.key];
  if (type.look === "options") return <>{chosen(value).map((one) => OptionPill({ property, value: one, type, openMention: tools?.openMention }))}</>;
  // (Files only of a value that reads as the type, where the host draws them: else their names, or the value as kept)
  const media = tools?.media;
  const files = type.look === "media" && size && media && type.validate(value ?? null, property.params) === undefined ? readFiles(value) : undefined;
  if (files?.length) return <Files media={media!} files={files} size={size!} />;
  // (Labels: each a quiet pill, none of them an option; a value that is no list shown as kept, marked by the view)
  if (type.look === "labels" && Array.isArray(value)) return <>{value.map((one) => PillDrawn({ text: String(one), color: "gray" }))}</>;
  // (Links only of a value that reads as the type: one that does not is shown as kept, marked by the view; opened where
  // the host opens pages)
  const references = type.look === "documents" && type.validate(value ?? null, property.params) === undefined ? readReferences(value) : undefined;
  if (references) return <>{references.map((one) => ReferenceLink({ reference: one, separator: tools?.folderSeparator, open: tools?.openByName }))}</>;
  const text = host.text(item, property.key);
  if (type.look === "share" && typeof value === "number" && value >= 0 && value <= 1)
    return (
      <>
        <span class="swd-progress" data-testid="swd-progress" aria-hidden="true">
          <span class="swd-progress-done" style={`width: ${wholePercent(value)}%`} />
        </span>
        {text}
      </>
    );
  // (A link only of a value that reads as the type: one that does not is shown as kept, marked by the view)
  const link = type.look === "link" && typeof value === "string" && type.validate(value, property.params) === undefined ? readLink(value) : undefined;
  // (Its address as a browser opens it: one written without its scheme by hand, https)
  if (link && isOpenable(fullAddress(link.url))) return Link({ url: fullAddress(link.url), text: link.text });
  return text ? <>{text}</> : null;
}

/** Whether `Value` draws nothing for an item's value of a property (empty: no text, no pill) */
export function drawsNothing(host: ValueHost, item: Item, property: Property, options: ValueOptions = {}): boolean {
  const media = hostTools(host)?.media;
  const type = host.type(property);
  const value = item.values[property.key];
  if (type.look === "options") return chosen(value).length === 0;
  if (type.look === "labels" && Array.isArray(value)) return value.length === 0;
  if (type.look === "documents" && type.validate(value ?? null, property.params) === undefined) {
    const references = readReferences(value);
    if (references) return references.length === 0;
  }
  if (type.look === "media" && options.files && media && type.validate(value ?? null, property.params) === undefined && readFiles(value)?.length) return false;
  if (type.look === "share" && typeof value === "number" && value >= 0 && value <= 1) return false;
  if (type.look === "link" && typeof value === "string" && type.validate(value, property.params) === undefined) {
    const link = readLink(value);
    if (link && isOpenable(fullAddress(link.url))) return false;
  }
  return !host.text(item, property.key);
}

/** Whether `Value` draws a link or files, which take their own press (the peek's pencil beside them edits the value) */
export function pressableValue(host: ValueHost, item: Item, property: Property, options: ValueOptions = {}): boolean {
  const type = host.type(property);
  const value = item.values[property.key];
  if (type.look === "media") return !!(options.files && hostTools(host)?.media && type.validate(value ?? null, property.params) === undefined && readFiles(value)?.length);
  if (type.look === "documents") return type.validate(value ?? null, property.params) === undefined && !!readReferences(value)?.length;
  if (type.look !== "link" || typeof value !== "string" || type.validate(value, property.params) !== undefined) return false;
  const link = readLink(value);
  return !!link && isOpenable(fullAddress(link.url));
}

/**
 * A value drawn where it stands alone (a card's line, a list's row: no header
 * names it), the one place of what that shows: a required one without a value
 * said missing (its pill names it); a box ticked its property's name (`✓ Done`,
 * unticked nothing); any other as `Value` draws it, its property's name
 * before it where the property says so (`showName`: `Status: Todo`); nothing
 * where it has no value (no name alone). A view drawing values under a header
 * naming them (a table's column) draws them with `Value`; whether it draws
 * anything, `fieldShown`
 */
export function Field({ host, item, property, files }: ValueProps) {
  // (A host built by hand: the value as a card's line shows it, as text alone)
  if (!toolsFor(host, "Field")) return shownValue(host, item, property) ?? null;
  if (missing(host, item, property)) return MissingPill({ property });
  if (host.type(property).look === "check") return item.values[property.key] === true ? <>{`✓ ${property.label}`}</> : null;
  if (drawsNothing(host, item, property, { files })) return null;
  return (
    <>
      {property.showName ? <span class="swd-field-name" data-testid="swd-field-name">{`${property.label}: `}</span> : null}
      {Value({ host, item, property, files })}
    </>
  );
}

/**
 * A value as a line of a card or a list shows it, beside others with no column
 * to say whose: a checkbox ticked its property's name (unticked: nothing),
 * any other value as its type shows it; none: nothing to show
 */
export function shownValue(host: Pick<ViewHost, "type" | "text">, item: Item, property: Property): string | undefined {
  const value = item.values[property.key];
  if (value === undefined || value === null || value === "") return undefined;
  if (host.type(property).look === "check") return value === true ? `✓ ${property.label}` : undefined;
  return host.text(item, property.key);
}

/** Whether `Field` draws anything for an item's value of a property */
export function fieldShown(host: ValueHost, item: Item, property: Property, options: ValueOptions = {}): boolean {
  if (missing(host, item, property)) return true;
  if (host.type(property).look === "check") return item.values[property.key] === true;
  return !drawsNothing(host, item, property, options);
}

/**
 * Files side by side, each a button opening it (its press its own: not the value's editor, which a press beside them
 * opens); a small line draws the first few, the rest counted, their names its title
 */
function Files({ media, files, size }: { readonly media: Media; readonly files: readonly FileEntry[]; readonly size: FilesSize }) {
  const shown = size === "small" ? files.slice(0, FILES_IN_LINE) : files;
  const rest = files.slice(shown.length);
  return (
    // (A small line as high as its files' box, zoomed with the content as they are)
    <span class={`swd-media-strip swd-media-${size}`} data-testid="swd-media-strip" style={{ "--swd-media-height": scaledPx(FILE_BOXES[size].height) }}>
      {shown.map((file, at) => (
        <FileButton key={at} media={media} file={file} size={size} />
      ))}
      {rest.length ? (
        <span class="swd-media-more" data-testid="swd-media-more" title={rest.map(fileLabel).join(", ")}>
          {`+${rest.length}`}
        </span>
      ) : null}
    </span>
  );
}

/** A file's button: what the host's media draws of it (Silverware Assets' preview, an image), opening it as pressed */
function FileButton({ media, file, size }: { readonly media: Media; readonly file: FileEntry; readonly size: FilesSize }) {
  const name = fileLabel(file);
  const button = useRef<HTMLButtonElement>(null);
  // (The media's own element, drawn by another's code: put in once, Preact giving the button no children of its own)
  useLayoutEffect(() => {
    button.current?.replaceChildren(media.draw(file.target, FILE_BOXES[size]));
  }, [media, file.target, size]);
  return (
    <button
      ref={button}
      type="button"
      class="swd-media-button" data-testid="swd-media-button"
      title={name}
      aria-label={`Open ${name}`}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        media.open(file.target);
      }}
    />
  );
}

/**
 * A link to open in a tab of its own: its text, else its address as read
 * (the host, the rest quieter: `github.com` `/silverbullet/issues`), its
 * address its title. A press on it opens it alone: not the value's editor
 * (pressed beside it, the value is edited)
 */
function Link({ url, text }: { readonly url: string; readonly text?: string | undefined }) {
  const pretty = prettyUrl(url);
  return (
    <a class="swd-link" data-testid="swd-link" href={url} target="_blank" rel="noopener noreferrer" title={url} onClick={(event) => event.stopPropagation()}>
      {text !== undefined ? (
        text
      ) : (
        <>
          {pretty.host}
          {pretty.rest ? <span class="swd-link-rest" data-testid="swd-link-rest">{pretty.rest}</span> : null}
        </>
      )}
    </a>
  );
}

/**
 * A reference: the document it names as a link (its text where it has one),
 * opened in the editor by a press or Enter, which edits nothing (pressed
 * beside it, the value is edited); a link of the page's look, not the
 * browser's: a document is opened by the host, never by an address
 */
function ReferenceLink({ reference, separator, open }: { readonly reference: Reference; readonly separator: string | undefined; readonly open: ((name: string) => Promise<void>) | undefined }) {
  // (Its text where it has one; else its name, the folder of its document before it quieter, as a URL's path)
  const folder = reference.text === undefined ? pathOf(linkedDocument(reference.target), separator).folder : undefined;
  const opened = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
    void open?.(reference.target);
  };
  return (
    <a
      class="swd-reference" data-testid="swd-reference"
      title={reference.target}
      role="link"
      tabIndex={0}
      // biome-ignore lint/a11y/useValidAnchor: a link to a document the host opens (its role and Enter given), with no address to give it
      onClick={opened}
      onKeyDown={(event) => {
        if (event.key === "Enter") opened(event);
      }}
    >
      {folder === undefined ? (
        (reference.text ?? reference.target)
      ) : (
        <>
          <span class="swd-reference-folder">{`${folder}${separator}`}</span>
          {reference.target.slice(folder.length + separator!.length)}
        </>
      )}
    </a>
  );
}
