// The pages module: the window's view by page. Left the pages as a tree by
// folder (a folder's box checks every page under it shown), a search of them
// by name and tags (`#a`, `-#a`: tags/query.ts, the index's tags of every
// context) and Untagged (pages using no tag), Check all shown; right the tags
// of the pages checked, as labels of mail are: each with how many of them have
// it, × to take it off them all (again: kept), a field adding tags to them
// all. Review changes… shows what changes. Tags are added into each page's
// frontmatter (those it has left out), taken off its frontmatter and its tag
// lines (a hashtag in its text stays: Remove tag takes it off).
//
// Its commands: Tag pages (the view), Page tags (the view, the page open
// checked). The tag picked in the view by tag: Add to pages… (the tag to add),
// Remove from pages… (the pages having it checked, the tag taken off).
import { metaPages } from "../core/catalog.ts";
import type { ModuleHost, TagsModule, WorkspaceHost } from "../core/module.ts";
import { counted, type Operation } from "../core/operation.ts";
import { inBatches } from "../../../shared/pages/batch.ts";
import { tagUses } from "../../../shared/pages/tags/edit.ts";
import { hashtagOf } from "../../../shared/markdown/inline.ts";
import { isMetaTag } from "../../../shared/pages/tags/names.ts";
import { isEmptyQuery, pageMatches, parsePageQuery } from "../tags/query.ts";
import { batch, type Signal, signal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import { Chips, ChipsField, suggestions, TagSearchField } from "../ui/chips.tsx";
import { pressed } from "../ui/dialog.tsx";
import { Checkbox } from "../ui/form.tsx";
import { ICONS } from "../ui/icons.ts";
import { PageTree, PageTreeView } from "../ui/pagetree.tsx";

export const VIEW = "pages";
export const TAG_PAGES_COMMAND = "Silverware Tags: Tag pages";
export const PAGE_TAGS_COMMAND = "Silverware Tags: Page tags";

type State = {
  readonly checked: readonly string[];
  readonly add: readonly string[];
  readonly remove: readonly string[];
  // The search as typed, and whether it shows the pages using no tag only
  readonly search: string;
  readonly untagged: boolean;
};

const listed = (names: readonly string[]) => names.map(hashtagOf).join(" ");

export function pagesOperation(pages: readonly string[], add: readonly string[], remove: readonly string[]): Operation {
  const parts = [...(add.length ? [`add ${listed(add)}`] : []), ...(remove.length ? [`remove ${listed(remove)}`] : [])].join(", ");
  const which = pages.length === 1 ? pages[0]! : counted(pages.length, "page");
  return {
    label: `Tags of ${which}: ${parts}`,
    pages: () => pages,
    // (Added first: a page whose tags cannot be read is left alone whichever is asked)
    change: (p) => p.tags.add(add).tags.remove(remove, { from: "pageTags" }),
    done: (pages, changes) => `Tags of ${pages === 1 ? which : counted(pages, "page")}: ${parts} (${counted(changes, "change")})`,
  };
}

const stateOf = (value: unknown): State => {
  const s = (value ?? {}) as Partial<State>;
  return { checked: s.checked ?? [], add: s.add ?? [], remove: s.remove ?? [], search: s.search ?? "", untagged: s.untagged ?? false };
};

type PageTags = { readonly own: readonly string[]; readonly text: readonly string[] };

/** The view by page, made as it is shown: its state its own from then on (signals), drawn by what its view reads */
class PagesView {
  private readonly state: Signal<State>;
  private readonly names: string[];
  // Each page's tags as read, for this showing of the view: its own (its frontmatter's and its tag lines'), and
  // those only in its text (a paragraph's, an item's…: shown apart, as this view does not change them)
  private readonly tagsOf = signal<ReadonlyMap<string, PageTags>>(new Map());
  // Every tag each page uses, as the index has them (any context)
  private readonly usedBy = new Map<string, string[]>();
  private readonly tree: PageTree;
  private readonly add: Chips;
  // Those of the tags asked to take off that none of the pages has as its own, said until the pages picked change
  private readonly dropped = signal<readonly string[]>([]);
  private reading = 0;

  constructor(
    private readonly module: ModuleHost,
    private readonly host: WorkspaceHost,
    given: unknown,
  ) {
    const { catalog } = host;
    const state = stateOf(given);
    this.state = signal(state);
    this.names = [...catalog.tags.keys()];
    // SilverBullet's meta pages (libraries, templates) left out, as its own tree's Pages leaves them
    const meta = metaPages(catalog);
    this.tree = new PageTree(
      catalog.pages.filter((page) => !meta.has(page) || state.checked.includes(page)),
      { checked: state.checked, changed: () => this.picked() },
    );
    for (const [name, info] of catalog.tags) for (const page of info.pages) (this.usedBy.get(page) ?? this.usedBy.set(page, []).get(page)!).push(name);
    this.add = new Chips(state.add, () => {
      this.keep({ add: this.add.chosen() });
      this.update();
    });
    this.filtered();
    this.picked();
  }

  private keep(next: Partial<State>): void {
    const state = { ...this.state.peek(), ...next };
    this.state.value = state;
    this.host.remember(state);
  }

  /** The search or Untagged changed: the tree shows the pages they find */
  private filtered(): void {
    const { usedBy } = this;
    const state = this.state.peek();
    const query = parsePageQuery(state.search);
    const on = state.untagged || !isEmptyQuery(query);
    this.tree.filter(on ? (page) => (!state.untagged || !usedBy.has(page)) && pageMatches(query, page, usedBy.get(page) ?? []) : undefined);
  }

  /** The pages checked changed: their tags read (those not read yet), shown */
  private picked(): void {
    const checked = this.tree.checked();
    const read = ++this.reading;
    batch(() => {
      if (checked.join("\n") !== this.state.peek().checked.join("\n")) this.dropped.value = [];
      this.keep({ checked });
      this.update();
    });
    const missing = checked.filter((page) => !this.tagsOf.peek().has(page));
    if (!missing.length) return;
    void (async () => {
      const found = new Map<string, PageTags>();
      // (A few at a time, as a plan reads them)
      await inBatches(missing, async (page) => {
        try {
          const uses = tagUses(await this.module.space.read(page));
          const own = [...new Set(uses.filter((use) => use.context === "page").map((use) => use.name))];
          const text = [...new Set(uses.map((use) => use.name))].filter((name) => !own.includes(name));
          found.set(page, { own, text });
        } catch {
          found.set(page, { own: [], text: [] });
        }
      });
      // (Kept whichever pages are checked by now; told only where these are still the ones checked)
      batch(() => {
        this.tagsOf.value = new Map([...this.tagsOf.peek(), ...found]);
        if (read === this.reading) this.update();
      });
    })();
  }

  /** How many of the pages checked, as read, have each tag as their own, and each only in their text (SilverBullet's own tags left out) */
  private counts(): { readonly read: readonly string[]; readonly own: Map<string, number>; readonly text: Map<string, number> } {
    const tagsOf = this.tagsOf.value;
    const read = this.state.value.checked.filter((page) => tagsOf.has(page));
    const own = new Map<string, number>();
    // (SilverBullet's own tags not offered to take off: a library's meta/library is how it is installed)
    for (const page of read) for (const tag of tagsOf.get(page)!.own) if (!isMetaTag(tag)) own.set(tag, (own.get(tag) ?? 0) + 1);
    // Those only in their text, on the pages not having them as their own
    const text = new Map<string, number>();
    for (const page of read) for (const tag of tagsOf.get(page)!.text) if (!isMetaTag(tag)) text.set(tag, (text.get(tag) ?? 0) + 1);
    return { read, own, text };
  }

  /** What is asked made to hold (a tag to take off that none of them has as its own dropped and said) */
  private update(): void {
    const { read, own } = this.counts();
    const state = this.state.peek();
    // A tag to take off that none of them has as its own (only in their text, a paragraph's hashtag) is no change: said, and dropped
    const notOwn = read.length === state.checked.length ? state.remove.filter((tag) => !own.has(tag)) : [];
    if (notOwn.length) {
      batch(() => {
        this.keep({ remove: state.remove.filter((tag) => own.has(tag)) });
        this.dropped.value = notOwn;
      });
    }
  }

  /** What the view shows as its state is now (its signals read here: drawn again as they change) */
  view(): ComponentChildren {
    const { tree } = this;
    const state = this.state.value;
    const pages = state.checked;
    const { read, own, text } = this.counts();
    const shown = tree.shown();
    const visible = new Set(shown);
    const checkedSet = new Set(pages);
    const hidden = pages.filter((page) => !visible.has(page)).length;
    const chips = [...own].sort(([a], [b]) => a.localeCompare(b)).map(([tag, count]) => {
      const off = state.remove.includes(tag);
      return (
        <span key={tag} class={off ? "swg-chip swg-removing" : "swg-chip"} data-testid="swg-chip" data-swg-chip={tag}>
          <span class="swg-chip-name">{hashtagOf(tag)}</span>
          {count < pages.length ? (
            <span class="swg-chip-count" data-testid="swg-chip-count" title={`On ${count} of the ${counted(pages.length, "page")}`}>
              {`${count}/${pages.length}`}
            </span>
          ) : null}
          <button
            class="swg-chip-remove" data-testid="swg-chip-remove"
            type="button"
            title={off ? `Keep ${hashtagOf(tag)}` : `Remove ${hashtagOf(tag)} from them`}
            aria-label={off ? `Keep ${hashtagOf(tag)}` : `Remove ${hashtagOf(tag)}`}
            dangerouslySetInnerHTML={{ __html: off ? ICONS.undo : ICONS.close }}
            onClick={pressed(() => {
              const remove = this.state.peek().remove;
              batch(() => {
                this.keep({ remove: off ? remove.filter((t) => t !== tag) : [...remove, tag] });
                this.update();
              });
            })}
          />
        </span>
      );
    });
    const changes = this.add.chosen().length + state.remove.length;
    return (
      <div class="swg-manager-body">
        <div class="swg-manager-tags">
          <TagSearchField
            value={state.search}
            placeholder="Search pages, #tag, -#tag"
            names={this.names}
            changed={(search) => {
              batch(() => {
                this.keep({ search });
                this.filtered();
              });
            }}
          />
          <div class="swg-page-filters">
            <Checkbox
              label="Untagged"
              title="Only the pages using no tag"
              checked={state.untagged}
              changed={(on) => {
                batch(() => {
                  this.keep({ untagged: on });
                  this.filtered();
                });
              }}
            />
            <span class="swg-note swg-shown" data-testid="swg-shown">{`${counted(shown.length, "page")} shown${hidden ? `, ${hidden} checked hidden by the search` : ""}`}</span>
            <button
              class="swg-button swg-check-shown" data-testid="swg-check-shown"
              type="button"
              disabled={!shown.length || shown.every((page) => checkedSet.has(page))}
              onClick={pressed(() => {
                tree.check(tree.shown(), true);
                this.picked();
              })}
            >
              Check all shown
            </button>
          </div>
          <div class="swg-tree-box-list">
            <PageTreeView tree={tree} />
          </div>
        </div>
        <div class="swg-detail swg-form">
          <h3 class="swg-detail-name" data-testid="swg-detail-name">{pages.length ? (pages.length === 1 ? pages[0]! : `${counted(pages.length, "page")} picked`) : "Pick pages"}</h3>
          <div class="swg-form-row">
            <span class="swg-form-label">Their tags</span>
            <div class="swg-chips swg-their-tags" data-testid="swg-their-tags" role="group" aria-label="Their tags">
              {chips.length ? chips : <span class="swg-empty">{!pages.length ? "Pick pages on the left: a folder picks every page under it." : read.length < pages.length ? "Reading their tags…" : "They have no tags of their own."}</span>}
            </div>
          </div>
          <div class="swg-form-row" hidden={!text.size}>
            <span class="swg-form-label">In their text</span>
            <div class="swg-chips swg-text-tags" data-testid="swg-text-tags" role="group" aria-label="In their text">
              {[...text]
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([tag, count]) => (
                  <span key={tag} class="swg-chip swg-chip-text" data-testid="swg-chip" data-swg-chip={tag}>
                    <span class="swg-chip-name">{hashtagOf(tag)}</span>
                    {count < pages.length ? (
                      <span class="swg-chip-count" data-testid="swg-chip-count" title={`In the text of ${count} of the ${counted(pages.length, "page")}`}>
                        {`${count}/${pages.length}`}
                      </span>
                    ) : null}
                  </span>
                ))}
            </div>
            <span class="swg-form-hint">Not changed here: Remove tag (By tag) takes them off the text.</span>
          </div>
          <div class="swg-form-row">
            <span class="swg-form-label">Add</span>
            <ChipsField chips={this.add} placeholder="Add a tag to them" suggest={(typed) => suggestions(this.names, typed)} kind="add" />
          </div>
          <div class="swg-actions" data-testid="swg-actions">
            <button
              class="swg-button swg-primary swg-review-changes" data-testid="swg-review-changes"
              type="button"
              disabled={!pages.length || !changes}
              onClick={pressed(() => {
                const toAdd = this.add.all();
                const now = this.state.peek();
                if (!now.checked.length || (!toAdd.length && !now.remove.length)) return;
                this.keep({ add: toAdd });
                this.host.review(pagesOperation(now.checked, toAdd, now.remove));
              })}
            >
              Review changes…
            </button>
          </div>
          <p class="swg-note" data-testid="swg-note" aria-live="polite">
            {this.dropped.value.length ? `${this.dropped.value.map(hashtagOf).join(" ")}: none of these pages has it as its own tag, only in their text (Remove tag takes it off the text).` : ""}
          </p>
        </div>
      </div>
    );
  }
}

