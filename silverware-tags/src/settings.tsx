// The settings dialog: the command "Silverware Tags: Settings" and the gear in
// the window's foot. Tabs General (Hide and protect library pages) and Modules
// (each one's switch, with what it does). It reads the configuration when it
// opens and writes nothing until Save, then reloads (Save and reload): modules
// are created, and the init page defines their commands and the panel (its
// Meta segment by the protection of meta pages), as Silverware Tags starts. Of
// one height whatever its tab shows.
// Silverware Core's dialog, the shared tabs and controls (shared/), in the
// toolbar's settings' look (classes `swg-settings-*`). Drawn by Preact once,
// from its state (signals its parts read: docs/silverware-preact.md, *State in
// an island*).
import { SettingsForm } from "../../shared/settingsform.ts";
import { computed, signal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import { type Dialog, type Dialogs, overlays } from "silverware-core";
import { Button } from "../../shared/button.tsx";
import { SettingRow, Switch } from "../../shared/controls.tsx";
import { TabButtons, TabPanel } from "../../shared/tabs.tsx";
import { MODULE_DESCRIPTIONS, MODULE_LABELS, MODULE_NAMES, type ModuleName, NEW_TAGS_FORM_LABELS, NEW_TAGS_FORMS, type NewTagsForm, PATHS, type Settings } from "./config.ts";
import { ICONS } from "./ui/icons.ts";

const BASE = "swg-settings";

const TABS = [
  { id: "general", title: "General" },
  { id: "modules", title: "Modules" },
];

/** Where the settings are read and saved: SilverBullet's configuration (the entry, host/silverbullet/index.ts, makes it of the core host's settings), the playground's store */
export type SettingsStore = {
  read(): Promise<Settings>;
  // Whether they can be saved here (else the dialog only shows them)
  readonly canSave: boolean;
  // What changed, by path
  save(values: Readonly<Record<string, unknown>>): Promise<void>;
  // Saved: the page loaded anew, Silverware Tags started with them
  reload(): Promise<void>;
  confirm(question: string): Promise<boolean>;
  flash(message: string, type: "info" | "error"): void;
};

type Values = { protectMeta: boolean; pageFirst: boolean; newTagsForm: NewTagsForm; modules: Record<ModuleName, boolean> };

export class SettingsDialog {
  private readonly dialogs: Dialogs;
  private dialog: Dialog | undefined;
  private initial: Values | undefined;
  private readonly values = signal<Values | undefined>(undefined);
  // Whether it saves, closing it asked first, a save at a time (shared/settingsform.ts)
  private readonly form = new SettingsForm({
    changed: () => Object.keys(this.changed.peek()).length > 0,
    question: "Close the Silverware Tags settings without saving your changes?",
    ask: (question) => this.store.confirm(question),
    failed: (e) => this.store.flash(`Silverware Tags: the settings could not be saved (${String(e)})`, "error"),
  });
  private readonly saving = this.form.saving;
  // The tab shown
  private readonly tab = signal("general");
  /** What changed, by path */
  private readonly changed = computed((): Record<string, unknown> => {
    const { initial } = this;
    const values = this.values.value;
    if (!initial || !values) return {};
    const changed: Record<string, unknown> = {};
    if (values.protectMeta !== initial.protectMeta) changed[PATHS.protectMeta] = values.protectMeta;
    if (values.pageFirst !== initial.pageFirst) changed[PATHS.pageFirst] = values.pageFirst;
    if (values.newTagsForm !== initial.newTagsForm) changed[PATHS.newTagsForm] = values.newTagsForm;
    for (const name of MODULE_NAMES) if (values.modules[name] !== initial.modules[name]) changed[PATHS.module(name)] = values.modules[name];
    return changed;
  });

  constructor(
    doc: Document,
    private readonly store: SettingsStore,
    // Where the host's own pages are, as the user is told (SilverBullet's library pages: under Library/); none where none are
    private readonly hostPagesWhere?: string,
  ) {
    this.dialogs = overlays.dialogs(doc, { base: BASE, closeIcon: ICONS.close });
  }

  get isOpen(): boolean {
    return this.dialogs.isOpen;
  }

  /** Reads the settings as configured now and shows them */
  async open(): Promise<void> {
    if (this.isOpen) return;
    const settings = await this.store.read();
    const modules = Object.fromEntries(MODULE_NAMES.map((name) => [name, settings.modules.has(name)])) as Record<ModuleName, boolean>;
    this.initial = { protectMeta: settings.protectMeta, pageFirst: settings.pageFirst, newTagsForm: settings.newTagsForm, modules };
    this.values.value = { protectMeta: settings.protectMeta, pageFirst: settings.pageFirst, newTagsForm: settings.newTagsForm, modules: { ...modules } };
    this.saving.value = false;
    this.tab.value = "general";
    this.dialog = this.dialogs.open({
      title: "Silverware Tags settings",
      subtitle: "For the whole space: SilverBullet's configuration",
      bar: <SettingsTabs settings={this} />,
      content: <SettingsBody settings={this} />,
      footer: <SettingsFoot settings={this} />,
      dismiss: () => this.form.dismiss(),
    });
  }

  /** A value changed */
  private set(change: (values: Values) => Values): void {
    const values = this.values.peek();
    if (values) this.values.value = change(values);
  }

  drawTabs(): ComponentChildren {
    return (
      <div class={`${BASE}-tabs`} role="tablist">
        <TabButtons base={BASE} prefix="swg" tabs={TABS} selected={this.tab.value} select={(id) => (this.tab.value = id)} />
      </div>
    );
  }

  drawBody(): ComponentChildren {
    const tab = this.tab.value;
    return (
      <>
        <TabPanel base={BASE} prefix="swg" id="general" selected={tab}>
          {this.general()}
        </TabPanel>
        <TabPanel base={BASE} prefix="swg" id="modules" selected={tab}>
          {this.modules()}
        </TabPanel>
      </>
    );
  }

  /** General: the protection of library pages, the panel's order, how new tags are written */
  private general(): ComponentChildren {
    const values = this.values.value!;
    return (
      <div class={`${BASE}-card`} data-testid={`${BASE}-card`}>
        <SettingRow
          base={BASE}
          name="Hide and protect library pages"
          hint={`SilverBullet's own pages (${this.hostPagesWhere ? `${this.hostPagesWhere}: ` : ""}libraries, the configuration, its API) are left out: their tags show nowhere, and no change touches them (a rename of a tag they use too renames it everywhere else); tags meta and under it (what SilverBullet tells templates and libraries by) are left out of the view too. Off: they show, the meta tags apart (Meta), and changes reach them.`}
          attrs={{ "data-swg-setting": PATHS.protectMeta }}
        >
          <Switch base={BASE} on={values.protectMeta} changed={(on) => this.set((v) => ({ ...v, protectMeta: on }))} />
        </SettingRow>
        <SettingRow base={BASE} name="List this page's tags first in the Tags panel" hint="Tags used on the page you are viewing appear at the top. Off: all tags are sorted by name, folders first." attrs={{ "data-swg-setting": PATHS.pageFirst }}>
          <Switch base={BASE} on={values.pageFirst} changed={(on) => this.set((v) => ({ ...v, pageFirst: on }))} />
        </SettingRow>
        <SettingRow
          base={BASE}
          name="How new tags are written"
          hint="Where a page has no tags yet: on one line in brackets (tags: [a, b]), as - lines, or as a string (tags: a, b; a tag with a space in it makes it [ ]). A page that has tags keeps their form."
          attrs={{ "data-swg-setting": PATHS.newTagsForm }}
        >
          <select
            value={values.newTagsForm}
            onChange={(e) => {
              const form = e.currentTarget.value as NewTagsForm;
              this.set((v) => ({ ...v, newTagsForm: form }));
            }}
          >
            {NEW_TAGS_FORMS.map((value) => (
              <option key={value} value={value}>
                {NEW_TAGS_FORM_LABELS[value]}
              </option>
            ))}
          </select>
        </SettingRow>
      </div>
    );
  }

  /** Modules: each one's switch */
  private modules(): ComponentChildren {
    const values = this.values.value!;
    return (
      <div class={`${BASE}-card`} data-testid={`${BASE}-card`}>
        {MODULE_NAMES.map((name) => (
          <SettingRow key={name} base={BASE} name={MODULE_LABELS[name]} hint={MODULE_DESCRIPTIONS[name]}>
            <Switch base={BASE} on={values.modules[name]} box={{ "data-swg-module": name }} changed={(on) => this.set((v) => ({ ...v, modules: { ...v.modules, [name]: on } }))} />
          </SettingRow>
        ))}
      </div>
    );
  }

  /** The foot: a note (that it reloads, or why it cannot save), Cancel, Save and reload */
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

  close(): void {
    this.dialog?.close();
    this.dialog = undefined;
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
function SettingsTabs({ settings }: { readonly settings: SettingsDialog }) {
  return <>{settings.drawTabs()}</>;
}

function SettingsBody({ settings }: { readonly settings: SettingsDialog }) {
  return <>{settings.drawBody()}</>;
}

function SettingsFoot({ settings }: { readonly settings: SettingsDialog }) {
  return <>{settings.drawFoot()}</>;
}
