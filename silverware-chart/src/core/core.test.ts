// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type SilverBulletApi, testHost } from "silverware-core/testing";
import { MODULE_NAMES, type ModuleName } from "../config.ts";
import { customFormatsAnew, defineCustomFormats, formatsOf } from "../custom.ts";
import { init, languages, render, startOn as start } from "../index.ts";
import { tablesOf } from "../sources/markdown.ts";
import { Controller } from "./controller.ts";
import type { ChartHost } from "../host.ts";
import type { NamedTable, TableApi, TextEdit, WriteContext, WrittenTable } from "./module.ts";
import type { ChartConfig } from "./type.ts";
import type { Layout, LayoutProvider } from "../../../shared/layout.ts";
import type { Tables } from "../../../shared/tables.ts";

// Chart.js stood in for: what it was made with, and each update
type Made = { canvas: HTMLCanvasElement; config: ChartConfig; updates: number; destroyed: boolean; data: unknown };
const made: Made[] = [];
class FakeChart {
  data: unknown;
  options: unknown;
  private readonly entry: Made;
  constructor(canvas: HTMLCanvasElement, config: ChartConfig) {
    this.data = config.data;
    this.options = config.options;
    this.entry = { canvas, config, updates: 0, destroyed: false, data: config.data };
    made.push(this.entry);
  }
  update() {
    this.entry.updates++;
    this.entry.data = this.data;
  }
  destroy() {
    this.entry.destroyed = true;
  }
}

const SALES = `| Month | Revenue |
|---|--:|
| Oct | 120 |
| Nov | 140 |
| <meta core.table core.name='sales'> |`;

const chart = (source: string, values = "120, 140") => `xychart-beta
  x-axis ["Oct", "Nov"]
  bar "revenue" [${values}]
%% chart.source: ${source}
%% chart.labels: month
%% chart.series: revenue`;

const page = (block: string, table = SALES) => `# Sales\n\n${table}\n\n\`\`\`mermaid\n${block}\n\`\`\`\n`;

// Silverware Table stood in for: its tables of a text (names from its metadata row, as it reads them), the write listener given
let listener: ((text: string, context: WriteContext) => Promise<readonly TextEdit[]>) | undefined;
const TABLE_API: TableApi = {
  tables: async (text) =>
    tablesOf(text).map((t): NamedTable => {
      const name = /core\.name='([^']+)'/.exec(text.slice(t.from, t.to + 60))?.[1];
      return { ...t, ...(name ? { name } : {}) };
    }),
  onWrite: (fn) => void (listener = fn),
};

// A write that renamed nothing
const NOTHING_RENAMED: WriteContext = { renamed: () => false, table: () => undefined, tableAt: () => undefined };

const writes: TextEdit[] = [];
// Who follows the page's look (the core's, in SilverBullet), told as a test switches the theme
const lookListeners = new Set<() => void>();

/**
 * The core's test host over a page open (`page`, its text as `text` gives it, another page read by `readPage`; the page
 * itself by default): the open page's edits kept in `writes` (the text itself not changed: each test reads them), the
 * page's look followed by `lookListeners`
 */
function hostOf(text: () => string, page = "Sales", readPage: (name: string) => string = text, overrides: Partial<SilverBulletApi> = {}): ChartHost {
  const made = testHost({
    overrides: {
      getText: async () => text(),
      getCurrentPage: async () => page,
      readPage: async (name) => readPage(name),
      replaceRange: async (from, to, text) => void writes.push({ from, to, text }),
      ...overrides,
    },
  });
  return { ...made.host, look: { ...made.host.look, onChanged: (listener) => (lookListeners.add(listener), () => void lookListeners.delete(listener)) } };
}

