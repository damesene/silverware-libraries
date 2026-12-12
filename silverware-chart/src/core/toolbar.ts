// The toolbar of the chart hovered and its ⋯ menu, as Silverware Table's
// look them (floating elements in the page's body, its colors): the bar above
// the chart's top right corner (where SilverBullet's own controls of a block,
// left out by the style page's CSS, would be), the menu under it (Silverware
// Core's, in the chart's classes), a submenu in its place with a back arrow.
// What the menu holds is given as data (MenuView) by the core, which knows what
// each item does; this file only shows and runs them.

import { type Menu, type MenuContent, overlays, page, presses } from "silverware-core";
import { overWindowOf } from "../../../shared/overwindow.ts";
import type { MenuEntry, MenuLook } from "../../../shared/menu.tsx";
import { IterableWeakSet } from "./weakset.ts";

/** An item of a menu: an action, or a submenu opened in the menu's place */
export type MenuItem = {
  readonly label: string;
  // A line icon (an SVG)
  readonly icon?: string;
  // Marked as the one on (the chart's type)
  readonly checked?: boolean;
  // Shown, not offered: why, as its tooltip
  readonly disabled?: string;
  readonly run?: () => unknown;
  readonly open?: () => MenuView;
};

/** What a menu shows: a title and items (or items read as it opens) */
export type MenuView = {
  readonly title: string;
  readonly items?: readonly MenuItem[];
  // Its items read as it opens (the page's tables), in place of `items`
  readonly load?: () => Promise<readonly MenuItem[]>;
  // What it says where it has no items
  readonly empty?: string;
  // Items laid out as tiles, icons over labels (a gallery)
  readonly tiles?: boolean;
};

const MORE_ICON =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg>';
const BACK_ICON =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>';
const CLOSE_ICON =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>';
// Its menus in the chart's look (shared/menu.tsx, classes swc-…)
const LOOK: MenuLook = { base: "swc", closeIcon: CLOSE_ICON };

// The bar's gap above the chart, and how long it stays once the pointer has left the chart and the bar
const GAP = 4;
const LEAVE_MS = 300;
// How long the bar with the focus waits on its chart drawn anew in its place (its block written: SilverBullet draws it
// within a moment) before it takes the chart for gone
const REDRAW_WAIT_MS = 2000;

export class ChartToolbar {
  private readonly bar: HTMLElement;
  private readonly more: HTMLButtonElement;
  // Its menu while open (the core's)
  private menu: Menu | undefined;
  private box: HTMLElement | undefined;
  // Where its chart was as last placed: one drawn anew in its place is found there
  // (In the window's coordinates: a scroll between its last placing and the chart drawn anew misses it, the bar then
  // hidden as before)
  private shownAt: DOMRect | undefined;
  // Since when its chart is out of the page while ⋯ has the focus
  private waitingSince: number | undefined;
  // Whether the last input was a key (not a press; a modifier alone none: Silverware Core's last press): only then does ⋯
  // having the focus keep the bar (a press on ⋯ or the menu's entries leaves the focus there too, and the pointer's going
  // hides it as ever)
  private byKeys(): boolean {
    return presses.last(this.doc) === "keyboard";
  }
  private views: MenuView[] = [];
  // The items of the views read as they opened (held while they are open)
  private readonly loaded = new WeakMap<MenuView, readonly MenuItem[]>();
  private hiding: ReturnType<typeof setTimeout> | undefined;
  // The charts' boxes the pointer is followed over (held weakly: a box gone is let go with its chart)
  private readonly watched = new IterableWeakSet<HTMLElement>();
  private following = false;
  // Placed again every frame while shown: the chart moves without a scroll as the text above it is edited
  private tracking = false;
  // Its listeners on the page, ended by `stop`
  private readonly listening = new AbortController();

  constructor(
    private readonly doc: Document,
    // The menu of the chart in a box (made as it opens: the chart as it is then)
    private readonly menuOf: (box: HTMLElement) => MenuView | undefined,
  ) {
    this.bar = doc.createElement("div");
    this.bar.className = "swc-floating swc-bar";
    this.bar.dataset.testid = "swc-bar";
    const more = (this.more = doc.createElement("button"));
    more.type = "button";
    more.className = "swc-bar-more";
    more.title = "Chart menu";
    more.setAttribute("aria-label", "Chart menu");
    more.innerHTML = MORE_ICON;
    more.addEventListener("click", (e) => {
      e.preventDefault();
      if (this.menu?.isOpen) this.close();
      else this.open();
    });
    this.bar.append(more);
    // ⋯ pressed by the keys (Enter, Space, with Shift too): kept from SilverBullet, which takes them at the document for
    // its editor (the focus moved there before the button's click, the menu never opened); its shortcuts (with Ctrl,
    // Alt or Cmd) go on to it
    this.bar.addEventListener("keydown", (e) => {
      if ((e.key === "Enter" || e.key === " ") && !e.ctrlKey && !e.metaKey && !e.altKey) e.stopPropagation();
    });
    this.hovered(this.bar);
    // (Kept while ⋯ has the focus: its going, where the pointer is not over it, hides it)
    this.bar.addEventListener("focusout", (e) => {
      if (!this.bar.contains(e.relatedTarget as Node | null) && !this.bar.matches(":hover")) this.leaveSoon();
    });
    const { signal } = this.listening;
    // (The page scrolled: the bar and the menu go with the chart)
    const stopScroll = page.onScroll(doc, () => this.place());
    signal.addEventListener("abort", stopScroll);
  }

