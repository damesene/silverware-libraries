// The dialog deleting a database (its menu's Delete database…, the binding's
// command): what goes found first (every document read for its places, the
// progress shown), then said (its items, its own document, the documents its
// places are in, Undo while the window stays), deleted only once its name is
// typed (the plugin's least undoable change), written whole or not at all
// (`DatabaseCore.planDeleteDatabase`), its progress shown as the documents go.
// The shared dialog in the settings' look (`swd-settings`), a class of its own
// (`swd-delete-database`). Drawn by Preact once, from its state (signals its parts read; docs/silverware-preact.md,
// *State in an island*).
import { signal } from "@preact/signals";
import { overlays } from "silverware-core";
import { afterDrawn } from "../../../shared/afterdrawn.ts";
import { Part } from "../../../shared/part.tsx";
import type { Noun } from "../domain/noun.ts";
import type { DatabaseCore, Proposal } from "./core.ts";
import { ICONS } from "./icons.ts";
import { errorText } from "../../../shared/errors.ts";

const BASE = "swd-settings";
// How many documents its places are in are named before "and N more"
const NAMED = 5;

export type DeleteDatabaseHost = {
  readonly document: Document;
  readonly core: DatabaseCore;
  readonly noun: Noun;
  notify(message: string): void;
  /** Told once the deletion was written (in part too): the places shown follow it (a block left shows its database gone) */
  written?(): void;
  /**
   * The space's files and their deletion (the host's): where the database keeps a folder of files uploaded for it
   * (`DatabaseCore.filesFolderOf`) and it holds any, offered for deletion with it (not by default). None: not offered
   */
  readonly files?: { list(): Promise<readonly string[]>; remove(paths: readonly string[]): Promise<readonly string[]> };
};

const number = (n: number) => n.toLocaleString("en-US");

