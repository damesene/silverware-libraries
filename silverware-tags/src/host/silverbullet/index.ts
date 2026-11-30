// Silverware Tags' binding of SilverBullet as the entry composes it: the bridge its code reads, made of the core's
// host (SilverBullet's API handed over once, by the core's API page) and what the init page hands over of its own; and
// SilverBullet's Space over it (space.ts).
import type { Host } from "silverware-core";
import type { Bridge } from "../../bridge.ts";

export { refocusNavigator, silverBulletNotifier, silverBulletPlatform, silverBulletSpace, watchNavigatorPresses } from "./space.ts";

/** What the init page hands over of its own: the index's tags, queried in Lua */
export type OwnBridge = Pick<Bridge, "queryTags">;

/** The bridge of the core's host and Silverware Tags' own (each member calling the host's API as the last load handed it over) */
export function bridgeOf(given: Host, own: OwnBridge): Bridge {
  const { editor, space, ui, settings } = given.platform;
  return {
    listPages: () => space.list(),
    readPage: async (name) => String(await space.read(name)),
    writePage: (name, text) => given.writer.write(name, text),
    getCurrentPage: async () => String(await editor.documentName()),
    getText: async () => String(await editor.text()),
    replaceRange: (from, to, text) => given.writer.replace(from, to, text),
    navigate: (page) => editor.open!(page),
    flash: (message, type, options) => ui.notify(message, { ...(type ? { type } : {}), ...((options ?? {}) as object) }),
    // Written pages indexed before the tags are read again
    awaitIndex: () => given.whenIndexed(),
    getConfig: (path, fallback) => settings.get(path, fallback),
    confirm: async (message) => Boolean(await ui.ask!(message)),
    // The settings dialog: saved as SilverBullet's Configuration Manager saves (the configuration page, loaded again)
    saveSettings: (values) => settings.save!(values),
    reloadUI: () => ui.reload!(),
    hostPages: given.ownDocuments,
    ...own,
  };
}
