// What a grid asks of SilverBullet (src/grid/grids.ts, `GridHost`): a cell's markdown rendered as SilverBullet renders
// a page (`markdown.markdownToHtml`, the core's host's `renderMarkdown`: on 2.12.1 there is no `renderToDom`), the page's
// text, and the button bar (Reload, Copy, Edit) of the frame SilverBullet draws a custom syntax's widget in hidden, as
// Silverware Chart and Database leave theirs out. Set inline and important: on a touch screen SilverBullet shows it by
// a rule naming `#sb-main`, also important, whose specificity no rule of a style page naming no SilverBullet element
// outweighs. (The frame's border is the style page's, by the class the init page gives the frame: SilverBullet sets it
// unimportant. An inline border set here did not hold in 2.12.1, 2026-11-13: the frame's style is SilverBullet's.)
import { editorsOf } from "../../../../shared/editor.ts";
import { keptKeys } from "../../../../shared/silverbullet/keptkeys.ts";
import { resolvedTarget } from "../../../../shared/markdown/embed.ts";
import type { FieldDrawing, LinkOpening } from "../../../../shared/editor.ts";
import type { FieldDrawer } from "../../../../shared/rendered.ts";
import { followLink } from "../../../../shared/silverbullet/links.ts";
import { pageChanges } from "../../../../shared/pages/changes.ts";
import { gridInsertion } from "../../../../shared/markdown/gridbuild.ts";
import type { PageWriter } from "../../../../shared/pages/writer.ts";
import type { LayoutHost, Own } from "../../host.ts";
import { documentUrl } from "../../../../shared/silverbullet/space.ts";
import { withImages } from "../../../../shared/silverbullet/embedimage.ts";
import { highlightCodeIn } from "./codeblocks.ts";
import { afterPress, HANDS_ALT_PRESS_TO_FIELD, SILVERBULLET_EDITORS, textForDrawing } from "./behaviour.ts";
import { focusPage, isPageText, pressBesideGrid } from "./dom.ts";
import { ownTasks } from "./tasks.ts";
import { keepUndrawn } from "./undrawn.ts";
import { confirmed } from "../../../../shared/ask.ts";
import { writeClipboard } from "../../../../shared/clipboard.ts";
import { errorText } from "../../../../shared/errors.ts";

// SilverBullet's frame of a grid (its custom syntax's, the class the init page gives it), and its widget menu's bar in it
const GRID_FRAME = ".swl-grid-widget";
const GRID_BARS = ".swl-grid-widget .sb-widget-menu-bar";
// A task's box in a grid's cell
const TASK_BOXES = '.swl-grid-cell .sb-task > input[type="checkbox"]';

/** A cell to write (src/grid/grids.ts' `CellWrite`, named here apart: the host knows no area) */
type CellWrite = { readonly body: string; readonly occurrence: number; readonly of: number; readonly cell: number; readonly content: string };
/** A grid's cells to change (src/grid/grids.ts' `CellsWrite`) */
type CellsWrite = {
  readonly body: string;
  readonly occurrence: number;
  readonly of: number;
  readonly cells:
    | { readonly kind: "move"; readonly cell: number; readonly by: -1 | 1 }
    | { readonly kind: "add"; readonly after?: number }
    | { readonly kind: "takeOut"; readonly cell: number }
    | { readonly kind: "remove"; readonly cell: number }
    | { readonly kind: "ungrid" };
};
/** A grid's attributes to write (src/grid/grids.ts' `AttributesWrite`) */
type AttributesWrite = { readonly body: string; readonly occurrence: number; readonly of: number; readonly attributes: Readonly<Record<string, string | null>> };
/** Text moved as one edit (src/grid/grids.ts' `MoveWrite`, named here apart) */
type MoveWrite = {
  readonly takeOut?: { readonly from: number; readonly to: number; readonly was: string };
  readonly grids: readonly { readonly body: string; readonly occurrence: number; readonly of: number; readonly contents: Readonly<Record<number, string>> }[];
};

