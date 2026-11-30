// The database's platform: the core's host (SilverBullet's API handed over once, by the core's API page) with what is
// the database's own: the other plugins' APIs its init page hands over, the index read only whole (settledindex.ts),
// SilverBullet's page objects' keys, dates and tasks (pages.ts), its settings' own block. Everything else asks the
// platform (shared/platform.ts).
import { iconsOf } from "../../../../shared/icons.ts";
import { type EditorLook, editorsOf } from "../../../../shared/editor.ts";
import { sampleLook } from "../../../../shared/editorlook.ts";
import { editorSampleLook } from "../../../../shared/silverbullet/editorsample.ts";
import { CONTENT_SCALE } from "../../../../shared/contentscale.ts";
import type { IndexChange, Platform } from "../../../../shared/platform.ts";
import { type Host, page } from "silverware-core";
import type { ModuleHost } from "../../core/module.ts";
import { PAGE_KEYS, pageDates, referablePages, tasksOfPages } from "./pages.ts";
import { settledIndex } from "./settledindex.ts";

/** What the init page hands over: the other plugins' APIs where they are installed (step 8 takes them from a registry) */
export type Bridge = {
  // Silverware Icons' API (`silverware.icons.api`; shared/icons.ts `iconsOf` reads it)
  readonly icons?: unknown;
  // Silverware Editor's API (`silverware.editor.api`; shared/editor.ts `editorsOf` reads it): an item's content edited in its editor
  readonly editor?: unknown;
  // Silverware Layout's API (`silverware.layout.api`; shared/layout.ts `layoutOf` reads it): the places registered with it
  readonly layout?: unknown;
  // Silverware Assets' API (`silverware.assets.api`; shared/assets.ts `assetsOf` reads it): the files an item's content embeds
  readonly assets?: unknown;
};

// The database's own block of the configuration page: the Configuration Manager writes its block anew from the settings its
// schema shows (ui), which views' settings, open-ended, are not, so they would go with its next save (seen in its source,
// plugs/configuration-manager, 2026-11-07)
export const OWN_MARKER = "-- managed-by: silverware-database";

/** The platform over the core's host, `bridge` read as it is used (the last load's); its index told whole once settled */
export function databasePlatform(host: Host, bridge: () => Bridge): Platform {
  const listeners = new Set<(change: IndexChange) => void>();
  const base = host.platform;
  // The index read only whole: settledindex.ts
  const index = settledIndex(
    async (tag) => base.index.objects(tag),
    () => host.indexIdle(),
    (change) => listeners.forEach((listener) => listener(change)),
  );
  base.index.onChanged((change) => index.changed({ document: change.document, deleted: change.deleted }));
  host.onIndexSettled(() => void index.settled());
  return {
    editor: base.editor,
    space: base.space,
    index: {
      objects: (tag) => index.objects(tag),
      reservedKeys: PAGE_KEYS,
      documentDates: pageDates,
      tasks: async (pages) => tasksOfPages(await index.objects("task"), pages),
      referableDocuments: async () => referablePages(await index.objects("page"), host.ownDocuments.is),
      onChanged: (listener) => {
        listeners.add(listener);
        return () => void listeners.delete(listener);
      },
    },
    ui: {
      ...base.ui,
      get icons() {
        return iconsOf(bridge().icons);
      },
      // (SilverBullet takes Ctrl+Z at the window and holds it back, 2.12.1: the stand-in's field undoes at the window too)
      get editors() {
        return editorsOf(bridge().editor, { historyAtWindow: true });
      },
      pick: (label, choices) => base.ui.pick!(label, choices, { hint: "Type to find a database" }),
    },
    settings: host.settingsIn(OWN_MARKER),
  };
}

/**
 * SilverBullet's editor's area, where the peek goes, as the modules ask for it: Silverware Core's page geometry
 * (`page.editor`, the one watcher of `#sb-editor` for every plugin; Silverware Assets' side panel reads it alike). Its
 * rect none without the core's binding (the window then); its listener told as the area may have changed, at most once
 * a frame, not as the watch starts
 */
export function editorAreaHost(): Pick<ModuleHost, "editorArea" | "onEditorAreaChanged"> {
  const area = page.editor.sheetArea();
  return { editorArea: () => area.rect(), onEditorAreaChanged: (listener) => area.watch(listener) };
}

/**
 * The page's look of what an item's content field draws as rendered (shared/editorlook.ts): the sample rendered (`html`,
 * none where it could not be) and the page's editor's (shared/silverbullet/editorsample.ts: headings, code, a rule) read
 * where a database's place is drawn in the page (SilverBullet's rules for what a block renders reach it there: a table's
 * cells, a task's box), else in its editor's content; none where the editor is not there
 */
export function fieldLook(doc: Document, html: string | undefined): EditorLook | undefined {
  const place = doc.querySelector<HTMLElement>(".cm-content .swd-place") ?? doc.querySelector<HTMLElement>(".cm-content");
  return place ? { ...(html === undefined ? {} : sampleLook(place, html)), ...editorSampleLook(doc) } : undefined;
}

/**
 * How the page's text looks in SilverBullet's editor (its content, `.cm-content`: the theme's font, size, line height,
 * color), for a panel beside the page that is no part of it (it hangs in the document's body, where none of the editor's
 * rules reach: the browser's Times showed): as CSS properties, none where the editor is not there
 */
export function editorLook(doc: Document): Readonly<Record<string, string>> | undefined {
  const content = doc.querySelector(".cm-content");
  const view = doc.defaultView;
  if (!content || !view) return undefined;
  const style = view.getComputedStyle(content);
  // (Its column too, where SilverBullet sets one: what a list's marks are laid out by, in the page and the peek's field)
  const column = style.getPropertyValue("--editor-column").trim();
  // (And the content's scale, shared/contentscale.ts: what is over the window keeps 1, but the panel's text is the
  // page's editor's size, so its files are zoomed as the page's are)
  const scale = style.getPropertyValue(CONTENT_SCALE).trim();
  return {
    "font-family": style.fontFamily,
    "font-size": style.fontSize,
    "line-height": style.lineHeight,
    color: style.color,
    ...(column ? { "--editor-column": column } : {}),
    ...(scale ? { [CONTENT_SCALE]: scale } : {}),
  };
}
