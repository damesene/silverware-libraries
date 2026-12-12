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
// Drawn by Preact: its rows (a signal of what its owner shows or docks), its shades as a line scrolls (a signal its rows
// read); measured and placed as they are drawn, before the browser paints (a layout effect: no frame unplaced); its
// items kept across drawings where they are the same action at the same place. Its outer element is drawn once, its
// being shown, docked and placed set on it by the bar (as Silverware Core's overlays' outer elements are).
import { signal } from "@preact/signals";
import { Component, type ComponentChildren, render } from "preact";
import { useLayoutEffect } from "preact/hooks";
import { escapeMarkup } from "../../../shared/icons.tsx";
import { type Overlay, overlays, page, surfaces } from "silverware-core";
import { ICONS } from "../icons.ts";
import type { Action } from "./action.ts";
import type { Pin } from "./favorites.ts";
import { fixedOf, type ItemHost, type ShownItem } from "./items.ts";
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

type ShownAction = Extract<Shown, { action: Action }>;

export type BarHandlers = {
  readonly run: (action: Action) => void;
  // A choice's state now (for the list a button opens)
  readonly state: (action: Action) => { readonly active: boolean; readonly enabled: boolean };
  // Docked (a phone): an action's choices in the popup instead of a list under its button; again: the popup closed
  readonly choices: (action: Action) => void;
  // An item's own icon as markup (an emoji, `lucide:house`: Silverware Icons draws it)
  readonly ownIcon: (value: string) => string;
};

// What the bar draws: its rows, … pinned at the end, docked or not
type Drawn = { readonly rows: readonly (readonly Shown[])[]; readonly more: ShownAction | undefined; readonly docked: boolean };

// A docked line's shades: where it scrolls further
type Shade = { readonly left: boolean; readonly right: boolean };

/** The bar's rows, drawn by it again as its owner gives others or a line's shades change; placed once drawn */
function BarRows({ bar }: { readonly bar: Bar }) {
  const drawn = bar.drawn.value;
  useLayoutEffect(() => bar.drawnNow(), [drawn]);
  return <>{bar.rows(drawn)}</>;
}

/** A plain element drawn once by Preact, outside any tree (its classes and place set by its owner) */
function plainElement(doc: Document, element: ComponentChildren): HTMLElement {
  const holder = doc.createDocumentFragment();
  render(element, holder);
  return holder.firstElementChild as HTMLElement;
}

export class Bar {
  readonly element: HTMLElement;
  // The list of a button's choices, open under it (laid in Silverware Core's overlays' stack)
  private menu: { readonly element: HTMLElement; readonly button: HTMLElement; readonly action: string; readonly overlay: Overlay; readonly unmount: () => void } | undefined;
  private at: { rect: Box; viewTop: number } | undefined;
  // Docked: where (at the bottom, the line it stands on: the keyboard's top, or SilverBullet's bar's)
  private dockPlace: Dock | undefined;
  // Docked: room kept for it at the editor's edge (`keepRoom`)
  private room = false;
  // Docked: how far each line is scrolled sideways, by its index, as the user left it
  private scrolls: number[] = [];
  // What it draws (read by its rows), what is done once it is drawn (placed by the selection, or docked), and docked,
  // each line's shades and the element scrolling its items
  readonly drawn = signal<Drawn>({ rows: [], more: undefined, docked: false });
  private placing: (() => void) | undefined;
  private readonly shades = signal<readonly Shade[]>([]);
  private lines: (HTMLElement | null)[] = [];

