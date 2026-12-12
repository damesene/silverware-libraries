// The header held at the top of the page's view as a long table scrolls past
import type { Page } from "@playwright/test";
import { expect, header, markdown, menu, rendersAnew, setPage, settled, shownBar, startingOn, table, tableIcon, test, withSettings } from "./helpers.ts";

test.describe("Rows pinned to the bottom", () => {
  test("a scroller with a bottom padding (as SilverBullet's, to scroll past the end): the row at the table's bottom while it is in view", async ({ page }) => {
    await page.addStyleTag({ content: ".cm-scroller { padding-bottom: 360px !important; }" });
    // Low in the view: within its bottom 360px, which the padding takes from sticky positioning
    const filler = Array.from({ length: 6 }, (_, i) => `Line ${i + 1} of text above the table.`).join("\n\n");
    await setPage(page, `# T\n\n${filler}\n\n| Customer | Bags |\n|---|--:|\n| A | 6 |\n| B | 2 |\n| Total | 8 |\n| <meta core.table core.pin-bottom='1'> |\n\nMore text.\n`);
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(3);
    const at = await table(page).evaluate((w) => {
      const t = w.querySelector("table")!;
      return { table: t.getBoundingClientRect().bottom, foot: t.tFoot!.getBoundingClientRect().bottom, view: document.querySelector(".cm-scroller")!.getBoundingClientRect().bottom };
    });
    // (The table wholly in view, its bottom within the view's bottom 360px)
    expect(at.table).toBeLessThan(at.view);
    expect(at.table).toBeGreaterThan(at.view - 360);
    expect(Math.round(at.foot)).toBe(Math.round(at.table));
  });
});

test.describe("The held header and the rows pinned to the bottom", () => {
  test("the table's end going up past the view's top: the header gives way to the bottom rows, never under them", async ({ page }) => {
    const rows = Array.from({ length: 6 }, (_, i) => `| Row ${i + 1} | ${i} |`).join("\n");
    const filler = (lines: number) => Array.from({ length: lines }, (_, i) => `Line ${i + 1}.`).join("\n\n");
    // Little text above (SilverBullet's editor leaves a table far below the view out of the document), room to scroll below
    await setPage(page, `# T\n\n${filler(6)}\n\n| Name | Qty |\n|---|---|\n${rows}\n| Total | 15 |\n| <meta core.table core.pin-bottom='1'> |\n\n${filler(30)}\n`);
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(7);
    // The table's top at the view's top, then up by steps until it is gone
    const start = await table(page).evaluate((w) => {
      const scroller = document.querySelector(".cm-scroller")!;
      return scroller.scrollTop + w.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    });
    for (let step = 0; step < 14; step++) {
      await page.evaluate((top) => (document.querySelector(".cm-scroller")!.scrollTop = top), start + step * 25);
      // (Measured once what the scroll moves is placed: its frames, not a time)
      await settled(page);
      const at = await table(page).evaluate((w) => {
        const t = w.querySelector("table")!;
        return { head: t.tHead!.getBoundingClientRect().bottom, foot: t.tFoot!.getBoundingClientRect().top };
      });
      expect(at.head).toBeLessThanOrEqual(at.foot + 0.5);
    }
  });
});

