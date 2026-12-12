// Fields for tags: one tag typed (`TagField`, a rename's new name), a search
// of pages (`TagSearchField`) and tags as chips (`ChipsField`: × takes one
// off, Enter or a comma adds what is typed, Backspace in an empty field takes
// the last off). Each offers the tags of the space that start with, or hold,
// what is typed (↑ ↓ to pick, Enter or a click to take it, Tab the one picked
// or the first, Esc to close the list: the dialog stays). Drawn by Preact,
// their text their owner's state (`Chips` for the chips), the names offered
// shared/suggest.tsx' (`useSuggestions`, whose keys go first: a field's own
// keys are listened to after them, so Enter on a name picked takes it).
import { type Signal, signal } from "@preact/signals";
import { type ComponentChildren } from "preact";
import { afterDrawn } from "../../../shared/afterdrawn.ts";
import { useLayoutEffect, useRef } from "preact/hooks";
import { SuggestList, useSuggestions } from "../../../shared/suggest.tsx";
import { ICONS } from "./icons.ts";
import { hashtagOf } from "../../../shared/markdown/inline.ts";
import { cleanName, validateName } from "../../../shared/pages/tags/names.ts";
import { tagAtCaret } from "../tags/query.ts";

// At most this many offered
const OFFERED = 8;

/** The names offered for what is typed: those starting with it first, then those holding it (ignoring case), `except` left out */
export function suggestions(names: readonly string[], typed: string, except: ReadonlySet<string> = new Set()): string[] {
  const q = cleanName(typed).toLowerCase();
  if (!q) return [];
  const pool = names.filter((name) => !except.has(name));
  const starts = pool.filter((name) => name.toLowerCase().startsWith(q));
  const holds = pool.filter((name) => !name.toLowerCase().startsWith(q) && name.toLowerCase().includes(q));
  return [...starts.sort(), ...holds.sort()].slice(0, OFFERED);
}

type Suggest = (typed: string) => readonly string[];

type Listeners = { readonly keydown?: (e: KeyboardEvent, input: HTMLInputElement) => void; readonly blur?: (input: HTMLInputElement) => void };

/**
 * A field's own listeners, after those of the names offered (a hook called after `useSuggestions`: its effect runs
 * after theirs), the latest given read at each event
 */
function useFieldKeys(input: { readonly current: HTMLInputElement | null }, listeners: Listeners): void {
  const latest = useRef(listeners);
  latest.current = listeners;
  useLayoutEffect(() => {
    const field = input.current;
    if (!field) return;
    const listening = new AbortController();
    field.addEventListener("keydown", (e) => latest.current.keydown?.(e, field), { signal: listening.signal });
    field.addEventListener("blur", () => latest.current.blur?.(field), { signal: listening.signal });
    return () => listening.abort();
  }, []);
}

type TagFieldProps = {
  // The text of the field (its owner's, given back as it is typed: `changed`)
  readonly value: string;
  readonly placeholder?: string;
  readonly suggest: Suggest;
  readonly changed: (value: string) => void;
  // A class of its own beside `swg-field`, and its name for a reader
  readonly class?: string;
  /** Its test id where it is a kind of its own (the tag's name), `swg-field` else */
  readonly testId?: string;
  readonly label?: string;
  // Its keys after the names offered had theirs
  readonly keydown?: (e: KeyboardEvent, input: HTMLInputElement) => void;
  // Its field, as drawn (what its caller focuses)
  readonly fieldRef?: (element: HTMLInputElement | null) => void;
};

/** One tag typed, the space's offered; the one taken its text */
export function TagField({ value, placeholder, suggest, changed, class: className, testId, label, keydown, fieldRef }: TagFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  const offered = useSuggestions(input, { base: "swg", suggest, take: (name) => changed(name), label: hashtagOf });
  useFieldKeys(input, { keydown });
  return (
    <div class="swg-field-wrap">
      <input
        ref={(element) => {
          input.current = element;
          fieldRef?.(element);
        }}
        class={className ? `swg-field ${className}` : "swg-field"} data-testid={testId ?? "swg-field"} type="text" placeholder={placeholder} aria-label={label} spellcheck={false} autocomplete="off" value={value} onInput={(e) => changed(e.currentTarget.value)} />
      <SuggestList state={offered} />
    </div>
  );
}

