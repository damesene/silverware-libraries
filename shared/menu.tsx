// A small popup menu for any of the plugins, its classes by a base the caller
// gives (`swt`: swt-menu-item, swt-icon…): icon items, separators, a row of
// icon buttons after a label (a choice or a pair of actions), a bar of actions
// with a caption under each icon, tiles (a gallery), an element of the
// caller's, a title naming what it is about (a pencil turning it into a field),
// a way back to the menu a submenu replaced; operable with the mouse or the
// keyboard (arrows, Home/End, Enter). What it holds is data (MenuEntry), here,
// what a plugin builds its menus of; Silverware Core's menu, the one that draws
// one (its `MenuView`, silverware-core/src/ui/menuview.tsx), puts it in the
// page, places and closes it. Bundled into each plugin apart: nothing is shared
// at run time.
import type { ComponentChild } from "preact";
import { afterDrawn } from "./afterdrawn.ts";

/** How a plugin's menus look: its classes' base, its icons */
export type MenuLook = {
  readonly base: string;
  // The pencil naming what the menu is about (a menu that names nothing needs none)
  readonly renameIcon?: string;
  // The × closing it (else a plain one)
  readonly closeIcon?: string;
};

/** What an item is about, shown in a bubble beside the menu while it is hovered or focused */
export type MenuDetail = {
  readonly title: string;
  // Ways to write it, shown as code
  readonly code?: readonly string[];
  // What it does (none: the title and content alone, a theme's preview)
  readonly text?: string;
  // Lines after the text, less prominent
  readonly notes?: readonly string[];
  // An element after them, made (or set) as the bubble shows: a theme's preview
  readonly content?: () => HTMLElement;
};

export type MenuEntry =
  | {
      readonly kind: "item";
      readonly label: string;
      // A line icon (an SVG); none: its place left empty
      readonly icon?: string;
      readonly run: () => void;
      readonly danger?: boolean;
      // It opens a submenu in the menu's place (a mark after its label)
      readonly submenu?: boolean;
      readonly checked?: boolean;
      // Why the item cannot be used now; shown as its tooltip
      readonly disabled?: string;
      // What the item does, as its tooltip
      readonly hint?: string;
      // What the item does, at more length: a bubble instead of the tooltip
      readonly detail?: MenuDetail;
      // What the item is set to, after its label and a colon (Type: ☆ Stars)
      readonly value?: { readonly text: string; readonly icon?: string };
      // While it is hovered or focused (true), and no longer (false): what it would do shown elsewhere (where a table goes)
      readonly highlight?: (on: boolean) => void;
    }
  | { readonly kind: "separator" }
  | {
      readonly kind: "segmented";
      readonly label: string;
      // What the row is about (a class of its own: <base>-menu-row-<key>)
      readonly key?: string;
      // Something missing (a table shown as a sheet on none): its label in the danger color
      readonly attention?: boolean;
      // Its label's tooltip
      readonly hint?: string;
      readonly options: readonly {
        readonly icon: string;
        readonly title: string;
        // A choice: whether it is the one set (Align); none: an action (Move up)
        readonly active?: boolean;
        readonly run: () => void;
        // Why it cannot be used now; shown as its tooltip
        readonly disabled?: string;
        // The menu not closed as it runs, where its runs close it (its caller shows it anew as what it changed is done)
        readonly keepsOpen?: boolean;
      }[];
    }
  | {
      // Actions side by side, a caption under each icon (Copy, Cut, Paste)
      readonly kind: "actions";
      readonly options: readonly {
        readonly icon: string;
        readonly caption: string;
        // Its full name (Copy 3 rows), the tooltip and what assistive technology reads
        readonly title: string;
        readonly run: () => void;
        readonly disabled?: string;
      }[];
    }
  | {
      // Choices laid out as tiles, an icon over each label (a gallery: a chart's types)
      readonly kind: "tiles";
      readonly options: readonly {
        readonly icon: string;
        readonly label: string;
        readonly checked?: boolean;
        readonly run: () => void;
        readonly disabled?: string;
      }[];
    }
  // A line of text in a look of the caller's own (`class`: a line saying the items are being read)
  | { readonly kind: "text"; readonly text: string; readonly class: string }
  // What the caller draws itself, as it is (Preact's: a list changed and drawn in place, the menu staying open)
  | { readonly kind: "content"; readonly content: ComponentChild }
  // An element given as it is: what a menu taking entries from outside (a user's view's in Silverware Database's ⋯) may
  // be given, as before the menu was drawn by Preact
  | { readonly kind: "element"; readonly element: HTMLElement };

/** An entry of a kind, its fields without the kind */
type EntryOf<K extends MenuEntry["kind"]> = Omit<Extract<MenuEntry, { readonly kind: K }>, "kind">;

// Entries made without their kind written (what a menu's builder offers, Silverware Table's line menus')
export const menuItem = (item: EntryOf<"item">): MenuEntry => ({ kind: "item", ...item });
export const menuSegmented = (row: EntryOf<"segmented">): MenuEntry => ({ kind: "segmented", ...row });
export const menuActions = (bar: EntryOf<"actions">): MenuEntry => ({ kind: "actions", ...bar });
export const menuSeparator = (): MenuEntry => ({ kind: "separator" });

/** Sections of entries as one menu's, a separator between each two (an empty section adds none: MenuView draws a separator only between entries) */
export const menuSections = (sections: readonly (readonly MenuEntry[])[]): MenuEntry[] => sections.flatMap((section, index) => (index ? [menuSeparator(), ...section] : [...section]));

/** The entries with every run wrapped (a menu closing before its entry runs): items', and the buttons' of rows and bars */
export function wrapRuns(entries: readonly MenuEntry[], wrap: (run: () => void) => () => void): MenuEntry[] {
  return entries.map((entry): MenuEntry =>
    entry.kind === "item"
      ? { ...entry, run: wrap(entry.run) }
      : entry.kind === "segmented" || entry.kind === "actions" || entry.kind === "tiles"
        ? ({ ...entry, options: entry.options.map((option) => ({ ...option, run: wrap(option.run) })) } as MenuEntry)
        : entry,
  );
}

/** A submenu's way back to the menu it replaced: an arrow before its title (and the Left key) */
export type MenuBack = { readonly icon: string; readonly run: () => void };

/**
 * What the menu is about can be named in its title: a pencil after it turns
 * the title into a field (Enter saves, Esc leaves it as it was); `save` gives
 * why a name is refused (shown under the field), or nothing once it is saved
 */
export type MenuNaming = {
  readonly name?: string;
  // What the pencil does (Name this row), its tooltip
  readonly label: string;
  // Why it cannot be named now
  readonly disabled?: string;
  // A button under the field saving no name, where it has one (Remove from sheet): what an empty field does
  readonly clear?: { readonly label: string; readonly title: string };
  readonly save: (name: string) => Promise<string | undefined>;
};

/** A menu's naming whose save also closes the menu, once the name is saved */
export function namingThatCloses(naming: MenuNaming | undefined, close: () => void): MenuNaming | undefined {
  if (!naming) return undefined;
  return {
    ...naming,
    save: async (name) => {
      const why = await naming.save(name);
      if (why === undefined) close();
      return why;
    },
  };
}

/** The menu's title as a field, its name to type (the pencil pressed), once what was shown just before is drawn */
export function startNaming(menu: HTMLElement, look: MenuLook): void {
  afterDrawn(() => menu.querySelector<HTMLButtonElement>(`.${look.base}-menu-rename:not([aria-disabled])`)?.click());
}
