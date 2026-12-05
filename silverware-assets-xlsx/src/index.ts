// Silverware Assets XLSX (docs/silverware-viewers.md): Excel workbooks (.xlsx) read by ExcelJS and drawn as spreadsheets,
// through Silverware Assets' API alone (taken from Silverware Core's services, shared/assets.ts `ASSETS`): a type of
// file registered with it. Without Silverware Assets nothing is drawn, and the user is told it is needed.
import { ASSETS, type Assets, assetsOf } from "../../shared/assets.ts";
import { host as coreHost, type Host, services } from "silverware-core";
import { keyKeptOf } from "./host/silverbullet/index.ts";
import { xlsxType } from "./type.ts";

/** What it is started on: Silverware Assets' API (none: the stand-in, which registers nothing; a test hands the rest, SilverBullet's are the core's host's) */
export type Bridge = {
  readonly assets?: Assets;
  // A notification, and SilverBullet's commands and their shortcuts (`system.listCommands`): one pressed in a reader,
  // where it does nothing, told (either missing, and no host: nothing told)
  readonly flash?: (message: string, type?: "info" | "error") => unknown;
  readonly listCommands?: () => unknown;
};

// The API the type is registered with, and what takes it off again: Space Lua loaded again starts it again, the same API
// taken (its module imported once) keeping the type as it is, another's replacing it
let registered: { readonly assets: Assets | undefined; readonly off: () => void } | undefined;

/** Started by the init page (again as Space Lua loads again): Silverware Assets' API taken as it is offered, now or later */
export function start(given: Host | undefined = coreHost()): void {
  services.whenOffered(ASSETS, { by: "Silverware Assets XLSX", required: true }, (assets) => init({ assets }, given));
}

/** Started on Silverware Assets' API (by `start`, a test's own): SilverBullet's notification and commands the core's host's (`given`) */
export function init(bridge: Bridge, given: Host | undefined = coreHost()): void {
  if (registered && registered.assets === bridge.assets) return;
  registered?.off();
  // SilverBullet's shortcuts a reader keeps from it, told in its notification (its binding)
  const keyKept = keyKeptOf(bridge, given);
  registered = { assets: bridge.assets, off: assetsOf(bridge.assets).types.register(xlsxType(document, keyKept)) };
}
