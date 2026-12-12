// The blocks shown and the return of their elements: SilverBullet's widget cache gives back an element it rendered for
// the same text, and CodeMirror takes a block out of view out of the page and puts the same element back as it is
// drawn again (silverware-database/CLAUDE.md, *Gotchas*). The subtlest workaround of the binding, kept apart from the
// rest of it: which places are let go while out, which come back and are drawn anew, and the page watched only while
// one may come back. The binding (index.ts) draws a place (`draw`) and lets it go (`DatabasePlace.destroy`).
import type { DatabasePlace } from "../../core/place.ts";
import { PlaceUi } from "../../core/placeui.ts";

/**
 * A block shown: `body` the text SilverBullet rendered its element for (never changed: SilverBullet may bring the
 * element back for that text, its own cache of widgets, verified 2026-11-07), `current` the block's text as this element
 * last wrote it, `wrote` set once it wrote and then went out of the page (an element that comes back after that is drawn
 * anew from `body`, else it would write from a text the block no longer has), `ui` what its place has open and not
 * written (core/placeui.ts: the place drawn for the text it wrote takes it over; anew with a place made anew otherwise),
 * `away` set while its place was let go with its element out of the page (`tidy`, Space Lua loaded again): its place
 * made anew as soon as the element is back (`backInPage`), the still copy it left shown until then
 */
export type Shown = { readonly page: string; readonly body: string; current: string; place: DatabasePlace | undefined; outSince: number | undefined; wrote?: { out: boolean }; away?: boolean; ui: PlaceUi };

// How long a place whose element went out of the page is kept: CodeMirror draws only the blocks in and near the view,
// SilverBullet keeping the element of a block out of it (its widget cache) and putting it back as the block is drawn
// again. Its place let go after that (its data and listeners), its still copy left in the element; the element held
// weakly after ten times that (`forgotten`): SilverBullet's cache may still give it back (it lasts while the page is
// open and unedited), else nothing here keeps it: a page scrolled long would hold every place it ever drew
const KEPT_OUT_MS = 60_000;

/** The blocks shown, by their element, and the watching of the page for those that may come back */
export class ShownPlaces {
  /** Every block shown whose element is held (in the page, or out of it less than ten times KEPT_OUT_MS) */
  readonly all = new Map<HTMLElement, Shown>();
  // The elements out of the page ten times KEPT_OUT_MS: drawn anew where SilverBullet puts one back, let go with its
  // cache (anew as another page is opened: SilverBullet's cache of widgets is emptied then, its elements of before never back)
  private forgotten = new WeakMap<HTMLElement, Shown>();
  private anyForgotten = false;
  // The page's elements watched only while an element that wrote, or one whose place was let go, may come back (`backInPage`)
  private readonly observer = new MutationObserver((records) => this.pageChanged(records));
  private observing = false;

  constructor(
    /** A place made and drawn for a block shown, in its element */
    private readonly draw: (element: HTMLElement, shown: Shown) => void,
    /** The class of a place's element, found among the elements a change of the page put in it */
    private readonly placeClass: string,
  ) {}

  /** The page's elements watched (`backInPage`), where they are not already */
  watch(): void {
    if (this.observing) return;
    this.observer.observe(document.body, { childList: true, subtree: true });
    this.observing = true;
  }

  /** The page's watching stopped (Silverware Database starting again, or its module evaluated anew) */
  unwatch(): void {
    this.observer.disconnect();
    this.observing = false;
  }

  /** The page watched where one may come back (Silverware Database started again) */
  watchWhereWaiting(): void {
    if (this.anyForgotten || this.anyWaits()) this.watch();
  }

  /** The page's changes not yet told taken (an element forgotten given back meanwhile is among those shown then) */
  takePending(): void {
    if (this.observing) this.takenBack(this.observer.takeRecords());
  }

  private pageChanged(records: readonly MutationRecord[]): void {
    // (While only places let go wait, the elements looked at only as a place is put in the page: some never come
    // (SilverBullet renders each block twice, one element never put in the page; a page opened again renders new ones),
    // and the page changes as it is typed in)
    const added = this.takenBack(records);
    if (added.length || this.wroteWaits()) this.backInPage();
  }

  /** The places a change of the page put in it, those forgotten taken back among those shown (waited for again) */
  private takenBack(records: readonly MutationRecord[]): HTMLElement[] {
    const added = this.placesAdded(records);
    for (const element of added) {
      const shown = this.forgotten.get(element);
      if (!shown) continue;
      this.forgotten.delete(element);
      Object.assign(shown, { away: true, outSince: undefined });
      this.all.set(element, shown);
    }
    return added;
  }

