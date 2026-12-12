// The one window of Silverware Tags: its views as tabs at the top (by tags,
// the core's; the modules' beside it: by pages), and a change's review in the
// same window, in place of the view it came from (Back to it, Esc too; Apply
// writes it and goes back, the tags read anew). Nothing opens over it.
//
// By tags: left the tags of the space as a tree by "/" (each with the pages
// using it; a search cuts it to the tags holding what is typed; ↑ ↓ → ←),
// right the tag picked: its name (a module's field renaming it), where it is
// used, the modules' actions, its pages (each opening it).
//
// Drawn by Preact once, in Silverware Core's dialog, from its state (signals its
// parts read: a change drawn by itself; docs/silverware-preact.md, *State in an
// island*): a view shown anew (a tab, Back, a change applied) is drawn anew, as
// it was made anew before; within it, every element still there is kept (the
// tree's rows as it is searched or walked by keys).
import { ElementRefs } from "../../../shared/elementrefs.ts";
import { type Catalog, pageCounts, pagesWith, subtagsOf, type TagInfo } from "../core/catalog.ts";
import type { NameMark, TagAction, TagParts, TagsAction, View, WorkspaceHost } from "../core/module.ts";
import { counted, type Operation } from "../core/operation.ts";
import type { Applied, Plan, Progress } from "../core/plan.ts";
import { hashtagOf } from "../../../shared/markdown/inline.ts";
import { cleanName, isMetaTag, validateName } from "../../../shared/pages/tags/names.ts";
import { filterTree, type TagNode, tagTree } from "../tags/tree.ts";
import { batch, signal } from "@preact/signals";
import { type ComponentChildren, Fragment } from "preact";
import type { Dialog } from "silverware-core";
import { afterDrawn } from "../../../shared/afterdrawn.ts";
import { escapeMarkup } from "../../../shared/icons.tsx";
import { Buttons, openDialog, pressed } from "./dialog.tsx";
import { ICONS } from "./icons.ts";
import { suggestions, TagField } from "./chips.tsx";
import { Checkbox, Choice, Labelled, Note } from "./form.tsx";
import { ReviewList } from "./review.tsx";
import { errorText } from "../../../shared/errors.ts";

export type WorkspaceOptions = {
  readonly catalog: () => Promise<Catalog>;
  // The modules' views (beside the tags')
  readonly views: () => readonly View[];
  // The modules' parts of the tag picked, in their order
  readonly tagParts: (tag: string, host: WorkspaceHost) => readonly TagParts[];
  // The modules' actions on a tag, and on several picked together, in their order
  readonly tagActions: () => readonly TagAction[];
  readonly tagsActions: () => readonly TagsAction[];
  readonly navigate: (page: string) => unknown;
  readonly plan: (operation: Operation, progress: Progress) => Promise<Plan>;
  // Applied, kept for Undo and said
  readonly apply: (plan: Plan, progress: Progress, waiting?: () => void) => Promise<Applied>;
  // The last change to undo, while there is one
  readonly undo: () => { readonly label: string; readonly run: () => Promise<void> } | undefined;
  // Whether SilverBullet's own tags are shown, apart (Tags | Meta); else they are left out (the setting protecting meta pages)
  readonly metaApart: boolean;
  // The settings dialog, where there is one: a gear in the window's foot
  readonly settings?: () => void;
};

// What a context is called where a tag is used (SilverBullet's `parent`): of several pages, of one
const CONTEXTS: Readonly<Record<string, string>> = { page: "pages", item: "items", task: "tasks", table: "tables", header: "headings", paragraph: "paragraphs", data: "data" };
const CONTEXT: Readonly<Record<string, string>> = { page: "page", item: "item", task: "task", table: "table", header: "heading", paragraph: "paragraph", data: "data" };

// A tag's pages listed at first (the rest at a click)
const PAGES_SHOWN = 100;

/** A tag's item's id in the tree, its active descendant where picked (a tag's name holds no space; encoded, any other character) */
const tagItemId = (tag: string) => `swg-tag-item-${encodeURIComponent(tag)}`;

export const TAGS_VIEW = "tags";

// How long after it opens the window takes its focus back from what takes it (keepFocus)
const KEEP_FOCUS_MS = 500;

/**
 * The review shown: its operation, its plan once read (else how far reading it is, or why it failed), its pages being
 * written; each change of it a new one of the same `id` (the review it is, counted up)
 */
type Reviewing = {
  readonly id: number;
  readonly operation: Operation;
  readonly applying: boolean;
  readonly plan?: Plan;
  readonly reading?: { readonly done: number; readonly of: number };
  readonly failed?: string;
  // Apply's text while it writes (and after a failure)
  readonly applyText?: string;
};

/** An action on the tags picked together asking for a tag's name first: it, the name typed, what is wrong with it (its id counted up: each asking a field of its own) */
type Asking = { readonly id: number; readonly action: TagsAction; readonly name: string; readonly problem?: string };

