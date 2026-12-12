// What every settings dialog keeps alike of its form (Silverware Table's, Database's, Tags', Toolbar's, Assets' and
// Layout's): whether it saves now, closing it (Esc, ×, a press beside it) asked first where changes would be lost and
// refused while it saves, and a save run once at a time, its failure told and the dialog left open. Each dialog keeps
// its values, what changed of them and its rows; its foot reads `saving`.
import { signal } from "@preact/signals";

export type SettingsFormOptions = {
  /** Whether a value differs from what was read as the dialog opened */
  readonly changed: () => boolean;
  /** The question asked before changes are lost, and how it is asked (the host's, else the browser's: shared/ask.ts) */
  readonly question: string;
  readonly ask: (question: string) => Promise<boolean>;
  /** A save that failed told (the dialog stays open, its values as they were) */
  readonly failed: (error: unknown) => void;
};

export class SettingsForm {
  /** Whether it saves now: Save, Cancel and closing wait meanwhile */
  readonly saving = signal(false);

  constructor(private readonly options: SettingsFormOptions) {}

  /** Esc, × or a press beside it: whether it closes (not while it saves; after asking where changes would be lost) */
  async dismiss(): Promise<boolean> {
    if (this.saving.peek()) return false;
    if (!this.options.changed()) return true;
    return this.options.ask(this.options.question);
  }

  /** `write` run as the form saves (nothing while it saves already), `saving` meanwhile; whether it saved (a failure told) */
  async save(write: () => unknown): Promise<boolean> {
    if (this.saving.peek()) return false;
    this.saving.value = true;
    try {
      await write();
    } catch (error) {
      this.saving.value = false;
      this.options.failed(error);
      return false;
    }
    this.saving.value = false;
    return true;
  }
}
