// The toolbar by the selection: the favourites in rows, one under another,
// each action its icon, or its icon and label; one that offers choices
// (Turn into) shows the choice on and a chevron, and opens their list under
// it; separators between. … (the popup of every action) is an item as any
// other; favourites without it get it pinned at the end of the last row. Pressing it keeps the editor's selection and focus (its mousedown
// is prevented), so an action works on what is selected. Docked (a phone: the
// system's menu of a selection is where it would be by it), it is across the
// bottom of the window, over the on-screen keyboard (or at the top), each row
// a line of its own scrolled sideways, its items pinned left or right at its
// ends, out of what scrolls, … at the last line's end always in view; a list
// of choices opens over it. A label of a fixed width keeps
// it, cut with an ellipsis where longer, so what follows keeps its place.
import { type Overlay, overlays, page, surfaces } from "silverware-core";
import { ICONS } from "../icons.ts";
import type { Action } from "./action.ts";
import type { Pin } from "./favorites.ts";
import type { ItemHost, ShownItem } from "./items.ts";
import { type Box, placeBy } from "./place.ts";

/** Where the toolbar docks: at the bottom (standing on `line`) or the top (hanging from it), across `left` and `width` (SilverBullet's editor's, else the window's) */
export type Dock = { readonly edge: "top" | "bottom"; readonly line: number; readonly left: number; readonly width: number };

/** An item as the toolbar shows it now: an action (with its label: `labeled`), a separator, or an item of a kind a module gives */
export type Shown =
  | {
      readonly action: Action;
      readonly active: boolean;
      readonly enabled: boolean;
      readonly labeled: boolean;
      readonly width?: number;
      readonly pin?: Pin;
      // The favourite's own icon (a character, an emoji) and label, in place of the action's
      readonly ownIcon?: string;
      readonly ownLabel?: string;
    }
  | { readonly separator: true }
  | { readonly item: ShownItem };

export type BarHandlers = {
  readonly run: (action: Action) => void;
  // A choice's state now (for the list a button opens)
  readonly state: (action: Action) => { readonly active: boolean; readonly enabled: boolean };
  // Docked (a phone): an action's choices in the popup instead of a list under its button; again: the popup closed
  readonly choices: (action: Action) => void;
  // An item's own icon as markup (an emoji, `lucide:house`: Silverware Icons draws it)
  readonly ownIcon: (value: string) => string;
};

export class Bar {
  readonly element: HTMLElement;
  // The list of a button's choices, open under it (laid in Silverware Core's overlays' stack)
  private menu: { readonly element: HTMLElement; readonly button: HTMLButtonElement; readonly action: string; readonly overlay: Overlay } | undefined;
  private at: { rect: Box; viewTop: number } | undefined;
  // Docked: where (at the bottom, the line it stands on: the keyboard's top, or SilverBullet's bar's)
  private dockPlace: Dock | undefined;
  // Docked: its ends shaded where it scrolls further
  private shadeScroll: (() => void) | undefined;
  // Docked: room kept for it at the editor's edge (`keepRoom`)
  private room = false;
  // Docked: how far each line is scrolled sideways, by its index, as the user left it
  private scrolls: number[] = [];

  constructor(
    private readonly doc: Document,
    private readonly handlers: BarHandlers,
  ) {
    this.element = doc.createElement("div");
    this.element.className = "swb-floating swb-bar";
    // (Acting on an editor of another plugin's: the focus here is not that editor left, shared/editor.ts)
    surfaces.markCompanion(this.element);
    this.element.setAttribute("role", "toolbar");
    this.element.setAttribute("aria-label", "Format the selection");
    // A press here keeps the editor's selection and focus
    this.element.addEventListener("mousedown", (e) => e.preventDefault());
  }

  get shown(): boolean {
    return this.element.classList.contains("swb-visible");
  }

  owns(node: Node): boolean {
    return this.element.contains(node) || !!this.menu?.element.contains(node);
  }

  get docked(): boolean {
    return this.dockPlace !== undefined;
  }