  constructor(
    private readonly doc: Document,
    private readonly handlers: BarHandlers,
  ) {
    // A press here keeps the editor's selection and focus
    this.element = plainElement(doc, <div class="swb-floating swb-bar" data-testid="swb-bar" role="toolbar" aria-label="Format the selection" onMouseDown={(e) => e.preventDefault()} />);
    // (Acting on an editor of another plugin's: the focus here is not that editor left, shared/editor.ts)
    surfaces.markCompanion(this.element);
    // (Its rows' root, drawn once: they draw themselves again)
    render(<BarRows bar={this} />, this.element);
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
  show(rows: readonly (readonly Shown[])[], rect: Box, viewTop: number, more?: ShownAction): void {
    this.closeMenu();
    this.keepRoom(false);
    this.dockPlace = undefined;
    this.element.classList.remove("swb-docked");
    if (!this.element.isConnected) this.doc.body.append(this.element);
    this.element.classList.add("swb-visible");
    this.placing = () => this.place(rect, viewTop);
    this.drawn.value = { rows, more, docked: false };
  }

  /**
   * Docked: across SilverBullet's editor (else the window) at its bottom or
   * its top, each row a line of its own, one under another: its items pinned
   * left and right at the line's ends, out of what scrolls, the rest scrolled
   * sideways; `more`: … pinned at the last line's end; `room`: room kept for
   * it at the editor's edge, so it covers no text
   */
  dock(rows: readonly (readonly Shown[])[], at: Dock, more: ShownAction | undefined, room: boolean): void {
    this.closeMenu();
    const before = [...this.lines];
    // (Docked from now on, as what asks whether it is learns: placed there once its lines are drawn)
    this.dockPlace = at;
    this.element.classList.add("swb-docked");
    if (!this.element.isConnected) this.doc.body.append(this.element);
    this.element.classList.add("swb-visible");
    this.placing = () => {
      // A line drawn anew scrolled sideways as far as the user left it, not back to its start; one kept is left as it
      // is, its scroll its own (one set a moment before its scroll event is told would be put back to where it was)
      this.lines.forEach((items, i) => {
        const left = this.scrolls[i];
        if (items && items !== before[i] && left && items.scrollLeft !== left) items.scrollLeft = left;
      });
      this.placeDocked(at);
      this.keepRoom(room);
    };
    this.drawn.value = { rows, more, docked: true };
  }

  /** Its rows drawn (a layout effect: before the browser paints): placed as its owner asked, where it is still shown */
  drawnNow(): void {
    const placing = this.placing;
    this.placing = undefined;
    if (placing && this.shown) placing();
  }

  /** What the bar shows, as its owner gave it (`drawn`) and its lines are scrolled (read by its rows: drawn again as the shades change) */
  rows(drawn: Drawn): ComponentChildren {
    return drawn.docked ? this.dockedRows(drawn) : this.floatingRows(drawn);
  }

  /** By the selection: its rows, … pinned at the end of the last */
  private floatingRows({ rows, more }: Drawn): ComponentChildren {
    const all = rows.length ? rows : [[]];
    return all.map((items, i) => (
      <div key={i} class="swb-row" data-testid="swb-row">
        {this.itemsOf(items, false)}
        {i === all.length - 1 && more ? [...(items.length ? [<span key="more-divider" class="swb-divider" data-testid="swb-divider" />] : []), this.button(more, "more", true)] : null}
      </div>
    ));
  }

  /** Docked: its rows that show something (separators alone left out), a line kept for … where none is left */
  private dockedRows({ rows, more }: Drawn): ComponentChildren {
    const shown = rows.filter((row) => row.some((item) => !("separator" in item)));
    const all = shown.length ? shown : [[]];
    this.lines.length = all.length;
    return all.map((row, i) => this.dockLine(row, i, i === all.length - 1 ? more : undefined));
  }

  /** A row docked: a line, its items pinned left and right at its ends, the others scrolled sideways between them, fading out and shaded at an end it scrolls further to */
  private dockLine(row: readonly Shown[], i: number, more: ShownAction | undefined): ComponentChildren {
    const left = row.filter((item) => pinOf(item) === "left");
    const right = row.filter((item) => pinOf(item) === "right");
    // Without them, a separator then at an end or twice left out
    const kept = row.filter((item) => !pinOf(item));
    const rest = kept.filter((item, k) => !("separator" in item) || (k > 0 && k < kept.length - 1 && !("separator" in kept[k - 1]!)));
    const shade = this.shades.value[i];
    const end = (side: Pin, children: ComponentChildren) => <div class={`swb-row swb-dock-pinned swb-dock-pinned-${side}`} data-testid={`swb-dock-pinned-${side}`}>{children}</div>;
    return (
      <div key={i} class="swb-dock-line" data-testid="swb-dock-line">
        {left.length ? end("left", this.itemsOf(left, true)) : null}
        {/* Its items fade out at an end it scrolls further to, a shade over it (the style page's CSS, by swb-more-left / -right) */}
        <div class={`swb-dock-scroll${shade?.left ? " swb-more-left" : ""}${shade?.right ? " swb-more-right" : ""}`} data-testid="swb-dock-scroll">
          <div
            ref={(element) => {
              // (A line taken away is told after the lines were counted anew: none written past them)
              if (i < this.lines.length || element) this.lines[i] = element;
            }}
            class="swb-row swb-dock-items" data-testid="swb-dock-items"
            onScroll={(e) => {
              // (Kept as it scrolls: a line hidden reads none)
              this.scrolls[i] = e.currentTarget.scrollLeft;
              this.shade();
            }}
          >
            {this.itemsOf(rest, true)}
          </div>
          <span class="swb-dock-shade swb-dock-shade-left" data-testid="swb-dock-shade-left" aria-hidden="true" />
          <span class="swb-dock-shade swb-dock-shade-right" data-testid="swb-dock-shade-right" aria-hidden="true" />
        </div>
        {right.length || more ? end("right", [...this.itemsOf(right, true), ...(more ? [this.button(more, "more", true)] : [])]) : null}
      </div>
    );
  }

  /** Docked: each line's shades as it is scrolled now, drawn where they changed */
  private shade(): void {
    if (!this.drawn.peek().docked) return;
    const shades = this.lines.map((items) => {
      if (!items) return { left: false, right: false };
      const further = items.scrollWidth - items.clientWidth - items.scrollLeft;
      return { left: items.scrollLeft > 1, right: further > 1 };
    });
    const was = this.shades.peek();
    if (shades.length === was.length && shades.every((one, i) => one.left === was[i]!.left && one.right === was[i]!.right)) return;
    this.shades.value = shades;
  }

  /** Items as the bar draws them, each kept across drawings by its place and what it is */
  private itemsOf(items: readonly Shown[], docked: boolean): ComponentChildren[] {
    return items.map((shown, i) => {
      if ("separator" in shown) return <span key={`${i}:separator`} class="swb-divider" data-testid="swb-divider" />;
      if ("action" in shown) return this.button(shown, `${i}:${shown.action.id}`);
      const type = shown.item.kind.type;
      let drawn: ComponentChildren;
      try {
        drawn = shown.item.kind.render(shown.item, this.itemHost(docked));
      } catch (e) {
        failed(type, e);
        return null;
      }
      // (What fails as its component draws: caught there)
      return (
        <Caught key={`${i}:${type}`} type={type}>
          {drawn}
        </Caught>
      );
    });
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
    this.shade();
    if (this.menu) this.placeMenu();
  }

  /** What a kind of item draws its button with */
  private itemHost(docked: boolean): ItemHost {
    return {
      docked,
      state: (action) => this.handlers.state(action),
      activate: (action, anchor) => (action.choices ? this.toggleMenu(anchor, action) : this.handlers.run(action)),
      content: (action, labeled, className, testId) => {
        const { icon, label } = this.look(action, this.handlers.state(action).enabled);
        return <span class={`swb-content${className ? ` ${className}` : ""}`} data-testid={testId} dangerouslySetInnerHTML={{ __html: icon + (labeled ? `<span class="swb-label" data-testid="swb-label">${escapeMarkup(label)}</span>` : "") }} />;
      },
    };
  }

  /** An action's icon and label as shown: one offering choices the choice on for the selection (none: `mixed`, else its own) */
  private look(action: Action, enabled: boolean): { icon: string; label: string } {
    const on = action.choices && enabled ? action.choices.find((choice) => this.handlers.state(choice).active) : undefined;
    const label = action.choices ? (on?.label ?? (enabled ? (action.mixed ?? action.label) : action.label)) : action.label;
    return { icon: on?.icon ?? action.icon, label };
  }

  /**
   * An action's button: its icon, its label too when `labeled`; one offering
   * choices shows the choice on for the selection (none: `mixed`, else its own
   * icon and label) and a chevron, and opens their list; `more`: … pinned at the end (favourites without it)
   */
  private button({ action, active, enabled, labeled, ownIcon, ownLabel, width }: ShownAction, key: string, more = false): ComponentChildren {
    const look = this.look(action, enabled);
    // Its own label in place of the action's (one offering choices: the choice on still shown, its own label its name)
    const label = action.choices ? look.label : (ownLabel ?? look.label);
    const name = action.choices ? (ownLabel ?? (label === action.label ? `${action.label}…` : `${action.label}: ${label}`)) : label;
    // (… pinned at the end keeps its own size, as before: an item's width is a label's)
    const fixed = fixedOf(more ? undefined : width);
    const html = (ownIcon ? this.handlers.ownIcon(ownIcon) : look.icon) + (labeled ? `<span class="swb-label" data-testid="swb-label">${escapeMarkup(label)}</span>` : "") + (action.choices ? ICONS.chevronDown : "");
    const classes = ["swb-button", labeled ? "swb-labeled" : "", action.choices ? "swb-choices" : "", more ? "swb-more" : "", fixed.class].filter(Boolean).join(" ");
    return (
      <button
        key={key}
        type="button"
        class={classes}
        data-testid="swb-button"
        style={fixed.style}
        data-swb-action={action.id}
        disabled={!enabled}
        title={name}
        aria-label={name}
        aria-pressed={action.choices ? undefined : active ? "true" : "false"}
        aria-haspopup={action.choices ? "menu" : undefined}
        dangerouslySetInnerHTML={{ __html: html }}
        onClick={(e) => (action.choices ? this.toggleMenu(e.currentTarget, action) : this.handlers.run(action))}
      />
    );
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
    this.placing = undefined;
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
    // (Its items unmounted: their timers and listeners ended with them)
    render(null, this.element);
    this.element.remove();
  }

  /** The list of an action's choices under its button (Turn into), each with its state now */
  private toggleMenu(button: HTMLElement, action: Action): void {
    const open = this.menu?.action === action.id;
    this.closeMenu();
    if (open || !action.choices) return;
    // Docked (a phone): in the popup, whose search keeps the on-screen keyboard and hides the system's menu of the
    // selection (a list here taking the keyboard closed it; one without it is under that menu)
    if (this.docked) {
      this.handlers.choices(action);
      return;
    }
    const holder = this.doc.createDocumentFragment();
    render(
      <div class="swb-floating swb-menu swb-visible" data-testid="swb-menu" role="menu" onMouseDown={(e) => e.preventDefault()}>
        {action.choices.map((choice) => {
          const { active, enabled } = this.handlers.state(choice);
          return (
            <button
              key={choice.id}
              type="button"
              class="swb-menu-item" data-testid="swb-menu-item"
              role="menuitemradio"
              aria-checked={active ? "true" : "false"}
              data-swb-action={choice.id}
              disabled={!enabled}
              dangerouslySetInnerHTML={{ __html: `<span class="swb-icon" data-testid="swb-icon">${choice.icon}</span><span class="swb-label" data-testid="swb-label">${escapeMarkup(choice.label)}</span><span class="swb-check">${active ? ICONS.check : ""}</span>` }}
              onClick={() => {
                this.closeMenu();
                this.handlers.run(choice);
              }}
            />
          );
        })}
      </div>,
      holder,
    );
    const menu = holder.firstElementChild as HTMLElement;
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
    this.menu = {
      element: menu,
      button,
      action: action.id,
      overlay,
      unmount: () => {
        render(null, holder);
        menu.remove();
      },
    };
    // (The anchor pressed marked open, as the item it is draws no such state: a kind's too)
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
    menu.overlay.close();
    menu.unmount();
    menu.button.removeAttribute("aria-expanded");
  }
}

/** A kind's item that fails to draw: none, logged (the others drawn) */
class Caught extends Component<{ readonly type: string; readonly children: ComponentChildren }, { failed?: boolean }> {
  override componentDidCatch(e: unknown): void {
    failed(this.props.type, e);
    this.setState({ failed: true });
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

function failed(type: string, e: unknown): void {
  console.error(`Silverware Toolbar: a favourite of the kind ${type} could not be shown:`, e);
}

/** Where an item is pinned, docked (a separator: nowhere) */
function pinOf(shown: Shown): Pin | undefined {
  if ("separator" in shown) return undefined;
  return "action" in shown ? shown.pin : shown.item.pin;
}
