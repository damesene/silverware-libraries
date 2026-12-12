// The chart's settings dialog: the settings the modules and the chart's type
// give (core/setting.ts), on tabs in the order their first setting comes,
// each shown where the chart has what it needs and offered where the block's
// format can write it; a setting of each item a row of controls per item
// (series, the source's columns, a pie's labels). Nothing is written until
// Save, then one edit of the block, the changes applied in the settings'
// order (a column drawn before its color is set). It knows no setting by name.
// Drawn by Preact once, from its state (the values shown, the tab: signals its parts read; docs/silverware-preact.md,
// *State in an island*).
import { signal } from "@preact/signals";
import { type ComponentChildren, Fragment } from "preact";
import { overlays } from "silverware-core";
import { SettingRow, Switch } from "../../../shared/controls.tsx";
import { Part } from "../../../shared/part.tsx";
import { TabButtons, TabPanel } from "../../../shared/tabs.tsx";
import type { ChartFormat } from "./format.ts";
import type { ChartModel, Condition } from "./model.ts";
import { choicesOf, type ItemSetting, type Setting, type SettingChoice, type SettingContext, type SettingValue, settingShown } from "./setting.ts";
import type { ChartType } from "./type.ts";

const BASE = "swc-settings";
const CLOSE_ICON =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>';

/** A change made in the dialog, applied to the block's model as it is when saved */
type Change = (model: ChartModel) => ChartModel;

export type SettingsDialogOptions = {
  readonly model: ChartModel;
  readonly type: ChartType;
  readonly format: ChartFormat;
  readonly settings: readonly Setting[];
  // The source's columns, where the chart has a source the page offers
  readonly columns?: SettingContext["columns"];
  // The tab shown first (else the first)
  readonly tab?: string;
  /** The changes saved (one edit of the block) */
  readonly save: (change: Change) => Promise<void>;
  /** Closed, saved or not */
  readonly closed?: () => void;
};

/** What a format cannot write, said by a setting it does not support */
const unsupported = (format: ChartFormat, setting: Setting) => (format.supports && !format.supports(setting.key) ? `${format.label} cannot write this` : undefined);

// The operators a condition is written with, as the -IFS functions' criteria start
const OPERATORS: readonly (readonly [string, string])[] = [["=", "is"], ["<>", "is not"], [">", ">"], [">=", "≥"], ["<", "<"], ["<=", "≤"]];

/** A condition as its row shows it: its column, its operator, its value as typed */
type ConditionRow = { readonly key: number; column: string; op: string; text: string };

let conditionKeys = 0;

/** A condition's row of a condition as written */
function conditionRow(columns: readonly SettingChoice[], condition: Condition): ConditionRow {
  const criterion = condition.criterion.trim();
  const written = OPERATORS.map(([o]) => o)
    .sort((a, b) => b.length - a.length)
    .find((o) => criterion.startsWith(o));
  return {
    key: ++conditionKeys,
    column: columns.find((c) => c.value.toLowerCase() === condition.column.toLowerCase())?.value ?? columns[0]?.value ?? "",
    op: written ?? "=",
    text: written ? criterion.slice(written.length).trim() : criterion,
  };
}

/** What a setting not offered says (its format cannot write it): its fields disabled, why its title */
type Offer = { readonly disabled: boolean; readonly title: string | undefined };