function controller(text: string, modules: readonly ModuleName[] = MODULE_NAMES, table: TableApi | null = TABLE_API, posAtDOM?: SilverBulletApi["posAtDOM"]): Controller {
  const other = (name: string) => (name === "Other" ? "## Costs\n\n| Month | Cost |\n|---|---|\n| Oct | 5 |\n" : text);
  return start(document, { modules: new Set(modules), height: "300px" }, hostOf(() => text, "Sales", other, posAtDOM ? { posAtDOM } : {}), {
    loadChart: async () => FakeChart as never,
    table: table ?? undefined,
  });
}

/** Where each chart's element is in the page's text, as SilverBullet's editor would say (`posAtDOM`): the block it was put in for */
function placesOf(): { readonly posAtDOM: SilverBulletApi["posAtDOM"]; readonly place: (element: Element, at: number | undefined) => void } {
  const places = new Map<Element, number | undefined>();
  return { posAtDOM: async (element) => places.get(element), place: (element, at) => void places.set(element, at) };
}

const dataOf = (i = 0) => made[i]?.config.data.datasets.map((d) => d.data);

beforeEach(() => {
  made.length = 0;
  writes.length = 0;
  listener = undefined;
  vi.useFakeTimers();
});
afterEach(() => {
  // (What a test left in the page: the next test's controller would draw it anew, as charts of a load of Space Lua before)
  document.body.replaceChildren();
  vi.useRealTimers();
  customFormatsAnew();
  defineCustomFormats([]);
});

