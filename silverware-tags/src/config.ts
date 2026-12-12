// Silverware Tags' settings as configured: the modules, where each setting is (`PATHS`), and the settings read as it
// starts, through the platform's settings (in SilverBullet the core's host's: its configuration).
import type { Platform } from "../../shared/platform.ts";

/** Where the settings are read from: the platform's settings (SilverBullet's configuration) */
export type Configured = Pick<Platform["settings"], "get">;

/** The modules: the parts that can be turned off with `silverware.tags.modules.<name>.enabled` (default on) */
export const MODULE_NAMES = ["rename", "pages", "remove", "cleanup", "panel", "custom"] as const;
export type ModuleName = (typeof MODULE_NAMES)[number];

/** A module's name and what it does, as the settings dialog shows them (the init page's config.define says the same) */
export const MODULE_LABELS: Readonly<Record<ModuleName, string>> = { rename: "Rename", pages: "By page", remove: "Delete a tag", cleanup: "Cleanup", panel: "Tags panel", custom: "Custom operations" };
export const MODULE_DESCRIPTIONS: Readonly<Record<ModuleName, string>> = {
  rename: "Rename a tag everywhere it is used; into a tag that exists, the two merge.",
  pages: "The view by page: tags given to the pages picked in a tree of folders, and taken off them; the tags of the page you are on.",
  remove: "Delete a tag everywhere it is used.",
  cleanup: "The window's Cleanup: tags likely one (case, a separator, a plural, a typo) to merge, tags used on one page only.",
  panel: "The tags as a panel beside the page (SilverBullet's navigator): a tag opens the Tags window, F2 renames it, a tag dragged under another moves it there.",
  custom: "Your own operations on a tag, from a JS file of the space given with silverware.tags.defineOperations: a button of the tag, its changes reviewed first.",
};

/** Where each setting is in SilverBullet's configuration */
export const PATHS = {
  protectMeta: "silverware.tags.protectMeta",
  pageFirst: "silverware.tags.panelPageFirst",
  newTagsForm: "silverware.tags.newTagsForm",
  module: (name: ModuleName) => `silverware.tags.modules.${name}.enabled`,
} as const;

/** Silverware Tags' settings, read as it starts (the settings dialog starts it anew; modules apply on reload) */
export type Settings = {
  readonly modules: ReadonlySet<ModuleName>;
  // The host's own pages (SilverBullet's library pages) left out of everything and never changed
  readonly protectMeta: boolean;
  // The Tags panel: the page open's tags first (else as SilverBullet's tree sorts: by name, folders first)
  readonly pageFirst: boolean;
  // How a page's tags are written where it has none yet
  readonly newTagsForm: NewTagsForm;
};

/** How a page's tags are written where it has none yet: on one line in brackets, as `- ` lines, as a string */
export const NEW_TAGS_FORMS = ["flow", "block", "string"] as const;
export type NewTagsForm = (typeof NEW_TAGS_FORMS)[number];
export const NEW_TAGS_FORM_LABELS: Readonly<Record<NewTagsForm, string>> = { flow: "tags: [a, b]", block: "tags: with - lines", string: "tags: a, b" };

/** The settings as configured, each its default where it is not set or not valid */
export async function readSettings(configured: Configured): Promise<Settings> {
  const get = async (path: string, fallback: unknown) => {
    try {
      return await configured.get(path, fallback);
    } catch {
      return fallback;
    }
  };
  const modules = new Set<ModuleName>();
  for (const name of MODULE_NAMES) if ((await get(PATHS.module(name), true)) !== false) modules.add(name);
  const form = await get(PATHS.newTagsForm, "flow");
  return {
    modules,
    protectMeta: (await get(PATHS.protectMeta, true)) !== false,
    pageFirst: (await get(PATHS.pageFirst, false)) === true,
    newTagsForm: NEW_TAGS_FORMS.includes(form as NewTagsForm) ? (form as NewTagsForm) : "flow",
  };
}
