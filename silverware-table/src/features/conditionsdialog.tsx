// The conditional formatting module's dialog: a table's rules in the order
// they apply, each a line (where, which cells, how they look, a sample), the
// one picked edited in place under its line (no dialog over the dialog). Its
// fields are made from the definitions' params (ParamSpec): a number, a
// choice, a text, a pattern (checked as typed), a color (the palette's
// swatches or one picked), a switch, a style (fill, text color, bold, italic,
// underline, strikethrough) and a list of rows of them. A change shows in the
// open rule's sample (the table's own cells); the table shows the rules as
// they are when the dialog is put aside (`preview`: repainting a large table
// on every change cost more than the dialog over it showed of it), and keeps
// them shown back in the dialog; Save writes them, Cancel and Esc leave the
// table as it was. It knows nothing of tables or writing: the module gives it
// the rules and takes them back.
//
// Drawn by Preact inside Silverware Core's dialog (docs/silverware-preact.md, its step 4): its state (the rules, the
// one open, the preview, what was shown in the table and saved) is the dialog's own, apart from the components, which
// draw it; a change draws what it changed, every other element kept, the focus with it. A formula's field is
// shared/formulafield.tsx' `FormulaField`, its text the browser's.
import { batch, type Signal, signal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import type { Dialog, ModelHost } from "../core/feature.ts";
import {
  allConditions,
  allFormats,
  cellOf,
  type Color,
  conditionNamed,
  evaluateRules,
  formatNamed,
  isPaletteName,
  isUnread,
  PALETTE_NAMES,
  type ParamSpec,
  type ParamSpecs,
  type Params,
  readParams,
  type Ref,
  type Rule,
  type RuleScope,
  type StoredRule,
  storedParams,
  type Style,
  styleLook,
} from "../conditions/index.ts";
import { parseFilter } from "../../../shared/filter.ts";
import { FormulaField as TypedFormula, type FormulaHelpers } from "../../../shared/formulafield.tsx";
import { Button } from "../../../shared/button.tsx";
import { isRecord } from "../../../shared/objects.ts";

/** A column a rule may apply to: its place and its name */
export type ScopeColumn = { readonly column: number; readonly name: string };

/** A rule on the table's own cells: a line of a sample for each of its ranges, how many cells it formats of how many */
export type RuleSample = {
  readonly lines: readonly { readonly label?: string; readonly cells: readonly { readonly text: string; readonly style?: Style }[] }[];
  // Ranges past those shown (columns)
  readonly more: number;
  readonly formatted: number;
  readonly total: number;
};

export type ConditionsDialogOptions = {
  readonly title: string;
  readonly columns: readonly ScopeColumn[];
  // The table's named rows (a row's scope)
  readonly rows: readonly string[];
  readonly rules: readonly StoredRule[];
  // A rule added as the dialog opens, its editor open (a quick rule of a column's menu)
  readonly added?: Rule;
  // The rules shown in the table as they are now (the dialog put aside); undefined: as written again
  readonly preview: (rules: readonly StoredRule[] | undefined) => void;
  readonly save: (rules: readonly StoredRule[]) => void;
  // How a rule looks on the table's own cells (the rule alone): the preview under its editor
  readonly sample?: (rule: Rule) => RuleSample | undefined;
  // Help while a formula param is typed; none: a plain text field
  readonly formulas?: FormulaHelpers;
  // Why it cannot be saved (the metadata setting off)
  readonly blocked?: string;
};

const NONE = "";
// The group of a definition without a category
const OTHER = "Other";

/** A swatch's text: what a sample shows */
const SAMPLE = "Aa 12";

// The numbers a strip samples a format at (0 to 100): a part for each run of the same look
const STRIP_STEPS = 11;

/** How long after the rule edited last changes its sample in the dialog is drawn anew (typing does not redraw it on every key) */
export const SAMPLE_DELAY_MS = 150;

/** The dialog's state, drawn by its components */
type State = {
  readonly rules: Signal<StoredRule[]>;
  // The rule whose editor is open; -1: none
  readonly open: Signal<number>;
  // Counts the changes not typed (a pick, a press, a rule moved): a field keeps the text typed in it until the next,
  // then shows its rule's value, as the list drawn anew from the rules showed it
  readonly epoch: Signal<number>;
  // The open rule on the table's own cells, as last sampled; undefined: no cells to show
  readonly preview: Signal<RuleSample | undefined>;
};

/** What a param's field changes: its value, `typing` true while text is typed */
type Changed = (value: unknown, typing: boolean) => void;

export function openConditionsDialog(host: ModelHost, options: ConditionsDialogOptions): Dialog {
  const doc = host.doc;
  // The rules as the dialog opened with them: every change makes a new list (so none, as long as it is this one)
  const opened: StoredRule[] = [...options.rules, ...(options.added ? [options.added] : [])];
  const state: State = {
    rules: signal(opened),
    open: signal(options.added ? opened.length - 1 : -1),
    epoch: signal(0),
    preview: signal(undefined),
  };
  let saved = false;

  // ---- shown in the table: as the dialog is put aside ----------------------------------
  // Whether the table shows the rules being edited (taken back unless they are saved)
  let previewed = false;
  const peeked = (on: boolean) => {
    const rules = state.rules.peek();
    // Nothing changed (or added): the table shows the rules as written already, nothing to repaint now or on Cancel
    if (!on || (rules === opened && !options.added && !previewed)) return;
    options.preview(rules);
    previewed = true;
  };

  // ---- the open rule's preview on the table's own cells ----------------------------------------
  const fillSample = () => {
    const rule = state.rules.peek()[state.open.peek()];
    state.preview.value = rule && !isUnread(rule) ? options.sample?.(rule) : undefined;
  };
  let sampling: ReturnType<typeof setTimeout> | undefined;
  const sampleSoon = () => {
    clearTimeout(sampling);
    sampling = setTimeout(fillSample, SAMPLE_DELAY_MS);
  };

  // ---- changes ----------------------------------------------------------------------------
  // A change not typed: the rules and the one open, the open rule's preview at once
  const changed = (rules: StoredRule[], open: number) =>
    batch(() => {
      state.rules.value = rules;
      state.open.value = open;
      state.epoch.value++;
      if (open >= 0 && options.sample) fillSample();
    });
  const set = (i: number, rule: StoredRule) =>
    changed(
      state.rules.peek().map((r, j) => (j === i ? rule : r)),
      state.open.peek(),
    );
  // A field typed in: the rule changed, its preview after a pause in the typing
  const typed = (i: number, rule: StoredRule) => {
    state.rules.value = state.rules.peek().map((r, j) => (j === i ? rule : r));
    sampleSoon();
  };
  // A rule as it is now (a handler reads it as it runs, not as it was drawn)
  const ruleAt = (i: number) => state.rules.peek()[i] as Rule;
  const toggle = (i: number) => {
    const open = state.open.peek();
    changed(state.rules.peek(), open === i ? -1 : i);
  };
  const move = (i: number, by: -1 | 1) => {
    const next = [...state.rules.peek()];
    [next[i], next[i + by]] = [next[i + by]!, next[i]!];
    const open = state.open.peek();
    changed(next, open === i ? i + by : open === i + by ? i : open);
  };
  const remove = (i: number) => {
    const open = state.open.peek();
    changed(
      state.rules.peek().filter((_, j) => j !== i),
      open === i ? -1 : open > i ? open - 1 : open,
    );
  };
  const add = () => {
    const first = options.columns[0];
    const rules = [...state.rules.peek(), { scope: first ? { kind: "column", column: first.column } : { kind: "table" }, when: { name: "greater", params: {} }, format: { name: "redFill", params: {} } } as Rule];
    changed(rules, rules.length - 1);
  };

  // ---- labels ---------------------------------------------------------------------------
  const scopeLabel = (scope: RuleScope): string =>
    scope.kind === "table" ? "Whole table" : scope.kind === "row" ? `Row ${scope.name}` : `Column ${options.columns.find((c) => c.column === scope.column)?.name ?? scope.column + 1}`;
  const conditionLabel = (rule: Rule): string => {
    if (!rule.when) return "All cells";
    const condition = conditionNamed(rule.when.name);
    if (!condition) return `${rule.when.name} (not defined)`;
    const params = readParams(condition.params, rule.when.params);
    const shown = Object.entries(condition.params ?? {})
      .map(([key, spec]) => valueText(spec, params[key]))
      .filter((t) => t !== "");
    return shown.length ? `${condition.label}: ${shown.join(", ")}` : condition.label;
  };
  const formatLabel = (rule: Rule): string => formatNamed(rule.format.name)?.label ?? `${rule.format.name} (not defined)`;

  // ---- samples ----------------------------------------------------------------------------
  // How a rule's format looks, as a strip (as Google Sheets previews a scale): its looks of the numbers from 0 to
  // 100 in order, one part each where they differ (a scale's colors, levels); a keyword's or a range's rows' styles
  function Strip({ rule }: { readonly rule: Rule }) {
    const format = formatNamed(rule.format.name);
    if (!format) return <span class="swt-cf-strip" title={formatLabel(rule)} />;
    const params = readParams(format.params, rule.format.params);
    const values = Array.from({ length: STRIP_STEPS }, (_, i) => String(Math.round((i * 100) / (STRIP_STEPS - 1))));
    const cells = values.map((v, i) => ({ row: i + 1, column: 0, cell: cellOf(v, v, "x"), rowCells: {} }));
    const { styles } = evaluateRules([{ rule: { scope: { kind: "column", column: 0 }, format: rule.format }, cells }]);
    let shown: (Style | undefined)[] = cells.map((c) => styles.get(`${c.row}:0`));
    if (shown.every((s) => s === undefined)) {
      // Keywords' or ranges' rows: each row's own style
      const rows = Object.entries(format.params ?? {}).find(([, spec]) => spec.kind === "list");
      const list = rows ? ((params[rows[0]] as readonly Record<string, unknown>[] | undefined) ?? []) : [];
      shown = list.map((row) => Object.values(row).find((v): v is Style => isRecord(v)));
    }
    // One part for each run of the same look
    const parts = shown.filter((s, i) => s && (i === 0 || JSON.stringify(s) !== JSON.stringify(shown[i - 1])));
    return (
      <span class="swt-cf-strip" title={formatLabel(rule)}>
        {(parts.length ? parts : [undefined]).slice(0, STRIP_STEPS).map((style) => (
          <Swatch style={style} part />
        ))}
      </span>
    );
  }

  // ---- the list --------------------------------------------------------------------------
  function RulesList() {
    const list = useRef<HTMLDivElement>(null);
    const rules = state.rules.value;
    const open = state.open.value;
    const epoch = state.epoch.value;
    // What has the focus as the list is drawn (before its elements change): where that element goes, the one taking
    // its place (by its `data-focus`) takes the focus, else the list itself, so the dialog's keys stay its
    const focused = (doc.activeElement as HTMLElement | null)?.dataset?.focus;
    useLayoutEffect(() => {
      const box = list.current;
      if (!box?.isConnected || box.closest("[role=dialog], dialog, .swt-dialog")?.contains(doc.activeElement)) return;
      const again = focused ? Array.from(box.querySelectorAll<HTMLElement>("[data-focus]")).find((f) => f.dataset.focus === focused) : undefined;
      if (again) again.focus();
      else if (!(open >= 0 && options.sample)) box.focus({ preventScroll: true });
    });
    return (
      // Focusable itself: where the focus goes when what had it is gone (the dialog's keys stay its)
      <div ref={list} class="swt-cf-list" data-testid="swt-cf-list" tabIndex={-1}>
        {rules.flatMap((rule, i) => [
          <RuleLine key={`line ${i}`} rule={rule} i={i} count={rules.length} open={open === i} />,
          ...(open === i && !isUnread(rule) ? [<RuleEditor key={`editor ${i}`} rule={rule} i={i} epoch={epoch} />] : []),
        ])}
        {rules.length ? null : (
          <p key="none" class="swt-cf-none">
            No rules yet: cells look as they are.
          </p>
        )}
        <Button key="add" class="swt-pivot-add" run={add}>
          + Rule
        </Button>
      </div>
    );
  }

  function RuleLine({ rule, i, count, open }: { readonly rule: StoredRule; readonly i: number; readonly count: number; readonly open: boolean }) {
    const tool = (text: string, title: string, run: () => void, disabled = false) => (
      <Button class="swt-cf-tool" title={title} aria-label={title} data-focus={`rule ${i} ${title}`} run={run} disabled={disabled}>
        {text}
      </Button>
    );
    const tools = (
      <span class="swt-cf-tools">
        {tool("↑", "Move up: applies before", () => move(i, -1), i === 0)}
        {tool("↓", "Move down: applies after", () => move(i, 1), i === count - 1)}
        {tool("×", "Remove the rule", () => remove(i))}
      </span>
    );
    if (isUnread(rule)) {
      return (
        <div class="swt-cf-line swt-cf-unread">
          <span class="swt-cf-summary" data-testid="swt-cf-summary">{`A rule that does not read, kept as written: ${JSON.stringify(rule.unread)}`}</span>
          {tools}
        </div>
      );
    }
    return (
      <div class={`swt-cf-line${open ? " swt-cf-open" : ""}`}>
        <Button class="swt-cf-summary" data-testid="swt-cf-summary" aria-expanded={pressed(open)} data-focus={`rule ${i} summary`} title={open ? "Close the rule's settings" : "Edit the rule"} run={() => toggle(i)}>
          <span class="swt-cf-scope">{scopeLabel(rule.scope)}</span>
          <span class="swt-cf-when" data-testid="swt-cf-when">{conditionLabel(rule)}</span>
          <span class="swt-cf-arrow">→</span>
          <span class="swt-cf-format" data-testid="swt-cf-format">{formatLabel(rule)}</span>
          {rule.stop ? (
            <span class="swt-cf-stop" title="The rules after it leave these cells alone">
              stop
            </span>
          ) : null}
        </Button>
        <Strip rule={rule} />
        {tools}
      </div>
    );
  }

  // ---- a rule's editor ---------------------------------------------------------------------
  function RuleEditor({ rule, i, epoch }: { readonly rule: Rule; readonly i: number; readonly epoch: number }) {
    const scopes: { readonly value: string; readonly label: string; readonly scope: RuleScope }[] = [
      { value: "table", label: "Whole table", scope: { kind: "table" } },
      ...options.columns.map((c) => ({ value: `c${c.column}`, label: `Column ${c.name}`, scope: { kind: "column", column: c.column } as RuleScope })),
      ...[...new Set([...options.rows, ...(rule.scope.kind === "row" ? [rule.scope.name] : [])])].map((name) => ({ value: `r${name}`, label: `Row ${name}`, scope: { kind: "row", name } as RuleScope })),
    ];
    const scopeValue = rule.scope.kind === "table" ? "table" : rule.scope.kind === "column" ? `c${rule.scope.column}` : `r${rule.scope.name}`;
    const conditions = lastWithout(allConditions());
    const condition = rule.when ? conditionNamed(rule.when.name) : undefined;
    const formatDefinition = formatNamed(rule.format.name);
    const describe = (text: string | undefined) => (text ? <p class="swt-cf-description" data-testid="swt-cf-description">{text}</p> : null);
    return (
      <div class="swt-cf-editor">
        <Section title="Applies to">
          <Select
            values={scopes.map((s) => s.value)}
            label={(v) => scopes.find((s) => s.value === v)?.label ?? v}
            value={scopeValue}
            changed={(v) => {
              const now = ruleAt(i);
              const { perColumn: _, ...rest } = now;
              const next = scopes.find((s) => s.value === v)!.scope;
              set(i, { ...(next.kind === "table" ? now : rest), scope: next });
            }}
            focus={`rule ${i} scope`}
            aria="Applies to"
          />
          {rule.scope.kind === "table" ? (
            // A whole table's rule: its cells as one range (as a spreadsheet's), or each column on its own
            <label class="swt-pivot-toggle">
              <input
                type="checkbox"
                data-focus={`rule ${i} perColumn`}
                checked={!!rule.perColumn}
                onChange={(ev) => {
                  const { perColumn: _, ...rest } = ruleAt(i);
                  set(i, ev.currentTarget.checked ? { ...rest, perColumn: true } : rest);
                }}
              />
              Each column on its own: its own scale, levels, bars and icons, its own top values, average and duplicates (else the table's cells as one range)
            </label>
          ) : null}
        </Section>
        <Section title="Which cells">
          <Select
            values={[NONE, ...conditions.map((c) => c.name), ...(rule.when && !conditionNamed(rule.when.name) ? [rule.when.name] : [])]}
            label={(v) => (v === NONE ? "All cells" : (conditionNamed(v)?.label ?? `${v} (not defined)`))}
            value={rule.when?.name ?? NONE}
            changed={(v) => {
              const { when: _, ...rest } = ruleAt(i);
              set(i, v === NONE ? rest : { ...rest, when: { name: v, params: {} } });
            }}
            focus={`rule ${i} condition`}
            aria="Which cells"
            group={(v) => (v === NONE ? undefined : (conditionNamed(v)?.category ?? OTHER))}
          />
          {describe(condition?.description)}
          {rule.when ? <RefFields i={i} ref_={rule.when} specs={condition?.params} which="when" epoch={epoch} /> : null}
        </Section>
        <Section title="Format">
          <Select
            values={[...lastWithout(allFormats()).map((f) => f.name), ...(formatNamed(rule.format.name) ? [] : [rule.format.name])]}
            label={(v) => formatNamed(v)?.label ?? `${v} (not defined)`}
            value={rule.format.name}
            changed={(v) => set(i, { ...ruleAt(i), format: { name: v, params: {} } })}
            focus={`rule ${i} format`}
            aria="Format"
            group={(v) => formatNamed(v)?.category ?? OTHER}
          />
          {describe(formatDefinition?.description)}
          <RefFields i={i} ref_={rule.format} specs={formatDefinition?.params} which="format" epoch={epoch} />
        </Section>
        <Section title="">
          <label class="swt-pivot-toggle">
            <input
              type="checkbox"
              data-focus={`rule ${i} stop`}
              checked={!!rule.stop}
              onChange={(ev) => {
                const { stop: _, ...rest } = ruleAt(i);
                set(i, ev.currentTarget.checked ? { ...rest, stop: true } : rest);
              }}
            />
            Stop: the rules after this one leave the cells it formats alone
          </label>
        </Section>
        {options.sample ? (
          <Section title="Preview">
            <Preview />
          </Section>
        ) : null}
      </div>
    );
  }

  // A condition's or a format's params, each a field; params of one line side by side under its name, in the order of
  // their first
  function RefFields({ i, ref_, specs, which, epoch }: { readonly i: number; readonly ref_: Ref; readonly specs: ParamSpecs | undefined; readonly which: "when" | "format"; readonly epoch: number }) {
    if (!specs || !Object.keys(specs).length) return null;
    const params = readParams(specs, ref_.params);
    // (The rule as it is as the field changes: what another field typed since this was drawn stays)
    const changedParam = (key: string, value: unknown, typing: boolean) => {
      const now = ruleAt(i);
      const at = now[which];
      if (!at) return;
      const next: Params = { ...readParams(specs, at.params), [key]: value };
      const updated = { ...now, [which]: { name: at.name, params: storedParams(specs, next) } } as Rule;
      if (typing) typed(i, updated);
      else set(i, updated);
    };
    // A param's `visible` is the user's code too: one that throws shows it
    const shownNow = (spec: ParamSpec) => {
      try {
        return !spec.visible || spec.visible(params) !== false;
      } catch {
        return true;
      }
    };
    const fieldOf = ([key, spec]: [string, ParamSpec], compact: boolean) => (
      <Field key={key} spec={spec} value={params[key]} changed={(v, typing) => changedParam(key, v, typing)} focus={`rule ${i} ${which} ${key}`} label={spec.label ?? key} compact={compact} epoch={epoch} />
    );
    const children: ComponentChildren[] = [];
    const lines = new Map<string, ComponentChildren[]>();
    for (const entry of Object.entries(specs)) {
      const line = entry[1].line;
      if (!shownNow(entry[1])) continue;
      if (line === undefined) {
        children.push(fieldOf(entry, false));
        continue;
      }
      let box = lines.get(line);
      if (!box) {
        box = [];
        lines.set(line, box);
        children.push(
          <div key={`line ${line}`} class="swt-cf-param swt-cf-param-line">
            <span class="swt-cf-param-name">{line}</span>
            {box}
          </div>,
        );
      }
      box.push(fieldOf(entry, true));
    }
    return <div class="swt-cf-params">{children}</div>;
  }

  // The open rule on the table's own cells, as last sampled
  function Preview() {
    const made = state.preview.value;
    const count = (n: number) => n.toLocaleString();
    return (
      <div class="swt-cf-preview" data-testid="swt-cf-preview" aria-live="polite">
        {made ? (
          [
            ...made.lines.map((line) => (
              <div class="swt-cf-preview-line">
                {line.label !== undefined ? (
                  <span class="swt-cf-preview-label" title={line.label}>
                    {line.label}
                  </span>
                ) : null}
                {line.cells.length ? line.cells.map((cell) => <SampleCell text={cell.text} style={cell.style} />) : <span class="swt-cf-description" data-testid="swt-cf-description">No values</span>}
              </div>
            )),
            <p class="swt-cf-description" data-testid="swt-cf-description">{`Formats ${count(made.formatted)} of ${count(made.total)} ${made.total === 1 ? "cell" : "cells"}${made.more ? ` · ${made.more} more ${made.more === 1 ? "column" : "columns"} not shown` : ""}`}</p>,
          ]
        ) : (
          <span class="swt-cf-description" data-testid="swt-cf-description">No cells to show</span>
        )}
      </div>
    );
  }

  // ---- fields made of params ------------------------------------------------------------
  type FieldProps = {
    readonly spec: ParamSpec;
    readonly value: unknown;
    readonly changed: Changed;
    readonly focus: string;
    readonly label: string;
    readonly compact?: boolean;
    readonly epoch: number;
  };

  /** A param's field, by its kind (each kind a component of its own: a field of another kind in its place is made anew) */
  function Field(props: FieldProps) {
    const { spec, value, changed, focus, label, compact = false, epoch } = props;
    switch (spec.kind) {
      case "number":
        return <NumberField {...props} />;
      case "choice":
        return (
          <Labelled compact={compact} label={label}>
            <Select values={spec.values} label={(v) => spec.labels?.[spec.values.indexOf(v)] ?? v} value={String(value ?? spec.values[0])} changed={(v) => changed(v, false)} focus={focus} aria={label} />
          </Labelled>
        );
      case "formula":
        if (options.formulas) return <FormulaField {...props} formulas={options.formulas} />;
        return <TextField {...props} />;
      case "text":
      case "pattern":
        return <TextField {...props} />;
      case "boolean":
        return (
          <label class="swt-pivot-toggle">
            <input type="checkbox" data-focus={focus} checked={value === true} onChange={(ev) => changed(ev.currentTarget.checked, false)} />
            {label}
          </label>
        );
      case "color":
        return (
          <Labelled compact={compact} label={label} group>
            <ColorField value={value as Color | undefined} changed={(c) => changed(c, false)} focus={focus} label={label} optional={false} />
          </Labelled>
        );
      case "style":
        return (
          <Labelled compact={compact} label={label} group>
            <StyleField style={(value as Style | undefined) ?? {}} changed={(s) => changed(s, false)} focus={focus} label={label} />
          </Labelled>
        );
      case "list":
        return <ListField spec={spec} value={value} changed={changed} focus={focus} label={label} epoch={epoch} />;
    }
  }

  // On a line of its own, its name before it; on a line of several, the line's name stands for it (its own the field's).
  // A label where it holds one field (a press on its name focuses it); a group of buttons (colors, a style) is named by
  // its own aria-label, its name beside it no label (a press on it would press its first button)
  function Labelled({ compact, label, group, children }: { readonly compact: boolean; readonly label: string; readonly group?: boolean; readonly children: ComponentChildren }) {
    if (compact) return <span class="swt-cf-param">{children}</span>;
    if (group)
      return (
        <span class="swt-cf-param swt-cf-param-group">
          <span class="swt-cf-param-name">{label}</span>
          {children}
        </span>
      );
    return (
      // biome-ignore lint/a11y/noLabelWithoutControl: the field it labels is its children, one field
      <label class="swt-cf-param">
        <span class="swt-cf-param-name">{label}</span>
        {children}
      </label>
    );
  }

  /** The text a field shows: the text typed in it while it is typed, its rule's value again after a change not typed */
  function useTyped(value: string, epoch: number): { text: string } {
    const kept = useRef({ epoch, text: value });
    if (kept.current.epoch !== epoch) kept.current = { epoch, text: value };
    return kept.current;
  }

  function NumberField({ spec, value, changed, focus, label, compact = false, epoch }: FieldProps) {
    const typedText = useTyped(typeof value === "number" ? String(value) : "", epoch);
    const range = spec.kind === "number" ? spec : undefined;
    return (
      <Labelled compact={compact} label={label}>
        <input
          type="number"
          aria-label={label}
          data-focus={focus}
          min={range?.min !== undefined ? String(range.min) : undefined}
          max={range?.max !== undefined ? String(range.max) : undefined}
          value={typedText.text}
          onInput={(ev) => {
            const text = ev.currentTarget.value;
            typedText.text = text;
            const n = text.trim() === "" ? undefined : Number(text);
            changed(n !== undefined && Number.isFinite(n) ? n : undefined, true);
          }}
        />
      </Labelled>
    );
  }

  // A text, a pattern (checked as typed), or a formula where no formulas module helps
  function TextField({ spec, value, changed, focus, label, compact = false, epoch }: FieldProps) {
    const typedText = useTyped(typeof value === "string" ? value : "", epoch);
    return (
      <Labelled compact={compact} label={label}>
        <input
          type="text"
          aria-label={label}
          data-focus={focus}
          placeholder={spec.kind === "pattern" ? "word, /regex/, =a|b, >10" : undefined}
          value={typedText.text}
          onInput={(ev) => {
            typedText.text = ev.currentTarget.value;
            changed(typedText.text, true);
          }}
        />
        <span class="swt-cf-problem">{(spec.kind === "pattern" ? parseFilter(typedText.text).error : undefined) || null}</span>
      </Labelled>
    );
  }

  // A formula with its help (shared/formulafield.tsx' field, its text the browser's): drawn anew (keyed) only where a
  // change not typed shows another text than the one typed in it
  function FormulaField({ value, changed, focus, label, compact = false, epoch, formulas }: FieldProps & { readonly formulas: FormulaHelpers }) {
    const latest = useRef(changed);
    latest.current = changed;
    const text = typeof value === "string" ? value : "";
    const kept = useRef<{ epoch: number; text: string; made: number } | null>(null);
    if (!kept.current || (kept.current.epoch !== epoch && kept.current.text !== text)) kept.current = { epoch, text, made: (kept.current?.made ?? 0) + 1 };
    else kept.current.epoch = epoch;
    const k = kept.current;
    const field = (
      <TypedFormula
        key={k.made}
        helpers={formulas}
        value={text}
        changed={(v) => {
          k.text = v;
          latest.current(v, true);
        }}
        options={{ base: "swt", focus, label, placeholder: "=[@due] < TODAY()" }}
      />
    );
    return compact ? (
      <span class="swt-cf-param">{field}</span>
    ) : (
      // biome-ignore lint/a11y/noLabelWithoutControl: the formula's field it labels is `field`
      <label class="swt-cf-param">
        <span class="swt-cf-param-name">{label}</span>
        {field}
      </label>
    );
  }

  function ListField({ spec, value, changed, focus, label, epoch }: Omit<FieldProps, "compact">) {
    if (spec.kind !== "list") return null;
    const rows = (Array.isArray(value) ? value : []) as Readonly<Record<string, unknown>>[];
    const setRows = (next: readonly Readonly<Record<string, unknown>>[]) => changed(next, false);
    const tool = (text: string, title: string, run: () => void, disabled = false) => (
      <Button class="swt-cf-tool" title={title} aria-label={title} run={run} disabled={disabled}>
        {text}
      </Button>
    );
    return (
      <div class="swt-cf-param swt-cf-param-list">
        <span class="swt-cf-param-name">{label}</span>
        {rows.map((row, r) => (
          <div class="swt-cf-list-row" data-testid="swt-cf-list-row">
            <div class="swt-cf-list-fields">
              {Object.entries(spec.of).map(([key, inner]) => (
                <Field
                  key={key}
                  spec={inner}
                  value={row[key]}
                  changed={(v, typing) => {
                    const next = rows.map((x, j) => (j === r ? { ...x, [key]: v } : x));
                    if (typing) changed(next, true);
                    else setRows(next);
                  }}
                  focus={`${focus} ${r} ${key}`}
                  label={inner.label ?? key}
                  epoch={epoch}
                />
              ))}
            </div>
            <span class="swt-cf-tools">
              {tool("↑", "Move up", () => setRows(swap(rows, r, -1)), r === 0)}
              {tool("↓", "Move down", () => setRows(swap(rows, r, 1)), r === rows.length - 1)}
              {tool("×", "Remove", () => setRows(rows.filter((_, j) => j !== r)))}
            </span>
          </div>
        ))}
        <Button class="swt-pivot-add" run={() => setRows([...rows, readParams(spec.of, {})])}>
          + Add
        </Button>
      </div>
    );
  }

  /** A color: the palette's swatches, one picked of the browser's, none where it may be left out */
  function ColorField({ value, changed, focus, label, optional, use = "fill" }: { readonly value: Color | undefined; readonly changed: (c: Color | undefined) => void; readonly focus: string; readonly label: string; readonly optional: boolean; readonly use?: "fill" | "text" }) {
    const current = typeof value === "string" ? value : undefined;
    return (
      <span class="swt-cf-colors" role="group" aria-label={label}>
        {optional ? <Button class="swt-cf-swatch swt-cf-swatch-none" title="None" aria-label="None" aria-pressed={pressed(value === undefined)} data-focus={`${focus} none`} run={() => changed(undefined)} /> : null}
        {PALETTE_NAMES.map((name) => (
          <Button class="swt-cf-swatch" title={name} aria-label={name} aria-pressed={pressed(current === name)} data-focus={`${focus} ${name}`} run={() => changed(name)} style={{ background: `var(--swt-cf-${name}-${use === "text" ? "text" : "fill"})` }} />
        ))}
        <input
          type="color"
          class={current && !isPaletteName(current) ? "swt-cf-picked" : undefined}
          title={value !== undefined && typeof value !== "string" ? "A color of each look, as defined" : "Another color"}
          aria-label="Another color"
          data-focus={`${focus} picker`}
          value={current && /^#[0-9a-f]{6}$/i.test(current) ? current : "#888888"}
          onChange={(ev) => changed(ev.currentTarget.value)}
        />
      </span>
    );
  }

  /** A style: its fill, its text's color, bold, italic, underline, strikethrough, and how it looks */
  function StyleField({ style, changed, focus, label }: { readonly style: Style; readonly changed: (s: Style) => void; readonly focus: string; readonly label: string }) {
    const with_ = (key: keyof Style, value: unknown): Style => {
      const out: Record<string, unknown> = { ...style, [key]: value };
      if (value === undefined || value === false) delete out[key];
      return out as Style;
    };
    const flag = (key: "bold" | "italic" | "underline" | "strike", text: string, title: string) => (
      <Button class={`swt-cf-flag swt-cf-flag-${key}`} title={title} aria-label={title} aria-pressed={pressed(!!style[key])} data-focus={`${focus} ${key}`} run={() => changed(with_(key, !style[key]))}>
        {text}
      </Button>
    );
    return (
      <span class="swt-cf-style" role="group" aria-label={label}>
        <span class="swt-cf-style-row">
          <span class="swt-cf-style-name">Fill</span>
          <ColorField value={style.fill} changed={(c) => changed(with_("fill", c))} focus={`${focus} fill`} label="Fill" optional />
        </span>
        <span class="swt-cf-style-row">
          <span class="swt-cf-style-name">Text</span>
          <ColorField value={style.color} changed={(c) => changed(with_("color", c))} focus={`${focus} color`} label="Text color" optional use="text" />
        </span>
        <span class="swt-cf-style-row">
          <span class="swt-cf-style-name" />
          {flag("bold", "B", "Bold")}
          {flag("italic", "I", "Italic")}
          {flag("underline", "U", "Underline")}
          {flag("strike", "S", "Strikethrough")}
          <Swatch style={style} />
        </span>
      </span>
    );
  }

  // ---- the dialog ---------------------------------------------------------------------------
  // (Opened with a rule added: its preview drawn with it)
  if (state.open.peek() >= 0 && options.sample) fillSample();
  let dialog: Dialog | undefined;
  const save = () => {
    if (options.blocked) return;
    saved = true;
    dialog?.close();
    options.save(state.rules.peek());
  };
  dialog = host.openDialog({
    title: options.title,
    subtitle: "Cells that look different by their values; the rules apply in this order",
    className: "swt-cf-dialog",
    // The table under it, shown with the rules as they are, a look away
    peek: true,
    peeked,
    // A rule opened, a formula's help: the dialog grows downwards, nothing above them moving
    anchor: "top",
    content: (
      <div class="swt-pivot swt-cf">
        <RulesList />
      </div>
    ),
    footer: (
      <div class="swt-pivot-foot">
        <span class="swt-pivot-note">{options.blocked ?? "The eye shows the rules in the table; Save keeps them"}</span>
        <button class="swt-dialog-button" data-testid="swt-dialog-button" type="button" onClick={() => dialog?.close()}>
          Cancel
        </button>
        <button class="swt-dialog-primary" data-testid="swt-dialog-primary" type="button" disabled={!!options.blocked} title={options.blocked ?? ""} onClick={save}>
          Save
        </button>
      </div>
    ),
    closed: () => {
      clearTimeout(sampling);
      if (!saved && previewed) options.preview(undefined);
    },
  });
  return dialog;
}

/** An ARIA state's value */
const pressed = (on: boolean): "true" | "false" => (on ? "true" : "false");


function Section({ title, children }: { readonly title: string; readonly children: ComponentChildren }) {
  return (
    <div class="swt-cf-section">
      <div class="swt-cf-label">{title || null}</div>
      <div class="swt-cf-fields">{children}</div>
    </div>
  );
}

function Select({
  values,
  label,
  value,
  changed,
  focus,
  aria,
  group,
}: {
  readonly values: readonly string[];
  readonly label: (v: string) => string;
  readonly value: string;
  readonly changed: (v: string) => void;
  readonly focus: string;
  readonly aria: string;
  // A value's group (an optgroup), in the order the groups first come; undefined: none
  readonly group?: (v: string) => string | undefined;
}) {
  const parts: (string | { readonly name: string; readonly values: string[] })[] = [];
  const groups = new Map<string, { readonly name: string; readonly values: string[] }>();
  for (const v of values) {
    const name = group?.(v);
    if (name === undefined) {
      parts.push(v);
      continue;
    }
    let optgroup = groups.get(name);
    if (!optgroup) {
      optgroup = { name, values: [] };
      groups.set(name, optgroup);
      parts.push(optgroup);
    }
    optgroup.values.push(v);
  }
  const option = (v: string) => <option value={v}>{label(v)}</option>;
  return (
    <select aria-label={aria} data-focus={focus} value={value} onChange={(ev) => changed(ev.currentTarget.value)}>
      {parts.map((part) => (typeof part === "string" ? option(part) : <optgroup label={part.name}>{part.values.map(option)}</optgroup>))}
    </select>
  );
}

// A style's look on a sample's element: its marks as classes, its variables
function lookOf(base: string, style: Style | undefined): { class: string; style?: Record<string, string>; "data-swt-look"?: string } {
  if (!style) return { class: base };
  const look = styleLook(style);
  // (Its marks as a cell's in the table: `data-swt-look`, the state tests read)
  return { class: [base, ...look.marks.map((mark) => `swt-${mark}`)].join(" "), style: { ...look.vars }, ...(look.marks.length ? { "data-swt-look": look.marks.join(" ") } : {}) };
}

// A sample of a style: in a strip a part (Aa where the text's look is set), else a cell's text
function Swatch({ style, part = false }: { readonly style: Style | undefined; readonly part?: boolean }) {
  const textShown = !part || (style !== undefined && (style.color !== undefined || style.bold || style.italic || style.underline || style.strike));
  return <span {...lookOf(part ? "swt-cf-sample swt-cf-part" : "swt-cf-sample", style)}>{textShown ? (part ? "Aa" : SAMPLE) : null}</span>;
}

// A cell of the preview: its text, its look (none: as the table shows it)
function SampleCell({ text, style }: { readonly text: string; readonly style: Style | undefined }) {
  return (
    <span {...lookOf("swt-cf-sample swt-cf-preview-cell", style)} data-testid="swt-cf-preview-cell" title={text}>
      {text === "" ? " " : text}
    </span>
  );
}

const swap = <T,>(list: readonly T[], i: number, by: -1 | 1): T[] => {
  const out = [...list];
  [out[i], out[i + by]] = [out[i + by]!, out[i]!];
  return out;
};

/** Definitions with their categories first, in their order, then those without one (Other) */
function lastWithout<T extends { readonly category?: string }>(list: readonly T[]): T[] {
  return [...list.filter((d) => d.category !== undefined), ...list.filter((d) => d.category === undefined)];
}

/** A param's value as a rule's line shows it */
function valueText(spec: ParamSpec, value: unknown): string {
  if (value === undefined || value === "") return "";
  if (spec.kind === "choice") return spec.labels?.[spec.values.indexOf(String(value))] ?? String(value);
  if (spec.kind === "boolean") return value ? (spec.label ?? "yes") : "";
  if (spec.kind === "number" || spec.kind === "text" || spec.kind === "pattern" || spec.kind === "formula") return String(value);
  return "";
}
