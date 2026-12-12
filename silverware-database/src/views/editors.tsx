// What the built-in views edit a value with, by its property's type: the
// browser's own controls for now (a date field, a list to pick from, a list of
// boxes for several), so they work with keys, a screen reader and a phone; one
// place to make them look otherwise later.
//
// Nothing is written that the user did not change: a value is written only
// where the field differs from what it showed as it opened (a value of
// another kind than its type's, a date the date field cannot hold, kept as it
// is by a click in and out). A value typed is read by its type (`parse`): one
// that does not read is said so and not written. An empty value takes the key
// off the item.
//
// Drawn by Preact (docs/archive/silverware-database-views-preact.md, *the kit*): `ValueEditor` is the editor, a component drawn
// by whoever edits (a table's cell as its own child while it edits, the peek's row, a view of the user's), telling once
// as the edit ends (`onDone`). What an editor opened on is read once, as it opens: what it
// writes is compared with it. A field's own text is the browser's (no value of Preact's on it, so a list drawn anew
// never puts back what was typed); a list of boxes ticks by its state.
import type { RefObject } from "preact";
import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { SuggestList, useSuggestions } from "../../../shared/suggest.tsx";
import { useFloatPanel } from "./float.ts";
import { readLink, writeLink } from "../domain/types/link.ts";
import { folderSearch, foundBy, pathOf } from "../domain/folders.ts";
import { linkedDocument, type Reference, readReferences, validateReferenceTarget, writeReference } from "../domain/types/reference.ts";
import { readFiles } from "../domain/types/files.ts";
import { FilesEditor } from "./fileseditor.tsx";
import { readMoment } from "../domain/types/moment.ts";
import type { PropertyType } from "../domain/types/type.ts";
import type { Database, Item, Property, Value } from "../model/database.ts";
import type { Result } from "../core/core.ts";
import type { ViewHost } from "../core/view.ts";
import { type HostTools, toolsFor } from "./hosttools.ts";
import { DOCUMENT } from "../domain/noun.ts";
import { VIEW_ICONS } from "./icons.tsx";
import { errorText } from "../../../shared/errors.ts";

/** What `ValueEditor` reads of its host (a view's, a group's, the peek's); files, pages and mentions from the kit's part of it */
export type EditingHost = Pick<ViewHost, "database" | "type" | "text" | "update" | "rename" | "notify">;

/** What an editor's parts read: the host's as they were as it opened, flat */
type EditorHost = Omit<HostTools, "undo"> & Pick<ViewHost, "type" | "text" | "update" | "rename" | "notify"> & { readonly database: Database };

// What a host carrying no kit's part gives (a host built by hand): no pages, no files
const NO_TOOLS: Omit<HostTools, "undo"> = { noun: DOCUMENT, documents: () => Promise.resolve([]), validateDocumentName: () => undefined, openByName: () => Promise.resolve(), current: (item) => Promise.resolve(item) };

/** The built-in property every item has: its name */
export const NAME = "name";

/** Options of a select or multi-select, as its params have them */
function optionsOf(property: Property): readonly string[] {
  const options = property.params.options;
  return Array.isArray(options) ? options.filter((one): one is string => typeof one === "string") : [];
}

/** What a value given by an editor is written as: an empty one taken off (the property empty) */
const written = (value: Value): Value | undefined => (value === null || value === "" || (Array.isArray(value) && !value.length) ? undefined : value);

// The browser's field of each kind of editor a type says (`PropertyType.editor`) its values are edited in
const FIELD_OF: Readonly<Record<string, string>> = { date: "date", time: "time", "datetime-local": "datetime-local" };

/**
 * A value as the browser's field of a date or a date and time takes it: a
 * date's its day (a time it keeps not shown), a date and time's its day and
 * time (a day alone at midnight, which is written only if the field is
 * changed); else as kept
 */
function fieldValue(field: string, kept: string): string {
  const moment = readMoment(kept);
  if (!moment) return kept;
  if (field === "date") return moment.day;
  return field === "datetime-local" ? `${moment.day}T${moment.time ?? "00:00"}` : kept;
}

/** The options offered for what is typed: all with nothing typed, else those starting with it first, then those holding it (ignoring case) */
function offered(options: readonly string[], typed: string): readonly string[] {
  const q = typed.trim().toLowerCase();
  if (!q) return options;
  return [...options.filter((one) => one.toLowerCase().startsWith(q)), ...options.filter((one) => !one.toLowerCase().startsWith(q) && one.toLowerCase().includes(q))];
}

/**
 * Whether a value has an editor: the name, or a property not read only nor a checkbox (its press is the view's own,
 * `toggle`), nor a formula's (calculated)
 */
