// A formula's field, for any plugin's dialog (Silverware Table's conditional formatting and views, Silverware
// Database's formula property): the names offered as a name is typed (functions, the table's columns, a database's
// properties), the syntax of the function the caret is in with its argument marked, why the formula does not read.
// It knows nothing of formulas: the caller gives it its helpers (`complete`, `help`, `validate`). Its classes under
// the caller's base, its CSS the template shared/formulafield.css. What it shows as it is typed in is kept by
// `FormulaTyping`, following the field's events, and drawn by Preact (`FormulaFieldView`): in a plugin's tree by
// `FormulaField`, drawn again as it changes, the field's text the browser's.
import { useLayoutEffect, useReducer, useRef } from "preact/hooks";
import { uniqueId } from "./ids.ts";
import { page } from "silverware-core";

/** A choice offered while a formula is typed: what the list shows, what it puts in place of from..to */
export type FormulaOffer = { readonly label: string; readonly insert: string; readonly kind: string };

/** What the field asks while a formula is typed (the formulas module's, through the module showing it) */
export type FormulaHelpers = {
  // The choices for the name typed before the caret, and where that name is
  readonly complete: (formula: string, caret: number) => { readonly from: number; readonly to: number; readonly choices: readonly FormulaOffer[] } | undefined;
  // The function the caret is in: its syntax, the argument at the caret
  readonly help: (formula: string, caret: number) => { readonly syntax: string; readonly description: string; readonly argument?: { readonly from: number; readonly to: number } } | undefined;
  // Why it does not read; undefined: it does
  readonly validate: (formula: string) => string | undefined;
};

/** Where the field is and what it says while empty */
export type FormulaFieldOptions = {
  // The plugin's base of its classes (`swt`: `swt-formulafield`)
  readonly base: string;
  // Its name for a screen reader
  readonly label: string;
  // Its `data-focus`: the dialog's way of keeping the focus where it was as it is made anew
  readonly focus: string;
  readonly placeholder?: string;
};

type Offered = ReturnType<FormulaHelpers["complete"]>;
type Help = ReturnType<FormulaHelpers["help"]>;

// The caret moved (a click, an arrow, Home, End): the list closes, the help follows the caret; a key that typed was the
// input's (its keyup leaves the list as typing made it)
const MOVES: ReadonlySet<string> = new Set(["ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"]);

/**
 * What a formula's field shows as it is typed in: the names offered for the name typed (the one picked), the help of
 * the function the caret is in, why it does not read; told to its owner to draw (`drawn`) as it changes
 */
export class FormulaTyping {
  offered: Offered;
  active = 0;
  help: Help;
  problem: string;
  // The list closed for the name it was closed at (Esc), until another is typed
  private closedAt: string | undefined;
  private input: HTMLInputElement | undefined;

  constructor(
    readonly helpers: FormulaHelpers,
    value: string,
    private readonly changed: (v: string) => void,
    private readonly drawn: () => void,
  ) {
    this.problem = value.trim() === "" ? "" : (helpers.validate(value) ?? "");
    // The help from the start, as for the caret at the formula's end: a press into the field changes it, not the dialog's height from nothing
    this.help = helpers.help(value, value.length);
  }

