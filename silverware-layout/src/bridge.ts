// The SilverBullet API Silverware Layout uses: in SilverBullet the core's host and what it takes of the other plugins
// through the core's services (host/silverbullet/bridgeof.ts `bridgeOf`), so no SilverBullet internals are needed. Only index.ts and
// host/silverbullet/ read it.

import type { PositionOf } from "../../shared/placed.ts";
import type { Editors } from "../../shared/editor.ts";
import type { PageLook } from "silverware-core";

export type Bridge = {
  // The page open in the editor, its text and one edit of it (one undo step)
  readonly getCurrentPage: () => string | Promise<string>;
  readonly getText: () => string | Promise<string>;
  readonly replaceRange: (from: number, to: number, text: string) => unknown;
  readonly readPage: (name: string) => string | Promise<string>;
  readonly writePage: (name: string, text: string) => unknown;
  // Every page (space.listPages: page objects with their name, or names)
  readonly listPages: () => unknown;
  // A notification
  readonly flash: (message: string, type?: "info" | "error") => unknown;
  // Optional, for the pinch's tap with two fingers given back: a SilverBullet command run by its name (`editor.invokeCommand`)
  readonly invokeCommand?: (name: string) => unknown;
  // Optional: without it, settings keep their defaults
  readonly getConfig?: (path: string, defaultValue: unknown) => unknown;
  // Optional, for the dialog: asks before closing it with changes (else the browser's confirm)
  readonly confirm?: (message: string) => boolean | Promise<boolean>;
  // Optional, for a grid's cell deleted: asked in SilverBullet's dialog, its OK button the danger's
  // (`editor.confirm(message, { destructive = true })`)
  readonly confirmDelete?: (message: string) => boolean | Promise<boolean>;
  // Optional, for a value asked (a grid's min width in px): SilverBullet's prompt, `value` its field's text; none where
  // it is cancelled (`editor.prompt`)
  readonly prompt?: (message: string, value: string) => string | undefined | null | Promise<string | undefined | null>;
  // Optional, for the dialog's settings: saved where the user keeps them, the configuration loaded again (in SilverBullet the
  // configuration page as its Configuration Manager saves it; `marker` a block of Silverware Layout's own, for what it
  // would lose: a list, a table); undefined: back to the default
  readonly saveSettings?: (values: Readonly<Record<string, unknown>>, marker?: string) => unknown;
  // Optional, for the grids: markdown rendered to HTML as SilverBullet renders a page, its embeds expanded, each
  // element marked with its offset in the text (the core's host's `renderMarkdown` with `expand` and `positions`)
  readonly renderMarkdown?: (text: string) => string | Promise<string>;
  // Optional, for a grid's Alt+click: the cursor put at an offset of the page's text, centred in view (`editor.moveCursor`)
  readonly moveCursor?: (at: number, center?: boolean) => unknown;
  // Where an element of the editor is in the page's text (the core's host's): which of two grids written alike one is
  readonly positionOf?: PositionOf;
  // Optional, for `/grid`: where the cursor is, an offset of the page's text (`editor.getCursor`)
  readonly getCursor?: () => unknown;
  // Optional, for Wrap in grid: the selection (`editor.getSelection`: `{ from, to }`) and a pick of one of options
  // (`editor.filterBox`, the option picked given back, its `index` as given)
  readonly getSelection?: () => unknown;
  readonly filterBox?: (label: string, options: readonly { readonly name: string; readonly description: string; readonly index: number }[]) => unknown;
  // Optional: one of SilverBullet's UI options (`editor.getUiOption`: `markdownSyntaxRendering`, the markdown shown as written)
  readonly getUiOption?: (name: string) => unknown;
  // Optional: Silverware Editor's API (taken from Silverware Core's services), what a grid's cell is edited in (none: a `<textarea>`)
  readonly editor?: Editors;
  // Optional: SilverBullet goes to a page or a file by its ref (`editor.navigate`): a link pressed in a cell's field
  // followed (none: a press puts the caret there)
  readonly navigate?: (ref: string) => unknown;
  // Optional: SilverBullet's commands and their shortcuts (`system.listCommands`): one pressed in a cell's field, where it
  // does nothing, told (none: nothing told)
  readonly listCommands?: () => unknown;
  // Optional: the page's look (Silverware Core's host's `look`), what a grid's rendering and a cell's field take of it
  // (none: their own look)
  readonly look?: PageLook;
};

/** The bridge's functions Silverware Layout cannot work without, missing from what the init page gave */
export function missingBridgeFunctions(bridge: Partial<Bridge>): string[] {
  return (["getCurrentPage", "getText", "replaceRange", "readPage", "writePage", "listPages", "flash"] as const).filter((name) => typeof bridge[name] !== "function");
}
