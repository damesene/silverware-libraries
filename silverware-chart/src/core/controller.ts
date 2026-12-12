// The core: a code block read by the formats of its language into a chart's
// model, its source's data read in, drawn by Chart.js with the type's
// configuration; the charts drawn follow their sources as the page is edited
// and the theme as it is switched. Where the block's data are behind its
// source's, the chart says so (Stale) and writes them on request (Update
// data); a module may have them written with an edit of the source
// (`dataEdits`). Knows no module, format, type or source by name: the modules
// give them (and the user's definitions, custom.ts).
import type { Layout, LayoutProvider } from "../../../shared/layout.ts";
import { customFormats } from "../custom.ts";
import { blockAt as blockAtPlace } from "../../../shared/placed.ts";
import { type PageBuilder, pageChanges } from "../../../shared/pages/changes.ts";
import { type PageWriter, pageWriter } from "../../../shared/pages/writer.ts";
import type { ChartHost } from "../host.ts";
import { type CodeBlock, codeBlocksAlike, codeBlocksOf } from "../../../shared/pages/blocks.ts";
import { type ChartConstructor, chartBox, type Drawn, DrawnCharts } from "./drawn.ts";
import type { ChartFormat } from "./format.ts";
import { type ChartModel, isUnreadable, type Source, type Unreadable } from "./model.ts";
import { type ChartMenuHost, chartMenu } from "./chartmenu.ts";
import type { Candidate, ChartModule, ChartSource, Command, FollowSource, ModuleHost, SourceContext, SourceData, TableApi, TextEdit } from "./module.ts";
import type { Setting } from "./setting.ts";
import { openSettings } from "./settingsdialog.tsx";
import { ChartToolbar } from "./toolbar.ts";
import { IterableWeakSet } from "./weakset.ts";
import { themeOf, watchFontSize } from "./theme.ts";
import type { ChartType, Theme } from "./type.ts";
import { errorText } from "../../../shared/errors.ts";

/** What the core has of its own beside the host: Chart.js, the other plugins' APIs, the charts' default height */
export type ControllerOwn = {
  // Chart.js, loaded the first time a chart is drawn
  readonly loadChart: () => Promise<ChartConstructor>;
  readonly table?: TableApi;
  // A chart's height where its block says none (CSS)
  readonly height?: string;
  // Silverware Layout's API where it is installed (else its stand-in): the charts registered with it, laid out at the
  // width their blocks keep (shared/layout.ts)
  readonly layout?: Layout;
};

// The edits of a page come one per key: the charts read their sources once they pause
const FOLLOW_MS = 120;

// Why a chart's block is not found in the page's text
const NOT_WHERE_IT_WAS = "the chart's block is not where it was (edited meanwhile)";
// Why not, where several blocks are written the same and which one a chart is cannot be told
const ALIKE = "this chart is written the same as another of the page, and which of them it is cannot be told: tell them apart (a line of your own in one)";

/** A block as an element was rendered for: drawn anew from it */
export type RenderedBlock = { readonly language: string; readonly body: string; readonly page: string };

/** The model with a source's data in place of its block's: the series named and drawn as the block has them, else by their columns */
function withData(model: ChartModel, data: SourceData): ChartModel {
  const names = model.source?.series ?? [];
  return {
    ...model,
    labels: [...data.labels],
    series: data.series.map((values, i) => ({
      ...(model.series[i]?.name ?? names[i] ? { name: model.series[i]?.name ?? names[i] } : {}),
      ...(model.series[i]?.kind ? { kind: model.series[i]!.kind } : {}),
      values: [...values],
    })),
  };
}

/** Text copied where the page has no Clipboard API (a page over http): the copy command on a field selected, as Silverware Table does */
function copyByCommand(doc: Document, text: string): void {
  const field = doc.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.cssText = "position: fixed; top: 0; left: 0; opacity: 0;";
  doc.body.append(field);
  field.select();
  const done = doc.execCommand("copy");
  field.remove();
  if (!done) throw new Error("the browser refused to copy");
}

/** A chart's whole block: its text in fences, the language its format reads first */
function fenced(format: ChartFormat, text: string): string {
  return "```" + (format.languages[0] ?? format.name) + "\n" + text + "\n```";
}

/** Whether two references say the same: the table, its labels' column and its values' columns */
function sameReference(a: Source, b: Source): boolean {
  const where = (s: Source) => (s.where ?? []).map((c) => `${c.column}\u0000${c.criterion}`).join("\u0001");
  const rows = (s: Source) => (s.rows ? `${s.rows.from} ${s.rows.count}` : "");
  return a.table === b.table && a.labels === b.labels && a.series.length === b.series.length && a.series.every((name, i) => name === b.series[i]) && where(a) === where(b) && rows(a) === rows(b);
}

/**
 * The model with another reference: a series named as its column was (it
 * followed the column) named as the column is now
 */
