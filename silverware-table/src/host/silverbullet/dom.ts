// Everything Silverware Table assumes about SilverBullet's rendered tables that is SilverBullet's own lives here, so a
// SilverBullet update that changes it has one place to fix; the page's marks the rest reads (core/page.ts) told from here.
import { besideNavPanels, watchNavPanels } from "../../../../shared/silverbullet/navpanels.ts";
import { type PageMarks, setPageMarks } from "../../core/page.ts";

// The element SilverBullet renders a markdown table into
export const WIDGET_CLASS = "sb-table-widget";
export const WIDGET_SELECTOR = `.${WIDGET_CLASS}`;

// A cell's alignment, as SilverBullet's tables mark it
export const alignClass = (align: "left" | "right" | "center") => `sb-table-align-${align}`;

/**
 * The body rows of a table SilverBullet's markdown.markdownToHtml made (its
 * header row first, then the body: those of the outer table only, a `${…}`'s
 * result may hold a table of its own)
 */
export function renderedTableRows(fragment: ParentNode): HTMLTableRowElement[] {
  const table = fragment.querySelector("table");
  return table ? Array.from(table.rows).slice(1) : [];
}

// Elements inside a table with SilverBullet's own click behaviour (links,
// mentions, command buttons, extended task states); their clicks are left alone
export const NATIVE_ACTION_SELECTOR = "a[data-ref], [data-mention-name], button[data-onclick], span.sb-task-state";

/** SilverBullet's page as Silverware Table reads it (core/page.ts) */
export const SILVERBULLET_PAGE: PageMarks = {
  widgetSelector: WIDGET_SELECTOR,
  nativeActionSelector: NATIVE_ACTION_SELECTOR,
  // (Its panels lying over the page: its space tree, from 3.0; the controls stay out of them)
  besidePanels: (view, doc) => besideNavPanels(view, doc),
  watchPanels: (doc, listener) => watchNavPanels(doc, listener),
};

setPageMarks(SILVERBULLET_PAGE);
