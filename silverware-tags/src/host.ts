// What Silverware Tags takes of Silverware Core's host (SilverBullet's API, handed over once by the core's API page; a
// test's the core's test host, `silverware-core/testing`). Nothing is its own: its init page hands nothing over.
import type { Host } from "silverware-core";

/**
 * The core's host as the tags use it: the page open, the space's pages, the index's tags, the user and the settings
 * (`platform`), the pages written (`writer`, the controller's page writer alone), the index caught up with what was
 * written (`whenIndexed`), SilverBullet's own pages (`ownDocuments`: library pages left alone)
 */
export type TagsHost = Pick<Host, "platform" | "writer" | "whenIndexed" | "ownDocuments">;
