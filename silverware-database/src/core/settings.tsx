// The settings dialog (the command "Silverware Database: Settings"): tabs
// General (Silverware Database's own settings, core/general.ts), Views and
// Modules, each view and module with its switch (`enabled`) and, under it
// while it is on, the settings it declares, built-in and the user's alike. It reads the settings as it opens and writes nothing until Save;
// saved, the modules are started anew and the places drawn anew (a view reads
// its settings as it is drawn: no reload). The shared dialog, tabs and controls (shared/), in
// the look of the other plugins' settings (classes `swd-settings-*`). Drawn by Preact once, from its state (signals its
// parts read: the tab picked, the values, the numbers typed that do not read; docs/silverware-preact.md, *State in an
// island*).
import { signal } from "@preact/signals";
import { Fragment, type VNode } from "preact";
import { confirmed } from "../../../shared/ask.ts";
import { SettingsForm } from "../../../shared/settingsform.ts";
import { SettingRow, Switch } from "../../../shared/controls.tsx";
import { type Dialog, type Dialogs, overlays } from "silverware-core";
import { Part } from "../../../shared/part.tsx";
import type { Settings, UserInterface } from "../../../shared/platform.ts";
import { TabButtons, TabPanel } from "../../../shared/tabs.tsx";
import { type ModuleDefinition, moduleSettingPath } from "./module.ts";
import { viewSettingPath } from "./place.ts";
import { GENERAL_SETTINGS, generalSettingPath, validateNumberSetting } from "./general.ts";
import type { ViewSetting } from "./view.ts";
import type { ViewRegistry } from "./views.ts";
import { errorText } from "../../../shared/errors.ts";

const BASE = "swd-settings";
const CLOSE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>';

export type SettingsDialogOptions = {
  readonly views: ViewRegistry;
  readonly modules?: readonly ModuleDefinition[];
  readonly settings: Settings;
  readonly ui: Pick<UserInterface, "notify" | "ask">;
  /** The settings saved: what is shown drawn anew with them */
  readonly saved: () => void;
};

// A view or a module as the dialog shows it: its switch, its settings, where they are kept
type Switchable = {
  readonly name: string;
  readonly label: string;
  readonly hint: string;
  readonly settings: readonly ViewSetting[];
  readonly path: (key: string) => string;
  readonly kind: "view" | "module";
};

// Silverware Database's own settings as the dialog shows them: no switch of their own, always kept
const GENERAL = { settings: GENERAL_SETTINGS, path: generalSettingPath };

export class SettingsDialog {
  private readonly dialogs: Dialogs;
  private dialog: Dialog | undefined;
  // The values by path as read, and as changed in the dialog (a new map as one changes)
  private initial = new Map<string, unknown>();
  private readonly values = signal<ReadonlyMap<string, unknown>>(new Map());
  // Whether it saves, closing it asked first, a save at a time (shared/settingsform.ts)
  private readonly form = new SettingsForm({
    changed: () => Object.keys(this.changed()).length > 0,
    question: "Close the Silverware Database settings without saving your changes?",
    ask: (question) => confirmed(this.options.ui, question, { win: this.doc.defaultView }),
    failed: (error) => this.options.ui.notify(`Silverware Database: the settings could not be saved (${errorText(error)})`, { type: "error" }),
  });
  private readonly saving = this.form.saving;
  // Opening (its settings read): a second command meanwhile opens no second dialog
  private opening = false;
  // The tab shown
  private readonly tab = signal("general");
  // The number fields typed in (by path), and why each that does not read does not (none where it reads)
  private readonly typed = signal<ReadonlySet<string>>(new Set());
  private readonly problems = signal<ReadonlyMap<string, string>>(new Map());

  constructor(
    private readonly doc: Document,
    private readonly options: SettingsDialogOptions,
  ) {
    this.dialogs = overlays.dialogs(doc, { base: BASE, closeIcon: CLOSE });
  }

  get isOpen(): boolean {
    return this.dialogs.isOpen;
  }

  /** Reads the settings as configured now and shows them */
  async open(): Promise<void> {
    if (this.isOpen || this.opening) return;
    this.opening = true;
    try {
      await this.read();
    } finally {
      this.opening = false;
    }
    this.render();
  }

  /** The views and the modules, each as the dialog shows it */
  private switchables(): { readonly views: Switchable[]; readonly modules: Switchable[] } {
    return {
      views: this.options.views.all().map((view) => ({ name: view.name, label: view.label, hint: `The view ${view.name}: offered in the switcher above every database`, settings: view.settings ?? [], path: (key) => viewSettingPath(view.name, key), kind: "view" })),
      modules: (this.options.modules ?? []).map((module) => ({ name: module.name, label: module.label, hint: module.description, settings: module.settings ?? [], path: (key) => moduleSettingPath(module.name, key), kind: "module" })),
    };
  }

