// SilverBullet's shortcuts a plugin's surface keeps from it (docs/silverware-blocked-keys.md): a grid's cell edited, a
// database's peek, a document's reader stop the keys they get, and SilverBullet, which takes its shortcuts at the
// document, never sees them. One pressed there is told ("Open Command Palette doesn't work here"), so nothing happening
// is no puzzle. Which keys are SilverBullet's: its commands' (`system.listCommands()`, as the init page's Lua hands it
// over, read by ./commands.ts), CodeMirror's editing left out ("Editor: …", what a field does itself). Knows no surface:
// each calls what `keptKeys` gives with every key it stops.
import { baseKey, composing, isMac, isTextField, keyMatches } from "../keys.ts";
import { commandsOf, shortcutsOn } from "./commands.ts";

/** A command and its shortcuts on this keyboard, by CodeMirror's names; a sequence of keys with a space between (`Ctrl-q q`) */
export type CommandShortcuts = { readonly name: string; readonly keys: readonly string[] };

/** What a surface calls with each key it keeps from SilverBullet */
export type KeptKeys = (event: KeyboardEvent) => void;

// CodeMirror's editing, which SilverBullet lists as its commands too (on arrows, Enter, Backspace): a field's own
const EDITING = /^Editor: /;
// What a browser's own text field does by itself with a key and a modifier, by the platform's keys: on a Mac, Option
// with an arrow, Backspace or Delete (a word moved over or taken out) or with a key typing a sign (Option+2) or starting
// one (Option+e, a dead key: an accent), Cmd with an arrow or Backspace (a line's end) and with a letter (all selected,
// copied, cut, pasted, undone), Ctrl with the Emacs letters of its text fields (a line's start and end, a line taken out
// or put back, a character moved over, a line opened, a page down), with Shift those moving the caret selecting as they
// go (a, e, b, f, n, p); elsewhere Ctrl
// with an arrow, Home, End, Backspace, Delete or Insert (copied) and with a letter (Ctrl+Y done again too). Shift held
// with a letter only for what it does then: Z done again, and V off a Mac pasted plain. It works there, so it is never
// told (Alt with an arrow off a Mac is the browser's Back or Forward, no text field's: told where it is a command of
// SilverBullet's)
const MAC_OPTION_KEYS: readonly string[] = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Backspace", "Delete"];
const MAC_CMD_KEYS: readonly string[] = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Backspace"];
const MAC_LETTERS: readonly string[] = ["a", "c", "v", "x", "z"];
const MAC_SHIFT_LETTERS: readonly string[] = ["z"];
const MAC_CTRL_LETTERS: readonly string[] = ["a", "e", "k", "d", "h", "f", "b", "n", "p", "t", "y", "o", "v"];
const MAC_CTRL_SHIFT_LETTERS: readonly string[] = ["a", "e", "b", "f", "n", "p"];
const CTRL_KEYS: readonly string[] = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "Backspace", "Delete", "Insert"];
const CTRL_LETTERS: readonly string[] = ["a", "c", "v", "x", "z", "y"];
const CTRL_SHIFT_LETTERS: readonly string[] = ["z", "v"];

/**
 * Whether a key is one a browser's own text field (an input of text, a text area) it was typed in does by itself, by
 * the platform's keys; a letter by its key code where the key typed is no Latin letter, as `keyMatches` takes it
 * (Ctrl+ф is Ctrl+A on a Russian layout; on Dvorak with Cmd as QWERTY the key typed is the letter)
 */
export function textFieldKey(event: KeyboardEvent): boolean {
  if (!isTextField(event.composedPath?.()[0] ?? event.target)) return false;
  const typed = event.key.toLowerCase();
  const name = /^[a-z]$/.test(typed) ? typed : (baseKey(event.keyCode) ?? "");
  const letter = (plain: readonly string[], shifted: readonly string[]) => (event.shiftKey ? shifted : plain).includes(name);
  const only = (ctrl: boolean, alt: boolean, meta: boolean) => event.ctrlKey === ctrl && event.altKey === alt && event.metaKey === meta;
  if (isMac()) {
    if (only(false, true, false)) return MAC_OPTION_KEYS.includes(event.key) || event.key === "Dead" || [...event.key].length === 1;
    if (only(false, false, true)) return MAC_CMD_KEYS.includes(event.key) || letter(MAC_LETTERS, MAC_SHIFT_LETTERS);
    if (only(true, false, false)) return letter(MAC_CTRL_LETTERS, MAC_CTRL_SHIFT_LETTERS);
    return false;
  }
  if (only(true, false, false)) return CTRL_KEYS.includes(event.key) || letter(CTRL_LETTERS, CTRL_SHIFT_LETTERS);
  return false;
}