test.describe("The held header", () => {
  test("a table near the page's top: its header where the table starts, the page not scrolled, its first row not covered", startingOn("Intro\n| Name | Qty |\n|---|---|\n| Pear | 3 |\n| Fig | 2 |\n\nText under.\n"), async ({ page }) => {
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(2);
    const at = await table(page).evaluate((w) => {
      const r = (e: Element) => e.getBoundingClientRect();
      return { view: r(document.querySelector(".cm-scroller")!).top, table: r(w.querySelector("table")!).top, head: r(w.querySelector("thead")!), row: r(w.querySelector("tbody tr")!).top };
    });
    // (Nearer the view's top than the toolbar's two rows and their gap above the header: the case)
    expect(at.table - at.view).toBeLessThan(66);
    expect(Math.round(at.head.top)).toBe(Math.round(at.table));
    expect(at.row).toBeGreaterThanOrEqual(at.head.bottom - 0.5);
    // The toolbar above the header (less of a gap, the room being small), not over its names
    await table(page).locator("tbody tr td").first().hover();
    const bar = (await shownBar(page).boundingBox())!;
    expect(bar.y + bar.height).toBeLessThanOrEqual(at.head.top + 0.5);
    expect(bar.y).toBeGreaterThanOrEqual(at.view - 0.5);
  });

  test("a table with a maximum height: a thin scrollbar of its own; held by the page, its scrollbar clear (none up past the header), its width kept; back as its top is in view", withSettings({ "silverware.table.maxHeight": 300 }), async ({ page }) => {
    const rows = Array.from({ length: 40 }, (_, i) => `| Row ${i + 1} | ${i * 3} |`).join("\n");
    const filler = Array.from({ length: 30 }, (_, i) => `Line ${i + 1}.`).join("\n\n");
    await setPage(page, `# Test\n\nText above.\n\n| Name | Qty |\n|---|---|\n${rows}\n\n${filler}\n`);
    // (Its rows counted: the page before it, shown until the new text is rendered, has tables of its own)
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(40);
    const look = () =>
      table(page).evaluate((w) => ({ width: getComputedStyle(w).scrollbarWidth, color: getComputedStyle(w).scrollbarColor, inner: w.clientWidth, held: w.hasAttribute("data-swt-held-by-page") }));
    const before = await look();
    expect(before.width).toBe("thin");
    expect(before.held).toBe(false);
    expect(before.color).not.toMatch(/^transparent transparent$|rgba\(0, 0, 0, 0\) rgba\(0, 0, 0, 0\)/);
    // Its rows past the height scrolled to in the box (a host clipping its tables' box clipped them, no scrollbar)
    const scrolls = await table(page).evaluate((w) => {
      w.scrollTop = 100;
      const scrolled = w.scrollTop;
      w.scrollTop = 0;
      return { overflow: getComputedStyle(w).overflowY, scrolled };
    });
    expect(scrolls.overflow).toBe("auto");
    expect(scrolls.scrolled).toBe(100);
    // The page scrolled so the box's top is 100 px above the view's top: the header held by the page
    await page.evaluate(() => {
      const scroller = document.querySelector(".cm-scroller")!;
      const box = document.querySelector(".sb-table-widget")!;
      scroller.scrollTop += box.getBoundingClientRect().top - scroller.getBoundingClientRect().top + 100;
    });
    await settled(page);
    await expect(table(page).locator("thead")).toHaveAttribute("data-swt-stuck");
    const held = await look();
    expect(held.held).toBe(true);
    expect(held.color).toMatch(/^transparent transparent$|rgba\(0, 0, 0, 0\) rgba\(0, 0, 0, 0\)/);
    expect(held.inner).toBe(before.inner);
    // The box's top in view again: its scrollbar back
    await page.evaluate(() => {
      const scroller = document.querySelector(".cm-scroller")!;
      const box = document.querySelector(".sb-table-widget")!;
      scroller.scrollTop += box.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 150;
    });
    await settled(page);
    expect((await look()).held).toBe(false);
  });

  test("a table with a maximum height scrolled in its box: its header held at the box's top by the browser at once, no frame of it scrolled away", withSettings({ "silverware.table.maxHeight": 300 }), async ({ page }) => {
    const rows = Array.from({ length: 40 }, (_, i) => `| Row ${i + 1} | ${i * 3} |`).join("\n");
    await setPage(page, `# Test\n\nText above.\n\n| Name | Qty |\n|---|---|\n${rows}\n\nText below.\n`);
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(40);
    // (Its header sticky against its box: told as the table is laid out, after its rows are drawn)
    await expect(table(page)).toHaveAttribute("data-swt-sticky-inside");
    // Scrolled and read in one go, before any scroll event's script: where the browser alone holds the header
    const at = await table(page).evaluate((w) => {
      w.scrollTop = 250;
      return { head: w.querySelector("thead")!.getBoundingClientRect().top, box: w.getBoundingClientRect().top + w.clientTop };
    });
    expect(Math.abs(at.head - at.box)).toBeLessThan(1);
  });

  test("a table with a maximum height whose header the page holds: at the view's top, no room above it, scrolled in its box or not", withSettings({ "silverware.table.maxHeight": 300 }), async ({ page }) => {
    const rows = Array.from({ length: 40 }, (_, i) => `| Row ${i + 1} | ${i * 3} |`).join("\n");
    const filler = Array.from({ length: 30 }, (_, i) => `Line ${i + 1}.`).join("\n\n");
    await setPage(page, `# Test\n\nText above.\n\n| Name | Qty |\n|---|---|\n${rows}\n\n${filler}\n`);
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(40);
    for (const inner of [0, 200]) {
      await table(page).evaluate((w, inner) => (w.scrollTop = inner), inner);
      // The page scrolled so the box's top is 100 px above the view's top
      await page.evaluate(() => {
        const scroller = document.querySelector(".cm-scroller")!;
        const box = document.querySelector(".sb-table-widget")!;
        scroller.scrollTop += box.getBoundingClientRect().top - scroller.getBoundingClientRect().top + 100;
      });
      await settled(page);
      await expect(table(page).locator("thead")).toHaveAttribute("data-swt-stuck");
      const at = await table(page).evaluate((w) => ({ head: w.querySelector("thead")!.getBoundingClientRect().top, view: document.querySelector(".cm-scroller")!.getBoundingClientRect().top }));
      expect(Math.abs(at.head - at.view), `scrolled ${inner} px in its box`).toBeLessThan(2);
      // (Back where the box's top is in view, for the next)
      await page.evaluate(() => (document.querySelector(".cm-scroller")!.scrollTop = 0));
      await settled(page);
    }
  });

  test("a table of the plain theme (no header color) scrolled in its box: its header held in the page's color, no row showing through it", withSettings({ "silverware.table.maxHeight": 300, "silverware.table.modules.themes.theme": "plain" }), async ({ page }) => {
    const rows = Array.from({ length: 40 }, (_, i) => `| Row ${i + 1} | ${i * 3} |`).join("\n");
    await setPage(page, `# Test\n\nText above.\n\n| Name | Qty |\n|---|---|\n${rows}\n\nText below.\n`);
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(40);
    await expect(table(page)).toHaveAttribute("data-swt-theme", "plain");
    // (Held against its box: the path of a table scrolling in one)
    await expect(table(page)).toHaveAttribute("data-swt-sticky-inside");
    await table(page).evaluate((w) => (w.scrollTop = 250));
    await settled(page);
    await expect(table(page).locator("thead")).toHaveAttribute("data-swt-stuck");
    // What lies under the header's cells, its own ground: the page's color, opaque
    const grounds = await table(page).evaluate((w) => {
      const sample = document.createElement("div");
      sample.style.backgroundColor = "var(--root-background-color, #fff)";
      document.body.append(sample);
      const color = getComputedStyle(sample).backgroundColor;
      sample.remove();
      return { head: getComputedStyle(w.querySelector("thead")!).backgroundColor, page: color };
    });
    expect(grounds.head).not.toMatch(/^(transparent|rgba\(0, 0, 0, 0\))$/);
    expect(grounds.head).toBe(grounds.page);
  });

  test("a table wider than its box (scrolling sideways) whose header the page holds: at the view's top, sticky against its box", async ({ page }) => {
    const head = Array.from({ length: 18 }, (_, i) => `Column ${i + 1}`);
    const rows = Array.from({ length: 40 }, (_, r) => `| ${head.map((_, c) => `r${r}c${c}`).join(" | ")} |`).join("\n");
    await setPage(page, `# Test\n\nText above.\n\n| ${head.join(" | ")} |\n|${head.map(() => "---").join("|")}|\n${rows}\n\nText below.\n`);
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(40);
    await expect(table(page)).toHaveAttribute("data-swt-sticky-inside");
    await page.evaluate(() => {
      const scroller = document.querySelector(".cm-scroller")!;
      const box = document.querySelector(".sb-table-widget")!;
      scroller.scrollTop += box.getBoundingClientRect().top - scroller.getBoundingClientRect().top + 300;
    });
    await settled(page);
    await expect(table(page).locator("thead")).toHaveAttribute("data-swt-stuck");
    const at = await table(page).evaluate((w) => ({ head: w.querySelector("thead")!.getBoundingClientRect().top, view: document.querySelector(".cm-scroller")!.getBoundingClientRect().top }));
    expect(Math.abs(at.head - at.view)).toBeLessThan(2);
  });

  test("a table with a maximum height, its box taken up past the view's top: its header held no further than the box, gone with it, no dot of the + left", withSettings({ "silverware.table.maxHeight": 300 }), async ({ page }) => {
    const rows = Array.from({ length: 40 }, (_, i) => `| Row ${i + 1} | ${i * 3} |`).join("\n");
    const filler = Array.from({ length: 40 }, (_, i) => `Line ${i + 1}.`).join("\n\n");
    await setPage(page, `# Test\n\nText above.\n\n| Name | Qty |\n|---|---|\n${rows}\n\n${filler}\n`);
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(40);
    // A cell selected: the table has the focus, its dots show
    await table(page).locator("tr[data-swt-row]").first().locator("td").first().click();
    const dots = page.getByTestId("swt-insert-dots").locator(":scope > span:not([hidden])").filter({ visible: true });
    await expect(dots.first()).toBeVisible();
    // The page scrolled so the box's bottom is 20 px above the view's top (its table, longer, still below it)
    await page.evaluate(() => {
      const scroller = document.querySelector(".cm-scroller")!;
      const box = document.querySelector(".sb-table-widget")!;
      scroller.scrollTop += box.getBoundingClientRect().bottom - scroller.getBoundingClientRect().top + 20;
    });
    await settled(page);
    const at = await table(page).evaluate((w) => ({ head: w.querySelector("thead")!.getBoundingClientRect().bottom, box: w.getBoundingClientRect().bottom, view: document.querySelector(".cm-scroller")!.getBoundingClientRect().top }));
    expect(at.box).toBeLessThan(at.view);
    expect(at.head).toBeLessThanOrEqual(at.box + 0.5);
    await expect(dots).toHaveCount(0);
  });

  test("held at the view's top as the page scrolls past the table, no band above it; the toolbar over its right end", async ({ page }) => {
    const rows = Array.from({ length: 60 }, (_, i) => `| Row ${i + 1} | ${i * 3} |`).join("\n");
    await setPage(page, `# Test\n\nText above.\n\n| Name | Qty |\n|---|---|\n${rows}\n\nText below.\n`);
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(60);
    await page.evaluate(() => (document.querySelector(".cm-scroller")!.scrollTop = 913));
    await expect(table(page).locator("thead")).toHaveAttribute("data-swt-stuck");
    const view = await page.locator(".cm-scroller").evaluate((s) => s.getBoundingClientRect().top);
    // (The user's decision, 2026-12-07: the room once kept above it for the toolbar showed as an empty band in the card)
    await expect.poll(async () => Math.round((await table(page).locator("thead").boundingBox())!.y - view)).toBe(0);
    // Seen there, not under what SilverBullet lays at its view's top
    const head = (await table(page).locator("thead").boundingBox())!;
    expect(await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest("thead"), { x: head.x + 10, y: head.y + head.height / 2 })).toBe(true);
    // (A row in view under it hovered: a locator's hover would scroll its row into view first)
    await page.mouse.move(head.x + 40, head.y + head.height + 30);
    const shown = shownBar(page);
    // (Placed a frame after the hover: read once it is over the header)
    await expect.poll(async () => (await shown.boundingBox())?.y ?? -1).toBeGreaterThanOrEqual(head.y - 0.5);
    const bar = (await shown.boundingBox())!;
    expect(bar.y + bar.height).toBeLessThanOrEqual(head.y + head.height + 0.5);
    expect(bar.x + bar.width).toBeGreaterThan(head.x + head.width / 2);
  });

  test("full screen, a theme collapsing the table's borders: no row shows above the held header", async ({ page }) => {
    const rows = Array.from({ length: 60 }, (_, i) => `| Row ${i + 1} | ${i * 3} |`).join("\n");
    await setPage(page, `# Test\n\n| Name | Qty |\n|---|---|\n${rows}\n`);
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(60);
    // (border-collapse: collapse, as a theme of the user's has it: the browser paints no box-shadow of a cell then)
    await page.addStyleTag({ content: ".sb-table-widget table { border-collapse: collapse; }" });
    await table(page).locator("tbody tr td").first().hover();
    await (await tableIcon(page, "Full screen")).click();
    const box = page.locator(".sb-table-widget.swt-over-window");
    await expect(box).toBeVisible();
    await box.evaluate((b) => (b.scrollTop = 600));
    const top = await box.evaluate((b) => b.getBoundingClientRect().top);
    await expectCovered(page, top);
  });
});

