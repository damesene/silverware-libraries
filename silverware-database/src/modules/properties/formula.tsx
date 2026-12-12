// A formula property's details in the properties' dialog (docs/archive/silverware-database-formulas.md, *How it is used*,
// decided 1 to 4, the panel decided again 2026-11-22): its formula's field (shared/formulafield.tsx: the properties and
// the functions offered as a name is typed, the function the caret is in, why it cannot be); under it a panel: its
// result for one item as it is typed (a preview: nothing kept), and the database's properties, each with its value for
// that item, filtered by the name typed, a press putting it in for this item, its Σ for every item; the type it is
// shown as.
//
// Drawn by Preact (`FormulaDetails`), in the dialog's tree: what it reads and shows (the items, the name typed at the
// caret, the result) is the component's own state (signals of its own), drawn as it changes. The formula's field and the items' names offered are shared/'s components (formulafield.tsx,
// suggest.tsx), what they show their own, drawn as it changes.
import type { ComponentChild } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { useSignal } from "@preact/signals";
import { page } from "silverware-core";
import { SuggestList, useSuggestions } from "../../../../shared/suggest.tsx";
import { FormulaField } from "../../../../shared/formulafield.tsx";
import { columnReference, formulaCompletion, formulaFunctionHelp, formulaNameTyped, formulaPreview, validateTypedFormula, propertyReference, propertyStarts } from "../../domain/formulas/help.ts";
import { typeIcon } from "../../views/icons.tsx";
import { FORMULA_RESULT_TYPES } from "../../domain/types/builtin/formula.ts";
import type { TypeRegistry } from "../../domain/types/registry.ts";
import { type Database, isEmpty, type Item, NAME_KEY, type Params, type Property } from "../../model/database.ts";

const BASE = "swd-settings";

// How long typing pauses before the result is calculated again (over the whole database: a large one takes a moment)
const PREVIEW_DELAY = 300;

// The items offered to show the result for, found by name among them all: those whose names start so first
const PREVIEW_OFFERED = 10;

/** The items' keys offered for a name typed: those starting with it, then those holding it (ignoring case), the first ones with nothing typed */
export function itemsOffered(items: readonly Item[], typed: string): string[] {
  const text = typed.trim().toLowerCase();
  if (!text) return items.slice(0, PREVIEW_OFFERED).map((item) => item.key);
  const starting: string[] = [];
  const holding: string[] = [];
  for (const item of items) {
    const name = item.name.toLowerCase();
    if (name.startsWith(text)) starting.push(item.key);
    else if (name.includes(text)) holding.push(item.key);
    if (starting.length >= PREVIEW_OFFERED) break;
  }
  return [...starting, ...holding].slice(0, PREVIEW_OFFERED);
}

/** What each result's type changes, said under its choice */
const SHOWN_AS: Readonly<Record<string, string>> = {
  "": "Each value as it is: a number, a text, a logical value",
  text: "Shown, sorted and filtered as text, a number too",
  number: "Sorted and filtered as numbers",
  checkbox: "Shown as a box, ticked where the result is TRUE",
  date: "Shown, sorted and filtered as dates",
  datetime: "Shown, sorted and filtered as dates with their time",
};

/** What the formula's details are given by the dialog */
export type FormulaDetailsProps = {
  readonly doc: Document;
  readonly types: TypeRegistry;
  /** The formula property as the draft has it as the dialog was last drawn, `propertyKey` the one it is calculated under (a new one's own) */
  readonly property: Property;
  readonly propertyKey: string;
  /** The database as the draft has it (its other properties as edited: those a formula reads), the property among them */
  readonly database: Database;
  /** The items, read once the details are shown */
  readonly items: () => Promise<readonly Item[]>;
  /** The item the result is shown for (none: the first), kept by the dialog as it is drawn anew */
  readonly shownFor: { item: string | undefined };
  /** Its params as typed (the formula: nothing drawn anew, the focus stays) and as picked (its type: drawn anew) */
  readonly typed: (params: Params) => void;
  readonly picked: (params: Params) => void;
  /** A property's icon as the dialog draws it (its own, else its type's: a formula's ƒ) */
  readonly iconOf: (property: Property) => ComponentChild;
  /** How many times the dialog was drawn anew from its draft: its params and its result read again as it changes */
  readonly drawn: number;
  /** Its formula's field and its box, as drawn (what the dialog focuses and scrolls to) */
  readonly fieldRef?: (element: HTMLInputElement | null) => void;
  readonly boxRef?: (element: HTMLDivElement | null) => void;
};

