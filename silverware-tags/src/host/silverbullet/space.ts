// The Space and the Notifier made of the core's host (SilverBullet's API, handed over once by the core's API page; the
// tags read of its index). The page open in the editor is read through the editor; the page writer writes it through
// the host's writer (one replaceRange: an undo step there), never its file, which SilverBullet would take for a change
// made elsewhere and answer with a sync conflict.
import type { IndexedObject } from "../../../../shared/platform.ts";
import type { TagsHost } from "../../host.ts";
import type { Notifier, Space, TagRecord, WritingPlatform } from "../../space/space.ts";

/**
 * The tags' records of the index's objects: each `tag` object of a tag (the collection also holds objects tagged #tag,
 * left out), and a table's rows' hashtags, which are in no `tag` object (SilverBullet 3.0 makes those of paragraphs,
 * items, tasks and headings alone, probed 2026-11-25)
 */
export function tagRecordsIn(tags: readonly IndexedObject[], tables: readonly IndexedObject[]): unknown[] {
  return [
    ...tags.filter((one) => one.tag === "tag").map(({ name, page, parent }) => ({ name, page, parent })),
    ...tables.flatMap((row) => (Array.isArray(row.tags) ? row.tags : []).map((name: unknown) => ({ name, page: row.page, parent: "table" }))),
  ];
}

/**
 * The tags' records as the binding reads them (the index's `tag` objects, and its tables' tags): a paragraph's
 * hashtag counted on the page (SilverBullet says `paragraph`)
 */
export function tagRecordsOf(records: readonly unknown[]): TagRecord[] {
  return records.flatMap((record): TagRecord[] => {
    const { name, page, parent } = (record ?? {}) as { name?: unknown; page?: unknown; parent?: unknown };
    if (typeof name !== "string" || typeof page !== "string") return [];
    return [{ name, page, parent: typeof parent !== "string" || parent === "paragraph" ? "page" : parent }];
  });
}

// SilverBullet's navigator (the panel's view): its root, its filter field (the keys of a view's keymap reach the row
// picked while that has the focus)
const NAV_ROOT = ".sb-nav-root";
const NAV_INPUT = ".sb-nav-input";
// The navigator a press was last in
let pressedIn: Element | undefined;
let watching = false;

/** Presses followed, so a click in the panel that opened nothing can give its navigator the focus back */
export function watchNavigatorPresses(doc: Document): void {
  if (watching) return;
  watching = true;
  doc.addEventListener("mousedown", (event) => (pressedIn = (event.target instanceof Element && event.target.closest(NAV_ROOT)) || undefined), true);
}

/**
 * The focus given back to the navigator a press was in, where nothing has it (the page's body): SilverBullet after
 * 2.12.1 lets a press on a row that can be dragged take it from the filter field, and gives it back only where the
 * click opens nothing of the view's own, which a click on a tag of the panel (it opens nothing) is not taken for:
 * F2 on the row picked reached nothing
 */
export function refocusNavigator(doc: Document): void {
  const input = pressedIn?.isConnected ? pressedIn.querySelector<HTMLInputElement>(NAV_INPUT) : null;
  if (input && (doc.activeElement === doc.body || !doc.activeElement)) input.focus();
}

export function silverBulletSpace(host: TagsHost): Space {
  const { editor, space, index } = host.platform;
  const current = async () => {
    try {
      return (await editor.documentName()) || undefined;
    } catch {
      return undefined;
    }
  };
  const read = async (page: string) => ((await current()) === page ? String(await editor.text()) : String(await space.read(page)));
  return {
    pageNames: async () => [...(await space.list())],
    // The index's tags, read as the core's host reads any of its objects
    tagRecords: async () => tagRecordsOf(tagRecordsIn(await index.objects("tag"), await index.objects("table"))),
    read,
    currentPage: current,
    navigate: async (page) => {
      await editor.open!(page);
    },
    // Written pages indexed before the tags are read again
    settled: async () => {
      try {
        await host.whenIndexed();
      } catch {
        // (What the index has is read as it is)
      }
    },
    // (A change told once the index is whole: told early, it may still be half done)
    onIndexed: (listener) => index.onChanged((change) => !change.early && listener()),
    hostPages: host.ownDocuments,
  };
}

export function silverBulletNotifier(host: TagsHost): Notifier {
  return {
    flash: (message, type = "info", actions) => {
      host.platform.ui.notify(message, { type, ...(actions?.length ? { actions: actions.map(({ name, run }) => ({ name, run })) } : {}) });
    },
  };
}

/** The platform's editor and space as the page writer writes through them, and the host's writer (the page open through the editor, one replaceRange) */
export function silverBulletPlatform(host: TagsHost): WritingPlatform {
  return { editor: host.platform.editor, space: host.platform.space, writer: host.writer };
}
