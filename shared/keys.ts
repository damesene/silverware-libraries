// A key event matched against a key by CodeMirror's names (`Mod-Shift-z`, `Escape`; SilverBullet names its shortcuts
// the same way, `Ctrl-k`, `Cmd-Shift-8`), and whether a key event is an input method's composition's. Pure:
// shared/editor.ts (an editor's user's keys) and shared/silverbullet/keptkeys.ts (SilverBullet's shortcuts a surface
// keeps) take the first; every check of a composition the second (Silverware Core's stack and menu, shared/menu.tsx and
// shared/silverbullet/keptkeys.ts, Silverware Toolbar, Assets' dialogs, Icons' picker, Table's cell editing, selection
// and Excel name). And whether an element is a browser's own text field (`isTextField`), and where an arrow goes in a
// radio group (`arrowStep`).

/**
 * Whether a key event belongs to an input method's composition (Enter or Esc ending it): the composition's, not a key
 * of ours (Chrome tells some as `keyCode` 229 alone)
 */
export function composing(event: KeyboardEvent): boolean {
  return event.isComposing || event.keyCode === 229;
}

/** Whether the keyboard is a Mac's: `Mod` is Cmd there, and SilverBullet's commands give a Mac's keys apart */
export function isMac(): boolean {
  return /Mac|iP(hone|ad)/.test(globalThis.navigator?.platform ?? "");
}

/** Whether a key event is a key of CodeMirror's name (`Mod-Shift-z`), on its key alone, modifiers exactly */
export function keyMatches(name: string, event: KeyboardEvent): boolean {
  const parts = name.split(/-(?!$)/);
  const key = parts.pop()!;
  const has = new Set(parts.map((part) => part.toLowerCase()));
  const mac = isMac();
  const ctrl = has.has("ctrl") || (has.has("mod") && !mac);
  const meta = has.has("meta") || has.has("cmd") || (has.has("mod") && mac);
  if (event.ctrlKey !== ctrl || event.metaKey !== meta || event.altKey !== has.has("alt")) return false;
  // (Shift named: held; not named: not held, but where the key is itself a shifted one, as `?` or `+`: a letter or a
  // named key is not, `Mod-z` is not Ctrl+Shift+Z)
  if (has.has("shift") ? !event.shiftKey : event.shiftKey && (key.length > 1 || /^\p{L}$/u.test(key))) return false;
  if (event.key.toLowerCase() === key.toLowerCase() || (key === "Space" && event.key === " ")) return true;
  // Where Ctrl, Alt or Cmd is held, also the key's base name by its key code, as CodeMirror's keymaps (SilverBullet's)
  // take it: `Ctrl-Shift-8` where the key typed is `*`, `Ctrl-k` on a layout typing another letter there. Shift as named
  // (`Mod-1` is not Ctrl+Shift+1); never Ctrl with Alt off a Mac, which is AltGr typing a sign (CodeMirror's rule too)
  if (!(event.ctrlKey || event.metaKey || event.altKey) || (event.ctrlKey && event.altKey && !mac) || event.shiftKey !== has.has("shift")) return false;
  return baseKey(event.keyCode) === key.toLowerCase();
}

// The signs' key codes, as the key names them (CodeMirror's `w3c-keyname` base names)
const SIGNS: Readonly<Record<number, string>> = { 186: ";", 187: "=", 188: ",", 189: "-", 190: ".", 191: "/", 192: "`", 219: "[", 220: "\\", 221: "]", 222: "'" };

/** A key's base name by its key code (a letter, a digit, a sign), none for another key */
export function baseKey(code: number): string | undefined {
  if (code >= 65 && code <= 90) return String.fromCharCode(code + 32);
  if (code >= 48 && code <= 57) return String.fromCharCode(code);
  return SIGNS[code];
}

// An input that is no text field (a button, a box ticked, a file's)
const NOT_TEXT: readonly string[] = ["button", "checkbox", "radio", "submit", "reset", "range", "color", "file", "image", "hidden"];

/**
 * Whether an element is a browser's own text field, which edits its text by keys of its own: a text area, an input of
 * text (Silverware Core's stack, which takes a list and an editable element for fields too, and
 * shared/silverbullet/keptkeys.ts)
 */
export function isTextField(element: unknown): boolean {
  if (typeof HTMLTextAreaElement !== "undefined" && element instanceof HTMLTextAreaElement) return true;
  return typeof HTMLInputElement !== "undefined" && element instanceof HTMLInputElement && !NOT_TEXT.includes(element.type);
}

/** Where an arrow key goes in a radio group (WAI-ARIA's): → ↓ to the next, ← ↑ to the one before (0: no arrow) */
export function arrowStep(key: string): -1 | 0 | 1 {
  return key === "ArrowRight" || key === "ArrowDown" ? 1 : key === "ArrowLeft" || key === "ArrowUp" ? -1 : 0;
}
