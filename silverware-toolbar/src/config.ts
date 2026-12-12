// Silverware Toolbar's settings as configured: where each is (`PATHS`), the modules, the key, and the settings read
// once it starts, through the platform's settings (in SilverBullet the core's host's: its configuration).
import type { Platform } from "../../shared/platform.ts";
import { favoriteItemOf, type FavoriteItem, type Favorites } from "./core/favorites.ts";
import { defaultToolbars, type Toolbar, INPUTS, MAX_TOOLBARS, normalizedToolbars, type Placement, PLACEMENTS, type ShowWhen, SHOWS, validateToolbarName } from "./core/toolbars.ts";
import { listOf } from "../../shared/objects.ts";
import { migrate, VERSION_PATH } from "./migrations/index.ts";

/** Where the settings are read from: the platform's settings (SilverBullet's configuration) */
export type Configured = Pick<Platform["settings"], "get">;

/** The modules: the parts that can be turned off with `silverware.toolbar.modules.<name>.enabled` (default on) */
export const MODULE_NAMES = ["inline", "blocks", "clear", "commands", "slash", "keyboard", "gestures", "snippets", "emoji"] as const;
export type ModuleName = (typeof MODULE_NAMES)[number];

/** A module's name and what it does, as the settings dialog shows them (the init page's config.define says the same) */
export const MODULE_LABELS: Readonly<Record<ModuleName, string>> = { inline: "Inline formats", blocks: "Turn into", clear: "Clear formatting", commands: "Commands", slash: "Slash commands", keyboard: "Hide the keyboard", gestures: "Gestures", snippets: "Snippets", emoji: "Emoji" };
export const MODULE_DESCRIPTIONS: Readonly<Record<ModuleName, string>> = {
  inline: "Bold, italic, strikethrough, highlight, code, links and wiki links.",
  blocks: "Turn lines into a paragraph, a heading, a list, a task or a quote.",
  clear: "Remove the inline formats of the selection.",
  commands: "Every SilverBullet command, found by typing its name in the list of every action, and as a favourite.",
  slash: "An action opening SilverBullet's slash commands at the cursor, as typing / does (a phone's keyboard has / a page away).",
  keyboard: "On a phone or tablet: an action hiding the on-screen keyboard, the selection kept as it is (to see more of the page while you format it).",
  gestures: "A gesture button among the favourites: two actions in one, a click runs the first, swiping it up the second.",
  emoji: "An action picking an emoji to write at the cursor, found by its name and keywords.",
  snippets: "A text snippet among the favourites: a button of your own character (an emoji too) and label writing your text at the cursor, {s} in it the text selected, {c} where the cursor goes.",
};

// The key of the command showing every action (the init page gives it to the command: SilverBullet handles it)
export const DEFAULT_SHORTCUT = "Ctrl-Shift-q";


// The toolbar's own block of the configuration page, for tables (the favourites): the Configuration Manager's block
// would lose them on its next save (the core's binding: silverware-core/src/host/silverbullet/configpage.ts)
export const OWN_MARKER = "-- managed-by: silverware-toolbar";

/** Where each setting is in SilverBullet's configuration */
export const PATHS = {
  // The toolbars (core/toolbars.ts): each its rows, where and when it shows, what it is used for
  toolbars: "silverware.toolbar.toolbars",
  shortcut: "silverware.toolbar.shortcut",
  wordAtCaret: "silverware.toolbar.wordAtCaret",
  // The settings' model's version (migrations/index.ts)
  version: VERSION_PATH,
  module: (name: ModuleName) => `silverware.toolbar.modules.${name}.enabled`,
} as const;

/** Silverware Toolbar's settings, read once it starts (a change applies on reload) */
export type Settings = {
  // The toolbars, every way of working one used by one (normalized: core/toolbars.ts)
  readonly toolbars: readonly Toolbar[];
  readonly modules: ReadonlySet<ModuleName>;
  // A caret touching a word stands for the word, as if selected (inline formats, Clear formatting)
  readonly wordAtCaret: boolean;
  // What the migrations changed of the settings as configured (read so already), by path, the version among them,
  // to be written back; empty: nothing (migrations/index.ts)
  readonly migrated: Readonly<Record<string, unknown>>;
};

