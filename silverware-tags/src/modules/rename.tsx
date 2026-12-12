// The rename module: the name of the tag picked is a field; typed anew and
// Enter (or Rename…), the rename is reviewed: every use changes (the
// frontmatter, tag lines, paragraphs, items, tasks, tables, headings); into a
// name a tag has, the two merge, which the field says as it is typed. A tag
// with subtags: the review offers to rename them too (`project/alpha` →
// `work/project/alpha`), on by default. It offers the others a rename
// reviewed (`rename`: the panel's drag).
import { pagesWith, subtagsOf } from "../core/catalog.ts";
import type { ModuleHost, NameMark, TagsModule, WorkspaceHost } from "../core/module.ts";
import type { RenameOffer } from "../core/offers.ts";
import { counted, type Operation } from "../core/operation.ts";
import { hashtagOf } from "../../../shared/markdown/inline.ts";
import { cleanName, isWithin, validateName } from "../../../shared/pages/tags/names.ts";
import { useState } from "preact/hooks";
import { suggestions, TagField } from "../ui/chips.tsx";
import { pressed } from "../ui/dialog.tsx";
import { Note } from "../ui/form.tsx";

export function renameOperation(from: string, to: string, children: boolean, subtags = 0): Operation {
  const what = `${hashtagOf(from)} to ${hashtagOf(to)}${children ? " with its subtags" : ""}`;
  return {
    label: `Rename ${what}`,
    pages: (catalog) => pagesWith(catalog, from, children),
    // (Into a subtag of its own, #a to #a/x, the tags under the target stay as they are: the writer's rename)
    change: (p) => p.tags.rename(from, to, { subtags: children }),
    done: (pages, changes) => `Renamed ${what}: ${counted(changes, "tag")} on ${counted(pages, "page")}`,
    ...(subtags ? { options: [{ label: `Its subtags too (${subtags})`, on: children, toggled: () => renameOperation(from, to, !children, subtags) }] } : {}),
    shows: to,
  };
}

/**
 * Several tags merged into one (`into`: a tag of the space or a new one):
 * every use of each renamed to it, with `children` the tags under each moved
 * under it (`a/x` into `c`: `c/x`); tags already under `into` stay as they are,
 * but those picked (`a/b` into `a`: `a`) and theirs
 */
export function mergeOperation(tags: readonly string[], into: string, children: boolean, subtags = 0): Operation {
  const what = `${tags.map(hashtagOf).join(" ")} into ${hashtagOf(into)}${children ? " with their subtags" : ""}`;
  return {
    label: `Merge ${what}`,
    pages: (catalog) => [...new Set(tags.flatMap((tag) => pagesWith(catalog, tag, children)))].sort((a, b) => a.localeCompare(b)),
    change: (p) => p.tags.merge(tags, into, { subtags: children }),
    done: (pages, changes) => `Merged ${what}: ${counted(changes, "tag")} on ${counted(pages, "page")}`,
    ...(subtags ? { options: [{ label: `Their subtags too (${subtags})`, on: children, toggled: () => mergeOperation(tags, into, !children, subtags) }] } : {}),
    shows: into,
  };
}

/** What is wrong with merging `tags` into `into` (nothing: undefined) */
export function validateMerge(into: string, tags: readonly string[]): string | undefined {
  if (tags.some((tag) => tag !== into && isWithin(into, tag))) return "the tag they become cannot be under one of them";
  return undefined;
}

/** What is wrong with renaming `from` to `to` (nothing: undefined) */
export function validateRename(from: string, to: string): string | undefined {
  if (!from) return "Which tag?";
  const problem = validateName(to);
  if (problem) return `The new name: ${problem}`;
  if (from === to) return "That is its name already";
  return undefined;
}

/** The tag's name as a field: what renaming it to the name typed would do, said under it; Enter reviews it */
function NameField({ tag, host, mark }: { readonly tag: string; readonly host: WorkspaceHost; readonly mark: NameMark }) {
  const { catalog } = host;
  const [typed, type] = useState(tag);
  const names = [...catalog.tags.keys()];
  const name = cleanName(typed);
  const changed = name !== tag;
  const problem = changed ? validateRename(tag, name) : undefined;
  const submit = () => {
    if (validateRename(tag, name)) return;
    const subtags = subtagsOf(catalog, tag).length;
    host.review(renameOperation(tag, name, subtags > 0, subtags));
  };
  return (
    <div class="swg-name" {...mark.attrs}>
      <span class="swg-name-hash">#</span>
      <TagField
        value={typed}
        placeholder="The tag's name"
        class="swg-name-field"
        testId="swg-name-field"
        fieldRef={mark.field}
        label={`Rename ${hashtagOf(tag)}`}
        suggest={(text) => suggestions(names, text, new Set([tag]))}
        changed={type}
        keydown={(e, input) => {
          if (e.key === "Enter" && !e.defaultPrevented) {
            e.preventDefault();
            submit();
          } else if (e.key === "Escape" && cleanName(input.value) !== tag) {
            // The name typed dropped first; a second Esc closes the window
            e.preventDefault();
            e.stopPropagation();
            type(tag);
          }
        }}
      />
      <div class="swg-name-actions" data-testid="swg-name-actions" hidden={!changed}>
        {changed ? <Note text={problem ?? (catalog.tags.has(name) ? `${hashtagOf(name)} exists: the two become one.` : `Renames it on ${counted(catalog.tags.get(tag)?.pages.size ?? 0, "page")}; you see every change first.`)} error={!!problem} /> : <Note text="" />}
        <button class="swg-button swg-primary swg-rename" data-testid="swg-rename" type="button" disabled={!!problem} onClick={pressed(submit)}>
          Rename…
        </button>
      </div>
    </div>
  );
}

export function renameModule(host: ModuleHost): TagsModule {
  const offer: RenameOffer = {
    review: async (from, to) => {
      const subtags = subtagsOf(await host.catalog(), from).length;
      await host.review(renameOperation(from, to, subtags > 0, subtags), from);
    },
    validate: validateRename,
    merge: (tags, into, catalog) => {
      const subtags = new Set(tags.flatMap((tag) => subtagsOf(catalog, tag))).size;
      return mergeOperation(tags, into, subtags > 0, subtags);
    },
  };
  host.offer(offer);
  return {
    tagParts: (tag, host) => ({ name: (mark) => <NameField key={tag} tag={tag} host={host} mark={mark} /> }),
    // A button of the Tags panel's rows, and F2 there: the window at the tag, its name to type
    panelActions: () => [{ id: "rename.rename", icon: "edit-2", label: "Rename", key: "F2", order: 20, run: (tag) => host.open("tags", { tag, focus: "name" }) }],
    tagsActions: () => [
      {
        id: "rename.merge",
        label: "Merge into…",
        ask: { label: "Into the tag", validate: validateMerge },
        run: (tags, host, into) => {
          const subtags = new Set(tags.flatMap((tag) => subtagsOf(host.catalog, tag))).size;
          return mergeOperation(tags, into!, subtags > 0, subtags);
        },
      },
    ],
  };
}