// What marks a key told on its event
const TOLD = "silverwareKeyKeptTold";
// The same message not told again within (ms), a key held or pressed again
const REPEAT_MS = 2000;
// The commands read again after (ms): Space Lua loaded again adds or changes them
const STALE_MS = 30_000;

/**
 * The commands' shortcuts on this keyboard (a Mac's where a command gives them), of what `system.listCommands()` gives;
 * CodeMirror's editing and commands without a shortcut left out (a hidden command's still runs by its keys: kept)
 */
export function shortcutsOf(listed: unknown, mac: boolean): CommandShortcuts[] {
  return commandsOf(listed).flatMap((command) => {
    const keys = shortcutsOn(command, mac);
    return !EDITING.test(command.name) && keys.length ? [{ name: command.name, keys }] : [];
  });
}

/**
 * What a key kept from SilverBullet tells, where it is a shortcut of its: the command named, or the keys a sequence
 * starts with where it starts several; none where it is none
 */
export function messageOf(shortcuts: readonly CommandShortcuts[], event: KeyboardEvent): string | undefined {
  const firstOf = (key: string) => key.trim().split(/\s+/)[0]!;
  const whole = shortcuts.find((shortcut) => shortcut.keys.some((key) => !/\s/.test(key.trim()) && keyMatches(key, event)));
  if (whole) return `${whole.name} doesn't work here`;
  const started = shortcuts.flatMap((shortcut) => shortcut.keys.filter((key) => keyMatches(firstOf(key), event)).map((key) => ({ name: shortcut.name, first: firstOf(key) })));
  const names = new Set(started.map((one) => one.name));
  if (names.size === 1) return `${started[0]!.name} doesn't work here`;
  return started.length ? `${started[0]!.first} shortcuts don't work here` : undefined;
}

/**
 * What a surface calls with each key it keeps from SilverBullet: told by `tell` where it is a shortcut of SilverBullet's
 * that the surface's field did not take itself (`defaultPrevented`). None without `listCommands` (nothing known of
 * SilverBullet's shortcuts: an older init page, another host)
 */
export function keptKeys(listCommands: (() => unknown) | undefined, tell: ((message: string) => void) | undefined, now: () => number = Date.now): KeptKeys | undefined {
  if (!listCommands || !tell) return undefined;
  let read: { readonly at: number; readonly shortcuts: Promise<CommandShortcuts[]> } | undefined;
  let told: { readonly message: string; readonly at: number } | undefined;
  const shortcuts = () => {
    if (!read || now() - read.at > STALE_MS) {
      const reading: { at: number; shortcuts: Promise<CommandShortcuts[]> } = {
        at: now(),
        shortcuts: Promise.resolve()
          .then(listCommands)
          .then(
            (listed) => shortcutsOf(listed, isMac()),
            () => {
              // (Not read, Space Lua loading, say: read again at the next key, not after the time a reading is kept)
              if (read === reading) read = undefined;
              return [];
            },
          ),
      };
      read = reading;
    }
    return read.shortcuts;
  };
  return (event) => {
    if (event.type !== "keydown" || event.defaultPrevented || composing(event)) return;
    // (Typing and plain keys are never SilverBullet's but its editing's: not looked up; nor what AltGr types)
    if (!event.ctrlKey && !event.metaKey && !event.altKey && !/^F\d+$/.test(event.key)) return;
    if (event.getModifierState?.("AltGraph")) return;
    // (A browser's own text field's key: it worked there, whatever command of SilverBullet's it is too)
    if (textFieldKey(event)) return;
    // (Told once whichever surface tells it: a field's in an overlay of Silverware Core's, which tells keys kept too;
    // marked on the event, each plugin's bundle having its own copy of this module)
    const marked = event as KeyboardEvent & { [TOLD]?: boolean };
    if (marked[TOLD]) return;
    marked[TOLD] = true;
    void shortcuts().then((known) => {
      const message = messageOf(known, event);
      if (!message || (told?.message === message && now() - told.at < REPEAT_MS)) return;
      told = { message, at: now() };
      tell(message);
    });
  };
}

/**
 * A document reader's kept keys (Silverware Assets DOCX's and XLSX's): the commands and notification given (a test's),
 * else those of the core's host (`host`, its `commands()` and `platform.ui.notify`); none without either
 */
export function keyKeptOf(
  given: { readonly flash?: (message: string, type?: "info" | "error") => unknown; readonly listCommands?: () => unknown },
  host: { readonly commands: () => unknown; readonly platform: { readonly ui: { readonly notify: (message: string) => unknown } } } | undefined,
): KeptKeys | undefined {
  const flash = given.flash ?? (host && ((message: string) => host.platform.ui.notify(message)));
  const listCommands = given.listCommands ?? (host && (() => host.commands()));
  return keptKeys(listCommands, flash && ((message) => void flash(message, "info")));
}