/** The database `id` (named `name`) deleted through a dialog: found, said, its name typed, written */
export function openDeleteDatabase(host: DeleteDatabaseHost, id: string, name: string): void {
  const doc = host.document;
  const { noun } = host;
  const dialogs = overlays.dialogs(doc, { base: BASE, closeIcon: ICONS.close });
  const many = (n: number, one: string, more: string) => `${number(n)} ${n === 1 ? one : more}`;
  // Planning (its documents read), then ready, then writing: Esc and Cancel close it until it writes
  const state = signal<"finding" | "ready" | "writing" | "done">("finding");
  let proposal: Proposal | undefined;
  // What it says: how far it is (or why it cannot delete it), what goes once found
  const status = signal(`Reading its ${noun.many}…`);
  const problem = signal(false);
  const lines = signal<readonly string[] | undefined>(undefined);
  // Its folder of files, where it has any: deleted with it where ticked
  let files: readonly string[] = [];
  const filesNote = signal<string | undefined>(undefined);
  let filesTicked = false;
  // The name typed (the field's text the browser's, followed as typed)
  const typedText = signal("");
  let field: HTMLInputElement | null = null;
  const typed = () => typedText.value.trim() === name.trim();
  const body = () => (
    <>
      <p class={`swd-delete-status${problem.value ? " swd-delete-problem" : ""}`} role="status">
        {status.value || null}
      </p>
      <ul class="swd-delete-lines" data-testid="swd-delete-lines" hidden={!lines.value}>
        {lines.value?.map((text, at) => <li key={at}>{text}</li>)}
      </ul>
      <label class="swd-delete-files" data-testid="swd-delete-files" hidden={filesNote.value === undefined}>
        <input type="checkbox" onChange={(event) => void (filesTicked = event.currentTarget.checked)} />
        <span>{filesNote.value ?? null}</span>
      </label>
      <label class="swd-delete-ask" data-testid="swd-delete-ask" hidden={state.value === "finding"}>
        <span>{`Type ${name} to delete it`}</span>
        <input
          ref={(element) => void (field = element)}
          class="swd-delete-name" data-testid="swd-delete-name"
          aria-label={`The database's name, ${name}`}
          autocomplete="off"
          spellcheck={false}
          disabled={state.value !== "ready"}
          onInput={(event) => void (typedText.value = event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && state.peek() === "ready" && typed()) {
              event.preventDefault();
              void write();
            }
          }}
        />
      </label>
    </>
  );
  // (Its buttons alone: the dialog puts them in its foot)
  const foot = () => (
    <>
      <button ref={(button) => void (cancel = button)} class={`${BASE}-cancel`} data-testid={`${BASE}-cancel`} type="button" disabled={state.value === "writing"} onClick={() => dialog.close()}>
        {problem.value ? "Close" : "Cancel"}
      </button>
      <button class={`${BASE}-save swd-delete-confirm`} data-testid="swd-delete-confirm" type="button" hidden={problem.value} disabled={state.value !== "ready" || !typed()} onClick={() => void write()}>
        Delete
      </button>
    </>
  );
  let cancel: HTMLButtonElement | null = null;
  const dialog = dialogs.open({
    title: `Delete the database "${name}"`,
    subtitle: `Its items, its own ${noun.one} and its views`,
    className: "swd-delete-database",
    content: (
      <div class="swd-delete-body">
        <Part part={body} />
      </div>
    ),
    footer: <Part part={foot} />,
    dismiss: () => state.peek() !== "writing",
    closed: () => {
      if (state.peek() !== "writing") state.value = "done";
    },
  });
  (cancel as HTMLButtonElement | null)?.focus({ preventScroll: true });

  // What goes, found (every document read: told as it goes)
  void (async () => {
    // Two steps told: its own documents read (each kept for Undo), then every other one looked through for its views
    const told = (text: string) => {
      if (state.peek() === "finding") status.value = text;
    };
    const made = await host.core.planDeleteDatabase(id, {
      reading: (done, of) => told(`Reading its ${noun.many}: ${number(done)} of ${number(of)}…`),
      finding: (done, of) => told(`Looking for its views on other ${noun.many}: ${number(done)} of ${number(of)} read…`),
    });
    if (state.peek() !== "finding") return;
    if ("problem" in made) {
      // (Said by the core too: here, where the dialog is)
      status.value = made.problem;
      problem.value = true;
      return;
    }
    proposal = made;
    const items = made.plan.planned.filter((one) => "item" in one.target).length;
    const places = made.places?.documents ?? [];
    const byHand = made.places?.byHand ?? [];
    const listed = (documents: readonly string[]) => documents.slice(0, NAMED).join(", ") + (documents.length > NAMED ? ` and ${number(documents.length - NAMED)} more` : "");
    const pages = made.documents?.count ?? 0;
    lines.value = [
      items ? `${many(items, "item", "items")}, ${pages ? `each a ${noun.one} of its own, deleted with its content` : "deleted"}.` : "No item.",
      ...(pages ? [`The database's own ${noun.one}, with its content (its properties' settings and anything written in it).`] : []),
      places.length ? `Its views, taken out of ${many(places.length, noun.one, noun.many)}: ${listed(places)}.` : byHand.length ? "" : `No view of it on any ${noun.one}.`,
      // (A block in a list item is not written: left, to take out by hand)
      byHand.length ? `Its views in a list item, left (take them out by hand): ${listed(byHand)}.` : "",
      ...(pages ? [`Writes ${many(pages, noun.one, noun.many)}: keep this window open until it is done.`] : []),
      "Undo brings it all back as long as this window stays open; once it is reloaded, it cannot.",
    ].filter(Boolean);
    // (Its files listed as it is found; none, or not listed: nothing offered)
    const folder = host.core.filesFolderOf(id);
    files = folder !== undefined && host.files ? (await host.files.list().catch(() => [])).filter((path) => path.startsWith(`${folder}/`)) : [];
    if (state.peek() !== "finding") return;
    if (files.length) filesNote.value = `Also delete its uploaded files: ${many(files.length, "file", "files")} in ${folder}. Undo does not bring them back.`;
    status.value = "";
    state.value = "ready";
    // (Enabled once drawn)
    afterDrawn(() => (field as HTMLInputElement | null)?.focus());
  })();

  async function write(): Promise<void> {
    if (state.peek() !== "ready" || !proposal || !typed()) return;
    state.value = "writing";
    // Leaving the window while it writes leaves it half deleted, its Undo gone with the window: the browser asks first
    const win = doc.defaultView;
    const stay = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    win?.addEventListener("beforeunload", stay);
    try {
      const result = await host.core.apply(proposal, (done, of) => {
        status.value = `Deleted ${number(done)} of ${number(of)}…`;
      });
      // (Refused or left: said by the core; deleted: said here, how to have it back with it)
      if (!("problem" in result)) host.notify(`The database "${name}" was deleted. Undo brings it back while this window stays open.`);
      // Its files where asked (once it is gone: a database left in part keeps them)
      if (!("problem" in result) && filesTicked && files.length && host.files) {
        const kept = await host.files.remove(files).catch(() => files);
        if (kept.length) host.notify(`Not deleted: ${many(kept.length, "file", "files")} of "${name}"`);
      }
    } catch (error) {
      host.notify(`Deleting the database "${name}" failed: ${errorText(error)}`);
    } finally {
      win?.removeEventListener("beforeunload", stay);
      host.written?.();
      state.value = "done";
      dialog.close();
    }
  }
}
