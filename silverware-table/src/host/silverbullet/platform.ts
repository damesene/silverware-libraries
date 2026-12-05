// The table's platform (core/platform.ts; docs/silverware-table-store-plan.md, step 1): in SilverBullet the core's host
// with what the init page hands over of the table's own and Silverware Layout's API taken from the core's services
// (`hostTablePlatform`), elsewhere made of a bridge (the
// playground's, a test's: `tablePlatform`, each member calling the bridge as it is used, so a member the bridge has is
// what the platform offers).
import type { DocumentWriter, Settings, Space } from "../../../../shared/platform.ts";
import { type Bridge, listOf } from "../../bridge.ts";
import type { TablePlatform } from "../../core/platform.ts";
import type { Host } from "silverware-core";
import type { Layout } from "../../../../shared/layout.ts";

/** What the init page hands over of its own in SilverBullet: what its API offers no plugin but this one */
export type OwnBridge = Pick<Bridge, "evalExpression">;

/** The platform of the core's host (SilverBullet's API handed over once, by the core's API page) and the table's own */
export function hostTablePlatform(given: Host, own: OwnBridge, layout?: Layout): TablePlatform {
  const { editor, space, ui, settings } = given.platform;
  return {
    editor,
    space,
    ui,
    settings,
    renderer: {
      // (Cells rendered as SilverBullet's tables render them, `${…}` evaluated)
      markdownToHtml: async (markdown: string) => {
        const html = await given.renderMarkdown(markdown, { expand: true });
        if (html === undefined) throw new Error("SilverBullet rendered no markdown");
        return html;
      },
      ...(own.evalExpression ? { evaluate: (expression: string) => own.evalExpression!(expression) } : {}),
    },
    ...(layout === undefined ? {} : { layout }),
  };
}

/** The platform over the bridge; `doc` the page's, whose browser asks where SilverBullet's dialog is not handed over */
export function tablePlatform(bridge: Bridge, doc: Document): TablePlatform {
  return {
    editor: {
      documentName: () => bridge.getCurrentPage(),
      text: () => bridge.getText(),
      moveCursor: async (at, center) => void (await bridge.moveCursor(at, center)),
      ...(bridge.getCursor ? { cursor: () => bridge.getCursor!() } : {}),
      ...(bridge.setSelection ? { select: async (from: number, to: number) => void (await bridge.setSelection!(from, to)) } : {}),
      ...(bridge.undo ? { undo: async () => void (await bridge.undo!()) } : {}),
      ...(bridge.redo ? { redo: async () => void (await bridge.redo!()) } : {}),
      ...(bridge.navigate ? { open: async (ref: string) => void (await bridge.navigate!(ref)) } : {}),
    },
    ...(bridge.readPage ? { space: spaceOf(bridge) } : {}),
    ui: {
      // (A notification's type and timeout; SilverBullet's defaults for what is not given)
      notify: (message, options) => void bridge.flash(message, options?.type ?? "info", options?.timeout === undefined ? undefined : { timeout: options.timeout }),
      // SilverBullet's dialog, else the browser's
      ask: async (message, options) => (bridge.confirm ? Boolean(await bridge.confirm(message, options?.destructive ? { destructive: true } : undefined)) : doc.defaultView!.confirm(message)),
      ...(bridge.reloadUI ? { reload: async () => void (await bridge.reloadUI!()) } : {}),
    },
    settings: settingsOf(bridge),
    renderer: {
      ...(bridge.markdownToHtml ? { markdownToHtml: (markdown: string) => bridge.markdownToHtml!(markdown) } : {}),
      ...(bridge.evalExpression ? { evaluate: (expression: string) => bridge.evalExpression!(expression) } : {}),
    },
    ...(bridge.layout === undefined ? {} : { layout: bridge.layout }),
  };
}

/** What writes a page's text over the bridge: the open page by its edit, another where it writes pages (for the store's page writer alone) */
export function bridgeWriter(bridge: Bridge): DocumentWriter {
  return {
    replace: async (from, to, insert) => void (await bridge.replaceRange(from, to, insert)),
    write: async (name, text) => {
      if (!bridge.writePage) throw new Error("pages are not written here");
      await bridge.writePage(name, text);
    },
  };
}

/** Other pages, where the bridge reads them: listed where it lists them */
function spaceOf(bridge: Bridge): Space {
  return {
    read: (name) => bridge.readPage!(name),
    // (A Lua table may come as an object with its items under 1, 2, …)
    list: async () => (bridge.listPages ? listOf(await bridge.listPages()).filter((page): page is string => typeof page === "string") : []),
    folderSeparator: "/",
    noun: { one: "page", many: "pages" },
  };
}

/** Settings read by path, saved by the bridge's store where it has one */
function settingsOf(bridge: Bridge): Settings {
  const { saveSettings } = bridge;
  return {
    // Without getConfig every setting keeps its default
    get: (path, fallback) => (bridge.getConfig ? bridge.getConfig(path, fallback) : fallback),
    ...(saveSettings ? { save: async (values: Readonly<Record<string, unknown>>) => void (await saveSettings(values)) } : {}),
  };
}