  /** Docked: where now */
  get dockedAt(): Dock | undefined {
    return this.dockPlace;
  }

  /** Docked at the top: menus and the popup open under it, not over it */
  get dockedTop(): boolean {
    return this.dockPlace?.edge === "top";
  }

  /** Its rows of items; `more`: … pinned at the end of the last one (favourites without it) */
  show(rows: readonly (readonly Shown[])[], rect: Box, viewTop: number, more?: Extract<Shown, { action: Action }>): void {
    this.closeMenu();
    this.keepRoom(false);
    this.dockPlace = undefined;
    this.element.classList.remove("swb-docked");
    const doc = this.doc;
    const all = rows.length ? rows : [[]];
    const elements = all.map((items, i) => {
      const row = doc.createElement("div");
      row.className = "swb-row";
      row.append(...items.flatMap((item) => this.elementOf(item, false)));
      if (i === all.length - 1 && more) row.append(...(items.length ? [this.divider()] : []), this.pinned(more));
      return row;
    });
    this.element.replaceChildren(...elements);
    if (!this.element.isConnected) doc.body.append(this.element);
    this.element.classList.add("swb-visible");
    this.place(rect, viewTop);
  }

  /**
   * Docked: across SilverBullet's editor (else the window) at its bottom or
   * its top, each row a line of its own, one under another: its items pinned
   * left and right at the line's ends, out of what scrolls, the rest scrolled
   * sideways; `more`: … pinned at the last line's end; `room`: room kept for
   * it at the editor's edge, so it covers no text
   */
  dock(rows: readonly (readonly Shown[])[], at: Dock, more: Extract<Shown, { action: Action }> | undefined, room: boolean): void {
    this.closeMenu();
    // Rows that show nothing (separators alone) left out, a line kept for … where none is left
    const shown = rows.filter((row) => row.some((item) => !("separator" in item)));
    const all = shown.length ? shown : [[]];
    const lines = all.map((row, i) => this.dockLine(row, i === all.length - 1 ? more : undefined));
    this.shadeScroll = () => {
      for (const line of lines) line.shade();
    };
    this.element.replaceChildren(...lines.map((line) => line.element));
    this.element.classList.add("swb-docked");
    if (!this.element.isConnected) this.doc.body.append(this.element);
    this.element.classList.add("swb-visible");
    // Drawn anew (a press in the text, the caret moved, hidden and shown again): each line scrolled sideways as far as
    // the user left it, not back to its start (kept as it scrolls: a line hidden reads none)
    lines.forEach((line, i) => {
      const left = this.scrolls[i];
      if (left) line.items.scrollLeft = left;
      line.items.addEventListener("scroll", () => (this.scrolls[i] = line.items.scrollLeft), { passive: true });
    });
    this.placeDocked(at);
    this.keepRoom(room);
  }

  /** A row docked: a line, its items pinned left and right at its ends, the others scrolled sideways between them, fading out and shaded at an end it scrolls further to */
  private dockLine(row: readonly Shown[], more: Extract<Shown, { action: Action }> | undefined): { readonly element: HTMLElement; readonly items: HTMLElement; readonly shade: () => void } {
    const doc = this.doc;
    const left = row.filter((item) => pinOf(item) === "left");
    const right = row.filter((item) => pinOf(item) === "right");
    // Without them, a separator then at an end or twice left out
    const kept = row.filter((item) => !pinOf(item));
    const rest = kept.filter((item, i) => !("separator" in item) || (i > 0 && i < kept.length - 1 && !("separator" in kept[i - 1]!)));
    const items = doc.createElement("div");
    items.className = "swb-row swb-dock-items";
    items.append(...rest.flatMap((item) => this.elementOf(item, true)));
    const scroll = doc.createElement("div");
    scroll.className = "swb-dock-scroll";
    // Its items fade out at an end it scrolls further to, a shade over it (the style page's CSS, by swb-more-left / -right)
    const shadeOf = (side: string) => {
      const element = doc.createElement("span");
      element.className = `swb-dock-shade swb-dock-shade-${side}`;
      element.setAttribute("aria-hidden", "true");
      return element;
    };
    scroll.append(items, shadeOf("left"), shadeOf("right"));
    const shade = () => {
      const further = items.scrollWidth - items.clientWidth - items.scrollLeft;
      scroll.classList.toggle("swb-more-left", items.scrollLeft > 1);
      scroll.classList.toggle("swb-more-right", further > 1);
    };
    items.addEventListener("scroll", shade, { passive: true });
    const end = (side: Pin, elements: readonly HTMLElement[]) => {
      const group = doc.createElement("div");
      group.className = `swb-row swb-dock-pinned swb-dock-pinned-${side}`;
      group.append(...elements);
      return group;
    };
    const ofItems = (shown: readonly Shown[]) => shown.flatMap((item) => this.elementOf(item, true));
    const line = doc.createElement("div");
    line.className = "swb-dock-line";
    line.append(
      ...(left.length ? [end("left", ofItems(left))] : []),
      scroll,
      ...(right.length || more ? [end("right", [...ofItems(right), ...(more ? [this.pinned(more)] : [])])] : []),
    );
    return { element: line, items, shade };
  }

