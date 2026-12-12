// The settings dialog: Silverware Table's settings (config.ts SETTINGS) and modules
// (FEATURE_NAMES, each with what it does and its own settings) for every
// table, from the table's ⋯ menu or the "Silverware Table: Settings" command. It
// reads them from SilverBullet's configuration when it opens (one source: what
// Ctrl-, shows, too) and changes nothing until Save: then they are written
// where the host keeps them (in SilverBullet the configuration page's managed
// block: the core's host) and the configuration is loaded again. Modules are created
// when Silverware Table starts, so turning one on or off saves and reloads the page.
//
// Drawn by Preact once, from its state (the tab shown, the values, the numbers typed that do not read, saving: signals
// its parts read; docs/silverware-preact.md, *State in an island*); the number fields' text the browser's.
import { signal } from "@preact/signals";
import { SettingsForm } from "../../shared/settingsform.ts";
import { confirmed } from "../../shared/ask.ts";
import { SettingRow, Switch } from "../../shared/controls.tsx";
import { Part } from "../../shared/part.tsx";
import { type Dialog, type Dialogs, overlays } from "silverware-core";
import { TabButtons, TabPanel } from "../../shared/tabs.tsx";
import type { TablePlatform } from "./core/platform.ts";
import { FEATURE_NAMES, type FeatureName, MODULE_CATEGORIES, MODULE_CATEGORY, MODULE_DESCRIPTIONS, MODULE_LABELS, type ModuleCategory, moduleOnByDefault, settingChoices, SETTINGS } from "./config.ts";
import { UI_CLASS } from "./dom.ts";
import { ICONS } from "./icons.ts";

// The classes' base of the dialog (Silverware Core's dialogs) and its controls (shared/tabs.tsx, controls.tsx)
const BASE = "swt-settings";

type Key = keyof typeof SETTINGS;

export type SettingsContext = {
  readonly doc: Document;
  readonly platform: TablePlatform;
  // Whether the settings can be saved here (else the dialog only shows them)
  readonly canSave: boolean;
  // Saves settings by path
  save(values: Readonly<Record<string, unknown>>): Promise<void>;
  // Saved (no module changed): the tables take the settings now
  saved(): void;
};

// The settings that are not a module's, by tab and group
const TABS: readonly { readonly id: string; readonly title: string; readonly groups: readonly { readonly title: string; readonly keys: readonly Key[] }[] }[] = [
  {
    id: "general",
    title: "General",
    groups: [
      { title: "Tables", keys: ["metadata", "maxHeight", "toolbarNames"] },
      { title: "Formatting", keys: ["autoFormat", "formatLong"] },
      { title: "Cell editor", keys: ["enterKey", "selectOnClick", "ctrlEnterAddsRow"] },
    ],
  },
];

/** The modules' tabs after General: one per kind the modules declare (MODULE_CATEGORY), in the kinds' order, each module in FEATURE_NAMES' order */
export function moduleTabs(): { id: ModuleCategory; title: string; modules: FeatureName[] }[] {
  return (Object.keys(MODULE_CATEGORIES) as ModuleCategory[])
    .map((id) => ({ id, title: MODULE_CATEGORIES[id], modules: FEATURE_NAMES.filter((name) => MODULE_CATEGORY[name] === id) }))
    .filter((tab) => tab.modules.length > 0);
}

const moduleOf = (key: Key): FeatureName | undefined =>
  /^silverware\.table\.modules\.([^.]+)\./.exec(SETTINGS[key].path)?.[1] as FeatureName | undefined;
const enabledPath = (name: FeatureName) => `silverware.table.modules.${name}.enabled`;
// The settings under another (`under`), which matter only while it has their value
const underOf = (key: Key) => (SETTINGS[key] as { under?: { path: string; value: unknown } }).under;
const keysUnder = (key: Key): Key[] => (Object.keys(SETTINGS) as Key[]).filter((other) => underOf(other)?.path === SETTINGS[key].path);

/** Every setting the dialog shows: those of its tabs and under them, and the modules' (a test checks none is left out) */
export function dialogKeys(): Key[] {
  const shown = TABS.flatMap((tab) => tab.groups.flatMap((group) => group.keys));
  return [...shown.flatMap((key) => [key, ...keysUnder(key)]), ...(Object.keys(SETTINGS) as Key[]).filter((key) => moduleOf(key))];
}