  private async read(): Promise<void> {
    const { settings } = this.options;
    const { views, modules } = this.switchables();
    this.initial = new Map();
    for (const setting of GENERAL.settings) this.initial.set(GENERAL.path(setting.key), await settings.get(GENERAL.path(setting.key), setting.default));
    for (const one of [...views, ...modules]) {
      this.initial.set(one.path("enabled"), (await settings.get(one.path("enabled"), true)) !== false);
      for (const setting of one.settings) this.initial.set(one.path(setting.key), await settings.get(one.path(setting.key), setting.default));
    }
    this.values.value = new Map(this.initial);
    this.tab.value = "general";
    this.typed.value = new Set();
    this.problems.value = new Map();
    // A number configured that does not read, or outside its range, marked as the dialog opens (the views read its
    // default meanwhile), holding nothing back
    for (const one of [GENERAL, ...views, ...modules])
      for (const setting of one.settings) {
        const value = this.values.peek().get(one.path(setting.key));
        const text = value === undefined || value === null ? "" : String(value);
        if (setting.control === "number" && text.trim() !== "") this.mark(one.path(setting.key), setting, text);
      }
  }

  close(): void {
    this.dialog?.close();
    this.dialog = undefined;
  }

  private render(): void {
    const { views, modules } = this.switchables();
    const tabs = [
      { id: "general", title: "General" },
      { id: "views", title: "Views" },
      { id: "modules", title: "Modules" },
    ];
    const panelOf = (id: string, list: readonly Switchable[], none: string) => (
      <TabPanel base={BASE} prefix="swd" id={id} selected={this.tab.value}>
        {list.length ? <div class={`${BASE}-card`} data-testid={`${BASE}-card`}>{list.map((one) => this.rows(one))}</div> : <p class={`${BASE}-hint`}>{none}</p>}
      </TabPanel>
    );
    const canSave = !!this.options.settings.save;
    this.dialog = this.dialogs.open({
      title: "Silverware Database settings",
      subtitle: "For the whole space: saved in its configuration",
      bar: (
        <div class={`${BASE}-tabs`} role="tablist">
          <Part part={() => <TabButtons base={BASE} prefix="swd" tabs={tabs} selected={this.tab.value} select={(id) => (this.tab.value = id)} />} />
        </div>
      ),
      content: (
        <Part
          part={() => (
            <>
              <TabPanel base={BASE} prefix="swd" id="general" selected={this.tab.value}>
                <div class={`${BASE}-card`} data-testid={`${BASE}-card`}>{GENERAL.settings.map((setting) => this.settingRow(GENERAL, setting))}</div>
              </TabPanel>
              {panelOf("views", views, "No view is defined yet.")}
              {panelOf("modules", modules, "No module is defined.")}
            </>
          )}
        />
      ),
      footer: (
        <Part
          part={() => (
        <>
          <div class={`${BASE}-note`} data-testid={`${BASE}-note`}>{canSave ? null : "Settings cannot be saved here."}</div>
          <button
            class={`${BASE}-cancel`} data-testid={`${BASE}-cancel`}
            type="button"
            onClick={(event) => {
              event.preventDefault();
              if (!this.saving.peek()) this.close();
            }}
          >
            Cancel
          </button>
          <button
            class={`${BASE}-save`} data-testid={`${BASE}-save`}
            type="button"
            // (A number typed that does not read: nothing saved until it does; one configured so holds nothing back)
            disabled={!this.canSave()}
            onClick={(event) => {
              event.preventDefault();
              void this.save();
            }}
          >
            {this.saving.value ? "Saving…" : "Save"}
          </button>
        </>
          )}
        />
      ),
      dismiss: () => this.form.dismiss(),
    });
  }

  /** Whether Save saves now: something changed, nothing typed that does not read, a way to save, none going on */
  private canSave(): boolean {
    const problems = this.problems.value;
    const typedWrong = [...this.typed.value].some((path) => problems.has(path));
    return !this.saving.value && !!this.options.settings.save && Object.keys(this.changed()).length > 0 && !typedWrong;
  }