  /**
   * Room kept for it docked, or none: its height as `--swb-docked-top` or
   * `--swb-docked-bottom` on html, by which the style page's CSS pads
   * SilverBullet's editor, so it covers no text and the editor keeps its
   * cursor clear of it; off, it lies over the editor. Told to the other
   * plugins as well (Silverware Core's `page.setRoom`: `--sw-room-<edge>`), what they lay at that edge clear of it
   */
  private keepRoom(on: boolean): void {
    // (None kept: nothing to give back; the variables may be another toolbar's, started after this one)
    if (!on && !this.room) return;
    this.room = on;
    const style = this.doc.documentElement.style;
    for (const edge of ["top", "bottom"] as const) {
      const kept = on && this.dockPlace?.edge === edge;
      if (kept) style.setProperty(`--swb-docked-${edge}`, `${this.element.offsetHeight}px`);
      else style.removeProperty(`--swb-docked-${edge}`);
      page.setRoom(edge, kept ? this.element.offsetHeight : undefined);
    }
  }

  /** Docked, placed again (the keyboard came or went, the editor's box changed) */
  placeDocked(at: Dock): void {
    this.dockPlace = at;
    this.element.classList.toggle("swb-docked-top", at.edge === "top");
    this.element.style.left = `${at.left}px`;
    this.element.style.width = `${at.width}px`;
    if (at.edge === "top") {
      this.element.style.bottom = "auto";
      this.element.style.top = `${at.line}px`;
    } else {
      // Held by its bottom edge: placed by its top, its height and the line rounded apart left a line of the page showing under it
      this.element.style.top = "auto";
      this.element.style.bottom = `${Math.max(0, this.doc.defaultView!.innerHeight - at.line)}px`;
    }
    // (Its edge may have changed: the room with it)
    if (this.room) this.keepRoom(true);
    // (The window resized: what it scrolls to may be more or less)
    this.shadeScroll?.();
    if (this.menu) this.placeMenu();
  }

  /** … pinned at the end (favourites without it): an action's button, held there */
  private pinned(more: Extract<Shown, { action: Action }>): HTMLButtonElement {
    const button = this.item(more);
    button.classList.add("swb-more");
    return button;
  }

  /** An item's element (a kind's that fails to draw: none, logged), its label's width fixed where it has one; `docked`: for the toolbar docked at the bottom */
  private elementOf(shown: Shown, docked: boolean): HTMLElement[] {
    if ("separator" in shown) return [this.divider()];
    let element: HTMLElement;
    try {
      element = "action" in shown ? this.item(shown) : shown.item.kind.render(shown.item, this.itemHost(docked));
    } catch (e) {
      console.error(`Silverware Toolbar: a favourite of the kind ${"item" in shown ? shown.item.kind.type : ""} could not be shown:`, e);
      return [];
    }
    const width = "action" in shown ? shown.width : shown.item.width;
    if (width) {
      element.classList.add("swb-fixed");
      element.style.setProperty("--swb-width", `${width}ch`);
    }
    return [element];
  }