  /**
   * Another page opened (SilverBullet tells `editor:pageLoaded` only for another page): it empties its cache of widgets
   * then (client/content_manager.ts, `clearPrewarm`), so the elements of the other pages out of the page never come back
   * (opened again, their blocks are rendered anew): let go, those forgotten too. The page opened's own (its blocks below
   * the view, rendered with it) are kept; the observer off where none waits
   */
  pageOpened(name: string): void {
    // (No name: the page could not be told, nothing let go on a guess)
    if (!name) return;
    for (const [element, shown] of this.all) {
      if (shown.page === name || element.isConnected) continue;
      shown.place?.destroy();
      this.all.delete(element);
    }
    this.forgotten = new WeakMap();
    this.anyForgotten = false;
    if (this.observing && !this.anyWaits()) this.unwatch();
  }

  /** Whether an element shown may come back: one that wrote, or one whose place was let go */
  private anyWaits(): boolean {
    for (const shown of this.all.values()) if (shown.wrote || shown.away) return true;
    return false;
  }

  /** The places a change of the page put in it (their element, or what holds one: SilverBullet's wrapper of a widget) */
  private placesAdded(records: readonly MutationRecord[]): HTMLElement[] {
    const added: HTMLElement[] = [];
    for (const record of records)
      for (const node of record.addedNodes) {
        if (!(node instanceof HTMLElement)) continue;
        if (node.classList.contains(this.placeClass)) added.push(node);
        else if (node.firstElementChild) added.push(...node.querySelectorAll<HTMLElement>(`.${this.placeClass}`));
      }
    return added;
  }

  /** Whether an element that wrote its block may come back (looked at on every change of the page) */
  private wroteWaits(): boolean {
    for (const shown of this.all.values()) if (shown.wrote) return true;
    return false;
  }

  /**
   * Elements back in the page, checked on each change of the page's elements while one may come back:
   * - one that wrote its block, went out and came back (SilverBullet's cache of widgets gives back the element it
   *   rendered for a text the block has again): drawn anew from the text it was rendered for, so its next write is from
   *   what the block holds;
   * - one whose place was let go while it was out (`away`): its place made anew at once, as SilverBullet puts it back
   *   into the page (its code widget drawn again as CodeMirror draws the block, scrolled into view), not at the next
   *   tidying: what it shows until then its still copy, inert.
   */
  private backInPage(): void {
    let waiting = false;
    for (const [element, shown] of this.all) {
      if (shown.wrote) {
        if (!element.isConnected) shown.wrote.out = true;
        else if (shown.wrote.out) {
          shown.wrote = undefined;
          shown.away = false;
          shown.outSince = undefined;
          shown.place?.destroy();
          shown.place = undefined;
          shown.current = shown.body;
          shown.ui = new PlaceUi();
          this.draw(element, shown);
          continue;
        }
        waiting = true;
        continue;
      }
      if (!shown.away) continue;
      if (!element.isConnected) {
        waiting = true;
        continue;
      }
      shown.away = false;
      shown.outSince = undefined;
      shown.place?.destroy();
      this.draw(element, shown);
    }
    if (!waiting && !this.anyForgotten) this.unwatch();
  }

  /**
   * Places whose element went out of the page a while are let go (their still copy left in the element, which comes back
   * as it is: `backInPage` makes its place anew as it does); one come back is drawn anew
   */
  tidy(): void {
    const now = Date.now();
    for (const [element, shown] of this.all) {
      if (element.isConnected) {
        shown.outSince = undefined;
        shown.away = false;
        if (!shown.place) this.draw(element, shown);
        continue;
      }
      shown.outSince ??= now;
      if (shown.wrote) shown.wrote.out = true;
      if (now - shown.outSince > KEPT_OUT_MS) {
        if (shown.place) {
          shown.place.destroy();
          shown.place = undefined;
          shown.ui = new PlaceUi();
          shown.away = true;
          this.watch();
        }
        // (An element let go long ago: held weakly, so SilverBullet's cache alone keeps it (another rendered for its block
        // as its page is opened again or the block's text changed); drawn anew where it is given back still)
        if (now - shown.outSince > 10 * KEPT_OUT_MS) {
          this.all.delete(element);
          this.forgotten.set(element, shown);
          this.anyForgotten = true;
        }
      }
    }
    // (The page no longer watched once nothing may come back: none forgotten, the last element waited for back)
    if (this.observing && !this.anyForgotten && !this.anyWaits()) this.unwatch();
  }
}
