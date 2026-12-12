// What Silverware Chart takes of Silverware Core's host (SilverBullet's API, handed over once by the core's API page; a
// test's the core's test host, `silverware-core/testing`) and what is its own: the other plugins' APIs it takes from
// the core's services (`Own`).
import type { Host } from "silverware-core";
import type { Layout } from "../../shared/layout.ts";
import type { Tables } from "../../shared/tables.ts";

/**
 * The core's host as the charts use it: the page open, the space's pages, the user and the settings (`platform`), the
 * open page's text written by one edit (`writer`, the controller's page writer alone), where an element of the editor
 * is in the page's text (`positionOf`: which of two charts written alike a widget shows), the page's look followed
 * (`look`: the charts drawn anew as a theme is switched)
 */
export type ChartHost = Pick<Host, "platform" | "writer" | "positionOf" | "look">;

/** What is its own: the other plugins' APIs taken from Silverware Core's services, where they are installed */
export type Own = {
  // Silverware Table's API: a text's tables, its writes told
  readonly table?: Tables;
  // Silverware Layout's API: the charts laid out at the width their blocks keep
  readonly layout?: Layout;
};