export function hasEditor(host: Pick<ViewHost, "database" | "type">, item: Item, property: Property | string): boolean {
  const key = typeof property === "string" ? property : property.key;
  if (key === NAME) return true;
  const found = host.database.peek().properties.find((one) => one.key === key);
  return !!found && !found.readonly && host.type(found).editor !== "toggle";
}

/** How an edit ended: saved, `written` the item with the value as saved and `result` its write; put aside or unchanged, neither */
export type EditDone = { readonly written?: Item; readonly result?: Promise<Result> };

export type EditorProps = {
  readonly host: EditingHost;
  readonly item: Item;
  /** The property edited (`NAME`: the item renamed) */
  readonly property: Property | string;
  /** What its panel is laid over (the cell it edits): an element, or a ref read once it is drawn */
  readonly anchor: RefObject<Element | null> | Element;
  /** Told once, as the edit ends (its panel gone) */
  readonly onDone: (ended: EditDone) => void;
};

/** What an editor opened on, read as it opens */
type Opened = {
  readonly key: string;
  readonly property: Property | undefined;
  readonly type: PropertyType | undefined;
  /** The value as kept */
  readonly now: Value | undefined;
  /** The value as a text (a list joined) */
  readonly kept: string;
};

/** How an edit ends: once, either way */
type Ending = {
  readonly ended: () => boolean;
  /** Nothing written (put aside, unchanged, not read) */
  end(): void;
  /** The value written (none: taken off), shown with it at once */
  save(value: Value | undefined): void;
  /** A field's keys: Esc puts the edit aside */
  escape(event: KeyboardEvent): void;
};

function useEnding(host: EditorHost, item: Item, key: string, onDone: (ended: EditDone) => void): Ending {
  return useMemo(() => {
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      onDone({});
    };
    return {
      ended: () => ended,
      end,
      save(value) {
        if (ended) return;
        ended = true;
        // The item with the value written, to show until the view's data have it (a view holding its drawing while
        // another of its cells is edited shows it at once), and the write: refused, the view shows the data again
        const written = key === NAME ? { ...item, name: typeof value === "string" ? value : "" } : { ...item, values: withValue(item.values, key, value) };
        const result = key === NAME ? host.rename(item, typeof value === "string" ? value : "") : host.update(item, key, value);
        onDone({ written, result });
      },
      escape(event) {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        end();
      },
    };
  }, []);
}

/**
 * A value's editor, by its property's type: a field offering a person's names, a list to pick from, boxes for several,
 * the files' popup, the documents' search, a link's two fields, else a field of text (the browser's own field of a
 * date or a time where the type says). Uncontrolled: opened on `item` and `property` as given, its own until done.
 * Nothing drawn for a property with no editor (`hasEditor`), `onDone({})` told at once
 */
