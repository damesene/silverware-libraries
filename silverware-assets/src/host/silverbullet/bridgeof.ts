// Silverware Assets' binding of SilverBullet as the entry composes it: the bridge its code reads, made of the core's
// host (SilverBullet's API handed over once, by the core's API page) and what it takes of the other plugins through
// the core's services.
import type { Host } from "silverware-core";
import type { Bridge } from "../../bridge.ts";

/** What it takes of the other plugins (Silverware Core's services): Silverware Layout's API, where it is offered */
export type Taken = Pick<Bridge, "layout">;

/** The bridge of the core's host and what is taken (each member calling the host's API as the last load handed it over) */
export function bridgeOf(given: Host, taken: Taken): Bridge {
  const { editor, space, ui, settings } = given.platform;
  return {
    getCurrentPage: async () => String(await editor.documentName()),
    getText: async () => String(await editor.text()),
    replaceRange: (from, to, text) => given.writer.replace(from, to, text),
    // Files inserted: the selection they go into
    getSelection: () => editor.selection!(),
    readPage: async (name) => String(await space.read(name)),
    writePage: (name, text) => given.writer.write(name, text),
    listPages: () => space.list(),
    flash: (message, type) => ui.notify(message, type ? { type } : undefined),
    // Where an element of the editor is in the page's text: which embed or link a widget of the editor is
    positionOf: (element) => given.positionOf(element),
    getConfig: (path, fallback) => settings.get(path, fallback),
    confirm: async (message) => Boolean(await ui.ask!(message)),
    // The settings window: saved as SilverBullet's Configuration Manager saves (the configuration page, loaded again)
    saveSettings: (values, marker) => (marker ? given.settingsIn(marker) : settings).save!(values),
    // Whether SilverBullet shows the markdown's syntax (Editor: Toggle Markdown Syntax Rendering)
    getUiOption: (name) => given.uiOption(name),
    // A file's card: its size and date; a file's Delete; previews kept in the space; Clean up previews: every file
    documentMeta: (path) => given.files.meta(path),
    deleteDocument: (path) => given.files.remove(path),
    fileMeta: (path) => given.files.changed(path),
    readDocument: (path) => given.files.read(path),
    writeDocument: (path, data) => given.files.write(path, data),
    listFiles: () => given.files.all(),
    // A file's Delete asked first in SilverBullet's dialog, its OK button the danger's
    confirmDelete: async (message) => Boolean(await ui.ask!(message, { destructive: true })),
    // File: Upload turned off in the settings: SilverBullet's own, its plug's function; a file renamed: its rename
    invokeFunction: (name, ...args) => given.invokeFunction(name, ...args),
    // A file renamed from its menu: the page read again, SilverBullet's rename having rewritten its links on disk
    reloadPage: () => given.reloadDocument(),
    ...(taken.layout ? { layout: taken.layout } : {}),
  };
}