  /** The bar or the menu: the pointer over it keeps the toolbar, a press on it is not a press in the page */
  private hovered(element: HTMLElement): void {
    element.addEventListener("mouseenter", () => {
      clearTimeout(this.hiding);
      this.hiding = undefined;
    });
    element.addEventListener("mouseleave", () => this.leaveSoon());
    // (SilverBullet would move its cursor)
    element.addEventListener("mousedown", (e) => e.stopPropagation());
  }

  /** Gone from the page: its listeners ended, its elements out (the controller started anew) */
  stop(): void {
    this.listening.abort();
    clearTimeout(this.hiding);
    // (Not shown: its frames' placing ends)
    this.bar.classList.remove("swc-visible");
    this.menu?.close();
    this.bar.remove();
  }

  /** A chart's box: its toolbar shown while the pointer is over it or the band above it, where the toolbar is */
  watch(box: HTMLElement): void {
    this.watched.add(box);
    if (this.following) return;
    this.following = true;
    let queued = false;
    let x = 0;
    let y = 0;
    // (Once a frame: the boxes are measured, so not on every move)
    this.doc.addEventListener(
      "mousemove",
      (e) => {
        x = e.clientX;
        y = e.clientY;
        if (queued) return;
        queued = true;
        this.doc.defaultView?.requestAnimationFrame(() => {
          queued = false;
          this.pointerAt(x, y);
        });
      },
      { passive: true, signal: this.listening.signal },
    );
  }

  /** The pointer moved: the chart under it (or under the band above it) shows its toolbar, else the toolbar goes */
  private pointerAt(x: number, y: number): void {
    const band = (this.bar.offsetHeight || 26) + 2 * GAP;
    // What another plugin shows over the window there (a table in full screen, a database's peek): a chart under it
    // shows no toolbar (shared/overwindow.ts)
    const covering = overWindowOf(this.doc.elementFromPoint?.(x, y) ?? null);
    let over: HTMLElement | undefined;
    for (const box of this.watched) {
      if (!box.isConnected || (covering && !covering.contains(box))) {
        // Kept while it may come back (CodeMirror puts a widget's element back), measured only while in the page
        continue;
      }
      const rect = box.getBoundingClientRect();
      if (x >= rect.left && x <= rect.right && y >= rect.top - band && y <= rect.bottom) {
        over = box;
        break;
      }
    }
    if (over) this.show(over);
    else if (this.box && !this.hiding) this.leaveSoon();
  }

  private show(box: HTMLElement): void {
    clearTimeout(this.hiding);
    this.hiding = undefined;
    if (this.box !== box) this.close();
    this.box = box;
    // (A wait on a chart drawn anew ended by a hide from outside left its start: a new wait starts anew)
    this.waitingSince = undefined;
    if (!this.bar.isConnected) this.doc.body.append(this.bar);
    this.bar.classList.add("swc-visible");
    this.place();
    this.track();
  }

  private leaveSoon(): void {
    clearTimeout(this.hiding);
    this.hiding = setTimeout(() => {
      this.hiding = undefined;
      // Kept while its menu is open (the pointer goes there through what lies between), and while ⋯ has the focus
      if (this.menu?.isOpen || this.focused()) return;
      this.bar.classList.remove("swc-visible");
      this.box = undefined;
    }, LEAVE_MS);
  }

  /** Placed once a frame while shown (one measure of the chart), so it stays on it as the page above it changes */
  private track(): void {
    if (this.tracking) return;
    this.tracking = true;
    const frame = () => {
      if (!this.bar.classList.contains("swc-visible")) {
        this.tracking = false;
        return;
      }
      // Its chart drawn anew (its block written): no toolbar until the pointer moves over the new one; but where the
      // bar has the focus (its menu used from the keyboard, the focus back on ⋯ as it closed), it waits on the chart
      // drawn in its place and goes on over it, so the focus is not lost with the bar hidden
      if (!this.box?.isConnected) {
        const drawnAnew = this.focused() && this.shownAt ? this.drawnAt(this.shownAt) : undefined;
        const now = performance.now();
        this.waitingSince ??= now;
        if (drawnAnew) this.box = drawnAnew;
        else if (!this.focused() || now - this.waitingSince > REDRAW_WAIT_MS) {
          this.waitingSince = undefined;
          this.tracking = false;
          this.hide();
          return;
        } else {
          this.doc.defaultView?.requestAnimationFrame(frame);
          return;
        }
      }
      this.waitingSince = undefined;
      this.place();
      this.doc.defaultView?.requestAnimationFrame(frame);
    };
    this.doc.defaultView?.requestAnimationFrame(frame);
  }