/** A search of pages (tags/query.ts): the `#tag` typed at the caret offered the space's tags, the one taken written in its place */
export function TagSearchField({ value, placeholder, names, changed }: { readonly value: string; readonly placeholder: string; readonly names: readonly string[]; readonly changed: (value: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const caret = () => input.current?.selectionStart ?? input.current?.value.length ?? 0;
  const offered = useSuggestions(input, {
    base: "swg",
    label: hashtagOf,
    suggest: (typed) => {
      const at = tagAtCaret(typed, caret());
      return at?.typed.trim() ? suggestions(names, at.typed) : [];
    },
    take: (name) => {
      const field = input.current;
      if (!field) return;
      const at = tagAtCaret(field.value, caret());
      if (!at) return;
      const written = `${at.not ? "-" : ""}${hashtagOf(name)} `;
      const text = field.value.slice(0, at.from) + written + field.value.slice(at.to).replace(/^ /, "");
      const end = at.from + written.length;
      // (The caret after the name written, once its owner has drawn the text)
      changed(text);
      afterDrawn(() => {
        if (field.value === text) field.setSelectionRange(end, end);
      });
    },
  });
  return (
    <div class="swg-field-wrap">
      <input ref={input} class="swg-field swg-search" data-testid="swg-search" type="search" placeholder={placeholder} aria-label={placeholder} spellcheck={false} autocomplete="off" data-swg-focus="" value={value} onInput={(e) => changed(e.currentTarget.value)} />
      <SuggestList state={offered} />
    </div>
  );
}

/** Tags chosen as chips and what is typed beside them, a field's state its owner keeps (signals); `changed` told as the chips change */
export class Chips {
  private readonly chips: Signal<readonly string[]>;
  // What is typed, not a chip yet
  readonly typed = signal("");
  // Why what was typed cannot be a tag (none: it can)
  readonly problem = signal<string | undefined>(undefined);

  constructor(
    values: readonly string[],
    private readonly changed: () => void,
  ) {
    this.chips = signal([...values]);
  }

  /** The tags chosen as chips (read by what draws them) */
  get values(): readonly string[] {
    return this.chips.value;
  }

  /** What is typed made a chip; false where it cannot be a tag (said on the field) */
  add(typed: string): boolean {
    const name = cleanName(typed);
    if (!name) return true;
    const problem = validateName(name);
    this.problem.value = problem;
    if (problem) {
      this.changed();
      return false;
    }
    if (!this.chips.peek().includes(name)) this.chips.value = [...this.chips.peek(), name];
    this.typed.value = "";
    this.changed();
    return true;
  }

  remove(i: number): void {
    this.chips.value = this.chips.peek().filter((_, at) => at !== i);
    this.changed();
  }

  /** The tags chosen, what is still typed added first where it is a name */
  all(): string[] {
    if (this.typed.peek().trim()) this.add(this.typed.peek());
    return [...this.chips.peek()];
  }

  /** The tags chosen as chips, what is typed left as it is */
  chosen(): string[] {
    return [...this.chips.value];
  }
}

/** Tags as chips, the space's offered as one is typed */
export function ChipsField({ chips, placeholder, suggest, kind }: { readonly chips: Chips; readonly placeholder?: string; readonly suggest: Suggest; readonly kind?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const offered = useSuggestions(input, { base: "swg", suggest: (typed) => suggest(typed).filter((name) => !chips.chosen().includes(name)), take: (name) => chips.add(name), label: hashtagOf });
  useFieldKeys(input, {
    keydown: (e, field) => {
      if (e.key === "Enter" || e.key === ",") {
        if (!field.value.trim()) return;
        e.preventDefault();
        // (Enter in a dialog would go on to its own button)
        e.stopPropagation();
        chips.add(field.value);
      } else if (e.key === "Backspace" && !field.value && chips.chosen().length) chips.remove(chips.chosen().length - 1);
    },
    blur: (field) => {
      if (field.value.trim()) chips.add(field.value);
    },
  });
  const list: ComponentChildren = chips.values.map((name, i) => (
    <span key={name} class="swg-chip" data-testid="swg-chip" data-swg-chip={name}>
      <span class="swg-chip-name">{hashtagOf(name)}</span>
      <button
        class="swg-chip-remove" data-testid="swg-chip-remove"
        type="button"
        title={`Remove ${hashtagOf(name)}`}
        aria-label={`Remove ${hashtagOf(name)}`}
        dangerouslySetInnerHTML={{ __html: ICONS.close }}
        onClick={(e) => {
          e.preventDefault();
          chips.remove(i);
          input.current?.focus();
        }}
      />
    </span>
  ));
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a press beside its chips focuses its field, which Tab reaches
    <div
      class="swg-chips" data-testid="swg-chips"
      data-swg-kind={kind}
      onMouseDown={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        input.current?.focus();
      }}
    >
      <span class="swg-chips-list">{list}</span>
      <span class="swg-field-wrap swg-chips-field">
        <input
          ref={input}
          class="swg-chips-input"
          type="text"
          placeholder={placeholder}
          spellcheck={false}
          autocomplete="off"
          aria-invalid={chips.problem.value ? "true" : undefined}
          title={chips.problem.value}
          value={chips.typed.value}
          onInput={(e) => (chips.typed.value = e.currentTarget.value)}
        />
        <SuggestList state={offered} />
      </span>
    </div>
  );
}