export class Workspace {
  // What it focuses or scrolls to once drawn, by key (shared/elementrefs.ts): the tag's name, the view's field, the body,
  // a tag of the tree, the review's options, Apply and Back, the name asked for
  private readonly elements = new ElementRefs();
  // The mark of the element in the place of a tag's name
  private readonly nameMark: NameMark = { attrs: { "data-swg-name": "" }, field: this.elements.ref("name") };
  private dialog: Dialog | undefined;
  private readonly catalog = signal<Catalog | undefined>(undefined);
  private readonly view = signal(TAGS_VIEW);
  // The modules' views, as read as a view was last shown
  private readonly views = signal<readonly View[]>([]);
  // What the view shown is at (`remember`): given back to it when it is shown again
  private state: unknown;
  // The review shown, and whether its pages are being written
  private readonly reviewing = signal<Reviewing | undefined>(undefined);
  private reviews = 0;
  // The tags' view as it was left
  private readonly picked = signal<string | undefined>(undefined);
  // Several tags picked together (Ctrl or Shift and a click): two or more, else the one picked alone
  private readonly chosen = signal<ReadonlySet<string>>(new Set());
  private readonly opened = signal<ReadonlySet<string>>(new Set());
  private readonly query = signal("");
  // Whether the tags' view shows SilverBullet's own tags (meta and under it), apart from the others as its tree shows meta pages
  private readonly meta = signal(false);
  // What the body shows drawn anew from here (a view shown, a review): its key, counted up
  private readonly shown = signal(0);
  // A module's view shown: what it draws (its own state's signals read as it does)
  private readonly drawView = signal<(() => ComponentChildren) | undefined>(undefined);
  // The tags as a tree, for this showing of the tags' view, and a level's pages counted once in it
  private readonly tree = signal<readonly TagNode[]>([]);
  private levelCounts = new Map<string, number>();
  // Failures said at the top of the window (the latest first) until another view or review is shown
  private readonly failures = signal<readonly { readonly id: number; readonly text: string }[]>([]);
  private failed = 0;
  private readonly asking = signal<Asking | undefined>(undefined);
  private asked = 0;
  // The tag's detail drawn anew from here (a tag picked, the tags picked changed, the search typed), as it was made
  // anew each time: its key, counted up
  private readonly detailShown = signal(0);
  // The tag whose pages are listed all (Show all), until another is shown
  private readonly allPagesOf = signal<string | undefined>(undefined);

  constructor(
    private readonly doc: Document,
    private readonly options: WorkspaceOptions,
  ) {}

  get isOpen(): boolean {
    return !!this.dialog;
  }

  /** The window opened at a view (or brought to it); "tags" with a tag's name shows that tag */
  async show(view = TAGS_VIEW, state?: unknown): Promise<void> {
    // (A change being written stays shown until it is: the panel, a command or Undo would take its place meanwhile)
    if (this.reviewing.peek()?.applying) return;
    const catalog = await this.options.catalog();
    // (Apply clicked meanwhile)
    if (this.reviewing.peek()?.applying) return;
    // The tags' view at a tag: its name, or { tag, focus: "name" } with the field of its name focused
    const at = view === TAGS_VIEW ? (typeof state === "string" ? { tag: state } : ((state ?? {}) as { tag?: string; focus?: string })) : {};
    batch(() => {
      this.catalog.value = catalog;
      this.reviewing.value = undefined;
      if (at.tag) {
        this.picked.value = at.tag;
        this.query.value = "";
        // A meta tag (from the panel's Meta) shown among SilverBullet's own
        this.meta.value = isMetaTag(at.tag);
      }
      this.go(view, view === TAGS_VIEW ? undefined : state, false);
    });
    const opened = !this.dialog;
    this.opening();
    const focus = () => (at.focus === "name" ? this.focusName() : this.focusView());
    // (Opened: drawn at once, its field there to focus now; else once the view shown anew is drawn)
    if (opened) focus();
    else afterDrawn(focus);
    this.keepFocus(focus);
  }

  /**
   * The focus taken back where something outside takes it right after the
   * window opened from it: SilverBullet's navigator focuses its own filter field
   * once the key (F2) it handed over is handled, which left the window's keys to
   * the navigator
   */
  private keepFocus(focus: () => void): void {
    const win = this.doc.defaultView;
    const dialog = this.dialog;
    if (!win || !dialog) return;
    const taken = () => {
      if (this.dialog === dialog && !dialog.element.contains(this.doc.activeElement)) focus();
    };
    this.doc.addEventListener("focusin", taken, true);
    win.setTimeout(() => this.doc.removeEventListener("focusin", taken, true), KEEP_FOCUS_MS);
  }

  /** The window opened at an operation's review, the tags' view (at `tag`) under it for Back */
  async showReview(operation: Operation, tag?: string): Promise<void> {
    if (this.reviewing.peek()?.applying) return;
    await this.show(TAGS_VIEW, tag);
    if (this.reviewing.peek()?.applying) return;
    await this.review(operation);
  }

