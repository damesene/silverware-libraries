// Pages as a tree by folder ("/" in a page's name: `Projects/Alpha/Plan`),
// each with a check box; a folder's box checks every page under it (its own
// page too, where a page has its name), shown checked where all are and in
// between where some are. A filter (a search) shows the pages it keeps, with
// the folders above them open; a folder's box then checks those shown only. Folders open as they are clicked; only those
// open are in the document (a space of thousands of pages). Its state a `PageTree` its owner keeps (signals), drawn by
// Preact (`PageTreeView`) by what it reads of it. A list in lists, not WAI-ARIA's tree: its folders' buttons and its boxes
// are reached by Tab, no arrow keys move in it (a tree's role would promise them).
import { type Signal, signal } from "@preact/signals";
import { ICONS } from "./icons.ts";

type Node = {
  readonly path: string;
  readonly label: string;
  // Whether a page has this name (else a folder only)
  readonly page: boolean;
  readonly children: Node[];
  // Every page from here down
  readonly pages: string[];
};

function treeOf(pages: readonly string[]): Node[] {
  type Building = { path: string; label: string; page: boolean; children: Map<string, Building> };
  const root = new Map<string, Building>();
  for (const page of pages) {
    let level = root;
    const parts = page.split("/");
    parts.forEach((label, i) => {
      let node = level.get(label);
      if (!node) level.set(label, (node = { path: parts.slice(0, i + 1).join("/"), label, page: false, children: new Map() }));
      if (i === parts.length - 1) node.page = true;
      level = node.children;
    });
  }
  const done = (level: Map<string, Building>): Node[] =>
    [...level.values()]
      .sort((a, b) => a.label.localeCompare(b.label))
      .map((node) => {
        const children = done(node.children);
        return { path: node.path, label: node.label, page: node.page, children, pages: [...(node.page ? [node.path] : []), ...children.flatMap((child) => child.pages)] };
      });
  return done(root);
}

type TreeOptions = {
  readonly checked?: readonly string[];
  // A box ticked or cleared by the user (the pages checked changed: its owner reads them)
  readonly changed?: () => void;
};

/** The tree's state: the pages checked, the folders open, the filter (signals: what reads them is drawn as they change) */
export class PageTree {
  readonly roots: readonly Node[];
  private readonly ticked: Signal<ReadonlySet<string>>;
  // The folders open
  private readonly open: Signal<ReadonlySet<string>>;
  private readonly keeps = signal<((page: string) => boolean) | undefined>(undefined);

  constructor(
    private readonly pages: readonly string[],
    readonly options: TreeOptions,
  ) {
    this.roots = treeOf(pages);
    this.ticked = signal(new Set(options.checked ?? []));
    // The folders above the pages checked at the start open, so they show
    this.open = signal(new Set<string>((options.checked ?? []).flatMap((page) => page.split("/").slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join("/")))));
  }

  /** The pages checked, in the space's order */
  checked(): string[] {
    const ticked = this.ticked.value;
    return this.pages.filter((page) => ticked.has(page));
  }

  /** Pages checked (as a folder's box checks them) */
  check(list: readonly string[], on: boolean): void {
    const ticked = new Set(this.ticked.peek());
    for (const page of list) {
      if (on) ticked.add(page);
      else ticked.delete(page);
    }
    this.ticked.value = ticked;
  }

  /** Only the pages `shows` keeps shown (none: all) */
  filter(shows?: (page: string) => boolean): void {
    // Asked once per page (a search's test reads its tags), not per folder it is under
    const kept = shows && new Set(this.pages.filter(shows));
    this.keeps.value = kept && ((page) => kept.has(page));
  }

  /** The pages shown, in the space's order */
  shown(): string[] {
    const keeps = this.keeps.value;
    return keeps ? this.pages.filter(keeps) : [...this.pages];
  }

  /** Whether a folder shows what is under it */
  expanded(node: Node): boolean {
    return node.children.length > 0 && (this.open.value.has(node.path) || !!this.keeps.value);
  }

  toggle(node: Node): void {
    const open = new Set(this.open.peek());
    if (open.has(node.path)) open.delete(node.path);
    else open.add(node.path);
    this.open.value = open;
  }

  // The pages shown under a node (all where nothing filters)
  visible(node: Node): string[] {
    const keeps = this.keeps.value;
    return keeps ? node.pages.filter(keeps) : node.pages;
  }

  isShown(node: Node): boolean {
    const keeps = this.keeps.value;
    return !keeps || node.pages.some(keeps);
  }

  stateOf(node: Node): "on" | "off" | "some" {
    const pages = this.visible(node);
    const ticked = this.ticked.value;
    const on = pages.filter((page) => ticked.has(page)).length;
    return on === 0 ? "off" : on === pages.length ? "on" : "some";
  }

  /** A box ticked or cleared: every page shown under it */
  pressed(node: Node): void {
    this.check(this.visible(node), this.stateOf(node) !== "on");
    this.options.changed?.();
  }
}

function TreeItem({ tree, node }: { readonly tree: PageTree; readonly node: Node }) {
  const folder = node.children.length > 0;
  const expanded = tree.expanded(node);
  const state = tree.stateOf(node);
  const count = folder ? tree.visible(node).length : 0;
  return (
    <li class="swg-tree-item" data-swg-page={node.path}>
      <div class="swg-tree-row" data-testid="swg-tree-row">
        {folder ? (
          <button
            class="swg-tree-toggle" data-testid="swg-tree-toggle"
            type="button"
            title={expanded ? "Close" : "Open"}
            aria-expanded={expanded}
            aria-label={`${expanded ? "Close" : "Open"} ${node.path}`}
            dangerouslySetInnerHTML={{ __html: ICONS.chevron }}
            onClick={(e) => {
              e.preventDefault();
              tree.toggle(node);
            }}
          />
        ) : (
          <span class="swg-tree-toggle swg-tree-leaf" data-testid="swg-tree-toggle" />
        )}
        <label class="swg-tree-label">
          <input class="swg-tree-box" data-testid="swg-tree-box" type="checkbox" aria-label={node.path} checked={state === "on"} indeterminate={state === "some"} onChange={() => tree.pressed(node)} />
          <span class="swg-tree-icon" dangerouslySetInnerHTML={{ __html: node.page && !folder ? ICONS.page : ICONS.folder }} />
          <span class="swg-tree-name">{node.label}</span>
        </label>
        {folder ? (
          <span class="swg-count" data-testid="swg-count" title={`${count} pages`}>
            {String(count)}
          </span>
        ) : null}
      </div>
      {expanded ? (
        <ul class="swg-tree-children" data-testid="swg-tree-children">
          {node.children
            .filter((child) => tree.isShown(child))
            .map((child) => (
              <TreeItem key={child.path} tree={tree} node={child} />
            ))}
        </ul>
      ) : null}
    </li>
  );
}

export function PageTreeView({ tree }: { readonly tree: PageTree }) {
  return (
    <ul class="swg-tree">
      {tree.roots
        .filter((node) => tree.isShown(node))
        .map((node) => (
          <TreeItem key={node.path} tree={tree} node={node} />
        ))}
    </ul>
  );
}