export function ValueEditor({ host: given, item, property: edited, anchor: at, onDone }: EditorProps) {
  const key = typeof edited === "string" ? edited : edited.key;
  // (Its host as it opened, flat: what its parts read)
  const [tools] = useState(() => toolsFor(given, "ValueEditor"));
  const [host] = useState<EditorHost>(() => ({ ...NO_TOOLS, ...tools, database: given.database.peek(), type: given.type, text: given.text, update: given.update, rename: given.rename, notify: given.notify }));
  // (A host built by hand, or a property with no editor: nothing opened, done at once)
  const [opened] = useState<Opened | undefined>(() => {
    if (!tools || !hasEditor(given, item, key)) return undefined;
    const property = host.database.properties.find((one) => one.key === key);
    const now = key === NAME ? item.name : item.values[key];
    const kept = now === undefined || now === null ? "" : Array.isArray(now) ? now.join(", ") : String(now);
    return { key, property, type: property ? host.type(property) : undefined, now, kept };
  });
  // (Told once: a late call of the caller's after the end is no second end; the caller's latest `onDone` told, one
  // closing over its state as it is now)
  const told = useRef(false);
  const latestDone = useRef(onDone);
  latestDone.current = onDone;
  const once = useMemo(
    () => (ended: EditDone) => {
      if (told.current) return;
      told.current = true;
      latestDone.current(ended);
    },
    [],
  );
  const ending = useEnding(host, item, key, once);
  // Its anchor: an element, or a ref's as it is drawn (else read once the caller is mounted, its ref set); no editor: done at once
  const anchorOf = () => (at instanceof Element ? at : at.current) as HTMLElement | null;
  const [anchor, setAnchor] = useState<HTMLElement | null>(anchorOf);
  useLayoutEffect(() => {
    if (!opened) return void once({});
    if (!anchor) setAnchor(anchorOf());
  }, []);
  if (!opened || !anchor) return null;
  const { property, type, now, kept } = opened;
  const props = { host, item, opened, ending, anchor };
  // One option, or a value typed besides them (a person's with Anyone): a field offering the options as they show
  if (type?.editor === "select" && property && type.takesTyped?.(property.params)) return <TypedEditor {...props} />;
  if (type?.editor === "select" && property) return <SelectEditor {...props} />;
  if (type?.editor === "multi-select" && property) return <ChoicesEditor {...props} />;
  // Files: a popup of its own writing its list as it is (a value the type does not take edited as text below, kept as it is)
  const files = type?.editor === "files" && property && (kept === "" || type.validate(now ?? null, property.params) === undefined) ? readFiles(now) : undefined;
  if (files && property) {
    const was = files.map((one) => one.written);
    return (
      <FilesEditor
        label={property.label}
        database={host.database.id}
        media={host.media}
        files={files}
        anchor={anchor}
        escape={ending.escape}
        // (The same files in the same order: nothing written; none left: the value taken off)
        done={(list) => (list.length === was.length && list.every((one, at) => one === was[at]) ? ending.end() : ending.save(list.length ? [...list] : undefined))}
        later={(then, list) => void host.update({ ...item, values: withValue(item.values, key, then.length ? [...then] : undefined) }, key, [...list])}
      />
    );
  }
  // References: picked from the space's documents; a value the type does not take, or in another form than a list of links
  // (a type of the user's), edited as text below, kept as it is
  const references = type?.editor === "documents" && property && (kept === "" || type.validate(now ?? null, property.params) === undefined) ? (kept === "" ? [] : readReferences(now)) : undefined;
  if (references && property) return <DocumentsEditor {...props} references={references} />;
  if (type?.editor === "link" && property) return <LinkEditor {...props} />;
  return <FieldEditor {...props} />;
}

type PartProps = { readonly host: EditorHost; readonly item: Item; readonly opened: Opened; readonly ending: Ending; readonly anchor: HTMLElement };

/** Why a value typed does not read, said to the user: nothing written */
function notRead(host: EditorHost, item: Item, property: Property, problem: string): void {
  host.notify(`${property.label} of ${item.name}: ${problem}: not written`);
}

/**
 * A field offering a select's options under it, all of them with nothing typed (a value cleared offers them again), as
 * kept (a person's ada, its @ only how it shows), a value typed besides them taken (a person's with Anyone); one taken
 * saved at once. The list offered is shared/suggest.tsx', floated under the field
 */
function TypedEditor({ host, item, opened, ending }: PartProps) {
  const { property, type, now, kept } = opened as Opened & { readonly property: Property; readonly type: PropertyType };
  const input = useRef<HTMLInputElement>(null);
  // (The field itself given, never read by its ref: Preact clears a ref before it removes its element, whose blur then
  // still saves what was typed, as the field taken out of the page did)
  const commit = (field: HTMLInputElement) => {
    // (Once: Enter saves, and the field left as it goes does not save or say anything again)
    if (ending.ended()) return;
    const typed = field.value;
    if (typed.trim() === kept.trim()) return ending.end();
    const parsed = type.parse(typed, property.params, now);
    if ("problem" in parsed) {
      notRead(host, item, property, parsed.problem);
      return ending.end();
    }
    ending.save(written(parsed.value));
  };
  const list = useRef<HTMLUListElement>(null);
  const offering = useSuggestions(input, {
    base: "swd",
    whenEmpty: true,
    suggest: (typed) => offered(optionsOf(property), typed),
    take: (name) => {
      const field = input.current;
      if (!field) return;
      field.value = name;
      commit(field);
    },
  });
  useFloatPanel(list, input, "under");
  useLayoutEffect(() => {
    const field = input.current!;
    field.value = kept;
    // Its keys after the list's (an option picked by the arrows taken by the list's Enter, not by the field's)
    const keys = (event: KeyboardEvent) => {
      if (event.key === "Enter" && !event.defaultPrevented) {
        event.preventDefault();
        commit(field);
      }
      ending.escape(event);
    };
    field.addEventListener("keydown", keys);
    field.focus();
    field.select();
    return () => field.removeEventListener("keydown", keys);
  }, []);
  return (
    <div class="swd-suggest-field">
      <input ref={input} class="swd-editor swd-editor-typed" data-testid="swd-editor-typed" type="text" autocomplete="off" aria-label={property.label} onBlur={(event) => commit(event.currentTarget)} />
      <SuggestList state={offering} list={list} />
    </div>
  );
}

