// A list of names offered under a field, kept by what is typed (any plugin's,
// its classes by the caller's base: `<base>-suggest`, `<base>-suggest-item`,
// each item's name in `data-<base>-name`): ↑ ↓ pick one, Enter or a click
// takes the one picked, Tab the one picked or, something typed, the first
// (nothing typed since it was offered, it leaves the field as anywhere); with
// `whenEmpty` every name is offered as the field is focused or emptied (what
// it holds then is no search: a value kept, selected), Esc closes the list
// alone (what the field is in stays). Nothing picked until an arrow picks one,
// so Enter takes what is typed. The caller places it (its CSS: under the field).
// The field is the list's combobox (WAI-ARIA's, its focus kept as the arrows
// pick): it says whether the list shows and which name is picked
// (`aria-expanded`, `aria-activedescendant`), the list and each name an id.
// What is offered is kept by `Suggesting`, following the field's events, and drawn by Preact (`SuggestList`) in a
// plugin's tree by `useSuggestions`, its component drawn again as it changes.
import { useLayoutEffect, useReducer, useRef } from "preact/hooks";
import { uniqueId } from "./ids.ts";

export type SuggestOptions = {
  /** The base of its classes (`swg`: `swg-suggest`) */
  readonly base: string;
  /** The names offered for what is typed */
  readonly suggest: (typed: string) => readonly string[];
  /** The name taken (picked, clicked, Tab) */
  readonly take: (name: string) => void;
  /** How a name shows in the list (none: as it is) */
  readonly label?: (name: string) => string;
  /** A second, quieter line under a name's label (a file's folder; none: the label alone) */
  readonly detail?: (name: string) => string | undefined;
  /** Offered with nothing typed too, and as the field is focused (none: only once something is typed) */
  readonly whenEmpty?: boolean;
};

/** The names offered under a field as it is typed in: what the list shows, told to its owner to draw (`drawn`) as it changes */
export class Suggesting {
  /** The list's id (`<base>-suggest-<count>`, unique in the window), its names' `<id>-<index>` */
  readonly id: string;
  private field: HTMLInputElement | undefined;
  /** The names offered, the one picked by the arrows (-1: none), whether the list is hidden */
  offered: readonly string[] = [];
  at = -1;
  hidden = true;
  // Whether what the field holds was typed since the list was offered (a search), not what it held as it was focused
  private typed = false;

  constructor(
    readonly options: SuggestOptions,
    private readonly drawnBy: () => void,
  ) {
    this.id = uniqueId(`${options.base}-suggest`);
  }

  /** Drawn by its owner, the field saying what shows */
  private drawn(): void {
    const field = this.field;
    if (field) {
      field.setAttribute("aria-expanded", String(!this.hidden));
      if (!this.hidden && this.at >= 0) field.setAttribute("aria-activedescendant", `${this.id}-${this.at}`);
      else field.removeAttribute("aria-activedescendant");
    }
    this.drawnBy();
  }

  /** Its listeners on the field (what is typed, the focus, the keys), until the function given back is called */
  follow(input: HTMLInputElement): () => void {
    const { options } = this;
    const listening = new AbortController();
    const on = { signal: listening.signal };
    this.field = input;
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("aria-controls", this.id);
    input.setAttribute("aria-expanded", String(!this.hidden));
    input.addEventListener("input", () => this.show(input.value), on);
    if (options.whenEmpty) input.addEventListener("focus", () => this.show(""), on);
    input.addEventListener("blur", () => this.hide(), on);
    input.addEventListener(
      "keydown",
      (e) => {
        // (Closed by Esc: ↓ offers again, as the field is typed in)
        if (options.whenEmpty && this.hidden && e.key === "ArrowDown") {
          e.preventDefault();
          this.show("");
          return;
        }
        if (this.hidden || !this.offered.length) return;
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          this.at = (this.at + (e.key === "ArrowDown" ? 1 : -1) + this.offered.length) % this.offered.length;
          this.drawn();
        } else if ((e.key === "Enter" && this.at >= 0) || (e.key === "Tab" && (this.at >= 0 || this.typed))) {
          e.preventDefault();
          e.stopPropagation();
          this.pick(Math.max(this.at, 0));
        } else if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          this.hide();
        }
      },
      on,
    );
    // (Shown at once where the field has the focus already as the list is made)
    if (options.whenEmpty && input.ownerDocument.activeElement === input) this.show("");
    return () => {
      listening.abort();
      if (this.field === input) this.field = undefined;
    };
  }

  private show(search: string): void {
    this.typed = search.trim() !== "";
    this.offered = this.options.whenEmpty || this.typed ? this.options.suggest(search) : [];
    this.at = -1;
    this.hidden = !this.offered.length;
    this.drawn();
  }

  private hide(): void {
    if (this.hidden) return;
    this.hidden = true;
    this.drawn();
  }

  /** The name at `i` taken, the list hidden */
  pick(i: number): void {
    const name = this.offered[i];
    if (name === undefined) return;
    this.hidden = true;
    this.offered = [];
    this.drawn();
    this.options.take(name);
  }
}

