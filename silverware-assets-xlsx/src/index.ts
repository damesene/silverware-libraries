// Silverware Assets XLSX (docs/silverware-viewers.md): Excel workbooks (.xlsx) read by ExcelJS and drawn as spreadsheets,
// through Silverware Assets' API alone (its init page hands `silverware.assets.api` over): a type of file registered
// with it. Without Silverware Assets nothing is drawn (its stand-in registers nothing).
import { assetsOf } from "../../shared/assets.ts";
import { keptKeys } from "../../shared/silverbullet/keptkeys.ts";
import { host as coreHost, type Host } from "silverware-core";
import { xlsxType } from "./type.ts";

/** What the init page hands over: Silverware Assets' API (a test hands the rest; SilverBullet's are the core's host's) */
export type Bridge = {
  readonly assets?: unknown;
  // A notification, and SilverBullet's commands and their shortcuts (`system.listCommands`): one pressed in a reader,
  // where it does nothing, told (either missing, and no host: nothing told)
  readonly flash?: (message: string, type?: "info" | "error") => unknown;
  readonly listCommands?: () => unknown;
};

// The API the type is registered with, and what takes it off again: Space Lua loaded again runs the init page again,
// the same API handed over (its module imported once) keeping the type as it is, another's replacing it
let registered: { readonly assets: unknown; readonly off: () => void } | undefined;

/** Started by the init page (again as Space Lua loads again): SilverBullet's notification and commands the core's host's (`given`) */
export function init(bridge: Bridge, given: Host | undefined = coreHost()): void {
  if (registered && registered.assets === bridge.assets) return;
  registered?.off();
  // SilverBullet's shortcuts a reader keeps from it, told in its notification (shared/silverbullet/keptkeys.ts)
  const flash = bridge.flash ?? (given && ((message: string) => given.platform.ui.notify(message)));
  const listCommands = bridge.listCommands ?? (given && (() => given.commands()));
  const keyKept = keptKeys(listCommands, flash && ((message) => void flash(message, "info")));
  registered = { assets: bridge.assets, off: assetsOf(bridge.assets).types.register(xlsxType(document, keyKept)) };
}