/**
 * A list to pick from (a select) that acts as the mouse picks, not as arrow keys go through it (on Windows a closed
 * select changes with each arrow): picked by the keys, Enter takes it, leaving it takes it too; its list open at once
 */
function SelectEditor({ opened, ending }: PartProps) {
  const { property, kept } = opened as Opened & { readonly property: Property };
  const select = useRef<HTMLSelectElement>(null);
  const byKeys = useRef(false);
  const options = optionsOf(property);
  // (Its handlers read the list itself, never its ref: Preact clears a ref before it removes its element, which a blur may
  // then still reach)
  const take = (field: HTMLSelectElement) => {
    if (ending.ended()) return;
    if (field.value === kept) ending.end();
    else ending.save(written(field.value));
  };
  useLayoutEffect(() => {
    const field = select.current!;
    field.value = kept;
    field.focus();
    // Its list open at once (a press, a key on the value: the browser lets a page open it within one); where it cannot, the
    // field focused, its list a press or Alt+↓ away
    try {
      (field as HTMLSelectElement & { showPicker?: () => void }).showPicker?.();
    } catch {
      // (Not within a user's press or key, or not supported for a list: left closed)
    }
  }, []);
  return (
    <select
      ref={select}
      class="swd-editor" data-testid="swd-editor"
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          take(event.currentTarget);
        } else if (event.key.startsWith("Arrow") || event.key.length === 1 || ["Home", "End", "PageUp", "PageDown"].includes(event.key)) byKeys.current = true;
        ending.escape(event);
      }}
      onChange={(event) => {
        if (!byKeys.current) take(event.currentTarget);
      }}
      onBlur={(event) => {
        if (byKeys.current) take(event.currentTarget);
        setTimeout(ending.end);
      }}
    >
      <option value="" />
      {options.map((option) => (
        <option value={option}>{option}</option>
      ))}
      {/* A value kept that is none of the options (another kind of value too): shown as it is, so leaving it changes nothing */}
      {kept && !options.includes(kept) ? <option value={kept}>{kept}</option> : null}
    </select>
  );
}

/** A value drawn from what changes as an editor is used: read at once by its handlers, drawn as it is set */
function useDrawn<T>(initial: () => T): [T, { readonly current: T }, (next: T) => void] {
  const [value, setValue] = useState(initial);
  const latest = useRef(value);
  return [value, latest, (next: T) => setValue((latest.current = next))];
}

/**
 * A box per option, the values kept that are none of them too: saved as the panel is left (Enter, a press elsewhere).
 * A value typed besides the options, where the type takes one (a person's with Anyone): a field under the boxes, Enter
 * in it or Add beside it adding what it reads as (ticked, a box of its own where none is), the field empty again for another
 */
