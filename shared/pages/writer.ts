// The page writer: the one place that knows how anything is written in a
// page. A plugin gives it changes in the model's terms (changes.ts) and gets
// back what happened; it never sees a page's text. Two steps:
//
// - `plan`: each page read, how it was read kept (its text, compared again
//   before writing), its new text made in memory; a summary (how many
//   changes), a preview of lines ready to show, the pages left alone and why.
//   Nothing written.
// - `apply`: page by page, each where it is still as read (the page open in
//   the editor through the editor: one edit, one undo step there; another
//   through the space), the rest left and reported.
//
// Undo is a plan too (`planUndo`): each page written back where it is still
// as `apply` left it. A page made is taken out again only as it was made, a
// page removed made again only where its name is still free: its text kept
// by the writer, so nothing removed is lost while its report is. The texts stay here, out of what the plugin is given
// (`texts`): a plan's pages show themselves (`preview`) and nothing more.
import type { DocumentWriter, Editor, Platform, Space } from "../platform.ts";
import { inBatches, type Progress } from "./batch.ts";
import type { Changes, PageChange, PageEntry } from "./changes.ts";
import { type DiffRun, diffLines, minimalEdit } from "./diff.ts";
import { type WriterOptions, written } from "./parts.ts";
import { type EditResult, type TagUse, tagUses } from "./tags/edit.ts";

export type { Progress } from "./batch.ts";
import type { Skip } from "../store.ts";

export type { WriterOptions } from "./parts.ts";

/**
 * A page left alone, why (shared/store.ts): `changed` since it was read (an
 * undo: since it was written), `missing` (it could not be read), `refused`
 * (the changes cannot be made there, or the space cannot: a name taken, a form
 * not read, a page open)
 */
export type Skipped = Skip & { readonly page: string };

/** A page as a plan would change it: what it shows of itself */
export type PlannedPage = {
  readonly page: string;
  // Its new name, where it is renamed
  readonly renamedTo?: string;
  // Made by the plan (none of its name there), or taken out of the space
  readonly created?: true;
  readonly removed?: true;
  // How many things change on it (each tag, each property)
  readonly changes: number;
  // The tags it has no more and those it has now, as an index would read them (what to wait for), made as asked
  tagChanges(): { readonly gone: readonly string[]; readonly added: readonly string[] };
  // The lines changed, before and after, ready to show
  preview(): readonly DiffRun[];
};

export type PagePlan = {
  readonly pages: readonly PlannedPage[];
  readonly skipped: readonly Skipped[];
  // The report this plan undoes (made by `planUndo`)
  readonly undoes?: ApplyReport;
};

/** What `apply` did: the pages written, those left and why */
export type ApplyReport = {
  readonly written: readonly PlannedPage[];
  readonly skipped: readonly Skipped[];
  // The report it undoes, where its plan was an undo
  readonly undoes?: ApplyReport;
};

/** A page as read, as a plan's `leaveAlone` asks about it */
export type PageRead = { readonly name: string; tagUses(): readonly TagUse[] };

export type PlanOptions = {
  readonly progress?: Progress;
  // Why a page is left alone whatever the changes would do (a meta page, protected); undefined: it is not
  readonly leaveAlone?: (page: PageRead) => string | undefined;
  // The page open in the editor, changed since it was read, planned anew on its text as it is then and written,
  // not left: writes one after another, each built on the one before (a table's: Enter, Tab), where one left would
  // lose an edit. A page not open, or renamed, keeps the check
  readonly replanOpenPage?: boolean;
};

export interface PageWriter {
  plan(changes: Changes, options?: PlanOptions): Promise<PagePlan>;
  apply(plan: PagePlan, options?: { readonly progress?: Progress }): Promise<ApplyReport>;
  /** Planned and applied at once, no preview (a value changed in a cell) */
  write(changes: Changes, options?: PlanOptions): Promise<ApplyReport>;
  /** What `report` wrote, put back where each page is still as it left it */
  planUndo(report: ApplyReport, options?: { readonly progress?: Progress }): Promise<PagePlan>;
  /**
   * The text a page of `report` had before `report` removed it (undefined: it
   * removed none so): where its undo cannot make it again, the one copy of it
   * left, for the plugin to give the user
   */
  removedText(report: ApplyReport, page: string): string | undefined;
}