function withSource(model: ChartModel, source: Source): ChartModel {
  const was = model.source?.series ?? [];
  return {
    ...model,
    source,
    series: model.series.map((series, i) => (series.name !== undefined && was[i] !== undefined && series.name.toLowerCase() === was[i]!.toLowerCase() && source.series[i] !== undefined ? { ...series, name: source.series[i] } : series)),
  };
}

/** Whether a source's data are as they were */
function sameSource(a: SourceData, b: SourceData): boolean {
  return a.labels.length === b.labels.length && a.labels.every((label, i) => label === b.labels[i]) && a.series.length === b.series.length && a.series.every((values, i) => values.length === b.series[i]?.length && values.every((v, j) => v === b.series[i]?.[j]));
}

/** Whether the block's data are its source's (no value and 0 alike: a format may write no value as 0) */
function sameData(model: ChartModel, data: SourceData): boolean {
  const value = (v: number | null | undefined) => v ?? 0;
  return (
    model.labels.length === data.labels.length &&
    model.labels.every((label, i) => label === data.labels[i]) &&
    model.series.length === data.series.length &&
    data.series.every((values, i) => {
      const own = model.series[i]?.values ?? [];
      return own.length === values.length && values.every((v, j) => value(v) === value(own[j]));
    })
  );
}

export class Controller {
  private modules: readonly ChartModule[] = [];
  private readonly offers = new Map<string, unknown>();
  private readonly drawn = new DrawnCharts();
  // The chart drawn in each box (the toolbar's menu is its)
  private readonly boxes = new WeakMap<HTMLElement, Drawn>();
  // The toolbar of the chart hovered
  private readonly toolbar: ChartToolbar;
  private chart: Promise<ChartConstructor> | undefined;
  private following: ReturnType<typeof setTimeout> | undefined;
  private readonly stopLook: () => void;
  // What writes a chart's block (the page writer's codeBlocks part)
  private readonly pages: PageWriter;
  // The size of each chart's text as it was last drawn (a change of the page's font draws it anew)
  private readonly fontDrawn = new WeakMap<Drawn, number>();
  // Each run of following the page's edits: a run that a later one started meanwhile writes nothing it read
  private followRun = 0;
  // What shows where a chart's source could not be read, with its block: drawn in its place once it can be
  private readonly waiting = new IterableWeakSet<HTMLElement>();
  private readonly waitingFor = new WeakMap<HTMLElement, { readonly language: string; readonly body: string }>();
  // Every element it drew a block as (its chart, or why it is none), with the block: once another controller starts in
  // its place (Space Lua loaded again) they are drawn anew by that one (`stop`), else its toolbar, its layout and its
  // following know nothing of them
  private readonly rendered = new IterableWeakSet<HTMLElement>();
  private readonly blocks = new WeakMap<HTMLElement, RenderedBlock>();
  // Stopped: what is to draw anew what of its charts comes back into the page
  private drawAnewBy: ((element: HTMLElement, block: RenderedBlock) => void) | undefined;

  constructor(
    private readonly doc: Document,
    // Silverware Core's host: the page open, the space's pages, the user, the page's look
    private readonly host: ChartHost,
    private readonly own: ControllerOwn,
  ) {
    // (The page writer reads the page open and others as the host does; Silverware Chart makes no page, so lists none,
    // and writes the page open alone: one edit of it, another page not its to write)
    this.pages = pageWriter({
      editor: { documentName: () => this.pageName(), text: () => this.text() },
      space: { read: (name) => this.readPage(name), list: () => [] },
      writer: { replace: async (from, to, text) => void (await host.writer.replace(from, to, text)), write: (name) => Promise.reject(new Error(`${name} is not the page open`)) },
    });
    this.stopLook = host.look.onChanged(() => void this.drawAnew());
    own.layout?.register(this.layoutProvider());
    this.toolbar = new ChartToolbar(doc, (box) => {
      const entry = this.boxes.get(box);
      return entry ? chartMenu(this.menuHost(), entry) : undefined;
    });
  }

  /** The page open's name, as the host gives it */
  private async pageName(): Promise<string> {
    return String(await this.host.platform.editor.documentName());
  }

  /** The page open's text, as the host gives it */
  private async text(): Promise<string> {
    return String(await this.host.platform.editor.text());
  }

  /** A page's text, as the host gives it */
  private async readPage(name: string): Promise<string> {
    return String(await this.host.platform.space.read(name));
  }

  /** A notification, an error's where `type` says so */
  private flash(message: string, type?: "info" | "error"): void {
    this.host.platform.ui.notify(message, type ? { type } : undefined);
  }

  /** One of `options` picked in the host's own picker (SilverBullet's filter box): its index, none where none was */
  private async pickOne(label: string, options: readonly { readonly label: string; readonly hint?: string }[]): Promise<number | undefined> {
    const picked = await this.host.platform.ui.pick?.(label, options.map((option, index) => ({ name: option.label, ...(option.hint ? { hint: option.hint } : {}), index })), { hint: "Type to find a table" });
    return picked?.index;
  }