  /** The dialog made, where it is not open yet: drawn once, its parts by the state they read */
  private opening(): void {
    if (this.dialog) return;
    this.dialog = openDialog(this.doc, {
      title: "Tags",
      className: "swg-workspace",
      // The views' tabs, hidden where there is one view alone and while a review shows
      bar: <WorkspaceBar workspace={this} />,
      content: (
        <div class="swg-workspace-body" ref={this.elements.ref("body")}>
          <WorkspaceBody workspace={this} />
        </div>
      ),
      footer: <WorkspaceFoot workspace={this} />,
      // Esc in a review goes back to the view it came from; while its pages are written, nothing
      dismiss: () => {
        const reviewing = this.reviewing.peek();
        if (!reviewing) return true;
        if (!reviewing.applying) this.back();
        return false;
      },
      closed: () => {
        this.dialog = undefined;
        this.reviewing.value = undefined;
      },
    });
  }

  close(): void {
    this.dialog?.close();
  }

  private host(): WorkspaceHost {
    return {
      doc: this.doc,
      catalog: this.catalog.peek()!,
      review: (operation) => void this.review(operation),
      show: (view, state) => {
        this.go(view, state);
      },
      pick: (tag) => {
        this.picked.value = tag;
        this.go(TAGS_VIEW);
      },
      navigate: (page) => {
        this.close();
        void this.options.navigate(page);
      },
      remember: (state) => {
        this.state = state;
      },
    };
  }

  /** A view shown, made anew; the focus in it once it is drawn (`focus`, unless its opening focuses it) */
  private go(view: string, state?: unknown, focus = true): void {
    const views = this.options.views();
    const shown = view === TAGS_VIEW || views.some((v) => v.id === view) ? view : TAGS_VIEW;
    batch(() => {
      this.views.value = views;
      this.view.value = shown;
      this.state = state;
      this.reviewing.value = undefined;
      this.failures.value = [];
      this.asking.value = undefined;
      this.shown.value++;
      this.drawView.value = undefined;
      if (shown === TAGS_VIEW) this.tagsShown();
      else this.drawView.value = views.find((v) => v.id === shown)!.open(this.host(), state);
    });
    if (focus) afterDrawn(() => this.focusView());
  }

  /** The views' tabs (By tag, the modules'): a bar hidden where there is no other view, and while a review shows */
  drawBar(): ComponentChildren {
    const views = this.views.value;
    const view = this.view.value;
    return (
      <div class="swg-views" role="tablist" hidden={!views.length || !!this.reviewing.value}>
        {[{ id: TAGS_VIEW, label: "By tag" }, ...views].map((one) => (
          <button key={one.id} class="swg-view-tab" type="button" role="tab" aria-selected={one.id === view} data-swg-view={one.id} onClick={pressed(() => this.go(one.id))}>
            {one.label}
          </button>
        ))}
      </div>
    );
  }

  drawBody(): ComponentChildren {
    const reviewing = this.reviewing.value;
    const drawView = this.drawView.value;
    return (
      <Fragment key={this.shown.value}>
        {this.failures.value.map((failure) => (
          <p key={failure.id} class="swg-error">
            {failure.text}
          </p>
        ))}
        {reviewing ? this.reviewDrawn(reviewing) : this.view.value === TAGS_VIEW ? this.tagsView() : drawView?.()}
      </Fragment>
    );
  }

  /** A failure said at the top of the window */
  private fail(text: string): void {
    this.failures.value = [{ id: ++this.failed, text }, ...this.failures.peek()];
  }

  drawFoot(): ComponentChildren {
    const reviewing = this.reviewing.value;
    if (reviewing) {
      const plan = reviewing.plan;
      return (
        <div class="swg-foot-row">
          <Buttons key="review">
            <button class="swg-button swg-back" data-testid="swg-back" ref={this.elements.ref("back")} type="button" disabled={reviewing.applying} onClick={pressed(() => this.back())}>
              Back
            </button>
            {plan ? (
              <>
                <span class="swg-spacer" />
                <button class="swg-button swg-primary swg-apply" data-testid="swg-apply" ref={this.elements.ref("apply")} type="button" disabled={reviewing.applying || !plan.pages.length} onClick={pressed(() => void this.apply(reviewing.id))}>
                  {reviewing.applyText ?? `Apply to ${counted(plan.pages.length, "page")}`}
                </button>
              </>
            ) : null}
          </Buttons>
        </div>
      );
    }
    // (Read as the view is shown: a change applied, or undone, shows a view anew)
    void this.shown.value;
    const undo = this.options.undo();
    const settings = this.options.settings;
    return (
      <div class="swg-foot-row">
        <Buttons key="view">
          {undo ? (
            <button
              class="swg-button swg-undo"
              data-testid="swg-undo"
              type="button"
              title={`Undo: ${undo.label}`}
              aria-label={`Undo: ${undo.label}`}
              // (Its icon, then its text: as one markup, the label escaped)
              dangerouslySetInnerHTML={{ __html: `${ICONS.undo} Undo: ${escapeMarkup(undo.label)}` }}
              // Its review in the window, as any change's
              onClick={pressed(() => void undo.run())}
            />
          ) : null}
          <span class="swg-spacer" />
          {settings ? <button class="swg-button swg-settings-open" data-testid="swg-button" type="button" title="Silverware Tags settings" aria-label="Silverware Tags settings" dangerouslySetInnerHTML={{ __html: ICONS.gear }} onClick={pressed(() => settings())} /> : null}
          <button class="swg-button" data-testid="swg-button" type="button" onClick={pressed(() => this.close())}>
            Close
          </button>
        </Buttons>
      </div>
    );
  }