/** The page's blocks moved into a grid (src/grid/grids.ts' `IntoGridWrite`, named here apart) */
type IntoGridWrite = {
  readonly from: number;
  readonly to: number;
  readonly was: string;
  readonly body: string;
  readonly occurrence: number;
  readonly of: number;
  readonly mode: "together" | "each";
  readonly place: { readonly kind: "cells"; readonly at: number } | { readonly kind: "cell"; readonly cell: number; readonly at: number; readonly was?: string };
};

/** SilverBullet's grid host; `drawer`: what draws in a cell's field as another plugin registered it (Silverware Assets), none: images alone */
export function silverBulletGridHost(host: LayoutHost, own: Own, writer: PageWriter, drawer: () => FieldDrawer | undefined = () => undefined) {
  const { editor, ui } = host.platform;
  // SilverBullet's shortcuts a cell's field keeps from it, told in its notification (shared/silverbullet/keptkeys.ts)
  const keyKept = keptKeys(() => host.commands(), (message) => ui.notify(message, { type: "info" }));
  // A cell edited in Silverware Editor's editor where its API was taken, else a `<textarea>`
  const editors = editorsOf(own.editor, SILVERBULLET_EDITORS);
  // Where a grid drawn is in the page's text, as SilverBullet's editor says (its region's end): which of grids alike it is
  const position = host.positionOf;
  return {
    editors,
    // (A cell's code blocks highlighted by it too, where it highlights: SilverBullet's rendering highlights none)
    highlightCode: (grid: HTMLElement) => highlightCodeIn(grid, editors),
    ...(keyKept ? { keyKept } : {}),
    // (The page's look, Silverware Core's: its editor's of headings, code, a rule; what it renders read in a cell)
    pageEditorLook: () => host.look.editor(),
    lookAt: (place: HTMLElement) => host.look.at(place),
    renderMarkdown: async (text: string): Promise<string> => {
      // (An embed SilverBullet's HTML draws none of, a PDF, a zip, kept as a place: the page's widget draws it)
      const page = String(await editor.documentName());
      const kept = keepUndrawn(text, (embed) => documentUrl(resolvedTarget(embed, page)));
      // Rendered as a page, its embeds expanded, each element marked with its offset in the text
      const html = await host.renderMarkdown(kept.text, { expand: true, positions: true });
      if (html === undefined) throw new Error("SilverBullet rendered no markdown");
      // (Its tasks the page's own, not a query's: no link to their ref)
      return ownTasks(kept.restore(html));
    },
    pageText: async (): Promise<string> => String(await editor.text()),
    // How SilverBullet behaves, allowed for (./behaviour.ts)
    textForDrawing: (body: string): Promise<string> => textForDrawing(async () => String(await editor.text()), body),
    afterPress,
    handsAltPressToField: HANDS_ALT_PRESS_TO_FIELD,
    focusPage,
    ...(position ? { positionOf: position } : {}),
    isPageText,
    pressBesideGrid,
    pageSelection: async (): Promise<{ readonly from: number; readonly to: number } | undefined> => {
      const selection = await editor.selection?.();
      const from = Number(selection?.from);
      const to = Number(selection?.to);
      return Number.isFinite(from) && Number.isFinite(to) ? { from: Math.min(from, to), to: Math.max(from, to) } : undefined;
    },
    // What a cell's field draws as the page draws it: by the plugin drawing files where one registered (Silverware
    // Assets: every file and a file's link as in the page), else an embedded image alone, as SilverBullet draws it
    fieldDrawing: async (): Promise<FieldDrawing> => {
      const page = String(await editor.documentName());
      return withImages(drawer()?.(page), page);
    },
    // A link pressed in a cell's field followed as SilverBullet follows one in the page (none where the editor opens none)
    ...(editor.open
      ? {
          followLink: async (markdown: string, how: LinkOpening): Promise<void> => {
            const page = String(await editor.documentName());
            const navigate = (ref: string) => editor.open!(ref);
            followLink(markdown, page, how, { navigate, openTab: (url) => void globalThis.open?.(url, "_blank", "noopener") });
          },
        }
      : {}),
    // A move as one change of the page (one edit, one undo): the text taken out first, then each grid's cells
    writeMove: async (move: MoveWrite): Promise<string | undefined> => {
      const page = String(await editor.documentName());
      const report = await writer.write(
        pageChanges()
          .page(page, (p) => {
            if (move.takeOut) p.text.takeOut(move.takeOut.from, move.takeOut.to, move.takeOut.was);
            for (const one of move.grids) p.grids.replaceCells(one.body, one.contents, { occurrence: one.occurrence, of: one.of });
          })
          .build(),
      );
      return report.skipped[0]?.reason;
    },
    // Taken out of the page and put into the grid as one change (one edit, one undo)
    moveIntoGrid: async (write: IntoGridWrite): Promise<string | undefined> => {
      const page = String(await editor.documentName());
      const report = await writer.write(
        pageChanges()
          .page(page, (p) => p.grids.moveInto(write.from, write.to, write.was, write.body, write.mode, write.place, { occurrence: write.occurrence, of: write.of }))
          .build(),
      );
      return report.skipped[0]?.reason;
    },
    // Through the page writer (the page open: one replaceRange, one undo step)
    writeCell: async (write: CellWrite): Promise<string | undefined> => {
      const page = String(await editor.documentName());
      const report = await writer.write(pageChanges().page(page, (p) => p.grids.replaceCell(write.body, write.cell, write.content, { occurrence: write.occurrence, of: write.of })).build());
      return report.skipped[0]?.reason;
    },
    writeAttributes: async (write: AttributesWrite): Promise<string | undefined> => {
      const page = String(await editor.documentName());
      const report = await writer.write(pageChanges().page(page, (p) => p.grids.setAttributes(write.body, write.attributes, { occurrence: write.occurrence, of: write.of })).build());
      return report.skipped[0]?.reason;
    },
    changeCells: async (write: CellsWrite): Promise<string | undefined> => {
      const page = String(await editor.documentName());
      const report = await writer.write(pageChanges().page(page, (p) => p.grids.changeCells(write.body, write.cells, { occurrence: write.occurrence, of: write.of })).build());
      return report.skipped[0]?.reason;
    },
    moveCursor: (at: number): void => {
      if (editor.moveCursor) void editor.moveCursor(at, true);
    },
    // (A cell's text not written: kept until closed, its button copying it; not copied, said, the notice still there)
    problem: (message: string, typed?: string): void =>
      ui.notify(
        message,
        typed === undefined
          ? { type: "error" }
          : {
              type: "error",
              timeout: 0,
              actions: [{ name: "Copy my text", run: () => writeClipboard(document, typed).catch((error: unknown) => ui.notify(`Silverware Layout: your text was not copied: ${errorText(error)}`, { type: "error" })) }],
            },
      ),
    // Asked in SilverBullet's prompt
    ask: async (question: string, value: string): Promise<string | undefined> => {
      const answer = await host.prompt(question, value);
      return typeof answer === "string" ? answer : undefined;
    },
    // Asked in SilverBullet's dialog, its OK button the danger's, else the browser's
    confirmDelete: (question: string): Promise<boolean> => confirmed(ui, question, { destructive: true }),
    settle: (element: HTMLElement): void => settleGridFrames(element.ownerDocument),
  };
}