  /**
   * The charts as Silverware Layout's widgets: its entries kept in the chart's model (`layout`), which its format writes
   * as it can (Mermaid: `%% layout.<key>`); read from the chart drawn in the widget, written into its block as found in
   * the page now (one edit). A format that keeps no layout drops it: the write says so, nothing written
   */
  private layoutProvider(): LayoutProvider {
    const entryOf = (element: Element) => {
      const box = element.querySelector<HTMLElement>(".swc-chart");
      return box ? this.boxes.get(box) : undefined;
    };
    return {
      name: "silverware-chart",
      selector: ".swc-widget",
      kinds: [{ id: "chart", name: "Chart", align: "center" }],
      read: (element) => entryOf(element)?.model.layout ?? {},
      write: async (element, changes) => {
        const entry = entryOf(element);
        if (!entry) return "this chart cannot be written here";
        const { page, text, block } = await this.current(entry);
        if ("problem" in block) return block.problem;
        const read = this.read(block.language, block.body);
        if (!read || isUnreadable(read.model)) return NOT_WHERE_IT_WAS;
        const layout: Record<string, string> = { ...read.model.layout };
        for (const [key, value] of Object.entries(changes)) {
          if (value === null) delete layout[key];
          else layout[key] = value;
        }
        const { layout: _, ...model } = read.model;
        const written = read.format.write(Object.keys(layout).length ? { ...model, layout } : model, block.body);
        const back = this.read(block.language, written);
        if (!back || isUnreadable(back.model) || JSON.stringify(back.model.layout ?? {}) !== JSON.stringify(layout)) return `the ${read.format.label} format keeps no layout of a chart`;
        if (written === block.body) return undefined;
        return this.writeBlock(page, text, block, (p, where, body) => p.codeBlocks.replace(block.language, body, written, where));
      },
    };
  }

  /**
   * The page's block a chart shows (its block as it knows it now, a write of its own since too): the one alone of that
   * text, else of the blocks written alike the one its element's place in the text falls in (`positionOf`); else why not
   */
  private async blockAt(text: string, shown: RenderedBlock & { readonly box: HTMLElement }, at?: Promise<number | undefined>): Promise<CodeBlock | { readonly problem: string }> {
    const alike = codeBlocksAlike(text, shown.language, shown.body);
    if (!alike.length) return { problem: NOT_WHERE_IT_WAS };
    const block = alike.length === 1 ? alike[0] : blockAtPlace(alike, await (at ?? this.host.positionOf(shown.box)));
    return block ?? { problem: ALIKE };
  }

  /** The page open now, its text and the block a chart shows in it, its place asked as the text is read */
  private async current(shown: RenderedBlock & { readonly box: HTMLElement }): Promise<{ readonly page: string; readonly text: string; readonly block: CodeBlock | { readonly problem: string } }> {
    const at = this.host.positionOf(shown.box);
    const [page, text] = await Promise.all([this.pageName(), this.text()]);
    return { page, text, block: await this.blockAt(text, shown, at) };
  }

  /**
   * A block of the page's text as read written by the page writer's codeBlocks part (`write`: what is written of it, given its body as that part reads it),
   * told which of the blocks alike it is (the page writer's count: shared/pages/blocks.ts); left alone where it
   * changed since (or is indented: written by hand only), why given back
   */
  private async writeBlock(page: string, text: string, block: CodeBlock, write: (p: PageBuilder, where: { readonly occurrence: number; readonly of: number }, body: string) => unknown): Promise<string | undefined> {
    // (Chart's blocks are the page writer's own reading of them: which of those alike, by its place)
    const alike = codeBlocksAlike(text, block.language, block.body);
    const occurrence = alike.findIndex((one) => one.from === block.from);
    if (occurrence < 0) return NOT_WHERE_IT_WAS;
    try {
      // (The page open edited between the plan and the write: planned anew on it, the block found by its text again)
      const report = await this.pages.write(pageChanges().page(page, (p) => write(p, { occurrence, of: alike.length }, block.body)).build(), { replanOpenPage: true });
      return report.skipped[0]?.reason;
    } catch (e) {
      return errorText(e);
    }
  }

  /** `writeBlock`, why it wrote nothing said */
  private async writeBlockSaid(page: string, text: string, block: CodeBlock, write: (p: PageBuilder, where: { readonly occurrence: number; readonly of: number }, body: string) => unknown): Promise<boolean> {
    const problem = await this.writeBlock(page, text, block, write);
    if (problem) this.flash(`Silverware Chart: ${problem}: nothing was written`, "error");
    return !problem;
  }

  /** `blockAt`'s block, none where it is not found */
  private async blockIn(text: string, shown: RenderedBlock & { readonly box: HTMLElement }): Promise<CodeBlock | undefined> {
    const block = await this.blockAt(text, shown);
    return "problem" in block ? undefined : block;
  }

