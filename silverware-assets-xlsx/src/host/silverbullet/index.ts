// Silverware Assets XLSX's binding of SilverBullet as the entry composes it: SilverBullet's shortcuts a reader keeps from
// it, told in its notification (shared/silverbullet/keptkeys.ts), its commands and notification the bridge's or the
// core's host's.
import type { Host } from "silverware-core";
import type { KeyKept } from "../../../../shared/docreader.ts";
import { keptKeys } from "../../../../shared/silverbullet/keptkeys.ts";

/** What tells a key a reader keeps: the commands and notification given (a test's), else the core's host's; none without either */
export function keyKeptOf(
  given: { readonly flash?: (message: string, type?: "info" | "error") => unknown; readonly listCommands?: () => unknown },
  host: Host | undefined,
): KeyKept | undefined {
  const flash = given.flash ?? (host && ((message: string) => host.platform.ui.notify(message)));
  const listCommands = given.listCommands ?? (host && (() => host.commands()));
  return keptKeys(listCommands, flash && ((message) => void flash(message, "info")));
}