  /** Its listeners on the field, `list` the element of its names offered, until the function given back is called */
  follow(input: HTMLInputElement, list: () => HTMLElement | null): () => void {
    this.input = input;
    const doc = input.ownerDocument;
    const listening = new AbortController();
    const on = { signal: listening.signal };
    // The list stays under the field as what holds it scrolls (a dialog's body): closed (it opens again as a name is
    // typed); the list's own scrolling leaves it
    const closeOnScroll = (target: EventTarget | null) => {
      if (!this.offered || target === list()) return;
      this.offered = undefined;
      this.drawn();
    };
    // (Followed while the field has the focus: Silverware Core's one listener of the window's scrolls)
    let stopScroll: (() => void) | undefined;
    const unfollow = () => {
      stopScroll?.();
      stopScroll = undefined;
    };
    input.addEventListener(
      "focus",
      () => {
        unfollow();
        stopScroll = page.onScroll(doc, closeOnScroll);
      },
      on,
    );
    input.addEventListener("input", () => this.update(true), on);
    input.addEventListener("keyup", (ev) => (MOVES.has(ev.key) ? this.update(false) : this.showHelp()), on);
    // (Not on focus: a press focuses the field before it puts the caret where it pressed, so the help would show for
    // the formula's start first and then for where the press was, the dialog jumping between them)
    input.addEventListener("click", () => this.update(false), on);
    input.addEventListener(
      "blur",
      () => {
        unfollow();
        this.offered = undefined;
        this.drawn();
      },
      on,
    );
    input.addEventListener(
      "keydown",
      (ev) => {
        const offered = this.offered;
        if (!offered) return;
        const count = offered.choices.length;
        if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
          this.active = (this.active + (ev.key === "ArrowDown" ? 1 : count - 1)) % count;
          this.drawn();
        } else if (ev.key === "Enter" || ev.key === "Tab") this.put(this.active);
        else if (ev.key === "Escape") {
          // The list closes; the dialog stays
          this.closedAt = `${offered.from}:${input.value.slice(offered.from, this.caret())}`;
          this.offered = undefined;
          this.drawn();
        } else return;
        ev.preventDefault();
        ev.stopPropagation();
      },
      on,
    );
    return () => {
      listening.abort();
      unfollow();
    };
  }

  private caret(): number {
    const input = this.input!;
    return input.selectionStart ?? input.value.length;
  }

  /** The choice at `i` put in place of the name typed, the caret after it */
  put(i: number): void {
    const input = this.input;
    const choice = this.offered?.choices[i];
    if (!this.offered || !choice || !input) return;
    input.value = input.value.slice(0, this.offered.from) + choice.insert + input.value.slice(this.offered.to);
    const at = this.offered.from + choice.insert.length;
    input.setSelectionRange(at, at);
    input.focus();
    this.update(true);
  }

  private showHelp(): void {
    const input = this.input!;
    this.help = this.helpers.help(input.value, this.caret());
    this.drawn();
  }

  // `typing`: the text changed (else only the caret moved: the list closes, it opens as a name is typed)
  private update(typing: boolean): void {
    const input = this.input!;
    const at = this.caret();
    const made = typing && input.selectionStart === input.selectionEnd ? this.helpers.complete(input.value, at) : undefined;
    const key = made ? `${made.from}:${input.value.slice(made.from, at)}` : undefined;
    if (typing && key !== this.closedAt) this.closedAt = undefined;
    this.offered = made && key !== this.closedAt ? made : undefined;
    this.active = 0;
    this.help = this.helpers.help(input.value, at);
    this.problem = input.value.trim() === "" ? "" : (this.helpers.validate(input.value) ?? "");
    this.drawn();
    if (typing) this.changed(input.value);
  }
}

type ViewProps = {
  readonly typing: FormulaTyping;
  readonly options: FormulaFieldOptions;
  /** Its text as it is first drawn (the browser's from then on) */
  readonly value: string;
  readonly input?: { current: HTMLInputElement | null };
  readonly list?: { current: HTMLDivElement | null };
};

/**
 * The field: the functions and the table's columns offered as a name is typed (↑ ↓ to pick, Enter or Tab to put it in,
 * Esc to close the list, a click), the syntax of the function the caret is in (the argument at the caret marked), why it
 * does not read. Its list over the dialog, under the field (the dialog's body scrolls and would cut a list in it), placed
 * as it shows
 */