  /**
   * Gone from the page (another started in its place, Space Lua loaded again): its watching ended, its toolbar out; what
   * it drew still in the page handed to `drawAnew` now, and what comes back into it later as it does (SilverBullet may
   * keep a widget's element and show it again, not rendering it anew)
   */
  stop(drawAnew?: (element: HTMLElement, block: RenderedBlock) => void): void {
    this.stopLook();
    this.toolbar.stop();
    clearTimeout(this.following);
    this.drawAnewBy = drawAnew;
    if (!drawAnew) return;
    for (const element of this.rendered) {
      const block = this.blocks.get(element);
      if (block && element.isConnected) drawAnew(element, block);
    }
  }

  /** The host a module gets: the core's, with what it offers kept under its name */
  hostFor(name: string): ModuleHost {
    return {
      table: this.own.table,
      readPage: (page) => this.readPage(page),
      page: async () => ({ name: await this.pageName(), text: await this.text(), cursor: Number((await this.host.platform.editor.cursor?.()) ?? 0) }),
      insertBlock: async (page, at, block, read) => {
        try {
          return (await this.pages.write(pageChanges().page(page, (p) => p.codeBlocks.insert(at, block, read)).build())).skipped[0]?.reason;
        } catch (e) {
          return errorText(e);
        }
      },
      flash: (message, type) => this.flash(message, type),
      newBlock: (model) => this.newBlock(model),
      pick: (label, options) => this.pickOne(label, options),
      candidates: (context) => this.candidates(context),
      chartOf: async (source, context) => {
        const model: ChartModel = { type: "bar", labels: [], series: [], source };
        const data = await this.sourceData(model, context.page, context.text, context.block);
        if (!data) return { problem: `nothing reads the source "${source.table}"` };
        return isUnreadable(data) ? data : withData(model, data);
      },
      palette: (index) => {
        const palette = themeOf(this.doc).palette;
        return palette[index % palette.length] ?? "#888888";
      },
      dataEdits: (text, follow) => this.dataEdits(text, follow),
      offer: (api) => void this.offers.set(name, api),
      offered: <T>(module: string) => this.offers.get(module) as T | undefined,
    };
  }

  setModules(modules: readonly ChartModule[]): void {
    this.modules = modules;
  }

  /** The formats: the user's first (one of a built-in one's name in its place), then the modules' in their order */
  formats(): ChartFormat[] {
    const custom = customFormats();
    const builtIn = this.modules.flatMap((module) => module.formats?.() ?? []);
    const names = new Set(custom.map((format) => format.name));
    return [...custom, ...builtIn.filter((format) => !names.has(format.name))];
  }

  /** The modules' commands (the init page defines them) */
  commands(): Command[] {
    return this.modules.flatMap((module) => module.commands?.() ?? []);
  }

  /** The modules' slash commands (the init page defines them) */
  slashCommands(): Command[] {
    return this.modules.flatMap((module) => module.slashCommands?.() ?? []);
  }

  /** The tables every source offers for a chart at a place of a page's text, each once */
  private async candidates(context: SourceContext): Promise<Candidate[]> {
    const seen = new Set<string>();
    const out: Candidate[] = [];
    for (const source of this.sources()) {
      for (const candidate of (await source.candidates?.(context).catch(() => [])) ?? []) {
        if (seen.has(candidate.table)) continue;
        seen.add(candidate.table);
        out.push(candidate);
      }
    }
    return out;
  }

  /** The settings every chart has (the modules'), for its settings dialog */
  settings(): Setting[] {
    return this.modules.flatMap((module) => module.settings?.() ?? []);
  }

  types(): ChartType[] {
    return this.modules.flatMap((module) => module.types?.() ?? []);
  }

  private sources(): ChartSource[] {
    return this.modules.flatMap((module) => module.sources?.() ?? []);
  }

  /** The code blocks' languages some format reads (the init page defines a code widget for each) */
  languages(): string[] {
    return [...new Set(this.formats().flatMap((format) => format.languages))];
  }

  /** A block read as a chart by the first format of its language that knows it; undefined where none does */
  read(language: string, text: string): { format: ChartFormat; model: ChartModel | Unreadable } | undefined {
    for (const format of this.formats()) {
      if (!format.languages.includes(language)) continue;
      let model: ChartModel | Unreadable | undefined;
      try {
        model = format.read(text);
      } catch (e) {
        model = { problem: `${format.label} could not read it: ${errorText(e)}` };
      }
      if (model) return { format, model };
    }
    return undefined;
  }

  /**
   * The element a code block shows: its chart, or why it cannot be drawn;
   * undefined where no format reads it as a chart (the init page hands
   * it on to what drew such blocks before); `pageText` the page's text where
   * it is known (an edit followed), else read
   */
  async render(language: string, text: string, page: string, pageText?: string, still = false): Promise<HTMLElement | undefined> {
    const element = await this.draw(language, text, page, pageText, still);
    if (element) {
      this.rendered.add(element);
      this.blocks.set(element, { language, body: text, page });
    }
    return element;
  }