function ChoicesEditor({ opened, ending, anchor }: PartProps) {
  const { property, type, now } = opened as Opened & { readonly property: Property; readonly type: PropertyType };
  const was = useMemo(() => (Array.isArray(now) ? now.map(String) : now === undefined || now === null || now === "" ? [] : [String(now)]), []);
  const [options, optionsNow, setOptions] = useDrawn(() => [...optionsOf(property), ...was.filter((one) => !optionsOf(property).includes(one))]);
  const [ticked, tickedNow, setTicked] = useDrawn<ReadonlySet<string>>(() => new Set(was));
  const [typed, setTyped] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const adder = useRef<HTMLInputElement>(null);
  const takesTyped = !!type.takesTyped?.(property.params);
  useFloatPanel(panel, { current: anchor }, "over");
  const add = (): string | undefined => {
    const field = adder.current;
    if (!field || field.value.trim() === "") return undefined;
    const parsed = type.parse(field.value, property.params);
    if ("problem" in parsed) return parsed.problem;
    const adding = Array.isArray(parsed.value) ? parsed.value.map(String) : parsed.value === null ? [] : [String(parsed.value)];
    setOptions([...optionsNow.current, ...adding.filter((one, at) => !optionsNow.current.includes(one) && adding.indexOf(one) === at)]);
    setTicked(new Set([...tickedNow.current, ...adding]));
    field.value = "";
    setTyped(false);
    return undefined;
  };
  // (Added as Enter does, the problem said in the field; the focus left in it, for another)
  const addTyped = () => {
    const problem = add();
    if (problem) {
      adder.current!.setCustomValidity(problem);
      adder.current!.reportValidity();
    }
  };
  const commit = () => {
    if (ending.ended()) return;
    // (What is typed and not added yet, added: the panel left with it in the field)
    add();
    const now = tickedNow.current;
    // The same values: nothing written, whatever their order; else those kept in their order, the new ones after
    const had = new Set(was);
    if (now.size === had.size && [...had].every((one) => now.has(one))) return ending.end();
    ending.save(written([...was.filter((one) => now.has(one)), ...optionsNow.current.filter((one) => now.has(one) && !was.includes(one))]));
  };
  useLayoutEffect(() => {
    (panel.current!.querySelector<HTMLElement>("input") ?? panel.current!).focus({ preventScroll: true });
    // (Whole in view: in a box that scrolls, the peek's properties, it may open past its edge)
    panel.current!.scrollIntoView?.({ block: "nearest" });
  }, []);
  return (
    <div
      ref={panel}
      class="swd-editor swd-editor-choices" data-testid="swd-editor-choices"
      tabIndex={-1}
      role="group"
      aria-label={property.label}
      onFocusOut={(event) => {
        if (!ending.ended() && !event.currentTarget.contains(event.relatedTarget as Node | null)) commit();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          commit();
        }
        ending.escape(event);
      }}
    >
      {/* (Keyed by place: boxes are only added after them) */}
      {options.map((option, at) => (
        <label key={at} class="swd-editor-choice" data-testid="swd-editor-choice">
          <input
            type="checkbox"
            value={option}
            checked={ticked.has(option)}
            onChange={(event) => {
              const next = new Set(tickedNow.current);
              if (event.currentTarget.checked) next.add(option);
              else next.delete(option);
              setTicked(next);
            }}
          />
          {option}
        </label>
      ))}
      {takesTyped ? (
        <div class="swd-editor-add-row">
          <input
            ref={adder}
            class="swd-editor-add"
            type="text"
            placeholder="Add…"
            aria-label={`Add to ${property.label}`}
            onInput={(event) => {
              event.currentTarget.setCustomValidity("");
              setTyped(event.currentTarget.value.trim() !== "");
            }}
            onKeyDown={(event) => {
              // (Enter with nothing typed saves, as anywhere in the panel)
              if (event.key !== "Enter" || event.currentTarget.value.trim() === "") return;
              event.preventDefault();
              event.stopPropagation();
              addTyped();
            }}
          />
          <button
            type="button"
            class="swd-editor-add-button"
            title="Add what is typed (Enter)"
            disabled={!typed}
            // (A press keeps the field's focus: the panel is not left, nothing saved by it)
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => {
              event.preventDefault();
              addTyped();
              adder.current!.focus({ preventScroll: true });
            }}
          >
            Add
          </button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * A link's editor: its address and its text (none: the address shown) in two
 * fields, written together as the link the type keeps (domain/types/link.ts)
 * once Enter is pressed or the editor is left; Esc puts it aside. What the
 * type makes of it is its `parse`'s, as for any field.
 */
function LinkEditor({ host, item, opened, ending, anchor }: PartProps) {
  const { property, type, now, kept } = opened as Opened & { readonly property: Property; readonly type: PropertyType };
  const panel = useRef<HTMLDivElement>(null);
  const address = useRef<HTMLInputElement>(null);
  const text = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string>();
  const link = kept ? readLink(kept) : undefined;
  const [urlWas, textWas] = [link?.url ?? kept, link?.text ?? ""];
  useFloatPanel(panel, { current: anchor }, "over");
  // (Read by the type as typed: an address it takes, `www.` an https one; one it does not, said so, nothing written)
  const take = (typed: string, leaving: boolean): string | undefined => {
    if (typed === "") return void ending.save(undefined);
    const parsed = type.parse(typed, property.params, now);
    if ("problem" in parsed) {
      // (Left: not written, said so; Enter: kept open on what was typed, why said there)
      if (!leaving) return parsed.problem;
      notRead(host, item, property, parsed.problem);
      return void ending.end();
    }
    ending.save(written(parsed.value));
    return undefined;
  };
  // (Its fields found in the panel given, never by their refs: Preact clears a ref before it removes its element, whose
  // focus leaving then still saves what was typed)
  const commit = (leaving: boolean, panel: Element) => {
    if (ending.ended()) return;
    const [address, text] = [panel.querySelector<HTMLInputElement>(".swd-link-address")!, panel.querySelector<HTMLInputElement>(".swd-link-text")!];
    const [url, shown] = [address.value, text.value];
    // Neither field changed: nothing written (a link kept as it was, its form as written)
    if (url === urlWas && shown === textWas) return ending.end();
    // (No address: the link taken off, whatever its text)
    const refused = take(url.trim() ? writeLink(url, shown) : "", leaving);
    if (refused === undefined) return;
    address.setCustomValidity(refused);
    address.reportValidity();
    setProblem(refused);
  };
  useLayoutEffect(() => {
    address.current!.value = urlWas;
    text.current!.value = textWas;
    address.current!.focus();
    address.current!.select();
  }, []);
  const keys = (event: KeyboardEvent) => {
    if (event.key === "Enter") {
      event.preventDefault();
      commit(false, (event.currentTarget as Element).parentElement!);
    }
    ending.escape(event);
  };
  return (
    <div
      ref={panel}
      class="swd-editor swd-editor-choices swd-editor-link" data-testid="swd-editor-link"
      role="group"
      aria-label="Link"
      onFocusOut={(event) => {
        if (!ending.ended() && !event.currentTarget.contains(event.relatedTarget as Node | null)) commit(true, event.currentTarget);
      }}
    >
      <input ref={address} class="swd-editor swd-link-address" data-testid="swd-link-address" type="text" placeholder="https://…" aria-label="Address" title={problem} onInput={() => address.current!.setCustomValidity("")} onKeyDown={keys} />
      <input ref={text} class="swd-editor swd-link-text" data-testid="swd-link-text" type="text" placeholder="Text shown (the address where none)" aria-label="Text shown" onInput={() => address.current!.setCustomValidity("")} onKeyDown={keys} />
    </div>
  );
}

/**
 * A field of text, read by the type as typed; the browser's own field of a date, a time, both, where the type says its
 * values are edited in one and the value kept reads as the type (else a field of text, the value kept as it is)
 */
function FieldEditor({ host, item, opened, ending }: PartProps) {
  const { key, property, type, now, kept } = opened;
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string>();
  const field = type?.editor ? FIELD_OF[type.editor] : undefined;
  const reads = kept === "" || (!!property && !!type && type.validate(kept, property.params) === undefined);
  const kind = field && reads ? field : "text";
  const shown = kind === "text" ? (key === NAME || !property || typeof now !== "number" ? kept : host.text(item, key)) : fieldValue(kind, kept);
  // A date or a time picked in the browser's own picker is written at once, as a select's option picked is: a change no key
  // came before (one typed, a part at a time, is written by Enter or as the field is left, never half typed)
  const byKeys = useRef(false);
  // (The field itself given, never read by its ref: Preact clears a ref before it removes its element, whose blur then
  // still saves what was typed, as the field taken out of the page did)
  const commit = (leaving: boolean, one: HTMLInputElement) => {
    if (ending.ended()) return;
    // A date or a time the field cannot read (one left half typed, a day no month has): the browser says empty, which is no clearing
    if (one.validity?.badInput) {
      host.notify(`${property?.label ?? "The value"} of ${item.name}: not read as ${type?.label.toLowerCase() ?? "its type"}: not written`);
      return ending.end();
    }
    // Nothing typed: nothing written (a value of another kind kept as it is)
    if (one.value === shown) return ending.end();
    if (key === NAME || !type || !property) return ending.save(one.value);
    const parsed = type.parse(one.value, property.params, now);
    if ("problem" in parsed) {
      if (leaving) {
        // (The field left: not written, said so, rather than kept open under the user's next press)
        notRead(host, item, property, parsed.problem);
        return ending.end();
      }
      one.setCustomValidity(parsed.problem);
      one.reportValidity();
      setProblem(parsed.problem);
      return;
    }
    ending.save(written(parsed.value));
  };
  useLayoutEffect(() => {
    input.current!.value = shown;
    input.current!.focus();
    input.current!.select();
  }, []);
  return (
    <input
      ref={input}
      class="swd-editor" data-testid="swd-editor"
      // (Preact's types know an input's attributes by its type, one at a time: these are a text's, a date's or a time's)
      type={kind as "text"}
      title={problem}
      onInput={() => input.current!.setCustomValidity("")}
      onBlur={(event) => commit(true, event.currentTarget)}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          commit(false, event.currentTarget);
        } else if (event.key !== "Tab" && event.key !== "Escape") byKeys.current = true;
        ending.escape(event);
      }}
      onChange={kind === "text" ? undefined : (event) => byKeys.current || commit(false, event.currentTarget)}
    />
  );
}

