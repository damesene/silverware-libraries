// The dialog files are inserted by (docs/archive/silverware-assets-insert.md, docs/archive/silverware-database-files.md *The insert dialog
// made plainer*): over its rows one field (a link pasted, words of the space's files) and Browse… (the device's files; a
// phone's picker offers its camera itself), a drop anywhere on it; a row each, its title first, under it what happens to
// the file (Upload, Link, Already in your space) and its name (in the page's folder, the name offered: SilverBullet's
// rules, taken apart from the batch's and the space's; its field behind ✎ or shown on a problem), how it is inserted (a
// link, a card, a preview, the file in full: a page's alone), the file drawn as it will be; with several, a choice for all
// of them. A file of the web may be linked at its address instead of kept in the space (*Link*, the default, or *Save a
// copy*; one too large for the space linked alone).
// Nothing is written here: the rows chosen are given back, the host writes them. The host gives what is known of a file's type and draws it (src/decorate.ts' `drawSample`).
// Drawn by Preact once, from the dialog's state (signals its body and foot, `Part`s of Silverware Core's dialog, read:
// docs/silverware-preact.md, *State in an island*); a row's file drawn by the host into a box of its own as the box is
// drawn (made anew each time its file is drawn again), Preact giving it no children.
import { iconHtml } from "./definedicons.ts";
import { batch, type Signal, signal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import type { Dialogs } from "silverware-core";
import { afterDrawn } from "../../../shared/afterdrawn.ts";
import { arrowStep, composing } from "../../../shared/keys.ts";
import { Part } from "../../../shared/part.tsx";
import { SuggestList, useSuggestions } from "../../../shared/suggest.tsx";
import { cleanName, extensionOf, type FileSource, nameOf, pathIn, pathsApart, validateFilePath, webNameOf } from "../core/insert.ts";
import type { InsertAs, View } from "../model/settings.ts";
import { pickFiles } from "./filepicker.ts";

/** A file to insert, where it comes from; its address on the web where the browser gave it (an image of a web page) */
export type InsertFile = {
  readonly file: File;
  readonly source: FileSource;
  readonly url?: string;
  // A file of the space already (picked under Space): nothing uploaded, its path as it is
  readonly existing?: string;
  // A link typed (Link): its data not in hand, fetched where it is kept in the space
  readonly remote?: boolean;
};

/** What the dialog is told of a file's type: its name, its icon, whether it can be drawn in a view, its views as set, whether it is costly to draw */
export type InsertType = {
  readonly name: string;
  readonly icon: string;
  can(view: View): boolean;
  // The view *Show as* gives it (what *As shown* inserts it as, none written)
  readonly configured: View;
  // How the settings say it is inserted
  readonly insertAs: InsertAs;
  readonly costly: boolean;
};

/** A file as it is to be inserted: its path, how; `url`: linked at its address on the web, not kept in the space */
export type InsertChoice = {
  readonly file: File;
  readonly path: string;
  readonly as: Exclude<InsertAs, "shown">;
  readonly configured: View;
  readonly url?: string;
  // Its title (an embed's alt text, a link's text), where one was given
  readonly title?: string;
  // A file of the space already: nothing written
  readonly existing?: boolean;
  // A link typed kept in the space: its address, fetched as it is written
  readonly fetch?: string;
};

export type InsertDialogHost = {
  // The folder of the page it goes into (from the space's top)
  readonly folder: string;
  // The largest file the space takes (bytes)
  readonly maxBytes: number;
  // The time names of the clipboard and the camera are made of
  now(): Date;
  // The paths of the space's files, case alike (lower case): a name taken asked of
  existing(): Promise<ReadonlySet<string>>;
  typeOf(file: File, path: string): InsertType;
  // The file drawn as it will be (a view of its type, read-only), into `container`, until `signal` ends
  drawSample(container: HTMLElement, file: File, path: string, view: View, signal: AbortSignal): void;
  // Opened for a field of another plugin's (a grid's cell): its element, what the dialog is opened from (Silverware
  // Core's rule (d)), so the focus going to it is not the field left; none: what had the focus
  readonly opener?: Node;
  // Each file's name asked alone, nothing of how it is shown (another plugin's upload: it writes a link of its own,
  // shared/assets.ts `insertFiles`); a file drawn as the first view its type has
  readonly nameOnly?: boolean;
  // The space's files (paths), a file of them picked under Space; none: no Space
  spaceFiles?(): Promise<readonly string[]>;
  // The address a file of the space is drawn from (a picture of one picked under Space)
  urlOf?(path: string): string;
};

// What each choice is called
const AS_NAMES: Readonly<Record<Exclude<InsertAs, "shown">, string>> = { link: "Link", card: "Card", preview: "Preview", full: "Full" };
const CHOICES: readonly Exclude<InsertAs, "shown">[] = ["link", "card", "preview", "full"];
// A file of a costly type larger than this is drawn on a click alone (bytes)
export const COSTLY_BYTES = 20 * 1024 * 1024;
const BASE = "swa-insert";

type Choice = { readonly value: string; readonly text: string; readonly disabled?: string };

/** A row of choices, one checked: a radio group whose arrows move the choice (`chosen` told) */
function ChoiceRow({ label, options, value, chosen, hidden }: { readonly label: string; readonly options: readonly Choice[]; readonly value: string; readonly chosen: (value: string) => void; readonly hidden?: boolean }) {
  // (None chosen: the first reached by Tab)
  const reached = options.some((option) => option.value === value) ? value : options[0]?.value;
  const choose = (option: Choice) => {
    if (option.disabled) return;
    chosen(option.value);
  };
  return (
    <div class={`${BASE}-choices`} data-testid={`${BASE}-choices`} role="radiogroup" aria-label={label} hidden={hidden}>
      {options.map((option, index) => (
        <button
          key={option.value}
          type="button"
          class={`${BASE}-choice`} data-testid={`${BASE}-choice`}
          role="radio"
          data-value={option.value}
          aria-disabled={option.disabled ? "true" : undefined}
          title={option.disabled}
          aria-checked={option.value === value}
          tabIndex={option.value === reached ? 0 : -1}
          onClick={() => choose(option)}
          onKeyDown={(event) => {
            const step = arrowStep(event.key);
            if (!step) return;
            event.preventDefault();
            const buttons = [...(event.currentTarget.parentElement?.children ?? [])] as HTMLElement[];
            for (let n = 1; n <= options.length; n++) {
              const at = (index + step * n + options.length * n) % options.length;
              if (options[at]!.disabled) continue;
              buttons[at]?.focus();
              choose(options[at]!);
              break;
            }
          }}
        >
          {option.text}
        </button>
      ))}
    </div>
  );
}

/**
 * How a row's file is drawn now: a picture or an icon (a file of the space, a link typed), a link, held for a click, or
 * the host's drawing (its path and view, until `signal` ends); `drawn` counts its drawings, its box made anew each time
 */
type Sample = { readonly drawn: number } & (
  | { readonly kind: "none" }
  | { readonly kind: "picture"; readonly src: string }
  | { readonly kind: "icon" }
  | { readonly kind: "link"; readonly path: string }
  | { readonly kind: "held"; readonly path: string }
  | { readonly kind: "drawn"; readonly path: string; readonly view: View; readonly signal: AbortSignal }
);

/** A row's state: what it shows in signals, the rest plain */
type Row = {
  readonly key: number;
  // A file of the space already; a link typed (its data not in hand); its title (the field's own text, nothing drawn of it)
  readonly existing?: string;
  readonly remote: boolean;
  title: string;
  // Its name's field shown (✎ pressed)
  readonly editing: Signal<boolean>;
  readonly file: File;
  readonly type: InsertType;
  // Its path as typed (the field's text) and as it is taken (trimmed) or offered
  readonly typed: Signal<string>;
  readonly wanted: Signal<string>;
  // The name offered, its title's placeholder
  readonly offered: string;
  readonly as: Signal<Exclude<InsertAs, "shown">>;
  // A path taken in the space: replaced, or its name made another (`-N`)
  readonly replace: Signal<boolean>;
  // Its address on the web, where it has one, and whether it is linked there (not kept in the space)
  readonly url?: string;
  readonly web: Signal<boolean>;
  readonly tooLarge: boolean;
  readonly noteId: string;
  // How its file is drawn
  readonly sample: Signal<Sample>;
  titleField: HTMLInputElement | null;
  pathField: HTMLInputElement | null;
  drawing?: AbortController;
  // Drawn again a moment after the name is typed
  typing?: ReturnType<typeof setTimeout>;
};

/** A row's box its file is drawn in: made anew for each drawing (keyed by it), filled by the host's drawing (`fill`, DOM of its type's own) as it is drawn */
function SampleBox({ sample, fill, children }: { readonly sample: Sample; readonly fill: (box: HTMLElement, sample: Sample & { readonly kind: "drawn" }) => void; readonly children?: ComponentChildren }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (box.current && sample.kind === "drawn" && !sample.signal.aborted) fill(box.current, sample);
  }, []);
  return (
    <div class={`${BASE}-sample`} data-testid={`${BASE}-sample`} ref={box}>
      {children}
    </div>
  );
}