describe("the core", () => {
  it("draws a Mermaid chart, its type's configuration with the block's data", async () => {
    const box = await controller("").render("mermaid", 'pie title Pets\n  "Dogs" : 3\n  "Cats" : 1', "Sales");
    expect(box?.className).toBe("swc-chart");
    expect(box?.style.height).toBe("300px");
    expect(made[0]?.config).toMatchObject({ type: "pie", data: { labels: ["Dogs", "Cats"], datasets: [{ data: [3, 1] }] } });
  });

  it("hands on what no format reads as a chart, and says why it cannot draw what it reads", async () => {
    const core = controller("");
    expect(await core.render("mermaid", "flowchart LR\n  A --> B", "Sales")).toBeUndefined();
    expect((await core.render("mermaid", "xychart-beta\n  bar 1", "Sales"))?.textContent).toBe('Silverware Chart: "bar 1" has no values in [ ]');
    expect((await core.render("mermaid", 'pie\n  "a" : 1\n%% chart.type: sunburst', "Sales"))?.textContent).toBe('Silverware Chart: no chart type "sunburst"');
  });

  it("reads the languages of the formats on", () => {
    expect(controller("").languages()).toEqual(["mermaid"]);
    expect(controller("", ["types", "tables"]).languages()).toEqual([]);
  });

  it("destroys a chart whose element is gone, or was never shown", async () => {
    const block = chart("above");
    const core = controller(page(block));
    const shown = await core.render("mermaid", block, "Sales");
    await core.render("mermaid", block, "Sales");
    document.body.append(shown!);
    // Taken out and put back (CodeMirror drawing the page anew): kept; the one never shown let go after a while
    shown!.remove();
    await vi.advanceTimersByTimeAsync(5_000);
    document.body.append(shown!);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(made.map((m) => m.destroyed)).toEqual([false, true]);
    // Out for good: destroyed once it has been out a while
    shown!.remove();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(made.map((m) => m.destroyed)).toEqual([true, true]);
    // Back after all (scrolled into view again): drawn anew, with the data last drawn, and followed again
    document.body.append(shown!);
    expect(made).toHaveLength(3);
    expect(made[2]?.config.data.datasets[0]?.data).toEqual([120, 140]);
    core.pageModified(page(block, SALES.replace("| 140 |", "| 300 |")), "Sales");
    await vi.advanceTimersByTimeAsync(200);
    expect(made[2]?.updates).toBe(1);
    shown!.remove();
  });

  it("two charts written alike: each written as its own block by its place in the text, none guessed where its place is not told", async () => {
    const block = 'pie title Pets\n  "Dogs" : 3\n  "Cats" : 1';
    const text = `# Pets\n\n\`\`\`mermaid\n${block}\n\`\`\`\n\nBetween\n\n\`\`\`mermaid\n${block}\n\`\`\`\n`;
    const { posAtDOM, place } = placesOf();
    let provider: LayoutProvider | undefined;
    const core = start(document, { modules: new Set(MODULE_NAMES), height: "300px" }, hostOf(() => text, "Pets", undefined, { posAtDOM }), {
      loadChart: async () => FakeChart as never,
      layout: { register: (one: LayoutProvider) => void (provider = one) } as never,
    });
    const starts = [text.indexOf("```mermaid"), text.lastIndexOf("```mermaid")];
    const widgets = await Promise.all(
      starts.map(async (at) => {
        const widget = document.body.appendChild(document.createElement("div"));
        widget.className = "swc-widget";
        const box = (await core.render("mermaid", block, "Pets"))!;
        place(box, at);
        widget.append(box);
        return widget;
      }),
    );
    // The second, the first out of the page (CodeMirror keeps it out, far above): its own block all the same
    widgets[0]!.remove();
    expect(await provider!.write(widgets[1]!, { width: "900" })).toBeUndefined();
    const second = text.lastIndexOf("```mermaid\n") + "```mermaid\n".length;
    expect(writes.at(-1)!.from).toBeGreaterThanOrEqual(second);
    const after = text.slice(0, writes.at(-1)!.from) + writes.at(-1)!.text + text.slice(writes.at(-1)!.to);
    expect(after.slice(0, second)).toBe(text.slice(0, second));
    expect(after.slice(second)).toContain("%% layout.width: 900");
    expect(writes.at(-1)?.text).toContain("%% layout.width: 900");
    // Its place not told (nor in either block): which one it is cannot be told, nothing written
    place(widgets[1]!.firstElementChild!, undefined);
    const count = writes.length;
    expect(await provider!.write(widgets[1]!, { width: "900" })).toContain("written the same as another");
    expect(writes).toHaveLength(count);
  });

  it("writes a block of a page of CRLF line breaks; leaves one indented in a list item, said why", async () => {
    const block = 'pie title Pets\n  "Dogs" : 3';
    const written = async (text: string, body: string) => {
      let provider: LayoutProvider | undefined;
      const core = start(document, { modules: new Set(MODULE_NAMES), height: "300px" }, hostOf(() => text, "Pets"), {
        loadChart: async () => FakeChart as never,
        layout: { register: (one: LayoutProvider) => void (provider = one) } as never,
      });
      const widget = document.body.appendChild(document.createElement("div"));
      widget.className = "swc-widget";
      widget.append((await core.render("mermaid", body, "Pets"))!);
      return provider!.write(widget, { width: "900" });
    };
    const crlf = `# Pets\r\n\r\n\`\`\`mermaid\r\n${block.replace(/\n/g, "\r\n")}\r\n\`\`\`\r\n`;
    expect(await written(crlf, block)).toBeUndefined();
    const after = crlf.slice(0, writes[0]!.from) + writes[0]!.text + crlf.slice(writes[0]!.to);
    expect(after).toBe(`# Pets\r\n\r\n\`\`\`mermaid\r\n${block.replace(/\n/g, "\r\n")}\r\n%% layout.width: 900\r\n\`\`\`\r\n`);
    writes.length = 0;
    const listed = `- Pets\n  \`\`\`mermaid\n  pie title Pets\n    "Dogs" : 3\n  \`\`\`\n`;
    expect(await written(listed, '  pie title Pets\n    "Dogs" : 3')).toBe("its mermaid block is indented (in a list item): it is written by hand only");
    expect(writes).toEqual([]);
  });

  it("two charts written alike, each under a table of its own: each draws its own table's once it is in the page", async () => {
    const block = chart("above");
    const other = SALES.replace("| 120 |", "| 7 |").replace("| 140 |", "| 9 |").replace("'sales'", "'other'");
    const text = `# Sales\n\n${SALES}\n\n\`\`\`mermaid\n${block}\n\`\`\`\n\n${other}\n\n\`\`\`mermaid\n${block}\n\`\`\`\n`;
    const { posAtDOM, place } = placesOf();
    const core = controller(text, MODULE_NAMES, TABLE_API, posAtDOM);
    const boxes = [(await core.render("mermaid", block, "Sales"))!, (await core.render("mermaid", block, "Sales"))!];
    place(boxes[0]!, text.indexOf("```mermaid"));
    place(boxes[1]!, text.lastIndexOf("```mermaid"));
    // (Drawn before either is in the page: both by the first such block's place, the table above it)
    expect(made.map((m) => m.config.data.datasets[0]?.data)).toEqual([[120, 140], [120, 140]]);
    // The second in the page alone (the first never, far above): its own table read by its place
    document.body.appendChild(document.createElement("div")).append(boxes[1]!);
    await vi.waitFor(() => expect((made[1]!.data as { datasets: { data: unknown }[] }).datasets[0]?.data).toEqual([7, 9]), { timeout: 5_000 });
    expect(made[0]?.updates).toBe(0);
  });

  it("Space Lua loaded again: the charts the one before drew, in the page or put back later, drawn anew by the new one in their place, not animated", async () => {
    const block = chart("above");
    controller(page(block));
    const shown = (await render("mermaid", block, "Sales"))!;
    const kept = (await render("mermaid", block, "Sales"))!;
    // (Each in a widget's element, as SilverBullet holds one; the second out of the page, its element kept)
    const widget = document.body.appendChild(document.createElement("div"));
    widget.append(shown);
    const away = document.createElement("div");
    away.append(kept);
    const after = controller(page(block));
    await vi.advanceTimersByTimeAsync(0);
    const anew = widget.firstElementChild as HTMLElement;
    expect(anew).not.toBe(shown);
    expect(anew.className).toBe("swc-chart");
    expect(made.at(-1)?.config.options?.animation).toBe(false);
    // Followed by the new one
    after.pageModified(page(block, SALES.replace("| 140 |", "| 300 |")), "Sales");
    await vi.advanceTimersByTimeAsync(200);
    expect(made.at(-1)?.updates).toBe(1);
    // The one kept, put back: drawn anew too
    const count = made.length;
    document.body.append(away);
    await vi.advanceTimersByTimeAsync(0);
    expect(away.firstElementChild).not.toBe(kept);
    expect(made).toHaveLength(count + 1);
    widget.remove();
    away.remove();
  });
});

