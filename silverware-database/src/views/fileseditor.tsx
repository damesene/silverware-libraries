// A value of files edited (Files & media, docs/archive/silverware-database-files.md): a popup over its cell (in the peek, in its
// row) listing its files, each drawn larger, with a grip to move it (dragged, or Alt+↑ ↓ on it) and × to take it out;
// under them a search of the space's files (its words each in a file's name, a folder before a separator, as references
// are searched: domain/folders.ts) or an address of the web typed, and Upload (the host's dialog: Silverware Assets').
// The list is written as it is (its files as they were written, the new ones as links: no text read by the type, a name
// may hold a comma) once the popup is left or Enter pressed where no control takes it; Esc puts it aside. The upload
// dialog is opened from the popup (Silverware Core's `overlays.openedFrom`, rule (d)): going to it does not leave the
// popup. Files an upload gives once the popup has been left are added to the value as it was written then. A file's
// menu is an overlay of Silverware Core's stack, drawn here (its Esc, a press beside it and its focus back the stack's).
//
// Drawn by Preact (views/editors.tsx): the list and what the search finds drawn from the editor's state, each file's row
// kept by its file. A row is drawn once: what the media draws of its file (another's element, Silverware Assets'
// preview) is put in beside its grip as it is drawn, and its menu is the element the core's stack takes while it is open
// (the stack lays an element, which Preact does not draw anew under it).
import { overlays, type Overlay } from "silverware-core";
import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { reorder } from "../../../shared/drag.ts";
import type { Media } from "../core/media.ts";
import { folderSearch, foundBy } from "../domain/folders.ts";
import { type FileEntry, fileLabel, fileName, readFile, validateFileTarget, writeFile } from "../domain/types/files.ts";
import { useFloatPanel } from "./float.ts";
import { memo } from "./drawn.ts";
import { takeFiles } from "./takefiles.ts";
import type { GivenFiles } from "../core/media.ts";

// A grip: six dots
const GRIP = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="currentColor"><circle cx="6" cy="4" r="1.1"/><circle cx="10" cy="4" r="1.1"/><circle cx="6" cy="8" r="1.1"/><circle cx="10" cy="8" r="1.1"/><circle cx="6" cy="12" r="1.1"/><circle cx="10" cy="12" r="1.1"/></svg>';
// Each file's box in the popup (px): its longer side at most 150
const ROW_BOX = { width: 150, height: 150, min: 60 };
// The files a search shows at most: more are found by typing more of a name
const SHOWN_FILES = 50;
// What the space's paths are split into folders by
const SEPARATOR = "/";

/** What the files' editor is given */
export type FilesEditing = {
  readonly label: string;
  /** The database the files are uploaded for (its folder of files) */
  readonly database: string;
  /** The host's files; none: no file drawn, searched nor uploaded (an address typed still added) */
  readonly media: Media | undefined;
  /** The files as the value has them */
  readonly files: readonly FileEntry[];
  /** What its popup is laid over (the cell) */
  readonly anchor: HTMLElement;
  /** The popup's keys: Esc puts the editing aside */
  readonly escape: (event: KeyboardEvent) => void;
  /** The files as left, as written (an empty list: none), once the popup is left or Enter pressed */
  readonly done: (written: readonly string[]) => void;
  /** Files an upload gave once the popup had been left: the value as `done` was given it, and with them */
  readonly later: (was: readonly string[], now: readonly string[]) => void;
};

/** What a file's row asks of the popup (the same object as long as the popup is open: a row is drawn once) */
type RowActions = {
  /** Taken out of the list */
  remove(file: FileEntry): void;
  /** Moved by `by` places (none past the ends) */
  move(file: FileEntry, by: number): void;
  /** Its grip pressed: dragged to its place */
  drag(file: FileEntry, event: PointerEvent, row: HTMLElement, grip: HTMLElement): void;
  /** Its menu opened, or closed where it is the one open */
  menu(items: HTMLElement, more: HTMLElement): void;
  /** Its menu closed where it is the one open */
  closeMenu(items?: HTMLElement): void;
};