// From `top` down to the held header's top (but the columns' letters, which are drawn there), the page's color
// alone: read from the pixels, as what failed was the browser not painting a cover it had
async function expectCovered(page: Page, top: number): Promise<void> {
  const head = (await table(page).locator("thead").boundingBox())!;
  const first = (await table(page).locator("thead tr").first().locator("> td").first().boundingBox())!;
  // The rows' band between the view's top and the letters (the letters sit just above the header)
  const band = { x: Math.ceil(first.x + 2), y: Math.ceil(top + 1), width: Math.floor(head.width - 4), height: Math.floor(head.y - top - 30) };
  expect(band.height).toBeGreaterThan(10);
  const shot = (await page.screenshot({ clip: band })).toString("base64");
  const colors = await page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, img.width, img.height).data;
    const seen = new Set<number>();
    for (let i = 0; i < px.length; i += 4) seen.add((px[i]! << 16) | (px[i + 1]! << 8) | px[i + 2]!);
    return seen.size;
  }, shot);
  expect(colors).toBe(1);
}

// The user's decision (2026-12-07): with no room above a held header the toolbar lay over the header's right end and
// covered its last column's name; there it shows only its ⋯, which unfolds the whole bar in the same place
const HELD_PAGE = `# Test\n\nText above.\n\n| Name | Quantity of goods |\n|---|---|\n${Array.from({ length: 60 }, (_, i) => `| Row ${i + 1} | ${i * 3} |`).join("\n")}\n\nText below.\n`;