  /**
   * The focus given back to ⋯ over a chart where it is at nothing: a dialog opened from its menu closed, the bar hidden
   * meanwhile (the pointer went over the dialog), so its own giving back found ⋯ hidden. Over the chart, or the one
   * drawn anew in its place. Only where it was closed from the keys: closed by a press, the focus is the press's
   */
  focusBack(box: HTMLElement): void {
    if (!this.byKeys()) return;
    const active = this.doc.activeElement;
    if (active && active !== this.doc.body) return;
    const at = box.isConnected ? box : this.shownAt && this.drawnAt(this.shownAt);
    if (!at) return;
    this.show(at);
    this.more.focus({ preventScroll: true });
  }

  /** Whether the focus is in the bar (on ⋯), put there from the keys */
  private focused(): boolean {
    const active = this.doc.activeElement;
    return this.byKeys() && !!active && this.bar.contains(active) && this.bar.classList.contains("swc-visible");
  }

  /** The chart in the page where one was (`at`, its box as last placed): one drawn anew in its place */
  private drawnAt(at: DOMRect): HTMLElement | undefined {
    for (const box of this.watched) {
      if (!box.isConnected) continue;
      const rect = box.getBoundingClientRect();
      if (rect.left < at.right && rect.right > at.left && Math.abs(rect.top - at.top) < Math.max(at.height, 1) / 2) return box;
    }
    return undefined;
  }

  /** The bar above the chart's top right corner (inside the chart where there is no room above), the menu under it, their right edges at one (the core's placing) */
  private place(): void {
    const box = this.box;
    // (Out of the page, its chart drawn anew: measured as nothing, the bar would go to the window's corner)
    if (!box?.isConnected) return;
    const rect = box.getBoundingClientRect();
    this.shownAt = rect;
    const height = this.bar.offsetHeight || 26;
    const top = rect.top - height - GAP >= 0 ? rect.top - height - GAP : rect.top + GAP;
    const right = rect.right;
    const width = this.doc.documentElement.clientWidth;
    this.bar.style.left = "auto";
    this.bar.style.right = `${Math.max(0, width - right)}px`;
    this.bar.style.top = `${top}px`;
    this.menu?.place();
  }

  private open(): void {
    // (Its chart drawn anew a moment ago, before a frame placed the bar over the new one: that one)
    if (this.box && !this.box.isConnected && this.shownAt) this.box = this.drawnAt(this.shownAt) ?? this.box;
    const view = this.box && this.menuOf(this.box);
    if (!view) return;
    this.views = [view];
    // (Its classes the chart's, as before the core drew it: a theme may select them)
    const menu = overlays.menu(this.doc, {
      ...this.content(),
      look: LOOK,
      at: this.bar,
      classes: "swc-floating swc-menu swc-visible",
      closesOnRun: false,
      closed: () => {
        if (this.menu === menu) this.menu = undefined;
        this.views = [];
      },
    });
    this.menu = menu;
    this.hovered(menu.element);
  }

  /** The menu closed (its chart's bar stays while the pointer is there) */
  close(): void {
    this.menu?.close();
  }

  /** Every chart's toolbar gone (the page changed) */
  hide(): void {
    this.close();
    this.bar.classList.remove("swc-visible");
    this.box = undefined;
  }

  /** The menu shown anew at its view now (a submenu opened, or back, or its items read) */
  private render(): void {
    if (this.menu?.isOpen && this.views.length) this.menu.show(this.content());
  }

  /** What the menu shows at its view now: its items run, a submenu opened in its place */
  private content(): MenuContent {
    const view = this.views.at(-1)!;
    const run = (item: MenuItem) => () => {
      if (item.open) {
        this.views.push(item.open());
        this.render();
        return;
      }
      this.close();
      void item.run?.();
    };
    const items = view.items ?? [];
    // Read as the view opens (the page's tables): a line meanwhile, the items once read
    const loading = view.load && !this.loaded.has(view);
    if (loading) {
      void view.load!().then((read) => {
        this.loaded.set(view, read);
        if (this.views.at(-1) === view) this.render();
      });
    }
    const shown = this.loaded.get(view) ?? items;
    const line = (text: string): MenuEntry => ({ kind: "text", text, class: "swc-menu-line" });
    const entries: MenuEntry[] = loading
      ? [line("Reading the page…")]
      : !shown.length && view.empty
        ? [line(view.empty)]
        : view.tiles
          ? [{ kind: "tiles", options: shown.map((item) => ({ label: item.label, icon: item.icon ?? "", ...(item.checked !== undefined ? { checked: item.checked } : {}), ...(item.disabled ? { disabled: item.disabled } : {}), run: run(item) })) }]
          : shown.map((item) => ({
              kind: "item",
              label: item.label,
              ...(item.icon ? { icon: item.icon } : {}),
              ...(item.checked !== undefined ? { checked: item.checked } : {}),
              ...(item.disabled ? { disabled: item.disabled } : {}),
              ...(item.open ? { submenu: true } : {}),
              run: run(item),
            }));
    const back = this.views.length > 1 ? { icon: BACK_ICON, run: () => (this.views.pop(), this.render()) } : undefined;
    return { title: view.title, entries, ...(back ? { back } : {}) };
  }
}