/** The popup, the focus in its search (+ Add files… where the host uploads) */
export function FilesEditor(editing: FilesEditing) {
  const { label, media } = editing;
  const panel = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const upload = useRef<HTMLButtonElement>(null);
  const [files, setFiles] = useState<readonly FileEntry[]>(editing.files);
  const filesNow = useRef(files);
  // What the search has typed (drawn by it; its handlers read the field itself), the space's files as they come, what is said
  const [typed, setTyped] = useState("");
  const [known, setKnown] = useState<readonly string[]>();
  const [note, setNote] = useState("");
  // The list as written once the popup was left or put aside
  const finished = useRef<readonly string[]>(undefined);
  // A file being dragged by its grip: the row moves in the document as it goes, which takes the focus from its grip (not
  // the popup left)
  const dragging = useRef(false);
  // The one file's menu open (one at a time), laid in Silverware Core's stack where it is drawn (under its ⋯): closed
  // by Esc, a press beside it (not on its ⋯), an item chosen, the focus gone from it or its ⋯ pressed again, the focus
  // back on its ⋯ by the stack's rule; hidden and put back where it was drawn as it closes (the stack takes it out)
  const menuOpen = useRef<{ readonly items: HTMLElement; readonly more: HTMLElement; readonly overlay: Overlay }>(undefined);
  // What is focused once the list is drawn anew (a moved file's grip, the row after one taken out)
  const focusDrawn = useRef<() => void>(undefined);
  useFloatPanel(panel, { current: editing.anchor }, "over");
  const closeMenu = () => menuOpen.current?.overlay.close();
  // The list changed: a file's menu open closed (as its row would be drawn anew), then drawn, `focus` once it is
  const listed = (next: readonly FileEntry[], focus?: () => void) => {
    closeMenu();
    filesNow.current = next;
    focusDrawn.current = focus;
    setFiles(next);
  };
  useLayoutEffect(() => {
    const focus = focusDrawn.current;
    focusDrawn.current = undefined;
    focus?.();
  }, [files]);
  const written = () => filesNow.current.map((one) => one.written);
  const finish = () => {
    if (finished.current) return;
    finished.current = written();
    closeMenu();
    editing.done(finished.current);
  };
  const say = (text: string) => setNote(text);
  // A file added (once: one there already is not)
  const add = (target: string, title?: string): boolean => {
    const problem = validateFileTarget(target);
    if (problem) return say(problem), false;
    const entry = readFile(writeFile(target, title));
    if (!entry) return false;
    if (filesNow.current.some((one) => one.target === entry.target)) return say(`${fileLabel(entry)} is there already`), false;
    listed([...filesNow.current, entry]);
    say("");
    return true;
  };
  const grips = () => list.current?.querySelectorAll<HTMLElement>(".swd-files-grip") ?? [];
  const actions = useMemo<RowActions>(
    () => ({
      remove(file) {
        const at = filesNow.current.indexOf(file);
        if (at < 0) return;
        const next = filesNow.current.filter((one) => one !== file);
        // (The focus on the row that took its place, else the search)
        listed(next, () => (list.current?.querySelectorAll<HTMLElement>(".swd-files-more")[Math.min(at, next.length - 1)] ?? (media?.upload ? upload.current : search.current))?.focus({ preventScroll: true }));
      },
      move(file, by) {
        const now = filesNow.current;
        const at = now.indexOf(file);
        const to = Math.max(0, Math.min(now.length - 1, at + by));
        if (at < 0 || to === at) return;
        const next = [...now];
        next.splice(at, 1);
        next.splice(to, 0, file);
        // (Its grip focused again)
        listed(next, () => grips()[to]?.focus({ preventScroll: true }));
      },
      drag(file, event, row, grip) {
        if (event.button !== 0) return;
        event.preventDefault();
        grip.focus({ preventScroll: true });
        dragging.current = true;
        // Put back where its drawing has it as the drag ends (it moved in the document as it went), then drawn where it was let go
        const [parent, next] = [row.parentElement, row.nextSibling];
        reorder(event, {
          element: row,
          base: "swd-props",
          flow: "block",
          containers: () => (list.current ? [list.current] : []),
          items: (container) => [...container.querySelectorAll<HTMLElement>(":scope > .swd-files-row")],
          done: (to) => {
            dragging.current = false;
            if (parent && row.parentElement === parent && row.nextSibling !== next) parent.insertBefore(row, next);
            const at = filesNow.current.indexOf(file);
            if (to && to.index !== at) return actions.move(file, to.index - at);
            grips()[at]?.focus({ preventScroll: true });
          },
        });
      },
      menu(items, more) {
        const was = menuOpen.current?.items === items;
        closeMenu();
        // (Pressed again: closed, the focus back on it, not lost with the menu hidden, which left the popup)
        if (was) return more.focus({ preventScroll: true });
        const holder = items.parentElement;
        items.hidden = false;
        placeMenu(items, more);
        const overlay = overlays.open(items, {
          kind: "menu",
          oneOpen: true,
          keeps: [more],
          opener: more,
          returnFocus: more,
          // (Its ⋯ focused at once, a press beside closing it: a press in the popup keeps the popup, its buttons taking no focus)
          focusBackOnPress: true,
          closed: () => {
            if (menuOpen.current?.items === items) menuOpen.current = undefined;
            items.hidden = true;
            holder?.append(items);
          },
        });
        menuOpen.current = { items, more, overlay };
        items.querySelector<HTMLElement>("button, a")?.focus({ preventScroll: true });
      },
      closeMenu(items) {
        if (!items || menuOpen.current?.items === items) closeMenu();
      },
    }),
    [],
  );
  // What the search offers: a file named whole (an address of the web, a wiki link typed or pasted), else the space's
  // files its words find (not those added)
  const offered = (text: string, space: readonly string[] | undefined, added: readonly FileEntry[]): readonly string[] => {
    const trimmed = text.trim();
    const named = readFile(trimmed);
    if (named) return added.some((one) => one.target === named.target) ? [] : [named.target];
    if (!space || !trimmed) return [];
    const read = folderSearch(trimmed, SEPARATOR);
    return space.filter((path) => !added.some((one) => one.target === path) && foundBy(path, read)).slice(0, SHOWN_FILES);
  };
  const found = offered(typed, known, files);
  // A file found added, the search emptied for another
  const addFound = (target: string, focus: boolean) => {
    if (!add(target)) return;
    search.current!.value = "";
    setTyped("");
    if (focus) search.current!.focus({ preventScroll: true });
  };
  // Files uploaded (those dropped or pasted on it, or picked in the host's dialog: none given), added once written
  const uploadGiven = (given?: GivenFiles) => {
    const uploading = media?.upload?.(editing.database, given);
    if (!uploading) return say("Uploading files needs Silverware Assets");
    void uploading.then((targets) => {
      if (!targets?.length) {
        if (!finished.current) upload.current?.focus({ preventScroll: true });
        return;
      }
      // (Left meanwhile: added to the value as it was written as the popup was left)
      if (finished.current) {
        const was = finished.current;
        const had = was.map((one) => readFile(one)?.target);
        const now = [...was, ...targets.filter((one) => !had.includes(one.target)).map((one) => writeFile(one.target, one.title))];
        if (now.length !== was.length) editing.later(was, now);
        return;
      }
      for (const one of targets) add(one.target, one.title);
      upload.current?.focus({ preventScroll: true });
    });
  };
  // What is the popup's own: in it, or in an overlay opened from it (the upload dialog, a menu of that dialog's: Silverware
  // Core's rule (d)); a file's menu is in it
  const own = (node: EventTarget | null | undefined) => node instanceof Node && !!panel.current && (panel.current.contains(node) || overlays.openedFrom(node, panel.current));
  useLayoutEffect(() => {
    const popup = panel.current!;
    const doc = popup.ownerDocument;
    takeFiles(popup, (given) => uploadGiven(given), { paste: true });
    // A press beside it where the focus is not in it (gone with the upload dialog): saved too
    const pressed = (event: PointerEvent) => {
      if (finished.current || !popup.isConnected) return doc.removeEventListener("pointerdown", pressed, true);
      if (!own(event.target) && !popup.contains(doc.activeElement)) finish();
    };
    doc.addEventListener("pointerdown", pressed, true);
    (media?.upload ? upload.current : search.current)?.focus({ preventScroll: true });
    popup.scrollIntoView?.({ block: "nearest" });
    // (The space's files as they come, where the field searches them (no dialog to add through): what was typed meanwhile
    // searched among them)
    if (!media?.upload)
      void media?.files().then((paths) => {
        if (!finished.current) setKnown(paths);
      });
    return () => doc.removeEventListener("pointerdown", pressed, true);
  }, []);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: its keys those of the fields and buttons in it, caught as they bubble
    <div
      ref={panel}
      class="swd-editor swd-editor-choices swd-editor-files" data-testid="swd-editor-files"
      tabIndex={-1}
      // (Put aside: an upload that comes after adds to the value as it was, not to what was put aside. A file's menu open:
      // its Esc the stack's, closing it alone, the popup kept)
      onKeyDownCapture={(event) => {
        if (event.key === "Escape" && !menuOpen.current) finished.current ??= editing.files.map((one) => one.written);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target !== search.current && !(event.target as Element).closest("button, a")) {
          event.preventDefault();
          finish();
        }
        editing.escape(event);
      }}
      // (A link pasted on it, the field gone: the dialog with it)
      onPaste={(event) => {
        const text = event.clipboardData?.getData("text/plain").trim() ?? "";
        if (!media?.upload || event.clipboardData?.files.length || !/^https?:\/\/\S+$/i.test(text)) return;
        event.preventDefault();
        uploadGiven({ files: [], uriList: text, source: "clipboard" });
      }}
      // (A press on its buttons keeps the focus where it is: a button pressed on its icon takes none in some browsers, which
      // left the popup with the focus nowhere; each button's own action gives the focus where it goes)
      onMouseDown={(event) => {
        if ((event.target as Element).closest("button")) event.preventDefault();
      }}
      // Left: saved, unless the focus went to what it opened (the upload dialog). Looked at once the focus has settled, a task
      // later (a microtask runs between the focus leaving and coming to what was pressed): a control drawn anew (×, a grip, a
      // file found) loses the focus as it goes, then the list gives it to another of its controls
      onFocusOut={() => {
        setTimeout(() => {
          if (!finished.current && !dragging.current && !own(panel.current?.ownerDocument.activeElement)) finish();
        });
      }}
    >
      <div
        ref={list}
        class="swd-files-list"
        role="list"
        aria-label={label}
        // (The list scrolled: its file's menu kept by its ⋯)
        onScroll={() => menuOpen.current && placeMenu(menuOpen.current.items, menuOpen.current.more)}
      >
        {files.map((file, at) => (
          <FileRow key={keyOf(files, at)} file={file} media={media} actions={actions} />
        ))}
      </div>
      {/* Files added through the host's dialog (Silverware Assets': the device's, a link, the space's), one button; without it
          the field alone (a file of the space, an address); the field and Upload side by side, those found and what is
          said under them */}
      {media?.upload ? (
        <button ref={upload} type="button" class="swd-files-upload" data-testid="swd-files-upload" onClick={() => uploadGiven()}>
          + Add files…
        </button>
      ) : (
        <>
          <input
            ref={search}
            class="swd-editor-search" data-testid="swd-editor-search"
            type="text"
            placeholder={media ? "Find a file, or type an address…" : "Type an address (https://…)"}
            aria-label={`Add to ${label}`}
            onInput={(event) => {
              say("");
              setTyped(event.currentTarget.value);
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              const text = event.currentTarget.value;
              // (Nothing typed: saved, as Enter elsewhere; else the first found added)
              if (!text.trim()) return finish();
              const first = offered(text, known, filesNow.current)[0];
              if (first === undefined) return say(readFile(text.trim()) ? "" : media ? "No file of the space has that name: type an address with its https://, or a link ([[folder/name.png]])" : "Type an address with its https://, or a link ([[folder/name.png]])");
              addFound(first, false);
            }}
          />
          <div class="swd-editor-list swd-files-found" role="group" aria-label="Files found" hidden={found.length === 0}>
            {found.map((target) => {
              const web = !!readFile(target)?.web;
              const name = fileLabel({ target, web });
              const folder = web ? undefined : target.slice(0, Math.max(0, target.lastIndexOf(SEPARATOR)));
              return (
                <button
                  key={target}
                  type="button"
                  class="swd-files-found-item"
                  title={target}
                  aria-label={`Add ${web ? target : name}`}
                  onClick={(event) => {
                    event.preventDefault();
                    addFound(target, true);
                  }}
                >
                  {/* (An address: said so, itself quieter under it, cut where long; a file of the space its name, its folder under it) */}
                  <span class="swd-editor-document-name" data-testid="swd-editor-document-name">{web ? "Add from the web" : known?.includes(target) ? name : `Add ${name}`}</span>
                  {web ? <span class="swd-editor-document-folder" data-testid="swd-editor-document-folder">{target}</span> : folder ? <span class="swd-editor-document-folder" data-testid="swd-editor-document-folder">{folder}</span> : null}
                </button>
              );
            })}
          </div>
        </>
      )}
      <div class="swd-editor-note" role="status" hidden={note === ""}>
        {note}
      </div>
    </div>
  );
}

