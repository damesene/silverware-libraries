// The open menu of a table's toolbar (⋯, below its button) or of cells (at
// the pointer): one at a time. Its items close it when run; Esc, its × or a
// press beside close it (Silverware Core's menu: core/menu.ts).
import { type MenuBack, type MenuEntry, type MenuNaming, namingThatCloses, wrapRuns } from "../menu.ts";
import type { FloatingMenu, FloatingMenuOptions } from "./menu.ts";
import { startNaming } from "./menu.ts";

export type MenuKind = "table" | "cell";

/** Where a menu shows: below its anchor (the ⋯ button, its right edge at the button's), else at a point */
export type MenuPlace = { readonly kind: MenuKind; readonly anchor?: HTMLElement; readonly point?: { readonly x: number; readonly y: number } };

export class TableMenu {
  private open: (MenuPlace & { readonly menu: FloatingMenu; readonly widget: HTMLElement; anchor?: HTMLElement; whenClosed?: () => void }) | undefined;

  constructor(
    // A floating menu, made by the core (TableHost.floatingMenu)
    private readonly floatingMenu: (title: string, entries: readonly MenuEntry[], options: FloatingMenuOptions) => FloatingMenu,
    // What a press in is not beside the table's menu (its toolbar: its ⋯ shown anew, a name of its row)
    private readonly keeps: () => readonly Node[],
  ) {}

  /** Which menu is open, if any */
  get kind(): MenuKind | undefined {
    return this.open?.kind;
  }

  owns(node: Node): boolean {
    return !!this.open?.menu.element.contains(node);
  }

  /** Shows a menu (the one open before goes); `naming`: its title named, a save closing it */
  show(widget: HTMLElement, title: string, entries: readonly MenuEntry[], place: MenuPlace, back?: MenuBack, naming?: MenuNaming): void {
    this.close();
    const closing = wrapRuns(entries, (run) => () => {
      this.close();
      run();
    });
    const named = namingThatCloses(naming, () => this.close());
    // (Told as it closes, whichever way: the one open then is this one only while it is)
    const menu: FloatingMenu = this.floatingMenu(title, closing, {
      ...(back ? { back } : {}),
      ...(named ? { naming: named } : {}),
      at: place.anchor ?? place.point ?? { x: 0, y: 0 },
      ...(place.kind === "table" ? { keeps: this.keeps() } : {}),
      closed: () => {
        if (this.open?.menu !== menu) return;
        this.open.anchor?.classList.remove("swt-active");
        this.open.anchor?.removeAttribute("aria-expanded");
        const told = this.open.whenClosed;
        this.open = undefined;
        told?.();
      },
    });
    this.open = { menu, widget, ...place };
    place.anchor?.classList.add("swt-active");
    place.anchor?.setAttribute("aria-expanded", "true");
  }

  /** Told once as the menu open now closes, whichever way (another shown in its place too) */
  whenClosed(told: () => void): void {
    if (this.open) this.open.whenClosed = told;
  }

  /** The menu's title as a field, its name to type */
  startNaming(): void {
    if (this.open) startNaming(this.open.menu.element);
  }

  /** The toolbar's ⋯ menu stays open at its button shown anew (the toolbar is made again on each change) */
  reanchor(anchor: HTMLElement): void {
    if (this.open?.kind !== "table") return;
    anchor.classList.add("swt-active");
    anchor.setAttribute("aria-expanded", "true");
    this.open.anchor = anchor;
    this.open.menu.place(anchor);
  }

  /** Placed again by its anchor (below the ⋯ button, its right edge at the button's; at the pointer), inside the window */
  position(): void {
    this.open?.menu.place();
  }

  /** Closes the open menu (the focus back where it was as it opened, Silverware Core's menu's rule) */
  close(): void {
    this.open?.menu.close();
  }
}
