// The tableLabels module: a named table shows its name in a small tab at its
// top right corner (its toolbar's place, clear of the grips and the + at the
// left), so which table is which reads at a glance, in the page and on the
// sheet; before it, what the features say the table is (TableHost.tableBadges:
// a pivot's "Pivot of orders"; its data out of date, "Out of date" asking for
// attention: seen without the toolbar's Refresh), a table with no name shown so too. Not while the table is hovered,
// nor while its toolbar is seen over it, folded to its ⋯ or not, hovered or not (the hover ended as the page or the
// sheet's board scrolls under a still pointer, the bar staying): the toolbar's ⋯ menu has the name (the user's
// decision, 2026-12-08: the menu seen, no tab). The tab sits above the table's header, held or not, so
// it goes along with the header held (on the sheet, for a table on its first
// row, over the columns' letters: rather them than the header), or, where the
// view leaves no room there (a table at the page's top, a header held at the
// page's view's top), in the header's corner. It takes no presses.
import { el } from "../../../../../shared/elements.ts";
import type { AdapterFeature, TableBadge, TableHost, WidgetInfo } from "../../../core/feature.ts";
import type { Rect } from "../../../core/geometry.ts";
import { underWindow } from "../../../core/overwindow.ts";

// A tab's height, kept in step with the CSS (.swt-table-label): measured, a tab not shown yet has none
const TAB_HEIGHT = 18;

export class TableLabels implements AdapterFeature {
  // The tabs shown, by the widget of their table
  private readonly tabs = new Map<HTMLElement, HTMLElement>();
  // The table hovered: its toolbar shows instead
  private underPointer: HTMLElement | undefined;
  // The table the toolbar is seen over: its ⋯ menu has the name
  private barOver: HTMLElement | undefined;

  constructor(private readonly host: TableHost) {}

  stop(): void {
    for (const tab of this.tabs.values()) tab.remove();
    this.tabs.clear();
  }

  cellHovered(widget: HTMLElement): void {
    if (this.underPointer === widget) return;
    this.underPointer = widget;
    this.layoutChanged();
  }

  hoverEnded(): void {
    if (!this.underPointer) return;
    this.underPointer = undefined;
    this.layoutChanged();
  }

  /** The toolbar seen over another table, or none: the tab of the one it was over back, of the one it is over gone */
  toolbarPlaced(widget: HTMLElement | undefined): void {
    if (this.barOver === widget) return;
    this.barOver = widget;
    this.layoutChanged();
  }

  /** Each table in view that is named or said what it is gets its tab, placed by where its top is now; the others' go */
  layoutChanged(): void {
    const kept = new Set<HTMLElement>();
    for (const info of this.host.shownTables()) {
      const widget = this.host.widgetOf(info);
      // (Hovered, or its toolbar seen over it: the toolbar shows instead. Under what is over the window, a full screen
      // table or the sheet's board: out of sight)
      if (widget === this.underPointer || widget === this.barOver || !widget.isConnected || underWindow(widget)) continue;
      const name = this.host.tableName(info.model);
      const badges = this.host.tableBadges(info);
      if (!name && !badges.length) continue;
      if (this.place(widget, info, name, badges)) kept.add(widget);
    }
    for (const [widget, tab] of this.tabs) {
      if (kept.has(widget)) continue;
      tab.remove();
      this.tabs.delete(widget);
    }
  }

  /** The table's tab at its header's top right corner, if the header's top is in view: above it, else in its corner */
  private place(widget: HTMLElement, info: WidgetInfo, name: string | undefined, badges: readonly TableBadge[]): boolean {
    const box = info.table.getBoundingClientRect();
    const head = (info.table.tHead ?? info.table.rows[0])?.getBoundingClientRect();
    if (!head) return false;
    // (Where the header is held, its top; the table's sides as its box shows them: a table wider than its box scrolls
    // sideways in it, its right end out of view)
    const inner = this.host.innerBox(widget);
    const table = { left: Math.max(box.left, inner.left), right: Math.min(box.right, inner.right), top: head.top };
    const { view, room } = this.view(widget);
    const left = Math.max(table.left, view.left);
    const right = Math.min(table.right, view.right);
    if (table.top < view.top - 0.5 || table.top >= view.bottom || left >= right) return false;
    let tab = this.tabs.get(widget);
    if (!tab) {
      tab = this.host.floating("div", "swt-table-label", "swt-table-label");
      tab.setAttribute("aria-hidden", "true");
      this.tabs.set(widget, tab);
    }
    this.fill(tab, name, badges);
    tab.style.maxWidth = `${right - left}px`;
    const height = TAB_HEIGHT;
    const above = table.top - height >= room;
    tab.classList.toggle("swt-inside", !above);
    tab.toggleAttribute("data-swt-inside", !above);
    // Its width measured shown, at the window's left edge (further right, a box of no set width is as narrow as the room)
    tab.classList.add("swt-visible");
    tab.style.left = "0px";
    this.host.place(tab, right - tab.offsetWidth, above ? table.top - height : table.top);
    return true;
  }

  /** A tab's content: each badge, its icon before its text, then the name; made anew only as it changes (it is placed after every scroll) */
  private fill(tab: HTMLElement, name: string | undefined, badges: readonly TableBadge[]): void {
    const content = JSON.stringify([name, badges]);
    if (tab.dataset.content === content) return;
    tab.dataset.content = content;
    const doc = tab.ownerDocument;
    // (One badge of a text: two features saying a table is out of date say it once)
    const shown = badges.filter((badge, i) => badges.findIndex((b) => b.text === badge.text) === i);
    const parts = shown.map((badge) =>
      el(doc, "span", { class: badge.attention ? "swt-table-badge swt-attention" : "swt-table-badge", attrs: { "data-testid": "swt-table-badge", "data-swt-attention": badge.attention ? "" : undefined } }, badge.icon ? el(doc, "span", { class: "swt-table-badge-icon", html: badge.icon }) : null, badge.text),
    );
    tab.replaceChildren(...parts.flatMap((part, i) => (i ? [" · ", part] : [part])), ...(name ? [parts.length ? " · " : "", name] : []));
  }

  /**
   * What of the table's surroundings is in view (`view`): the box it scrolls
   * in (on the sheet, the board's grid), else the page's view; and how high a
   * tab may reach above it (`room`): the box's own top, its border too (the
   * sheet's room for the columns' letters)
   */
  private view(widget: HTMLElement): { view: Rect; room: number } {
    const box = this.host.scrollParentOf(widget);
    const page = this.host.viewBounds(widget);
    if (!box) return { view: page, room: page.top };
    const inner = this.host.innerBox(box);
    const view = { left: Math.max(inner.left, page.left), right: Math.min(inner.right, page.right), top: Math.max(inner.top, page.top), bottom: Math.min(inner.bottom, page.bottom) };
    return { view, room: Math.max(box.getBoundingClientRect().top, page.top) };
  }
}