/** A row's key: its file, the same file twice in a value each its own */
function keyOf(files: readonly FileEntry[], at: number): string {
  const target = files[at]!.target;
  let before = 0;
  for (let i = 0; i < at; i++) if (files[i]!.target === target) before++;
  return `${target}\u0000${before}`;
}

/**
 * A file's row: its grip, what the media draws of it (its name without media), its ⋯ and its menu (the file opened in a
 * tab, downloaded, or taken out of the value: the file stays in the space). Drawn once for its file
 */
const FileRow = memo(
  function FileRow({ file, media, actions }: { readonly file: FileEntry; readonly media: Media | undefined; readonly actions: RowActions }) {
    const name = fileLabel(file);
    const row = useRef<HTMLDivElement>(null);
    const grip = useRef<HTMLButtonElement>(null);
    const items = useRef<HTMLDivElement>(null);
    const more = useRef<HTMLButtonElement>(null);
    const url = media?.url(file.target);
    // (What the media draws, another's element, put in beside its grip: the row is never drawn anew, Preact leaves it there)
    useLayoutEffect(() => {
      if (media) grip.current!.after(media.draw(file.target, ROW_BOX));
    }, []);
    return (
      <div ref={row} class="swd-files-row" data-testid="swd-files-row" role="listitem" title={name}>
        <button
          ref={grip}
          type="button"
          class="swd-files-grip" data-testid="swd-files-grip"
          title="Drag to move (Alt+↑ ↓)"
          aria-label={`Move ${name} (Alt+↑ ↓)`}
          dangerouslySetInnerHTML={{ __html: GRIP }}
          onKeyDown={(event) => {
            if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
            event.preventDefault();
            event.stopPropagation();
            actions.move(file, event.key === "ArrowUp" ? -1 : 1);
          }}
          onPointerDown={(event) => actions.drag(file, event, row.current!, grip.current!)}
        />
        {media ? null : <span class="swd-files-name">{name}</span>}
        {/* (Its ⋯ beside the file, its menu opening under it) */}
        <span class="swd-files-menu-box">
          <button ref={more} type="button" class="swd-files-more" data-testid="swd-files-more" title={`${name}: its menu`} aria-label={`${name}: its menu`} aria-haspopup="menu" onClick={() => actions.menu(items.current!, more.current!)}>
            ⋯
          </button>
          <div
            ref={items}
            class="swd-files-menu" data-testid="swd-files-menu"
            role="menu"
            hidden
            // (An item chosen: the menu closed; the focus gone from it (Tab past its edges, to its ⋯ too): closed, so the
            // focus is in it while it is open and its Esc the stack's. Its items' click, by a press or by Enter on one)
            onClick={(event) => actions.closeMenu(event.currentTarget)}
            // ↑ ↓ go along its items (round), Home and End to the first and the last
            onKeyDown={(event) => {
              const moves: Readonly<Record<string, (at: number, count: number) => number>> = { ArrowDown: (at, count) => (at + 1) % count, ArrowUp: (at, count) => (at <= 0 ? count : at) - 1, Home: () => 0, End: (_at, count) => count - 1 };
              const move = moves[event.key];
              if (!move) return;
              event.preventDefault();
              const all = [...event.currentTarget.querySelectorAll<HTMLElement>("[role='menuitem']")];
              if (all.length) all[move(all.indexOf(event.target as HTMLElement), all.length)]?.focus({ preventScroll: true });
            }}
            onFocusOut={(event) => {
              const to = event.relatedTarget;
              if (!(to instanceof Node && event.currentTarget.contains(to))) actions.closeMenu(event.currentTarget);
            }}
          >
            {url ? (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={(event) => {
                    event.preventDefault();
                    void row.current?.ownerDocument.defaultView?.open(url, "_blank", "noopener");
                  }}
                >
                  View original
                </button>
                <a href={url} download={fileName(file)} role="menuitem">
                  Download
                </a>
              </>
            ) : null}
            <button type="button" class="swd-files-remove" role="menuitem" onClick={() => actions.remove(file)}>
              Remove
            </button>
          </div>
        </span>
      </div>
    );
  },
  (a, b) => a.file === b.file && a.media === b.media && a.actions === b.actions,
);

// How far a file's menu stays from the window's edges (px)
const EDGE = 8;

/**
 * A file's menu placed by its ⋯ over everything (the list scrolls and cuts what is in it): under it from its left edge,
 * from its right edge where it would go past the window's, over it where there is no room under it
 */
function placeMenu(items: HTMLElement, more: HTMLElement): void {
  const view = items.ownerDocument.defaultView;
  if (!view) return;
  const at = more.getBoundingClientRect();
  items.style.position = "fixed";
  const { width, height } = items.getBoundingClientRect();
  let left = at.left;
  if (left + width > view.innerWidth - EDGE) left = at.right - width;
  left = Math.max(EDGE, Math.min(left, view.innerWidth - width - EDGE));
  const top = at.bottom + 2 + height > view.innerHeight - EDGE && at.top - 2 - height >= EDGE ? at.top - 2 - height : at.bottom + 2;
  items.style.left = `${Math.round(left)}px`;
  items.style.top = `${Math.round(top)}px`;
  items.style.right = "auto";
}