export function FormulaFieldView({ typing, options, value, input: givenInput, list: givenList }: ViewProps) {
  const { focus, label, base } = options;
  const c = (part: string) => `${base}-formulafield${part}`;
  const ownInput = useRef<HTMLInputElement>(null);
  const ownList = useRef<HTMLDivElement>(null);
  const input = givenInput ?? ownInput;
  const list = givenList ?? ownList;
  const { offered, active, help, problem } = typing;
  // (A ref, not a state: a state's hook would keep the view from being drawn again by its owner with the same props,
  // its typing's state changed in place)
  const ownId = useRef<string>(undefined);
  const listId = (ownId.current ??= uniqueId(c("-choices")));
  useLayoutEffect(() => {
    const at = list.current;
    const field = input.current;
    if (!offered || !at || !field) return;
    const box = field.getBoundingClientRect();
    at.style.left = `${box.left}px`;
    at.style.top = `${box.bottom + 2}px`;
    at.style.minWidth = `${Math.max(box.width / 2, 200)}px`;
    at.querySelector<HTMLElement>(`.${c("-choice-active")}`)?.scrollIntoView?.({ block: "nearest" });
  });
  return (
    <span class={c("")}>
      <span class={c("-input")}>
        {/* (The combobox of its names offered, WAI-ARIA's: its focus kept as the arrows pick one) */}
        <input
          ref={input}
          class={c("-text")}
          data-testid={c("-text")}
          type="text"
          role="combobox"
          aria-label={label}
          aria-autocomplete="list"
          aria-controls={listId}
          aria-expanded={!!offered}
          aria-activedescendant={offered && active >= 0 && active < offered.choices.length ? `${listId}-${active}` : undefined}
          data-focus={focus}
          placeholder={options.placeholder}
          spellcheck={false}
          autocomplete="off"
          defaultValue={value}
        />
        <div ref={list} id={listId} class={c("-choices")} data-testid={c("-choices")} role="listbox" hidden={!offered}>
          {(offered?.choices ?? []).map((choice, i) => (
            // biome-ignore lint/a11y/useFocusableInteractive lint/a11y/useKeyWithClickEvents: picked by the keys of its field, the combobox whose active descendant it is
            <div
              key={i}
              id={`${listId}-${i}`}
              class={`${c("-choice")}${i === active ? ` ${c("-choice-active")}` : ""}`}
              data-testid={c("-choice")}
              role="option"
              aria-selected={i === active}
              // A press keeps the field's focus; the choice is put in
              onMouseDown={(ev) => ev.preventDefault()}
              onClick={() => typing.put(i)}
            >
              <span class={c("-choice-name")} data-testid={c("-choice-name")}>{choice.label}</span>
              <span class={c("-choice-kind")} data-testid={c("-choice-kind")}>{choice.kind}</span>
            </div>
          ))}
        </div>
      </span>
      <span class={c("-problem")}>{problem || null}</span>
      <div class={c("-help")}>
        {help ? (
          <>
            <code class={c("-syntax")}>
              {help.argument ? (
                <>
                  {help.syntax.slice(0, help.argument.from)}
                  <b>{help.syntax.slice(help.argument.from, help.argument.to)}</b>
                  {help.syntax.slice(help.argument.to)}
                </>
              ) : (
                help.syntax
              )}
            </code>
            {help.description ? <span class={c("-description")}>{help.description}</span> : null}
          </>
        ) : null}
      </div>
    </span>
  );
}

type FieldProps = {
  readonly helpers: FormulaHelpers;
  /** Its text as it is first drawn (made anew, keyed, to show another) */
  readonly value: string;
  readonly changed: (v: string) => void;
  readonly options: FormulaFieldOptions;
  /** Its input, where the caller reads or puts text in it */
  readonly input?: { current: HTMLInputElement | null };
};

/**
 * A formula's field in a plugin's tree, drawn again as what it shows changes; its text the browser's, `value` the text
 * it starts with. Its helpers and `changed` read as they are at each event
 */
export function FormulaField({ helpers, value, changed, options, input: givenInput }: FieldProps) {
  const [, bump] = useReducer((n: number) => n + 1, 0);
  const redraw = () => bump(0);
  const latest = useRef({ helpers, changed });
  latest.current = { helpers, changed };
  const ownInput = useRef<HTMLInputElement>(null);
  const input = givenInput ?? ownInput;
  const list = useRef<HTMLDivElement>(null);
  const made = useRef<FormulaTyping | null>(null);
  made.current ??= new FormulaTyping(
    { complete: (text, caret) => latest.current.helpers.complete(text, caret), help: (text, caret) => latest.current.helpers.help(text, caret), validate: (text) => latest.current.helpers.validate(text) },
    value,
    (v) => latest.current.changed(v),
    redraw,
  );
  useLayoutEffect(() => (input.current ? made.current!.follow(input.current, () => list.current) : undefined), []);
  return <FormulaFieldView typing={made.current} options={options} value={value} input={input} list={list} />;
}