/** The settings as configured, each its default where it is not set or not valid */
export async function readSettings(settings: Configured): Promise<Settings> {
  const configured = async (path: string, fallback: unknown) => {
    try {
      return await settings.get(path, fallback);
    } catch {
      return fallback;
    }
  };
  // Read as the model is now: what an older one set migrated (not written back here: the caller writes `migrated`)
  const migrated = await migrate((path) => configured(path, undefined));
  const get = async (path: string, fallback: unknown) => (path in migrated ? (migrated[path] ?? fallback) : configured(path, fallback));
  // Not set: undefined (config.define gives them no default, so SilverBullet copies none in)
  const favorites = await get(PATHS.toolbars, undefined);
  const modules = new Set<ModuleName>();
  for (const name of MODULE_NAMES) if ((await get(PATHS.module(name), true)) !== false) modules.add(name);
  return {
    // Not set or none valid: the defaults (without the Gestures module, the one by the selection for both)
    toolbars: toolbarsOf(favorites) ?? defaultToolbars(modules.has("gestures")),
    modules,
    wordAtCaret: (await get(PATHS.wordAtCaret, true)) !== false,
    migrated,
  };
}

/** The key as configured (the command's: SilverBullet takes it as the init page defines the command) */
export async function readShortcut(settings: Configured): Promise<string> {
  try {
    const key = await settings.get(PATHS.shortcut, DEFAULT_SHORTCUT);
    return typeof key === "string" && key.trim() ? key : DEFAULT_SHORTCUT;
  } catch {
    return DEFAULT_SHORTCUT;
  }
}

/**
 * The toolbars as configured (`{ name, useFor, placement, show, rows }`, `useFor` a list of "click" and "touch",
 * left out: used for none; `placement` and `show` not set or unknown: by the selection, after selecting text),
 * normalized: one that is none, a name taken already or more than MAX_TOOLBARS left out (logged), an unknown way of
 * working left out; undefined where none is left (the defaults then)
 */
export function toolbarsOf(value: unknown): Toolbar[] | undefined {
  const toolbars: Toolbar[] = [];
  for (const entry of listOf(value) ?? []) {
    const { name, useFor, placement, show, rows } = (entry && typeof entry === "object" ? entry : {}) as Record<string, unknown>;
    const favorites = rowsOf(rows);
    // (One way of working written alone, "touch": as a list of it)
    const inputs = useFor === undefined ? [] : typeof useFor === "string" ? [useFor] : listOf(useFor);
    if (typeof name !== "string" || !favorites || !inputs || validateToolbarName(name, toolbars) || toolbars.length >= MAX_TOOLBARS) {
      console.warn("Silverware Toolbar: a toolbar is not { name = …, useFor = { … }, placement = …, show = …, rows = { … } } (or its name is taken, or there are more than 5): left out", entry);
      continue;
    }
    toolbars.push({
      name: name.trim(),
      useFor: INPUTS.filter((input) => inputs.includes(input)),
      placement: PLACEMENTS.includes(placement as Placement) ? (placement as Placement) : "selection",
      show: SHOWS.includes(show as ShowWhen) ? (show as ShowWhen) : "selection",
      rows: favorites,
    });
  }
  return toolbars.length ? normalizedToolbars(toolbars) : undefined;
}

/** Rows of favourites as configured, an item that is none left out (logged); not rows at all: undefined */
function rowsOf(value: unknown): Favorites | undefined {
  const rows = listOf(value)?.map(listOf);
  if (!rows || rows.some((row) => !row)) return undefined;
  return rows.map((items) => {
    return items!.flatMap((item): FavoriteItem[] => {
      const favorite = favoriteItemOf(item);
      if (!favorite) console.warn('Silverware Toolbar: a favourite is not { id = …, show = … }, { type = "separator" } nor { type = <a kind>, … }:', item);
      return favorite ? [favorite] : [];
    });
  });
}
