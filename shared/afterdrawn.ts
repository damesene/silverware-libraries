// What is done once a change of an island's state is drawn (docs/silverware-preact.md, *State in an island*): the focus
// given to an element the change draws, in a part of the island other than the one acting (a dialog's foot, after its
// body's action). Preact draws what a signal's change asks in a microtask it queues as the change is made (its render
// queue, `queueMicrotask`), so a microtask queued after the change runs once that is drawn. Called after the change,
// never inside a `batch` (its effects, and Preact's queue with them, run as the batch ends). Where the element is the
// acting component's own, its layout effect or ref does it instead.

/** `run` once what the state changed just before is drawn */
export function afterDrawn(run: () => void): void {
  queueMicrotask(run);
}
