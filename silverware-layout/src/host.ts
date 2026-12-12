// What Silverware Layout takes of Silverware Core's host (SilverBullet's API, handed over once by the core's API page; a
// test's the core's test host, `silverware-core/testing`) and what is its own: the other plugins' APIs it takes from
// the core's services (`Own`). Only its binding (host/silverbullet/) reads them.
import type { Host } from "silverware-core";
import type { Editors } from "../../shared/editor.ts";

/**
 * The core's host as Silverware Layout uses it: the page open, its cursor and selection, the space's pages, the user and
 * the settings (`platform`), the page's text written (`writer`, its page writer alone), settings saved into its own block
 * (`settingsIn`), a widget's place (`positionOf`), a cell's markdown rendered (`renderMarkdown`), the page's look
 * (`look`), SilverBullet's commands listed and run (`commands`, `runCommand`: the pinch's tap with two fingers given back),
 * a value asked (`prompt`), the markdown shown as written (`uiOption`)
 */
export type LayoutHost = Pick<Host, "platform" | "writer" | "settingsIn" | "positionOf" | "renderMarkdown" | "look" | "commands" | "runCommand" | "prompt" | "uiOption">;

/** What is its own: the other plugins' APIs taken from Silverware Core's services, where they are installed */
export type Own = {
  // Silverware Editor's API, what a grid's cell is edited in (none: a `<textarea>`)
  readonly editor?: Editors;
};