/**
 * The list of names a `Suggesting` offers, the one picked scrolled into it as the arrows pick it; `list` its element, where
 * its owner places it; `ariaLabel` what it is, for assistive technology (Silverware Assets' "Files to add")
 */
export function SuggestList({ state, list: given, ariaLabel }: { readonly state: Suggesting; readonly list?: { current: HTMLUListElement | null }; readonly ariaLabel?: string }) {
  const { base, label, detail: detailOf } = state.options;
  const own = useRef<HTMLUListElement>(null);
  const list = given ?? own;
  const at = state.at;
  useLayoutEffect(() => {
    if (at >= 0) list.current?.children[at]?.scrollIntoView?.({ block: "nearest" });
  }, [at]);
  return (
    // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: ARIA in HTML allows a ul the listbox role
    <ul ref={list} id={state.id} class={`${base}-suggest`} data-testid={`${base}-suggest`} role="listbox" aria-label={ariaLabel} hidden={state.hidden}>
      {state.offered.map((name, i) => {
        const detail = detailOf?.(name);
        const shownAs = label ? label(name) : name;
        return (
          // biome-ignore lint/a11y/useFocusableInteractive lint/a11y/useKeyWithClickEvents: picked by the keys of its field, the combobox whose active descendant it is
          <li
            key={`${i}:${name}`}
            id={`${state.id}-${i}`}
            class={`${base}-suggest-item`}
            data-testid={`${base}-suggest-item`}
            title={detail || undefined}
            // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: ARIA in HTML allows a li the option role
            role="option"
            aria-selected={i === at}
            {...{ [`data-${base}-name`]: name }}
            // A press keeps the field's focus (a click then takes the name); it is the list's, going no further: what holds the
            // field would take it as its own (a table's cell, its editor closed by the name taken, opened anew by the click)
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onClick={(e) => {
              e.stopPropagation();
              state.pick(i);
            }}
          >
            {/* (With a detail: the label and it, each a line of its own; else the label as the item's text) */}
            {detail ? (
              <>
                <span class={`${base}-suggest-name`}>{shownAs}</span>
                <span class={`${base}-suggest-detail`}>{detail}</span>
              </>
            ) : (
              shownAs
            )}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The names offered under the field `input` holds, for a component drawing `SuggestList` (drawn again as what is offered
 * changes): its listeners on the field from its first drawing to its end, before the component's own effects' (the
 * list's keys first). `options` read as they are at each event, but `base` and `whenEmpty`, read once
 */
export function useSuggestions(input: { readonly current: HTMLInputElement | null }, options: SuggestOptions): Suggesting {
  const [, bump] = useReducer((n: number) => n + 1, 0);
  const redraw = () => bump(0);
  const latest = useRef(options);
  latest.current = options;
  const made = useRef<Suggesting | null>(null);
  made.current ??= new Suggesting(
    {
      base: options.base,
      ...(options.whenEmpty ? { whenEmpty: true } : {}),
      suggest: (typed) => latest.current.suggest(typed),
      take: (name) => latest.current.take(name),
      label: (name) => (latest.current.label ? latest.current.label(name) : name),
      detail: (name) => latest.current.detail?.(name),
    },
    redraw,
  );
  useLayoutEffect(() => (input.current ? made.current!.follow(input.current) : undefined), []);
  return made.current;
}