test.describe("The toolbar over a held header", () => {
  test("only its ⋯ at the header's right corner, the last column's name seen beside it; hovered, the whole bar unfolds in the same place and its ⋯ menu works; left, it folds; the page scrolled back, the whole bar above the header", startingOn(HELD_PAGE), async ({ page }) => {
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(60);
    await holdHeader(page);
    const head = (await table(page).locator("thead").boundingBox())!;
    // (A row in view under it hovered: a locator's hover would scroll its row into view first)
    await page.mouse.move(head.x + 40, head.y + head.height + 30);
    const bar = shownBar(page);
    const more = bar.getByRole("button", { name: "More", exact: true });
    // (Placed a frame after the hover: read once it is over the header)
    await expect.poll(async () => (await bar.boundingBox())?.y ?? -1).toBeGreaterThanOrEqual(head.y - 0.5);
    await expect(more).toBeVisible();
    await expectFolded(page);
    const folded = (await more.boundingBox())!;
    // At the header's right corner, within it, small
    expect(folded.x + folded.width).toBeLessThanOrEqual(head.x + head.width + 0.5);
    expect(folded.x + folded.width).toBeGreaterThan(head.x + head.width - 30);
    expect(folded.y).toBeGreaterThanOrEqual(head.y - 0.5);
    expect(folded.y + folded.height).toBeLessThanOrEqual(head.y + head.height + 0.5);
    expect(folded.width).toBeLessThanOrEqual(32);
    // The last column's name: what is left of the ⋯ is the header's, nothing of the toolbar over it
    const last = (await header(page, 1).boundingBox())!;
    const covered = await page.evaluate(
      ({ from, to, y }) => {
        const over: number[] = [];
        for (let x = from; x < to; x += 4) if (!document.elementFromPoint(x, y)?.closest("thead")) over.push(x);
        return over;
      },
      { from: Math.ceil(last.x + 2), to: Math.floor(folded.x - 2), y: last.y + last.height / 2 },
    );
    expect(covered).toEqual([]);
    // Hovered: the whole bar, its ⋯ where it was
    await more.hover();
    await expectUnfolded(page);
    expect(await more.boundingBox()).toEqual(folded);
    // Left (a row under it hovered): folded again
    await page.mouse.move(head.x + 40, head.y + head.height + 30);
    await expectFolded(page);
    // A command from the bar unfolded: its ⋯ menu's Format table
    await more.hover();
    await expectUnfolded(page);
    await more.click();
    const format = menu(page).getByTestId("swt-menu-item").filter({ hasText: /^Format table$/ });
    await expect(format).toBeVisible();
    await rendersAnew(page, () => format.click());
    await expect.poll(() => markdown(page)).toContain("| Name   | Quantity of goods |");
    // The page scrolled back, the header in its place: the whole bar above it as before
    // (By the wheel, as a user: a table written keeps its place in the view a while, until the user scrolls)
    await page.mouse.wheel(0, -5000);
    await expect(table(page).locator("thead")).not.toHaveAttribute("data-swt-stuck");
    await table(page).locator("tbody tr td").first().hover();
    const placed = table(page).locator("thead");
    await expect.poll(async () => {
      const b = await bar.boundingBox();
      return b ? b.y + b.height <= (await placed.boundingBox())!.y + 0.5 : false;
    }).toBe(true);
    await expectUnfolded(page);
  });
});

