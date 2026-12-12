// The excel module's dialog (Export to Excel…): the two ways, what each keeps and loses, the file's name, and the
// outcome of the one taken. Drawn by Preact once, from its state (the outcome, the name typed: signals its parts read;
// docs/silverware-preact.md, *State in an island*); it knows nothing of tables or files: the module gives it what the file will hold and its
// two ways (excel.ts).
import { signal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import type { Dialog, ModelHost } from "../core/feature.ts";
import { Part } from "../../../shared/part.tsx";
import { composing } from "../../../shared/keys.ts";

/** What a way taken says: done or not, and how */
export type Outcome = { readonly text: string; readonly ok: boolean };

// Formulas written as values alike: their cells as Excel names them, the formula, why, how many
type Skipped = { readonly cells: string; readonly formula: string; readonly reason: string; readonly count: number };
// A rule of conditional formatting and what of it is said
type Rule = { readonly rule: string; readonly reason: string };

export type ExcelDialogOptions = {
  // The table's name, else its page's: the dialog's subtitle
  readonly name: string;
  // The file's name to start with (without .xlsx)
  readonly file: string;
  // The rows copied (as shown)
  readonly rows: number;
  // The formulas in the file, and those written as values, grouped
  readonly formulas: number;
  readonly skipped: number;
  readonly skippedGroups: readonly Skipped[];
  // Rules of conditional formatting: how many, those Excel cannot have, those needing a newer Excel
  readonly rules: number;
  readonly skippedRules: readonly Rule[];
  readonly ruleNotes: readonly Rule[];
  readonly copy: () => Promise<Outcome>;
  // The file of the name typed made and downloaded
  readonly download: (typed: string) => Outcome;
};

// At most this many entries in the dialog's list (the rest counted)
const SHOWN_GROUPS = 50;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function openExcelDialog(host: ModelHost, options: ExcelDialogOptions): Dialog {
  const outcome = signal<Outcome | undefined>(undefined);
  // The name typed (the field's text the browser's, followed as typed: the field as wide as it)
  const typed = signal(options.file);
  let download: HTMLButtonElement | null = null;
  let nameInput: HTMLInputElement | null = null;
  const report = (done: Outcome) => {
    outcome.value = done;
  };
  // (The name as the field holds it now)
  const save = () => report(options.download(nameInput?.value ?? typed.peek()));

  // A way: its title, then what it needs (the file's name) and its button at the right; what it does under them
  const option = (title: string, lines: readonly string[], actions: ComponentChildren, more?: ComponentChildren) => (
    <section class="swt-excel-option" data-testid="swt-excel-option">
      <div class="swt-excel-option-head">
        <h3 class="swt-excel-option-title">{title}</h3>
        <div class="swt-excel-option-actions">{actions}</div>
      </div>
      <ul class="swt-excel-option-text">
        {lines.map((line) => (
          <li class="">{line}</li>
        ))}
      </ul>
      {more}
    </section>
  );
  const ruleList = (rules: readonly Rule[]) => (
    <div class="swt-excel-skipped">
      {rules.slice(0, SHOWN_GROUPS).map((r) => (
        <div class="swt-excel-skipped-item">
          <code class="swt-excel-skipped-formula">{r.rule}</code>
          <span class="swt-excel-skipped-reason">{r.reason}</span>
        </div>
      ))}
    </div>
  );

  // The formulas: all Excel's, or those written as values, with why
  const { skipped, formulas, skippedGroups: groups } = options;
  const formulaNote =
    skipped === 0 ? (
      <div class="swt-excel-formulas swt-excel-ok">{formulas === 0 ? "No formulas in the table." : `All ${plural(formulas, "formula", "formulas")} will be Excel formulas.`}</div>
    ) : (
      <div class="swt-excel-formulas">
        <div class="swt-excel-formulas-title">{`${plural(skipped, "formula", "formulas")} of ${formulas} will be written as ${skipped === 1 ? "its value" : "their values"} (cells as Excel names them):`}</div>
        <div class="swt-excel-skipped">
          {groups.slice(0, SHOWN_GROUPS).map((g) => (
            <div class="swt-excel-skipped-item">
              <span class="swt-excel-skipped-cell" title={g.count > 1 ? plural(g.count, "cell", "cells") : undefined}>
                {g.cells}
              </span>
              <code class="swt-excel-skipped-formula">{g.formula}</code>
              <span class="swt-excel-skipped-reason">{g.reason}</span>
            </div>
          ))}
          {groups.length > SHOWN_GROUPS ? <div class="swt-excel-skipped-more">{`… and ${groups.length - SHOWN_GROUPS} more`}</div> : null}
        </div>
      </div>
    );
  // Conditional formatting: kept as Excel's, or the rules Excel cannot have, with why; written but needing a newer Excel said under it
  const { skippedRules, ruleNotes } = options;
  const rulesNote = !options.rules ? null : !skippedRules.length ? (
    <div class="swt-excel-formulas swt-excel-ok">
      {`All ${plural(options.rules, "rule", "rules")} of conditional formatting will be Excel's${ruleNotes.length ? "; some need Microsoft 365:" : "."}`}
      {ruleNotes.length ? ruleList(ruleNotes) : null}
    </div>
  ) : (
    <div class="swt-excel-formulas">
      <div class="swt-excel-formulas-title">{`${plural(skippedRules.length, "rule", "rules")} of conditional formatting of ${options.rules} will not be in the file:`}</div>
      {ruleList(skippedRules)}
      {ruleNotes.length ? (
        <>
          <div class="swt-excel-formulas-title">Written, needing Microsoft 365:</div>
          {ruleList(ruleNotes)}
        </>
      ) : null}
    </div>
  );

  const body = () => (
      <div class="swt-excel">
        {option(
          "Copy for Excel",
          [
            `${plural(options.rows, "row", "rows")} as shown here (sorted, filtered), with the header, to paste into a sheet.`,
            "Numbers, dates, times and TRUE / FALSE paste as Excel's values, in any language of Excel.",
            "Lost: formulas (their results are pasted), how column types show cells (currency signs, stars), links.",
          ],
          <button class="swt-dialog-button" data-testid="swt-dialog-button" type="button" onClick={() => void options.copy().then(report)}>
            Copy
          </button>,
        )}
        {option(
          "Download .xlsx",
          [
            "The whole table, every row in the order of the markdown (not as sorted or filtered), the header in row 1.",
            "An Excel table (its name, filters in its header, a totals row): numbers, dates and times as Excel's values; formulas as Excel formulas by the table's columns, calculated again by Excel.",
          ],
          <>
            {/* The file's name, the table's to start with, edited in place: the field as wide as its text, .xlsx right after it */}
            <label class="swt-excel-file">
              <span class="swt-excel-file-label">File name:</span>
              <input
                ref={(input) => void (nameInput = input)}
                class="swt-excel-file-input"
                type="text"
                spellcheck={false}
                aria-label="File name"
                size={Math.max(1, typed.value.length)}
                defaultValue={options.file}
                onInput={(event) => void (typed.value = event.currentTarget.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" || composing(event)) return;
                  event.preventDefault();
                  save();
                }}
              />
              <span class="swt-excel-file-extension">.xlsx</span>
            </label>
            <button ref={(button) => void (download = button)} class="swt-dialog-primary" data-testid="swt-dialog-primary" type="button" onClick={save}>
              Download
            </button>
          </>,
          <>
            {formulaNote}
            {rulesNote}
          </>,
        )}
        <div class={outcome.value ? `swt-excel-status ${outcome.value.ok ? "swt-excel-ok" : "swt-excel-error"}` : "swt-excel-status"} data-testid="swt-excel-status" role="status">
          {outcome.value?.text}
        </div>
      </div>
  );
  const dialog = host.openDialog({
    title: "Export to Excel",
    subtitle: options.name,
    className: "swt-excel-dialog",
    content: <Part part={body} />,
    footer: (
      <div class="swt-excel-foot">
        <button class="swt-dialog-button" data-testid="swt-dialog-button" type="button" onClick={() => dialog.close()}>
          Close
        </button>
      </div>
    ),
  });
  (download as HTMLButtonElement | null)?.focus({ preventScroll: true });
  return dialog;
}
