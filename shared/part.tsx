// A part of an island drawn by its owner's function (docs/silverware-preact.md, *State in an island*): the signals the
// function reads are the part's subscriptions, so a change of one draws that part again, nothing else.
import type { ComponentChildren } from "preact";

/** What `part` gives, drawn again as a signal it read changes */
export function Part({ part }: { readonly part: () => ComponentChildren }) {
  return <>{part()}</>;
}
