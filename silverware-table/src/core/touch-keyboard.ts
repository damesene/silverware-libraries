// The on-screen keyboard and the focus on a touch screen, around a cell's field.
//
// SilverBullet's own scroll to its editor's cursor as a field in a widget of ours takes the focus is not countered here:
// Silverware Core's binding keeps that focus from SilverBullet (silverware-core/src/host/silverbullet/focuskept.ts), for
// every plugin's widget. What is left is the table's own:
//
// - A touch in a table takes the focus from the rest of the page (SilverBullet's text, which would keep the keyboard up
//   and take a key typed for the cell selected; another plugin's field in a widget of the page, a grid's cell or a
//   database's value, which would keep it too): the table takes its presses itself, so the browser moves no focus for
//   them. A cell's field is the table's own to leave; what lies over the page (an overlay, a cell's popup) keeps it. The focus is
//   not handed back to SilverBullet's editor after editing either (its focus would bring the keyboard up again, and
//   SilverBullet's scroll to its cursor with it).
// - The on-screen keyboard shrinks the view (SilverBullet pins its layout to the area above it), which can leave the
//   cell being edited behind it: as it rises over the cell (Silverware Core's `keyboard.onRising`: a keyboard's shrink
//   alone, never a resize of anything else; the cell seen before it rose), the cell is scrolled back into the view (as
//   SilverBullet does for its own cursor). A cell the user scrolled away is left there.
// - Every write renders the table anew, its cell editor's field gone with it: the keyboard goes as nothing focused
//   takes text, and comes back as the next cell's field opens (Enter going on, a row added). So a field closed while it
//   has the focus (its editor saved, the next cell's to open once the table is rendered anew) hands the focus to a
//   field of its own out of sight, which keeps the keyboard up until the next one takes it, or KEEP_MS at most; cells
//   selected instead (no field to come) let it go at once.
import { keyboard, type KeyboardRise, page } from "silverware-core";
import { composing } from "../../../shared/keys.ts";
import { deepActiveElement } from "../../../shared/shadow.ts";

// How long the keyboard is kept up for a cell's field to come (after a write: the table rendered anew)
const KEEP_MS = 3000;

export type TouchKeyboardHost = {
  readonly doc: Document;
  /** The table Silverware Table enhanced an event's target is in (its widget), none where it is in none */
  tableOf(target: EventTarget | null): HTMLElement | undefined;
  /** Whether an element lies over the page (an overlay, a dialog, a cell's popup): what the page's touches leave alone */
  over(element: Element): boolean;
  /** Whether a cell's editor is open */
  editing(): boolean;
  /** The cell being edited, none where no editor is open */
  editingCell(): Element | undefined;
  /** Places the cell's editor again as the view resizes (its popup, by its cell and the view) */
  placeEditing(): void;
  /** Scrolls the cell being edited into view, if it is not */
  revealEditing(): void;
  /**
   * The keyboard rose over the cell edited: a table just written is no longer
   * held in its place, which would put the cell back under the keyboard
   */
  viewResized(): void;
};

export class TouchKeyboard {
  // The last press was a touch: SilverBullet's editor's focus would bring up the keyboard
  private pressedByTouch = false;
  // The field out of sight that keeps the keyboard up between two cells' fields, and the timer letting it go
  private keeper: HTMLInputElement | undefined;
  private keeperTimer: ReturnType<typeof setTimeout> | undefined;
  private stopRising: (() => void) | undefined;
  private stopResize: (() => void) | undefined;
  private stopSeen: (() => void) | undefined;

  constructor(private readonly host: TouchKeyboardHost) {}

  start(): void {
    const win = this.host.doc.defaultView!;
    win.addEventListener("pointerdown", this.onPointerDown, true);
    // (Started again without a stop: each followed once)
    this.stopRising?.();
    this.stopResize?.();
    this.stopSeen?.();
    this.stopRising = keyboard.onRising(this.host.doc, this.onKeyboardRising);
    // (The window's resize, the visual viewport's and the virtual keyboard's rectangle: not the visual viewport moved)
    this.stopResize = page.onResize(this.host.doc, this.onViewResize);
    this.stopSeen = page.onSeenChange(this.host.doc, (change) => change !== "moved" && this.onViewResize());
  }

