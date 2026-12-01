// Silverware Toolbar's binding of SilverBullet as the entry composes it: SilverBullet's DOM told to the toolbar's core,
// and its list of commands read. SilverBullet's API is the core's host's (handed over once, by the core's API page),
// which the toolbar takes whole (src/host.ts); the init page hands over only what is its own.
import type { HostCommand } from "../../core/action.ts";
import { commandsOf } from "../../../../shared/silverbullet/commands.ts";
// SilverBullet's page told to the toolbar's core as this binding loads (core/page.ts)
import "./dom.ts";

/** SilverBullet's list of commands (system.listCommands: definitions by name, the core's host's `commands`) read: each command's name, those it hides marked */
export async function hostCommands(listed: unknown): Promise<readonly HostCommand[]> {
  return commandsOf(await listed).map((command) => ({ name: command.name, ...(command.hidden ? { hidden: true } : {}) }));
}