  /** `render`'s element; `still`: its chart drawn at once, not animated (one drawn anew where it was shown already) */
  private async draw(language: string, text: string, page: string, pageText: string | undefined, still: boolean): Promise<HTMLElement | undefined> {
    const read = this.read(language, text);
    if (!read) return undefined;
    if (isUnreadable(read.model)) return this.problem(read.model.problem);
    const model = read.model;
    const type = this.types().find((t) => t.name === model.type);
    if (!type) return this.problem(`no chart type "${model.type}"`);
    let data: SourceData | undefined;
    // Written alike elsewhere in the page: its source (a table above it, below it) read by the first such block's place
    // now, and again by its own once it is in the page (its place there told, `sourceAgain`)
    let alike = false;
    if (model.source) {
      const known = pageText ?? (await this.pageText(page, text));
      alike = codeBlocksAlike(known, language, text).length > 1;
      const found = await this.sourceData(model, page, known, codeBlocksAlike(known, language, text)[0]);
      if (!found) return this.problem(`nothing reads the source "${model.source.table}"`);
      if (isUnreadable(found)) return this.waitFor(this.problem(found.problem, found.choices, { language, body: text, page }), language, text);
      data = found;
    }
    let Chart: ChartConstructor;
    try {
      Chart = await (this.chart ??= this.own.loadChart());
    } catch (e) {
      this.chart = undefined;
      return this.problem(`Chart.js could not be loaded (${errorText(e)})`);
    }
    const box = chartBox(this.doc);
    box.className = "swc-chart";
    box.dataset.testid = "swc-chart";
    box.dataset.swcType = model.type;
    box.style.height = model.height ?? this.own.height ?? "300px";
    const canvas = this.doc.createElement("canvas");
    box.append(canvas);
    const entry: Drawn = { box, page, model, language, body: text, format: read.format, data };
    let unwatchFont: (() => void) | undefined;
    this.boxes.set(box, entry);
    this.toolbar.watch(box);
    // (Not animated the first time where it is drawn anew in place of one shown)
    let quiet = still;
    try {
      // Made now, and again where the box comes back after its chart was let go: with the data as last drawn
      box.setUp(
        () => {
          // (Its controller stopped: drawn anew by the one in its place as it comes back, no chart of its own made first)
          if (this.drawAnewBy) return undefined;
          const config = type.config(entry.data ? withData(model, entry.data) : model, this.themeFor(entry));
          const made = new Chart(canvas, quiet ? { ...config, options: { ...config.options, animation: false } } : config);
          quiet = false;
          return made;
        },
        () => {
          // Back in the page after another controller started in its place: drawn anew by that one
          // (One drawn by it after that, never in the page: `render` of the new one draws it)
          if (this.drawAnewBy) return void (box.isConnected && this.drawAnewBy(box, { language, body: text, page }));
          this.drawn.add(entry);
          if (alike && box.isConnected) {
            alike = false;
            void this.sourceAgain(entry);
          }
          // Its text's size followed (known as it is put in the page, the page's font set larger or smaller): drawn
          // anew where it is not the size it was drawn at (made before it was in the page: Chart.js's own)
          unwatchFont ??= watchFontSize(box, () => {
            if (themeOf(this.doc, box).fontSize !== this.fontDrawn.get(entry)) this.redraw(entry, entry.data ? withData(entry.model, entry.data) : entry.model);
          });
        },
        () => {
          this.drawn.remove(entry);
          unwatchFont?.();
          unwatchFont = undefined;
        },
      );
    } catch (e) {
      return this.problem(`the chart could not be drawn: ${errorText(e)}`);
    }
    this.markStale(entry, data);
    return box;
  }

  /**
   * The page was edited (its text now): the charts shown on it read their
   * sources again, once the edits pause, and are drawn so in place
   */
  pageModified(text: string, page: string): void {
    clearTimeout(this.following);
    this.following = setTimeout(() => void this.follow(text, page), FOLLOW_MS);
  }

  private async follow(text: string, page: string): Promise<void> {
    const run = ++this.followRun;
    for (const entry of this.drawn.shown()) {
      if (entry.page !== page || !entry.model.source) continue;
      const data = await this.sourceData(entry.model, page, text, await this.blockIn(text, entry));
      // (Edits after it read meanwhile: the later run draws them, this one's would be older)
      if (run !== this.followRun) return;
      // A source that cannot be read now (a table being renamed): the chart stays as it was until it can
      if (!data || isUnreadable(data)) continue;
      // Drawn anew only where its data changed: an edit elsewhere on the page would start its animation with each key
      if (!entry.data || !sameSource(entry.data, data)) {
        entry.data = data;
        this.redraw(entry, withData(entry.model, data));
      }
      this.markStale(entry, data);
    }
    // A chart whose source could not be read (a table not named yet, a column renamed): drawn once it can be
    for (const box of this.waiting) {
      const block = this.waitingFor.get(box);
      if (!block || !box.isConnected || !codeBlocksAlike(text, block.language, block.body)[0]) continue;
      const shown = await this.render(block.language, block.body, page, text);
      if (run !== this.followRun) return;
      if (!shown || shown.classList.contains("swc-problem") || !box.isConnected) continue;
      this.waiting.delete(box);
      box.replaceWith(shown);
    }
  }

