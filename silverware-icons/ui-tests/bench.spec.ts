// A benchmark, not a test (docs/archive/silverware-icons-picker-speed.md; run on request against the playground:
// SW_BENCH=1 npm run test:ui -- silverware-icons/ui-tests/bench.spec.ts --workers 1): the picker's cost on each set
// (its icons.html: the picker in a panel), its data loaded once first, then: the picker opened on the set (the panel's
// picker made anew, as a plugin opens it), a letter typed in its search, its list scrolled to the end, the other set's
// tab pressed. Each action's time to its last change of the page's nodes (held still 500 ms after), the nodes added and
// removed, and the main thread's long tasks (over 50 ms) summed; the picker's nodes after it. The sets by SW_BENCH_SETS
// (by default lucide,emoji). One warm-up left out, then the median, least and most of 5. Printed as JSON lines,
// `BENCH {...}`.
import { expect, type Page, test } from "@playwright/test";

const ON = process.env.SW_BENCH === "1";
const SETS = (process.env.SW_BENCH_SETS ?? "lucide,emoji").split(",");
const RUNS = Number(process.env.SW_BENCH_RUNS ?? 5);

test.skip(!ON || process.env.SW_TARGET === "silverbullet", "a benchmark of the playground: run with SW_BENCH=1 against it");
test.use({ viewport: { width: 1600, height: 1000 } });
// (A benchmark failed is not run again: its numbers would be printed twice)
test.describe.configure({ retries: 0 });
test.setTimeout(600_000);

type Measure = { readonly ms: number; readonly nodes: number; readonly long: number; readonly picker: number };

/** What the page records from its start: the long tasks and each mutation's time and nodes */
async function recording(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const sw = ((window as unknown as { __sw: unknown }).__sw = { tasks: [] as [number, number][], muts: [] as [number, number][] });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) sw.tasks.push([e.startTime, e.duration]);
    }).observe({ type: "longtask", buffered: true });
    new MutationObserver((records) => {
      let n = 0;
      for (const r of records) n += r.addedNodes.length + r.removedNodes.length;
      sw.muts.push([performance.now(), n]);
    }).observe(document, { childList: true, subtree: true });
  });
}

/** From `from` (the page's clock) until nothing is added or removed for 500 ms: the time to the last change, its nodes,
 * its long tasks, the picker's nodes then */
function settled(page: Page, from: number): Promise<Measure> {
  return page.evaluate(async (from) => {
    const sw = (window as unknown as { __sw: { tasks: [number, number][]; muts: [number, number][] } }).__sw;
    const after = () => sw.muts.filter(([t]) => t >= from);
    const end = performance.now() + 60_000;
    while (performance.now() < end) {
      await new Promise((done) => setTimeout(done, 100));
      const last = after().at(-1)?.[0] ?? from;
      if (performance.now() - last > 500) break;
    }
    const muts = after();
    return {
      ms: Math.round((muts.at(-1)?.[0] ?? from) - from),
      nodes: muts.reduce((sum, [, n]) => sum + n, 0),
      long: Math.round(sw.tasks.filter(([t]) => t >= from).reduce((sum, [, d]) => sum + d, 0)),
      picker: document.querySelector("#picker")!.getElementsByTagName("*").length,
    };
  }, from);
}

const now = (page: Page) => page.evaluate(() => performance.now());

/** One run on a set: opened, a letter typed, scrolled to the end, the other set's tab pressed */
async function run(page: Page, set: string): Promise<Record<string, Measure>> {
  await recording(page);
  await page.addInitScript((set) => localStorage.setItem("silverware.icons.lastSet", set), set);
  await page.goto("icons.html");
  const picker = page.locator("#picker").getByTestId("swi-picker");
  await expect(picker.getByRole("listbox").getByRole("option").first()).toBeVisible();
  await settled(page, 0);
  const result: Record<string, Measure> = {};
  // Opened: the panel's picker made anew on the set (the playground opens it again as its Emoji only box changes)
  let from = await now(page);
  await page.evaluate(() => document.querySelector("#emoji-only")!.dispatchEvent(new Event("change")));
  result.open = await settled(page, from);
  await expect(picker.getByRole("textbox")).toBeFocused();
  // A letter typed
  from = await now(page);
  await page.keyboard.type("a");
  result.letter = await settled(page, from);
  // The letter taken off, then the list scrolled to its end
  await page.keyboard.press("Backspace");
  await settled(page, await now(page));
  from = await now(page);
  await picker.getByRole("listbox").evaluate((list) => {
    list.scrollTop = list.scrollHeight;
  });
  result.scrollEnd = await settled(page, from);
  // The other set's tab pressed
  from = await now(page);
  await picker.locator(`[role="tab"]:not([data-swi-set="${set}"])`).first().click();
  result.otherSet = await settled(page, from);
  return result;
}

const stats = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return { median: sorted[Math.floor(sorted.length / 2)], least: sorted[0], most: sorted.at(-1) };
};

for (const set of SETS) {
  test(`the picker on ${set}: opened, a letter, scrolled to the end, the other set`, async ({ browser }) => {
    const runs: Record<string, Measure>[] = [];
    for (let i = 0; i <= RUNS; i++) {
      const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
      const page = await context.newPage();
      try {
        const one = await run(page, set);
        if (i > 0) runs.push(one);
      } finally {
        await context.close();
      }
    }
    const actions = Object.keys(runs[0] ?? {});
    const keys = ["ms", "nodes", "long", "picker"] as const;
    const out = Object.fromEntries(actions.map((action) => [action, Object.fromEntries(keys.map((key) => [key, stats(runs.map((r) => r[action]![key]))]))]));
    console.log(`BENCH ${JSON.stringify({ set, ...out })}`);
  });
}