test.describe("The toolbar over a held header, its names shown", () => {
  // (A narrow window: a table as wide as the page, too narrow for both rows side by side)
  test.use({ viewport: { width: 300, height: 800 } });

  test("a narrow table, the names' row above the icons: folded, its ⋯ still at the header's right corner; hovered, the names unfold above it, the ⋯ where it was", withSettings({ "silverware.table.toolbarNames": "always" }), async ({ page }) => {
    await setPage(page, `# Test\n\nText above.\n\n| N | Q |\n|---|---|\n${Array.from({ length: 60 }, (_, i) => `| ${i + 1} | ${i * 3} |`).join("\n")}\n\nText below.\n`);
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(60);
    await holdHeader(page);
    const head = (await table(page).locator("thead").boundingBox())!;
    await page.mouse.move(head.x + 10, head.y + head.height + 30);
    const bar = shownBar(page);
    const more = bar.getByRole("button", { name: "More", exact: true });
    await expect(more).toBeVisible();
    await expectFolded(page);
    // (The case: the names' row laid out above the icons', the table too narrow for both side by side)
    const rows = await bar.evaluate((b) => ({ names: b.querySelector("[data-testid='swt-bar-names']")!.getBoundingClientRect().bottom, main: b.querySelector("[data-testid='swt-bar-main']")!.getBoundingClientRect().top }));
    expect(rows.names).toBeLessThanOrEqual(rows.main + 0.5);
    const folded = (await more.boundingBox())!;
    expect(folded.y).toBeGreaterThanOrEqual(head.y - 0.5);
    expect(folded.y + folded.height).toBeLessThanOrEqual(head.y + head.height + 0.5);
    await more.hover();
    await expectUnfolded(page);
    await expect(bar.getByTestId("swt-bar-names")).toBeVisible();
    expect(await more.boundingBox()).toEqual(folded);
  });
});