/** A list of conditions: a row each (a column, an operator, a value, ×), + another; `changed` told the list as it is */
function Conditions({ columns, rows, changed, attrs, offer }: { readonly columns: readonly SettingChoice[]; readonly rows: ConditionRow[]; readonly changed: (rows: ConditionRow[]) => void; readonly attrs: Attrs; readonly offer: Offer }) {
  return (
    <div {...attrs.box} class={attrs.class ? `${BASE}-conditions ${attrs.class}` : `${BASE}-conditions`} title={offer.title}>
      <div>
        {rows.map((row) => (
          <div key={row.key} class={`${BASE}-condition`} data-testid={`${BASE}-condition`}>
            <select
              aria-label="Column"
              disabled={offer.disabled}
              value={row.column}
              onChange={(event) => {
                row.column = event.currentTarget.value;
                changed(rows);
              }}
            >
              {columns.map((choice) => (
                <option key={choice.value} value={choice.value}>
                  {choice.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Operator"
              disabled={offer.disabled}
              value={row.op}
              onChange={(event) => {
                row.op = event.currentTarget.value;
                changed(rows);
              }}
            >
              {OPERATORS.map(([o, label]) => (
                <option key={o} value={o}>
                  {label}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="value, app*"
              aria-label="Value"
              disabled={offer.disabled}
              value={row.text}
              onInput={(event) => {
                row.text = event.currentTarget.value;
                changed(rows);
              }}
            />
            <button class={`${BASE}-remove`} type="button" title="Remove this condition" disabled={offer.disabled} onClick={() => changed(rows.filter((one) => one !== row))}>
              ×
            </button>
          </div>
        ))}
      </div>
      <button class={`${BASE}-add`} data-testid={`${BASE}-add`} type="button" disabled={offer.disabled} onClick={() => changed([...rows, conditionRow(columns, { column: columns[0]?.value ?? "", criterion: "=" })])}>
        + Add a condition
      </button>
    </div>
  );
}

/** A setting's list of conditions as shown: its rows, kept as they change */
type ConditionsShown = { rows(): ConditionRow[]; keep(rows: ConditionRow[]): void };

/** The conditions a list of rows says */
const conditionsSaid = (rows: readonly ConditionRow[]): readonly Condition[] => rows.map((row) => ({ column: row.column, criterion: `${row.op} ${row.text.trim()}`.trim() }));

/** What a control of an item's row carries beyond its kind: its label, its class */
type Attrs = { readonly class?: string; readonly box?: Readonly<Record<"aria-label", string>> };

/** A control of a setting's value: changed, `changed` told the value */
function control(setting: Setting, value: SettingValue, context: SettingContext, model: ChartModel, changed: (value: SettingValue) => void, attrs: Attrs, offer: Offer, conditions: ConditionsShown): ComponentChildren {
  const own = { ...attrs.box, class: attrs.class, title: offer.title, disabled: offer.disabled };
  switch (setting.control) {
    case "switch":
      return <Switch base={BASE} on={!!value} changed={(on) => changed(on)} class={attrs.class} span={{ ...attrs.box, ...(offer.title ? { title: offer.title } : {}) }} disabled={offer.disabled} />;
    case "radio":
      // (One of a setting's items: its radios share a name, the dialog's alone)
      return <input {...own} type="radio" name={`${BASE}-${setting.key}`} checked={!!value} onChange={(event) => event.currentTarget.checked && changed(true)} />;
    case "choice":
      return (
        <select {...own} value={String(value ?? "")} onChange={(event) => changed(event.currentTarget.value)}>
          {choicesOf(setting, context, model).map((choice) => (
            <option key={choice.value} value={choice.value}>
              {choice.label}
            </option>
          ))}
        </select>
      );
    case "conditions":
      return (
        <Conditions
          columns={choicesOf(setting, context, model)}
          rows={conditions.rows()}
          changed={(rows) => {
            conditions.keep(rows);
            changed(conditionsSaid(rows) as SettingValue);
          }}
          attrs={attrs}
          offer={offer}
        />
      );
    case "color":
      // (A color input takes #rrggbb only: one written otherwise shows as black until one is picked)
      return <input {...own} type="color" value={typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : "#000000"} onInput={(event) => changed(event.currentTarget.value)} />;
    case "number":
      // (Its text the browser's once typed in: a number written back as parsed would turn "0.0" into "0" as it is typed)
      return <input {...own} type="number" step="any" defaultValue={typeof value === "number" ? String(value) : ""} onInput={(event) => changed(event.currentTarget.value.trim() === "" ? undefined : Number(event.currentTarget.value))} />;
    default:
      return <input {...own} type="text" value={String(value ?? "")} onInput={(event) => changed(event.currentTarget.value)} />;
  }
}

/** Which item a row is: a series' number, a column's name, a label */
function itemsOf(each: ItemSetting["each"], model: ChartModel, context: SettingContext): string[] {
  if (each === "columns") return (context.columns ?? []).map((c) => c.name);
  if (each === "labels") return [...model.labels];
  return model.series.map((_, i) => String(i + 1));
}

/** The dialog over the page, with the chart's settings */
export function openSettings(doc: Document, options: SettingsDialogOptions): void {
  const { model, type, format } = options;
  const context: SettingContext = { type, ...(options.columns ? { columns: options.columns } : {}) };
  const shown = [...options.settings, ...(type.settings ?? [])].filter((setting) => settingShown(setting, context, model));
  // The changes by setting and item, applied in the settings' order when saved
  const changes = new Map<Setting, Map<number, Change>>();
  // The values shown by setting and item, as changed (else as the chart has them; a new map as one changes), a list of
  // conditions' rows by setting
  const values = signal<ReadonlyMap<Setting, ReadonlyMap<number, SettingValue>>>(new Map());
  const conditionRows = new Map<Setting, ConditionRow[]>();
  const valueOf = (setting: Setting, index: number, read: () => SettingValue) => {
    const own = values.value.get(setting);
    return own?.has(index) ? own.get(index) : read();
  };
  /** A list of conditions' rows as shown (made of the chart's as first drawn), kept as changed */
  const conditionsOf = (setting: Setting, read: () => SettingValue): ConditionsShown => ({
    rows: () => {
      if (!conditionRows.has(setting)) {
        const value = read();
        conditionRows.set(setting, (Array.isArray(value) ? (value as readonly Condition[]) : []).map((condition) => conditionRow(choicesOf(setting, context, model), condition)));
      }
      return conditionRows.get(setting)!;
    },
    keep: (rows) => void conditionRows.set(setting, rows),
  });
  const changed = (setting: Setting, index: number, value: SettingValue, change: Change) => {
    // (An item picked of all: the one picked last the change, not each picked before it; its other items shown unpicked)
    const radio = setting.control === "radio";
    const own = (!radio && changes.get(setting)) || new Map<number, Change>();
    own.set(index, change);
    changes.set(setting, own);
    const shownValues = new Map<number, SettingValue>(radio ? [] : values.peek().get(setting));
    if (radio) for (const [i] of itemsOf((setting as ItemSetting).each, model, context).entries()) shownValues.set(i, false);
    shownValues.set(index, value);
    values.value = new Map(values.peek()).set(setting, shownValues);
  };
  /** What a setting not offered says (its format cannot write it) */
  const offerOf = (setting: Setting): Offer => {
    const why = unsupported(format, setting);
    return { disabled: !!why, title: why };
  };
  const names = [...new Set(shown.map((setting) => setting.tab))];
  const tab = signal(options.tab && names.includes(options.tab) ? options.tab : (names[0] ?? ""));
  /** The rows of the settings of each item: a row per item, a control per setting */
  const itemsCard = (settings: readonly ItemSetting[]) => (
    <div class={`${BASE}-card`} data-testid={`${BASE}-card`}>
      {itemsOf(settings[0]!.each, model, context).map((item, i) => (
        <div key={i} class={`${BASE}-row ${BASE}-item`} data-testid={`${BASE}-item`}>
          <span class={`${BASE}-item-name`} data-testid={`${BASE}-item-name`} title={item}>
            {item}
          </span>
          {settings.map((setting) => (
            <Fragment key={setting.key}>
              {control(
                setting,
                valueOf(setting, i, () => setting.get(model, i, context)),
                context,
                model,
                (value) => changed(setting, i, value, (m) => setting.set(m, i, value, context)),
                { class: `${BASE}-item-${setting.control}`, box: { "aria-label": setting.label } },
                offerOf(setting),
                conditionsOf(setting, () => setting.get(model, i, context)),
              )}
            </Fragment>
          ))}
        </div>
      ))}
    </div>
  );
  const panel = (name: string) => {
    const own = shown.filter((setting) => setting.tab === name);
    const whole = own.filter((setting): setting is Exclude<Setting, ItemSetting> => setting.each === undefined);
    const items = own.filter((setting): setting is ItemSetting => setting.each !== undefined);
    return (
      <>
        {whole.length ? (
          <div class={`${BASE}-card`} data-testid={`${BASE}-card`}>
            {whole.map((setting) => {
              const field = control(
                setting,
                valueOf(setting, 0, () => setting.get(model, context)),
                context,
                model,
                (value) => changed(setting, 0, value, (m) => setting.set(m, value, context)),
                {},
                offerOf(setting),
                conditionsOf(setting, () => setting.get(model, context)),
              );
              return (
                // (A list of controls of its own: its row a block, not a label working one control)
                <SettingRow key={setting.key} base={BASE} name={setting.label} hint={setting.hint ?? unsupported(format, setting)} class={setting.control === "conditions" ? `${BASE}-row-wide` : undefined} group={setting.control === "conditions"}>
                  {field}
                </SettingRow>
              );
            })}
          </div>
        ) : null}
        {/* Item settings of one kind of item a card each (a chart has one kind shown) */}
        {(["columns", "series", "labels"] as const).map((each) => {
          const of = items.filter((setting) => setting.each === each);
          return of.length ? <Fragment key={each}>{itemsCard(of)}</Fragment> : null;
        })}
      </>
    );
  };
  const dialogs = overlays.dialogs(doc, { base: BASE, closeIcon: CLOSE_ICON });
  const dialog = dialogs.open({
    title: "Chart settings",
    ...(model.title !== undefined ? { subtitle: model.title } : {}),
    ...(options.closed ? { closed: options.closed } : {}),
    ...(names.length > 1
      ? {
          bar: (
            <div class={`${BASE}-tabs`} role="tablist">
              <Part
                part={() => (
                  <TabButtons base={BASE} prefix="swc" tabs={names.map((name) => ({ id: name, title: name }))} selected={tab.value} select={(id) => (tab.value = id)} />
                )}
              />
            </div>
          ),
        }
      : {}),
    content: (
      <div>
        <Part
          part={() =>
            names.map((name) => (
              <TabPanel key={name} base={BASE} prefix="swc" id={name} selected={tab.value}>
                {panel(name)}
              </TabPanel>
            ))
          }
        />
      </div>
    ),
    footer: (
      <>
        <span class={`${BASE}-note`} data-testid={`${BASE}-note`}>{model.source ? `Drawn from ${model.source.table}, written into the chart's block (${format.label})` : `Written into the chart's block (${format.label})`}</span>
        <button class={`${BASE}-cancel`} data-testid={`${BASE}-cancel`} type="button" onClick={() => dialog.close()}>
          Cancel
        </button>
        <button
          class={`${BASE}-save`}
          data-testid={`${BASE}-save`}
          type="button"
          onClick={() => {
            dialog.close();
            if (!changes.size) return;
            const ordered = shown.flatMap((setting) => [...(changes.get(setting)?.entries() ?? [])].sort(([a], [b]) => a - b).map(([, change]) => change));
            void options.save((m) => ordered.reduce((next, change) => change(next), m));
          }}
        >
          Save
        </button>
      </>
    ),
  });
}

