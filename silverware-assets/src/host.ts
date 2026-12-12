// What Silverware Assets takes of Silverware Core's host (SilverBullet's API, handed over once by the core's API page; a
// test's the core's test host, `silverware-core/testing`) and what is its own: the other plugins' APIs it takes from
// the core's services (`Own`). Only its binding (host/silverbullet/) reads them.
import type { Host } from "silverware-core";
import type { Layout } from "../../shared/layout.ts";

/**
 * The core's host as Silverware Assets uses it: the page open, its selection, the space's pages, the user and the
 * settings (`platform`), the page's text written (`writer`: its page writer, and files put in where the place was),
 * settings saved into its own block (`settingsIn`), which embed a widget is (`positionOf`), the markdown shown as written
 * (`uiOption`), the space's files (`files`: a card's size and date, Delete, previews kept, Clean up previews, uploads),
 * SilverBullet's own functions (`invokeFunction`: its File: Upload, its Document: Rename) and the page read again after a
 * rename (`reloadDocument`)
 */
export type AssetsHost = Pick<Host, "platform" | "writer" | "settingsIn" | "positionOf" | "uiOption" | "files" | "invokeFunction" | "reloadDocument">;

/** What is its own: the other plugins' APIs taken from Silverware Core's services, where they are installed */
export type Own = {
  // Silverware Layout's API: a medium's width by its handle (shared/layout.ts), what its grids draw outside the editor
  // (its `rendered`, shared/rendered.ts)
  readonly layout?: Layout;
};
