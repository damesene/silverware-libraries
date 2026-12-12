// What a unit test waits for once a change of an island's state asked something drawn (docs/silverware-preact.md,
// *State in an island*): Preact draws it in microtasks, so microtasks are gone through until it shows, never a timer
// (jsdom's next frame lays nothing out, and closes a menu seen out of view).

/**
 * `check` once what it reads is drawn: run after each microtask until it neither throws (an `expect` not met) nor gives
 * `null` or `false` (an element not found); what it gave, or its last error or one saying nothing was drawn after 100
 */
export async function drawnUntil<T>(check: () => T | null | false): Promise<T> {
  let last: unknown;
  for (let i = 0; i < 100; i++) {
    try {
      const found = check();
      if (found !== null && found !== false) return found;
      last = undefined;
    } catch (e) {
      last = e;
    }
    await Promise.resolve();
  }
  throw last ?? new Error("drawnUntil: what was asked is not drawn");
}