  /** The field of the tag's name focused, its text selected (a module's part in the name's place) */
  private focusName(): void {
    const field = this.elements.focus("name");
    if (field instanceof HTMLInputElement) field.select();
  }

  /** The view's field focused: the one it marks (`data-swg-focus`: the tags' search, a view's), else its first */
  private focusView(): void {
    const body = this.elements.get("body");
    (body?.querySelector<HTMLElement>("[data-swg-focus]") ?? body?.querySelector<HTMLElement>("input"))?.focus({ preventScroll: true });
  }

  // ---- The review

  /** The review shown changed, where it is still the one shown */
  private changeReview(id: number, change: Partial<Reviewing>): boolean {
    const now = this.reviewing.peek();
    if (now?.id !== id) return false;
    this.reviewing.value = { ...now, ...change };
    return true;
  }

  /** The operation's changes shown in place of the view: read first (counted), then each page's lines; `chose` the label of the choice that made it, focused again */
  private async review(operation: Operation, chose?: string): Promise<void> {
    const id = ++this.reviews;
    batch(() => {
      this.reviewing.value = { id, operation, applying: false };
      this.failures.value = [];
      this.asking.value = undefined;
      this.shown.value++;
    });
    let plan: Plan;
    try {
      plan = await this.options.plan(operation, (done, of) => void this.changeReview(id, { reading: { done, of } }));
    } catch (e) {
      // (A custom operation's pages failing): said in the review, Back to the view
      this.changeReview(id, { failed: errorText(e) });
      return;
    }
    // (Gone back, or another review asked for, meanwhile)
    if (!this.changeReview(id, { plan })) return;
    // A choice made from the keyboard keeps its place: its control focused again, else Apply (Back where nothing changes)
    afterDrawn(() => {
      const at = chose === undefined ? -1 : (operation.options ?? []).findIndex((option) => option.label === chose);
      // (The option's control, a choice's chosen one first)
      const again = at < 0 ? undefined : this.elements.get("review-options")?.children[at]?.querySelector<HTMLElement>("select, input:checked, input");
      (again ?? this.elements.get(plan.pages.length ? "apply" : "back"))?.focus({ preventScroll: true });
    });
  }

  /** The review as it is: reading its pages (or why it could not), or its changes with their choices */
  private reviewDrawn(reviewing: Reviewing): ComponentChildren {
    const { operation, plan } = reviewing;
    const title = (
      <h3 class="swg-review-title" data-testid="swg-review-title">
        {operation.label}
      </h3>
    );
    if (!plan)
      return (
        <div class="swg-review">
          {title}
          <p class={reviewing.failed === undefined ? "swg-note" : "swg-note swg-error"} data-testid="swg-note">
            {reviewing.failed ?? (reviewing.reading ? `Reading page ${reviewing.reading.done} of ${reviewing.reading.of}…` : "Reading the pages…")}
          </p>
          {reviewing.failed === undefined ? <progress class="swg-progress" max={reviewing.reading?.of} value={reviewing.reading?.done} /> : null}
        </div>
      );
    const changes = plan.pages.reduce((sum, change) => sum + change.changes, 0);
    const options = (operation.options ?? []).map((option) =>
      "toggled" in option ? (
        <Checkbox key={option.label} label={option.label} checked={option.on} changed={() => void this.review(option.toggled(), option.label)} />
      ) : (
        <Choice key={option.label} label={option.label} choices={option.choices} chosen={option.chosen} changed={(i) => void this.review(option.choose(i), option.label)} buttons={option.buttons} />
      ),
    );
    return (
      <div class="swg-review">
        {title}
        <p class="swg-note" data-testid="swg-note">
          {plan.pages.length ? `${counted(changes, "tag")} on ${counted(plan.pages.length, "page")} change. Nothing is written until you apply it.` : "Nothing to change."}
        </p>
        {options.length ? (
          <div class="swg-review-options" ref={this.elements.ref("review-options")}>
            {options}
          </div>
        ) : null}
        <ReviewList plan={plan} />
      </div>
    );
  }

  private async apply(id: number): Promise<void> {
    const reviewing = this.reviewing.peek();
    const plan = reviewing?.plan;
    if (!reviewing || !plan || reviewing.applying || reviewing.id !== id) return;
    this.changeReview(id, { applying: true });
    try {
      await this.options.apply(
        plan,
        (done, of) => void this.changeReview(id, { applyText: `Applying ${done} of ${of}…` }),
        () => void this.changeReview(id, { applyText: "Waiting for SilverBullet's index…" }),
      );
    } catch (e) {
      batch(() => {
        this.changeReview(id, { applying: false, applyText: "Apply" });
        this.fail(`Not applied: ${errorText(e)}`);
      });
      return;
    }
    try {
      this.catalog.value = await this.options.catalog();
    } catch (e) {
      // (Applied: the tags as read before, else the window would stay at the review, applying, for good)
      console.error("Silverware Tags: the tags could not be read again", e);
    }
    const view = this.options.views().find((v) => v.id === this.view.peek());
    batch(() => {
      if (reviewing.operation.shows) this.picked.value = reviewing.operation.shows;
      this.chosen.value = new Set();
      // Back where it was asked for (a rename's new name shown where that is the tags' view; a module's view stays its own)
      this.go(this.view.peek(), view?.applied ? view.applied(this.state) : this.state, false);
    });
    afterDrawn(() => this.focusView());
  }

