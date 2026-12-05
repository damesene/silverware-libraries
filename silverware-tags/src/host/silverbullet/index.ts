// Silverware Tags' binding of SilverBullet as the entry composes it: the bridge its code reads, made of the core's
// host (SilverBullet's API handed over once, by the core's API page; the tags read of its index); and SilverBullet's
// Space over it (space.ts).
import type { IndexedObject } from "../../../../shared/platform.ts";
import type { Host } from "silverware-core";
import type { Bridge } from "../../bridge.ts";

export { refocusNavigator, silverBulletNotifier, silverBulletPlatform, silverBulletSpace, watchNavigatorPresses } from "./space.ts";

/**
 * The tags' records of the index's objects: each `tag` object of a tag (the collection also holds objects tagged #tag,
 * left out), and a table's rows' hashtags, which are in no `tag` object (SilverBullet 3.0 makes those of paragraphs,
 * items, tasks and headings alone, probed 2026-11-25)
 */
export function tagRecordsIn(tags: readonly IndexedObject[], tables: readonly IndexedObject[]): unknown[] {
  return [
    ...tags.filter((one) => one.tag === "tag").map(({ name, page, parent }) => ({ name, page, parent })),
    ...tables.flatMap((row) => (Array.isArray(row.tags) ? row.tags : []).map((name: unknown) => ({ name, page: row.page, parent: "table" }))),
  ];
}

/** The bridge of the core's host (each member calling the host's API as the last load handed it over) */
export function bridgeOf(given: Host): Bridge {
  const { editor, space, index, ui, settings } = given.platform;
  return {
    listPages: () => space.list(),
    // The index's tags, read as the core's host reads any of its objects
    queryTags: async () => tagRecordsIn(await index.objects("tag"), await index.objects("table")),
    readPage: async (name) => String(await space.read(name)),
    writePage: (name, text) => given.writer.write(name, text),
    getCurrentPage: async () => String(await editor.documentName()),
    getText: async () => String(await editor.text()),
    replaceRange: (from, to, text) => given.writer.replace(from, to, text),
    navigate: (page) => editor.open!(page),
    flash: (message, type, options) => ui.notify(message, { ...(type ? { type } : {}), ...((options ?? {}) as object) }),
    // Written pages indexed before the tags are read again
    awaitIndex: () => given.whenIndexed(),
    // (A change told once the index is whole: told early, it may still be half done)
    onIndexed: (listener) => index.onChanged((change) => !change.early && listener()),
    getConfig: (path, fallback) => settings.get(path, fallback),
    confirm: async (message) => Boolean(await ui.ask!(message)),
    // The settings dialog: saved as SilverBullet's Configuration Manager saves (the configuration page, loaded again)
    saveSettings: (values) => settings.save!(values),
    reloadUI: () => ui.reload!(),
    hostPages: given.ownDocuments,
  };
}
