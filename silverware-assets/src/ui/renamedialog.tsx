// The Rename dialog of a file's menu (docs/archive/silverware-assets-rename.md): its title on this page (an embed's alt text, a
// link's text) and its file's name in the space, two fields, each its own change; a link fills the name from the title
// for whoever wants both alike. The name's folder and extension are shown, not edited. A file of the web, or one not
// renamed here (in another plugin's field), has a title alone. What is written, and how, is the caller's: the dialog
// gives back what was chosen. Drawn by Preact once, from the dialog's state (signals its parts read: docs/silverware-
// preact.md, *State in an island*), its body and foot `Part`s of Silverware Core's dialog.
import { signal } from "@preact/signals";
import type { Dialogs } from "silverware-core";
import { composing } from "../../../shared/keys.ts";
import { Part } from "../../../shared/part.tsx";
import { fileNameOfTitle, pathParts, takenBy, validateFileName, validateTitle } from "../core/rename.ts";

export type RenameInput = {
  // What the title is: an embed's (its alt text, "Title") or a link's (the text it shows, "Text")
  readonly of: "embed" | "link";
  // The title as written now ("": none)
  readonly title: string;
  // What shows where it has none (the file's name)
  readonly untitled: string;
  // The file of the space, renamed where its name is changed; none: a title alone, `why` said in its place
  readonly file?: {
    readonly path: string;
    // The space's files, for a name another has (asked once, as the dialog opens)
    readonly paths: () => Promise<readonly string[]>;
  };
  // Why there is no file's name to change (a file of the web; one in a field being edited)
  readonly why?: string;
};

/** What was chosen: the title, and the file's new path where its name changed */
export type RenameResult = { readonly title: string; readonly path?: string };

/** A field marked invalid as it was before (`aria-invalid` present and empty), or not marked */
const invalid = (is: boolean): Record<string, string> => (is ? { "aria-invalid": "" } : {});

// (Each dialog's notes tied to their fields by ids of their own)
let made = 0;

