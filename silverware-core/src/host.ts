// The host the plugins run in (docs/silverware-core.md, *Services* B): its API handed over once, by the core's API page,
// made one platform (shared/platform.ts) and the few functions beyond it, which every plugin's binding takes instead of
// its own Lua handing them over. The core's binding gives it as it loads (src/host/silverbullet/, imported by the entry
// alone); none where none did (a plugin's unit test, the playground: they make their own). Host-free: it names no host's
// concept, so a host of another kind would need one binding of the core.
import type { DocumentWriter, Platform, Settings } from "../../shared/platform.ts";
import type { PositionOf } from "../../shared/placed.ts";
import type { PageLook } from "./look.ts";

/** The host's own documents (SilverBullet's library pages): one of them told by its name, and where they are as the user is told (a text) */
export type OwnDocuments = {
  is(name: string): boolean;
  readonly where: string;
};

/** How markdown is rendered: what it embeds drawn (`expand`), each element marked with its offset (`positions`) */
export type RenderOptions = { readonly expand?: boolean; readonly positions?: boolean };

/** What the host offers every plugin, one per window; each member calls the host's API as the last load handed it over */
export type Host = {
  /**
   * The document open, the space, the index (read only whole: while documents are being indexed, the last reading made
   * with none; each change told early, `early`, and again once the index is whole), the user, the settings (the host's
   * settings manager's)
   */
  readonly platform: Platform;
  /** Settings saved into a block of the plugin's own (`marker`, its first line), apart from the host's settings manager's */
  settingsIn(marker: string): Settings;
  /** Settings saved into several blocks at once, one write (each `marker` a block of the plugin's own; none the settings manager's) */
  saveSettingsIn(parts: readonly { readonly values: Readonly<Record<string, unknown>>; readonly marker?: string }[]): Promise<void>;
  /** What writes a document's text, for a plugin's page writer and editing tools alone (never its domain or UI: shared/platform.ts) */
  readonly writer: DocumentWriter;
  /** The document the settings are saved in, by its name (a text the user reads: SilverBullet's configuration page) */
  readonly settingsDocument: string;
  /** The host's own documents, which a plugin changing the space may leave alone and out of what it shows */
  readonly ownDocuments: OwnDocuments;
  /** The page's look, read once and kept until it may have changed (src/look.ts): for a plugin's editor or a panel beside the page to look as the page does */
  readonly look: PageLook;
  /** Where an element of the editor is in the open document's text: which of blocks written alike a widget shows */
  readonly positionOf: PositionOf;
  /** The host's commands as it lists them, with their keys (each plugin's binding reads them) */
  commands(): Promise<unknown>;
  /**
   * Markdown rendered as the host renders a document; none where it could not be. `expand`: what it embeds and its
   * expressions drawn too (a table's cell, a grid's); `positions`: each element marked with its offset in the text
   */
  renderMarkdown(text: string, options?: RenderOptions): Promise<string | undefined>;
  /** A text asked of the user, `value` in its field first; none where they cancelled */
  prompt(message: string, value?: string): Promise<string | undefined>;
  /** The space's files: those that are not its documents listed (`list`), one removed, a file's meta (size, time written; its content not read), one read and written whole; every file (`all`: their meta, those the host keeps out of `list` too) */
  readonly files: {
    list(): Promise<readonly string[]>;
    remove(path: string): Promise<void>;
    meta(path: string): Promise<unknown>;
    changed(path: string): Promise<unknown>;
    read(path: string): Promise<unknown>;
    write(path: string, data: Uint8Array): Promise<void>;
    all(): Promise<unknown>;
  };
  /** One of the host's own functions run by its name (SilverBullet's plugs' `system.invokeFunction`) */
  invokeFunction(name: string, ...args: unknown[]): Promise<unknown>;
  /** The open document read again from the space (written there past the editor) */
  reloadDocument(): Promise<void>;
  /** One of the host's commands run by its name */
  runCommand(name: string): Promise<void>;
  /** One of the host's UI options (SilverBullet's `markdownSyntaxRendering`, the markdown shown as written) */
  uiOption(name: string): Promise<unknown>;
  /** Told as the open document is edited, its text not read (`Platform.editor.onEdited` reads it); the function given back stops it */
  onModified(listener: () => void): () => void;
  /** Done once the index has no document queued nor half indexed (now, or when it is so) */
  whenIndexed(): Promise<void>;
  /** Told as the host is ready, its first load done; the function given back stops it */
  onReady(listener: () => void): () => void;
};

let given: Host | undefined;

/** The host the core's binding made; none where none did (a test, the playground) */
export const host = (): Host | undefined => given;

/** The host made (the core's binding, once) */
export function provideHost(made: Host): void {
  given = made;
}