describe("a markdown table as the source (the tables module)", () => {
  it("finds the table above, below, under a heading, on another page", async () => {
    const above = chart("above", "1, 2");
    await controller(page(above)).render("mermaid", above, "Sales");
    expect(dataOf()).toEqual([[120, 140]]);
    const below = chart("below");
    await controller(`\`\`\`mermaid\n${below}\n\`\`\`\n\n${SALES}\n`).render("mermaid", below, "Sales");
    expect(dataOf(1)).toEqual([[120, 140]]);
    const heading = chart("#Sales");
    await controller(page(heading)).render("mermaid", heading, "Sales");
    expect(dataOf(2)).toEqual([[120, 140]]);
    const other = chart("[[Other#Costs]]").replace("revenue\n", "revenue\n").replace("chart.series: revenue", "chart.series: cost");
    await controller(page(other)).render("mermaid", other, "Sales");
    expect(made[3]?.config.data).toMatchObject({ labels: ["Oct"], datasets: [{ data: [5] }] });
  });

  it("says what it cannot find", async () => {
    const core = controller(`# Sales\n\n\`\`\`mermaid\n${chart("above")}\n\`\`\`\n`);
    expect((await core.render("mermaid", chart("above"), "Sales"))?.textContent).toBe("Silverware Chart: no table above the chart");
    // A heading of another page after its link, not in it: how it is written instead
    const outside = chart("[[Other]]#Costs");
    expect((await controller(page(outside)).render("mermaid", outside, "Sales"))?.textContent).toBe("Silverware Chart: [[Other]]#Costs: a heading of another page goes in its link, [[Other#Costs]]");
    const missing = chart("below").replace("chart.series: revenue", "chart.series: profit");
    expect((await controller(`\`\`\`mermaid\n${missing}\n\`\`\`\n\n${SALES}`).render("mermaid", missing, "Sales"))?.firstChild?.textContent).toBe("Silverware Chart: the table below has no column profit (it has Month, Revenue)");
  });

  it("follows its table as the page is edited, once the edits pause, drawn in place", async () => {
    const block = chart("above");
    const core = controller(page(block));
    const box = await core.render("mermaid", block, "Sales");
    document.body.append(box!);
    core.pageModified(page(block, SALES.replace("| 140 |", "| 300 |")), "Sales");
    await vi.advanceTimersByTimeAsync(50);
    expect(made[0]?.updates).toBe(0);
    await vi.advanceTimersByTimeAsync(100);
    expect(made[0]?.updates).toBe(1);
    expect((made[0]!.data as ChartConfig["data"]).datasets[0]?.data).toEqual([120, 300]);
    // An edit elsewhere on the page leaves its data as they are: not drawn anew (its animation would start with each key)
    core.pageModified(`Typing here.\n${page(block, SALES.replace("| 140 |", "| 300 |"))}`, "Sales");
    await vi.advanceTimersByTimeAsync(200);
    expect(made[0]?.updates).toBe(1);
    // Another page's edit is not its
    core.pageModified("", "Other");
    await vi.advanceTimersByTimeAsync(200);
    expect(made[0]?.updates).toBe(1);
  });

  it("draws the block's own data without the source modules, and says nothing reads the source", async () => {
    await controller(page(chart("above", "1, 2")), ["mermaid", "types"]).render("mermaid", chart("above", "1, 2"), "Sales");
    expect(made).toHaveLength(0);
    expect((await controller(page(chart("sales")), ["mermaid", "types", "tables"]).render("mermaid", chart("sales"), "Sales"))?.textContent).toBe('Silverware Chart: nothing reads the source "sales"');
  });
});

