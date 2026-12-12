// What Silverware Toolbar's core and its modules share: a module gives
// actions, the core shows them (the toolbar, the popup of every action) and
// applies what they do. An action is a function of the selection's context
// that gives one change of the page's text, so a module knows nothing of what
// shows it, nor how the change is written (one edit, one undo step).

import type { Icons } from "../../../shared/icons.tsx";
import type { Line } from "../../../shared/markdown/lines.ts";
import type { ItemKind } from "./items.ts";

export type { Line } from "../../../shared/markdown/lines.ts";
import type { EditingSurface } from "../../../shared/editor.ts";

/** The selection an action works on, and the page around it */
export type Context = {
  // The page's text as it was read for the selection
  readonly text: string;
  readonly from: number;
  readonly to: number;
  // The lines the selection touches, whole
  readonly lines: readonly Line[];
  // Whether the selection is in another plugin's field (a grid's cell, a database's peek: its text, not the page's)
  readonly inField?: boolean;
  // Whether that field holds one line of inline text alone (a table's cell, shared/editor.ts' `inline`): no block format
  readonly inline?: boolean;
};

/** What an action that does something (`perform`) may use of the editor, through the core; each may be awaited */
export type ActionEditor = {
  // A SilverBullet command run, by its name
  invokeCommand(name: string): Promise<void>;
  // A page opened, by its name (a link's: `Page#heading` too)
  navigate(page: string): Promise<void>;
  flash(message: string, type?: "info" | "error"): void;
  // The selection set, positions in the page's text
  select(from: number, to: number): void;
  // The on-screen keyboard hidden, the selection kept (core/keyboard.ts)
  hideKeyboard(): void;
  // Text written over from..to as one edit, the caret after it
  write(from: number, to: number, text: string): Promise<void>;
  // The editor's completion started at the caret, as typing starts it (SilverBullet's slash commands after a "/");
  // `completes`: whether it can be (the init page handed it over), asked before writing what it would complete
  startCompletion(): Promise<void>;
  readonly completes: boolean;
  // The field it works in where it is another plugin's (a grid's cell, a database's peek; shared/editor.ts), none: the
  // page's editor
  readonly field?: EditingSurface;
};

/**
 * A panel an action fills with its own UI (`panel`: the emoji picker), shown
 * by the toolbar as the popup of every action is; Esc or a press elsewhere
 * closes it
 */
export type ActionPanel = {
  readonly doc: Document;
  // What it fills
  readonly element: HTMLElement;
  // The toolbar docked at the bottom (a phone): the panel over it
  readonly docked: boolean;
  // A change of the selection as it is then (read anew), written as an action's: one edit; the panel closed
  readonly write: (edit: (context: Context) => Change | undefined) => void;
  readonly close: () => void;
  // Placed again, as what it shows changed its size
  readonly place: () => void;
};

/** What an action may do once its change is written: the core's editor, positions in the page's text */
export type Editor = {
  select(from: number, to: number): void;
};

/**
 * One change of the page's text. The selection after it: where `insert` marks
 * it (core/cursor.ts), else `select`, else the text inserted. `after`: called
 * once it is written, with the text written (`insert` without its marks).
 */
export type Change = {
  readonly from: number;
  readonly to: number;
  readonly insert: string;
  readonly select?: { readonly from: number; readonly to: number };
  readonly after?: (editor: Editor, written: string) => void;
};

/**
 * A parameter of an action, its value set by the favourite holding the
 * action (`args`, a text by key: `{ id = "actions.switchToolbar", args = {
 * toolbar = "Float" } }`), in the settings by what it declares here: a text
 * typed, or one of `choices` (asked as the settings show them)
 */
export type ActionParam = {
  readonly key: string;
  readonly label: string;
  readonly choices?: () => readonly { readonly value: string; readonly label: string }[];
  readonly placeholder?: string;
  // What its values name, so they follow it (a toolbar renamed in the settings: the values naming it renamed too)
  readonly refersTo?: "toolbar";
};

/** The values of an action's parameters a favourite gives, by key */
export type ActionArgs = Readonly<Record<string, string>>;

/** No values: what an action's functions get where no favourite gives any (an action not bound: `withArgs`) */
export const NO_ARGS: ActionArgs = Object.freeze({});