/** How a file of a type is first inserted: as the settings say, *As shown* the view configured (one it cannot draw: the next it can) */
function firstChoice(type: InsertType): Exclude<InsertAs, "shown"> {
  const wanted: Exclude<InsertAs, "shown"> = type.insertAs === "shown" ? type.configured : type.insertAs;
  if (wanted === "link" || type.can(wanted)) return wanted;
  return (["full", "preview", "card"] as const).find((view) => type.can(view)) ?? "card";
}

/** How a file is drawn where nothing is asked of how it is shown (`nameOnly`): the first view its type can be drawn in */
const sampleView = (type: InsertType): View => (["preview", "full", "card"] as const).find((view) => type.can(view)) ?? "card";

type AddFieldProps = {
  readonly placeholder: string;
  readonly value: string;
  readonly typed: (value: string) => void;
  readonly suggest: (typed: string) => readonly string[];
  readonly label: (name: string) => string;
  readonly detail: (name: string) => string | undefined;
  readonly take: (name: string) => void;
  readonly focused: (field: HTMLInputElement) => void;
  readonly field: (field: HTMLInputElement | null) => void;
};

/**
 * The field adding a file: an address typed offers it as a link, words find files of the space, offered in a popup under
 * it; Enter adds what it offers first (an arrow picks another, Enter then takes it there: the list's keys go first)
 */
