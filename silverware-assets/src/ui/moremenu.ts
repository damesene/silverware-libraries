// An asset's "…" button (docs/silverware-assets.md, *Views*; its menu: docs/archive/silverware-assets-menu.md): on its frame, at
// its top right, opening the asset's menu (Silverware Core's menu, `overlays.opensMenu`). What changes the page first (how
// the file is shown there: a row of a link, a card, a preview, the file in full), then the ways of opening it, then what
// is done with the file itself (a copy, a download), its deletion last, apart: a separator between. Rename… (its title,
// its file's name) is with the page's row: it changes the page.
import { el } from "../../../shared/elements.ts";
import { TRASH } from "../../../shared/glyphs.ts";
import { type MenuEntry, menuItem, menuSections, menuSegmented } from "../../../shared/menu.tsx";
import { markWidgetControl } from "../../../shared/widgetcontrols.ts";
import { type MenuOptions, overlays } from "silverware-core";

// The menu's classes: Silverware Assets'
const MENU_LOOK = { base: "swa" } as const;

type Item = { readonly label: string; readonly run: () => void; readonly danger?: boolean; readonly icon?: string };

/** One way of showing the file in the page: its icon and name, whether it is the one shown, why not where it cannot be */
export type ShowAs = { readonly view: string; readonly title: string; readonly icon: string; readonly active: boolean; readonly disabled?: string; readonly run: () => void };

export type MoreMenu = {
  readonly title: string;
  // How it is shown in the page: one row, the one shown active (none: no row)
  readonly showAs?: readonly ShowAs[];
  // What else changes it in the page, under that row (Rename…)
  readonly page?: readonly Item[];
  // The ways of opening it (a new tab, a side panel, enlarged)
  readonly open?: readonly Item[];
  // What is done with the file itself: a copy, a download, its preview made again
  readonly file?: readonly Item[];
  // What cannot be undone (its file deleted), last, apart, in the danger colour
  readonly destructive?: readonly Item[];
};

/** An asset's menu as Silverware Core's menu shows it: its row of how it is shown, then each section, a separator between */
export const menuOf = (menu: MoreMenu): Omit<MenuOptions, "at" | "closed"> => {
  const items = (list: readonly Item[] | undefined): MenuEntry[] => (list ?? []).map((item) => menuItem(item));
  return {
    look: MENU_LOOK,
    title: menu.title,
    entries: menuSections([
      [
        ...(menu.showAs?.length
          ? [menuSegmented({ label: "Show as", options: menu.showAs.map(({ icon, title, active, disabled, run }) => ({ icon, title, active, ...(disabled ? { disabled } : {}), run })) })]
          : []),
        ...items(menu.page),
      ],
      items(menu.open),
      items(menu.file),
      // (In the danger colour, the trash before it)
      items(menu.destructive?.map((item) => ({ ...item, danger: true, icon: item.icon ?? TRASH }))),
    ]),
  };
};

/** An element opening an asset's menu as it is pressed, the menu made then; gone as `signal` aborts */
export const opensMoreMenu = (doc: Document, trigger: HTMLElement, menu: () => MoreMenu, signal?: AbortSignal): void => overlays.opensMenu(doc, trigger, () => menuOf(menu()), signal);

/** The "…" button on an asset's frame, its menu made as it is pressed; gone as `signal` aborts */
export function addMoreButton(doc: Document, frame: HTMLElement, menu: () => MoreMenu, signal: AbortSignal): HTMLButtonElement {
  const button = el(doc, "button", { class: "swa-more", title: "Show as…", text: "…", attrs: { "data-testid": "swa-more" } });
  // (A control laid over the file: what another plugin lays over it, Silverware Layout's handle, keeps clear of it)
  markWidgetControl(button, true);
  opensMoreMenu(doc, button, menu, signal);
  signal.addEventListener("abort", () => button.remove());
  frame.append(button);
  return button;
}