export type Action = {
  // Unique: what it is, a dot, its name (formats.bold, actions.clear); favourites list them
  readonly id: string;
  readonly label: string;
  // An SVG icon (24×24, currentColor)
  readonly icon: string;
  // The group it is listed under in the popup (Format, Turn into, …)
  readonly group: string;
  // More words the popup's search finds it by
  readonly keywords?: readonly string[];
  // Shown as on (bold around the selection already); `args`: its parameters' values where a favourite gives them
  // (`withArgs`; none: NO_ARGS, which an action without parameters leaves out)
  readonly active?: (context: Context, args: ActionArgs) => boolean;
  // Offered (else shown dimmed, not run)
  readonly enabled?: (context: Context, args: ActionArgs) => boolean;
  // The change it makes of the page's text, which the core writes; undefined: nothing. A throw is shown as the action failing
  readonly edit?: (context: Context, args: ActionArgs) => Change | undefined;
  // Instead of a change: something it does (a SilverBullet command, a page opened), the editor focused first, with the
  // selection's context and the editor's API; a throw or a rejection is shown as it failing
  readonly perform?: (context: Context, editor: ActionEditor, args: ActionArgs) => unknown;
  // Its parameters, set by the favourite holding it (`withArgs`); with values given, an action offering `choices`
  // runs instead (its `perform` or `edit` with them: the switch of toolbars, its list without, that toolbar with)
  readonly params?: readonly ActionParam[];
  // What it is named with its parameters' values (Toolbar with { toolbar = "Float" }: Float); none: its label
  readonly describe?: (args: ActionArgs) => string | undefined;
  // false: found by the popup's search only, not listed as it opens (there are many: the commands)
  readonly listed?: boolean;
  // Only where the screen is worked by finger (hiding the on-screen keyboard): left out elsewhere, but offered by
  // the settings for a toolbar a finger may show (used for Touch, or for none yet), which are set on any device
  readonly touchOnly?: boolean;
  // Instead of running: a list to pick from (Turn into: the block formats). The toolbar shows the choice on
  // (its icon and label; none on: `mixed`, else the label), a click opens the list under it
  readonly choices?: readonly Action[];
  // What a list shows in the toolbar when no choice is on for the selection (several at once: "Multiple types")
  readonly mixed?: string;
  // Instead of running: a panel of its own UI filled (what it gives back runs as the panel closes); its button again closes it
  readonly panel?: (panel: ActionPanel) => void | (() => void);
};

/** A module: the actions it offers, asked each time they show (definitions made later count), created once Silverware Toolbar starts (only the modules turned on) */
export type ToolbarModule = {
  readonly actions: () => readonly Action[];
  // Kinds of favourites it gives beyond an action and a separator (core/items.ts: the gestures module's button)
  readonly itemKinds?: () => readonly ItemKind[];
  // Its actions read anew, as the core asks: once Space Lua has loaded and as the toolbar first shows after each
  // load of it (SilverBullet's commands: a script's defined after the toolbar started); the core shows them once
  // read, and asks again after a rejection
  readonly refresh?: () => Promise<void>;
};

/** One of the host's commands, as its binding reads its list: its name, and whether the host hides it */
export type HostCommand = { readonly name: string; readonly hidden?: boolean };

/** What a module may ask of the editor beyond the page's text: SilverBullet's commands (each optional: the init page hands them over) */
export type ModuleHost = {
  // What draws and picks icons (Silverware Icons, or its stand-in: shared/icons.tsx); none: the stand-in
  readonly icons?: Icons;
  // The host's commands by name (its binding reads its list), those it hides marked
  readonly listCommands?: () => Promise<readonly HostCommand[]>;
  readonly invokeCommand?: (name: string) => unknown;
  // A caret touching a word stands for the word, as if selected (the setting wordAtCaret)
  readonly wordAtCaret?: boolean;
};

/**
 * An action with its parameters' values a favourite gives: its functions given
 * them, named by `describe`, and run where it offered choices (the values say
 * which); the values of no parameter it declares left out, so a favourite of
 * an action without parameters is that action as it is
 */
export function withArgs(action: Action, given: ActionArgs | undefined): Action {
  const keys = new Set((action.params ?? []).map((param) => param.key));
  const args = Object.fromEntries(Object.entries(given ?? {}).filter(([key, value]) => keys.has(key) && value !== ""));
  if (!Object.keys(args).length) return action;
  const { choices: _choices, mixed: _mixed, ...rest } = action;
  const { active, enabled, edit, perform } = action;
  return {
    ...rest,
    label: action.describe?.(args) ?? action.label,
    ...(active ? { active: (context: Context) => active(context, args) } : {}),
    ...(enabled ? { enabled: (context: Context) => enabled(context, args) } : {}),
    ...(edit ? { edit: (context: Context) => edit(context, args) } : {}),
    ...(perform ? { perform: (context: Context, editor: ActionEditor) => perform(context, editor, args) } : {}),
  };
}