export function pagesModule(module: ModuleHost): TagsModule {
  return {
    views: () => [
      {
        id: VIEW,
        label: "By page",
        open: (host, state) => {
          const view = new PagesView(module, host, state);
          return () => view.view();
        },
        // Applied: the same pages checked, nothing to change
        applied: (state) => ({ ...stateOf(state), add: [], remove: [] }),
      },
    ],
    commands: () => [
      { name: TAG_PAGES_COMMAND, run: () => module.open(VIEW) },
      {
        name: PAGE_TAGS_COMMAND,
        run: async () => {
          const page = await module.space.currentPage();
          await module.open(VIEW, page ? { checked: [page] } : undefined);
        },
      },
    ],
    tagActions: () => [
      { id: "pages.add", label: "Add to pages…", run: (tag, host) => host.show(VIEW, { add: [tag] }) },
      {
        id: "pages.remove",
        label: "Remove from pages…",
        // Where it is a page's own tag somewhere
        when: (tag, catalog) => !!catalog.tags.get(tag)?.byContext.get("page")?.size,
        run: (tag, host) => host.show(VIEW, { checked: [...host.catalog.tags.get(tag)!.byContext.get("page")!].sort((a, b) => a.localeCompare(b)), remove: [tag] }),
      },
    ],
  };
}
