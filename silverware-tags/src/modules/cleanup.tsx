// The cleanup module: the window's Cleanup, what to tidy in the tags of the
// space. Tags likely one (tags/similar.ts: case or a separator, a plural, a
// typo), each group with the tag to merge into (the most used, unless another
// is picked) and Merge…, reviewed in the window through the rename module's
// offer (off: said, nothing to merge with). Below them the tags used on one
// page only, each opening in the view by tag.
import { pageCounts } from "../core/catalog.ts";
import type { ModuleHost, TagsModule, WorkspaceHost } from "../core/module.ts";
import { counted } from "../core/operation.ts";
import { RENAME_OFFER, type RenameOffer } from "../core/offers.ts";
import { hashtagOf } from "../../../shared/markdown/inline.ts";
import { isMetaTag } from "../../../shared/pages/tags/names.ts";
import { type SimilarReason, similarTags } from "../tags/similar.ts";
import { signal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import { pressed } from "../ui/dialog.tsx";

export const VIEW = "cleanup";

const REASONS: Readonly<Record<SimilarReason, string>> = {
  form: "the same but for capitals or a separator",
  plural: "a plural of another",
  typo: "one letter apart (a typo?)",
};

/** Why a group is one, as its heading says it: "The same but for capitals or a separator; a plural of another" */
const reasonsOf = (reasons: readonly SimilarReason[]) => {
  const text = reasons.map((reason) => REASONS[reason]).join("; ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** Cleanup, made as it is shown: the tag each group merges into its own state from then on (a signal its view reads) */
function cleanupView(module: ModuleHost, host: WorkspaceHost): () => ComponentChildren {
  const { catalog } = host;
  // (SilverBullet's own tags left alone: meta/library is how a library is installed)
  const counts = new Map([...pageCounts(catalog)].filter(([name]) => !isMetaTag(name)));
  const rename = module.offered<RenameOffer>(RENAME_OFFER);
  const groups = similarTags(counts);
  const once = [...counts].filter(([, count]) => count === 1).map(([name]) => name).sort((a, b) => a.localeCompare(b));
  // The tag each group merges into, by its place (the first, unless another is picked)
  const into = signal<readonly string[]>(groups.map((g) => g.tags[0]!));

  const group = (tags: readonly string[], reasons: readonly SimilarReason[], i: number) => (
    <div key={tags.join(" ")} class="swg-cleanup-group" data-testid="swg-cleanup-group" data-swg-group={tags.join(" ")}>
      <p class="swg-form-label">{reasonsOf(reasons)}</p>
      <div class="swg-cleanup-row">
        <div class="swg-chips swg-cleanup-chips" data-testid="swg-chips">
          <span class="swg-form-hint">Into:</span>
          {tags.map((tag) => (
            <label key={tag} class="swg-chip swg-cleanup-choice" data-testid="swg-cleanup-choice" data-swg-chip={tag}>
              <input
                type="radio"
                name={`swg-into-${i}`}
                value={tag}
                aria-label={`Merge into ${hashtagOf(tag)}`}
                checked={tag === into.value[i]}
                onChange={() => {
                  into.value = into.peek().map((one, at) => (at === i ? tag : one));
                }}
              />
              <span class="swg-chip-name">{hashtagOf(tag)}</span>
              <span class="swg-chip-count" data-testid="swg-chip-count" title={counted(counts.get(tag) ?? 0, "page")}>
                {String(counts.get(tag) ?? 0)}
              </span>
            </label>
          ))}
        </div>
        <button
          class="swg-button swg-primary" data-testid="swg-button"
          type="button"
          title={rename ? "Merge them into the tag picked, reviewed first" : "Rename is turned off: nothing to merge with"}
          data-swg-action="cleanup.merge"
          disabled={!rename}
          onClick={pressed(() => {
            if (!rename) return;
            host.review(rename.merge(tags, into.peek()[i]!, catalog));
          })}
        >
          Merge…
        </button>
      </div>
    </div>
  );

  return () => (
    <div class="swg-detail swg-cleanup">
      <h3 class="swg-section">{`Tags likely one (${groups.length})`}</h3>
      {groups.length ? groups.map((g, i) => group(g.tags, g.reasons, i)) : <p class="swg-empty">None: no two tags look alike.</p>}
      <h3 class="swg-section">{`Used on one page only (${once.length})`}</h3>
      {once.length ? (
        <div class="swg-chips swg-cleanup-once" data-testid="swg-cleanup-once">
          {once.map((tag) => (
            <button key={tag} class="swg-chip swg-cleanup-tag" data-testid="swg-chip" type="button" title={`Open ${hashtagOf(tag)} in By tag`} data-swg-chip={tag} onClick={pressed(() => host.pick(tag))}>
              {hashtagOf(tag)}
            </button>
          ))}
        </div>
      ) : (
        <p class="swg-empty">None.</p>
      )}
    </div>
  );
}

export function cleanupModule(module: ModuleHost): TagsModule {
  return {
    views: () => [{ id: VIEW, label: "Cleanup", open: (host) => cleanupView(module, host) }],
  };
}