  /** A view's or a module's switch, and its own settings under it while it is on */
  private rows(one: Switchable) {
    const enabled = one.path("enabled");
    const on = this.values.value.get(enabled) !== false;
    return (
      <Fragment key={`${one.kind}:${one.name}`}>
        <SettingRow base={BASE} name={one.label} hint={one.hint}>
          <Switch
            base={BASE}
            on={on}
            box={one.kind === "view" ? { "data-swd-view": one.name } : { "data-swd-module": one.name }}
            changed={(to) => this.set(enabled, to)}
          />
        </SettingRow>
        {one.settings.length ? (
          <div class={`${BASE}-module-settings`} hidden={!on}>
            {one.settings.map((setting) => this.settingRow(one, setting))}
          </div>
        ) : null}
      </Fragment>
    );
  }

  /** Why a number typed (or configured) does not read, or is outside its range, kept by its path; none where it reads */
  private mark(path: string, setting: ViewSetting, text: string): string | undefined {
    const problem = text.trim() === "" ? "no number" : validateNumberSetting(setting, Number(text));
    const problems = new Map(this.problems.peek());
    if (problem) problems.set(path, problem);
    else problems.delete(path);
    this.problems.value = problems;
    return problem;
  }

  /** A value as changed in the dialog */
  private set(path: string, value: unknown): void {
    this.values.value = new Map(this.values.peek()).set(path, value);
  }

  /** A setting's row of the control its declaration names */
  private settingRow(one: Pick<Switchable, "path">, setting: ViewSetting) {
    const path = one.path(setting.key);
    const value = this.values.value.get(path);
    const set = (next: unknown) => this.set(path, next);
    let control: VNode;
    if (setting.control === "switch") control = <Switch base={BASE} on={value === true} changed={set} span={{ "data-swd-setting": path }} />;
    else if (setting.control === "choice") {
      const choices = setting.choices ?? [];
      control = (
        <select data-swd-setting={path} onChange={(event) => set(event.currentTarget.value)}>
          {/* A value kept that is none of its choices shown as it is (picking a choice is then a change) */}
          {choices.includes(String(this.initial.get(path))) ? null : (
            <option key="kept" value={String(this.initial.get(path))} disabled selected={String(value) === String(this.initial.get(path))}>
              {String(this.initial.get(path))}
            </option>
          )}
          {choices.map((choice) => (
            <option key={choice} value={choice} selected={choice === value}>
              {choice}
            </option>
          ))}
        </select>
      );
    } else {
      const number = setting.control === "number";
      // A number that does not read, or outside its range, is shown so (why in its title) and not kept; one configured
      // so marked as the dialog opens (the views read its default meanwhile), the rest saved as they change
      const problem = this.problems.value.get(path);
      const typed = this.typed.value.has(path);
      const marked = number && (typed || problem !== undefined || (value !== undefined && value !== null && String(value).trim() !== ""));
      const attributes = {
        "data-swd-setting": path,
        // (Its text the browser's as it is typed: the value as read alone given)
        defaultValue: value === undefined || value === null ? "" : String(value),
        class: problem ? `${BASE}-invalid` : undefined,
        title: !marked ? undefined : !problem ? "" : typed ? `Not saved: ${problem}` : `Read as ${String(setting.default)}: ${problem}`,
        "data-swd-typed": typed ? "" : undefined,
        onInput: (event: { readonly currentTarget: HTMLInputElement }) => {
          const text = event.currentTarget.value;
          if (!number) return set(text);
          // (Typed in: a number that does not read holds the dialog's Save back, till it does)
          if (!this.typed.peek().has(path)) this.typed.value = new Set(this.typed.peek()).add(path);
          if (!this.mark(path, setting, text)) set(Number(text));
        },
      };
      control = number ? (
        <input type="number" {...attributes} min={setting.min === undefined ? undefined : String(setting.min)} max={setting.max === undefined ? undefined : String(setting.max)} step={setting.whole ? "1" : "any"} />
      ) : (
        <input type="text" {...attributes} />
      );
    }
    return (
      <SettingRow key={path} base={BASE} name={setting.label} hint={setting.hint}>
        {control}
      </SettingRow>
    );
  }

  private changed(): Record<string, unknown> {
    const changed: Record<string, unknown> = {};
    for (const [path, value] of this.values.value) if (JSON.stringify(value) !== JSON.stringify(this.initial.get(path))) changed[path] = value;
    return changed;
  }

  /** Saves what changed, closes and draws what is shown anew */
  private async save(): Promise<void> {
    const changed = this.changed();
    if (!this.canSave() || !this.options.settings.save) return;
    if (!(await this.form.save(() => this.options.settings.save?.(changed)))) return;
    this.close();
    this.options.saved();
  }
}