describe("Stale and Update data", () => {
  it("marks a chart whose block's data are behind its source's, and writes them on request", async () => {
    const block = chart("above", "1, 2");
    const text = page(block);
    const box = await controller(text).render("mermaid", block, "Sales");
    const stale = box?.querySelector<HTMLButtonElement>(".swc-stale");
    expect(stale?.textContent).toBe("Stale: update data");
    stale!.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(writes).toHaveLength(1);
    const written = text.slice(0, writes[0]!.from) + writes[0]!.text + text.slice(writes[0]!.to);
    expect(written).toBe(page(chart("above")));
  });

  it("leaves a block changed between its read and its write as it is, and says so", async () => {
    const block = chart("above", "1, 2");
    let text = page(block);
    let changeAfterRead = false;
    const flashed: string[] = [];
    const read = () => {
      const now = text;
      // (Edited elsewhere as the chart has read the page: what the page writer reads next is the text changed)
      if (changeAfterRead) [changeAfterRead, text] = [false, page(chart("above", "7, 8"))];
      return now;
    };
    const box = await start(document, { modules: new Set(MODULE_NAMES), height: "300px" }, hostOf(read, "Sales", () => text, { flash: (message) => void flashed.push(message) }), {
      loadChart: async () => FakeChart as never,
      table: TABLE_API,
    }).render("mermaid", block, "Sales");
    changeAfterRead = true;
    box!.querySelector<HTMLButtonElement>(".swc-stale")!.click();
    await vi.waitFor(() => expect(flashed).toEqual(["Silverware Chart: its mermaid block changed since it was read: left alone: nothing was written"]), { timeout: 5_000 });
    expect(writes).toEqual([]);
  });

  it("puts a module's new block where the page was read, apart by a blank line; none where the page changed since", async () => {
    const text = "# Sales\n\nText.\n";
    const host = controller(text).hostFor("insert");
    expect(await host.insertBlock("Sales", text.indexOf("Text."), "```mermaid\npie\n```", "# Sales\n\nOther.\n")).toBe("the page changed since it was read: left alone");
    expect(writes).toEqual([]);
    expect(await host.insertBlock("Sales", text.indexOf("Text."), "```mermaid\npie\n```", text)).toBeUndefined();
    expect(text.slice(0, writes[0]!.from) + writes[0]!.text + text.slice(writes[0]!.to)).toBe("# Sales\n\n```mermaid\npie\n```\n\nText.\n");
  });

  it("is not marked where they are the source's, and loses the mark once they are", async () => {
    const block = chart("above");
    expect((await controller(page(block)).render("mermaid", block, "Sales"))?.querySelector(".swc-stale")).toBeNull();
    const behind = chart("above", "1, 2");
    const core = controller(page(behind));
    const box = await core.render("mermaid", behind, "Sales");
    document.body.append(box!);
    core.pageModified(page(behind, SALES.replace("| 120 |", "| 1 |").replace("| 140 |", "| 2 |")), "Sales");
    await vi.advanceTimersByTimeAsync(200);
    expect(box?.querySelector(".swc-stale")).toBeNull();
    box!.remove();
  });

  // A pie draws one series: of a table of several columns its first, and its block holds that one
  it("is not marked on a pie of a table of several columns", async () => {
    const table = SALES.replace("| Month | Revenue |\n|---|--:|", "| Month | Revenue | Costs |\n|---|--:|--:|").replace("| 120 |", "| 120 | 80 |").replace("| 140 |", "| 140 | 90 |");
    const block = 'pie\n  "Oct" : 120\n  "Nov" : 140\n%% chart.source: above\n%% chart.labels: month\n%% chart.series: revenue, costs';
    const box = await controller(page(block, table)).render("mermaid", block, "Sales");
    expect(box?.querySelector(".swc-stale")).toBeNull();
    expect(dataOf()).toEqual([[120, 140]]);
  });
});

