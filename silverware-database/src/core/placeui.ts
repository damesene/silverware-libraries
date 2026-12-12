// What a place has open and not written (docs/silverware-preact.md, *Three layers of state*, 2): the filter's panel
// open, the field typed in (its text as typed, which the block may not hold yet, and its caret), ⋯ open at a list with
// the focus in it, the place over the window, where its items were opened from. Kept as it changes, on the place's
// block as it is shown (the binding's `Shown`), and handed itself to the place drawn for the text a place wrote (a
// write draws a block anew in SilverBullet: another element, another place); the place itself drawn anew shows it
// again. What is written stays in the block's text (core/statekeys.ts).
import { signal } from "@preact/signals";
import type { GroupFocus } from "./groupmenu.tsx";
import type { HeldMenu } from "./placemenu.ts";
import type { PlaceOpener } from "./opener.ts";
import type { PropertiesFocus } from "./propertiesmenu.tsx";

/** A filter's field typed in: its key, its text as typed and its selection */
export type FieldTyped = { readonly key: string; readonly value: string; readonly start: number; readonly end: number };

/** What a place has open, kept as it changes */
export class PlaceUi {
  // (A signal: the place's tools show it as it changes)
  private readonly open = signal(false);
  /** The filter's panel open (followed where it is read as a place is drawn) */
  get filterOpen(): boolean {
    return this.open.value;
  }
  set filterOpen(open: boolean) {
    this.open.value = open;
  }
  /** The filter's field typed in, while the focus is in it or went nowhere (with the place, drawn anew) */
  typing: FieldTyped | undefined;
  /** ⋯ open at Group or Visible properties, where the focus was in its list as it changed something */
  menu: { readonly group: GroupFocus } | { readonly properties: PropertiesFocus } | undefined;
  /** ⋯ itself, handed on as a change made in its list draws the place anew: taken by the place drawn after (`ToolMenu.adopt`) */
  held: HeldMenu | undefined;
  /** Shown over the whole window */
  overWindow = false;
  /** Where items were opened from: followed on by the place drawn after it (an item's peek marking what the view hides) */
  opener: PlaceOpener | undefined;
}