  stop(): void {
    const win = this.host.doc.defaultView!;
    win.removeEventListener("pointerdown", this.onPointerDown, true);
    this.stopRising?.();
    this.stopRising = undefined;
    this.stopResize?.();
    this.stopSeen?.();
    this.stopResize = this.stopSeen = undefined;
    clearTimeout(this.keeperTimer);
    this.keeper?.remove();
    this.keeper = undefined;
  }

  /**
   * A cell's field is about to go (its editor closed): if it has the focus
   * after a touch (the keyboard is up), a field of the keyboard's own takes it
   * until the next cell's field does (or KEEP_MS), so the keyboard stays.
   * Let go of by `letGoOfFocus` (editing ended: the keyboard goes) and
   * `letGoOfKeeper` (cells selected, no field to come).
   */
  keepKeyboard(field: HTMLElement): void {
    const doc = this.host.doc;
    if (!this.pressedByTouch || doc.activeElement !== field) return;
    if (!this.keeper) {
      const keeper = doc.createElement("input");
      keeper.type = "text";
      keeper.tabIndex = -1;
      keeper.setAttribute("aria-hidden", "true");
      // In view (a field out of it may not keep the keyboard), unseen, untouched; 16px: iOS zooms to a smaller one
      keeper.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;border:0;padding:0;font-size:16px;pointer-events:none;";
      // Its keyboard's Enter a "done", not a "next": Android's moves the focus to the next field otherwise, SilverBullet's
      // page title. Enter in it (no cell's field took the focus) does nothing: the keeping ends, the keyboard goes. Not
      // any key: an Android keyboard tells nearly every letter as a key (229), which would drop the keyboard it keeps
      keeper.setAttribute("enterkeyhint", "done");
      keeper.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" || composing(event)) return;
        event.preventDefault();
        this.letGoOfKeeper();
      });
      doc.body.append(keeper);
      this.keeper = keeper;
    }
    this.keeper.focus({ preventScroll: true });
    clearTimeout(this.keeperTimer);
    this.keeperTimer = setTimeout(() => this.letGoOfKeeper(), KEEP_MS);
  }

  /** The keeping ended (its time up, or no cell's field to come): its field lets the focus go where it has it (the keyboard goes) */
  letGoOfKeeper(): void {
    clearTimeout(this.keeperTimer);
    this.keeperTimer = undefined;
    if (this.keeper && this.host.doc.activeElement === this.keeper) this.keeper.blur();
  }

  /**
   * Instead of handing the focus back to SilverBullet's editor after a touch:
   * let go of it (the keyboard goes). True when it did.
   */
  letGoOfFocus(): boolean {
    if (!this.pressedByTouch) return false;
    const active = this.host.doc.activeElement;
    if (active instanceof HTMLElement && active !== this.host.doc.body) active.blur();
    return true;
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.pressedByTouch = e.pointerType === "touch";
    const table = this.pressedByTouch ? this.host.tableOf(e.target) : undefined;
    if (!table) return;
    // Nothing in the page keeps the focus under a touch in the table: SilverBullet's text and its own fields, another
    // plugin's field in a widget of the page. A cell's field (of this table or another) is the table's to leave as it
    // goes on; what lies over the page (an overlay of Silverware Core's: a dialog's field, a side panel's; a cell's
    // popup) and the keeper keeping the keyboard for the next cell's field are left as they are
    const active = deepActiveElement(this.host.doc);
    if (!(active instanceof HTMLElement) || active === this.host.doc.body || active === this.keeper) return;
    if (this.host.tableOf(active) || this.host.over(active)) return;
    active.blur();
  };

  // (Told again a frame later by the core, the page laid out in its new size: revealing a cell seen does nothing)
  private onKeyboardRising = (rise: KeyboardRise): void => {
    // The cell edited, not the field with the focus: the popup's is held in the view, its cell scrolled away or not
    const cell = this.host.editingCell();
    if (!cell || !rise.seenBefore(cell)) return;
    this.host.viewResized();
    this.host.revealEditing();
  };

  // Any resize (a phone turned, the keyboard gone): the editor placed again where it is, never the page scrolled
  private onViewResize = (): void => {
    if (this.host.editing()) this.host.placeEditing();
  };
}