describe("Silverware Table (the silverwareTable module)", () => {
  it("reads a table it named, and none without it", async () => {
    const block = chart("sales");
    await controller(page(block)).render("mermaid", block, "Sales");
    expect(dataOf()).toEqual([[120, 140]]);
    expect((await controller(page(block), MODULE_NAMES, null).render("mermaid", block, "Sales"))?.textContent).toBe('Silverware Chart: nothing reads the source "sales"');
    expect((await controller(page(chart("nope"))).render("mermaid", chart("nope"), "Sales"))?.textContent).toBe("Silverware Chart: no table named nope (named in Silverware Table's ⋯ menu)");
  });

  it("gives the edits that bring the page's charts up to their sources with each of its writes", async () => {
    controller("");
    const text = page(chart("sales", "1, 2")) + `\n\`\`\`mermaid\n${chart("above")}\n\`\`\`\n\n\`\`\`mermaid\n${chart("[[Other#Costs]]")}\n\`\`\`\n`;
    const edits = await listener!(text, NOTHING_RENAMED);
    // The first behind its table; the second as its table is; the third on another page, left out
    expect(edits).toHaveLength(1);
    const written = text.slice(0, edits[0]!.from) + edits[0]!.text + text.slice(edits[0]!.to);
    expect(written).toContain(chart("sales"));
    expect(written).not.toContain('bar "revenue" [1, 2]');
  });

  it("follows what a write renamed: the table and its columns, for a chart by its name or by its place", async () => {
    controller("");
    // The table as the write left it: renamed costs, its column Revenue now Income
    const renamed = SALES.replace("Revenue", "Income").replace("'sales'", "'costs'");
    const text = page(chart("sales"), renamed) + `\n\`\`\`mermaid\n${chart("above")}\n\`\`\`\n`;
    const written: WrittenTable = { name: "costs", column: (name) => ({ revenue: "Income", month: "Month" })[name.toLowerCase()] };
    const context: WriteContext = { renamed: () => true, table: (name) => (name === "sales" ? written : undefined), tableAt: (at) => (at < 100 ? written : undefined) };
    const edits = await listener!(text, context);
    let after = text;
    for (const edit of [...edits].sort((a, b) => b.from - a.from)) after = after.slice(0, edit.from) + edit.text + after.slice(edit.to);
    // A series named as its column was follows it; the references follow; the data stay what they are
    const followed = (source: string) => `xychart-beta\n  x-axis ["Oct", "Nov"]\n  bar "Income" [120, 140]\n%% chart.source: ${source}\n%% chart.labels: Month\n%% chart.series: Income`;
    expect(after).toContain(followed("costs"));
    expect(after).toContain(followed("above"));
  });
});

