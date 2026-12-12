# Silverware Icons: the picker's speed (plan, done)

Status: done (2026-12-07)

Done in step 10 (k): 4233a199 (the benchmark), 550653dc (the conversion), 7422b2c5 (the virtual scroll), 232eac88 (the
review's fixes); the numbers before and after in docs/silverware-core-work.md, *Step 10 (k)*.

The user (2026-12-07): the picker is naive and slow; it wants a refactor for speed, likely a virtual scroll, and a
decision on whether it goes with the picker's Preact conversion (step 10 (k), docs/silverware-core-work.md) or after.

## What it does today

silverware-icons/src/picker.ts (303 lines, el()):
- A set has about 2000 icons (Lucide 2045, emoji 1897). With no search, the picker draws every icon of the set as a
  `<button>`, each a Lucide icon's SVG by `innerHTML`, plus the last used ones above them.
- Every key typed in the search draws the whole list anew (`list.replaceChildren`), every button made again with its
  listeners: about 2000 SVGs parsed on opening, on each set's tab, and on each key while the found set is large.
- The keys' moves read the layout (`columns()`: the first row's `offsetTop`s), and the current icon is an element
  (`aria-activedescendant` its id, `scrollIntoView`).
- No benchmark measures it.

## Decision (confirmed by the user, 2026-12-07)

In part (k), with the conversion, but in commits of their own, in this order:
1. **Benchmark first, on the commit before (k)**: a new `silverware-icons/ui-tests/bench.spec.ts` (`SW_BENCH=1`, as the
   table's and the database's): the picker opened on each set, a letter typed, a set's tab switched, a scroll to the
   end; time to drawn, long tasks, nodes.
2. **The conversion, as it is**: Preact, the same DOM; the picker's baselines hold, as every part of step 10. This is
   the check that the conversion changed nothing.
3. **The virtual scroll**: rows of a fixed height (sections' titles and icons' rows as one list of rows, the columns
   from the list's width, a `ResizeObserver`), only the rows in view and a few around them drawn, keyed so a row kept
   is not drawn again; the keys' moves by index (row and column computed, not read from the layout), the current icon
   scrolled into view by its row before its element is focused or named by `aria-activedescendant`; a set's markup
   made once per value and kept. Its baselines written anew on purpose, the diff read; scenarios for the keys across
   rows out of view, the mouse, the search, a set switched and the last used.
4. **The benchmark again** against step 1's numbers, into the runbook.

Why not after step 10: the virtual scroll is easier in Preact (rows as keyed components) than in el(), and doing it
later would rewrite the same 300 lines twice. Why not in one commit with the conversion: step 2 alone keeps the
baselines as the proof that the conversion changed nothing; the virtual scroll changes what is drawn, so its baselines
change on purpose.

What the user sees changes only in speed: the same look, texts and keys. A browser's find in the page no longer finds
an icon out of view (the search does).
