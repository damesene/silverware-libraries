// Version 3 (2026-12-11, before Silverware Toolbar 3.0.0): the toolbars kept under `toolbars`. Before, they were kept
// under `favorites` (the name of the rows they hold, from before there were toolbars), which the dialog and the docs
// call Toolbars. Moved as they are; where `toolbars` is set already (written by hand in this model), it is kept and
// `favorites` only taken out.
import type { Migration, ReadSetting } from "./index.ts";

const FAVORITES = "silverware.toolbar.favorites";
const TOOLBARS = "silverware.toolbar.toolbars";

// old-form: toolbar-favorites-key (docs/silverware-migrations.md)
export const toolbarsKey: Migration = {
  version: 3,
  name: "toolbars-key",
  migrate: async (read: ReadSetting) => {
    const favorites = await read(FAVORITES);
    if (favorites === undefined) return {};
    const toolbars = await read(TOOLBARS);
    return toolbars === undefined ? { [TOOLBARS]: favorites, [FAVORITES]: undefined } : { [FAVORITES]: undefined };
  },
};
