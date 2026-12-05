// Silverware Layout's binding of SilverBullet as the entry composes it: the bridge its code reads, made of the core's
// host (SilverBullet's API handed over once, by the core's API page) and what it takes of the other plugins through
// the core's services.
import type { Host } from "silverware-core";
import type { Bridge } from "../../bridge.ts";

/** What it takes of the other plugins (Silverware Core's services): Silverware Editor's API, where it is offered */
export type Taken = Pick<Bridge, "editor">;

/** The bridge of the core's host and what is taken (each member calling the host's API as the last load handed it over) */
export function bridgeOf(given: Host, taken: Taken): Bridge {
  const { editor, space, ui, settings } = given.platform;
  return {
    getCurrentPage: async () => String(await editor.documentName()),
    getText: async () => String(await editor.text()),
    replaceRange: (from, to, text) => given.writer.replace(from, to, text),
    readPage: async (name) => String(await space.read(name)),
    writePage: (name, text) => given.writer.write(name, text),
    listPages: () => space.list(),
    flash: (message, type) => ui.notify(message, type ? { type } : undefined),
    // A tap with two fingers given back to SilverBullet where the pinch zooms the font (its command doing the same)
    invokeCommand: (name) => given.runCommand(name),
    getConfig: (path, fallback) => settings.get(path, fallback),
    confirm: async (message) => Boolean(await ui.ask!(message)),
    // A grid's cell deleted: asked in SilverBullet's dialog, its OK button the danger's
    confirmDelete: async (message) => Boolean(await ui.ask!(message, { destructive: true })),
    prompt: (message, value) => given.prompt(message, value),
    // The dialog's settings, saved as SilverBullet's Configuration Manager saves (the configuration page, loaded again)
    saveSettings: (values, marker) => (marker ? given.settingsIn(marker) : settings).save!(values),
    moveCursor: (at, center) => editor.moveCursor!(at, center),
    positionOf: (element) => given.positionOf(element),
    getCursor: () => editor.cursor!(),
    getSelection: () => editor.selection!(),
    // Wrap in grid's picks: the option picked given back by its index, as SilverBullet's filter box gives it
    filterBox: async (label, options) => {
      const picked = await ui.pick!(label, options, { hint: "Type to filter" });
      return picked ? { index: picked.index } : undefined;
    },
    getUiOption: (name) => given.uiOption(name),
    navigate: (ref) => editor.open!(ref),
    listCommands: () => given.commands(),
    // A grid's cell: rendered as a page, its embeds expanded, each element marked with its offset in the text
    renderMarkdown: async (text) => {
      const html = await given.renderMarkdown(text, { expand: true, positions: true });
      if (html === undefined) throw new Error("SilverBullet rendered no markdown");
      return html;
    },
    look: given.look,
    ...(taken.editor ? { editor: taken.editor } : {}),
  };
}
