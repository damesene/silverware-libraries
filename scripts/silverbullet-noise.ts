// Errors SilverBullet itself logs in the browser's console, none of a plugin's: each plugin's UI tests fail a test on
// any error of the page but these (its helpers.ts `page` fixture), each kept here with why it is no failure of ours.
// A plugin's own exceptions (a 404 it does not avoid, a browser's warning of its own) stay in its helpers.

const NOISE: readonly { readonly pattern: RegExp; readonly why: string }[] = [
  {
    // SilverBullet's index worker, busy (a CI runner under load, a test's pages indexed while others' are): a page's
    // indexing given up after 30 s, said as the event that asked for it failed
    pattern: /indexDocument|document:index/,
    why: "SilverBullet's indexing of a page timed out (its worker busy under load)",
  },
  {
    // SilverBullet after 2.12.1, as it starts (2026-11-22): its commands told before its editor is made,
    // `commandsUpdated` dispatching to an editor view not there yet (its stack in its client alone)
    pattern: /commandsUpdated[\s\S]*reading 'dispatch'|reading 'dispatch'[\s\S]*commandsUpdated/,
    why: "SilverBullet's commands told before its editor is made, as it starts",
  },
  {
    // SilverBullet after 2.12.1, as it starts (2026-11-22): its page list told (`file:listed`) to a listener of its own
    // not made yet, its stack in its client alone (no plugin of ours listens to the event)
    pattern: /dispatching event file:listed : TypeError: \S+ is not a function/,
    why: "SilverBullet's page list told to a listener of its own not made yet, as it starts",
  },
  {
    // SilverBullet 3.0.0, as it starts (seen 2026-12-02 and 2026-12-03): its index plug's worker asks for the queue's
    // stats on a timer of its own (plugs/index/queue.ts, the index's progress) while SilverBullet loads its plugs
    // again (`reloadPlugsFromSpace` unloads every plug first), and the call of a plug no longer loaded is refused
    // (client/plugos/system.ts); no plugin of ours calls it
    pattern: /Plug index not found while attempting to invoke mq\.getQueueStats/,
    why: "SilverBullet's index plug asking for its queue's stats while its plugs are loaded again, as it starts",
  },
];

/** Whether an error of the page's console, or one thrown in it (its stack given), is SilverBullet's own, none of a plugin's (`NOISE`) */
export function silverBulletsOwnError(text: string): boolean {
  return NOISE.some((one) => one.pattern.test(text));
}