/** An example of a formula of the database's own properties, what an empty field shows */
export function formulaExample(database: Database, key: string): string {
  const numbers = database.properties.filter((one) => one.type === "number" && one.key !== key);
  if (numbers.length >= 2) return `=${propertyReference(numbers[0]!)} * ${propertyReference(numbers[1]!)}`;
  if (numbers.length === 1) return `=${propertyReference(numbers[0]!)} * 2`;
  return `=UPPER(${propertyReference({ key: NAME_KEY })})`;
}

/** The result for the item shown, as its span shows it (no title before a result was shown: `undefined`) */
type Result = { readonly text: string; readonly error: boolean; readonly title: string | undefined };

/** What the details keep while they show and draw nothing of (what they draw is their signals: the items, the name typed, the result) */
type Kept = {
  // The params as typed since the dialog was drawn (`drawn`)
  params: Params;
  drawn: number;
  byKey: Map<string, Item>;
  timer: ReturnType<typeof setTimeout> | undefined;
  alive: boolean;
};

/** The formula's field, its properties' buttons, its result for an item, Show as */
export function FormulaDetails(props: FormulaDetailsProps) {
  const { doc, property, propertyKey: key, database, types } = props;
  const latest = useRef(props);
  latest.current = props;
  const kept = useRef<Kept | null>(null);
  // What it draws: the items once read, the name of a property being typed at the caret (the properties it starts shown
  // alone), the result for the item shown
  const itemsRead = useSignal<readonly Item[] | undefined>(undefined);
  const typedName = useSignal("");
  const result = useSignal<Result>({ text: "", error: false, title: undefined });
  const whichAt = useRef<HTMLInputElement>(null);
  // (The picker's field's text: the item shown named, or what is typed in it, as typed)
  const whichText = useSignal("");
  const shownItem = () => {
    const items = itemsRead.peek();
    return items ? (items.find((one) => one.key === latest.current.shownFor.item) ?? items[0]) : undefined;
  };
  // The result for the item shown: calculated after a pause in typing, the items read once
  const show = (k: Kept) => {
    const items = itemsRead.peek();
    if (!items || !k.alive) return;
    const now = latest.current;
    const item = shownItem();
    const formula = k.params.formula;
    if (!item) result.value = { ...result.peek(), text: "No item yet" };
    else if (typeof formula !== "string" || !formula.trim() || validateTypedFormula(formula)) result.value = { ...result.peek(), text: "" };
    else {
      const params = k.params;
      const { value, problem } = formulaPreview({ ...now.database, properties: now.database.properties.map((one) => (one.key === now.propertyKey ? { ...one, params } : one)) }, items, now.propertyKey, params, item);
      result.value = { text: problem ? `${problem.code}: ${problem.detail}` : value === null ? "(empty)" : now.types.of(now.property.type, params)!.text(value, params), error: !!problem, title: problem?.detail ?? "" };
    }
  };
  // The formula's field (shared/formulafield.tsx'), its input read and written here (a property put in, what is typed at
  // the caret), and known to the dialog (`fieldRef`)
  const fieldInput = useRef<HTMLInputElement | null>(null);
  const fieldAt = useRef({
    get current() {
      return fieldInput.current;
    },
    set current(element: HTMLInputElement | null) {
      fieldInput.current = element;
      latest.current.fieldRef?.(element);
    },
  }).current;
  if (!kept.current) kept.current = { params: property.params, drawn: props.drawn, byKey: new Map(), timer: undefined, alive: true };
  const later = (k: Kept) => {
    clearTimeout(k.timer);
    k.timer = setTimeout(() => show(k), PREVIEW_DELAY);
  };
  const typedFormula = (text: string) => {
    const k = kept.current!;
    k.params = { ...k.params, formula: text };
    // (The name being typed read first: the dialog's one drawing shows the items filtered by it)
    if (fieldInput.current) typedName.value = typedNow(fieldInput.current, latest.current)?.typed ?? "";
    latest.current.typed(k.params);
    later(k);
  };
  // Filtered by the name being typed: those it starts, all where none is typed (or none starts so); after the field's
  // own listeners (its effects before these)
  useLayoutEffect(() => {
    const input = fieldInput.current;
    if (!input) return;
    const filter = () => {
      typedName.value = typedNow(input, latest.current)?.typed ?? "";
    };
    for (const event of ["input", "keyup", "click"]) input.addEventListener(event, filter);
    return () => {
      for (const event of ["input", "keyup", "click"]) input.removeEventListener(event, filter);
    };
  }, []);
  const k = kept.current;
  // (The dialog drawn anew from its draft: the params as it has them)
  if (k.drawn !== props.drawn) {
    k.drawn = props.drawn;
    k.params = property.params;
  }
  // The items read (again as the dialog is drawn anew, as it was each time it drew them), the item shown named, its result
  useLayoutEffect(() => {
    void latest.current.items().then((read) => {
      if (!k.alive) return;
      k.byKey = new Map(read.map((item) => [item.key as string, item]));
      itemsRead.value = read;
      whichText.value = shownItem()?.name ?? "";
      show(k);
    });
  }, [props.drawn]);
  // The item it is shown for: its name typed, the items of such a name offered (a database of thousands too). The list over
  // the dialog, under the field (fixed: the dialog's body scrolls and would cut it), kept under it as that body scrolls
  // while the field has the focus
  const picking = useSuggestions(whichAt, {
    base: "swd",
    whenEmpty: true,
    suggest: (typed) => {
      const items = itemsRead.peek();
      return items ? itemsOffered(items, typed) : [];
    },
    label: (one) => k.byKey.get(one)?.name || "(no name)",
    take: (one) => {
      latest.current.shownFor.item = one;
      whichText.value = k.byKey.get(one)?.name ?? "";
      show(k);
    },
  });
  const pickerAt = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    const which = whichAt.current;
    if (!which) return;
    const placePicker = () => {
      const picker = pickerAt.current;
      if (!picker) return;
      const at = which.getBoundingClientRect();
      picker.style.left = `${at.left}px`;
      picker.style.top = `${at.bottom + 2}px`;
      picker.style.minWidth = `${at.width}px`;
    };
    // (Its own listeners after the list's, as before; the page's scrolls followed while it has the focus)
    let stopScroll: (() => void) | undefined;
    const unfollow = () => {
      stopScroll?.();
      stopScroll = undefined;
    };
    which.addEventListener("blur", () => (whichText.value = shownItem()?.name ?? ""));
    which.addEventListener("focus", () => {
      placePicker();
      unfollow();
      stopScroll = page.onScroll(doc, placePicker);
    });
    which.addEventListener("input", placePicker);
    which.addEventListener("blur", unfollow);
    return () => {
      k.alive = false;
      clearTimeout(k.timer);
      unfollow();
    };
  }, []);
  // A reference written in place of the selection, else of the name being typed (`Est` of Estimate, `[es`), else at the
  // caret; the field's focus kept
  const put = (text: string) => {
    const input = fieldInput.current!;
    const typed = typedNow(input, latest.current);
    const from = typed?.from ?? input.selectionStart ?? input.value.length;
    const to = typed?.to ?? input.selectionEnd ?? from;
    input.value = input.value.slice(0, from) + text + input.value.slice(to);
    input.setSelectionRange(from + text.length, from + text.length);
    input.focus();
    input.dispatchEvent(new Event("input"));
  };
  // The properties a formula reads, the item's name first (not this one: it would read itself)
  const named: { readonly key: string; readonly label: string; readonly property?: Property }[] = [
    { key: NAME_KEY, label: "Name" },
    ...database.properties.filter((one) => one.key !== key).map((one) => ({ key: one.key, label: one.label || one.key, property: one })),
  ];
  const valueText = (one: (typeof named)[number], item: Item | undefined): string => {
    if (!item) return "";
    if (!one.property) return item.name;
    const value = item.values[one.key];
    if (value === undefined || isEmpty(value)) return "";
    return types.of(one.property.type, one.property.params)?.text(value, one.property.params) ?? String(value);
  };
  const matching = named.filter((one) => propertyStarts(one, typedName.value));
  // (Each with its value for the item shown, once the items are read, said with it as it reads)
  const items = itemsRead.value;
  const item = shownItem();
  const shown = result.value;
  // A press keeps the field's focus and its caret
  const keep = (event: MouseEvent) => event.preventDefault();
  const run = (text: string) => (event: MouseEvent) => {
    event.preventDefault();
    put(text);
  };
  const params = props.property.params;
  const hint = SHOWN_AS[typeof params.resultType === "string" ? params.resultType : ""] ?? "";
  return (
    <>
      <div class="swd-prop-field swd-prop-formula" data-testid="swd-prop-formula" ref={props.boxRef}>
        <span class="swd-prop-field-name">Formula</span>
        <div class="swd-formula-box">
          {/* (Named and its example as the property and the database are now; its text the browser's, as first given) */}
          <FormulaField
            helpers={{ complete: (text, caret) => formulaCompletion(latest.current.database, text, caret, latest.current.propertyKey), help: formulaFunctionHelp, validate: validateTypedFormula }}
            value={typeof property.params.formula === "string" ? property.params.formula : ""}
            changed={typedFormula}
            options={{ base: "swd", label: `Formula of ${property.label}`, focus: "formula", placeholder: formulaExample(database, key) }}
            input={fieldAt}
          />
          <div class="swd-formula-panel" data-testid="swd-formula-panel">
            {/* (A preview: the result for one item as the formula is typed, nothing of it kept) */}
            <div class="swd-formula-panel-head" title="A preview: the result for one item as you type; nothing is saved">
              <span class="swd-formula-result-equals" aria-hidden="true">
                =
              </span>
              <span class={`swd-formula-result${shown.error ? " swd-formula-result-error" : ""}`} data-testid="swd-formula-result" aria-live="polite" title={shown.title}>
                {shown.text}
              </span>
              <span class="swd-formula-result-for">for</span>
              <div class="swd-suggest-field swd-formula-result-item-box">
                <input ref={whichAt} value={whichText.value} onInput={(event) => (whichText.value = event.currentTarget.value)} class="swd-formula-result-item" type="text" autocomplete="off" spellcheck={false} aria-label="The item the preview is for" placeholder="Pick an item…" hidden={!!items && !items.length} />
                <SuggestList state={picking} list={pickerAt} />
              </div>
            </div>
            <div class="swd-formula-properties" role="list" aria-label="Properties to insert into the formula">
              {named.map((one) => {
                const text = items ? valueText(one, item) : undefined;
                return (
                  <div key={one.key} class="swd-formula-property-row" data-testid="swd-formula-property-row" role="listitem" data-key={one.key} hidden={matching.length > 0 && !matching.includes(one)}>
                    <button
                      type="button"
                      class="swd-formula-property" data-testid="swd-formula-property"
                      title={`Insert ${propertyReference(one)}: this item's ${one.label}`}
                      aria-label={text === undefined ? `Insert ${one.label}` : `Insert ${one.label}, ${text || "empty"} for ${item?.name ?? "the item"}`}
                      onMouseDown={keep}
                      onClick={run(propertyReference(one))}
                    >
                      {one.property ? props.iconOf(one.property) : <span class="swd-formula-property-icon" dangerouslySetInnerHTML={{ __html: typeIcon("text") }} />}
                      <span class="swd-formula-property-name" data-testid="swd-formula-property-name">{one.label}</span>
                      <span class={`swd-formula-property-value${text === "" ? " swd-formula-property-empty" : ""}`}>{text === undefined ? "" : text || "empty"}</span>
                    </button>
                    <button
                      type="button"
                      class="swd-formula-property-all"
                      title={`Insert ${columnReference(one)}: every item's ${one.label}, for SUM, COUNT, AVERAGE…`}
                      aria-label={`Insert every item's ${one.label}`}
                      onMouseDown={keep}
                      onClick={run(columnReference(one))}
                    >
                      Σ
                    </button>
                  </div>
                );
              })}
            </div>
            <p class="swd-formula-panel-foot">A property: this item's value · Σ: every item's, for SUM, COUNT, AVERAGE…</p>
          </div>
        </div>
      </div>
      <div class="swd-prop-field swd-prop-formula-shown-as">
        <span class="swd-prop-field-name">
          Show as
          {hint ? <span class={`${BASE}-hint`}>{hint}</span> : null}
        </span>
        <select
          class="swd-formula-shown-as"
          aria-label={`${property.label} shown as`}
          onChange={(event) => {
            const { resultType: _was, ...rest } = k.params;
            const to = event.currentTarget.value;
            latest.current.picked(to ? { ...rest, resultType: to } : rest);
          }}
        >
          <option value="" selected={params.resultType === undefined}>
            Auto
          </option>
          {FORMULA_RESULT_TYPES.map((name) => (
            <option key={name} value={name} selected={params.resultType === name}>
              {types.named(name)?.label ?? name}
            </option>
          ))}
        </select>
      </div>
    </>
  );
}

/** What is being typed of a property at the caret (none while text is selected: the selection is what a press replaces) */
function typedNow(input: HTMLInputElement, details: Pick<FormulaDetailsProps, "database" | "propertyKey">) {
  return input.selectionStart === input.selectionEnd ? formulaNameTyped(input.value, input.selectionStart ?? input.value.length, details.database, details.propertyKey) : undefined;
}
