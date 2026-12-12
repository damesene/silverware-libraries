// Silverware Assets' settings window ("Silverware Assets: Settings"): its tabs (Files, Appearance: ui/mediatab.tsx;
// Markdown: what changes SilverBullet's own behaviour, its plain markdown view), saved together on Save. Cancel closes without asking; Esc, × or a press beside it ask where changes would be lost. The
// dialog Silverware Core draws, shared tabs (shared/tabs.tsx), classes `swa-dialog-*`; drawn by Preact once, from the
// window's and its tabs' state (signals its bar, body and foot, `Part`s of the core's dialog, read: docs/silverware-
// preact.md, *State in an island*).
import { SettingsForm } from "../../../shared/settingsform.ts";
import { batch, signal } from "@preact/signals";
import { type Dialog, type Dialogs, overlays } from "silverware-core";
import { Part } from "../../../shared/part.tsx";
import { TabButtons, TabPanel } from "../../../shared/tabs.tsx";
import type { SyntaxModeSettings } from "../model/settings.ts";
import type { SettingsTab } from "./mediatab.tsx";
import { errorText } from "../../../shared/errors.ts";

const BASE = "swa-dialog";
const CLOSE_ICON =
  '<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';

/** The Markdown tab: a box each, what happens while SilverBullet shows the markdown as written */
export function markdownTab(settings: SyntaxModeSettings, save: (settings: SyntaxModeSettings) => Promise<string | undefined>): SettingsTab {
  const hide = signal(settings.hideAssets);
  const current = (): SyntaxModeSettings => ({ hideAssets: hide.value });
  return {
    id: "markdown",
    title: "Markdown",
    class: "swa-settings-markdown",
    // (docs/archive/silverware-assets-files-tab.md: that it changes SilverBullet's own behaviour said first, the view it applies
    // in told, the box what we do, Off what SilverBullet does)
    view: (readOnly) => (
      <>
        <p class="swa-settings-intro" data-testid="swa-settings-intro">This setting changes how SilverBullet itself behaves. Turn it off to get SilverBullet's own behaviour back.</p>
        <section class="swa-settings-section">
          <div class="swa-settings-heading" data-testid="swa-settings-heading">Plain markdown view</div>
          <p class="swa-settings-note">SilverBullet can show a page as plain markdown, without formatting (command Editor: Toggle Markdown Syntax Rendering). It still draws embedded files there, under their markdown.</p>
          <label class="swa-settings-check" data-testid="swa-settings-check">
            <input
              type="checkbox"
              checked={hide.value}
              disabled={readOnly}
              onChange={(event) => void (hide.value = event.currentTarget.checked)}
            />
            Hide embedded files in this view
          </label>
          <p class="swa-settings-note">On: ![[photo.png]] stays plain text, like the rest of the page.</p>
          <p class="swa-settings-note">Off (SilverBullet's own): the photo is drawn under its line.</p>
        </section>
      </>
    ),
    changed: () => current().hideAssets !== settings.hideAssets,
    save: () => save(current()),
  };
}

export type SettingsWindowStore = {
  // Whether settings can be saved here (else they are shown, not changed)
  readonly canSave: boolean;
  confirm(question: string): Promise<boolean>;
};

/** The settings window, one per window (opened again: the one open closed first) */
export class SettingsWindow {
  private readonly dialogs: Dialogs;

  constructor(doc: Document) {
    this.dialogs = overlays.dialogs(doc, { base: BASE, closeIcon: CLOSE_ICON });
  }

  open(list: readonly SettingsTab[], store: SettingsWindowStore): void {
    // Its state: the tab picked, whether it saves, why it did not
    const selected = signal(list[0]?.id ?? "");
    const note = signal("");
    const problem = signal(false);
    const changed = () => list.some((tab) => tab.changed());
    // Whether it saves, closing it asked first (shared/settingsform.ts); its save its own: each tab in turn, why one did
    // not save shown in the foot
    const form = new SettingsForm({ changed, question: "Close the settings without saving your changes?", ask: (question) => store.confirm(question), failed: () => undefined });
    const { saving } = form;
    // (Settings that cannot be saved: shown, their fields still, Save off; the Appearance tab's switch and samples left
    // to look at, as nothing they change is kept)
    const readOnly = !store.canSave;
    let dialog: Dialog | undefined;
    let closed = false;
    const save = async () => {
      if (saving.peek() || !changed()) return;
      batch(() => {
        saving.value = true;
        note.value = "Saving…";
        problem.value = false;
      });
      // (Each tab that changed, one after another: each writes the configuration page)
      let why: string | undefined;
      for (const tab of list) {
        if (why || !tab.changed()) continue;
        try {
          why = await tab.save();
        } catch (error) {
          why = errorText(error);
        }
      }
      saving.value = false;
      if (closed) return;
      if (why) {
        batch(() => {
          note.value = `Not saved: ${why}`;
          problem.value = true;
        });
        return;
      }
      dialog?.close();
    };
    const bar = () => <TabButtons base={BASE} prefix="swa" tabs={list.map(({ id, title }) => ({ id, title }))} selected={selected.value} select={(id) => void (selected.value = id)} />;
    const body = () =>
      list.map((tab) => (
        <TabPanel key={tab.id} base={BASE} prefix="swa" id={tab.id} selected={selected.value} class={tab.class} attrs={tab.attrs}>
          {tab.view(readOnly)}
        </TabPanel>
      ));
    const foot = () => (
      <>
        <div class={problem.value ? `${BASE}-note ${BASE}-problem` : `${BASE}-note`} data-testid={`${BASE}-note`}>{store.canSave ? note.value : "Settings cannot be saved here."}</div>
        <button
          type="button"
          class={`${BASE}-cancel`} data-testid={`${BASE}-cancel`}
          onClick={(event) => {
            event.preventDefault();
            if (!saving.peek()) dialog?.close();
          }}
        >
          Cancel
        </button>
        <button
          type="button"
          class={`${BASE}-save`} data-testid={`${BASE}-save`}
          disabled={saving.value || !store.canSave || !changed()}
          onClick={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          Save
        </button>
      </>
    );
    dialog = this.dialogs.open({
      title: "Silverware Assets",
      subtitle: "How embedded and linked files are shown",
      className: "swa-settings-window",
      bar: (
        <div class={`${BASE}-tabs`} role="tablist">
          <Part part={bar} />
        </div>
      ),
      content: <Part part={body} />,
      footer: <Part part={foot} />,
      dismiss: () => form.dismiss(),
      closed: () => void (closed = true),
    });
  }
}