  /** A chart written alike with another of the page, its source read again by its own block (`draw`): drawn anew where it reads otherwise */
  private async sourceAgain(entry: Drawn): Promise<void> {
    const text = await this.pageText(entry.page, entry.body);
    const block = await this.blockIn(text, entry);
    if (!block) return;
    const data = await this.sourceData(entry.model, entry.page, text, block);
    if (!data || isUnreadable(data) || (entry.data && sameSource(entry.data, data))) return;
    entry.data = data;
    this.redraw(entry, withData(entry.model, data));
    this.markStale(entry, data);
  }

  /** A source's problem shown: drawn as the chart in its place once the page's edits let its source be read */
  private waitFor(box: HTMLElement, language: string, body: string): HTMLElement {
    this.waitingFor.set(box, { language, body });
    this.waiting.add(box);
    return box;
  }

  /** The theme switched: every chart shown drawn in its colors (their data as last drawn) */
  private drawAnew(): void {
    // The data as shown (a source's, its series as many as it has), in the new colors
    for (const entry of this.drawn.shown()) this.redraw(entry, entry.data ? withData(entry.model, entry.data) : entry.model);
  }

  private redraw(entry: Drawn, model: ChartModel): void {
    const type = this.types().find((t) => t.name === model.type);
    if (type) DrawnCharts.redraw(entry, type.config(model, this.themeFor(entry)));
  }

  /** The theme a chart is drawn in now, its text's size kept as drawn */
  private themeFor(entry: Drawn): Theme {
    const theme = themeOf(this.doc, entry.box);
    this.fontDrawn.set(entry, theme.fontSize);
    return theme;
  }