/** A checkbox's value turned (a click on it): written at once, as Notion's; unticked is false (a checkbox has no empty value) */
export function toggle(host: Pick<ViewHost, "update">, item: Item, key: string): Promise<Result> {
  return host.update(item, key, item.values[key] !== true);
}

// The documents a search shows at most: more are found by typing more of a name
const SHOWN_DOCUMENTS = 50;

/** What a references' editor lists: the documents picked, those a search found, a name typed that is new; what it says */
type Listed = { readonly rows: readonly { readonly name: string; readonly isNew: boolean }[]; readonly note: string };

/**
 * References' editor: the documents picked, in their order, then the space's
 * documents a search finds (its words each in a document's name, ignoring
 * case; what it has up to a folder separator the folder they are in), a box
 * each; a name typed that no document has offered too, where a document can
 * have it (a link to a document to make), else why not. Enter in the search
 * ticks the first found and empties it, Enter without one saves, as leaving
 * the editor does; Esc puts it aside. Until the documents are listed nothing
 * typed is offered as new, nor ticked by Enter. Each document its name, its
 * folder under it; where documents are in folders, its folder icon searches
 * in it and its folder pressed beside it (a new one made there). What it lists
 * is drawn anew as the search changes, each document's row kept where it is
 * listed still; a box unticked stays where it is until then.
 */