describe("a reference finding no column", () => {
  it("offers the table's columns, one clicked written into the block", async () => {
    const block = chart("above").replace("chart.series: revenue", "chart.series: income");
    const text = page(block);
    const box = await controller(text).render("mermaid", block, "Sales");
    expect(box?.textContent).toContain("the table above has no column income (it has Month, Revenue)");
    const choices = [...(box?.querySelectorAll<HTMLButtonElement>(".swc-choice") ?? [])];
    expect(choices.map((b) => b.textContent)).toEqual(["Month", "Revenue"]);
    choices[1]!.click();
    await vi.advanceTimersByTimeAsync(0);
    const after = text.slice(0, writes[0]!.from) + writes[0]!.text + text.slice(writes[0]!.to);
    expect(after).toContain("%% chart.series: Revenue");
    expect(after).toContain('bar "revenue" [120, 140]');
  });
});

describe("custom formats", () => {
  const CSV = {
    name: "csv",
    label: "CSV",
    languages: "csvchart",
    read: (text: string) => ({ type: "bar", labels: text.split(",").map((t) => t.trim()), series: [{ values: [1, 2] }] }),
    write: () => "a, b",
  };

  it("are checked, and drawn as the built-in ones", async () => {
    const { formats, problems } = formatsOf([CSV, { name: "1bad" }, { name: "noread", languages: ["x"] }]);
    expect(problems).toEqual(['format 1bad: its name "1bad" is not letters, digits and _ starting with a letter', "format noread: its read is not a function"]);
    defineCustomFormats(formats);
    const core = controller("");
    expect(core.languages()).toEqual(["csvchart", "mermaid"]);
    await core.render("csvchart", "a, b", "Sales");
    expect(made[0]?.config.data.labels).toEqual(["a", "b"]);
  });

  it("are given the helpers where a function stands for them, and say what they gave wrong", async () => {
    const { formats } = formatsOf((helpers: { readMermaid: unknown }) => [{ ...CSV, read: () => ({ type: "bar", labels: "x", series: [] }), helpers: typeof helpers.readMermaid }]);
    defineCustomFormats(formats);
    expect((await controller("").render("csvchart", "", "Sales"))?.textContent).toBe("Silverware Chart: the format csv gave labels that are not a list");
  });
});

