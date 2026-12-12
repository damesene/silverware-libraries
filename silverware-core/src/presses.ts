// The kind of the last press in a document, one follower per document for every plugin: a pointer's (`pointerType`: a
// finger, a pen, a mouse) read as it begins, or the keyboard's for a key typed since. A modifier alone (Shift, Ctrl,
// Alt, Meta, CapsLock) is no key typed: Alt held for Alt+Tab, Ctrl before a shortcut (Chart's rule; the menu's own
// follower of before took one for the keyboard's, so a lone Shift after a tap now leaves the menu a finger's). The
// core's menu reads it (one opened by a finger gives no focus to the page's editor), Silverware Chart's toolbar too (its
// ⋯ shown by the keys).
// Host-free: a document's own events, listened to in capture before any element's own.

/** How the last press was made */
export type PressKind = "keyboard" | "mouse" | "touch" | "pen";

const KINDS: ReadonlySet<string> = new Set(["mouse", "touch", "pen"]);
const MODIFIERS: ReadonlySet<string> = new Set(["Shift", "Control", "Alt", "AltGraph", "Meta", "CapsLock"]);

const last = new WeakMap<Document, PressKind | undefined>();

/** A document's presses followed from now on, once (for the window's life) */
function followPresses(doc: Document): void {
  if (last.has(doc)) return;
  last.set(doc, undefined);
  // (A pointer of no kind told, a script's: none known)
  doc.addEventListener("pointerdown", (event) => void last.set(doc, KINDS.has(event.pointerType) ? (event.pointerType as PressKind) : undefined), { capture: true });
  doc.addEventListener("keydown", (event) => void (MODIFIERS.has(event.key) || last.set(doc, "keyboard")), { capture: true });
}

// (The window's own document followed as the core is evaluated: the first press is seen)
if (typeof document !== "undefined") followPresses(document);

/** The presses of a document */
export const presses = {
  /** The kind of the last press, none where none was seen (a document followed from now on, where it was not yet) */
  last(doc: Document): PressKind | undefined {
    followPresses(doc);
    return last.get(doc);
  },
};
