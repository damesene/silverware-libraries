// The column types module's Choices dialog, opened as a column's type is set
// to Choice and by the pencil of its Type row: whether the column offers the
// values it has (`#choice`, nothing checked) or takes a list
// (`#choice-<name>`), kept in the table's metadata row by its name: values of
// its own, or a formula (`=@projects`, a source of the space;
// `=SORT(UNIQUE(tasks![status]))`), its values calculated as the column shows. A value of a list of its own renamed is
// renamed in the cells of every column taking the list, the list renamed in
// their headers, all in one write; a value deleted leaves its cells, marked
// as not of the list. In the core's dialog (ModelHost.openDialog).
//
// Drawn by Preact once, from its state (the way picked, the values, the name, what the formula gives, why it cannot be
// saved: signals its parts read; docs/silverware-preact.md, *State in an island*); a value's row keyed by the value it
// is, so a value moved or one added leaves the others' fields as they are. A value dragged by its grip is moved by
// shared/drag.ts in the list, put back as the drag ends and drawn where it was let go.
import { batch, signal } from "@preact/signals";
import { afterDrawn } from "../../../shared/afterdrawn.ts";
import { reorder } from "../../../shared/drag.ts";
import { Part } from "../../../shared/part.tsx";
import {
  choiceListOf,
  columnTypeOf,
  distinctValues,
  isChoice,
  LIST_NAME_RE,
  listFormula,
  listKey,
  listNameFor,
  listNames,
  type ListRead,
  readChoiceList,
  writeChoiceList,
} from "../columntypes/index.ts";
import type { Dialog, ModelHost, TableInfo } from "../core/feature.ts";
import { FormulaField } from "../../../shared/formulafield.tsx";
import { type FormulasOffer } from "../formulas/offers.ts";
import { withEquals } from "silverware-core/formulas";
import { ICONS } from "../icons.ts";
import type { TableModel } from "../../../shared/table/model.ts";
import { withContentAt } from "../../../shared/table/ops.ts";

/** Where a choice column's values come from: its own values, a list of the table's own, a formula (a source's among them) */
type Way = "column" | "list" | "formula";

/** A value's row in the dialog: its key, the value it was (none: added here) and the value typed in its field (the field's own, kept here as typed) */
type ValueRow = { readonly id: number; readonly original: string | undefined; value: string };

/** How many of the values a formula gives the dialog shows */
const SHOWN = 200;

// Why the ways that need formulas cannot be picked while the formulas module is off
const FORMULAS_OFF = "it is calculated by the formulas module, which is off: turn it on in the settings";

export class ChoicesDialog {
  private dialog: Dialog | undefined;

  constructor(
    private readonly host: ModelHost,
    // A list's formula read for a table as the column checks it (the column types module's)
    private readonly read: (table: TableModel, formula: string) => ListRead,
    // The table with a column's type set (none: no type), its other hashtags kept (the column types module's)
    private readonly withType: (table: TableModel, column: number, tag: string | undefined) => TableModel,
  ) {}

  close(): void {
    this.dialog?.close();
  }