  /** What a kind of item draws its button with */
  private itemHost(docked: boolean): ItemHost {
    return {
      doc: this.doc,
      docked,
      state: (action) => this.handlers.state(action),
      activate: (action, anchor) => (action.choices ? this.toggleMenu(anchor, action) : this.handlers.run(action)),
      content: (action, labeled) => {
        const content = this.doc.createElement("span");
        content.className = "swb-content";
        const { icon, label } = this.look(action, this.handlers.state(action).enabled);
        content.innerHTML = icon + (labeled ? '<span class="swb-label"></span>' : "");
        if (labeled) content.querySelector(".swb-label")!.textContent = label;
        return content;
      },
      button: () => this.button(),
    };
  }

  /** An action's icon and label as shown: one offering choices the choice on for the selection (none: `mixed`, else its own) */
  private look(action: Action, enabled: boolean): { icon: string; label: string } {
    const on = action.choices && enabled ? action.choices.find((choice) => this.handlers.state(choice).active) : undefined;
    const label = action.choices ? (on?.label ?? (enabled ? (action.mixed ?? action.label) : action.label)) : action.label;
    return { icon: on?.icon ?? action.icon, label };
  }

  private divider(): HTMLElement {
    const divider = this.doc.createElement("span");
    divider.className = "swb-divider";
    return divider;
  }

  /**
   * An action's button: its icon, its label too when `labeled`; one offering
   * choices shows the choice on for the selection (none: `mixed`, else its own
   * icon and label) and a chevron, and opens their list
   */
  private item({ action, active, enabled, labeled, ownIcon, ownLabel }: Extract<Shown, { action: Action }>): HTMLButtonElement {
    const button = this.button();
    button.dataset.swbAction = action.id;
    button.disabled = !enabled;
    const look = this.look(action, enabled);
    // Its own label in place of the action's (one offering choices: the choice on still shown, its own label its name)
    const label = action.choices ? look.label : (ownLabel ?? look.label);
    button.innerHTML = (ownIcon ? this.handlers.ownIcon(ownIcon) : look.icon) + (labeled ? '<span class="swb-label"></span>' : "") + (action.choices ? ICONS.chevronDown : "");
    if (labeled) {
      button.classList.add("swb-labeled");
      button.querySelector(".swb-label")!.textContent = label;
    }
    if (action.choices) {
      button.classList.add("swb-choices");
      this.name(button, ownLabel ?? (label === action.label ? `${action.label}…` : `${action.label}: ${label}`));
      button.setAttribute("aria-haspopup", "menu");
      button.addEventListener("click", () => this.toggleMenu(button, action));
    } else {
      this.name(button, label);
      button.setAttribute("aria-pressed", String(active));
      button.addEventListener("click", () => this.handlers.run(action));
    }
    return button;
  }

  private button(): HTMLButtonElement {
    const button = this.doc.createElement("button");
    button.type = "button";
    button.className = "swb-button";
    return button;
  }

  private name(button: HTMLButtonElement, label: string): void {
    button.title = label;
    button.setAttribute("aria-label", label);
  }

  /** Where it is on screen (the popup goes under it) */
  rect(): Box {
    return this.element.getBoundingClientRect();
  }

  /** Placed again by the selection (the page scrolled) */
  place(rect: Box, viewTop: number): void {
    if (this.docked) return;
    this.at = { rect, viewTop };
    this.element.style.removeProperty("bottom");
    this.element.style.removeProperty("width");
    this.element.classList.remove("swb-docked-top");
    const win = this.doc.defaultView!;
    const size = { width: this.element.offsetWidth, height: this.element.offsetHeight };
    // Left of the selection, ending where it starts: what is read beside it stays in view
    const { left, top } = placeBy(rect, size, { width: win.innerWidth, height: win.innerHeight, top: viewTop }, false, true);
    this.element.style.left = `${left}px`;
    this.element.style.top = `${top}px`;
    if (this.menu) this.placeMenu();
  }