export class SettingsDialog {
  private readonly initial = new Map<string, unknown>();
  // The values as changed (a new map at each change)
  private readonly values = signal<ReadonlyMap<string, unknown>>(new Map());
  // Number fields whose text is no valid value: Save waits for them
  private readonly invalid = signal<ReadonlySet<string>>(new Set());
  private readonly dialogs: Dialogs;
  private dialog: Dialog | undefined;
  // The tab shown
  private readonly tab = signal("");
  // Whether it saves, closing it asked first, a save at a time (shared/settingsform.ts)
  private readonly form = new SettingsForm({
    changed: () => this.changed().length > 0,
    question: "Close the Silverware Table settings without saving your changes?",
    ask: (question) => confirmed(this.context.platform.ui, question, { win: this.context.doc.defaultView }),
    failed: (e) => this.context.platform.ui.notify(`Silverware Table: the settings could not be saved (${String(e)})`, { type: "error" }),
  });
  private readonly saving = this.form.saving;

  constructor(private readonly context: SettingsContext) {
    this.dialogs = overlays.dialogs(context.doc, { base: BASE, backdropClass: UI_CLASS, closeIcon: ICONS.clear });
  }

  get isOpen(): boolean {
    return this.dialogs.isOpen;
  }

  /** Whether a node is the dialog's (its keys are not the tables') */
  contains(node: Node): boolean {
    return this.dialogs.contains(node);
  }

  /** Reads the settings as configured now and shows them */
  async open(): Promise<void> {
    if (this.isOpen) return;
    const { settings } = this.context.platform;
    const read = async (path: string, fallback: unknown) => {
      try {
        return (await settings.get(path, fallback)) ?? fallback;
      } catch {
        return fallback;
      }
    };
    for (const key of Object.keys(SETTINGS) as Key[]) {
      const setting = SETTINGS[key];
      const value = (setting.parse as (v: unknown) => unknown)(await read(setting.path, setting.default)) ?? setting.default;
      this.initial.set(setting.path, value);
    }
    for (const name of FEATURE_NAMES) {
      const value = await read(enabledPath(name), moduleOnByDefault(name));
      this.initial.set(enabledPath(name), typeof value === "boolean" ? value : moduleOnByDefault(name));
    }
    this.values.value = new Map(this.initial);
    this.show();
  }

  close(): void {
    this.dialog?.close();
    this.dialog = undefined;
  }

  // ---- the dialog --------------------------------------------------------------

  private show(): void {
    const tabs = [...TABS.map(({ id, title }) => ({ id, title })), ...moduleTabs().map(({ id, title }) => ({ id, title }))];
    this.tab.value = tabs[0]?.id ?? "";
    this.invalid.value = new Set();
    const bar = () => <TabButtons base={BASE} prefix="swt" tabs={tabs} selected={this.tab.value} select={(id) => void (this.tab.value = id)} />;
    // Tabs: the settings, then the modules by kind
    const body = () => (
      <>
        {TABS.map((tab) => (
          <TabPanel key={tab.id} base={BASE} prefix="swt" id={tab.id} selected={this.tab.value}>
            {tab.groups.map((group) => (
              <>
                {group.title ? <h3 class={`${BASE}-group`}>{group.title}</h3> : null}
                <div class={`${BASE}-card`} data-testid={`${BASE}-card`}>{group.keys.map((key) => this.rowWithUnder(key))}</div>
              </>
            ))}
          </TabPanel>
        ))}
        {moduleTabs().map((tab) => (
          <TabPanel key={tab.id} base={BASE} prefix="swt" id={tab.id} selected={this.tab.value}>
            <div class={`${BASE}-card`} data-testid={`${BASE}-card`}>{tab.modules.map((name) => this.moduleRow(name))}</div>
          </TabPanel>
        ))}
      </>
    );
    // The dialog takes the focus (no control marked), Tab goes on from there
    this.dialog = this.dialogs.open({
      title: "Silverware Table settings",
      subtitle: "For every table in the space: SilverBullet's configuration",
      bar: (
        <div class={`${BASE}-tabs`} role="tablist">
          <Part part={bar} />
        </div>
      ),
      content: <Part part={body} />,
      footer: <Part part={() => this.foot()} />,
      dismiss: () => this.form.dismiss(),
    });
  }

  /** What Save does and whether it can, the note */
  private foot() {
    const changed = this.changed();
    const modules = this.modulesChanged();
    const { canSave } = this.context;
    return (
      <>
        <div class={`${BASE}-note`} data-testid={`${BASE}-note`}>{!canSave ? "Settings cannot be saved here." : this.invalid.value.size > 0 ? "A number is not valid." : modules ? "Modules apply once the page reloads." : ""}</div>
        <button
          class={`${BASE}-cancel`} data-testid={`${BASE}-cancel`}
          type="button"
          onClick={() => {
            if (!this.saving.peek()) this.close();
          }}
        >
          Cancel
        </button>
        <button
          class={`${BASE}-save`} data-testid={`${BASE}-save`}
          type="button"
          disabled={this.saving.value || !canSave || changed.length === 0 || this.invalid.value.size > 0}
          title={canSave ? "" : "Settings cannot be saved here"}
          onClick={() => void this.save()}
        >
          {this.saving.value ? "Saving…" : modules ? "Save and reload" : "Save"}
        </button>
      </>
    );
  }