  /** The chart marked Stale where its block's data are not its source's, with Update data; unmarked where they are */
  private markStale(entry: Drawn, data: SourceData | undefined): void {
    // (Not where its format would write the block as it is: data it cannot hold, a label it writes otherwise)
    const read = data && !sameData(entry.model, data) ? this.read(entry.language, entry.body) : undefined;
    const stale = !!read && !isUnreadable(read.model) && read.format.write(withData(read.model, data!), entry.body) !== entry.body;
    let mark = entry.box.querySelector<HTMLButtonElement>(".swc-stale");
    if (!stale) {
      mark?.remove();
      return;
    }
    if (mark) return;
    mark = this.doc.createElement("button");
    mark.type = "button";
    mark.className = "swc-stale";
    mark.dataset.testid = "swc-stale";
    mark.textContent = "Stale: update data";
    mark.title = "The data written in the block are not its source's (other tools draw the block's): write the source's into it";
    mark.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      void this.updateData(entry);
    });
    // (A press on it is not a press on the widget, which would move SilverBullet's cursor into the block)
    mark.addEventListener("mousedown", (e) => e.stopPropagation());
    entry.box.append(mark);
  }

  /** Update data: the chart's block written with its source's data, by its format, as one edit */
  private async updateData(entry: Drawn): Promise<void> {
    const { page, text, block } = await this.current(entry);
    if ("problem" in block) return this.flash(`Silverware Chart: ${block.problem}: nothing was written`, "error");
    const edit = await this.blockEdit(block, entry.page, text);
    if (edit) await this.writeBlockSaid(page, text, block, (p, where, body) => p.codeBlocks.replace(block.language, body, edit.text, where));
  }

  /**
   * The edit that writes a block's data as its source has them, by the
   * block's format; `source` another reference for it (a rename followed, a
   * column picked), written with them; none where nothing changes
   */
  private async blockEdit(block: CodeBlock, page: string, text: string, source?: Source): Promise<TextEdit | undefined> {
    const read = this.read(block.language, block.body);
    if (!read || isUnreadable(read.model) || !(source ?? read.model.source)) return undefined;
    const model = source ? withSource(read.model, source) : read.model;
    const data = await this.sourceData(model, page, text, block);
    const readable = data && !isUnreadable(data) ? data : undefined;
    // Its data written where they can be read; a reference changed, written whatever its data
    if (model === read.model && (!readable || sameData(model, readable))) return undefined;
    const written = read.format.write(readable ? withData(model, readable) : model, block.body);
    return written === block.body ? undefined : { from: block.bodyFrom, to: block.bodyTo, text: written };
  }

  /**
   * The edits bringing every chart of the text up to its source (a module
   * has them written with an edit of a table), `follow` its references to
   * what the edit renamed; a source on another page is left out (that page is
   * not what is written)
   */
  private async dataEdits(text: string, follow?: FollowSource): Promise<TextEdit[]> {
    let page = "";
    try {
      page = await this.pageName();
    } catch {
      // Without its name, the page's own sources are still read from the text
    }
    const languages = new Set(this.languages());
    const edits: TextEdit[] = [];
    for (const block of codeBlocksOf(text)) {
      if (!languages.has(block.language)) continue;
      const read = this.read(block.language, block.body);
      if (!read || isUnreadable(read.model) || !read.model.source || read.model.source.table.startsWith("[[")) continue;
      try {
        const followed = follow?.(read.model.source, block, text);
        const edit = await this.blockEdit(block, page, text, followed && !sameReference(followed, read.model.source) ? followed : undefined);
        if (edit) edits.push(edit);
      } catch (e) {
        console.error("Silverware Chart: a chart's data could not be written", e);
      }
    }
    return edits;
  }

  /** A block's source written anew (a column picked where its reference found none), with its data where they can be read */
  private async pick(element: HTMLElement, page: string, source: Source): Promise<void> {
    const rendered = this.blocks.get(element);
    const { page: open, text, block } = rendered ? await this.current({ ...rendered, box: element }) : { page: "", text: "", block: { problem: NOT_WHERE_IT_WAS } };
    if ("problem" in block) return this.flash(`Silverware Chart: ${block.problem}: nothing was written`, "error");
    const edit = await this.blockEdit(block, page, text, source);
    if (edit) await this.writeBlockSaid(open, text, block, (p, where, body) => p.codeBlocks.replace(block.language, body, edit.text, where));
  }

  /** The format new charts are written in: the first built-in one (the setting of a default, later), else the first */
  private defaultFormat(): ChartFormat | undefined {
    return this.modules.flatMap((module) => module.formats?.() ?? [])[0] ?? this.formats()[0];
  }

  /** A chart's whole block in the default format */
  private newBlock(model: ChartModel): string {
    const format = this.defaultFormat();
    if (!format) throw new Error("no format to write a chart in (the mermaid module is off)");
    return fenced(format, format.write(model));
  }

  /** What the chart's menu does */
  private menuHost(): ChartMenuHost {
    // The chart's block in the page now, with the page's text and the model it holds
    const located = async (entry: Drawn) => {
      const { page, text, block } = await this.current(entry);
      const read = "problem" in block ? undefined : this.read(block.language, block.body);
      if ("problem" in block || !read || isUnreadable(read.model)) {
        this.flash(`Silverware Chart: ${"problem" in block ? block.problem : NOT_WHERE_IT_WAS}: nothing was written`, "error");
        return undefined;
      }
      return { page, text, block, model: read.model, format: read.format };
    };
    // A located block written with a model, where that changes it
    const write = async (at: NonNullable<Awaited<ReturnType<typeof located>>>, model: ChartModel) => {
      const written = at.format.write(model, at.block.body);
      if (written !== at.block.body) await this.writeBlockSaid(at.page, at.text, at.block, (p, where, body) => p.codeBlocks.replace(at.block.language, body, written, where));
    };
    return {
      doc: this.doc,
      types: () => this.types(),
      formats: () => this.formats(),
      settings: async (entry, tab) => {
        const at = await located(entry);
        if (!at) return;
        const type = this.types().find((t) => t.name === at.model.type);
        if (!type) return;
        // The source's columns, as the page's sources offer its table (one on another page: none, its series as the block has them)
        const source = at.model.source;
        const candidate = source && (await this.candidates({ page: entry.page, text: at.text, block: at.block })).find((c) => c.table === source.table);
        openSettings(this.doc, {
          model: at.model,
          type,
          format: at.format,
          settings: this.settings(),
          ...(candidate ? { columns: candidate.columns } : {}),
          ...(tab ? { tab } : {}),
          // (Its ⋯ hidden meanwhile, the pointer gone over the dialog: the focus back there, over the chart)
          closed: () => this.toolbar.focusBack(entry.box),
          save: async (change) => {
            const now = await located(entry);
            if (!now) return;
            const model = change(now.model);
            // With a source, its data as the settings now read it (other columns, rows, conditions)
            const data = model.source ? await this.sourceData(model, entry.page, now.text, now.block) : undefined;
            await write(now, data && !isUnreadable(data) ? withData(model, data) : model);
          },
        });
      },
      entries: (entry) =>
        this.modules.flatMap(
          (module) =>
            module.menuEntries?.({
              model: entry.model,
              type: this.types().find((t) => t.name === entry.model.type),
              rewrite: async (change) => {
                const at = await located(entry);
                if (at) await write(at, change(at.model));
              },
            }) ?? [],
        ),
      candidates: async (entry) => {
        const text = await this.pageText(entry.page, entry.body);
        return this.candidates({ page: entry.page, text, block: await this.blockIn(text, entry) });
      },
      rewrite: async (entry, change) => {
        const at = await located(entry);
        if (at) await write(at, change(at.model));
      },
      pick: async (entry, source) => {
        const at = await located(entry);
        if (!at) return undefined;
        const edit = await this.blockEdit(at.block, entry.page, at.text, source);
        if (!edit) return entry;
        if (!(await this.writeBlockSaid(at.page, at.text, at.block, (p, where, body) => p.codeBlocks.replace(at.block.language, body, edit.text, where)))) return undefined;
        // The chart as its block is now (what comes next finds the block by its text)
        const read = this.read(entry.language, edit.text);
        return read && !isUnreadable(read.model) ? { ...entry, body: edit.text, model: read.model } : undefined;
      },
      convert: async (entry, format) => {
        const at = await located(entry);
        if (!at) return;
        await this.writeBlockSaid(at.page, at.text, at.block, (p, where, body) => p.codeBlocks.rewrite(at.block.language, body, fenced(format, format.write(at.model)), where));
      },
      editSource: async (entry) => {
        const at = await located(entry);
        if (at) await this.host.platform.editor.moveCursor?.(at.block.bodyFrom);
      },
      copySource: async (entry) => {
        const at = await located(entry);
        if (!at) return;
        const text = at.text.slice(at.block.from, at.block.to);
        const clipboard = this.doc.defaultView?.navigator.clipboard;
        try {
          if (clipboard?.writeText) await clipboard.writeText(text);
          else copyByCommand(this.doc, text);
          this.flash("Chart's source copied");
        } catch (e) {
          this.flash(`Silverware Chart: the source could not be copied (${errorText(e)})`, "error");
        }
      },
      reload: async (entry) => {
        if (entry.model.source) {
          const text = await this.pageText(entry.page, entry.body);
          const data = await this.sourceData(entry.model, entry.page, text, await this.blockIn(text, entry));
          if (data && !isUnreadable(data)) {
            entry.data = data;
            this.markStale(entry, data);
          }
        }
        entry.box.remake();
      },
      copyImage: (entry) => {
        const view = this.doc.defaultView as (Window & { ClipboardItem?: typeof ClipboardItem }) | null;
        const clipboard = view?.navigator.clipboard;
        const canvas = entry.box.querySelector("canvas");
        if (!clipboard?.write || !view?.ClipboardItem || !canvas) return undefined;
        const Item = view.ClipboardItem;
        return async () => {
          const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
          if (!blob) return;
          try {
            await clipboard.write([new Item({ "image/png": blob })]);
            this.flash("Chart copied as an image");
          } catch (e) {
            this.flash(`Silverware Chart: the chart could not be copied (${errorText(e)})`, "error");
          }
        };
      },
    };
  }

  /** The page's text: the editor's while it holds the page (a block of it in there), else the page as saved */
  private async pageText(page: string, block: string): Promise<string> {
    try {
      if ((await this.pageName()) === page) {
        const text = await this.text();
        // A page being opened renders before the editor has its text
        if (text.includes(block)) return text;
      }
      return await this.readPage(page);
    } catch {
      return "";
    }
  }

  /** The model's source's data, by the first source that reads its reference; undefined where none does (the block's own data drawn) */
  private async sourceData(model: ChartModel, page: string, text: string, block: CodeBlock | undefined): Promise<SourceData | Unreadable | undefined> {
    const source = model.source!;
    for (const reader of this.sources()) {
      let data: SourceData | Unreadable | undefined;
      try {
        data = await reader.read(source, { page, text, block });
      } catch (e) {
        data = { problem: errorText(e) };
      }
      if (data) return isUnreadable(data) ? data : this.drawable(model, data);
    }
    return undefined;
  }

  /** A source's data as the chart's type draws them: as many series as it has (a pie one), so its block can hold them all */
  private drawable(model: ChartModel, data: SourceData): SourceData {
    const limit = this.types().find((t) => t.name === model.type)?.seriesLimit;
    return limit === undefined || data.series.length <= limit ? data : { ...data, series: data.series.slice(0, limit) };
  }

  /** What shows where a chart cannot be drawn: why, and the sources it could have instead (`choices`), a click writing one into its block */
  private problem(text: string, choices?: Unreadable["choices"], block?: { language: string; body: string; page: string }): HTMLElement {
    const box = this.doc.createElement("div");
    box.className = "swc-chart swc-problem";
    box.dataset.testid = "swc-problem";
    box.append(`Silverware Chart: ${text}`);
    if (choices?.length && block) {
      const row = box.appendChild(this.doc.createElement("div"));
      row.className = "swc-choices";
      row.append("Use: ");
      for (const choice of choices) {
        const button = row.appendChild(this.doc.createElement("button"));
        button.type = "button";
        button.className = "swc-choice";
        button.dataset.testid = "swc-choice";
        button.textContent = choice.label;
        // (A press on it is not a press on the widget, which would move SilverBullet's cursor into the block)
        button.addEventListener("mousedown", (e) => e.stopPropagation());
        button.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          void this.pick(box, block.page, choice.source);
        });
      }
    }
    return box;
  }
}
