// A document's change as a review shows it: each run of lines changed, its
// first line's number, the lines before (removed) and after (added); for
// Silverware Tags' review and Silverware Database's conflicts alike, in each
// plugin's look (`base`: its classes `${base}-diff-run`, `${base}-diff-line-number`,
// `${base}-diff-removed`, `${base}-diff-added`; their CSS shared/diffview.css, written into each plugin's
// style page by the build, scripts/sharedstyles.mjs). Drawn by Preact (`DiffRuns`, in a plugin's tree).
import type { DiffRun } from "./pages/diff.ts";

export type { DiffRun };

type DiffRunsProps = { readonly base: string; readonly runs: readonly DiffRun[] };

/** The runs of a document's change, an element each */
export function DiffRuns({ base, runs }: DiffRunsProps) {
  return (
    <>
      {runs.map((run, at) => (
        <div key={at} class={`${base}-diff-run`} data-testid={`${base}-diff-run`}>
          <div class={`${base}-diff-line-number`}>{`line ${run.line}`}</div>
          {run.removed.map((line, i) => (
            <div key={`r${i}`} class={`${base}-diff-removed`}>
              {line || " "}
            </div>
          ))}
          {run.added.map((line, i) => (
            <div key={`a${i}`} class={`${base}-diff-added`}>
              {line || " "}
            </div>
          ))}
        </div>
      ))}
    </>
  );
}
