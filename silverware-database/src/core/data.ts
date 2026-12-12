// A database's data, one per database (docs/silverware-preact.md, *Three layers of state*, 1): its schema and its items
// as the store gives them (the calculating store's: their formulas' values with them), read for every place showing it
// at once. Read anew as the store tells it changed and as a place asks (it draws, it wrote), the reads of one database
// one after another, so a later read always lands last: a read asked while one is waiting to start is that one. What
// was read is a signal the places follow; a read giving the revisions of the last keeps the last (the same object), so
// what a place worked out of it stays and nothing is told. A database no place shows is let go, read again by the next.
import { type ReadonlySignal, signal } from "@preact/signals";
import type { Database, Item } from "../model/database.ts";
import type { DatabaseStore } from "./store.ts";
import { errorText } from "../../../shared/errors.ts";

/** A database and its items as last read */
export type Data = { readonly database: Database; readonly items: readonly Item[] };

/** What a database's last read gave: its data (none: no such database), or why a read for a change the store told failed */
export type DataState = { readonly data: Data | undefined; readonly problem?: undefined } | { readonly data?: undefined; readonly problem: string };

/** One database's data, held by what shows it until it lets it go */
export type DatabaseData = {
  /** What was read last (none: nothing read yet); told as a read gives something else */
  readonly state: ReadonlySignal<DataState | undefined>;
  /** Read anew, after any read going on; the data it gave (none: no such database) */
  read(): Promise<Data | undefined>;
  /** Not held any more by who took it */
  release(): void;
};

type Entry = {
  readonly state: ReturnType<typeof signal<DataState | undefined>>;
  // The revisions of the data last read (database and items, apart): a read giving the same keeps that data, one giving
  // the database's keeps its object
  revisions: { readonly database: string; readonly items: string } | undefined;
  // The reads one after another, and the one asked and not started yet (asked again meanwhile: that one)
  chain: Promise<unknown>;
  waiting: Promise<Data | undefined> | undefined;
  users: number;
};

/** Each database's data over a store, read for all who show it */
export class DatabasesData {
  private readonly entries = new Map<string, Entry>();
  private readonly stopListening: () => void;

  constructor(private readonly store: Pick<DatabaseStore, "database" | "items" | "onChanged">) {
    // (A change the store tells read once for every place of its database; a database no place shows read by none)
    this.stopListening = store.onChanged((change) => {
      const entry = this.entries.get(change.database);
      // (Its failure told to every place, as each read it itself before; a place's own read's failure is its own)
      if (entry)
        void this.readOf(change.database, entry).catch((error: unknown) => {
          entry.revisions = undefined;
          entry.state.value = { problem: errorText(error) };
        });
    });
  }

  /** A database's data, held until `release` (each `use` its own) */
  use(id: string): DatabaseData {
    let entry = this.entries.get(id);
    if (!entry) {
      entry = { state: signal<DataState | undefined>(undefined), revisions: undefined, chain: Promise.resolve(), waiting: undefined, users: 0 };
      this.entries.set(id, entry);
    }
    const held = entry;
    held.users++;
    let released = false;
    return {
      state: held.state,
      read: () => this.readOf(id, held),
      release: () => {
        if (released) return;
        released = true;
        held.users--;
        // (Let go with its last user: read again by the next, never kept stale while nothing follows its changes)
        if (held.users === 0 && this.entries.get(id) === held) this.entries.delete(id);
      },
    };
  }

  /** Nothing listened to any more */
  stop(): void {
    this.stopListening();
  }

  private readOf(id: string, entry: Entry): Promise<Data | undefined> {
    if (entry.waiting) return entry.waiting;
    const read = entry.chain.then(() => {
      entry.waiting = undefined;
      return this.readNow(id, entry);
    });
    entry.waiting = read;
    entry.chain = read.catch(() => {});
    return read;
  }

  private async readNow(id: string, entry: Entry): Promise<Data | undefined> {
    try {
      const database = await this.store.database(id);
      if (!database) {
        entry.revisions = undefined;
        // (Told once: none again is nothing new)
        const now = entry.state.peek();
        if (!now || now.data !== undefined || now.problem !== undefined) entry.state.value = { data: undefined };
        return undefined;
      }
      const items = await this.store.items(id);
      const revisions = { database: database.revision, items: items.revision };
      const last = entry.state.peek()?.data;
      const before = last && entry.revisions;
      if (last && before && revisions.database === before.database && revisions.items === before.items) return last;
      // (What did not change kept as the same objects: the database where its revision is the same, each item alike as it
      // shows, so what a view drew of them is drawn again only where they changed)
      const data = {
        database: last && before?.database === revisions.database ? last.database : database.value,
        items: last && before?.items === revisions.items ? last.items : keptItems(last?.items, items.value),
      };
      entry.revisions = revisions;
      entry.state.value = { data };
      return data;
    } catch (error) {
      entry.revisions = undefined;
      throw error;
    }
  }
}

/** An item the same as it shows: the same object, or one read anew with the same name, values and look */
const sameItem = (a: Item, b: Item) => a === b || (a.key === b.key && a.revision === b.revision && a.name === b.name && JSON.stringify(a.values) === JSON.stringify(b.values) && JSON.stringify(a.look) === JSON.stringify(b.look));

/** The items read, those alike to the last read's of their key (as they show: `sameItem`) its objects; a view's lines compare them by identity (views/drawn.ts `memo`) */
function keptItems(last: readonly Item[] | undefined, read: readonly Item[]): readonly Item[] {
  if (!last?.length) return read;
  const byKey = new Map(last.map((item) => [item.key, item]));
  return read.map((item) => {
    const before = byKey.get(item.key);
    return before && sameItem(before, item) ? before : item;
  });
}