  /** A setting's row: its name left, its control right (a switch, a choice, a number) */
  private row(key: Key) {
    const setting = SETTINGS[key];
    return (
      <SettingRow key={setting.path} base={BASE} name={setting.label} hint={(setting as { hint?: string }).hint} attrs={{ "data-swt-setting": setting.path }}>
        {this.control(key)}
      </SettingRow>
    );
  }

  /** A setting's row, and the settings under it (shown as a module's own: while it has their value) */
  private rowWithUnder(key: Key) {
    const keys = keysUnder(key);
    if (keys.length === 0) return this.row(key);
    return (
      <div key={SETTINGS[key].path} class={`${BASE}-module`}>
        {this.row(key)}
        {keys.map((under) => (
          <div class={`${BASE}-module-settings`} hidden={this.values.value.get(SETTINGS[key].path) !== underOf(under)!.value}>
            {this.row(under)}
          </div>
        ))}
      </div>
    );
  }

  /** A setting's control: a switch, a choice or a number */
  private control(key: Key) {
    const setting = SETTINGS[key];
    const value = this.values.value.get(setting.path);
    const saving = this.saving.value;
    if (typeof setting.default === "boolean") return <Switch base={BASE} on={value === true} disabled={saving} changed={(on) => this.change(setting.path, on)} />;
    const choices = settingChoices(key, this.context.doc, value);
    if (choices.length) {
      return (
        <select disabled={saving} onChange={(event) => this.change(setting.path, event.currentTarget.value)}>
          {choices.map((choice) => (
            <option value={choice.value} selected={choice.value === value}>
              {choice.label}
            </option>
          ))}
        </select>
      );
    }
    return (
      <input
        class={this.invalid.value.has(setting.path) ? `${BASE}-invalid` : undefined}
        type="number"
        min="0"
        step="1"
        disabled={saving}
        defaultValue={String(this.initial.get(setting.path))}
        onInput={(event) => {
          const text = event.currentTarget.value;
          const parsed = (setting.parse as (v: unknown) => unknown)(text.trim() === "" ? undefined : Number(text));
          const invalid = new Set(this.invalid.peek());
          if (parsed === undefined) invalid.add(setting.path);
          else {
            invalid.delete(setting.path);
            this.change(setting.path, parsed);
          }
          if (invalid.size !== this.invalid.peek().size) this.invalid.value = invalid;
        }}
      />
    );
  }

  /** A module's row: its name and what it does, its switch; its own settings under it while it is on */
  private moduleRow(name: FeatureName) {
    const on = this.values.value.get(enabledPath(name)) === true;
    const keys = (Object.keys(SETTINGS) as Key[]).filter((key) => moduleOf(key) === name);
    return (
      <div key={name} class={`${BASE}-module`}>
        <SettingRow base={BASE} name={MODULE_LABELS[name]} hint={MODULE_DESCRIPTIONS[name]}>
          <Switch base={BASE} on={on} disabled={this.saving.value} box={{ "data-swt-module": name }} changed={(to) => this.change(enabledPath(name), to)} />
        </SettingRow>
        {keys.length > 0 ? (
          <div class={`${BASE}-module-settings`} hidden={!on}>
            {keys.map((key) => this.row(key))}
          </div>
        ) : null}
      </div>
    );
  }

  private change(path: string, value: unknown): void {
    if (this.values.peek().get(path) === value) return;
    this.values.value = new Map(this.values.peek()).set(path, value);
  }

  /** The settings changed (read in a part: followed) */
  private changed(): string[] {
    return Array.from(this.values.value).filter(([path, value]) => this.initial.get(path) !== value).map(([path]) => path);
  }

  private modulesChanged(): boolean {
    const values = this.values.value;
    return FEATURE_NAMES.some((name) => values.get(enabledPath(name)) !== this.initial.get(enabledPath(name)));
  }

  /**
   * Saves what changed, then closes; reloads for modules. Each value is written
   * as it is, its default too: the value shown may come from elsewhere (a part
   * set in one go, another block), which the managed block, coming last, overrides.
   */
  private async save(): Promise<void> {
    const changed = this.changed();
    if (this.saving.peek() || !this.context.canSave || changed.length === 0 || this.invalid.peek().size > 0) return;
    const values: Record<string, unknown> = {};
    for (const path of changed) values[path] = this.values.peek().get(path);
    const reload = this.modulesChanged();
    if (!(await this.form.save(() => this.context.save(values)))) return;
    this.close();
    if (reload) {
      const { ui } = this.context.platform;
      if (ui.reload) await ui.reload();
      else this.context.doc.defaultView?.location.reload();
      return;
    }
    this.context.saved();
  }
}
