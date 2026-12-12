// A plan as the window's review shows it: each page that changes with its
// lines before and after (folded under its name, the first few open, the
// others' lines made as they are opened), the pages left alone and why.
import { useState } from "preact/hooks";
import { counted } from "../core/operation.ts";
import type { Plan, PlannedPage } from "../core/plan.ts";
import { DiffRuns } from "../../../shared/diffview.tsx";

// Pages shown open at the start
const OPEN = 3;
// Pages listed at most (the rest counted): each a line, its lines before and after made as it is opened
const LISTED = 1000;

/** A page that changes, folded under its name: its lines made as it is first opened (hundreds of pages: only those looked at) */
function ReviewPage({ change, open }: { readonly change: PlannedPage; readonly open: boolean }) {
  // Its runs of lines, made once (as it is first opened), not at each drawing of the review
  const [runs, fill] = useState(() => (open ? change.preview() : undefined));
  return (
    <details class="swg-preview-page" data-testid="swg-preview-page" data-swg-page={change.page} open={open} onToggle={(e) => e.currentTarget.open && !runs && fill(change.preview())}>
      <summary class="swg-preview-summary">
        <span class="swg-preview-name">{change.page}</span>
        <span class="swg-count" data-testid="swg-count">{counted(change.changes, "change")}</span>
      </summary>
      <div class="swg-diff">{runs ? <DiffRuns base="swg" runs={runs} /> : null}</div>
    </details>
  );
}

export function ReviewList({ plan }: { readonly plan: Plan }) {
  return (
    <div class="swg-preview">
      {plan.pages.length ? (
        <div class="swg-preview-pages">
          {plan.pages.slice(0, LISTED).map((change, i) => (
            <ReviewPage key={change.page} change={change} open={i < OPEN} />
          ))}
          {plan.pages.length > LISTED ? <p class="swg-note" data-testid="swg-note">{`and ${counted(plan.pages.length - LISTED, "more page")}`}</p> : null}
        </div>
      ) : (
        <p class="swg-empty">Nothing to change.</p>
      )}
      {plan.skipped.length ? (
        <>
          <h3 class="swg-section">{`Left alone (${plan.skipped.length})`}</h3>
          <ul class="swg-skipped">
            {plan.skipped.map((skip) => (
              <li key={skip.page} data-swg-page={skip.page}>
                <strong>{skip.page}</strong>
                {`: ${skip.reason}`}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}
