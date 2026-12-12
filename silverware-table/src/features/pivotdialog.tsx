// The pivot module's dialog: a pivot's fields picked (its source, what
// groups its rows and columns, its values, which rows count, its order, its
// totals) with the pivot it makes shown under them as they change, from the
// same calculation that writes it (the module's `preview`). A source on
// another page is picked by its page, whose tables the module reads
// (`readPage`), and the dialog says what such a pivot does not do. It edits Fields
// (pivot/fields.ts) and knows nothing of tables or writing: Insert (Save)
// hands the module the definition. The dialog is the core's (ModelHost.openDialog).
//
// Drawn by Preact once, from its state (the fields as last picked, what was read of other pages, the preview as last
// calculated: signals its parts read; docs/silverware-preact.md, *State in an island*). A formula typed changes the
// fields, its preview calculated once typing pauses; what the form is made of (a formula's row or the conditions, the
// order's choices) is the fields' as last picked (`drawn`), so a field typed in stays while it is emptied.
import { batch, signal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import { useLayoutEffect } from "preact/hooks";
import { afterDrawn } from "../../../shared/afterdrawn.ts";
import { Part } from "../../../shared/part.tsx";
import { columnKey } from "../../../shared/table/columns.ts";
import type { Dialog, ModelHost } from "../core/feature.ts";
import { type PivotDefinition, type Show, SHOWS, sourceRef, sourceText, type Totals } from "../pivot/definition.ts";
import {
  type Condition,
  definitionOf,
  type Fields,
  FUNCTION_LABELS,
  FUNCTIONS,
  type Fn,
  type GroupField,
  GROUPING_LABELS,
  GROUPINGS,
  type Grouping,
  groupText,
  OPERATOR_LABELS,
  OPERATORS,
  type Operator,
  SHOW_LABELS,
  type ValueField,
  valueFormula,
  valueText,
} from "../pivot/fields.ts";
import type { Calculated } from "../calculated/index.ts";

/** A table a pivot can summarize, by its name, its columns' names */
type Source = { readonly name: string; readonly columns: readonly string[] };

export type PivotDialogOptions = {
  // The page's tables a pivot can summarize
  readonly sources: readonly Source[];
  // The sources of the space (by their names, without @), a group of their own
  readonly spaceSources?: readonly Source[];
  // Another page's, read, or why there are none; without it no other page is offered
  readonly readPage?: (page: string) => Promise<readonly Source[] | string>;
  // The space's other pages, offered as one is typed
  readonly pages?: () => Promise<readonly string[]>;
  readonly fields: Fields;
  // The pivot the definition makes, or why it makes none
  readonly preview: (definition: PivotDefinition) => Calculated | string;
  readonly submit: (definition: PivotDefinition) => void;
  readonly submitLabel: string;
  // Why it cannot be submitted at all (the metadata setting off)
  readonly blocked?: string;
  // What it says first, above its fields (a module it needs off)
  readonly notice?: string;
};

// What the preview shows of a pivot, and where it is too large to be read as a table
const PREVIEW_ROWS = 20;
const PREVIEW_COLUMNS = 8;
const LARGE_COLUMNS = 30;
const LARGE_ROWS = 500;

// The Source's choice of another page, apart from the page's tables' names
const ANOTHER = "\u0000another";
const ANOTHER_NOTE = "On another page: the pivot is not written anew as that page changes. Once SilverBullet has indexed it, Refresh pivot in the pivot's toolbar is highlighted where the pivot is out of date.";

/** A select's choices, its value and what a choice picked does; `kept`: its element, by its focus key (`aria`) */
function Select<T extends string>({ values, label, value, changed, aria, kept }: { readonly values: readonly T[]; readonly label: (v: T) => string; readonly value: string; readonly changed: (v: T) => void; readonly aria: string; readonly kept: (focus: string) => (element: HTMLElement | null) => void }) {
  return (
    <select ref={kept(aria)} aria-label={aria} data-focus={aria} value={value} onChange={(event) => changed(event.currentTarget.value as T)}>
      {values.map((v) => (
        <option value={v}>{label(v)}</option>
      ))}
    </select>
  );
}

export function openPivotDialog(host: ModelHost, options: PivotDialogOptions): Dialog {
  const doc = host.doc;
  // The fields as they are, typed ones too (the form drawn from them as anything else draws it)
  let fields: Fields = options.fields;
  // The fields as last picked (not typed): what the form is made of
  const drawn = signal<Fields>(fields);
  // The form's elements that take the focus, by their focus key (`data-focus`): where one goes as the form is drawn, the
  // one of its key taking its place takes the focus
  const focusable = new Map<string, HTMLElement>();
  const kept = (focus: string) => (element: HTMLElement | null) => void (element && focusable.set(focus, element));
  const focusOn = (focus: string) => {
    const element = focusable.get(focus);
    if (element?.isConnected) element.focus();
  };
  // The page of a source on another page, as picked ("" while none is typed yet); undefined: a source of this page
  // (No source and none of this page to pick: one of another page's)
  // (The page as typed in its field and not yet left, kept through a drawing meanwhile; undefined: as picked)
  let pageTyped: string | undefined;
  let otherPage = options.readPage ? (sourceRef(fields.source).page ?? (!fields.source && !options.sources.length && !options.spaceSources?.length ? "" : undefined)) : undefined;
  // Other pages' sources as read (or why there are none; a new map as one is read), those being read
  const read = signal<ReadonlyMap<string, readonly Source[] | string>>(new Map());
  const reading = new Set<string>();
  let closed = false;
  // The fields as they are taken as picked: the form is drawn from them, the preview with it (the field focused kept: `Form`)
  const takeFields = () =>
    batch(() => {
      drawn.value = fields;
      showPreview();
    });
  const readOther = (page: string) => {
    if (!page || read.peek().has(page) || reading.has(page) || !options.readPage) return;
    reading.add(page);
    void options.readPage(page).catch((): string => `${page} could not be read`).then((sources) => {
      reading.delete(page);
      if (closed) return;
      read.value = new Map(read.peek()).set(page, sources);
      // A page picked: its first table, until another is picked
      if (otherPage === page && !fields.source && typeof sources !== "string" && sources[0]) fields = { ...fields, source: sourceText({ page, name: sources[0].name }) };
      takeFields();
    });
  };
  // A list's source by its name, ignoring case
  const named = (list: readonly Source[] | string | undefined, name: string) => (typeof list === "object" ? list.find((s) => s.name.toLowerCase() === name.toLowerCase()) : undefined);
  const columnsOf = () => {
    const ref = sourceRef(fields.source);
    return named(ref.space ? options.spaceSources : ref.page === undefined ? options.sources : read.value.get(ref.page), ref.name)?.columns ?? [];
  };
  // A list's names, the one written first where none of them is (a table gone, renamed), as a column is offered
  const withWritten = (names: readonly string[], written: string) => (!written || names.some((n) => n.toLowerCase() === written.toLowerCase()) ? names : [written, ...names]);
  // The space's pages, as the page is typed (read once)
  const pages = signal<readonly string[]>([]);
  let pagesRead = false;

  // The preview as last calculated, the submit button's state with it
  const shown = signal<Calculated | string>("");
  const submitDisabled = signal(false);
  const submitTitle = signal("");

  // A column of the source, as the definition writes it (its name or its key, as formulas write them): picked by its header's name;
  // one the source has not (renamed in its markdown) offered as it is written
  const columnSelect = (value: string, changed: (column: string) => void, aria: string) => {
    const columns = columnsOf();
    const found = columns.find((c) => c === value) ?? columns.find((c) => columnKey(c) === columnKey(value));
    return <Select values={found ? columns : [value, ...columns]} label={(c) => c} value={found ?? value} changed={changed} aria={aria} kept={kept} />;
  };
  const remove = (run: () => void) => (
    <button
      class="swt-pivot-remove"
      type="button"
      title="Remove"
      aria-label="Remove"
      onClick={(event) => {
        event.preventDefault();
        run();
      }}
    >
      ×
    </button>
  );
  const add = (label: string, run: () => void) => (
    <button
      class="swt-pivot-add"
      type="button"
      onClick={(event) => {
        event.preventDefault();
        run();
      }}
    >{`+ ${label}`}</button>
  );
  const fx = (run: () => void) => (
    <button
      class="swt-pivot-formula"
      type="button"
      title="Write it as a formula"
      onClick={(event) => {
        event.preventDefault();
        run();
      }}
    >
      fx
    </button>
  );
  const set = (next: Partial<Fields>) => {
    // (A source set: the page as typed is the one it was set by, or none of it holds any more)
    if (next.source !== undefined) pageTyped = undefined;
    fields = { ...fields, ...next };
    takeFields();
  };
  const replaced = <T,>(list: readonly T[], i: number, item: T) => list.map((x, j) => (j === i ? item : x));
  // A list's item i moved one place up (-1) or down (1): what groups the rows, the columns, the values in that order
  const moved = <T,>(list: readonly T[], i: number, by: -1 | 1): T[] => {
    const out = [...list];
    [out[i], out[i + by]] = [out[i + by]!, out[i]!];
    return out;
  };
  const orderButtons = (key: "rows" | "columns" | "values", i: number, aria: string) => {
    const count = fields[key].length;
    if (count < 2) return null;
    const step = (by: -1 | 1, text: string, title: string) => (
      <button
        class="swt-pivot-move"
        type="button"
        title={title}
        aria-label={`${aria} ${title.toLowerCase()}`}
        ref={kept(`${aria} ${title}`)}
        data-focus={`${aria} ${title}`}
        disabled={by === -1 ? i === 0 : i === count - 1}
        onClick={(event) => {
          event.preventDefault();
          set({ [key]: moved(fields[key] as readonly unknown[], i, by) } as Partial<Fields>);
        }}
      >
        {text}
      </button>
    );
    return (
      <span class="swt-pivot-order">
        {step(-1, "↑", "Move up")}
        {step(1, "↓", "Move down")}
      </span>
    );
  };
  // A value changed or removed; the rows sorted by it still sorted by it, as it is written now (a function, a column, a share changed)
  const valueChanged = (i: number, f: ValueField | undefined): Partial<Fields> => {
    const was = valueText(fields.values[i]!).trim().toLowerCase();
    const now = f && valueText(f);
    return {
      values: f ? replaced(fields.values, i, f) : fields.values.filter((_, j) => j !== i),
      sort: now ? fields.sort.map((key) => (key.by.trim().toLowerCase() === was ? { ...key, by: now } : key)) : fields.sort,
    };
  };
  // A formula's field: its text the fields', typed without drawing the form anew, its preview once typing pauses
  const formulaInput = (value: string, aria: string, focus: string, typed: (text: string) => void, placeholder?: string) => (
    <input
      ref={kept(focus)}
      type="text"
      placeholder={placeholder}
      aria-label={aria}
      data-focus={focus}
      value={value}
      onInput={(event) => {
        typed(event.currentTarget.value);
        previewSoon();
      }}
    />
  );

  // A group: a column and how it is grouped, or its formula as text
  const groupRow = (key: "rows" | "columns", i: number, aria: string) => {
    const field = fields[key][i]!;
    const change = (f: GroupField | undefined) => set({ [key]: f ? replaced(fields[key], i, f) : fields[key].filter((_, j) => j !== i) } as Partial<Fields>);
    const order = orderButtons(key, i, aria);
    if ("formula" in field) {
      return (
        <div class="swt-pivot-row">
          {formulaInput(field.formula, `${aria} formula`, `${aria} formula`, (formula) => (fields = { ...fields, [key]: replaced(fields[key], i, { formula }) }))}
          {order}
          {remove(() => change(undefined))}
        </div>
      );
    }
    const group = field;
    return (
      <div class="swt-pivot-row">
        {columnSelect(group.column, (column) => change({ column, grouping: group.grouping }), `${aria} column`)}
        <Select values={GROUPINGS} label={(g) => GROUPING_LABELS[g]} value={group.grouping} changed={(grouping: Grouping) => change({ column: group.column, grouping })} aria={`${aria} grouping`} kept={kept} />
        {fx(() => change({ formula: groupText(group) }))}
        {order}
        {remove(() => change(undefined))}
      </div>
    );
  };
  // How a value shows: a share of a row's or a column's total only where columns are grouped (else the row's is the value itself, the column's all rows')
  const showSelect = (field: ValueField, change: (f: ValueField) => void, i: number) => {
    const shows = fields.columns.length ? SHOWS : SHOWS.filter((s) => s === "" || s === "total" || s === field.show);
    return <Select values={shows} label={(s) => SHOW_LABELS[s]} value={field.show} changed={(show: Show) => change({ ...field, show })} aria={`Value ${i + 1} shown`} kept={kept} />;
  };
  // A value: a function of a column, or its formula as text; as calculated or its share of a total
  const valueRow = (field: ValueField, i: number) => {
    const change = (f: ValueField | undefined) => set(valueChanged(i, f));
    const order = orderButtons("values", i, `Value ${i + 1}`);
    if ("formula" in field) {
      return (
        <div class="swt-pivot-row">
          {formulaInput(field.formula, "Value formula", `value ${i} formula`, (formula) => (fields = { ...fields, ...valueChanged(i, { ...fields.values[i]!, formula }) }))}
          {showSelect(field, (f) => change({ ...f, formula: (fields.values[i] as { formula: string }).formula }), i)}
          {order}
          {remove(() => change(undefined))}
        </div>
      );
    }
    return (
      <div class="swt-pivot-row">
        <Select values={FUNCTIONS} label={(f) => FUNCTION_LABELS[f]} value={field.fn} changed={(fn: Fn) => change({ ...field, fn })} aria={`Value ${i + 1} function`} kept={kept} />
        <span class="swt-pivot-of">of</span>
        {columnSelect(field.column, (column) => change({ ...field, column }), `Value ${i + 1} column`)}
        {showSelect(field, change, i)}
        {fx(() => change({ formula: valueFormula(field), show: field.show }))}
        {order}
        {remove(() => change(undefined))}
      </div>
    );
  };
  // A condition: a column, an operator, a value typed
  const conditionRow = (condition: Condition, i: number) => {
    // (As it is now: its value may have been typed since it was drawn)
    const now = () => fields.conditions[i]!;
    return (
      <div class="swt-pivot-row">
        {columnSelect(condition.column, (column) => set({ conditions: replaced(fields.conditions, i, { ...now(), column }) }), `Condition ${i + 1} column`)}
        <Select values={OPERATORS} label={(o) => OPERATOR_LABELS[o]} value={condition.op} changed={(op: Operator) => set({ conditions: replaced(fields.conditions, i, { ...now(), op }) })} aria={`Condition ${i + 1} operator`} kept={kept} />
        {formulaInput(
          condition.value,
          `Condition ${i + 1} value`,
          `condition ${i} value`,
          (value) => (fields = { ...fields, conditions: replaced(fields.conditions, i, { ...now(), value }) }),
          condition.op === "matches" ? "a pattern: ^EU-\\d+" : "value",
        )}
        {remove(() => set({ conditions: fields.conditions.filter((_, j) => j !== i) }))}
      </div>
    );
  };
  const section = (title: string, hint: string, children: ComponentChildren) => (
    <div class="swt-pivot-section">
      <div class="swt-pivot-label">
        <span class="swt-pivot-name">{title}</span>
        <span class="swt-pivot-hint">{hint}</span>
      </div>
      <div class="swt-pivot-fields">{children}</div>
    </div>
  );
  const toggle = (label: string, on: boolean, changed: (on: boolean) => void) => (
    <label class="swt-pivot-toggle">
      <input ref={kept(label)} type="checkbox" data-focus={label} checked={on} onChange={(event) => changed(event.currentTarget.checked)} />
      {label}
    </label>
  );

  // The table summarized: one of the page's, a source of the space (@tasks), or of another page (its page typed, then one of
  // its tables), said what that does not do
  const sourceSection = () => {
    const space = (options.spaceSources ?? []).map((s) => sourceText({ name: s.name, space: true }));
    const tables = options.sources.map((s) => s.name);
    // The source written where none of the lists has it (a table gone, renamed), first
    const listed = [...tables, ...space];
    const written = otherPage === undefined && fields.source && !listed.some((n) => n.toLowerCase() === fields.source.toLowerCase()) ? [fields.source] : [];
    const group = (label: string, values: readonly string[]) =>
      values.length ? (
        <optgroup label={label}>
          {values.map((v) => (
            <option value={v}>{v}</option>
          ))}
        </optgroup>
      ) : null;
    const picked = (
      <select
        ref={kept("Source")}
        aria-label="Source"
        data-focus="Source"
        value={otherPage === undefined ? fields.source : ANOTHER}
        onChange={(event) => {
          const value = event.currentTarget.value;
          otherPage = value === ANOTHER ? "" : undefined;
          pageTyped = undefined;
          set({ source: value === ANOTHER ? "" : value });
          // (Its page's field, once drawn)
          if (value === ANOTHER) afterDrawn(() => focusOn("source page"));
        }}
      >
        {written.map((v) => (
          <option value={v}>{v}</option>
        ))}
        {group("Tables of this page", tables)}
        {group("Sources of the space", space)}
        {options.readPage ? <option value={ANOTHER}>Another page…</option> : null}
      </select>
    );
    if (otherPage === undefined) return section("Source", "The table summarized", picked);
    const page = otherPage;
    if (!pagesRead && options.pages) {
      pagesRead = true;
      void options.pages().then(
        (all) => {
          if (!closed) pages.value = all;
        },
        // (No list offered: the page is typed as it is)
        () => undefined,
      );
    }
    const sources = read.value.get(page);
    const table = !page ? null : typeof sources === "object" ? (
      <Select values={withWritten(sources.map((s) => s.name), sourceRef(fields.source).name)} label={(n) => n} value={sourceRef(fields.source).name} changed={(name) => set({ source: sourceText({ page, name }) })} aria="Source table" kept={kept} />
    ) : (
      <span class="swt-pivot-hint">{sources ?? "Reading…"}</span>
    );
    readOther(page);
    return section(
      "Source",
      "The table summarized",
      <>
        {picked}
        <div class="swt-pivot-row">
          <input
            ref={kept("source page")}
            type="text"
            list="swt-pivot-pages"
            placeholder="Page"
            aria-label="Source page"
            data-focus="source page"
            value={pageTyped ?? page}
            onInput={(event) => void (pageTyped = event.currentTarget.value)}
            onChange={(event) => {
              pageTyped = undefined;
              const typed = event.currentTarget.value.trim();
              if (typed === otherPage) return;
              otherPage = typed;
              readOther(typed);
              // A page read before: its first table at once, as one read now gets it once read
              const known = read.peek().get(typed);
              set({ source: typeof known === "object" && known[0] ? sourceText({ page: typed, name: known[0].name }) : "" });
            }}
          />
          <datalist id="swt-pivot-pages">
            {pages.value.map((p) => (
              <option value={p} />
            ))}
          </datalist>
          {table}
        </div>
        <p class="swt-pivot-info" data-testid="swt-pivot-info">{ANOTHER_NOTE}</p>
      </>,
    );
  };

  // The form, from the fields as last picked; what had the focus as it is drawn and went with its element has the one of
  // its key in its place take it. A component of no props reading signals is drawn again only as they change (not as
  // the body is, for its preview): what it reads that is no signal (`fields`, `otherPage`) changes only with `drawn`
  // (`set`, `takeFields`), `read` or `pages`, so a change of state it shows must keep to that
  function Form() {
    const shape = drawn.value;
    const focused = (doc.activeElement as HTMLElement | null)?.dataset?.focus;
    useLayoutEffect(() => {
      if (focused && !(doc.activeElement as HTMLElement | null)?.dataset?.focus) focusOn(focused);
    });
    const columns = columnsOf();
    const first = columns[0] ?? "";
    const groups = (key: "rows" | "columns", aria: string) => fields[key].map((_, i) => groupRow(key, i, `${aria} ${i + 1}`));
    const sortKeys = ["", ...shape.rows.map(groupText), ...shape.values.map(valueText)];
    const sort = shape.sort[0];
    return (
      <div class="swt-pivot-form" data-testid="swt-pivot-form">
        {sourceSection()}
        {section(
          "Rows",
          "A row for each value of",
          <>
            {groups("rows", "Row")}
            {add("Group rows", () => set({ rows: [...fields.rows, { column: first, grouping: "" }] }))}
          </>,
        )}
        {section(
          "Columns",
          "A column for each value of (optional)",
          <>
            {groups("columns", "Column")}
            {fields.columns.length ? null : add("Group columns", () => set({ columns: [{ column: first, grouping: "" }] }))}
          </>,
        )}
        {section(
          "Values",
          "What each shows",
          <>
            {fields.values.map((v, i) => valueRow(v, i))}
            {add("Value", () => set({ values: [...fields.values, { fn: "SUM", column: columns.find((c) => c !== first) ?? first, show: "" }] }))}
          </>,
        )}
        {section(
          "Only rows where",
          shape.where ? "A formula of one row" : "Its conditions",
          <>
            {shape.where ? (
              <div class="swt-pivot-row">
                {formulaInput(fields.where ?? "", "Condition formula", "where", (where) => (fields = { ...fields, where }))}
                {remove(() => set({ where: undefined }))}
              </div>
            ) : (
              fields.conditions.map(conditionRow)
            )}
            {fields.conditions.length > 1 ? (
              <Select values={["all", "any"]} label={(m) => (m === "all" ? "All of them hold" : "Any of them holds")} value={fields.any ? "any" : "all"} changed={(m) => set({ any: m === "any" })} aria="Conditions" kept={kept} />
            ) : null}
            {shape.where ? null : add("Condition", () => set({ conditions: [...fields.conditions, { column: first, op: "=", value: "" }] }))}
          </>,
        )}
        {section(
          "Order",
          "The rows sorted by",
          <div class="swt-pivot-row">
            <Select values={sortKeys} label={(k) => k || "their groups"} value={sort?.by ?? ""} changed={(by) => set({ sort: by ? [{ by, descending: sort?.descending ?? false }] : [] })} aria="Sort by" kept={kept} />
            {sort ? <Select values={["asc", "desc"]} label={(d) => (d === "asc" ? "ascending" : "descending")} value={sort.descending ? "desc" : "asc"} changed={(d) => set({ sort: [{ by: sort.by, descending: d === "desc" }] })} aria="Sort direction" kept={kept} /> : null}
          </div>,
        )}
        {section(
          "Totals",
          "",
          <div class="swt-pivot-row">
            {toggle("Total row", hasRow(fields.totals), (on) => set({ totals: totals(on, hasColumn(fields.totals)) }))}
            {fields.columns.length ? toggle("Total column", hasColumn(fields.totals), (on) => set({ totals: totals(hasRow(fields.totals), on) })) : null}
          </div>,
        )}
      </div>
    );
  }

  // The pivot as it would be written, its first rows and columns; why there is none; where it would be large
  function showPreview(): void {
    const definition = definitionOf(fields);
    const made = !definition.source.trim()
      ? "Pick the table summarized"
      : definition.values.length && (definition.rows.length || definition.columns.length)
        ? options.preview(definition)
        : "Pick what groups the rows and a value";
    const problem = options.blocked ?? (typeof made === "string" ? made : undefined);
    batch(() => {
      shown.value = made;
      submitDisabled.value = !!problem;
      submitTitle.value = problem ?? "";
    });
  }
  const preview = () => {
    const made = shown.value;
    if (typeof made === "string") return <p class="swt-pivot-none">{made}</p>;
    const rows = made.body.length;
    const columns = made.columns.length;
    // A grouping that makes too many columns (dates as they are): what would help
    const date = fields.columns.find((f): f is { column: string; grouping: Grouping } => "column" in f && f.grouping === "");
    const large = columns > LARGE_COLUMNS || rows > LARGE_ROWS;
    return (
      <>
        {large ? (
          <p class="swt-pivot-warning">
            {`A pivot of ${columns} columns and ${rows} rows: large to write into the page, and written anew with each edit of its source.`}
            {date && columns > LARGE_COLUMNS ? (
              <button
                class="swt-pivot-add"
                type="button"
                onClick={(event) => {
                  event.preventDefault();
                  set({ columns: [{ column: date.column, grouping: "yearMonth" }] });
                }}
              >{`Group ${date.column} by month`}</button>
            ) : null}
          </p>
        ) : null}
        <div class="swt-pivot-scroll">
          <table class="swt-pivot-table" data-testid="swt-pivot-table">
            <thead>
              <tr>
                {made.columns.slice(0, PREVIEW_COLUMNS).map((c) => (
                  <th>{c.header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {made.body.slice(0, PREVIEW_ROWS).map((row) => (
                <tr>
                  {row.slice(0, PREVIEW_COLUMNS).map((cell, i) => (
                    <td class={made.columns[i]?.numeric ? "swt-pivot-number" : undefined}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p class="swt-pivot-size">{`${rows} ${rows === 1 ? "row" : "rows"} × ${columns} ${columns === 1 ? "column" : "columns"}${rows > PREVIEW_ROWS || columns > PREVIEW_COLUMNS ? ", the first shown" : ""}`}</p>
      </>
    );
  };

  // A formula typed: the preview once typing pauses
  let typing: ReturnType<typeof setTimeout> | undefined;
  const previewSoon = () => {
    clearTimeout(typing);
    typing = setTimeout(showPreview, 150);
  };

  let dialog: Dialog | undefined;
  // (The large pivot's question open: a second Write asks nothing more)
  let asking = false;
  const submit = () => {
    const definition = definitionOf(fields);
    if (submitDisabled.peek()) return;
    const made = options.preview(definition);
    const write = () => {
      dialog?.close();
      options.submit(definition);
    };
    if (typeof made === "string" || (made.columns.length <= LARGE_COLUMNS && made.body.length <= LARGE_ROWS)) return write();
    // (Asked as every question is: the platform's own dialog, once at a time; the dialog left open where declined)
    if (asking) return;
    asking = true;
    void host
      .confirm(`The pivot has ${made.columns.length} columns and ${made.body.length} rows. Write it into the page all the same?`)
      .catch(() => false)
      .then((yes) => {
        asking = false;
        if (yes && dialog?.element.isConnected) write();
      });
  };
  showPreview();
  const body = () => (
    <div class="swt-pivot">
      {options.notice ? <p class="swt-pivot-warning">{options.notice}</p> : null}
      <Form />
      <div class="swt-pivot-label swt-pivot-preview-title">Preview</div>
      <div class="swt-pivot-preview">{preview()}</div>
    </div>
  );
  // (Disabled with why as the preview says)
  const submitButton = () => (
    <button class="swt-dialog-primary" data-testid="swt-dialog-primary" type="button" disabled={submitDisabled.value} title={submitTitle.value} onClick={submit}>
      {options.submitLabel}
    </button>
  );
  dialog = host.openDialog({
    title: "Pivot table",
    subtitle: "A summary of a table, written into the page and calculated anew as the table changes",
    className: "swt-pivot-dialog",
    content: <Part part={body} />,
    footer: (
      <div class="swt-pivot-foot">
        <span class="swt-pivot-note">{options.blocked ?? ""}</span>
        <button class="swt-dialog-button" data-testid="swt-dialog-button" type="button" onClick={() => dialog?.close()}>
          Cancel
        </button>
        <Part part={submitButton} />
      </div>
    ),
    closed: () => {
      closed = true;
      clearTimeout(typing);
    },
  });
  return dialog;
}

const hasRow = (t: Totals) => t === "both" || t === "row";
const hasColumn = (t: Totals) => t === "both" || t === "column";
const totals = (row: boolean, column: boolean): Totals => (row && column ? "both" : row ? "row" : column ? "column" : "none");