/**
 * SilverBullet's frames round grids settled, those there now and each put in after (once per document):
 *
 * - their button bars hidden: SilverBullet puts its bar in after the grid, and draws a frame anew (CodeMirror's widget
 *   made again, the grid's element moved into it) with a bar of its own, so a frame watched alone was left with one
 *   shown;
 * - a task's box in a cell enabled: SilverBullet disables one it cannot toggle itself as it attaches its handlers to
 *   the widget (2.12.1), the grid toggles it (src/grid/grids.ts).
 *
 * A frame of a grid is SilverBullet's custom syntax's, given the class `swl-grid-widget` by the init page
 */
function settleGridFrames(doc: Document): void {
  if (watched.has(doc)) return;
  watched.add(doc);
  const win = doc.defaultView;
  if (!win) return;
  const settle = (root: ParentNode) => {
    // (Not one in a grid's own content: a cell's markdown may hold a widget of its own)
    for (const bar of root.querySelectorAll<HTMLElement>(GRID_BARS)) {
      if (!bar.closest(".swl-grid") && bar.style.getPropertyValue("display") !== "none") bar.style.setProperty("display", "none", "important");
    }
    for (const box of root.querySelectorAll<HTMLInputElement>(TASK_BOXES)) if (box.disabled) box.disabled = false;
    // (A frame found by a test as the grid's widget)
    if (root instanceof Element && root.matches(GRID_FRAME)) root.setAttribute("data-testid", "swl-grid-widget");
    for (const frame of root.querySelectorAll(GRID_FRAME)) frame.setAttribute("data-testid", "swl-grid-widget");
  };
  settle(doc);
  new win.MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "attributes") {
        const box = record.target;
        if (box instanceof win.HTMLInputElement && box.disabled && box.matches(TASK_BOXES)) box.disabled = false;
        continue;
      }
      for (const node of record.addedNodes) {
        if (!(node instanceof win.Element)) continue;
        const frame = node.closest(GRID_FRAME);
        settle(frame ?? node);
      }
    }
  }).observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled"] });
}
const watched = new WeakSet<Document>();