export function openRenameDialog(dialogs: Dialogs, input: RenameInput, done: (result: RenameResult | undefined) => void): void {
  const id = `swa-rename-${++made}`;
  const titleName = input.of === "link" ? "Text" : "Title";
  const titleHint = input.of === "link" ? "What the link shows on this page. Empty: the file's name." : "Shown with the file on this page. Empty: none.";
  const parts = input.file ? pathParts(input.file.path) : undefined;
  const nameHint = "Renaming changes the links to it in every page.";
  // Its state: the title and the name as typed; the space's paths, none yet (asked), or none to be had (the name then
  // checked by SilverBullet alone)
  const title = signal(input.title);
  const name = signal(parts?.name ?? "");
  const paths = signal<readonly string[] | undefined>(undefined);
  const pathsAsked = signal(!!input.file);
  let finished = false;
  let titleField: HTMLInputElement | null = null;
  let nameField: HTMLInputElement | null = null;

  /** The path the name gives (none: unchanged, or no file to rename) */
  const newPath = () => (parts && name.value !== parts.name ? `${parts.folder}${name.value}${parts.ext}` : undefined);
  /** Why the title, and why the name, cannot be written as they are; whether the space's files are still being read */
  const problems = () => {
    const path = newPath();
    const taken = path && paths.value ? takenBy(paths.value, input.file!.path, path) : undefined;
    return {
      title: validateTitle(title.value),
      name: path === undefined ? undefined : (validateFileName(name.value) ?? (taken ? `"${taken}" is another file` : undefined)),
      reading: path !== undefined && pathsAsked.value,
    };
  };
  const blocked = () => {
    const { title: titleProblem, name: nameProblem, reading } = problems();
    return !!titleProblem || !!nameProblem || reading;
  };
  const finish = () => {
    if (blocked() || finished) return;
    finished = true;
    const path = newPath();
    dialog.close();
    done({ title: title.value.trim(), ...(path ? { path } : {}) });
  };

  const body = () => {
    const { title: titleProblem, name: nameProblem, reading } = problems();
    const made = fileNameOfTitle(title.value);
    return (
      <div class="swa-rename">
        <span class="swa-rename-label" data-testid="swa-rename-label">{titleName}</span>
        <div class="swa-rename-line" data-testid="swa-rename-line">
          <input
            ref={(field) => void (titleField = field)}
            class="swa-rename-field" data-testid="swa-rename-field"
            type="text"
            aria-label={titleName}
            aria-describedby={`${id}-title`}
            placeholder={input.untitled}
            spellcheck={false}
            {...invalid(!!titleProblem)}
            value={title.value}
            onInput={(event) => void (title.value = event.currentTarget.value)}
          />
          <button
            type="button"
            class="swa-rename-clear" data-testid="swa-rename-clear"
            title={`No ${titleName.toLowerCase()}`}
            aria-label={`No ${titleName.toLowerCase()}`}
            hidden={!title.value}
            onClick={(event) => {
              event.preventDefault();
              title.value = "";
              titleField?.focus();
            }}
          >
            ×
          </button>
        </div>
        <p class={titleProblem ? "swa-rename-note swa-rename-problem" : "swa-rename-note"} data-testid="swa-rename-note" id={`${id}-title`} aria-live="polite">
          {titleProblem ? `This ${titleName.toLowerCase()} cannot be written: ${titleProblem}.` : titleHint}
        </p>
        <span class="swa-rename-label" data-testid="swa-rename-label">File name</span>
        {parts ? (
          <>
            <div class="swa-rename-line" data-testid="swa-rename-line">
              {parts.folder ? (
                <span class="swa-rename-fixed" title={parts.folder}>
                  {parts.folder}
                </span>
              ) : null}
              <input
                ref={(field) => void (nameField = field)}
                class="swa-rename-field" data-testid="swa-rename-field"
                type="text"
                aria-label="File name"
                aria-describedby={`${id}-name`}
                spellcheck={false}
                {...invalid(!!nameProblem)}
                value={name.value}
                onInput={(event) => void (name.value = event.currentTarget.value)}
              />
              {parts.ext ? <span class="swa-rename-fixed">{parts.ext}</span> : null}
            </div>
            <button
              type="button"
              class="swa-rename-from-title" data-testid="swa-rename-from-title"
              disabled={!made || made === name.value}
              onClick={(event) => {
                event.preventDefault();
                name.value = fileNameOfTitle(title.value) || name.value;
                nameField?.focus();
              }}
            >
              {`Use the ${titleName.toLowerCase()} as the file name`}
            </button>
            <p class={nameProblem ? "swa-rename-note swa-rename-problem" : "swa-rename-note"} data-testid="swa-rename-note" id={`${id}-name`} aria-live="polite">
              {nameProblem ? `Not renamed: ${nameProblem}.` : reading ? "Looking at the space's files…" : nameHint}
            </p>
          </>
        ) : (
          <p class="swa-rename-note" data-testid="swa-rename-note">{input.why ?? "Its name is not changed here."}</p>
        )}
      </div>
    );
  };

  const foot = () => (
    <>
      <button
        type="button"
        class="swa-dialog-cancel" data-testid="swa-dialog-cancel"
        onClick={(event) => {
          event.preventDefault();
          dialog.close();
        }}
      >
        Cancel
      </button>
      <button
        type="button"
        class="swa-dialog-save" data-testid="swa-dialog-save"
        disabled={blocked()}
        onClick={(event) => {
          event.preventDefault();
          finish();
        }}
      >
        Save
      </button>
    </>
  );

  // (Opened from another plugin's field, with the focus given back to it as the menu closed: the field's by what had the
  // focus, its opener (Silverware Core's rule (d)), not taken for left as the focus comes here)
  const dialog = dialogs.open({
    title: "Rename",
    subtitle: input.file?.path ?? input.untitled,
    className: "swa-rename-window",
    content: <Part part={body} />,
    footer: <Part part={foot} />,
    closed: () => {
      if (finished) return;
      finished = true;
      done(undefined);
    },
  });
  // (Drawn as it opens: its title's field there)
  (titleField as HTMLInputElement | null)?.focus();
  // Enter saves (not on a button: its own)
  dialog.element.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.shiftKey || composing(event) || (event.target as HTMLElement).closest("button")) return;
    event.preventDefault();
    finish();
  });
  // The names taken, asked once: told under the field as they come (none to be had: SilverBullet checks the name);
  // nothing once it closed
  if (input.file)
    void input.file
      .paths()
      .then((all) => {
        if (!finished) paths.value = all;
      })
      .catch(() => undefined)
      .finally(() => {
        if (!finished) pathsAsked.value = false;
      });
}
