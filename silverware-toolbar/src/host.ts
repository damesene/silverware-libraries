// What Silverware Toolbar takes of Silverware Core's host (SilverBullet's API, handed over once by the core's API page;
// a test's and the playground's the core's test host, `silverware-core/testing`) and what is its own, which its init
// page hands over (`Own`).
import type { Host } from "silverware-core";

/**
 * The core's host as the toolbar uses it: the page's editor, the user and the settings (`platform`), the page's text
 * written as the user would (`writer`, the toolbar's editing tool alone), the settings saved in the toolbar's own
 * block and the Configuration Manager's at once (`saveSettingsIn`) and where (`settingsDocument`), the host's commands
 * listed and run, one of its UI options (SilverBullet's keyboard bar)
 */
export type ToolbarHost = Pick<Host, "platform" | "writer" | "saveSettingsIn" | "settingsDocument" | "commands" | "runCommand" | "uiOption">;

/** What the init page hands over of its own: the other plugins' APIs, the editor's completion, SilverBullet's own toolbar by a selection */
export type Own = {
  // Silverware Icons' API where it is installed (`silverware.icons.api`; shared/icons.ts `iconsOf` reads it)
  readonly icons?: unknown;
  // For the slash module: the editor's completion started at the caret (editor.startCompletion)
  readonly startCompletion?: () => unknown;
  // The host's own toolbar by a selection, where it has one that can be turned off for every device: whether it is on,
  // and its turning off (none: the host has none, or none to turn off)
  readonly hostSelectionBar?: { readonly shown: () => unknown; readonly turnOff: () => unknown };
};
