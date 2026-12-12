// A feature's modal dialog (TableHost.openDialog): Silverware Core's dialogs in
// the look of Silverware Table's settings dialog. Its keys and presses are its
// own (the controller leaves them: not a selected cell's, not SilverBullet's),
// Tab stays in it, Esc or a press on the backdrop closes it, and the focus goes
// back where it was. The cell editor stays open meanwhile: its field losing the
// focus to the dialog is not leaving it (CellEditing asks `isOpen`).
import { type Dialogs, overlays } from "silverware-core";
import { UI_CLASS } from "../dom.ts";
import { ICONS } from "../icons.ts";

export type { Dialog, DialogOptions, Dialogs } from "silverware-core";

/** The features' dialogs, in the table's look */
export function tableDialogs(doc: Document): Dialogs {
  return overlays.dialogs(doc, { base: "swt-dialog", backdropClass: UI_CLASS, closeIcon: ICONS.clear, peekIcon: ICONS.peek });
}