  /** Back from the review to the view it came from, as it was */
  private back(): void {
    this.go(this.view.peek(), this.state);
  }

  // ---- By tags

  /** The tags' view shown anew: its tree read from the catalog, the tag picked still there */
  private tagsShown(): void {
    const catalog = this.catalog.peek()!;
    const meta = this.meta.peek();
    const tree = tagTree(new Map([...pageCounts(catalog)].filter(([name]) => isMetaTag(name) === meta)));
    this.tree.value = tree;
    let picked = this.picked.peek();
    if (picked && (!this.exists(picked) || isMetaTag(picked) !== meta)) picked = undefined;
    picked ??= tree[0]?.name;
    this.picked.value = picked;
    this.openTo(picked);
    this.levelCounts = new Map();
    this.allPagesOf.value = undefined;
    // (Those picked before that are gone, renamed or deleted, left out)
    const chosen = [...this.chosen.peek()].filter((name) => this.exists(name));
    this.chosen.value = new Set(chosen.length < 2 ? [] : chosen);
  }

  /** A level's pages, counted once for this showing of the view (the tree is drawn again at each key) */
  private levelCount(name: string): number {
    return this.levelCounts.get(name) ?? this.levelCounts.set(name, pagesWith(this.catalog.peek()!, name, true).length).get(name)!;
  }

  /** The tags in the order they show (those open), for the arrows */
  private visible(): string[] {
    const out: string[] = [];
    const opened = this.opened.peek();
    const query = this.query.peek();
    const walk = (nodes: readonly TagNode[]) => {
      for (const node of nodes) {
        out.push(node.name);
        if (node.children.length && (opened.has(node.name) || query)) walk(node.children);
      }
    };
    walk(filterTree(this.tree.peek(), query));
    return out;
  }

  /** The tags picked changed: the tag's detail as it starts (no name asked, its pages the first ones) */
  private showAll(): void {
    batch(() => {
      this.asking.value = undefined;
      this.detailShown.value++;
      this.allPagesOf.value = undefined;
    });
  }

  /** Those picked together set: two or more, else the one picked alone (the first left, else `fallback`) */
  private choose(chosen: readonly string[], fallback: string | undefined): void {
    if (chosen.length >= 2) this.chosen.value = new Set(chosen);
    else {
      this.picked.value = chosen[0] ?? fallback;
      this.chosen.value = new Set();
    }
  }

  // A tag picked alone (a click, the arrows)
  private pick(tag: string): void {
    batch(() => {
      this.picked.value = tag;
      this.chosen.value = new Set();
      this.showAll();
    });
  }

  // Ctrl (Cmd) and a click adds a tag to those picked or takes it off, Shift and a click picks those from the one picked before
  private pickWith(tag: string, e: MouseEvent): void {
    const picked = this.picked.peek();
    if (e.ctrlKey || e.metaKey) {
      const chosen = new Set(this.chosen.peek());
      if (!chosen.size && picked) chosen.add(picked);
      if (chosen.has(tag)) chosen.delete(tag);
      else chosen.add(tag);
      batch(() => {
        this.picked.value = tag;
        this.choose([...chosen], tag);
        this.showAll();
      });
    } else if (e.shiftKey && picked) {
      const shown = this.visible();
      const [a, b] = [shown.indexOf(picked), shown.indexOf(tag)].sort((x, y) => x - y);
      const chosen = shown.slice(a!, b! + 1);
      batch(() => {
        this.chosen.value = new Set(chosen.length < 2 ? [] : chosen);
        this.showAll();
      });
    } else this.pick(tag);
  }

  /** A level opened or closed in the tree (`open`: as asked, else the other way) */
  private toggle(name: string, open?: boolean): void {
    const opened = new Set(this.opened.peek());
    if (open ?? !opened.has(name)) opened.add(name);
    else opened.delete(name);
    this.opened.value = opened;
  }

