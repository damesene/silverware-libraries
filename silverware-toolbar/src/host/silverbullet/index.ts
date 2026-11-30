// Silverware Toolbar's binding of SilverBullet as the entry composes it: the bridge its code reads, made of the core's
// host (SilverBullet's API handed over once, by the core's API page) and what the init page hands over of its own.
import type { Host } from "silverware-core";
import type { Bridge, Selection } from "../../bridge.ts";
import type { HostCommand } from "../../core/action.ts";
import { commandsOf } from "../../../../shared/silverbullet/commands.ts";
// SilverBullet's page told to the toolbar's core as this binding loads (core/page.ts)
import "./dom.ts";

/** What the init page hands over of its own: the other plugins' APIs, the editor's completion, SilverBullet's own toolbar by a selection */
export type OwnBridge = Pick<Bridge, "icons" | "editor" | "startCompletion" | "hostSelectionBar">;

/** The bridge of the core's host and the toolbar's own (each member calling the host's API as the last load handed it over) */
export function bridgeOf(given: Host, own: OwnBridge): Bridge {
  const { editor, ui, settings } = given.platform;
  return {
    // (SilverBullet's selection as it gives it: where it is, and its text)
    getSelection: async () => (await editor.selection!()) as unknown as Selection,
    setSelection: (from, to) => editor.select!(from, to),
    replaceRange: (from, to, text) => given.writer.replace(from, to, text),
    getText: async () => String(await editor.text()),
    flash: (message, type) => ui.notify(message, type ? { type } : undefined),
    focus: () => editor.focus!(),
    getConfig: (path, fallback) => settings.get(path, fallback),
    confirm: async (message) => Boolean(await ui.ask!(message)),
    // The settings dialog: saved as SilverBullet's Configuration Manager saves (the configuration page, loaded again)
    saveSettingsIn: (parts) => given.saveSettingsIn(parts),
    reloadUI: () => ui.reload!(),
    settingsDocument: given.settingsDocument,
    // The commands module: SilverBullet's commands, run on the editor's selection
    listCommands: () => given.commands(),
    invokeCommand: (name) => given.runCommand(name),
    // Actions that open a page (custom ones' perform)
    navigate: (page) => editor.open!(page),
    // Whether SilverBullet's keyboard bar is on (the settings offer to turn it off on a phone)
    getUiOption: (key) => given.uiOption(key),
    ...own,
  };
}

/** SilverBullet's list of commands (system.listCommands: definitions by name, a bridge's) read: each command's name, those it hides marked */
export async function hostCommands(listed: unknown): Promise<readonly HostCommand[]> {
  return commandsOf(await listed).map((command) => ({ name: command.name, ...(command.hidden ? { hidden: true } : {}) }));
}
