// SilverBullet's index as the core's host gives it to every plugin (its `platform.index`): consistent only while its
// index queue is empty. SilverBullet indexes a page anew by clearing its
// objects, reading and parsing the page, then putting them back
// (plugs/index/queue.ts `indexFile`): a query meanwhile has none of the page
// (seen 2026-11-08: an item's content written from the peek, its page missing
// from a few queries in a row; the store read the item as removed, the peek
// closed, the views lost its row). Its queue counts a page being indexed as
// well as one queued (`mq.getQueueStats`), so an empty queue is an index with
// no page half done, and it says so when it empties (`mq:emptyQueue:indexQueue`).
// (What counts as being indexed is the binding's to say: a page whose worker is
// gone with the page before a reload counts as none, silverware-core-api.md's
// `indexIdle`.)
//
// So a tag's objects are queried while the queue is empty and kept as read
// then; while it is busy the last such reading answers (the first, before any:
// the index as it is); and the changes told meanwhile are told again once it
// is empty, the readings read anew first, so what reads them reads the index
// whole. A page deleted queues nothing (SilverBullet clears it on
// `file:deleted`, after `page:deleted`): final, it is left out of every answer
// from then on and told whole at once, until it is indexed again. What
// SilverBullet does is the core's binding's to know: one settled index per
// window, every plugin reading it through the platform, none waiting for the
// index on its own.
import type { IndexChange, IndexedObject } from "../../../../shared/platform.ts";

export type SettledIndex = {
  /** The index's objects of a tag as of the last moment no page was being indexed */
  objects(tag: string): Promise<readonly IndexedObject[]>;
  /** A change the index told: told on at once as early, and again whole once the queue is empty */
  changed(change: IndexChange): void;
  /** The index queue emptied: the readings read anew, the changes told since told again (still empty then; else at the next) */
  settled(): Promise<void>;
};

/**
 * The index answered as settled: `query` a tag's objects, `idle` whether no
 * page is queued or being indexed, `tell` the platform's listeners told a change
 */
export function settledIndex(query: (tag: string) => Promise<readonly IndexedObject[]>, idle: () => Promise<boolean>, tell: (change: IndexChange) => void): SettledIndex {
  const lastSettled = new Map<string, readonly IndexedObject[]>();
  // Pages told changed while the queue was busy, by name (indexed anew: none deleted here)
  const pending = new Map<string, IndexChange>();
  // Pages told deleted, left out of every answer until told indexed again
  const deleted = new Set<string>();
  // (A page's own object by its name (its tag `page`: a key `page` of its frontmatter is no page of its); an object in a
  // page (a task, a tag, a tag of a data block whose ref is its name) by its page, its name its own: a tag named as a
  // page deleted stays)
  const own = (object: IndexedObject) => typeof object.page !== "string" || object.tag === "page";
  const present = (object: IndexedObject) => !deleted.has(own(object) ? String(object.name) : String(object.page));
  // (Each tag's reading kept only where none started after it ended first: two at once may end in either order)
  const started = new Map<string, number>();
  const read = async (tag: string) => {
    const turn = (started.get(tag) ?? 0) + 1;
    started.set(tag, turn);
    const found = await query(tag);
    if (started.get(tag) === turn) lastSettled.set(tag, found);
    return found;
  };
  const index: SettledIndex = {
    async objects(tag) {
      const kept = lastSettled.get(tag);
      const whole = !kept || (await idle());
      // (Changes kept from a reading again that failed, the queue empty now: told whole, no emptying to come for them)
      if (whole && kept && pending.size) void index.settled();
      const found = whole ? await read(tag) : kept;
      return deleted.size ? found.filter(present) : found;
    },
    changed(change) {
      tell({ ...change, early: true });
      // Deleted: final, left out from now on, told whole at once
      if (change.deleted) {
        deleted.add(change.document);
        pending.delete(change.document);
        return tell({ document: change.document, deleted: true });
      }
      deleted.delete(change.document);
      // (Indexed anew: whole once its queue is empty)
      pending.set(change.document, change);
      // (Told after its queue emptied: no emptying to come for it, so told whole now where the queue is empty; a queue still
      // busy tells it as it empties)
      void index.settled();
    },
    async settled() {
      if (!pending.size) return;
      // (The readings read anew while the queue is still empty: else a reader told now would get one of before; a queue
      // not known as it is asked (Space Lua reloaded meanwhile) taken as busy, the changes kept for its next emptying)
      if (!(await idle().catch(() => false))) return;
      // (Another call told them meanwhile)
      if (!pending.size) return;
      const changes = [...pending.values()];
      pending.clear();
      try {
        // (Every tag read so far, at once: each reading is a query of its own)
        await Promise.all([...lastSettled.keys()].map(read));
      } catch (error) {
        // (The index failing as it is read (Space Lua reloaded meanwhile): the changes told whole at the next emptying,
        // or at the next reading while the queue is empty, where none of a page was told again since)
        for (const change of changes) if (!pending.has(change.document) && !deleted.has(change.document)) pending.set(change.document, change);
        console.warn("Silverware Core: the index was not read again as its queue emptied", error);
        return;
      }
      for (const change of changes) tell({ document: change.document, deleted: false });
    },
  };
  return index;
}