  /** ↑ ↓ through the tags shown, → opens a level, ← closes it (from the search field too); in the tree (`inTree`) the tag's keys */
  private keys(e: KeyboardEvent, inTree: boolean): void {
    const shown = this.visible();
    const picked = this.picked.peek();
    const chosen = this.chosen.peek();
    const at = picked ? shown.indexOf(picked) : -1;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = shown[Math.min(shown.length - 1, Math.max(0, at + (e.key === "ArrowDown" ? 1 : -1)))];
      if (next) this.pick(next);
      if (next) afterDrawn(() => this.elements.get(`tag:${next}`)?.scrollIntoView?.({ block: "nearest" }));
    } else if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && inTree && picked) {
      e.preventDefault();
      this.toggle(picked, e.key === "ArrowRight");
    } else if (inTree && chosen.size > 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // The tags picked together: an action's key of theirs
      const action = this.options.tagsActions().find((a) => a.key === e.key && !a.ask);
      if (action) {
        e.preventDefault();
        void this.runTagsAction(action, [...chosen]);
      }
    } else if (inTree && picked && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // The tag's keys in the tree (not the search field, whose keys are its text's): F2 its name's field, an action's own
      if (e.key === "F2") {
        e.preventDefault();
        this.focusName();
        return;
      }
      const action = this.options.tagActions().find((a) => a.key === e.key && (a.when?.(picked, this.catalog.peek()!) ?? true));
      if (action) {
        e.preventDefault();
        void this.runAction(action, picked);
      }
    }
  }

  private tagsView(): ComponentChildren {
    const query = this.query.value;
    const opened = this.opened.value;
    const chosen = this.chosen.value;
    const picked = this.picked.value;
    const meta = this.meta.value;
    const tree = this.tree.value;
    const nodes = filterTree(tree, query);
    // (The tags drawn: the one picked the tree's active descendant where it is drawn, under no closed tag)
    const drawn = new Set<string>();
    const item = (node: TagNode): ComponentChildren => {
      drawn.add(node.name);
      const folder = node.children.length > 0;
      const expanded = folder && (opened.has(node.name) || !!query);
      // A tag with tags under it counts the pages using it or any of them, each once (as the panel does)
      const count = folder ? this.levelCount(node.name) : node.own;
      return (
        // biome-ignore lint/a11y/useFocusableInteractive: picked by the keys of its tree, whose active descendant it is
        <li key={node.name} id={tagItemId(node.name)} class="swg-tag-item" data-testid="swg-tag-item" ref={this.elements.ref(`tag:${node.name}`)} role="treeitem" data-swg-tag={node.name} aria-selected={chosen.size > 1 ? chosen.has(node.name) : node.name === picked} aria-expanded={folder ? expanded : undefined}>
          {/* biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: a click picking its tag, as the keys of its tree do */}
          <div class="swg-tag-row" data-testid="swg-tag-row" onClick={(e) => this.pickWith(node.name, e)}>
            {folder ? (
              <button
                class="swg-tree-toggle"
                data-testid="swg-tree-toggle"
                type="button"
                aria-expanded={expanded}
                aria-label={`${expanded ? "Close" : "Open"} ${node.name}`}
                tabIndex={-1}
                dangerouslySetInnerHTML={{ __html: ICONS.chevron }}
                onClick={(e) => {
                  e.stopPropagation();
                  this.toggle(node.name);
                }}
              />
            ) : (
              <span class="swg-tree-toggle swg-tree-leaf" data-testid="swg-tree-toggle" />
            )}
            <span class={node.own ? "swg-tag-name" : "swg-tag-name swg-level"} data-testid="swg-tag-name" title={hashtagOf(node.name)}>
              {node.label}
            </span>
            <span class="swg-count" data-testid="swg-count" title={count ? (folder ? `${counted(count, "page")} using it or a tag under it` : counted(count, "page")) : ""}>
              {String(count || "")}
            </span>
          </div>
          {expanded ? (
            <ul class="swg-tree-children" data-testid="swg-tree-children" role="group">
              {node.children.map(item)}
            </ul>
          ) : null}
        </li>
      );
    };
    const listed = nodes.length ? nodes.map(item) : <li class="swg-empty" role="none">{tree.length ? "No tag holds that." : "No tags in this space yet."}</li>;
    // Tags | Meta, as SilverBullet's tree has its pages and its meta pages apart
    const kinds = (
      <div class="swg-segments" role="group" aria-label="Which tags">
        {[
          { meta: false, label: "Tags", title: "The tags of your pages" },
          { meta: true, label: "Meta", title: "SilverBullet's own tags (meta and under it), marking libraries, templates and its API" },
        ].map((kind) => (
          <button
            key={kind.label}
            class="swg-segment"
            type="button"
            title={kind.title}
            aria-pressed={kind.meta === meta}
            data-swg-segment={kind.meta ? "meta" : "tags"}
            onClick={pressed(() => {
              if (kind.meta === this.meta.peek()) return;
              batch(() => {
                this.meta.value = kind.meta;
                this.picked.value = undefined;
                this.go(TAGS_VIEW, undefined, false);
              });
              afterDrawn(() => this.focusView());
            })}
          >
            {kind.label}
          </button>
        ))}
      </div>
    );
    return (
      <div class="swg-manager-body">
        <div class="swg-manager-tags">
          {this.options.metaApart ? kinds : null}
          <input
            class="swg-field swg-search"
            data-testid="swg-search"
            type="search"
            placeholder="Search tags"
            aria-label="Search tags"
            spellcheck={false}
            data-swg-focus=""
            value={query}
            onInput={(e) => {
              const typed = e.currentTarget.value;
              batch(() => {
                this.query.value = typed;
                const shown = this.visible();
                const now = this.picked.peek();
                if (!now || !shown.includes(now)) this.picked.value = shown[0];
                this.chosen.value = new Set();
                this.showAll();
              });
            }}
            onKeyDown={(e) => this.keys(e, false)}
          />
          {/* biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: ARIA in HTML allows a ul the tree role */}
          <ul class="swg-tags" data-testid="swg-tags" role="tree" aria-label="Tags" aria-multiselectable="true" aria-activedescendant={picked && drawn.has(picked) ? tagItemId(picked) : undefined} tabIndex={0} onKeyDown={(e) => this.keys(e, true)}>
            {listed}
          </ul>
        </div>
        <div class="swg-detail" key={`detail-${this.detailShown.value}`}>
          {chosen.size > 1 ? this.tagsDetail([...chosen].sort((a, b) => a.localeCompare(b))) : picked ? this.tagDetail(picked) : <p class="swg-empty">Pick a tag.</p>}
        </div>
      </div>
    );
  }

  /** Whether a tag is in the tree (used, or a level above one) */
  private exists(tag: string): boolean {
    return [...this.catalog.peek()!.tags.keys()].some((name) => name === tag || name.startsWith(`${tag}/`));
  }

  private openTo(tag: string | undefined): void {
    const parts = tag?.split("/") ?? [];
    if (parts.length < 2) return;
    const opened = new Set(this.opened.peek());
    for (let i = 1; i < parts.length; i++) opened.add(parts.slice(0, i).join("/"));
    this.opened.value = opened;
  }

  /** The tag picked: its name (or a module's field), its uses, the modules' actions, its pages */
  private tagDetail(tag: string): ComponentChildren {
    const catalog = this.catalog.value!;
    const info = catalog.tags.get(tag);
    const under = pagesWith(catalog, tag, true).length;
    const subtags = subtagsOf(catalog, tag).length;
    const uses = info ? [...info.byContext].map(([context, pages]) => `${counted(pages.size, "page")} in ${CONTEXTS[context] ?? context}`) : [];
    const parts: readonly TagParts[] = this.options.tagParts(tag, this.host());
    // (Where the window is asked to focus the tag's name: whatever a module put there, its element marked)
    const named = parts.find((part) => part.name)?.name;
    const pages = info ? [...info.pages].sort((a, b) => a.localeCompare(b)) : [];
    return (
      <>
        {named ? (
          named(this.nameMark)
        ) : (
          <h3 class="swg-detail-name" data-testid="swg-detail-name" {...this.nameMark.attrs}>
            {hashtagOf(tag)}
          </h3>
        )}
        <p class="swg-detail-uses" data-testid="swg-detail-uses">
          {[info ? `Used on ${counted(info.pages.size, "page")}` : "No page uses it itself", ...(uses.length > 1 ? [uses.join(", ")] : []), ...(subtags ? [`${counted(subtags, "tag")} under it, on ${counted(under, "page")} in all`] : [])].join(" · ")}
        </p>
        <div class="swg-actions" data-testid="swg-actions">
          {this.options
            .tagActions()
            .filter((action) => action.when?.(tag, catalog) ?? true)
            .map((action) => (
              <button key={action.id} class={action.danger ? "swg-button swg-danger" : "swg-button"} data-testid={action.danger ? "swg-danger" : "swg-button"} type="button" title={action.key ? `${action.label} (${action.key})` : undefined} data-swg-action={action.id} onClick={pressed(() => void this.runAction(action, tag))}>
                {action.label}
              </button>
            ))}
        </div>
        {pages.length ? this.pageList(tag, pages, info) : null}
      </>
    );
  }

  /**
   * Several tags picked together: them (each × leaving it out), how many
   * pages they are on, the modules' actions on them all (one asking for a name
   * first: a field, the space's tags offered)
   */
  private tagsDetail(tags: readonly string[]): ComponentChildren {
    const catalog = this.catalog.value!;
    const pages = new Set(tags.flatMap((tag) => [...(catalog.tags.get(tag)?.pages ?? [])]));
    const labelOf = (action: TagsAction) => action.label.replace("{n}", String(tags.length));
    const asking = this.asking.value;
    const ask = (action: TagsAction) => {
      this.asking.value = { id: ++this.asked, action, name: "" };
      afterDrawn(() => this.elements.get("ask")?.focus());
    };
    const submit = () => {
      const now = this.asking.peek();
      if (!now) return;
      const name = cleanName(now.name);
      const problem = validateName(name) ?? now.action.ask?.validate?.(name, tags);
      if (problem) {
        this.asking.value = { ...now, problem };
        return;
      }
      void this.runTagsAction(now.action, tags, name);
    };
    return (
      <>
        <h3 class="swg-detail-name" data-testid="swg-detail-name">
          {`${counted(tags.length, "tag")} picked`}
        </h3>
        <p class="swg-detail-uses" data-testid="swg-detail-uses">
          {`On ${counted(pages.size, "page")} in all · Ctrl or Shift and a click picks more`}
        </p>
        <div class="swg-chips swg-chosen" data-testid="swg-chips">
          {tags.map((tag) => (
            <span key={tag} class="swg-chip" data-testid="swg-chip" data-swg-chip={tag}>
              <span class="swg-chip-name">{hashtagOf(tag)}</span>
              <button
                class="swg-chip-remove"
                data-testid="swg-chip-remove"
                type="button"
                title={`Leave ${hashtagOf(tag)} out`}
                aria-label={`Leave ${hashtagOf(tag)} out`}
                dangerouslySetInnerHTML={{ __html: ICONS.close }}
                onClick={pressed(() => {
                  batch(() => {
                    this.choose(
                      [...this.chosen.peek()].filter((one) => one !== tag),
                      this.picked.peek(),
                    );
                    this.showAll();
                  });
                })}
              />
            </span>
          ))}
        </div>
        <div class="swg-actions" data-testid="swg-actions">
          {this.options.tagsActions().map((action) => (
            <button
              key={action.id}
              class={action.danger ? "swg-button swg-danger" : "swg-button"}
              data-testid={action.danger ? "swg-danger" : "swg-button"}
              type="button"
              title={action.key ? `${labelOf(action)} (${action.key})` : undefined}
              data-swg-action={action.id}
              onClick={pressed(() => (action.ask ? ask(action) : void this.runTagsAction(action, tags)))}
            >
              {labelOf(action)}
            </button>
          ))}
        </div>
        <div class="swg-ask" data-testid="swg-ask">
          {asking ? (
            <Fragment key={asking.id}>
              <Labelled label={asking.action.ask!.label}>
                <TagField
                  value={asking.name}
                  placeholder="A tag's name"
                  fieldRef={this.elements.ref("ask")}
                  suggest={(typed) => suggestions([...catalog.tags.keys()], typed)}
                  changed={(name) => {
                    const now = this.asking.peek();
                    if (now) this.asking.value = { ...now, name };
                  }}
                  keydown={(e) => {
                    if (e.key === "Enter" && !e.defaultPrevented) {
                      e.preventDefault();
                      submit();
                    }
                  }}
                />
              </Labelled>
              <div class="swg-actions" data-testid="swg-actions">
                <button class="swg-button swg-primary swg-ask-go" data-testid="swg-button" type="button" onClick={pressed(submit)}>
                  {labelOf(asking.action).replace(/…$/, "")}
                </button>
              </div>
              <Note text={asking.problem ?? ""} error={!!asking.problem} />
            </Fragment>
          ) : null}
        </div>
      </>
    );
  }

  /** An action on several tags run: what it gives reviewed */
  private async runTagsAction(action: TagsAction, tags: readonly string[], name?: string): Promise<void> {
    let operation: Operation | void;
    try {
      operation = await action.run(tags, this.host(), name);
    } catch (e) {
      this.fail(`${action.label}: ${errorText(e)}`);
      return;
    }
    if (operation) await this.review(operation);
  }

  /** An action on a tag run: what it gives reviewed; a failure said where the window is */
  private async runAction(action: TagAction, tag: string): Promise<void> {
    let operation: Operation | void;
    try {
      operation = await action.run(tag, this.host());
    } catch (e) {
      this.fail(`${action.label}: ${errorText(e)}`);
      return;
    }
    if (operation) await this.review(operation);
  }

  /** A tag's pages, the first PAGES_SHOWN of them until all are asked for (a tag may be on hundreds) */
  private pageList(tag: string, pages: readonly string[], info: TagInfo | undefined): ComponentChildren {
    const all = this.allPagesOf.value === tag;
    const list = (
      <ul class="swg-pages" data-testid="swg-pages" aria-label={`Pages tagged ${hashtagOf(tag)}`}>
        {(all ? pages : pages.slice(0, PAGES_SHOWN)).map((page) => (
          <li key={page}>
            <button class="swg-page-link" data-testid="swg-page-link" type="button" title={`Open ${page}`} data-swg-page={page} onClick={pressed(() => this.host().navigate(page))}>
              {page}
            </button>
            <span class="swg-page-contexts">
              {info
                ? [...info.byContext]
                    .filter(([, set]) => set.has(page))
                    .map(([context]) => CONTEXT[context] ?? context)
                    .join(", ")
                : ""}
            </span>
          </li>
        ))}
      </ul>
    );
    if (pages.length <= PAGES_SHOWN) return list;
    return (
      <div class="swg-pages-wrap">
        {list}
        {all ? null : (
          <button
            class="swg-button swg-more"
            data-testid="swg-more"
            type="button"
            onClick={pressed(() => {
              this.allPagesOf.value = tag;
            })}
          >
            {`Show all ${counted(pages.length, "page")}`}
          </button>
        )}
      </div>
    );
  }
}

// The window's parts, each drawn once in Silverware Core's dialog and again by the state it reads
function WorkspaceBar({ workspace }: { readonly workspace: Workspace }) {
  return workspace.drawBar();
}

function WorkspaceBody({ workspace }: { readonly workspace: Workspace }) {
  return <>{workspace.drawBody()}</>;
}

function WorkspaceFoot({ workspace }: { readonly workspace: Workspace }) {
  return <>{workspace.drawFoot()}</>;
}
