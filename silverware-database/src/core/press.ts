// A press under way on a document: what goes as a field is left by a press (a filter's help under it, in the flow)
// moves what lies under the pointer, so the press's own click would land on nothing (an item's name pressed under a
// filter's help opened no item). It stays until the press is over.

// How long after a pointer is let go its click is waited for (a press moved away, a drag, has none). A finger's tap
// moves the focus after its pointerup, as its click comes (a mouse's at its pointerdown): the press is under way till then.
// The peek's own wait for the click of a press beside it (modules/peek/panel.tsx, CLICK_WAIT_MS), kept alike: the core
// imports no module, a module only the core's types
const CLICK_WAIT_MS = 400;

type Presses = { down: boolean; count: number; readonly over: Set<() => void>; late?: ReturnType<typeof setTimeout> };

// Per document: whether a press is under way, and what waits for its end; followed from the first time it is asked for
const presses = new WeakMap<Document, Presses>();

/** Begins following the presses on a document (as a field takes the focus: before the press that will take it away) */
export function followPresses(doc: Document): void {
  if (presses.has(doc)) return;
  const state: Presses = { down: false, count: 0, over: new Set() };
  presses.set(doc, state);
  // (Ended after the click's own handlers; not where another press began meanwhile: what waits, waits for its end)
  const end = () => {
    clearTimeout(state.late);
    state.late = undefined;
    const press = state.count;
    setTimeout(() => {
      if (state.count !== press) return;
      state.down = false;
      const waiting = [...state.over];
      state.over.clear();
      for (const run of waiting) run();
    });
  };
  doc.addEventListener(
    "pointerdown",
    () => {
      clearTimeout(state.late);
      state.late = undefined;
      state.count++;
      state.down = true;
    },
    true,
  );
  doc.addEventListener(
    "pointerup",
    () => {
      clearTimeout(state.late);
      state.late = setTimeout(() => {
        state.late = undefined;
        end();
      }, CLICK_WAIT_MS);
    },
    true,
  );
  doc.addEventListener("pointercancel", end, true);
  doc.addEventListener("click", end, true);
  // (A press whose end never comes to the document: the window left during it)
  doc.defaultView?.addEventListener("blur", end);
}

/** Whether a press is under way on the document now: a pointer down, or let go and its click not come yet */
export function pressHeld(doc: Document): boolean {
  return !!presses.get(doc)?.down;
}

/** Runs `run` now where no press is under way on the document, else once it is over: after its click, or where none comes */
export function afterPress(doc: Document, run: () => void): void {
  const state = presses.get(doc);
  if (!state?.down) return run();
  state.over.add(run);
}