  /** Hidden; `keepRoom`: the room kept for it docked stays (the editor does not jump: a table's cell edited) */
  hide(keepRoom = false): void {
    this.closeMenu();
    if (!keepRoom) this.keepRoom(false);
    this.element.classList.remove("swb-visible");
    this.at = undefined;
    this.dockPlace = undefined;
  }

  /** Hidden, the room kept for it given back */
  dropRoom(): void {
    if (!this.shown) this.keepRoom(false);
  }

  remove(): void {
    this.hide();
    this.element.remove();
  }

  /** The list of an action's choices under its button (Turn into), each with its state now */
  private toggleMenu(button: HTMLButtonElement, action: Action): void {
    const open = this.menu?.action === action.id;
    this.closeMenu();
    if (open || !action.choices) return;
    // Docked (a phone): in the popup, whose search keeps the on-screen keyboard and hides the system's menu of the
    // selection (a list here taking the keyboard closed it; one without it is under that menu)
    if (this.docked) {
      this.handlers.choices(action);
      return;
    }
    const menu = this.doc.createElement("div");
    menu.className = "swb-floating swb-menu swb-visible";
    menu.setAttribute("role", "menu");
    menu.addEventListener("mousedown", (e) => e.preventDefault());
    for (const choice of action.choices) {
      const { active, enabled } = this.handlers.state(choice);
      const item = this.doc.createElement("button");
      item.type = "button";
      item.className = "swb-menu-item";
      item.setAttribute("role", "menuitemradio");
      item.setAttribute("aria-checked", String(active));
      item.dataset.swbAction = choice.id;
      item.disabled = !enabled;
      item.innerHTML = `<span class="swb-icon">${choice.icon}</span><span class="swb-label"></span><span class="swb-check">${active ? ICONS.check : ""}</span>`;
      item.querySelector(".swb-label")!.textContent = choice.label;
      item.addEventListener("click", () => {
        this.closeMenu();
        this.handlers.run(choice);
      });
      menu.append(item);
    }
    // On top of the stack, one of the menus open across plugins: Esc (the focus kept in the text, so from anywhere) and a
    // press beside it close it alone, the bar kept (its button closes it again)
    const overlay = overlays.open(menu, {
      kind: "menu",
      oneOpen: true,
      escapeAnywhere: true,
      keeps: [this.element],
      // (It never takes the focus: none to give back, a tap beside on a phone not focusing the text, which would raise
      // the on-screen keyboard)
      returnFocus: null,
      // (A finger's press beside as its tap ends: a finger scrolling the page leaves it open)
      besideOnRelease: "touch",
      closed: () => {
        if (this.menu?.overlay === overlay) this.closeMenu();
      },
    });
    this.menu = { element: menu, button, action: action.id, overlay };
    button.setAttribute("aria-expanded", "true");
    this.placeMenu();
  }

  private placeMenu(): void {
    if (!this.menu || (!this.at && !this.docked)) return;
    const { element: menu, button } = this.menu;
    const rect = button.getBoundingClientRect();
    const win = this.doc.defaultView!;
    const left = Math.max(8, Math.min(rect.left, win.innerWidth - menu.offsetWidth - 8));
    // Under the button, or over it where the window ends (docked at the bottom: always over it, the keyboard under it; at the top: always under it)
    const below = this.dockedTop || (!this.docked && rect.bottom + 4 + menu.offsetHeight <= win.innerHeight - 8);
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(below ? rect.bottom + 4 : rect.top - 4 - menu.offsetHeight)}px`;
  }

  closeMenu(): void {
    const menu = this.menu;
    if (!menu) return;
    this.menu = undefined;
    menu.button.removeAttribute("aria-expanded");
    menu.overlay.close();
  }
}

/** Where an item is pinned, docked (a separator: nowhere) */
function pinOf(shown: Shown): Pin | undefined {
  if ("separator" in shown) return undefined;
  return "action" in shown ? shown.pin : shown.item.pin;
}
