// The tags of the space as the index has them: for each tag the pages using
// it, by context. Read anew whenever a dialog opens or a change is applied
// (the index is the space's, it changes without telling).
import type { HostPages, Space, TagRecord } from "../space/space.ts";
import { matches } from "../../../shared/pages/tags/names.ts";

export type TagInfo = {
  readonly name: string;
  // Every page using it, and the pages by context (page, item, task, …)
  readonly pages: ReadonlySet<string>;
  readonly byContext: ReadonlyMap<string, ReadonlySet<string>>;
};

export type Catalog = {
  readonly tags: ReadonlyMap<string, TagInfo>;
  readonly pages: readonly string[];
  // The host's own pages among those read (the space's `hostPages`), left out of the rest where hidden, told apart else
  readonly silverBullet: ReadonlySet<string>;
};

export type CatalogOptions = {
  // The host's own pages left out: their tags, the pages themselves
  readonly hideMeta?: boolean;
  // Which pages are the host's own (none where not given)
  readonly hostPages?: HostPages;
};

export function catalogOf(records: readonly TagRecord[], pages: readonly string[], options: CatalogOptions = {}): Catalog {
  const silverBullet = new Set([...pages, ...records.map((r) => r.page)].filter((page) => options.hostPages?.is(page) ?? false));
  const hidden = options.hideMeta ? silverBullet : new Set<string>();
  const tags = new Map<string, { name: string; pages: Set<string>; byContext: Map<string, Set<string>> }>();
  for (const { name, page, parent } of records) {
    if (hidden.has(page)) continue;
    let info = tags.get(name);
    if (!info) tags.set(name, (info = { name, pages: new Set(), byContext: new Map() }));
    info.pages.add(page);
    let context = info.byContext.get(parent);
    if (!context) info.byContext.set(parent, (context = new Set()));
    context.add(page);
  }
  return { tags, pages: pages.filter((page) => !hidden.has(page)).sort((a, b) => a.localeCompare(b)), silverBullet };
}

export async function readCatalog(space: Space, options: CatalogOptions = {}): Promise<Catalog> {
  const [records, pages] = await Promise.all([space.tagRecords(), space.pageNames()]);
  return catalogOf(records, pages, { ...(space.hostPages ? { hostPages: space.hostPages } : {}), ...options });
}

// How long a change waits for the index to have its pages as written, before the tags are read as they are
export const INDEX_WAIT_MS = 10_000;

/**
 * Waits until the index has the pages written as they are now (a space's
 * index catches up on its own, after the writes: SilverBullet's indexes each
 * page written a moment later): for each page, the tags the change took off
 * it gone from its records, those it gave it there, read again each time the
 * space tells a page taken in (`onIndexed`). At most INDEX_WAIT_MS (a tag the
 * index reads otherwise than the scanner does would wait for nothing: only
 * the tags the change made a difference to are looked at)
 */
export async function indexCaughtUp(space: Space, written: readonly { readonly page: string; readonly renamedTo?: string; tagChanges(): { readonly gone: readonly string[]; readonly added: readonly string[] } }[]): Promise<void> {
  const expected = written.flatMap((one) => {
    const { gone, added } = one.tagChanges();
    return gone.length || added.length ? [{ page: one.renamedTo ?? one.page, gone, added }] : [];
  });
  if (!expected.length) return;
  // (Told before each read is done: a page taken in while the records are read reads them again at once)
  let told = false;
  let wake: (() => void) | undefined;
  const stop = space.onIndexed(() => {
    told = true;
    wake?.();
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const until = new Promise<void>((resolve) => (timer = setTimeout(resolve, INDEX_WAIT_MS)));
  let late = false;
  void until.then(() => (late = true));
  try {
    while (!late) {
      told = false;
      if (await caughtUp(space, expected)) return;
      if (!told) await Promise.race([until, new Promise<void>((resolve) => (wake = resolve))]);
      wake = undefined;
    }
  } finally {
    stop();
    clearTimeout(timer);
  }
}

/** Whether the index has each page with the tags expected gone and added */
async function caughtUp(space: Space, expected: readonly { readonly page: string; readonly gone: readonly string[]; readonly added: readonly string[] }[]): Promise<boolean> {
  const byPage = new Map<string, Set<string>>();
  for (const record of await space.tagRecords()) {
    let set = byPage.get(record.page);
    if (!set) byPage.set(record.page, (set = new Set()));
    set.add(record.name);
  }
  return expected.every(({ page, gone, added }) => {
    const has = byPage.get(page) ?? new Set<string>();
    return gone.every((name) => !has.has(name)) && added.every((name) => has.has(name));
  });
}

/** How many pages use each tag */
export function pageCounts(catalog: Catalog): Map<string, number> {
  return new Map([...catalog.tags.values()].map((tag) => [tag.name, tag.pages.size]));
}

/** The pages using a tag (with `children`, or a tag under it), sorted */
export function pagesWith(catalog: Catalog, name: string, children: boolean): string[] {
  const pages = new Set<string>();
  for (const tag of catalog.tags.values()) if (matches(tag.name, name, children)) for (const page of tag.pages) pages.add(page);
  return [...pages].sort((a, b) => a.localeCompare(b));
}

/** The meta pages: SilverBullet's own (libraries, templates, the configuration), as the catalog read them */
export function metaPages(catalog: Catalog): Set<string> {
  return new Set(catalog.silverBullet);
}

/** The tags under a tag (not itself) */
export function subtagsOf(catalog: Catalog, name: string): string[] {
  return [...catalog.tags.keys()].filter((tag) => tag.startsWith(`${name}/`)).sort();
}
