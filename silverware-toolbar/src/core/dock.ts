// Where the docked toolbar goes, and what moves it: SilverBullet's editor (its
// box: the toolbar not over its sidebars), the on-screen keyboard and
// SilverBullet's keyboard bar over it, each changing apart from the page's
// scroll; and whether the focus is still the editor's (a table's cell edited),
// so the room kept for the toolbar stays. What it assumes about SilverBullet's
// DOM is in its binding's dom.ts (core/page.ts); the controller asks it where and is told when that moved.
import { page } from "silverware-core";
import { pageDom } from "./page.ts";
import type { Dock } from "./bar.tsx";

export class Docking {
  // The last press was in SilverBullet's editor (`stillEditing`)
  private pressedInEditor = false;
  // SilverBullet's keyboard bar put in or taken out, its view measured anew: no event tells it
  private readonly watch: MutationObserver;
  private frame = 0;
  private watching = false;
  // The part of the window seen followed (Silverware Core's one listener of each of its changes)
  private stopSeen: (() => void) | undefined;

  constructor(
    private readonly doc: Document,
    // Where the toolbar is docked now, if it is (shown)
    private readonly current: () => Dock | undefined,
    // Where it docks may have changed: placed again
    private readonly moved: () => void,
    // Whether something of another plugin's shows over the whole window keeping room for it (the toolbar shown over it: its field in it)
    private readonly overWindow: () => boolean = () => false,
  ) {
    this.watch = new MutationObserver(() => {
      if (this.frame) return;
      this.frame = doc.defaultView!.requestAnimationFrame(() => {
        this.frame = 0;
        // Not docked any more: no longer watched (docked again, watched again)
        const was = this.current();
        if (!was) return this.follow(false);
        // (Its line, or the editor's box: a sidebar opened or closed)
        const at = this.at(was.edge);
        if (at.line !== was.line || at.left !== was.left || at.width !== was.width) this.moved();
      });
    });
  }

  start(): void {
    const win = this.doc.defaultView!;
    win.addEventListener("pointerdown", this.onPointer, { capture: true, passive: true });
    // The on-screen keyboard coming or going (the visual viewport resized or moved): the docked toolbar stays over it;
    // the keyboard overlaying the page (SilverBullet's on a phone): only its rectangle tells it came or went
    this.stopSeen?.();
    this.stopSeen = page.onSeenChange(this.doc, () => this.moved());
  }

  stop(): void {
    const win = this.doc.defaultView!;
    win.removeEventListener("pointerdown", this.onPointer, { capture: true });
    this.stopSeen?.();
    this.stopSeen = undefined;
    this.follow(false);
  }

  /**
   * Where the toolbar docks at an edge: across SilverBullet's editor (else the
   * window), so not over its sidebars; at the top, the editor's top (not its
   * view's: the view is below the room kept for the toolbar); at the bottom,
   * on the line `line` says, within the editor. Over what shows over the whole window and keeps room for it (a
   * sheet), across the window as it is, not the editor under it (moved by SilverBullet's panels beside the page): at
   * the top, the window's top (it leaves room there, Silverware Core's `page.room`); at the bottom, on the line
   */
  at(edge: Dock["edge"]): Dock {
    const win = this.doc.defaultView!;
    if (this.overWindow()) return { edge, line: edge === "top" ? 0 : this.line(), left: 0, width: win.innerWidth };
    const box = pageDom().editorBox(this.doc);
    const left = box ? Math.max(0, box.left) : 0;
    const width = box ? Math.min(win.innerWidth, box.right) - left : win.innerWidth;
    if (edge === "top") return { edge, line: box ? box.top : pageDom().viewTopOf(this.doc.querySelector(pageDom().contentSelector)), left, width };
    const line = this.line();
    return { edge, line: box ? Math.min(line, box.bottom) : line, left, width };
  }

  /** What moves it watched while it is docked, or no longer (elements put in and taken out only: no text) */
  follow(on: boolean): void {
    if (on === this.watching) return;
    this.watching = on;
    if (on) {
      this.watch.observe(this.doc.body, { childList: true, subtree: true });
      // (SilverBullet's view above the keyboard measured anew: its variables on html)
      this.watch.observe(this.doc.documentElement, { attributes: true, attributeFilter: ["style", "class"] });
      return;
    }
    this.watch.disconnect();
    if (this.frame) this.doc.defaultView!.cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  /**
   * Whether what has the focus is still SilverBullet's editor: a field in it (a
   * table's cell editor), or none after a press in it (a table takes the focus
   * on a touch)
   */
  stillEditing(active: Element | null): boolean {
    return pageDom().inEditor(active) || ((!active || active === this.doc.body) && this.pressedInEditor);
  }

  /**
   * The line the toolbar docked at the bottom stands on: SilverBullet's
   * keyboard bar's top where it shows; else the bottom of what SilverBullet
   * shows above the keyboard, where it pins its UI there (a phone); else the
   * on-screen keyboard's top: where it overlays the page (the VirtualKeyboard
   * API's `overlaysContent`: the window and the visual viewport keep their
   * size) its own rectangle's, else the visual viewport's bottom
   */
  private line(): number {
    const win = this.doc.defaultView!;
    const view = win.visualViewport;
    const keyboard = virtualKeyboardOf(win);
    const overlaid = keyboard?.overlaysContent && keyboard.boundingRect && keyboard.boundingRect.height > 0 ? keyboard.boundingRect.top : undefined;
    return pageDom().keyboardBarTop(this.doc) ?? pageDom().pinnedViewBottom(this.doc) ?? overlaid ?? (view ? view.offsetTop + view.height : win.innerHeight);
  }

  private onPointer = (e: PointerEvent): void => {
    this.pressedInEditor = e.target instanceof Node && pageDom().inEditor(e.target);
  };
}

/** The VirtualKeyboard API (Chrome on Android), where there is one: what the toolbar reads of it */
type VirtualKeyboard = EventTarget & { readonly overlaysContent?: boolean; readonly boundingRect?: DOMRect };
function virtualKeyboardOf(win: Window): VirtualKeyboard | undefined {
  return (win.navigator as Navigator & { virtualKeyboard?: VirtualKeyboard }).virtualKeyboard;
}
