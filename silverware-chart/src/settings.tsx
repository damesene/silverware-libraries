// Silverware Chart's settings dialog: the command "Silverware Chart: Settings". Tabs General (the default height) and
// Modules (each one's switch, with what it does). It reads the configuration when it opens and writes nothing until
// Save, then reloads (Save and reload): the settings are read and the modules created as Silverware Chart starts.
// Silverware Core's dialog, the shared tabs and controls (shared/), its form shared/settingsform.ts, in the look of the
// other plugins' settings (classes `swc-settings-*`, the base of a chart's own Settings… dialog). Drawn by Preact once,
// from its state (signals its parts read: docs/silverware-preact.md, *State in an island*).
import { computed, signal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import { type Dialog, type Dialogs, overlays } from "silverware-core";
import { Button } from "../../shared/button.tsx";
import { SettingRow, Switch } from "../../shared/controls.tsx";
import { errorText } from "../../shared/errors.ts";
import { SettingsForm } from "../../shared/settingsform.ts";
import { TabButtons, TabPanel } from "../../shared/tabs.tsx";
import { HEIGHT_DESCRIPTION, HEIGHT_LABEL, MODULE_DESCRIPTIONS, MODULE_LABELS, MODULE_NAMES, type ModuleName, PATHS } from "./config.ts";

const BASE = "swc-settings";
const CLOSE_ICON =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>';

const TABS = [
  { id: "general", title: "General" },
  { id: "modules", title: "Modules" },
];

/** The settings as the dialog shows them: the height as written (empty: the default), each module on or off */
export type ChartSettingsValues = { readonly height: string; readonly modules: Readonly<Record<ModuleName, boolean>> };

/** Where the settings are read and saved: SilverBullet's configuration (the binding makes it of the core host's settings), a test's */
export type ChartSettingsStore = {
  read(): Promise<ChartSettingsValues>;
  // Whether they can be saved here (else the dialog only shows them)
  readonly canSave: boolean;
  // What changed, by path (undefined: back to the default)
  save(values: Readonly<Record<string, unknown>>): Promise<void>;
  // Saved: the page loaded anew, Silverware Chart started with them
  reload(): Promise<void>;
  confirm(question: string): Promise<boolean>;
  notify(message: string): void;
};

export class ChartSettingsDialog {
  private readonly dialogs: Dialogs;
  private dialog: Dialog | undefined;
  private initial: ChartSettingsValues | undefined;
  private readonly values = signal<ChartSettingsValues | undefined>(undefined);
  // Whether it saves, closing it asked first, a save at a time (shared/settingsform.ts)
  private readonly form = new SettingsForm({
    // (Where nothing can be saved, closing asks nothing: no change could be kept)
    changed: () => this.store.canSave && Object.keys(this.changed.peek()).length > 0,
    question: "Close the Silverware Chart settings without saving your changes?",
    ask: (question) => this.store.confirm(question),
    failed: (error) => this.store.notify(`Silverware Chart: the settings could not be saved (${errorText(error)})`),
  });
  private readonly saving = this.form.saving;
  private readonly tab = signal("general");
  /** What changed, by path */
  private readonly changed = computed((): Record<string, unknown> => {
    const { initial } = this;
    const values = this.values.value;
    if (!initial || !values) return {};
    const changed: Record<string, unknown> = {};
    const height = values.height.trim();
    if (height !== initial.height.trim()) changed[PATHS.height] = height || undefined;
    for (const name of MODULE_NAMES) if (values.modules[name] !== initial.modules[name]) changed[PATHS.module(name)] = values.modules[name];
    return changed;
  });

  constructor(
    doc: Document,
    private readonly store: ChartSettingsStore,
  ) {
    this.dialogs = overlays.dialogs(doc, { base: BASE, closeIcon: CLOSE_ICON });
  }

  get isOpen(): boolean {
    return this.dialogs.isOpen;
  }

  /** Reads the settings as configured now and shows them */
  async open(): Promise<void> {
    if (this.isOpen) return;
    const values = await this.store.read();
    this.initial = values;
    this.values.value = { height: values.height, modules: { ...values.modules } };
    this.saving.value = false;
    this.tab.value = "general";
    this.dialog = this.dialogs.open({
      title: "Silverware Chart settings",
      subtitle: "For the whole space: SilverBullet's configuration",
      bar: <Tabs settings={this} />,
      content: <Body settings={this} />,
      footer: <Foot settings={this} />,
      dismiss: () => this.form.dismiss(),
    });
  }

  close(): void {
    this.dialog?.close();
    this.dialog = undefined;
  }

  private set(change: (values: ChartSettingsValues) => ChartSettingsValues): void {
    const values = this.values.peek();
    if (values) this.values.value = change(values);
  }

  drawTabs(): ComponentChildren {
    return (
      <div class={`${BASE}-tabs`} role="tablist">
        <TabButtons base={BASE} prefix="swc" tabs={TABS} selected={this.tab.value} select={(id) => (this.tab.value = id)} />
      </div>
    );
  }

  drawBody(): ComponentChildren {
    const tab = this.tab.value;
    const values = this.values.value!;
    return (
      <>
        <TabPanel base={BASE} prefix="swc" id="general" selected={tab}>
          <div class={`${BASE}-card`} data-testid={`${BASE}-card`}>
            <SettingRow base={BASE} name={HEIGHT_LABEL} hint={HEIGHT_DESCRIPTION} attrs={{ "data-swc-setting": PATHS.height }}>
              <input type="text" value={values.height} placeholder="300px" onInput={(event) => this.set((v) => ({ ...v, height: event.currentTarget.value }))} />
            </SettingRow>
          </div>
        </TabPanel>
        <TabPanel base={BASE} prefix="swc" id="modules" selected={tab}>
          <div class={`${BASE}-card`} data-testid={`${BASE}-card`}>
            {MODULE_NAMES.map((name) => (
              <SettingRow key={name} base={BASE} name={MODULE_LABELS[name]} hint={MODULE_DESCRIPTIONS[name]}>
                <Switch base={BASE} on={values.modules[name]} box={{ "data-swc-module": name }} changed={(on) => this.set((v) => ({ ...v, modules: { ...v.modules, [name]: on } }))} />
              </SettingRow>
            ))}
          </div>
        </TabPanel>
      </>
    );
  }

  /** The foot: a note (that they apply once it reloads, or why it cannot save), Cancel, Save and reload */
  drawFoot(): ComponentChildren {
    const changed = Object.keys(this.changed.value).length > 0;
    const saving = this.saving.value;
    const { canSave } = this.store;
    return (
      <>
        <div class={`${BASE}-note`} data-testid={`${BASE}-note`}>
          {!canSave ? "Settings cannot be saved here." : changed ? "They apply once the page reloads." : ""}
        </div>
        <Button
          class={`${BASE}-cancel`}
          data-testid={`${BASE}-cancel`}
          run={() => {
            if (!this.saving.peek()) this.close();
          }}
        >
          Cancel
        </Button>
        <Button class={`${BASE}-save`} data-testid={`${BASE}-save`} disabled={saving || !canSave || !changed} title={canSave ? "" : "Settings cannot be saved here"} run={() => void this.save()}>
          {saving ? "Saving…" : "Save and reload"}
        </Button>
      </>
    );
  }

  /** Saves what changed, closes and reloads */
  private async save(): Promise<void> {
    const changed = this.changed.peek();
    if (this.saving.peek() || !this.store.canSave || !Object.keys(changed).length) return;
    if (!(await this.form.save(() => this.store.save(changed)))) return;
    this.close();
    await this.store.reload();
  }
}

// The dialog's parts, each drawn once in Silverware Core's dialog and again by the state it reads
function Tabs({ settings }: { readonly settings: ChartSettingsDialog }) {
  return <>{settings.drawTabs()}</>;
}

function Body({ settings }: { readonly settings: ChartSettingsDialog }) {
  return <>{settings.drawBody()}</>;
}

function Foot({ settings }: { readonly settings: ChartSettingsDialog }) {
  return <>{settings.drawFoot()}</>;
}
