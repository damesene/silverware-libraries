// The table's platform (core/platform.ts; docs/archive/silverware-table-store-plan.md, step 1): in SilverBullet the core's host
// with what the init page hands over of the table's own and Silverware Layout's API taken from the core's services
// (`hostTablePlatform`); and the page writer the binding makes over a platform and what writes a page, handed to the
// markdown store (`tablePageWriter`).
import type { DocumentWriter, Space } from "../../../../shared/platform.ts";
import { type PageWriter, pageWriter } from "../../../../shared/pages/writer.ts";
import type { TablePlatform } from "../../core/platform.ts";
import type { Host } from "silverware-core";
import type { Layout } from "../../../../shared/layout.ts";

/** What the init page hands over of its own in SilverBullet: what its API offers no plugin but this one */
export type Own = {
  // A `${…}` expression's value, once the index is up to date (cells evaluated again)
  readonly evalExpression?: (expression: string) => unknown;
};

/** The platform of the core's host (SilverBullet's API handed over once, by the core's API page) and the table's own */
export function hostTablePlatform(given: Host, own: Own, layout?: Layout): TablePlatform {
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

// A platform with no space: only the page open is there
const NO_SPACE: Space = {
  read: (name) => {
    throw new Error(`no page ${name} but the one open`);
  },
  list: () => [],
};

/** A writer of the open page alone, where the platform has no space: no other page is written, a new one included (the page writer reads a page before writing it, but makes a new one unread) */
function openPageOnly(documents: DocumentWriter): DocumentWriter {
  return {
    replace: (from, to, insert) => documents.replace(from, to, insert),
    write: (name) => {
      throw new Error(`no page ${name} but the one open`);
    },
  };
}

/**
 * The markdown store's page writer over the platform's editor and space and what writes a page (the core's host's
 * `writer`), made by the binding: the open page alone where the platform has no space
 */
export function tablePageWriter(platform: Pick<TablePlatform, "editor" | "space">, documents: DocumentWriter): PageWriter {
  return pageWriter(platform.space ? { editor: platform.editor, space: platform.space, writer: documents } : { editor: platform.editor, space: NO_SPACE, writer: openPageOnly(documents) });
}