// A named table's tab hidden while its toolbar shows over it, folded to its ⋯ or not (the user's decision, 2026-12-08:
// the menu seen, no tab; the tab back once the bar is gone)
test.describe("The table's name hidden while its folded ⋯ shows over a held header", () => {
  const named = (name: string, header = "| Name | Quantity of goods |\n|---|---|") =>
    `# Test\n\nText above.\n\n${header}\n${Array.from({ length: 60 }, (_, i) => `| Row ${i + 1} | ${i * 3} |`).join("\n")}\n| <meta core.table core.name='${name}'> |\n\nText below.\n`;

  test("the table hovered: the ⋯ at the corner, no tab; the bar unfolded, none; the pointer gone from the table, the bar gone, the tab back", startingOn(named("table1")), async ({ page }) => {
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(60);
    await holdHeader(page);
    const tab = page.getByTestId("swt-table-label").filter({ visible: true });
    const bar = shownBar(page);
    // Not hovered: the tab in the header's corner, no bar
    await expect(tab).toHaveText("table1");
    await expect(bar).toHaveCount(0);
    const head = (await table(page).locator("thead").boundingBox())!;
    await page.mouse.move(head.x + 40, head.y + head.height + 30);
    const more = shownBar(page).locator("button[aria-label='More']");
    await expect.poll(async () => (await more.boundingBox())?.y ?? -1).toBeGreaterThanOrEqual(head.y - 0.5);
    await expectFolded(page);
    const folded = (await more.boundingBox())!;
    // The ⋯ at the header's right corner, as without a name; the tab gone (still so once what the hover started is done)
    expect(folded.x + folded.width).toBeGreaterThan(head.x + head.width - 30);
    expect(folded.x + folded.width).toBeLessThanOrEqual(head.x + head.width + 0.5);
    await expect(tab).toHaveCount(0);
    await settled(page);
    await expect(tab).toHaveCount(0);
    // Unfolded (the ⋯ hovered): no tab, the ⋯ where it was
    await more.hover();
    await expectUnfolded(page);
    expect(await more.boundingBox()).toEqual(folded);
    await settled(page);
    await expect(tab).toHaveCount(0);
    // A row hovered: folded again, still no tab
    await page.mouse.move(head.x + 40, head.y + head.height + 30);
    await expectFolded(page);
    await settled(page);
    await expect(tab).toHaveCount(0);
    // The page scrolled to its top, the pointer then on the text above the table, further than its hover (20 px) and the
    // +'s band (32 px) reach above its header: the bar gone, the tab back above the header
    await page.locator(".cm-scroller").evaluate((s) => (s.scrollTop = 0));
    await expect(table(page).locator("thead")).not.toHaveAttribute("data-swt-stuck");
    const top = (await table(page).locator("thead").boundingBox())!.y;
    const view = await page.locator(".cm-scroller").evaluate((s) => s.getBoundingClientRect().top);
    expect(top - 50).toBeGreaterThan(view);
    await page.mouse.move(head.x + 40, top - 50, { steps: 4 });
    await expect(bar).toHaveCount(0);
    await expect(tab).toHaveText("table1");
    await expect
      .poll(async () => {
        const t = (await tab.boundingBox())!;
        return t.y + t.height;
      })
      .toBeLessThanOrEqual(top + 0.5);
  });

  test("a narrow table with a long name: no tab while the ⋯ shows, every point of the ⋯ its own, pressed at its left edge its menu", startingOn(named("QuarterlyRevenueByRegionAndProductLineOfTheYear", "| N | Q |\n|---|---|")), async ({ page }) => {
    // (A narrow window: a table as wide as the page, narrower than its name)
    await page.setViewportSize({ width: 320, height: 800 });
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(60);
    await holdHeader(page);
    const tab = page.getByTestId("swt-table-label").filter({ visible: true });
    await expect(tab).toHaveCount(1);
    const head = (await table(page).locator("thead").boundingBox())!;
    expect(head.width).toBeLessThan(320);
    await page.mouse.move(head.x + 10, head.y + head.height + 30);
    const more = shownBar(page).locator("button[aria-label='More']");
    await expect.poll(async () => (await more.boundingBox())?.y ?? -1).toBeGreaterThanOrEqual(head.y - 0.5);
    await expectFolded(page);
    await expect(tab).toHaveCount(0);
    await settled(page);
    await expect(tab).toHaveCount(0);
    // The ⋯ whole: every point of it is the ⋯'s
    const box = (await more.boundingBox())!;
    const hits = await page.evaluate(({ x, y, width, height }) => {
      const missed: string[] = [];
      for (let dx = 1; dx < width; dx += 3)
        for (let dy = 1; dy < height; dy += 3) if (!document.elementFromPoint(x + dx, y + dy)?.closest("button[aria-label='More']")) missed.push(`${dx},${dy}`);
      return missed;
    }, box);
    expect(hits).toEqual([]);
    // Pressed at its left edge: its menu
    await page.mouse.move(box.x + 2, box.y + box.height / 2);
    await page.mouse.click(box.x + 2, box.y + box.height / 2);
    await expect(menu(page).getByTestId("swt-menu-item").filter({ hasText: /^Format table$/ })).toBeVisible();
  });
});