  /** Opens the dialog for a column: a choice column's, or one to become one (nothing written until Save) */
  open(info: TableInfo, column: number): void {
    const table = (this.host.tableFor(info.key) ?? info).model;
    const hashtags = this.host.columnHashtags(table, column);
    const columnName = table.columns[column]?.header ?? "";
    const stored = this.host.attributes(table);
    const formulas = this.host.offered<FormulasOffer>("formulas");
    const was = choiceListOf(hashtags);
    // The list the column names, kept in the table (one that does not read is replaced: its values start from the column's)
    const kept = was !== undefined && stored.has(listKey(was));
    const keptFormula = kept ? listFormula(stored.get(listKey(was!))) : undefined;
    const list = kept && keptFormula === undefined ? readChoiceList(stored.get(listKey(was!))) : undefined;
    const taken = listNames(stored).filter((name) => name !== was || !kept);
    // The column's values, each once
    const present = (): string[] => distinctValues(table.rows.map((row) => row.cells[column]?.content.trim() ?? "").filter((text) => text !== ""));

    // The values in their order (a new list at each change), each its field (by its key) and its row's element, as drawn
    const rows = signal<readonly ValueRow[]>([]);
    let ids = 0;
    const fields = new Map<number, HTMLInputElement>();
    const elements = new Map<number, HTMLElement>();
    let values: HTMLDivElement | null = null;
    let nameField: HTMLInputElement | null = null;
    // The way's radio checked as last drawn
    let checkedWay: HTMLInputElement | null = null;
    const formulaInput = { current: null as HTMLInputElement | null };
    // Why it cannot be saved, said in its foot
    const note = signal("");
    const problem = signal(false);
    const name = signal(was ?? listNameFor(columnName, taken));
    // A list needs the metadata setting, but where the column's is kept already
    const storable = kept || this.host.canStore(table, listKey(name.peek()));
    // A column of a list (or one becoming a choice column, where a list can be kept) starts on its list, `#choice` on the column's values
    const plainChoice = was === undefined && isChoice(columnTypeOf(hashtags));
    const way = signal<Way>(keptFormula !== undefined ? "formula" : storable && !plainChoice ? "list" : "column");

    const addRow = (value: string, original: string | undefined, after?: ValueRow): ValueRow => {
      const row: ValueRow = { id: ids++, original, value };
      const now = [...rows.peek()];
      now.splice(after ? now.indexOf(after) + 1 : now.length, 0, row);
      rows.value = now;
      return row;
    };
    // A value's field focused once it is drawn
    const focusRow = (row: ValueRow | undefined) => {
      if (row) afterDrawn(() => fields.get(row.id)?.focus());
    };
    // A list kept: its values; a new one: the column's values to start from
    for (const value of list ?? present()) addRow(value, list ? value : undefined);

    // A formula of one's own: a source of the space read as one (=@projects), as any other
    let formula = keptFormula ?? "";
    const formulaHelpers = formulas?.fieldHelpers(() => table);

    // The values the formula gives, or why it gives none, as last shown
    const previewed = signal<readonly string[] | string | undefined>(undefined);
    const written = () => withEquals(formula.trim()).formula;
    const showPreview = () => {
      if (way.peek() !== "formula") return;
      previewed.value = this.preview(table, written(), formulas);
    };

    const save = () => {
      if (way.peek() === "column") {
        this.dialog?.close();
        void this.host.writeTable(this.host.tableFor(info.key) ?? info, (t) => this.withType(t, column, "choice"));
        return;
      }
      const listName = name.peek().trim().toLowerCase();
      const value = way.peek() === "list" ? undefined : written();
      const values = rows.peek();
      const why = this.validateName(table, listName, taken) ?? (value === undefined ? this.validateValues(values) : this.validateFormula(value, formulas));
      if (why) {
        batch(() => {
          note.value = why;
          problem.value = true;
        });
        return;
      }
      const listed = values.map((r) => r.value.trim()).filter((v) => v !== "");
      // Values renamed (a list of its own's): by what they were, their case ignored
      const renamed =
        value === undefined
          ? new Map(values.filter((r) => r.original !== undefined && r.value.trim() !== "" && r.value.trim() !== r.original).map((r) => [r.original!.toLowerCase(), r.value.trim()]))
          : new Map<string, string>();
      this.dialog?.close();
      void this.host.writeTable(this.host.tableFor(info.key) ?? info, (t) => this.written(t, column, was, kept, listName, value ?? writeChoiceList(listed), renamed));
    };

    // The ways as one row of segments (radio buttons, so the keys and a screen reader know them), what the one
    // picked does in a line under them
    const HINTS: Record<Way, string> = {
      column: "The editor offers the values the column has; nothing is checked. #choice",
      list: "Kept in this table: values not in it are marked, the column sorts in its order. A value renamed is renamed in the cells; one removed leaves its cells marked.",
      formula: "A formula's values (a list, or one column; a source of the space: =@projects): values not in them are marked, the column sorts in their order.",
    };
    // Why a way cannot be picked, shown (not only as a tooltip: a touch screen has none)
    const unstorable = storable ? undefined : "lists are kept in the table's metadata; turn on Store table metadata in the settings";
    const DISABLED: Record<Way, string | undefined> = { column: undefined, list: unstorable, formula: unstorable ?? (formulas ? undefined : FORMULAS_OFF) };
    const TITLES: Record<Way, string> = { column: "Column's values", list: "Own list", formula: "Formula" };
    // A list kept as a way that cannot be picked now (the formulas module off): the column's values, until Save
    if (DISABLED[way.peek()]) way.value = "column";
    const reasons = (Object.keys(DISABLED) as Way[]).filter((w) => DISABLED[w]).map((w) => `${TITLES[w]}: ${DISABLED[w]}.`);
    const pickWay = (value: Way) =>
      batch(() => {
        way.value = value;
        note.value = "";
        problem.value = false;
        showPreview();
      });

    // A value's row: its grip (dragged, or Alt+↑ ↓), its field, its remove
    const valueRow = (row: ValueRow) => {
      const move = (by: number, focus: HTMLElement) => {
        const now = [...rows.peek()];
        const i = now.indexOf(row);
        const j = i + by;
        if (j < 0 || j >= now.length) return;
        now.splice(i, 1);
        now.splice(j, 0, row);
        rows.value = now;
        // (Its element moved by Preact: the focus put back where it was, once drawn)
        afterDrawn(() => focus.focus());
      };
      return (
        // biome-ignore lint/a11y/noStaticElementInteractions: its keys those of its field and grip, caught as they bubble
        <div
          key={row.id}
          ref={(element) => void (element ? elements.set(row.id, element) : elements.delete(row.id))}
          class="swt-choices-row" data-testid="swt-choices-row"
          // Alt+↑ ↓ moves the value, from its field or its grip
          onKeyDown={(e) => {
            if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
            e.preventDefault();
            move(e.key === "ArrowUp" ? -1 : 1, e.target as HTMLElement);
          }}
        >
          {/* Dragged by its grip, left of its field (the field stays a field to type in) */}
          <button
            class="swt-choices-icon swt-choices-grip" data-testid="swt-choices-grip"
            type="button"
            title="Move (drag, or Alt+↑ ↓)"
            dangerouslySetInnerHTML={{ __html: ICONS.grip }}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              // (No text selected by the drag; the grip focused, so Alt+↑ ↓ then moves its value)
              e.preventDefault();
              const grip = e.currentTarget;
              const element = elements.get(row.id);
              const box = values;
              grip.focus();
              if (!element || !box) return;
              // (Where it was: put back there as it ends, the values drawn in the order let go in)
              const next = element.nextSibling;
              reorder(e, {
                element,
                base: "swt-choices",
                layer: this.dialog?.element,
                flow: "block",
                containers: () => [box],
                items: (container) => Array.from(container.querySelectorAll<HTMLElement>(":scope > .swt-choices-row")),
                // Let go: the value at its new place; cancelled (or let go where it was): the rows as the values are
                done: (to) => {
                  if (element.parentElement === box && element.nextSibling !== next) box.insertBefore(element, next);
                  if (to) {
                    const now = rows.peek().filter((one) => one !== row);
                    now.splice(to.index, 0, row);
                    rows.value = now;
                  }
                },
              });
            }}
          />
          <input
            ref={(field) => void (field ? fields.set(row.id, field) : fields.delete(row.id))}
            class="swt-choices-value" data-testid="swt-choices-value"
            spellcheck={false}
            aria-label="Value"
            value={row.value}
            onInput={(e) => void (row.value = e.currentTarget.value)}
            // Enter adds a value after this one
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.altKey) {
                e.preventDefault();
                focusRow(addRow("", undefined, row));
              }
            }}
          />
          <button
            class="swt-choices-icon"
            type="button"
            title={row.original === undefined ? "Remove" : "Remove (its cells stay, marked as not of the list)"}
            dangerouslySetInnerHTML={{ __html: ICONS.clear }}
            onClick={(e) => {
              e.preventDefault();
              const i = rows.peek().indexOf(row);
              const now = rows.peek().filter((one) => one !== row);
              rows.value = now;
              focusRow(now[i] ?? now[i - 1]);
            }}
          />
        </div>
      );
    };

    // The values the formula gives (or why none), as last shown
    const previewList = () => {
      const values = previewed.value;
      if (values === undefined) return null;
      if (typeof values === "string") return <span class="swt-choices-empty" data-testid="swt-choices-empty">{values}</span>;
      const more = values.length - SHOWN;
      return (
        <>
          {values.length ? (
            values.slice(0, SHOWN).map((value) => (
              <div class="swt-choices-row" data-testid="swt-choices-row">
                <span class="swt-choices-readonly" data-testid="swt-choices-readonly">{value}</span>
              </div>
            ))
          ) : (
            <span class="swt-choices-empty" data-testid="swt-choices-empty">No values</span>
          )}
          {more > 0 ? <span class="swt-choices-empty" data-testid="swt-choices-empty">{`… and ${more} more`}</span> : null}
        </>
      );
    };
    const body = () => {
      const now = way.value;
      const typed = name.value;
      const shown = previewed.value;
      return (
      <div class="swt-choices-form">
        <div class="swt-choices-ways" role="radiogroup" aria-label="Values">
          {(["column", "list", "formula"] as const).map((value) => (
            <label class="swt-choices-way" title={DISABLED[value] ?? HINTS[value]}>
              <input ref={(input) => void (input && now === value && (checkedWay = input))} type="radio" name="swt-choices-way" value={value} checked={now === value} disabled={DISABLED[value] !== undefined} onChange={() => pickWay(value)} />
              <span>{TITLES[value]}</span>
            </label>
          ))}
        </div>
        <p class="swt-choices-hint">{HINTS[now]}</p>
        <p class="swt-choices-hint" hidden={!reasons.length}>
          {reasons.join(" ")}
        </p>
        {/* The name and, under its field, the hashtag it makes: the field keeps its width as the name is typed */}
        <label class="swt-choices-label swt-choices-name-row" hidden={now === "column"}>
          <span>Name</span>
          <input
            ref={(field) => void (nameField = field)}
            class="swt-choices-name"
            data-testid="swt-choices-name"
            spellcheck={false}
            aria-label="Name of the list"
            value={typed}
            onInput={(e) => void (name.value = e.currentTarget.value)}
          />
          <span class="swt-choices-tag">{`#choice-${typed.trim().toLowerCase()}`}</span>
        </label>
        <div class="swt-choices-list" data-testid="swt-choices-list" hidden={now !== "list"}>
          <div class="swt-choices-label">Values</div>
          <div ref={(box) => void (values = box)} class="swt-choices-values" data-testid="swt-choices-values">
            {rows.value.map(valueRow)}
          </div>
          <div class="swt-choices-actions">
            <button
              class="swt-dialog-button" data-testid="swt-dialog-button"
              type="button"
              onClick={(e) => {
                e.preventDefault();
                focusRow(addRow("", undefined));
              }}
            >
              Add value
            </button>
            <button
              class="swt-dialog-button" data-testid="swt-dialog-button"
              type="button"
              title="Add the values the column has that the list has not"
              onClick={(e) => {
                e.preventDefault();
                const listed = new Set(rows.peek().map((r) => r.value.trim().toLowerCase()));
                batch(() => {
                  for (const value of present()) if (!listed.has(value.toLowerCase())) addRow(value, undefined);
                });
              }}
            >
              Take values from the column
            </button>
          </div>
        </div>
        <div class="swt-choices-part swt-choices-formula" hidden={now !== "formula"}>
          <div class="swt-choices-label">Formula</div>
          {formulaHelpers ? (
            <FormulaField
              helpers={formulaHelpers}
              value={keptFormula ?? ""}
              input={formulaInput}
              changed={(v) => {
                formula = v;
                showPreview();
              }}
              options={{ base: "swt", label: "Formula", focus: "formula", placeholder: "=@projects" }}
            />
          ) : (
            <span />
          )}
        </div>
        <div class="swt-choices-part swt-choices-preview" data-testid="swt-choices-preview" hidden={now !== "formula"}>
          <div class="swt-choices-label">
            Values
            <span class="swt-choices-count">{shown === undefined || typeof shown === "string" ? "" : `· ${shown.length}`}</span>
          </div>
          <div class="swt-choices-preview-values">{previewList()}</div>
        </div>
      </div>
      );
    };

    showPreview();
    // (Its buttons, and why it cannot be saved)
    const foot = () => (
      <div class="swt-choices-foot">
        <span class={problem.value ? "swt-dialog-note swt-choices-problem" : "swt-dialog-note"}>{note.value}</span>
        <button
          class="swt-dialog-button" data-testid="swt-dialog-button"
          type="button"
          onClick={(e) => {
            e.preventDefault();
            this.close();
          }}
        >
          Cancel
        </button>
        <button
          class="swt-dialog-primary" data-testid="swt-dialog-primary"
          type="button"
          onClick={(e) => {
            e.preventDefault();
            save();
          }}
        >
          Save
        </button>
      </div>
    );
    this.dialog = this.host.openDialog({
      title: "Choices",
      subtitle: columnName || undefined,
      className: "swt-choices-dialog",
      content: <Part part={body} />,
      footer: <Part part={foot} />,
      closed: () => {
        this.dialog = undefined;
      },
    });
    const first = rows.peek()[0];
    const focus = way.peek() === "list" ? ((first && fields.get(first.id)) ?? nameField) : way.peek() === "formula" ? formulaInput.current : checkedWay;
    (focus as HTMLElement | null | undefined)?.focus({ preventScroll: true });
  }

  /** The values a list's formula gives the table now (as the column will check them), or why it gives none */
  private preview(table: TableModel, formula: string, formulas: FormulasOffer | undefined): readonly string[] | string {
    if (!formulas) return `No values: ${FORMULAS_OFF}`;
    if (formula.trim() === "=" || formula.trim() === "=@") return "Type a formula";
    const read = this.read(table, formula);
    return read.values ?? `The column checks nothing: its formula ${read.problem ?? "gives no values"}`;
  }

  /** Why a list cannot be named so, or undefined */
  private validateName(table: TableModel, name: string, taken: readonly string[]): string | undefined {
    if (!LIST_NAME_RE.test(name)) return "A list's name is lower case letters (a to z) and digits, words joined by dashes, starting with a letter.";
    if (taken.includes(name)) return `The table has a list named ${name} already.`;
    if (!this.host.canStore(table, listKey(name))) return "Lists are kept in the table's metadata: turn on Store table metadata in the settings to save one.";
    return undefined;
  }

  /** Why a list of its own's values cannot be saved so, or undefined */
  private validateValues(rows: readonly ValueRow[]): string | undefined {
    const seen = new Set<string>();
    for (const row of rows) {
      const value = row.value.trim().toLowerCase();
      if (value === "") continue;
      if (seen.has(value)) return `"${row.value.trim()}" is in the list twice.`;
      seen.add(value);
    }
    return seen.size ? undefined : "The list has no values.";
  }

  /** Why a list's formula cannot be saved so (none typed, one that does not read), or undefined: one giving no values now may later */
  private validateFormula(formula: string, formulas: FormulasOffer | undefined): string | undefined {
    if (!formulas) return `The list's formula: ${FORMULAS_OFF}.`;
    if (formula.trim() === "=" || formula.trim() === "=@") return "Type a formula.";
    return formulas.validate(formula);
  }

  /**
   * The table with the list saved (`value`: its values as stored, or its
   * formula): under its name (the one it had gone), the headers of the columns
   * that took it (and the column's own) naming it, the values renamed in their
   * cells (but a cell a feature computes: a formula's)
   */
  private written(t: TableModel, column: number, was: string | undefined, kept: boolean, name: string, value: string, renamed: ReadonlyMap<string, string>): TableModel {
    let table = t;
    if (was !== undefined && kept && was !== name) table = this.host.withAttribute(table, listKey(was), undefined);
    table = this.host.withAttribute(table, listKey(name), value);
    const columns = table.columns.flatMap((_, c) => (c === column || (was !== undefined && choiceListOf(this.host.columnHashtags(table, c)) === was) ? [c] : []));
    for (const c of columns) {
      table = this.withType(table, c, `choice-${name}`);
      if (!renamed.size) continue;
      for (let r = 1; r <= table.rows.length; r++) {
        const cell = table.rows[r - 1]!.cells[c];
        const to = cell && renamed.get(cell.content.trim().toLowerCase());
        // (Its attributes kept: a formula's cell is left, a feature computes it)
        if (cell && to !== undefined && !this.host.cellKeptBy(cell)) table = withContentAt(table, r, c, to);
      }
    }
    return table;
  }
}
