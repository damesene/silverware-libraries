// The view module's dialog: a view's formula, typed with the help formulas
// have (names offered, the function the caret is in, why it does not read, fx
// for the Functions dialog), its name, and the table it makes shown under them
// as they change, from the same calculation that writes it (the module's
// `preview`). It knows nothing of tables or writing: Insert (Save) hands the
// module the formula and the name. The dialog is the core's (ModelHost.openDialog).
//
// Drawn by Preact once, from its state (the preview as last calculated, why the name or the view cannot be written:
// signals its parts read; docs/silverware-preact.md, *State in an island*); the fields' text the browser's, the
// formula's field shared/formulafield.tsx' `FormulaField`.
import { batch, signal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import type { Calculated } from "../calculated/index.ts";
import type { Dialog, ModelHost } from "../core/feature.ts";
import { FormulaField, type FormulaHelpers } from "../../../shared/formulafield.tsx";
import { Part } from "../../../shared/part.tsx";

export type ViewDialogOptions = {
  readonly formula: string;
  readonly name: string;
  // What the formula's field offers as it is typed; none while the formulas module is off
  readonly helpers?: FormulaHelpers;
  // The Functions dialog (over this one), for the formula with its caret: `picked` gets the formula with the function
  // picked put in, and its caret
  readonly functions?: (formula: string, caret: number, picked: (made: { readonly formula: string; readonly caret: number }) => void) => void;
  // The table the formula makes, or why it makes none
  readonly preview: (formula: string) => Calculated | string;
  // Why a name cannot be the view's with the formula (another table's), if so
  readonly validateName: (name: string, formula: string) => string | undefined;
  readonly submit: (formula: string, name: string) => void;
  readonly submitLabel: string;
  // Why it cannot be submitted at all (the metadata setting off, the formulas module off)
  readonly blocked?: string;
  // What it says first, above its fields (a module it needs off)
  readonly notice?: string;
};

// What the preview shows of a view, and past how many rows writing it is worth a word
const PREVIEW_ROWS = 50;
const PREVIEW_COLUMNS = 12;
const LARGE_ROWS = 1000;

/** How long after the formula typed last changes its preview is calculated (typing does not calculate it on every key) */
export const PREVIEW_DELAY_MS = 150;

export function openViewDialog(host: ModelHost, options: ViewDialogOptions): Dialog {
  let formula = options.formula;
  let name = options.name;
  // What the dialog shows: the preview as last calculated, why the name cannot be the view's, the submit button's state
  const shown = signal<Calculated | string>("");
  const nameProblem = signal("");
  const submitDisabled = signal(false);
  const submitTitle = signal<string | undefined>(undefined);
  const input = { current: null as HTMLInputElement | null };

  // Its result calculated once per formula: the name changed alone does not calculate it again
  let made: { readonly formula: string; readonly result: Calculated | string } | undefined;
  const result = (): Calculated | string => {
    if (made?.formula !== formula) made = { formula, result: formula.trim() ? options.preview(formula) : "Type the formula the view shows" };
    return made.result;
  };

  // The submit button: disabled with why, where the view cannot be written
  const check = (): void => {
    const problem = name.trim() ? options.validateName(name.trim(), formula) : undefined;
    const calculated = result();
    const why = options.blocked ?? (typeof calculated === "string" ? calculated : problem);
    batch(() => {
      nameProblem.value = problem ?? "";
      submitDisabled.value = !!why;
      submitTitle.value = why ?? "";
    });
  };

  // The view as it would be written: its first rows and columns, its size; why there is none; a word where it is large
  const showPreview = (): void => {
    shown.value = result();
    check();
  };

  // Typing: the preview once it pauses
  let typing: ReturnType<typeof setTimeout> | undefined;
  const previewSoon = () => {
    clearTimeout(typing);
    // Not submitted while its preview is not the formula's yet (drawn once, not on every key)
    submitDisabled.value = true;
    typing = setTimeout(showPreview, PREVIEW_DELAY_MS);
  };

  const section = (title: string, hint: string, children: ComponentChildren) => (
    <div class="swt-view-section">
      <div class="swt-view-label">
        <span class="swt-view-name">{title}</span>
        <span class="swt-view-hint">{hint}</span>
      </div>
      <div class="swt-view-fields">{children}</div>
    </div>
  );

  const preview = () => {
    const calculated = shown.value;
    if (typeof calculated === "string") return <p class="swt-view-none" data-testid="swt-view-none">{calculated}</p>;
    const rows = calculated.body.length;
    const columns = calculated.columns.length;
    return (
      <>
        {rows > LARGE_ROWS ? <p class="swt-view-warning">{`${rows.toLocaleString("en")} rows: each is written into the page, and written anew with each edit of what the view reads.`}</p> : null}
        <div class="swt-view-scroll">
          <table class="swt-view-table" data-testid="swt-view-table">
            <thead>
              <tr>
                {calculated.columns.slice(0, PREVIEW_COLUMNS).map((c) => (
                  <th>{c.header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {calculated.body.slice(0, PREVIEW_ROWS).map((row) => (
                <tr>
                  {row.slice(0, PREVIEW_COLUMNS).map((cell, i) => (
                    <td class={calculated.columns[i]?.numeric ? "swt-view-number" : undefined}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p class="swt-view-size" data-testid="swt-view-size">{`${rows.toLocaleString("en")} ${rows === 1 ? "row" : "rows"} × ${columns} ${columns === 1 ? "column" : "columns"}${rows > PREVIEW_ROWS || columns > PREVIEW_COLUMNS ? ", the first shown" : ""}`}</p>
      </>
    );
  };

  const typed = (v: string) => {
    formula = v;
    previewSoon();
  };
  const field = () =>
    options.helpers ? (
    <FormulaField helpers={options.helpers} value={options.formula} changed={typed} input={input} options={{ base: "swt", label: "Formula", focus: "formula", placeholder: "=SORT(FILTER(tasks![#Data], tasks![done] = FALSE))" }} />
  ) : (
    <input
      ref={(element) => void (input.current = element)}
      class="swt-formulafield-text" data-testid="swt-formulafield-text"
      type="text"
      aria-label="Formula"
      data-focus="formula"
      spellcheck={false}
      autocomplete="off"
      defaultValue={options.formula}
      onInput={(event) => typed(event.currentTarget.value)}
    />
  );
  const fx = () =>
    options.functions ? (
    <button
      class="swt-view-fx"
      type="button"
      title="Functions: find one by its name or what it does, and put it in at the caret"
      aria-label="Functions"
      onClick={(event) => {
        event.preventDefault();
        const field = input.current;
        if (!field) return;
        options.functions!(formula, field.selectionStart ?? formula.length, (made) => {
          // Put in as typing would: the field's help and the preview follow
          field.value = made.formula;
          field.focus();
          field.setSelectionRange(made.caret, made.caret);
          field.dispatchEvent(new Event("input", { bubbles: true }));
        });
      }}
    >
      fx
    </button>
  ) : null;

  let dialog: Dialog | undefined;
  const submit = () => {
    clearTimeout(typing);
    showPreview();
    if (submitDisabled.peek()) return;
    dialog?.close();
    options.submit(formula.trim(), name.trim());
  };
  shown.value = result();
  check();
  const body = () => (
      <div class="swt-view">
        {options.notice ? <p class="swt-view-warning">{options.notice}</p> : null}
        <div class="swt-view-form">
          {section(
            "Formula",
            "What the table shows: its result, a value, a list or rows and columns",
            <div class="swt-view-row">
              {field()}
              {fx()}
            </div>,
          )}
          {section(
            "Name",
            "Other formulas read the view by it",
            <div class="swt-view-row">
              <input
                type="text"
                aria-label="Name"
                data-focus="name"
                spellcheck={false}
                autocomplete="off"
                placeholder="none: no formula reads it"
                defaultValue={options.name}
                onInput={(event) => {
                  name = event.currentTarget.value;
                  check();
                }}
              />
              <span class="swt-view-problem">{nameProblem.value}</span>
            </div>,
          )}
        </div>
        <div class="swt-view-label swt-view-preview-title">Preview</div>
        <div class="swt-view-preview">{preview()}</div>
      </div>
  );
  // (Disabled with why as the state says)
  const submitButton = () => (
    <button class="swt-dialog-primary" data-testid="swt-dialog-primary" type="button" disabled={submitDisabled.value} title={submitTitle.value} onClick={submit}>
      {options.submitLabel}
    </button>
  );
  dialog = host.openDialog({
    title: "View",
    subtitle: "A table made by a formula, written into the page and calculated anew as what it reads changes",
    className: "swt-view-dialog",
    content: <Part part={body} />,
    footer: (
      <div class="swt-view-foot">
        <span class="swt-view-note">{options.blocked ?? ""}</span>
        <button class="swt-dialog-button" data-testid="swt-dialog-button" type="button" onClick={() => dialog?.close()}>
          Cancel
        </button>
        <Part part={submitButton} />
      </div>
    ),
    closed: () => clearTimeout(typing),
  });
  // The formula's field focused, its caret at its end
  input.current?.focus();
  input.current?.setSelectionRange(formula.length, formula.length);
  return dialog;
}