function AddField({ placeholder, value, typed, suggest, label, detail, take, focused, field }: AddFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  const offers = useSuggestions(input, { base: BASE, suggest, label, detail, take });
  // (Its Enter after the list's keys: a listener of the field's added after theirs)
  useLayoutEffect(() => {
    const element = input.current;
    if (!element) return;
    const listening = new AbortController();
    element.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "Enter" || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
        event.preventDefault();
        event.stopPropagation();
        if (offers.hidden) return;
        offers.pick(0);
      },
      { signal: listening.signal },
    );
    return () => listening.abort();
  }, []);
  return (
    <div class={`${BASE}-add`} data-testid={`${BASE}-add`}>
      <input
        ref={(element) => {
          input.current = element;
          field(element);
        }}
        class={`${BASE}-add-field`} data-testid={`${BASE}-add-field`}
        type="text"
        placeholder={placeholder}
        aria-label="Add a file: a link, or words of its name in your space"
        value={value}
        onInput={(event) => typed(event.currentTarget.value)}
        onFocus={(event) => focused(event.currentTarget)}
      />
      <SuggestList state={offers} ariaLabel="Files to add" />
    </div>
  );
}

/**
 * The dialog opened over the page: `files` its rows (none: an upload, picked in it); `done` given the files as chosen
 * as Insert is pressed (none: cancelled). `pick` opens the browser's picker (several files; `camera`: a photo taken)
 */