// What asks for attention in the bar (Recalculate highlighted) is not seen while it is folded: a dot on its ⋯ says so
// (the user's decision, 2026-12-10, step 10's overview item 13)
test.describe("The toolbar over a held header, something asking for attention", () => {
  const stale = `# Test\n\nText above.\n\n| Name | Qty | Sum |\n|---|---|---|\n| Row 1 | 3 | 5 <meta formulas.f='=1+1'> |\n${Array.from({ length: 59 }, (_, i) => `| Row ${i + 2} | ${i * 3} | |`).join("\n")}\n\nText below.\n`;
  const dot = (page: Page) => shownBar(page).getByRole("button", { name: "More", exact: true }).evaluate((b) => getComputedStyle(b, "::after").content);

  test("folded, a dot on its ⋯ while Recalculate is highlighted; unfolded, none on the ⋯; nothing to say, none folded", startingOn(stale), async ({ page }) => {
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(60);
    await holdHeader(page);
    const head = (await table(page).locator("thead").boundingBox())!;
    await page.mouse.move(head.x + 40, head.y + head.height + 30);
    const bar = shownBar(page);
    const more = bar.getByRole("button", { name: "More", exact: true });
    await expect.poll(async () => (await more.boundingBox())?.y ?? -1).toBeGreaterThanOrEqual(head.y - 0.5);
    await expectFolded(page);
    await expect.poll(() => dot(page)).not.toBe("none");
    // Unfolded: Recalculate seen highlighted itself, no dot on the ⋯
    await more.hover();
    await expectUnfolded(page);
    await expect.poll(() => dot(page)).toBe("none");
    // Recalculated: nothing asks for attention, no dot folded
    await rendersAnew(page, () => bar.getByRole("button", { name: "Recalculate" }).click());
    await expect.poll(() => markdown(page)).toContain("| 2 <meta formulas.f='=1+1'>");
    await page.mouse.move(head.x + 40, head.y + head.height + 30);
    await expectFolded(page);
    await expect.poll(() => dot(page)).toBe("none");
  });
});

