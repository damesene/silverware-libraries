// The dialog of a write left as what it rests on changed since a view showed
// it (core.ts `onItems`, `ItemConflict`), opened from its notification's
// Show conflict: each document's markdown as it is now and as writing yours
// makes it, the lines that change (shared/diffview.tsx, as Silverware Tags'
// review shows them; the text alone, decided with the user, no table of
// fields beside it), and Write mine: the write on the items as the dialog
// shows them, refused anew, its own conflict, where they changed again since.
// Keep theirs closes it, nothing written. The shared dialog in the settings' look (`swd-settings`),
// a class of its own (`swd-conflict`). Drawn by Preact once, from its state (signals its parts read;
// docs/silverware-preact.md, *State in an island*).
import { signal } from "@preact/signals";
import { overlays } from "silverware-core";
import { type DiffRun, DiffRuns } from "../../../shared/diffview.tsx";
import { Part } from "../../../shared/part.tsx";
import type { ItemConflict, Result } from "./core.ts";
import { ICONS } from "./icons.ts";
import { errorText } from "../../../shared/errors.ts";

const BASE = "swd-settings";

// The conflicts whose dialog is open: Show conflict pressed again (its notification stays) opens no second one
const open = new WeakSet<ItemConflict>();

export type ConflictHost = {
  readonly document: Document;
  /** A document opened in the editor (an item's page), where the platform opens one */
  open?(document: string): void;
  /** A document's address (a link: a middle click or Ctrl opens it in a tab of the browser's), where it has one */
  href?(document: string): string;
  /** Told once the write is done (written or not): the places shown follow it */
  written?(): void;
};

// What the dialog shows of the write planned: being read, a note (why there is nothing to show), or each document's runs
type Planned = { readonly note: string } | { readonly documents: readonly { readonly document: string; readonly runs: readonly DiffRun[] }[] };

/**
 * A document's Open: a link where it has an address (its click opened in the editor, as a page's link; a middle click,
 * Ctrl or Shift left to the browser: a tab or window of its own), else a button
 */
function OpenLink({ host, document }: { readonly host: ConflictHost; readonly document: string }) {
  const title = `Open ${document}`;
  const href = host.href?.(document);
  if (!href)
    return (
      <button class="swd-conflict-open" type="button" title={title} onClick={() => host.open!(document)}>
        Open
      </button>
    );
  return (
    <a
      class="swd-conflict-open"
      title={title}
      href={href}
      onClick={(event) => {
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        host.open!(document);
      }}
    >
      Open
    </a>
  );
}

/** A conflict shown: the lines writing yours would change on each document, Write mine and Keep theirs */
export function openConflict(host: ConflictHost, conflict: ItemConflict): void {
  if (open.has(conflict)) return;
  open.add(conflict);
  const doc = host.document;
  const dialogs = overlays.dialogs(doc, { base: BASE, closeIcon: ICONS.close });
  // (Written over already, by this dialog before: nothing more to do but close it)
  const done = conflict.written();
  const writing = signal(false);
  // A failed write's note: one, the last
  const failed = signal<string | undefined>(undefined);
  const planned = signal<Planned>({ note: done ? "Yours was written over it already." : "Reading what writing yours would change…" });
  let keep: HTMLButtonElement | null = null;
  const body = () => {
    const shown = planned.value;
    const failure = failed.value;
    return (
    <>
      <p class="swd-conflict-note swd-conflict-failed" hidden={failure === undefined}>
        {failure === undefined ? null : `Not written: ${failure}`}
      </p>
      <h3 class="swd-conflict-section" data-testid="swd-conflict-section">{done ? "Yours was written" : "What writing yours changes"}</h3>
      <div class="swd-conflict-diffs" data-testid="swd-conflict-diffs" aria-live="polite">
        {"note" in shown ? (
          <p class="swd-conflict-note">{shown.note}</p>
        ) : (
          shown.documents.map((one, at) => (
            <details key={at} class="swd-conflict-document" open>
              <summary class="swd-conflict-summary">
                <span class="swd-conflict-name">{one.document || "(no page)"}</span>
                {one.document && host.open ? <OpenLink host={host} document={one.document} /> : null}
              </summary>
              <div class="swd-diff" data-testid="swd-diff">
                <DiffRuns base="swd" runs={one.runs} />
              </div>
            </details>
          ))
        )}
      </div>
    </>
    );
  };
  // (Its buttons alone: the dialog puts them in its foot)
  const foot = () => (
    <>
      <button ref={(button) => void (keep = button)} class={`${BASE}-cancel`} data-testid={`${BASE}-cancel`} type="button" disabled={writing.value} onClick={() => dialog.close()}>
        {done ? "Close" : "Keep theirs"}
      </button>
      <button class={`${BASE}-save swd-conflict-force`} data-testid="swd-conflict-force" type="button" hidden={done} disabled={writing.value} onClick={() => void force()}>
        Write mine
      </button>
    </>
  );
  const dialog = dialogs.open({
    title: "Changed since it was shown",
    subtitle: conflict.problem,
    className: "swd-conflict",
    content: (
      <div class="swd-conflict-body">
        <Part part={body} />
      </div>
    ),
    footer: <Part part={foot} />,
    dismiss: () => !writing.peek(),
    closed: () => open.delete(conflict),
  });
  (keep as HTMLButtonElement | null)?.focus({ preventScroll: true });

  // The write planned on the items as they are now: each document's lines, nothing written
  void (async () => {
    if (done) return;
    try {
      const { documents: found, problem } = await conflict.preview();
      const documents = found.filter((one) => one.runs.length);
      // (Why there is nothing to show: the write refused as it is now, changed again; else kept where no page shows it)
      planned.value = documents.length ? { documents: documents.map((one) => ({ document: one.document, runs: one.runs })) } : { note: problem ?? "No page's lines to show for it." };
    } catch (error) {
      planned.value = { note: `Not read: ${errorText(error)}` };
    }
  })();

  async function force(): Promise<void> {
    if (writing.peek()) return;
    writing.value = true;
    // Not written but for a new conflict (refused as it is now, a page's write failed): said here, the dialog kept
    const notWritten = (problem: string) => {
      writing.value = false;
      failed.value = problem;
    };
    let result: Result;
    try {
      result = await conflict.force();
    } catch (error) {
      return notWritten(errorText(error));
    }
    // (Changed again: the core offers the conflict as it is now, in a notification of its own)
    if ("problem" in result && result.cause !== "left") return notWritten(result.problem);
    writing.value = false;
    host.written?.();
    dialog.close();
  }
}