// A planned page's texts, kept by the writer that planned it (a plugin has one writer): the plugin is given
// the page, never them; undefined: no page (before it is made, after it is removed); `changes`: kept to plan it
// anew where it is open and changed (PlanOptions.replanOpenPage)
// A page planned anew where it is open (replanOpenPage): its changes, and what the plan asked of its pages (leaveAlone)
type Texts = { readonly before: string | undefined; readonly after: string | undefined; readonly changes?: readonly PageChange[]; readonly leaveAlone?: PlanOptions["leaveAlone"] };

function planned(texts: WeakMap<PlannedPage, Texts>, page: string, changes: number, own: Texts, renamedTo?: string): PlannedPage {
  const kind = own.before === undefined ? { created: true as const } : own.after === undefined ? { removed: true as const } : {};
  let tags: ReturnType<PlannedPage["tagChanges"]> | undefined;
  const tagChanges = () => {
    if (tags) return tags;
    const names = (text: string) => new Set(tagUses(text).map((use) => use.name));
    const was = names(own.before ?? "");
    const now = names(own.after ?? "");
    return (tags = { gone: [...was].filter((name) => !now.has(name)), added: [...now].filter((name) => !was.has(name)) });
  };
  const one: PlannedPage = { page, ...(renamedTo === undefined ? {} : { renamedTo }), ...kind, changes, tagChanges, preview: () => diffLines(own.before ?? "", own.after ?? "") };
  texts.set(one, own);
  return one;
}

const reasonOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Why a page changed meanwhile is left: since it was read, or (an undo) since it was written */
const changedReason = (plan: PagePlan) => (plan.undoes ? "changed since it was written: left as it is" : "changed since it was read: left alone");

/** A page's changes applied in turn: its new text and how many changed, or the first problem */
async function changedPage(text: string, changes: readonly PageChange[], options: WriterOptions): Promise<EditResult> {
  let result: EditResult = { text, changes: 0 };
  for (const change of changes) {
    const next = await written(result.text, change, options);
    if (next.problem) return next;
    result = { text: next.text, changes: result.changes + next.changes };
  }
  return result;
}

/** The writer over the platform's editor (the page open in it) and space (every other page) */
/** What the page writer reads through (the platform's editor and space) and writes through (the binding's `DocumentWriter`, handed to it alone) */
export type WritingPlatform = Pick<Platform, "editor" | "space"> & { readonly writer: DocumentWriter };