function DocumentsEditor({ host, item, opened, ending, anchor, references }: PartProps & { readonly references: readonly Reference[] }) {
  const { property, type, now } = opened as Opened & { readonly property: Property; readonly type: PropertyType };
  const { noun, folderSeparator: separator } = host;
  const label = property.label;
  const panel = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  // What the search has typed (its field's text the browser's, told as it changes)
  const query = useRef("");
  const [, pickedNow, setPicked] = useDrawn<readonly string[]>(() => references.map((one) => one.target));
  // The space's documents as they come (none yet: undefined), or why they could not be listed
  const documents = useRef<{ known?: readonly string[]; failed?: string }>({});
  const [documentsOf] = useState(() => host.documents());
  useFloatPanel(panel, { current: anchor }, "over");
  // What a search offers: the documents it finds, then the name typed where it is new and a document can have it; else why not
  const offeredNow = (): { readonly found: readonly string[]; readonly fresh?: string; readonly problem?: string } => {
    const { known } = documents.current;
    if (!known) return { found: [] };
    const typed = query.current;
    const read = folderSearch(typed, separator);
    const picked = pickedNow.current;
    const found = known.filter((name) => !picked.includes(name) && foundBy(name, read)).slice(0, SHOWN_DOCUMENTS);
    const trimmed = typed.trim();
    // (A folder typed, `Projects/`, is no name yet: its documents found, a name still to type after it)
    if (!trimmed || (separator && trimmed.endsWith(separator)) || known.includes(trimmed) || picked.includes(trimmed)) return { found };
    const problem = validateReferenceTarget(trimmed) ?? host.validateDocumentName(trimmed);
    return problem ? { found, problem } : { found, fresh: trimmed };
  };
  const listedNow = (): Listed => {
    const { found, fresh, problem } = offeredNow();
    const { known, failed } = documents.current;
    return {
      rows: [...pickedNow.current.map((name) => ({ name, isNew: false })), ...found.map((name) => ({ name, isNew: false })), ...(fresh ? [{ name: fresh, isNew: true }] : [])],
      note: failed ?? (!known ? `Listing the ${noun.many}…` : (problem ?? "")),
    };
  };
  // What it lists: taken anew as the search changes or the documents come (`relist`), not as a box is ticked
  const [listed, setListed] = useState<Listed>(listedNow);
  // Whether the focus is in its list (told by its focus events): a box gone as it is listed anew leaves it to the search
  const inList = useRef(false);
  const focusedInList = useRef(false);
  const relist = () => {
    focusedInList.current = inList.current;
    setListed(listedNow());
  };
  useLayoutEffect(() => {
    if (!focusedInList.current) return;
    focusedInList.current = false;
    const list = panel.current?.querySelector(".swd-editor-list");
    if (!list?.contains(panel.current!.ownerDocument.activeElement)) search.current?.focus({ preventScroll: true });
  }, [listed]);
  const finish = () => {
    if (ending.ended()) return;
    // (The same documents in the same order: nothing written; a reference kept keeps how it was written, its text too)
    const picked = pickedNow.current;
    const targets = references.map((one) => one.target);
    if (picked.length === targets.length && picked.every((one, at) => one === targets[at])) return ending.end();
    // (Read by the type, as any editor's text: the links picked, each kept one as written, the new ones links)
    const asKept = new Map(references.map((one) => [one.target, one.written]));
    const parsed = type.parse(picked.map((one) => asKept.get(one) ?? writeReference(one)).join(", "), property.params, now);
    if ("problem" in parsed) {
      notRead(host, item, property, parsed.problem);
      return ending.end();
    }
    ending.save(written(parsed.value));
  };
  useLayoutEffect(() => {
    search.current!.focus({ preventScroll: true });
    panel.current!.scrollIntoView?.({ block: "nearest" });
    // (The space's documents as they come: what was typed meanwhile searched among them; not listed, said, the names typed still taken)
    void documentsOf.then(
      (names) => {
        documents.current = { known: names };
        if (!ending.ended()) relist();
      },
      (error: unknown) => {
        documents.current = { known: [], failed: `The ${noun.many} could not be listed: ${errorText(error)}` };
        if (!ending.ended()) relist();
      },
    );
  }, []);
  // A button putting a folder in the search in place of what was typed (`Projects/`): the documents in it found, a name typed
  // after it a new one there. Pressed, it takes no focus (the search keeps it: the editor is not left); a pointer's way, the
  // keys type the path
  const searchIn = (folder: string, props: { readonly class: string; readonly html?: string; readonly text?: string }) => (
    <button
      type="button"
      class={props.class}
      data-testid={props.class}
      title={`Find in ${folder}${separator} (a new ${noun.one} there: type its name after it)`}
      aria-label={`Find in ${folder}${separator}`}
      tabIndex={-1}
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => {
        event.preventDefault();
        const field = search.current!;
        query.current = `${folder}${separator}`;
        field.value = query.current;
        field.focus({ preventScroll: true });
        field.setSelectionRange(field.value.length, field.value.length);
        relist();
      }}
      dangerouslySetInnerHTML={props.html === undefined ? undefined : { __html: props.html }}
    >
      {props.text}
    </button>
  );
  // A document's row: its box and its name (the label ticking it), its folder icon after it, its folder under it
  const row = ({ name, isNew }: Listed["rows"][number], at: number, rows: Listed["rows"]) => {
    // (A link to a heading of a document, `People/Ada#Bio`: the folder its document's, the heading shown with its name)
    const document = linkedDocument(name);
    const { folder } = pathOf(document, separator);
    const leaf = folder === undefined ? name : name.slice(folder.length + separator!.length);
    return (
      <div key={`${isNew ? "new" : "listed"}\u0000${name}\u0000${rows.slice(0, at).filter((one) => one.name === name).length}`} class={`swd-editor-choice${isNew ? " swd-editor-new" : ""}`} data-testid="swd-editor-choice" title={name}>
        <label class="swd-editor-pick">
          <input
            type="checkbox"
            value={name}
            aria-label={isNew ? `New: ${name}` : name}
            checked={pickedNow.current.includes(name)}
            onChange={(event) => {
              const picked = pickedNow.current;
              if (event.currentTarget.checked && !picked.includes(name)) setPicked([...picked, name]);
              if (!event.currentTarget.checked && picked.includes(name)) setPicked(picked.filter((one) => one !== name));
            }}
          />
          <span class="swd-editor-document-name" data-testid="swd-editor-document-name">{`${isNew ? "New: " : ""}${leaf}`}</span>
        </label>
        {isNew || !separator ? null : searchIn(document, { class: "swd-editor-document-into", html: VIEW_ICONS.folder })}
        {folder === undefined ? null : isNew ? <span class="swd-editor-document-folder" data-testid="swd-editor-document-folder">{folder}</span> : searchIn(folder, { class: "swd-editor-document-folder", text: folder })}
      </div>
    );
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: its keys those of the fields and buttons in it, caught as they bubble
    <div
      ref={panel}
      class="swd-editor swd-editor-choices swd-editor-documents" data-testid="swd-editor-documents"
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target !== search.current) {
          event.preventDefault();
          finish();
        }
        ending.escape(event);
      }}
      onFocusOut={(event) => {
        if (!ending.ended() && !event.currentTarget.contains(event.relatedTarget as Node | null)) finish();
      }}
    >
      <input
        ref={search}
        class="swd-editor-search" data-testid="swd-editor-search"
        type="text"
        placeholder={`Find a ${noun.one}…`}
        aria-label={`Find a ${noun.one} for ${label}`}
        onInput={(event) => {
          query.current = event.currentTarget.value;
          relist();
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          if (!event.currentTarget.value.trim()) return finish();
          const { found, fresh } = offeredNow();
          const first = found[0] ?? fresh;
          if (!first) return;
          setPicked([...pickedNow.current, first]);
          event.currentTarget.value = "";
          query.current = "";
          relist();
        }}
      />
      <div class="swd-editor-list" role="group" aria-label={label} onFocusIn={() => void (inList.current = true)} onFocusOut={() => void (inList.current = false)}>
        {listed.rows.map(row)}
      </div>
      <div class="swd-editor-note" role="status" hidden={listed.note === ""}>
        {listed.note}
      </div>
    </div>
  );
}

/** An item's values with one written (none: taken off, as a value cleared is) */
function withValue(values: Item["values"], key: string, value: Value | undefined): Item["values"] {
  if (value !== undefined) return { ...values, [key]: value };
  const { [key]: _gone, ...rest } = values;
  return rest;
}
