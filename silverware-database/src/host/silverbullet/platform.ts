// The database's platform: the core's host (SilverBullet's API handed over once, by the core's API page) with what is
// the database's own: the other plugins' APIs taken from the core's services, SilverBullet's page objects' keys, dates
// and tasks (pages.ts), its settings' own block. Everything else asks the platform (shared/platform.ts).
import { type Icons, iconsOf } from "../../../../shared/icons.ts";
import { type Editors, editorsOf } from "../../../../shared/editor.ts";
import type { Layout } from "../../../../shared/layout.ts";
import type { Assets } from "../../../../shared/assets.ts";
import type { Platform } from "../../../../shared/platform.ts";
import type { Host } from "silverware-core";
import { PAGE_KEYS, pageDates, referablePages, tasksOfPages } from "./pages.ts";

/** The other plugins' APIs where they are installed: taken from the core's services (`start`), a test's own (`init`) */
export type Bridge = {
  // Silverware Icons' API (none: shared/icons.ts' stand-in)
  readonly icons?: Icons;
  // Silverware Editor's API (none: shared/editor.ts' stand-in): an item's content edited in its editor
  readonly editor?: Editors;
  // Silverware Layout's API: the places registered with it
  readonly layout?: Layout;
  // Silverware Assets' API: the files an item's content embeds
  readonly assets?: Assets;
};

// The database's own block of the configuration page: the Configuration Manager writes its block anew from the settings its
// schema shows (ui), which views' settings, open-ended, are not, so they would go with its next save (seen in its source,
// plugs/configuration-manager, 2026-11-07)
export const OWN_MARKER = "-- managed-by: silverware-database";

/** The platform over the core's host (its index read only whole: the core's), `bridge` read as it is used (the last load's) */
export function databasePlatform(host: Host, bridge: () => Bridge): Platform {
  const base = host.platform;
  const index = base.index;
  return {
    editor: base.editor,
    space: base.space,
    index: {
      objects: (tag) => index.objects(tag),
      reservedKeys: PAGE_KEYS,
      documentDates: pageDates,
      tasks: async (pages) => tasksOfPages(await index.objects("task"), pages),
      referableDocuments: async () => referablePages(await index.objects("page"), host.ownDocuments.is),
      onChanged: (listener) => index.onChanged(listener),
    },
    ui: {
      ...base.ui,
      get icons() {
        return iconsOf(bridge().icons);
      },
      // (SilverBullet takes Ctrl+Z at the window and holds it back, 2.12.1: the stand-in's field undoes at the window too)
      get editors() {
        return editorsOf(bridge().editor, { historyAtWindow: true });
      },
      pick: (label, choices) => base.ui.pick!(label, choices, { hint: "Type to find a database" }),
    },
    settings: host.settingsIn(OWN_MARKER),
  };
}