export function openInsertDialog(
  doc: Document,
  dialogs: Dialogs,
  files: readonly InsertFile[],
  host: InsertDialogHost,
  done: (choices: readonly InsertChoice[] | undefined) => void,
): void {
  const rows = signal<readonly Row[]>([]);
  const existing = signal<ReadonlySet<string>>(new Set());
  // The names taken in the space not known yet (Insert off meanwhile: a file of a name taken would be replaced unasked),
  // or not to be known (said)
  const looking = signal(true);
  const unknown = signal(false);
  let finished = false;
  let made = 0;
  // The field adding a file: its text, the space's files once listed
  const added = signal("");
  let addField: HTMLInputElement | null = null;
  let spaced: readonly string[] | undefined;
  const limit = `${Math.floor(host.maxBytes / 1024 / 1024)} MiB`;

  /** Whether a row is left out: too large for the space, not linked on the web */
  const leftOut = (row: Row) => row.tooLarge && !row.web.value;

  /** Each row's path now: cleaned where typed so, taken apart from the batch's, and from the space's where kept both (a row linked on the web: none of the space's) */
  const paths = (): string[] => {
    const all = rows.value;
    const taken = existing.value;
    return pathsApart(
      all.map((row, index) => (row.web.value || row.existing ? `\u0000web-${index}` : row.wanted.value)),
      (path) => taken.has(path.toLowerCase()),
      (index) => !all[index]!.replace.value,
    );
  };

  /** Whether Insert does nothing now: the names taken not known, nothing to insert, a name SilverBullet refuses */
  const insertOff = () =>
    looking.value ||
    !rows.value.some((row) => row.existing || row.web.value || (!row.tooLarge && !validateFilePath(row.wanted.value))) ||
    rows.value.some((row) => !row.web.value && !row.existing && !row.tooLarge && !!validateFilePath(row.wanted.value));

  /**
   * A row's file drawn anew as it will be: its view (a link: its name and its type's icon); a costly type's large file on
   * a click (`shown`: that click). The host draws it as its box, made anew, is drawn (`SampleBox`)
   */
  const sampleAnew = (row: Row, shown = false) => {
    if (finished) return;
    row.drawing?.abort();
    const control = new AbortController();
    row.drawing = control;
    const path = row.web.value && row.url ? webNameOf(row.url) : (paths()[rows.value.indexOf(row)] ?? row.wanted.value);
    const at = row.existing ? host.urlOf?.(row.existing) : row.remote ? row.url : undefined;
    const as = row.as.value;
    const drawn = row.sample.value.drawn + 1;
    row.sample.value =
      at !== undefined || row.existing
        ? /\.(png|jpe?g|gif|webp|avif|svg|bmp)(\?|#|$)/i.test(row.existing ?? row.url ?? "") && at
          ? { drawn, kind: "picture", src: at }
          : { drawn, kind: "icon" }
        : as === "link"
          ? { drawn, kind: "link", path }
          : !shown && row.type.costly && as !== "card" && row.file.size > COSTLY_BYTES
            ? { drawn, kind: "held", path }
            : { drawn, kind: "drawn", path, view: as as View, signal: control.signal };
  };

  /** A row of a file */
  const addRow = (one: InsertFile) => {
    if (finished) return;
    const offered = one.existing ?? (one.remote && one.url ? webNameOf(one.url) : nameOf(one.file, one.source, host.now()));
    const ext = /\.([a-z0-9]+)$/i.exec(offered)?.[1] ?? extensionOf(one.file.type);
    // (A name SilverBullet would refuse offered cleaned at once)
    const name = validateFilePath(offered) ? cleanName(offered, ext) : offered;
    const wanted = one.existing ?? pathIn(host.folder, name);
    const type = host.typeOf(one.file, wanted);
    const row: Row = {
      key: ++made,
      file: one.file,
      type,
      typed: signal(wanted),
      wanted: signal(wanted),
      offered: name.slice(name.lastIndexOf("/") + 1),
      as: signal(host.nameOnly ? sampleView(type) : firstChoice(type)),
      replace: signal(false),
      ...(one.url ? { url: one.url } : {}),
      // (Linked where it can be, the user's choice 2026-11-15: kept in the space where asked)
      web: signal(!!one.url),
      ...(one.existing ? { existing: one.existing } : {}),
      remote: !!one.remote,
      title: "",
      editing: signal(false),
      tooLarge: !one.remote && !one.existing && one.file.size > host.maxBytes,
      noteId: `${BASE}-note-${Math.random().toString(36).slice(2)}`,
      sample: signal<Sample>({ drawn: 0, kind: "none" }),
      titleField: null,
      pathField: null,
    };
    rows.value = [...rows.value, row];
    if (!leftOut(row)) sampleAnew(row);
  };

  /** A row's note: what happens to its file, said; a problem of its name and how to mend it; a name taken, kept or replaced */
  const noteOf = (row: Row, path: string) => {
    if (row.existing) return "In your space already: nothing uploaded.";
    if (row.web.value) return row.tooLarge ? `Too large for the space (it takes files up to ${limit}): linked at its address on the web.` : "Not kept in the space: linked at its address on the web, shown while the site keeps it there.";
    const wanted = row.wanted.value;
    const problem = row.tooLarge ? `Too large: the space takes files up to ${limit}. Left out.` : validateFilePath(wanted);
    const taken = !row.tooLarge && !problem && existing.value.has(wanted.toLowerCase());
    if (problem && !row.tooLarge) {
      const ext = /\.([a-z0-9]+)$/i.exec(row.file.name)?.[1] ?? extensionOf(row.file.type);
      const fixed = cleanName(wanted.slice(wanted.lastIndexOf("/") + 1), ext);
      // (Its folders made what SilverBullet takes too: what it refuses taken out, an empty one left out)
      const folder = (wanted.includes("/") ? wanted.slice(0, wanted.lastIndexOf("/")) : "")
        .split("/")
        .map((part) => part.replace(/[@#|<>$[\]\u0000-\u001f]/g, "").replace(/^[.^\s]+/, "").trim())
        .filter((part) => part && part !== "..")
        .join("/");
      return (
        <>
          {`Not taken by SilverBullet: ${problem}. `}
          <button
            type="button"
            class={`${BASE}-fix`}
            onClick={(event) => {
              event.preventDefault();
              batch(() => {
                row.wanted.value = row.typed.value = pathIn(folder, fixed);
              });
            }}
          >
            {`Use “${fixed}”`}
          </button>
        </>
      );
    }
    if (problem) return problem;
    if (taken)
      return (
        <>
          <span>{row.replace.value && path === wanted ? "A file of this name is in the space: replaced. " : `A file of this name is in the space: inserted as “${path}”. `}</span>
          <ChoiceRow
            label="A file of this name is in the space"
            options={[
              { value: "keep", text: "Keep both" },
              { value: "replace", text: "Replace it" },
            ]}
            value={row.replace.value ? "replace" : "keep"}
            chosen={(value) => void (row.replace.value = value === "replace")}
          />
        </>
      );
    if (path !== wanted) return `Another file of this batch has this name: inserted as “${path}”.`;
    return null;
  };

  /** A row as it is now: its file drawn, its title, what happens to it and its name, its name's field, where it is kept, its note, how it is inserted */
  const rowOf = (row: Row, index: number, path: string) => {
    const web = row.web.value;
    const wanted = row.wanted.value;
    const shownPath = row.existing ?? (web && row.url ? webNameOf(row.url) : path);
    const plain = !web && !row.existing;
    const problem = plain && !row.tooLarge && !!validateFilePath(wanted);
    const hasProblem = plain && (row.tooLarge || !!validateFilePath(wanted));
    const taken = plain && !hasProblem && existing.value.has(wanted.toLowerCase());
    const sample = row.sample.value;
    return (
      <div key={row.key} class={`${BASE}-row`} data-testid={`${BASE}-row`} data-swa-problem={hasProblem ? "" : undefined} data-swa-left-out={leftOut(row) ? "" : undefined}>
        <SampleBox key={sample.drawn} sample={sample} fill={(box, drawing) => host.drawSample(box, row.file, drawing.path, drawing.view, drawing.signal)}>
          {sample.kind === "picture" ? (
            <img class={`${BASE}-picture`} src={sample.src} alt="" />
          ) : sample.kind === "icon" ? (
            <span class={`${BASE}-link-icon`} dangerouslySetInnerHTML={{ __html: iconHtml(row.type.icon) }} />
          ) : sample.kind === "link" ? (
            <span class={`${BASE}-link`}>
              <span class={`${BASE}-link-icon`} dangerouslySetInnerHTML={{ __html: iconHtml(row.type.icon) }} />
              {sample.path}
            </span>
          ) : sample.kind === "held" ? (
            <div class={`${BASE}-held`}>
              {`A large ${row.type.name} file: drawn here on a click. It is inserted as chosen either way. `}
              <button
                type="button"
                onClick={(event) => {
                  event.preventDefault();
                  sampleAnew(row, true);
                }}
              >
                Show here
              </button>
            </div>
          ) : null}
        </SampleBox>
        <div class={`${BASE}-row-body`}>
          {/* Its title first (an embed's alt text, a link's text; its placeholder the file's name: left empty, nothing
              changes); under it what happens to it (Upload, Link, Already in your space), its name and ✎ for its name's field */}
          <div class={`${BASE}-row-head`}>
            <span class={`${BASE}-icon`} dangerouslySetInnerHTML={{ __html: iconHtml(row.type.icon) }} />
            <input
              ref={(field) => void (row.titleField = field)}
              class={`${BASE}-title`} data-testid={`${BASE}-title`}
              type="text"
              placeholder={row.offered}
              aria-label={`File ${index + 1}: its title`}
              onInput={(event) => void (row.title = event.currentTarget.value)}
            />
          </div>
          <div class={`${BASE}-row-what`}>
            <span class={`${BASE}-what`}>{row.existing ? "Already in your space" : web ? "Link" : "Upload"}</span>
            <span class={`${BASE}-what-dot`} aria-hidden="true">
              ·
            </span>
            <span class={`${BASE}-name`} data-testid={`${BASE}-name`} title={row.existing ?? (web ? (row.url ?? "") : shownPath)}>
              {shownPath.slice(shownPath.lastIndexOf("/") + 1)}
            </span>
            <button
              type="button"
              class={`${BASE}-edit`}
              data-testid={`${BASE}-edit`}
              title="Change its name in your space"
              aria-label={`File ${index + 1}: change its name in your space`}
              hidden={!plain}
              onClick={() => {
                row.editing.value = !row.editing.value;
                if (row.editing.value) afterDrawn(() => row.pathField?.focus());
              }}
            >
              ✎
            </button>
          </div>
          <input
            ref={(field) => void (row.pathField = field)}
            class={`${BASE}-path`}
            data-testid={`${BASE}-path`}
            type="text"
            spellcheck={false}
            aria-label={`File ${index + 1}: its name in the space`}
            aria-describedby={row.noteId}
            // (Its name's field where asked, or where its name needs a word: a problem, a name taken)
            hidden={!plain || (!row.editing.value && !hasProblem && !taken)}
            aria-invalid={row.existing ? undefined : problem}
            value={row.typed.value}
            onInput={(event) => {
              const typed = event.currentTarget.value;
              batch(() => {
                row.typed.value = typed;
                row.wanted.value = typed.trim();
              });
              clearTimeout(row.typing);
              row.typing = setTimeout(() => sampleAnew(row), 300);
            }}
          />
          {/* Where it is kept: in the space, or linked at its address on the web (an image of a web page alone) */}
          {row.url ? (
            <div class={`${BASE}-kept`} data-testid={`${BASE}-kept`}>
              <ChoiceRow
                label={`File ${index + 1}: kept`}
                options={[
                  { value: "web", text: "Link" },
                  { value: "space", text: "Save a copy", ...(row.tooLarge ? { disabled: `Too large for the space` } : {}) },
                ]}
                value={web ? "web" : "space"}
                chosen={(value) => {
                  row.web.value = value === "web";
                  sampleAnew(row);
                }}
              />
            </div>
          ) : null}
          <div class={`${BASE}-row-note`} data-testid={`${BASE}-row-note`} id={row.noteId} role="status" aria-live="polite">
            {noteOf(row, path)}
          </div>
          <ChoiceRow
            label={`File ${index + 1}: inserted as`}
            options={CHOICES.map((value) => ({ value, text: AS_NAMES[value], ...(value === "link" || row.type.can(value) ? {} : { disabled: "This file cannot be shown so" }) }))}
            value={row.as.value}
            hidden={!!host.nameOnly || leftOut(row)}
            chosen={(value) => {
              row.as.value = value as Exclude<InsertAs, "shown">;
              sampleAnew(row);
            }}
          />
        </div>
      </div>
    );
  };

  // (Offered in a popup under the field, over the rows: an address the link to add, words the space's files holding them)
  const isAddress = (typed: string) => /^https?:\/\/\S+$/i.test(typed);

  const body = () => {
    const now = paths();
    const all = rows.value;
    const counted = all.filter((row) => !leftOut(row));
    // The choice for all shown as the rows have it: theirs where all have the same, none where they differ
    const shared = counted.length && counted.every((row) => row.as.value === counted[0]!.as.value) ? counted[0]!.as.value : "";
    return (
      // (Its sources always over its rows: more files added to those a paste or a drop gave. For another plugin's upload
      // its rows compact, each file a small picture: nothing of how it shows in a page to see)
      <div class={BASE} data-swa-compact={host.nameOnly ? "" : undefined}>
        {/* One field: an address typed offers it as a link, words find files of the space (where the host lists them);
            Enter adds what it offers first. Browse… picks the device's files (a phone's picker offers its camera itself) */}
        <div class={`${BASE}-pickers`}>
          <AddField
            placeholder={host.spaceFiles ? "Paste a link or search your files…" : "Paste a link…"}
            value={added.value}
            // (Drawn again with it: the field's list, drawn by itself as it is typed, finds its text as it is)
            typed={(value) => void (added.value = value)}
            suggest={(typed) => {
              const trimmed = typed.trim();
              if (isAddress(trimmed)) return [trimmed];
              const words = trimmed.toLowerCase().split(/\s+/).filter(Boolean);
              if (!words.length || !spaced) return [];
              return spaced.filter((path) => words.every((word) => path.toLowerCase().includes(word)) && !rows.value.some((row) => row.existing === path)).slice(0, 6);
            }}
            label={(name) => (isAddress(name) ? "Add link" : name.slice(name.lastIndexOf("/") + 1))}
            detail={(name) => (isAddress(name) ? name : name.includes("/") ? name.slice(0, name.lastIndexOf("/")) : undefined)}
            take={(name) => {
              added.value = "";
              if (isAddress(name)) addRow({ file: new File([], webNameOf(name)), source: "link", url: name, remote: true });
              else addRow({ file: new File([], name.slice(name.lastIndexOf("/") + 1)), source: "space", existing: name });
            }}
            focused={(field) => {
              if (spaced || !host.spaceFiles) return;
              spaced = [];
              // (Listed late: what was typed meanwhile offered again, as a key typed would)
              void host
                .spaceFiles()
                .then((list) => {
                  spaced = list;
                  if (!finished && field.value.trim() && doc.activeElement === field) field.dispatchEvent(new Event("input"));
                })
                .catch(() => undefined);
            }}
            field={(field) => void (addField = field)}
          />
          <button
            type="button"
            onClick={(event) => {
              event.preventDefault();
              pickFiles(doc, (picked) => batch(() => picked.forEach((file) => addRow({ file, source: "upload" }))));
            }}
          >
            Browse…
          </button>
        </div>
        {/* For all of them: a choice that sets every row, one set by hand too (a type that cannot be shown so keeps its own) */}
        <div class={`${BASE}-all`} data-testid={`${BASE}-all`} hidden={!!host.nameOnly || counted.length < 2}>
          <span class={`${BASE}-all-label`}>All files</span>
          <ChoiceRow
            label="All files: inserted as"
            options={CHOICES.map((value) => ({ value, text: AS_NAMES[value] }))}
            value={shared}
            chosen={(value) => {
              const as = value as Exclude<InsertAs, "shown">;
              batch(() => {
                for (const row of rows.value) {
                  if (leftOut(row)) continue;
                  if (as !== "link" && !row.type.can(as)) continue;
                  row.as.value = as;
                  sampleAnew(row);
                }
              });
            }}
          />
        </div>
        <div class={`${BASE}-rows`}>{all.map((row, index) => rowOf(row, index, now[index] ?? row.wanted.value))}</div>
        <p class={`${BASE}-empty`} hidden={all.length > 0}>
          Drop files here, browse your device's, paste a link, or find a file in your space.
        </p>
      </div>
    );
  };

  const foot = () => {
    // (What Insert does, said: how many uploaded, linked, already in the space)
    const counts = { upload: 0, link: 0, space: 0 };
    for (const row of rows.value) if (!leftOut(row)) counts[row.existing ? "space" : row.web.value ? "link" : "upload"]++;
    const said = [counts.upload && `${counts.upload} to upload`, counts.link && `${counts.link} ${counts.link === 1 ? "link" : "links"}`, counts.space && `${counts.space} from your space`].filter(Boolean).join(" · ");
    const many = counts.upload + counts.link + counts.space;
    return (
      <>
        <div class="swa-dialog-note" data-testid="swa-dialog-note" role="status" aria-live="polite">
          {looking.value && rows.value.length ? "Looking for files of these names in the space…" : unknown.value ? "The space's files could not be listed: a file of a name taken is replaced." : said}
        </div>
        <button
          type="button"
          class="swa-dialog-cancel" data-testid="swa-dialog-cancel"
          onClick={(event) => {
            event.preventDefault();
            finish(false);
          }}
        >
          Cancel
        </button>
        <button
          type="button"
          class="swa-dialog-save" data-testid="swa-dialog-save"
          disabled={insertOff()}
          onClick={(event) => {
            event.preventDefault();
            finish(true);
          }}
        >
          {/* (A verb and a count: what pressing it does) */}
          {`${host.nameOnly ? "Add" : "Insert"}${many ? ` ${many} ${many === 1 ? "file" : "files"}` : ""}`}
        </button>
      </>
    );
  };

  /** Each row's drawing and its name's wait ended (the dialog closed) */
  const stopRows = () => {
    for (const row of rows.peek()) {
      row.drawing?.abort();
      clearTimeout(row.typing);
    }
  };

  const finish = (inserting: boolean) => {
    if (finished) return;
    if (inserting && insertOff()) return;
    finished = true;
    const now = paths();
    const chosen = inserting
      ? rows.value.flatMap((row, index): InsertChoice[] =>
          leftOut(row)
            ? []
            : [
                {
                  file: row.file,
                  path: row.existing ?? (row.web.value && row.url ? webNameOf(row.url) : now[index]!),
                  as: row.as.value,
                  configured: row.type.configured,
                  ...(row.web.value && row.url ? { url: row.url } : {}),
                  ...(row.existing ? { existing: true } : {}),
                  ...(!row.web.value && row.remote && row.url ? { fetch: row.url } : {}),
                  ...(row.title.trim() ? { title: row.title.trim() } : {}),
                },
              ],
        )
      : undefined;
    stopRows();
    dialog.close();
    done(chosen);
  };

  // (Its rows there before it opens, each file drawn as its box is: the focus given to the first's name as it opens)
  batch(() => files.forEach(addRow));
  const dialog = dialogs.open({
    title: files.length === 1 ? "Insert file" : "Insert files",
    subtitle: host.nameOnly ? "Its name in the space" : "Its name in the space, and how it is put in the page",
    className: "swa-insert-window",
    content: <Part part={body} />,
    footer: <Part part={foot} />,
    ...(host.opener ? { opener: host.opener } : {}),
    closed: () => {
      stopRows();
      if (!finished) {
        finished = true;
        done(undefined);
      }
    },
  });
  // (Drawn as it opens: the first row's title, its main field; none given: the field adding one)
  (rows.value[0]?.titleField ?? addField)?.focus();
  dialog.element.addEventListener("dragover", (event) => {
    if (!event.dataTransfer?.types.includes("Files")) return;
    event.preventDefault();
    dialog.element.classList.add(`${BASE}-over`);
  });
  dialog.element.addEventListener("dragleave", (event) => {
    if (!dialog.element.contains(event.relatedTarget as Node | null)) dialog.element.classList.remove(`${BASE}-over`);
  });
  dialog.element.addEventListener("drop", (event) => {
    dialog.element.classList.remove(`${BASE}-over`);
    const dropped = [...(event.dataTransfer?.files ?? [])];
    if (!dropped.length) return;
    event.preventDefault();
    event.stopPropagation();
    batch(() => dropped.forEach((file) => addRow({ file, source: "drop" })));
  });
  // Enter inserts, where the focus is on no button nor choice (a field's Enter: the dialog's)
  dialog.element.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.shiftKey || composing(event)) return;
    const target = event.target as HTMLElement;
    // (Ctrl+Enter from anywhere; Enter where no control takes it)
    if (!(event.ctrlKey || event.metaKey) && target.closest("button, [role=radio], textarea")) return;
    event.preventDefault();
    finish(true);
  });
  // The names taken in the space, asked once: each row's note told again then; nothing once it closed
  void host
    .existing()
    .then((found) => {
      if (!finished) existing.value = found;
    })
    .catch(() => {
      if (!finished) unknown.value = true;
    })
    .finally(() => {
      if (finished) return;
      batch(() => {
        looking.value = false;
        // (Drawn again under the names they have now: one of a name taken is `-1`)
        for (const row of rows.value) if (!leftOut(row)) sampleAnew(row);
      });
    });
}
