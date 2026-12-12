// Silverware Assets XLSX (docs/silverware-viewers.md): Excel workbooks (.xlsx) read by ExcelJS and drawn as
// spreadsheets, a type of file defined through Silverware Assets' public Space Lua API alone
// (`silverware.assets.defineTypes`: its init page hands it `types()`, as anyone's extension would;
// docs/silverware-core-extensions.md). Without Silverware Assets
// nothing is drawn, and the init page tells the user it is needed.
import type { AssetType } from "../../../../shared/assets.ts";
import { host as coreHost, type Host } from "silverware-core";
import { keyKeptOf } from "../../../../shared/silverbullet/keptkeys.ts";
import { xlsxType } from "../../type.ts";

/** What a test hands in place of the core's host: a notification, and SilverBullet's commands and their shortcuts (`system.listCommands`) */
export type Given = {
  // One pressed in a reader, where it does nothing, told (either missing, and no host: nothing told)
  readonly flash?: (message: string, type?: "info" | "error") => unknown;
  readonly listCommands?: () => unknown;
};

// Made once a window (the module is imported once): each load of Space Lua hands Silverware Assets the same type, which
// it keeps as it is (no file drawn anew)
let made: readonly AssetType[] | undefined;

/**
 * Its types of file, for `silverware.assets.defineTypes` (the init page, each load of Space Lua): the same each time;
 * SilverBullet's notification and commands the core's host's (`host`), or a test's (`given`): those of the first call,
 * kept for the window with the type (a later call's are not read)
 */
export function types(given: Given = {}, host: Host | undefined = coreHost()): readonly AssetType[] {
  // (SilverBullet's shortcuts a reader keeps from it, told in its notification: its binding)
  made ??= [xlsxType(document, keyKeptOf(given, host))];
  return made;
}
