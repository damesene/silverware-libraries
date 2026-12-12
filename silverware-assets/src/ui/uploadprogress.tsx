// Files being uploaded, told in a panel at the window's bottom right (docs/archive/silverware-assets-insert.md *Files being
// uploaded*): a row each, its name, its state (waiting, uploading, uploaded, not uploaded) and a bar; above them how
// many are done. SilverBullet tells no bytes written: a file's state alone. Taken away a moment after the last is done.
// Uploads at once each a panel of its own, one above another in one column (taken away with the last). The line of how
// many are done is what a screen reader is told, not each row anew. Drawn by Preact: the column one root per document,
// drawn once, its panels from their uploads' states (signals: docs/silverware-preact.md, *State in an island*).
import { iconHtml } from "./definedicons.ts";
import { type Signal, signal } from "@preact/signals";
import { render } from "preact";

/** A file being uploaded: its name, its type's icon */
export type UploadEntry = { readonly name: string; readonly icon: string };

export type UploadState = "waiting" | "uploading" | "done" | "failed";

export type UploadProgress = {
  /** A file's state (its index among the entries) */
  state(index: number, state: UploadState): void;
  /** All done: taken away a moment later (longer where one failed, to be read) */
  finish(): void;
  /** Taken away now */
  remove(): void;
};

const BASE = "swa-upload-progress";
const STACK = `${BASE}-stack`;
const STATE_TEXT: Readonly<Record<UploadState, string>> = { waiting: "Waiting", uploading: "Uploading…", done: "Uploaded", failed: "Not uploaded" };
// How long it stays once all are done (ms): all uploaded, one failed; how long it fades out
export const SHOWN_AFTER = { done: 1500, failed: 5000 } as const;
const FADE_MS = 200;

/** An upload as its panel shows it */
type Upload = {
  readonly key: number;
  readonly entries: readonly UploadEntry[];
  readonly states: Signal<readonly UploadState[]>;
  readonly leaving: Signal<boolean>;
};

/** The column of a document: its root's holder, its element once drawn, the uploads shown in it */
type Column = { readonly holder: DocumentFragment; stack: HTMLElement | null; readonly uploads: Signal<readonly Upload[]> };
const columns = new WeakMap<Document, Column>();
let made = 0;

/** What the line over the rows says: how many are done, or which is uploading */
function told(entries: readonly UploadEntry[], states: readonly UploadState[]): string {
  const done = states.filter((state) => state === "done" || state === "failed").length;
  const failed = states.filter((state) => state === "failed").length;
  const uploading = states.indexOf("uploading");
  if (done === entries.length) return failed ? `${entries.length - failed} of ${entries.length} uploaded` : entries.length === 1 ? "Uploaded" : `All ${entries.length} uploaded`;
  return entries.length === 1 ? "Uploading…" : `Uploading ${uploading >= 0 ? uploading + 1 : done + 1} of ${entries.length}…`;
}

/** An upload's panel: the line of how many are done, a row each */
function Panel({ upload }: { readonly upload: Upload }) {
  const states = upload.states.value;
  return (
    <div class={upload.leaving.value ? `${BASE} ${BASE}-leaving` : BASE} role="group" aria-label="Files being uploaded">
      <div class={`${BASE}-head`} data-testid={`${BASE}-head`} role="status" aria-live="polite">
        {told(upload.entries, states)}
      </div>
      <div class={`${BASE}-rows`}>
        {upload.entries.map((entry, index) => (
          <div key={index} class={`${BASE}-row`} data-testid={`${BASE}-row`} data-swa-upload={states[index]}>
            <span class={`${BASE}-icon`} dangerouslySetInnerHTML={{ __html: iconHtml(entry.icon) }} />
            <span class={`${BASE}-name`} data-testid={`${BASE}-name`}>{entry.name}</span>
            <span class={`${BASE}-status`}>{STATE_TEXT[states[index]!]}</span>
            <div class={`${BASE}-bar`}>
              <div class={`${BASE}-bar-fill`} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** A document's column: its uploads' panels, one above another */
function Stack({ column }: { readonly column: Column }) {
  return (
    <div class={STACK} ref={(element) => void (column.stack = element)}>
      {column.uploads.value.map((upload) => (
        <Panel key={upload.key} upload={upload} />
      ))}
    </div>
  );
}

/**
 * The column of a document's uploads, drawn once and put in its body as it is made; made anew where none is there
 * (its body's nodes taken away meanwhile, or its last upload gone)
 */
function columnOf(doc: Document): Column {
  const column = columns.get(doc);
  if (column?.stack?.isConnected) return column;
  if (column) render(null, column.holder);
  const holder = doc.createDocumentFragment();
  const fresh: Column = { holder, stack: null, uploads: signal([]) };
  columns.set(doc, fresh);
  render(<Stack column={fresh} />, holder);
  // (Its element taken out of its holder into the body: patched in place there after)
  if (fresh.stack) doc.body.append(fresh.stack);
  return fresh;
}

/** The panel of `entries` shown */
export function showUploadProgress(doc: Document, entries: readonly UploadEntry[]): UploadProgress {
  const win = doc.defaultView!;
  const column = columnOf(doc);
  const upload: Upload = { key: ++made, entries, states: signal(entries.map(() => "waiting")), leaving: signal(false) };
  column.uploads.value = [...column.uploads.value, upload];
  let gone = false;

  const remove = () => {
    if (gone) return;
    gone = true;
    column.uploads.value = column.uploads.value.filter((one) => one !== upload);
    // (Its column taken away with its last, where it is still the document's; else it went with the body's nodes)
    if (!column.uploads.value.length && columns.get(doc) === column) {
      render(null, column.holder);
      columns.delete(doc);
    }
  };

  return {
    state(index, state) {
      if (gone || upload.states.value[index] === undefined) return;
      upload.states.value = upload.states.value.map((one, at) => (at === index ? state : one));
    },
    finish() {
      win.setTimeout(
        () => {
          if (gone) return;
          upload.leaving.value = true;
          win.setTimeout(remove, FADE_MS);
        },
        upload.states.value.includes("failed") ? SHOWN_AFTER.failed : SHOWN_AFTER.done,
      );
    },
    remove,
  };
}
