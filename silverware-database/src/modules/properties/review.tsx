// A change of items the properties' dialog shows before it is written (modules/properties/dialog.tsx): how many items
// change, the values kept as they are, the views and pages it writes, how far its write is; Back to the draft, Apply.
// Drawn from what the dialog gives (`shown`), its presses told back.
import type { Ref } from "preact";
import { Button } from "../../../../shared/button.tsx";
import type { Proposal } from "../../core/core.ts";

const BASE = "swd-settings";

/** A change of items proposed (the draft saved, or values outside the database taken off), shown over the properties */
export type Review = {
  readonly proposal: Proposal;
  readonly what: string;
  readonly saving: boolean;
  // Apply pressed: Apply and Back off; how far the write is, told as it goes
  readonly pressed: boolean;
  readonly progress: string | undefined;
};

/** The pages a change's views are on, as said: a few by name, how many more */
function placesNamed(pages: readonly string[], noun: { readonly one: string; readonly many: string }): string {
  const shown = pages.slice(0, 3).join(", ");
  const more = pages.length - 3;
  return `${pages.length === 1 ? noun.one : `${pages.length} ${noun.many}`} (${shown}${more > 0 ? ` and ${more} more` : ""})`;
}

type ReviewProps = {
  readonly shown: Review;
  readonly noun: { readonly one: string; readonly many: string };
  /** Apply's element, as drawn (focused as the review shows) */
  readonly applyRef: Ref<HTMLButtonElement>;
  readonly back: () => void;
  readonly apply: () => void;
};

/** A change of items shown before it is written: how many items, the values kept as they are, the views and pages it writes */
export function ReviewScreen({ shown, noun, applyRef, back, apply }: ReviewProps) {
  const { proposal, what } = shown;
  const items = proposal.plan.planned.filter((one) => "item" in one.target).length;
  const left = proposal.plan.skipped.length;
  const kept = proposal.unreadable?.length ?? 0;
  const count = (n: number) => (n === 1 ? "1 item" : `${n} items`);
  // Each item a page of its own: as many pages written, a few at once (the database's own page too)
  const pages = proposal.documents?.count ?? 0;
  const number = (n: number) => n.toLocaleString("en-US");
  const lines = [
    `${what}: ${items === 0 ? "no item's value changes" : items === 1 ? "one item changes" : `${items} items change`}.`,
    // Each option renamed with the items whose values follow it
    ...(proposal.renamed ?? []).filter((one) => one.items > 0).map((one) => `${count(one.items)}: ${one.from} → ${one.to}`),
    kept ? `${kept === 1 ? "One item holds a value" : `${kept} items hold values`} that ${kept === 1 ? "does" : "do"} not read as ${kept === 1 ? "its" : "their"} property is to be (a type changed, an option taken away): kept as ${kept === 1 ? "it is" : "they are"}, shown invalid.` : "",
    left ? `${left === 1 ? "One part" : `${left} parts`} cannot be changed and will be left: ${[...new Set(proposal.plan.skipped.map((one) => one.reason))].join("; ")}.` : "",
    // The views of it that name what changes (a key changed), on the pages they are on
    proposal.places?.documents.length ? `Updates the views of it on ${placesNamed(proposal.places.documents, noun)}.` : "",
    // (A block in a list item is not written: left as it is, to change by hand)
    proposal.places?.byHand?.length ? `Views of it in a list item are left as they are (change them by hand): ${placesNamed(proposal.places.byHand, noun)}.` : "",
    // (Said of every change of items, however few: it is seldom made, and stopped halfway it is half written)
    pages ? `Writes ${pages === 1 ? `1 ${noun.one}` : `${number(pages)} ${noun.many}`}: keep this window open until it is done (stopped halfway, the items not written yet keep their old values).` : "",
  ].filter(Boolean);
  return (
    <div class="swd-property-review-box">
      <div class={`${BASE}-card swd-property-review`} data-testid="swd-property-review" role="status" aria-live="polite">
        {lines.map((line, at) => (
          <p key={at}>{line}</p>
        ))}
        {/* How far the write is, told as it goes (a store of pages writes them a few at once) */}
        <p class="swd-property-progress" hidden={shown.progress === undefined}>
          {shown.progress ?? ""}
        </p>
        <div class={`${BASE}-row`}>
          <Button
            class={`${BASE}-cancel swd-property-cancel`} data-testid="swd-property-cancel"
            title="Back to the properties, nothing written"
            disabled={shown.pressed}
            run={back}
          >
            Back
          </Button>
          <Button
            buttonRef={applyRef}
            class={`${BASE}-save swd-property-apply`}
            data-testid="swd-property-apply"
            disabled={shown.pressed}
            run={apply}
          >
            Apply
          </Button>
        </div>
      </div>
    </div>
  );
}