describe("following the page", () => {
  const TWO = SALES.replace("| Month | Revenue |\n|---|--:|", "| Month | Revenue | Cost |\n|---|--:|--:|").replace("| 120 |", "| 120 | 80 |").replace("| 140 |", "| 140 | 90 |");
  const switchTheme = async (theme: string) => {
    document.documentElement.setAttribute("data-theme", theme);
    lookListeners.forEach((listener) => listener());
    await vi.advanceTimersByTimeAsync(50);
  };
  afterEach(() => document.documentElement.removeAttribute("data-theme"));

  it("draws a chart in the theme switched to with its source's data, all its series", async () => {
    const block = chart("above").replace("%% chart.series: revenue", "%% chart.series: revenue, cost");
    const box = await controller(page(block, TWO)).render("mermaid", block, "Sales");
    document.body.append(box!);
    expect(dataOf()).toEqual([[120, 140], [80, 90]]);
    await switchTheme("dark");
    expect(made[0]?.updates).toBe(1);
    expect((made[0]!.data as { datasets: { data: unknown }[] }).datasets.map((d) => d.data)).toEqual([[120, 140], [80, 90]]);
    box!.remove();
  });

  it("draws the chart in place of why it could not, once its source can be read", async () => {
    const block = chart("#Later");
    const core = controller(page(block));
    const box = await core.render("mermaid", block, "Sales");
    expect(box?.textContent).toBe("Silverware Chart: no table under the heading #Later");
    document.body.append(box!);
    core.pageModified(`${page(block)}\n## Later\n\n${SALES}\n`, "Sales");
    await vi.advanceTimersByTimeAsync(200);
    expect(document.querySelector(".swc-problem")).toBeNull();
    const drawn = document.querySelector(".swc-chart");
    expect(drawn).not.toBeNull();
    expect(dataOf(made.length - 1)).toEqual([[120, 140]]);
    drawn!.remove();
  });

  it("keeps the data of the later edit where an earlier one's source is read after it", async () => {
    // Silverware Table slow to give the tables of the first edit's text
    const slow: TableApi = { ...TABLE_API, tables: async (text) => (await new Promise((done) => setTimeout(done, text.includes("| 1 |") ? 500 : 0)), TABLE_API.tables(text)) };
    const block = chart("sales");
    const core = controller(page(block), MODULE_NAMES, slow);
    const rendering = core.render("mermaid", block, "Sales");
    await vi.advanceTimersByTimeAsync(0);
    const box = await rendering;
    document.body.append(box!);
    core.pageModified(page(block, SALES.replace("| 120 |", "| 1 |")), "Sales");
    await vi.advanceTimersByTimeAsync(200);
    core.pageModified(page(block, SALES.replace("| 120 |", "| 7 |")), "Sales");
    await vi.advanceTimersByTimeAsync(1_000);
    expect((made[0]!.data as { datasets: { data: unknown }[] }).datasets[0]?.data).toEqual([7, 140]);
    box!.remove();
  });

  it("lets the controller before go as another starts (Space Lua loaded again)", async () => {
    const block = chart("above");
    const box = await controller(page(block)).render("mermaid", block, "Sales");
    document.body.append(box!);
    controller(page(block));
    await switchTheme("dark");
    expect(made[0]?.updates).toBe(0);
    box!.remove();
  });
});

describe("on the core's host", () => {
  it("picks a table by the host's picker (SilverBullet's filter box), each option's hint and the field's own given, the option picked's index given back", async () => {
    const asked: unknown[] = [];
    const host = hostOf(() => "", "Sales", undefined, { filterBox: async (...args: unknown[]) => (asked.push(...args), { index: 1 }) });
    const core = new Controller(document, host, { loadChart: async () => FakeChart as never });
    expect(await core.hostFor("insert").pick("Table", [{ label: "prices", hint: "above" }, { label: "costs", hint: "below" }])).toBe(1);
    expect(asked).toEqual(["Table", [{ name: "prices", hint: "above", index: 0 }, { name: "costs", hint: "below", index: 1 }], "Type to find a table"]);
    core.stop();
  });

  it("reads its settings of the host's configuration, and takes Silverware Table's and Layout's APIs where they are given", async () => {
    const registered: LayoutProvider[] = [];
    const layout: Layout = { register: (provider) => (registered.push(provider), () => undefined) };
    const table: Tables = { tables: () => [], onWrite: () => () => undefined };
    await init(testHost({ config: { "silverware.chart.modules.mermaid.enabled": true } }).host, { table, layout });
    expect(languages()).toEqual(["mermaid"]);
    expect(registered).toHaveLength(1);
    await init(testHost({ config: { "silverware.chart.modules.mermaid.enabled": false } }).host);
    expect(languages()).toEqual([]);
    expect(registered).toHaveLength(1);
  });
});