/** What Wrap in grid asks of SilverBullet (src/grid/build.ts' `PutHost`): its selection, its filter box, the page writer */
/**
 * `/grid`: a new grid put at the cursor through the page writer (the page as read: one changed meanwhile is left alone,
 * said), the cursor in its first cell
 */
export async function insertGridAtCursor(host: LayoutHost, writer: PageWriter): Promise<void> {
  const { editor, ui } = host.platform;
  if (!editor.cursor) return;
  const [page, text, at] = await Promise.all([editor.documentName(), editor.text(), editor.cursor()]);
  const [read, place] = [String(text), Number(at) || 0];
  let problem: string | undefined;
  try {
    problem = (await writer.write(pageChanges().page(String(page), (p) => p.grids.insert(place, read)).build())).skipped[0]?.reason;
  } catch (error) {
    problem = errorText(error);
  }
  if (problem) return void ui.notify(`Silverware Layout: ${problem}: no grid was put in`, { type: "error" });
  await editor.moveCursor?.(gridInsertion(read, place).cursor);
}

export function silverBulletPutHost(host: LayoutHost, writer: PageWriter) {
  const { editor, ui } = host.platform;
  return {
    selection: async (): Promise<{ readonly from: number; readonly to: number }> => {
      const selection = await editor.selection?.();
      const from = Number(selection?.from);
      const to = Number(selection?.to);
      if (Number.isFinite(from) && Number.isFinite(to)) return { from, to };
      const cursor = Number(await editor.cursor?.());
      return { from: cursor, to: cursor };
    },
    pageText: async (): Promise<string> => String(await editor.text()),
    // SilverBullet's filter box, its hint; the option picked given back by its index
    pick: async (label: string, options: readonly { readonly name: string; readonly description: string }[]): Promise<number | undefined> => {
      if (!ui.pick) return undefined;
      const picked = await ui.pick(label, options.map((option, index) => ({ ...option, index })), { hint: "Type to filter" });
      return typeof picked?.index === "number" ? picked.index : undefined;
    },
    put: async (from: number, to: number, was: string, mode: "gallery" | "split", columns: number | "auto"): Promise<string | undefined> => {
      const page = String(await editor.documentName());
      const report = await writer.write(pageChanges().page(page, (p) => p.grids.put(from, to, was, mode, columns)).build());
      return report.skipped[0]?.reason;
    },
    problem: (message: string): void => ui.notify(message, { type: "error" }),
  };
}