export function pageWriter(platform: WritingPlatform, options: WriterOptions = {}): PageWriter {
  const { editor, space, writer } = platform;
  const texts = new WeakMap<PlannedPage, Texts>();
  const isOpen = async (page: string) => {
    try {
      return (await editor.documentName()) === page;
    } catch {
      return false;
    }
  };
  const read = async (page: string) => (await isOpen(page) ? String(await editor.text()) : String(await space.read(page)));
  // Whether a page of the name is in the space, whatever its case (a disk that ignores case would write over it), asked
  // once per plan: the space's list
  const names = () => {
    let listed: Promise<ReadonlySet<string>> | undefined;
    return async (page: string) => (await (listed ??= Promise.resolve(space.list()).then((all) => new Set(all.map((one) => one.toLowerCase()))))).has(page.toLowerCase());
  };
  const writeText = (page: string, before: string, after: string) => writeIfAsRead(editor, space, writer, isOpen, page, before, after);

  const plan = async (changes: Changes, planOptions: PlanOptions = {}): Promise<PagePlan> => {
    const exists = names();
    const outcomes = await inBatches(
      changes,
      async (entry: PageEntry): Promise<PlannedPage | Skipped | undefined> => {
        const { page } = entry;
        if (entry.create) {
          if (entry.remove || entry.renameTo !== undefined) return { page, cause: "refused", reason: "a page made is neither renamed nor removed in the same changes" };
          if (await exists(page)) return { page, cause: "refused", reason: "exists already: left alone" };
          let result: EditResult;
          try {
            result = await changedPage("", entry.changes, options);
          } catch (e) {
            return { page, cause: "refused", reason: `its edit failed (${reasonOf(e)})` };
          }
          if (result.problem) return { page, cause: "refused", reason: result.problem };
          return planned(texts, page, result.changes + 1, { before: undefined, after: result.text });
        }
        let before: string;
        try {
          before = await read(page);
        } catch (e) {
          return { page, cause: "missing", reason: `could not be read (${reasonOf(e)})` };
        }
        if (entry.remove) {
          if (entry.changes.length || entry.renameTo !== undefined) return { page, cause: "refused", reason: "a page removed is changed no further in the same changes" };
          if (await isOpen(page)) return { page, cause: "refused", reason: "open in the editor: open another page first" };
          const left = planOptions.leaveAlone?.({ name: page, tagUses: () => tagUses(before) });
          if (left) return { page, cause: "refused", reason: left };
          return planned(texts, page, 1, { before, after: undefined });
        }
        // (Told by its text as it is now: an index may not have caught up with it)
        const left = planOptions.leaveAlone?.({ name: page, tagUses: () => tagUses(before) });
        if (left) return { page, cause: "refused", reason: left };
        let result: EditResult;
        try {
          result = await changedPage(before, entry.changes, options);
        } catch (e) {
          return { page, cause: "refused", reason: `its edit failed (${reasonOf(e)}): left alone` };
        }
        if (result.problem) return { page, cause: "refused", reason: result.problem };
        const renamed = entry.renameTo !== undefined && entry.renameTo !== page;
        if (!renamed && (!result.changes || result.text === before)) return undefined;
        // (Only the page open as it is planned: one read from the space keeps the check, opened since or not)
        const anew = planOptions.replanOpenPage && !renamed && (await isOpen(page)) ? { changes: entry.changes, ...(planOptions.leaveAlone ? { leaveAlone: planOptions.leaveAlone } : {}) } : {};
        return planned(texts, page, result.changes + (renamed ? 1 : 0), { before, after: result.text, ...anew }, renamed ? entry.renameTo : undefined);
      },
      planOptions.progress,
    );
    return { pages: outcomes.filter(isPlanned), skipped: outcomes.filter(isSkipped) };
  };

  // The open page, changed since it was planned, its changes planned anew on its text now and written (reported as
  // so written: Undo puts back what this wrote); changed again meanwhile, or the changes not made on it: left, said
  const plannedAnew = async (page: string, own: Texts & { readonly changes: readonly PageChange[] }, toApply: PagePlan): Promise<PlannedPage | Skipped> => {
    const now = String(await editor.text());
    // (Asked again of the page as it is now, as the plan asked it of the page it read)
    const left = own.leaveAlone?.({ name: page, tagUses: () => tagUses(now) });
    if (left) return { page, cause: "refused", reason: left };
    let result: EditResult;
    try {
      result = await changedPage(now, own.changes, options);
    } catch (e) {
      return { page, cause: "refused", reason: `its edit failed (${reasonOf(e)}): left alone` };
    }
    // (Its changes not made on the page as it changed since: changed, as a page that was not planned anew)
    if (result.problem) return { page, cause: "changed", reason: result.problem };
    // (The page already as its changes would make it: none written, none to undo)
    if (result.text === now) return planned(texts, page, 0, { before: now, after: now });
    const again = planned(texts, page, result.changes, { before: now, after: result.text });
    return (await writeText(page, now, result.text)) === "written" ? again : { page, cause: "changed", reason: changedReason(toApply) };
  };

  const apply = async (toApply: PagePlan, applyOptions: { readonly progress?: Progress } = {}): Promise<ApplyReport> => {
    // The space's list read once as the apply starts, not once per page made (an undo making 2,000 pages listed the space
    // 2,000 times); a page made meanwhile by another is still never written over: asked as the apply starts; one this apply
    // made counted in
    const exists = names();
    const made = new Set<string>();
    const outcomes = await inBatches(
      toApply.pages,
      async (one): Promise<PlannedPage | Skipped> => {
        const own = texts.get(one);
        if (!own) return { page: one.page, cause: "refused", reason: "not planned by this writer: left alone" };
        try {
          if (own.before === undefined) {
            // Made only where its name is still free (asked now: a page made meanwhile is never written over)
            const name = one.page.toLowerCase();
            if (made.has(name) || (await exists(one.page))) return { page: one.page, cause: "refused", reason: toApply.undoes ? "its name was taken since it was removed: left as it is" : "exists already: left alone" };
            made.add(name);
            await writer.write(one.page, own.after!);
            return one;
          }
          if (own.after === undefined) {
            if (!space.remove) return { page: one.page, cause: "refused", reason: "this space cannot remove pages: left alone" };
            // (The editor holding it would write it back: in SilverBullet a page made again, or a sync conflict)
            if (await isOpen(one.page)) return { page: one.page, cause: "refused", reason: "open in the editor: open another page first" };
            if ((await read(one.page)) !== own.before) return { page: one.page, cause: "changed", reason: changedReason(toApply) };
            await space.remove(one.page);
            return one;
          }
          let page = one.page;
          if (one.renamedTo !== undefined) {
            // (Renamed first only where it is still as read, so a page changed meanwhile is neither renamed nor written)
            if ((await read(page)) !== own.before) return { page, cause: "changed", reason: changedReason(toApply) };
            if (!space.rename) return { page, cause: "refused", reason: "this space cannot rename pages: left alone" };
            const { problem } = await space.rename(page, one.renamedTo);
            if (problem) return { page, cause: "refused", reason: `could not be renamed (${problem})` };
            page = one.renamedTo;
          }
          const written = own.before === own.after ? "written" : await writeText(page, own.before, own.after);
          if (written === "written") return one;
          if (own.changes && (await isOpen(page))) return await plannedAnew(page, { ...own, changes: own.changes }, toApply);
          if (one.renamedTo === undefined) return { page: one.page, cause: "changed", reason: changedReason(toApply) };
          // Renamed, its text changed by the rename itself (a link to itself followed): the name is written, its
          // content left, and so it is reported, so that Undo can give the name back
          const now = await read(page);
          return planned(texts, one.page, 1, { before: now, after: now }, one.renamedTo);
        } catch (e) {
          return { page: one.page, cause: "refused", reason: `could not be written (${reasonOf(e)})` };
        }
      },
      applyOptions.progress,
    );
    return {
      written: outcomes.filter(isPlanned),
      skipped: [...toApply.skipped, ...outcomes.filter(isSkipped)],
      ...(toApply.undoes ? { undoes: toApply.undoes } : {}),
    };
  };

  const planUndo = async (report: ApplyReport, undoOptions: { readonly progress?: Progress } = {}): Promise<PagePlan> => {
    const outcomes = await inBatches(
      report.written,
      async (one): Promise<PlannedPage | Skipped> => {
        const own = texts.get(one);
        // Where it is now: under its new name where it was renamed
        const page = one.renamedTo ?? one.page;
        if (!own) return { page, cause: "refused", reason: "not written by this writer: left as it is" };
        // A page removed made again (where its name is free as it is applied)
        if (own.after === undefined) return planned(texts, page, one.changes, { before: undefined, after: own.before });
        let now: string;
        try {
          now = await read(page);
        } catch (e) {
          return { page, cause: "missing", reason: `could not be read (${reasonOf(e)})` };
        }
        if (now !== own.after) return { page, cause: "changed", reason: "changed since it was written: left as it is" };
        return planned(texts, page, one.changes, { before: own.after, after: own.before }, one.renamedTo === undefined ? undefined : one.page);
      },
      undoOptions.progress,
    );
    return { pages: outcomes.filter(isPlanned), skipped: outcomes.filter(isSkipped), undoes: report };
  };

  return {
    plan,
    apply,
    write: async (changes, planOptions) => apply(await plan(changes, planOptions)),
    planUndo,
    removedText: (report, page) => {
      const one = report.written.find((written) => written.page === page);
      const own = one && texts.get(one);
      return own && own.after === undefined ? own.before : undefined;
    },
  };
}

const isPlanned = (outcome: PlannedPage | Skipped | undefined): outcome is PlannedPage => !!outcome && "changes" in outcome;
const isSkipped = (outcome: PlannedPage | Skipped | undefined): outcome is Skipped => !!outcome && "reason" in outcome;

/**
 * A page's text written where it is still `before` (else "changed", nothing
 * written): the page open in the editor through it, as one edit (never its
 * file, which the platform would take for a change made elsewhere: in
 * SilverBullet a sync conflict), another through the space
 */
async function writeIfAsRead(editor: Editor, space: Space, writer: DocumentWriter, isOpen: (page: string) => Promise<boolean>, page: string, before: string, after: string): Promise<"written" | "changed"> {
  if (await isOpen(page)) {
    const now = String(await editor.text());
    if (now !== before) return "changed";
    const edit = minimalEdit(now, after);
    if (edit) await writer.replace(edit.from, edit.to, edit.insert);
    return "written";
  }
  let now: string;
  try {
    now = String(await space.read(page));
  } catch {
    return "changed";
  }
  if (now !== before) return "changed";
  await writer.write(page, after);
  return "written";
}
