// Silverware Chart's binding of SilverBullet as the entry composes it: the bridge its code reads, made of the core's
// host (SilverBullet's API handed over once, by the core's API page) and what it takes of the other plugins through the
// core's services.
import type { Choice } from "../../../../shared/platform.ts";
import type { Host } from "silverware-core";
import type { Bridge } from "../../bridge.ts";

/** What it takes of the other plugins (Silverware Core's services): Silverware Table's API, Silverware Layout's */
export type Taken = Pick<Bridge, "table" | "layout">;

/** The bridge of the core's host and what is taken (each member calling the host's API as the last load handed it over) */
export function bridgeOf(given: Host, taken: Taken): Bridge {
  const { editor, space, ui, settings } = given.platform;
  return {
    getText: async () => String(await editor.text()),
    getCurrentPage: async () => String(await editor.documentName()),
    readPage: async (name) => String(await space.read(name)),
    replaceRange: (from, to, text) => given.writer.replace(from, to, text),
    getCursor: () => editor.cursor!(),
    moveCursor: (at) => editor.moveCursor!(at),
    flash: (message, type) => ui.notify(message, type ? { type } : undefined),
    // The option picked given back by its index, as SilverBullet's filter box gives it
    filterBox: async (label, options) => {
      const picked = await ui.pick!(label, options as unknown as readonly (Choice & { readonly index: number })[], { hint: "Type to find a table" });
      return picked ? { index: picked.index } : undefined;
    },
    getConfig: (path, fallback) => settings.get(path, fallback),
    // Where an element of the editor is in the page's text: which of two charts written alike a widget shows
    positionOf: (element) => given.positionOf(element),
    // The page's look changed (a theme switched): the charts drawn in it anew
    onLookChanged: (listener) => given.look.onChanged(listener),
    ...(taken.table ? { table: taken.table } : {}),
    ...(taken.layout ? { layout: taken.layout } : {}),
  };
}