// The bar unfolded by a mouse over its ⋯ stays so while the mouse is near it (the user's wish, 2026-12-08: 10 px, the user's figure since 2026-12-10)
test.describe("The toolbar over a held header, a mouse near it", () => {
  test("unfolded, 8 px beside it keeps it so, 11 px folds it; folded, a press 8 px beside it is the header's", startingOn(HELD_PAGE), async ({ page }) => {
    await expect(table(page).locator("tr[data-swt-row]")).toHaveCount(60);
    await holdHeader(page);
    const head = (await table(page).locator("thead").boundingBox())!;
    await page.mouse.move(head.x + 40, head.y + head.height + 30);
    const bar = shownBar(page);
    const more = bar.getByRole("button", { name: "More", exact: true });
    await expect.poll(async () => (await more.boundingBox())?.y ?? -1).toBeGreaterThanOrEqual(head.y - 0.5);
    await expectFolded(page);
    const row = (await bar.getByTestId("swt-bar-main").boundingBox())!;
    // Folded: what is 8 px left of it and below it is the page's (the header, a row), none of the bar's
    const beside = [
      { x: row.x - 8, y: row.y + row.height / 2 },
      { x: row.x + row.width / 2, y: row.y + row.height + 8 },
    ];
    for (const at of beside) expect(await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest("[data-testid='swt-bar']"), at), `${at.x},${at.y}`).toBe(false);
    // Each way out of the bar unfolded: 8 px beside it, still unfolded
    for (const at of beside) {
      await more.hover();
      await expectUnfolded(page);
      await page.mouse.move(at.x, at.y, { steps: 4 });
      await settled(page);
      await expectUnfolded(page);
    }
    // 11 px beside it, past the grace's 10: folded (measured from the bar itself as it shows unfolded, the grace's own box)
    const unfolded = (await bar.boundingBox())!;
    await page.mouse.move(unfolded.x - 11, row.y + row.height / 2, { steps: 4 });
    await expectFolded(page);
    // Above the page's view (the host's top bar): none of the grace there, folded
    const view = await page.locator(".cm-scroller").evaluate((s) => s.getBoundingClientRect().top);
    await more.hover();
    await expectUnfolded(page);
    await page.mouse.move(row.x + row.width - 4, view - 2, { steps: 4 });
    await expectFolded(page);
  });
});

/** The page scrolled 300 px past the table's top: its header held at the view's top */
async function holdHeader(page: Page): Promise<void> {
  await table(page).evaluate((w) => {
    const scroller = document.querySelector(".cm-scroller")!;
    scroller.scrollTop += w.getBoundingClientRect().top - scroller.getBoundingClientRect().top + 300;
  });
  await expect(table(page).locator("thead")).toHaveAttribute("data-swt-stuck");
  const view = await page.locator(".cm-scroller").evaluate((s) => s.getBoundingClientRect().top);
  await expect.poll(async () => Math.round((await table(page).locator("thead").boundingBox())!.y - view)).toBe(0);
}

/** Of the toolbar only its ⋯ seen (its other buttons there, hidden) */
async function expectFolded(page: Page): Promise<void> {
  const others = shownBar(page).locator("button:not(button[aria-label='More'])");
  expect(await others.count()).toBeGreaterThan(0);
  await expect(shownBar(page).locator("button[aria-label='More']")).toBeVisible();
  await expect.poll(() => others.evaluateAll((all) => all.filter((b) => getComputedStyle(b).visibility !== "hidden").length)).toBe(0);
}

/** The whole toolbar seen */
async function expectUnfolded(page: Page): Promise<void> {
  const all = shownBar(page).locator("button");
  await expect.poll(() => all.evaluateAll((all) => all.filter((b) => getComputedStyle(b).visibility === "hidden").length)).toBe(0);
  await expect(shownBar(page).locator("[data-testid='swt-bar-main']")).toBeVisible();
}
