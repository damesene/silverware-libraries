// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { STICKY_GAP } from "./core/layout.ts";
import { api, PAGE, bodyTexts, cell, clickOn, controller, cursorMoves, editor, edits, flashes, flush, inInsertBand, key, pointInsert, press, renderPage, setText, setup, tableMenuItem, text, toolbarName, useTablePage, tableKey } from "./testing/page.ts";
import { insertRowWith, pinRowAt } from "./core/structure.ts";
import { moveColumn } from "../../shared/table/ops.ts";
// (The core's page geometry handed SilverBullet's panels, as its binding does as it loads: none without it)
import { overlays } from "silverware-core";
import { providePage } from "../../silverware-core/src/page.ts";
import { navPanelsOf } from "../../silverware-core/src/host/silverbullet/navpanels.ts";

describe("Controller", () => {
  useTablePage();

  it("a write its store leaves (the table changed as it is written) moves no view: the sorting stays on its column", async () => {
    // The table changed elsewhere right as the write is made (when its history marker is placed): the store leaves it
    let changeAsWritten = false;
    await setup("Intro\n\n| A | B |\n|---|---|\n| 2 | x |\n| 1 | y |\n", {}, {
      setSelection: () => {
        if (changeAsWritten) setText(text.replace("| 2 | x |", "| 3 | x |"));
      },
    });
    clickOn(cell(0, 1).querySelector(".swt-sort")!);
    const [info] = controller.shownTables();
    expect(controller.viewOf(info!).sort?.column).toBe(1);
    changeAsWritten = true;
    const moved = await controller.writeTable(info!, (t) => moveColumn(t, 0, 1), { columnMap: (c) => (c === 0 ? 1 : c === 1 ? 0 : c) });
    expect(moved).toBe("failed");
    expect(text).toContain("| 3 | x |");
    expect(controller.viewOf(info!).sort?.column).toBe(1);
  });

  it("marks a table drawn before it started a widget of ours (Silverware Core keeps it from SilverBullet's widget menu and from its editor's focus)", async () => {
    await setup("| A |\n|---|\n| 1 |\n");
    expect(cell(1, 0).closest("[data-silverware-widget]")).not.toBeNull();
  });

  it("takes a table Silverware Table drew itself for the page's table of its key while it is shown", async () => {
    await setup(PAGE);
    const own = controller.shownTables();
    expect(own).toHaveLength(1);
    // Drawn elsewhere in SilverBullet's form (the sheet): the same table of the page
    const elsewhere = document.createElement("div");
    document.body.append(elsewhere);
    renderPage(text, elsewhere, []);
    elsewhere.querySelector(".sb-table-widget")!.classList.add("swt-drawn");
    await controller.scan();
    const drawn = elsewhere.querySelector("table")!;
    expect(controller.tableFor(own[0]!.key)?.table).toBe(drawn);
    expect(controller.shownTables().map((info) => info.table)).toEqual([drawn]);
    // Gone: SilverBullet's own is the table again
    elsewhere.remove();
    expect(controller.tableFor(own[0]!.key)?.table).toBe(editor.querySelector("table"));
  });

  it("hands the keyboard back to the editor the tables are in, not to another one before it", async () => {
    // As SilverBullet's workbench input: a CodeMirror of its own, earlier in the document
    const other = document.createElement("div");
    other.className = "cm-content";
    other.tabIndex = 0;
    document.body.prepend(other);
    await setup(PAGE);
    controller.focusPage();
    expect(document.activeElement).toBe(editor);
  });

  it("leaves out the modules turned off with silverware.table.modules.<name>.enabled", async () => {
    const TYPED = "| Item | Done #check |\n|---|---|\n| Pear | yes |\n";
    await setup(TYPED, {
      "silverware.table.metadata": true,
      "silverware.table.modules.columnTypes.enabled": false,
      "silverware.table.modules.handles.enabled": false,
      "silverware.table.modules.formulas.enabled": false,
      // (Enter saves: on the last row it would add one)
      "silverware.table.editor.enterKey": "save",
    });
    // No column type: the cell as written, the hashtag shown
    expect(cell(1, 1).textContent).toBe("yes");
    expect(document.querySelector("style[data-silverware-table='types']")).toBeNull();
    // No handles
    cell(1, 0).dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
    expect(document.querySelector(".swt-grip")).toBeNull();
    // No formulas: a typed formula is text
    clickOn(cell(1, 0));
    editor.querySelector<HTMLInputElement>(".swt-cell-editor")!.value = "=1+1";
    key(editor.querySelector(".swt-cell-editor")!, "Enter");
    await flush();
    expect(text).toBe("| Item | Done #check |\n|---|---|\n| =1+1 | yes |\n");
    // The others are on
    controller.stop();
    document.body.replaceChildren();
    await setup(TYPED);
    expect(cell(1, 1).textContent).toBe("☑");
  });

  it("recalculates nothing with the formulas module off: results stay as written", async () => {
    const SUMMED = `| Item | Qty |\n|---|---|\n| Pear | 3 |\n| Total | 3 <meta formulas.f='=SUM([qty])'> |\n\n| Order |\n|---|\n| 6 <meta formulas.f='=Totals!A1*2'> |\n`;
    await setup(SUMMED, { "silverware.table.editor.enterKey": "save", "silverware.table.modules.formulas.enabled": false });
    clickOn(cell(1, 1));
    editor.querySelector<HTMLInputElement>(".swt-cell-editor")!.value = "5";
    key(editor.querySelector(".swt-cell-editor")!, "Enter");
    await flush();
    expect(text).toBe(SUMMED.replace("| Pear | 3 |", "| Pear | 5 |"));
  });

  it("leaves out naming with the names module off, the names still working in formulas", async () => {
    const NAMED = `| Price <meta core.n='price'> | Total |\n|---|---|\n| 2 | 0.5 <meta core.cn='vat'> |\n| 3 | 4.5 <meta formulas.f='=[@price]*(1+vat)'> |\n| <meta core.table core.name='prices'> |\n`;
    await setup(NAMED, { "silverware.table.metadata": true, "silverware.table.editor.enterKey": "save", "silverware.table.modules.names.enabled": false });
    expect(document.querySelector(".swt-named")).toBeNull();
    cell(1, 0).dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
    tableMenuItem(/^Edit markdown$/);
    expect(document.querySelector(".swt-menu .swt-menu-rename")).toBeNull();
    // The named cell keeps its name when edited, and the formula using it follows
    clickOn(cell(1, 1));
    editor.querySelector<HTMLInputElement>(".swt-cell-editor")!.value = "1";
    key(editor.querySelector(".swt-cell-editor")!, "Enter");
    await flush();
    expect(text).toContain(`| 2 | 1 <meta core.cn='vat'> |\n| 3 | 6 <meta formulas.f='=[@price]*(1+vat)'> |`);
    // On: the fixed name's mark in the header, and the named cell's
    controller.stop();
    document.body.replaceChildren();
    await setup(NAMED, { "silverware.table.metadata": true });
    expect(cell(0, 0).classList.contains("swt-named")).toBe(true);
    expect(cell(0, 0).title).toBe("Column name: price");
    expect(cell(1, 1).classList.contains("swt-named")).toBe(true);
  });

  it("sizes every icon it adds before the library's CSS loads (an SVG without a size shows 300x150)", async () => {
    await setup(`| Name | Done #check |\n|---|---|\n| Pear | yes |\n| <meta core.table filters.-c-name.condition='P'> |\n`, { "silverware.table.metadata": true });
    cell(1, 0).dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
    const icons = Array.from(document.querySelectorAll("svg"));
    expect(icons.length).toBeGreaterThan(3);
    for (const icon of icons) expect([icon.getAttribute("width"), icon.getAttribute("height")]).toEqual(["1em", "1em"]);
  });

  it("hides the toolbar where a panel of SilverBullet's over the page leaves the table none of the view, not otherwise", async () => {
    providePage({ panels: navPanelsOf(document) });
    try {
      await setup(`| A |\n|---|\n| 1 |\n`);
      const bar = () => document.querySelector(".swt-bar")!;
      // (jsdom lays nothing out: the table placed, the toolbar some width; the view the window's, 1024 px)
      const widget = document.querySelector<HTMLElement>(".sb-table-widget")!;
      const at = (element: Element, left: number, right: number) => (element.getBoundingClientRect = () => new DOMRect(left, 60, right - left, 100));
      at(widget, 20, 392);
      at(widget.querySelector("table")!, 20, 392);
      Object.defineProperty(bar(), "offsetWidth", { configurable: true, get: () => 114 });
      cell(1, 0).dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
      expect(bar().classList.contains("swt-visible")).toBe(true);
      expect(bar().classList.contains("swt-out-of-view")).toBe(false);
      // The space tree over the table: none of it in view
      const tree = Object.assign(document.createElement("div"), { className: "sb-nav-root sb-nav-root-lhs" });
      at(tree, 0, 1000);
      document.body.append(tree);
      controller.toolbarChanged();
      await vi.waitFor(() => expect(bar().classList.contains("swt-out-of-view")).toBe(true), { timeout: 5_000 });
      // Gone again: the toolbar back
      tree.remove();
      controller.toolbarChanged();
      await vi.waitFor(() => expect(bar().classList.contains("swt-out-of-view")).toBe(false), { timeout: 5_000 });
    } finally {
      providePage({});
    }
  });

  it("takes no panel of SilverBullet's out of the view of a table in what is laid over the window (the sheet's board lies over the space tree)", async () => {
    providePage({ panels: navPanelsOf(document) });
    try {
      await setup(`| A |\n|---|\n| 1 |\n`);
      const bar = () => document.querySelector<HTMLElement>(".swt-bar")!;
      const widget = document.querySelector<HTMLElement>(".sb-table-widget")!;
      // (A plugin's element over the window holding the table, as the sheet's board holds the tables it draws)
      const board = document.createElement("div");
      board.setAttribute("data-silverware-over-window", "");
      widget.parentElement!.append(board);
      board.append(widget);
      const at = (element: Element, left: number, right: number) => (element.getBoundingClientRect = () => new DOMRect(left, 60, right - left, 100));
      at(widget, 20, 392);
      at(widget.querySelector("table")!, 20, 392);
      Object.defineProperty(bar(), "offsetWidth", { configurable: true, get: () => 114 });
      // The space tree docked at the window's left, under the board, over the table's left part
      const tree = Object.assign(document.createElement("div"), { className: "sb-nav-root sb-nav-root-lhs" });
      at(tree, 0, 260);
      document.body.append(tree);
      cell(1, 0).dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
      expect(controller.viewBounds(widget).left).toBe(0);
      expect(bar().classList.contains("swt-out-of-view")).toBe(false);
    } finally {
      providePage({});
    }
  });

  it("places its controls again as the core's page tells a panel over the page came or went, nothing else told", async () => {
    providePage({ panels: navPanelsOf(document) });
    try {
      await setup(`| A |\n|---|\n| 1 |\n`);
      const bar = () => document.querySelector(".swt-bar")!;
      const widget = document.querySelector<HTMLElement>(".sb-table-widget")!;
      const at = (element: Element, left: number, right: number) => (element.getBoundingClientRect = () => new DOMRect(left, 60, right - left, 100));
      at(widget, 20, 392);
      at(widget.querySelector("table")!, 20, 392);
      Object.defineProperty(bar(), "offsetWidth", { configurable: true, get: () => 114 });
      cell(1, 0).dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
      expect(bar().classList.contains("swt-out-of-view")).toBe(false);
      // The space tree opened over the table (it scrolls and resizes nothing): the controller follows `page.panels.changed`
      const tree = Object.assign(document.createElement("div"), { className: "sb-nav-root sb-nav-root-lhs" });
      at(tree, 0, 1000);
      document.body.append(tree);
      await vi.waitFor(() => expect(bar().classList.contains("swt-out-of-view")).toBe(true), { timeout: 5_000 });
      tree.remove();
      await vi.waitFor(() => expect(bar().classList.contains("swt-out-of-view")).toBe(false), { timeout: 5_000 });
    } finally {
      providePage({});
    }
  });

  it("follows the core's panels while it runs, and no more once stopped", async () => {
    await setup(`| A |\n|---|\n| 1 |\n`);
    const watch = vi.fn<(listener: () => void) => () => void>();
    const end = vi.fn();
    watch.mockReturnValue(end);
    // (Handed while the controller watches: the core's page watches the new panels at once)
    providePage({ panels: { beside: (view) => view, overPage: () => false, watch } });
    try {
      expect(watch).toHaveBeenCalledTimes(1);
      controller.stop();
      expect(end).toHaveBeenCalledTimes(1);
    } finally {
      providePage({});
    }
  });

  it("keeps the toolbar to icons, the rest in its ⋯ menu, destructive last", async () => {
    await setup(`| A |\n|---|\n| 1 |\n| <meta core.table core.name='prices'> |\n`, { "silverware.table.metadata": true });
    cell(1, 0).dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
    const bar = document.querySelector(".swt-bar")!;
    expect(Array.from(bar.querySelectorAll("button")).map((b) => b.getAttribute("aria-label") ?? b.textContent)).toEqual(["Filter", "Edit mode", "Lazy saving", "More"]);
    tableMenuItem(/^Edit markdown$/);
    const menu = document.querySelector(".swt-menu")!;
    // Its title the table's name, a pencil naming it, as every menu's; first the ways it is shown, then its sheet in a
    // row as a column's type: a button naming another, a × taking it off (none to take it off: disabled)
    expect(menu.querySelector(".swt-menu-title-text")!.textContent).toBe("prices");
    expect(menu.querySelector(".swt-menu-rename")).not.toBeNull();
    const sheet = menu.querySelector(".swt-menu-row-container")!;
    expect(sheet.querySelector(".swt-label")!.textContent).toBe("Sheet");
    expect(Array.from(sheet.querySelectorAll(".swt-segment"), (b) => b.getAttribute("aria-disabled") === "true")).toEqual([false, true]);
    expect(Array.from(menu.querySelectorAll(".swt-menu-item, .swt-menu-separator")).map((e) => e.textContent || "—")).toEqual([
      "Full screen",
      "Sheet view",
      "—",
      "Insert pivot table…",
      "Insert view…",
      "Conditional formatting…",
      "Theme: Native (global)",
      "Copy as CSV",
      "Copy as Markdown",
      "Export to Excel…",
      "Format table",
      "Edit markdown",
      "Silverware Table settings…",
      "—",
      "Remove metadata",
      "Delete table",
    ]);
    expect(bar.querySelector(".swt-bar-more")!.classList.contains("swt-active")).toBe(true);
    // Escape closes it, and so does a press elsewhere
    key(menu, "Escape");
    expect(document.querySelector(".swt-menu")).toBeNull();
    tableMenuItem(/^Edit markdown$/);
    // (A press begins as a pointer's: Silverware Core's menu closes beside it then)
    editor.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }));
    press(editor, "mousedown");
    expect(document.querySelector(".swt-menu")).toBeNull();
  });

  it("with the toolbarNames setting, shows the table's names in its toolbar too, their icons there", async () => {
    await setup(`| A |\n|---|\n| 1 |\n| <meta core.table core.name='prices'> |\n`, { "silverware.table.metadata": true, "silverware.table.toolbarNames": "always" });
    cell(1, 0).dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
    const bar = document.querySelector(".swt-bar")!;
    expect(Array.from(bar.querySelectorAll(".swt-bar-names button"), (b) => b.getAttribute("aria-label") ?? b.textContent)).toEqual(["Sheet view", "No sheet", "Full screen", "prices"]);
    expect(Array.from(bar.querySelectorAll(".swt-bar-main button"), (b) => b.getAttribute("aria-label"))).toEqual(["Filter", "Edit mode", "Lazy saving", "More"]);
    expect(bar.querySelector(".swt-bar-name.swt-muted")!.textContent).toBe("No sheet");
  });

  it("by default shows the table's names in its toolbar while Shift alone is held", async () => {
    await setup(`| A |\n|---|\n| 1 |\n| <meta core.table core.name='prices'> |\n`, { "silverware.table.metadata": true });
    cell(1, 0).dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
    const names = () => document.querySelector(".swt-bar .swt-bar-names");
    expect(names()).toBeNull();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Shift", shiftKey: true }));
    expect(names()).not.toBeNull();
    window.dispatchEvent(new KeyboardEvent("keyup", { key: "Shift" }));
    expect(names()).toBeNull();
    // Shift with another key (a capital letter typed) is no Shift held alone
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Shift", shiftKey: true }));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "A", shiftKey: true }));
    expect(names()).toBeNull();
  });

  describe("a row being edited stays where it is shown until the editor leaves it", () => {
    const editing = () => editor.querySelector<HTMLInputElement>(".swt-cell-editor");
    const waitFor = async (done: () => boolean) => {
      for (let i = 0; i < 50 && !done(); i++) {
        await flush();
        await controller.scan();
      }
    };

    it("shows a row added under a filter until it is left", async () => {
      await setup(PAGE, { "silverware.table.editor.enterKey": "save" });
      cell(1, 0).dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
      document.querySelector<HTMLElement>('.swt-bar button[aria-label="Filter"]')!.click();
      const filter = editor.querySelector<HTMLInputElement>('.swt-filter[data-swt-column="1"]')!;
      filter.value = ">5";
      filter.dispatchEvent(new Event("input"));
      await flush();
      expect(bodyTexts()).toEqual(["apple"]);
      // The + under the last row shown (jsdom has no layout to hover it: set as the pointer would)
      pointInsert({ key: tableKey(), axis: "row", at: 4, beside: { after: 3 } });
      document.querySelector<HTMLElement>(".swt-insert")!.click();
      await waitFor(() => !!editing());
      expect(bodyTexts()).toEqual(["apple", ""]);
      // Tab within the row: still shown, though Plum (no Qty) does not match
      editing()!.value = "Plum";
      key(editing()!, "Tab");
      await waitFor(() => editing()?.closest("td")?.cellIndex === 1);
      expect(text).toContain("| Plum | |");
      expect(bodyTexts()).toEqual(["apple", "Plum"]);
      // Left: the filter hides it
      key(editing()!, "Escape");
      await flush();
      expect(bodyTexts()).toEqual(["apple"]);
    });

    it("keeps an edited row in its place while sorted, and sorts it once left", async () => {
      await setup(PAGE, { "silverware.table.editor.enterKey": "save" });
      clickOn(cell(0, 0).querySelector(".swt-sort")!);
      expect(bodyTexts()).toEqual(["apple", "Fig", "Pear"]);
      clickOn(editor.querySelector<HTMLTableRowElement>("tr[data-swt-row]:not(.swt-hidden)")!.cells[0]!);
      editing()!.value = "Zucchini";
      key(editing()!, "Tab");
      await waitFor(() => editing()?.closest("td")?.cellIndex === 1);
      expect(text).toContain("| Zucchini | 10 |");
      expect(bodyTexts()).toEqual(["Zucchini", "Fig", "Pear"]);
      key(editing()!, "Escape");
      await flush();
      expect(bodyTexts()).toEqual(["Fig", "Pear", "Zucchini"]);
    });

    it("keeps the row in its place for a click on another of its cells, sorts it on a click in another row", async () => {
      await setup(PAGE, { "silverware.table.editor.enterKey": "save" });
      clickOn(cell(0, 0).querySelector(".swt-sort")!);
      const rows = () => Array.from(editor.querySelectorAll<HTMLTableRowElement>("tr[data-swt-row]:not(.swt-hidden)"));
      clickOn(rows()[0]!.cells[0]!);
      editing()!.value = "Zucchini";
      clickOn(rows()[0]!.cells[1]!);
      await waitFor(() => editing()?.closest("td")?.cellIndex === 1);
      expect(text).toContain("| Zucchini | 10 |");
      expect(bodyTexts()).toEqual(["Zucchini", "Fig", "Pear"]);
      clickOn(rows()[1]!.cells[1]!);
      await waitFor(() => bodyTexts()[2] === "Zucchini");
      expect(bodyTexts()).toEqual(["Fig", "Pear", "Zucchini"]);
    });

    it("sorts the row being edited with the others when the sorting changes", async () => {
      await setup(PAGE, { "silverware.table.editor.enterKey": "save" });
      // The rows shown, by their rows in the markdown (Pear 1, apple 2, Fig 3)
      const order = () => Array.from(editor.querySelectorAll<HTMLTableRowElement>("tr[data-swt-row]:not(.swt-hidden)")).map((tr) => tr.dataset.swtRow);
      // Pear's name is edited: the column sorted by, sorted by what is typed
      clickOn(cell(1, 0));
      expect(order()).toEqual(["1", "2", "3"]);
      clickOn(cell(0, 0).querySelector(".swt-sort")!);
      expect(editing()).not.toBeNull();
      expect(order()).toEqual(["2", "3", "1"]);
      key(editing()!, "Escape");
      await flush();
      expect(order()).toEqual(["2", "3", "1"]);
    });
  });

  it("keeps a press beside the table that misses the + from SilverBullet without inserting, inserts on the +, and hides the + when the pointer leaves the window", async () => {
    await setup(PAGE);
    const mark = document.querySelector<HTMLElement>(".swt-insert")!;
    // The band beside the table, a + shown (jsdom has no layout to hover it: set as the pointer would)
    pointInsert({ key: tableKey(), axis: "row", at: 4, beside: { after: 3 } }, true);
    mark.classList.add("swt-visible");
    const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 });
    editor.querySelector(".sb-table-widget")!.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    await flush();
    // Near the + is not on it: nothing inserted
    expect(text).toBe(PAGE);
    expect(cursorMoves).toEqual([]);
    // On the +: a row inserted there (set again: a frame meanwhile placed the + where jsdom's pointer is, nowhere)
    pointInsert({ key: tableKey(), axis: "row", at: 4, beside: { after: 3 } }, true);
    mark.classList.add("swt-visible");
    const onMark = new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 });
    mark.dispatchEvent(onMark);
    expect(onMark.defaultPrevented).toBe(true);
    await flush();
    expect(text).toBe(PAGE.replace("| Fig | 2 |\n", "| Fig | 2 |\n| | |\n"));
    expect(cursorMoves).toEqual([]);
    // In the band where no + shows: nothing happens, SilverBullet does not get it either
    await controller.scan();
    pointInsert(undefined, true);
    const again = new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 });
    editor.querySelector(".sb-table-widget")!.dispatchEvent(again);
    expect(again.defaultPrevented).toBe(true);
    // The pointer leaves the window
    pointInsert({ key: tableKey(), axis: "row", at: 1, beside: {} }, true);
    mark.classList.add("swt-visible");
    document.body.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, relatedTarget: null }));
    expect(mark.classList.contains("swt-visible")).toBe(false);
    expect(inInsertBand()).toBe(false);
  });

  // The table at x 100..400, y 100, its rows 30 high, its two columns 150 wide (jsdom has no layout)
  const layOutTable = () => {
    // Real DOMRects (their fields are getters, as the browser's)
    const rect = (left: number, top: number, width: number, height: number) => new DOMRect(left, top, width, height);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const tr = this.closest("tr");
      if (tr && this.closest(".sb-table-widget")) {
        const top = 100 + (tr as HTMLTableRowElement).rowIndex * 30;
        return this instanceof HTMLTableCellElement ? rect(100 + this.cellIndex * 150, top, 150, 30) : rect(100, top, 300, 30);
      }
      if (this.matches(".sb-table-widget, table")) return rect(100, 100, 300, 120);
      return rect(0, 0, 0, 0);
    });
  };

  const move = (x: number, y: number) => document.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerType: "mouse", clientX: x, clientY: y }));
  // The dots shown, by where they are (placed in the frame after what changed them)
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  const dots = async () => {
    await frame();
    const layer = document.querySelector<HTMLElement>(".swt-insert-dots")!;
    if (!layer.classList.contains("swt-visible")) return [];
    return Array.from(layer.querySelectorAll<HTMLElement>("span:not([hidden])")).map((dot) => `${dot.style.left} ${dot.style.top}`);
  };
  // A cell selected (select mode), the pointer on it (as layOutTable puts it): the table has the focus
  const focusOn = async (row: number, column: number) => {
    move(110 + column * 150, 110 + row * 30);
    cell(row, column).dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
    clickOn(cell(row, column));
    expect(cell(row, column).classList.contains("swt-selected")).toBe(true);
    // Its dots placed
    await frame();
  };

  it("shows a dot on each border only while the table has the focus, a + only near one, none over a grip", async () => {
    localStorage.removeItem("silverware.table.editMode");
    await setup(PAGE);
    layOutTable();
    cell(1, 0).dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
    const mark = document.querySelector<HTMLElement>(".swt-insert")!;
    const line = document.querySelector<HTMLElement>(".swt-insert-line")!;
    const markAt = () => (mark.classList.contains("swt-visible") ? [parseFloat(mark.style.left) + mark.offsetWidth / 2, parseFloat(mark.style.top) + mark.offsetHeight / 2] : undefined);
    // Hovered, no cell of it selected: neither dots nor a + on the dot's place
    move(87, 160);
    expect(await dots()).toEqual([]);
    expect(markAt()).toBeUndefined();
    await focusOn(1, 0);
    // Left of the table (13px out) under the header and each row; above the header (13px up) on each column's edge
    expect(await dots()).toEqual(["87px 130px", "87px 160px", "87px 190px", "87px 220px", "100px 87px", "250px 87px", "400px 87px"]);
    // On the border under Pear, over the row grip on the table's edge: no +
    move(97, 160);
    expect(markAt()).toBeUndefined();
    move(94, 160);
    expect(markAt()).toBeUndefined();
    // On the dot left of the grip (within the +'s radius): the +, its line with it
    move(85, 160);
    expect(markAt()).toEqual([87, 160]);
    expect(line.classList.contains("swt-visible")).toBe(true);
    move(85, 186);
    expect(markAt()).toEqual([87, 190]);
    // Between two dots, out in the band past one, or by a dot but off the + (its corner): no +, no line
    move(85, 175);
    expect(markAt()).toBeUndefined();
    expect(line.classList.contains("swt-visible")).toBe(false);
    move(70, 160);
    expect(markAt()).toBeUndefined();
    move(81, 154);
    expect(markAt()).toBeUndefined();
    move(84, 164);
    expect(markAt()).toEqual([87, 160]);
    mark.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
    await flush();
    expect(text).toBe(PAGE.replace("| Pear | 3 |\n", "| Pear | 3 |\n| | |\n"));
  });

  it("keeps the dots of a cell only selected while the pointer is away from the table; they go with the selection", async () => {
    localStorage.removeItem("silverware.table.editMode");
    await setup(PAGE);
    layOutTable();
    await focusOn(3, 0);
    expect(await dots()).toHaveLength(7);
    // The pointer leaves the table: its controls go, the dots of the selection stay
    (controller as unknown as { hideFloating(): void }).hideFloating();
    expect(document.querySelector(".swt-bar")!.classList.contains("swt-visible")).toBe(false);
    expect(await dots()).toHaveLength(7);
    // The pointer comes to a dot from outside the table, no table hovered: the + there
    const mark = document.querySelector<HTMLElement>(".swt-insert")!;
    move(85, 160);
    expect(mark.classList.contains("swt-visible")).toBe(true);
    expect(inInsertBand()).toBe(true);
    // Hovered from now on, as if the pointer had come over it: its toolbar back
    expect(document.querySelector(".swt-bar")!.classList.contains("swt-visible")).toBe(true);
    move(20, 160);
    expect(mark.classList.contains("swt-visible")).toBe(false);
    // Esc ends the selection: the table has the focus no more
    key(document.body, "Escape");
    expect(editor.querySelectorAll(".swt-selected").length).toBe(0);
    expect(await dots()).toEqual([]);
  });

  it("takes the dots away once the table scrolled out of view, its held header cut by its box still measuring where it was held", async () => {
    localStorage.removeItem("silverware.table.editMode");
    await setup(PAGE);
    layOutTable();
    await focusOn(1, 0);
    expect(await dots()).toHaveLength(7);
    // Scrolled up out of view: the table and its rows above the window, the header still held at 120..150
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const tr = this.closest("tr");
      if (tr && this.closest(".sb-table-widget")) {
        const index = (tr as HTMLTableRowElement).rowIndex;
        const top = index === 0 ? 120 : -400 + index * 30;
        return this instanceof HTMLTableCellElement ? new DOMRect(100 + this.cellIndex * 150, top, 150, 30) : new DOMRect(100, top, 300, 30);
      }
      if (this.matches(".sb-table-widget, table")) return new DOMRect(100, -400, 300, 120);
      return new DOMRect(0, 0, 0, 0);
    });
    window.dispatchEvent(new Event("scroll"));
    expect(await dots()).toEqual([]);
    // Nor a + where its dots were
    (controller as unknown as { hideFloating(): void }).hideFloating();
    move(87, 107);
    expect(document.querySelector(".swt-insert")!.classList.contains("swt-visible")).toBe(false);
  });

  it("gives a table being edited the dots, kept as Esc leaves its cell selected", async () => {
    await setup(PAGE);
    layOutTable();
    // Edit mode: a click edits
    clickOn(cell(2, 1));
    expect(editor.querySelector(".swt-cell-editor")).not.toBeNull();
    expect(await dots()).toHaveLength(7);
    key(editor.querySelector(".swt-cell-editor")!, "Escape");
    await flush();
    expect(cell(2, 1).classList.contains("swt-selected")).toBe(true);
    expect(await dots()).toHaveLength(7);
    key(document.body, "Escape");
    expect(await dots()).toEqual([]);
  });

  it("shows the + on the borders of the header and of the rows pinned to the top", async () => {
    localStorage.removeItem("silverware.table.editMode");
    await setup("| Name | Qty |\n|---|---|\n| Pear | 3 |\n| apple | 10 |\n| Fig | 2 |\n| <meta core.table core.pin-top='2'> |\n", { "silverware.table.metadata": true });
    layOutTable();
    expect(cell(2, 0).closest("thead")).not.toBeNull();
    await focusOn(3, 0);
    const mark = document.querySelector<HTMLElement>(".swt-insert")!;
    const move = (x: number, y: number) => document.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerType: "mouse", clientX: x, clientY: y }));
    const at = () => parseFloat(mark.style.top) + mark.offsetHeight / 2;
    // Under the header (130), between Pear and apple (160), under apple (190)
    for (const border of [130, 160, 190]) {
      move(80, border + 2);
      expect(at()).toBe(border);
    }
  });

  it("gives a row scrolled under the header held at the top no grip, its border no dot nor +", async () => {
    localStorage.removeItem("silverware.table.editMode");
    await setup(PAGE);
    layOutTable();
    // The header held over Pear (130..160) and part of apple (160..190)
    const head = document.querySelector("thead")!;
    Object.defineProperty(head, "getBoundingClientRect", {
      configurable: true,
      value: () => ({ top: 135, bottom: 165, left: 100, right: 400, width: 300, height: 30, x: 100, y: 135, toJSON: () => ({}) }) as DOMRect,
    });
    await focusOn(2, 0);
    const mark = document.querySelector<HTMLElement>(".swt-insert")!;
    const grip = document.querySelector<HTMLElement>(".swt-grip:not(.swt-grip-column)")!;
    // Beside Pear, under the header: no grip goes to it
    move(97, 150);
    expect(grip.style.top).not.toBe(`${130 + (30 - 22) / 2}px`);
    // Pear's border (160) is under the header: no dot, no + near it
    expect((await dots()).filter((dot) => dot.startsWith("87px "))).toEqual(["87px 130px", "87px 190px", "87px 220px"]);
    move(87, 160);
    expect(mark.classList.contains("swt-visible")).toBe(false);
    // apple's (190) shows
    move(86, 188);
    expect(parseFloat(mark.style.top) + mark.offsetHeight / 2).toBe(190);
  });

  it("shows the + inserting a column in a lane of its own above the column grips, none over a grip; the toolbar keeps clear of it", async () => {
    localStorage.removeItem("silverware.table.editMode");
    await setup(PAGE);
    layOutTable();
    await focusOn(1, 0);
    const mark = document.querySelector<HTMLElement>(".swt-insert")!;
    // Over the column grip on the header's top edge: no +
    move(250, 97);
    expect(mark.classList.contains("swt-visible")).toBe(false);
    // Between two dots: none either
    move(175, 87);
    expect(mark.classList.contains("swt-visible")).toBe(false);
    // On the dot above it (between Name and Qty at 250): the +, its centre 13px above the header
    move(246, 88);
    expect(mark.classList.contains("swt-visible")).toBe(true);
    expect(parseFloat(mark.style.left) + mark.offsetWidth / 2).toBe(250);
    expect(parseFloat(mark.style.top) + mark.offsetHeight / 2).toBe(87);
    // The dot at the table's right edge: adding a column at the end
    move(396, 86);
    expect(parseFloat(mark.style.left) + mark.offsetWidth / 2).toBe(400);
    mark.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
    await flush();
    expect(text).toContain("| Name | Qty | Column 3 |");
    // The toolbar ends left of the + at the table's right edge
    await controller.scan();
    cell(1, 0).dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
    const bar = document.querySelector<HTMLElement>(".swt-bar.swt-visible")!;
    expect(parseFloat(bar.style.left) + bar.offsetWidth).toBeLessThanOrEqual(400 - 9 - 4);
  });

  it("formats the table's markdown from the toolbar's menu; again, it writes nothing", async () => {
    await setup("| A | Long |\n|---|---|\n| 1 | x |\n", { "silverware.table.autoFormat": false });
    tableMenuItem(/^Format table$/)!.click();
    await flush();
    expect(text).toBe("| A   | Long |\n| --- | ---- |\n| 1   | x    |\n");
    await controller.scan();
    const formatted = text;
    tableMenuItem(/^Format table$/)!.click();
    await flush();
    expect(text).toBe(formatted);
  });

  it("unpins all rows and columns from the toolbar's menu, leaving them where they are", async () => {
    const PINNED = `| A | B |\n|---|---|\n| 1 | x |\n| 2 | y |\n| 3 | z |\n| <meta core.table core.-c-b.sort='desc' core.pin-top='1' core.pin-bottom='1' core.pin-left='1'> |\n`;
    await setup(PINNED);
    tableMenuItem(/^Unpin all$/)!.click();
    await flush();
    expect(text).toBe(`| A | B |\n|---|---|\n| 1 | x |\n| 2 | y |\n| 3 | z |\n| <meta core.table core.-c-b.sort='desc'> |\n`);
    // Nothing pinned: no such item
    await controller.scan();
    expect(tableMenuItem(/^Unpin all$/)).toBeUndefined();
  });

  it("sorts and restores the order without touching the markdown", async () => {
    await setup(PAGE);
    const sort = cell(0, 0).querySelector(".swt-sort")!;
    clickOn(sort);
    expect(bodyTexts()).toEqual(["apple", "Fig", "Pear"]);
    clickOn(sort);
    expect(bodyTexts()).toEqual(["Pear", "Fig", "apple"]);
    clickOn(sort);
    expect(bodyTexts()).toEqual(["Pear", "apple", "Fig"]);
    expect(text).toBe(PAGE);
    expect(cursorMoves).toEqual([]);
  });

  it("clears the sorting with the cross next to the sort status", async () => {
    await setup(PAGE);
    clickOn(cell(0, 0).querySelector(".swt-sort")!);
    cell(1, 0).dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
    const chip = document.querySelector(".swt-bar .swt-chip")!;
    expect(chip.textContent).toBe("Sorted by Name ↑");
    expect(document.querySelector(".swt-bar")!.textContent).not.toContain("Original order");
    chip.querySelector<HTMLElement>(".swt-chip-clear")!.click();
    expect(bodyTexts()).toEqual(["Pear", "apple", "Fig"]);
    expect(document.querySelector(".swt-bar .swt-chip")).toBeNull();
  });

  it("filters with number comparisons unless smart filters are off", async () => {
    const filterRows = async (config: Record<string, unknown>) => {
      controller?.stop();
      document.body.replaceChildren();
      delete (globalThis as Record<string, unknown>).__silverwareTable;
      await setup(PAGE, config);
      await flush();
      cell(1, 0).dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
      document.querySelector<HTMLElement>('.swt-bar button[aria-label="Filter"]')!.click();
      const input = editor.querySelector<HTMLInputElement>('.swt-filter[data-swt-column="1"]')!;
      input.value = ">2";
      input.dispatchEvent(new Event("input"));
      await flush();
      return bodyTexts();
    };
    expect(await filterRows({})).toEqual(["Pear", "apple"]);
    expect(await filterRows({ "silverware.table.modules.filters.smart": false })).toEqual([]);
  });

  it("limits the table height with the maxHeight setting", async () => {
    await setup(PAGE, { "silverware.table.maxHeight": 300 });
    await flush();
    await controller.scan();
    const widget = editor.querySelector<HTMLElement>(".sb-table-widget")!;
    expect(widget.style.maxHeight).toBe("300px");
    controller.stop();
    document.body.replaceChildren();
    await setup(PAGE, { "silverware.table.maxHeight": "nonsense" });
    await flush();
    expect(editor.querySelector<HTMLElement>(".sb-table-widget")!.style.maxHeight).toBe("");
  });

  it("applies the sorting to the markdown, once confirmed, and ends the sorting view", async () => {
    await setup(PAGE);
    let agree = false;
    api.confirm = () => agree;
    const sortQty = () => clickOn(cell(0, 1).querySelector(".swt-sort")!);
    sortQty();
    sortQty(); // Qty descending
    const applyButton = () => {
      cell(1, 0).dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
      return document.querySelector<HTMLElement>(".swt-bar .swt-chip-apply")!;
    };
    applyButton().click(); // declined
    await flush();
    expect(text).toBe(PAGE);
    agree = true;
    applyButton().click();
    await flush();
    await controller.scan();
    expect(text).toBe("Intro\n\n| Name | Qty |\n|---|---|\n| apple | 10 |\n| Pear | 3 |\n| Fig | 2 |\n");
    expect(bodyTexts()).toEqual(["apple", "Pear", "Fig"]);
    cell(1, 0).dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
    expect(document.querySelector(".swt-bar .swt-chip")).toBeNull(); // no sorting view any more
  });

  it("sorts numbers numerically", async () => {
    await setup(PAGE);
    clickOn(cell(0, 1).querySelector(".swt-sort")!);
    expect(bodyTexts()).toEqual(["Fig", "Pear", "apple"]);
  });

  it("keeps the sort when the table is re-rendered after an edit", async () => {
    await setup(PAGE, { "silverware.table.editor.enterKey": "save" });
    clickOn(cell(0, 0).querySelector(".swt-sort")!);
    clickOn(cell(1, 0)); // shown first: apple
    const field = editor.querySelector<HTMLInputElement>(".swt-cell-editor")!;
    expect(field.value).toBe("apple");
    field.value = "Zucchini";
    key(field, "Enter");
    await flush();
    await controller.scan();
    expect(text).toContain("| Zucchini | 10 |");
    expect(bodyTexts()).toEqual(["Fig", "Pear", "Zucchini"]);
  });

  it("shows the markdown on Alt+click with the cursor in the clicked cell", async () => {
    await setup(PAGE);
    press(cell(2, 1), "mousedown", { altKey: true });
    press(cell(2, 1), "click", { altKey: true });
    await flush();
    expect(cursorMoves.length).toBe(1);
    expect(text.slice(cursorMoves[0])).toMatch(/^10 \|/);
    expect(editor.querySelector(".swt-cell-editor")).toBeNull();
  });

  it("leaves link clicks to SilverBullet", async () => {
    await setup("| Page |\n|---|\n| [[Other]] |\n");
    const link = editor.querySelector("a[data-ref]")!;
    clickOn(link);
    expect(editor.querySelector(".swt-cell-editor")).toBeNull();
    expect(cursorMoves.length).toBe(1);
  });

  it("keeps a table's view with it when a table before it goes and comes back (an edit elsewhere, Ctrl+Z)", async () => {
    const first = "| A |\n|---|\n| 1 |\n";
    const second = "| Name |\n|---|\n| b |\n| a |\n| c |\n";
    await setup(`${first}\n${second}`);
    const last = () => Array.from(editor.querySelectorAll("table")).pop()!;
    const names = () => Array.from(last().tBodies[0]!.rows, (r) => r.cells[0]!.textContent);
    const again = async (page: string) => {
      setText(page);
      renderPage(text, editor, cursorMoves);
      await controller.scan();
    };
    // Sorted for the view (no metadata): the table's own state
    clickOn(last().rows[0]!.cells[0]!.querySelector(".swt-sort")!);
    expect(names()).toEqual(["a", "b", "c"]);
    // The table before it deleted: the sorted one is the page's first now, still sorted
    await again(second);
    expect(editor.querySelectorAll("table")).toHaveLength(1);
    expect(names()).toEqual(["a", "b", "c"]);
    // Back: the first one as it was (not sorted), the second still sorted
    await again(`${first}\n${second}`);
    expect(editor.querySelectorAll("table")).toHaveLength(2);
    expect(names()).toEqual(["a", "b", "c"]);
    expect(editor.querySelector("table")!.querySelector(".swt-sort-active, [aria-sort]")).toBeNull();
  });

  it("inserts twice when a + is pressed again before the table is rendered anew (SilverBullet renders later)", async () => {
    // As SilverBullet does: the edit at once, the table rendered anew a moment later
    await setup(PAGE, {}, {
      replaceRange: (from, to, insert) => {
        setText(text.slice(0, from) + insert + text.slice(to));
        setTimeout(() => renderPage(text, editor, cursorMoves), 40);
      },
    });
    const rows = () => text.split("\n").filter((line) => line.startsWith("|")).length;
    const before = rows();
    pointInsert({ key: tableKey(), axis: "row", at: 2, beside: { after: 1 } });
    document.querySelector<HTMLElement>(".swt-insert")!.click();
    await flush();
    // Again, the table not rendered anew yet
    pointInsert({ key: tableKey(), axis: "row", at: 2, beside: { after: 1 } });
    document.querySelector<HTMLElement>(".swt-insert")!.click();
    await vi.waitFor(() => expect(rows()).toBe(before + 2), { timeout: 2000 });
    expect(flashes).toEqual([]);
    // The last rendering waited for, so none comes into the next test's page
    await vi.waitFor(() => expect(editor.querySelector("table")!.rows.length).toBe(before + 1));
    await new Promise((resolve) => setTimeout(resolve, 60));
  });

  it("writes a table again at once though it is not rendered anew after a write (far out of view)", async () => {
    await setup(PAGE, {}, { replaceRange: (from, to, insert) => setText(text.slice(0, from) + insert + text.slice(to)) });
    const rows = () => text.split("\n").filter((line) => line.startsWith("|")).length;
    const before = rows();
    const info = controller.shownTables()[0]!;
    const started = Date.now();
    await insertRowWith(controller, info, 2, 0);
    await insertRowWith(controller, info, 2, 0);
    expect(rows()).toBe(before + 2);
    expect(flashes).toEqual([]);
    expect(Date.now() - started).toBeLessThan(500);
  });

  it("keeps a pin written before a write that waited for it, set from the table as it was", async () => {
    await setup(PAGE, { "silverware.table.metadata": true }, {
      replaceRange: (from, to, insert) => {
        setText(text.slice(0, from) + insert + text.slice(to));
        setTimeout(() => renderPage(text, editor, cursorMoves), 40);
      },
    });
    const info = controller.shownTables()[0]!;
    await pinRowAt(controller, info, 1, "top");
    // The table not rendered anew yet: the row inserted from what was rendered
    await insertRowWith(controller, info, 3, 0);
    expect(text).toContain("| apple | 10 |\n| | |\n| Fig | 2 |\n| <meta core.table core.pin-top='1'> |");
    expect(flashes).toEqual([]);
    // The last rendering waited for (the header, four rows, the metadata row), so none comes into the next test's page
    await vi.waitFor(() => expect(editor.querySelector("table")!.rows.length).toBe(6));
    await new Promise((resolve) => setTimeout(resolve, 60));
  });

  it("inserts with a + pressed while a cell is edited: the cell saved first, then the row (two writes of the table, one after the other)", async () => {
    await setup(PAGE, {}, {
      replaceRange: (from, to, insert) => {
        setText(text.slice(0, from) + insert + text.slice(to));
        setTimeout(() => renderPage(text, editor, cursorMoves), 40);
      },
    });
    const rows = () => text.split("\n").filter((line) => line.startsWith("|")).length;
    const before = rows();
    clickOn(cell(1, 0));
    editor.querySelector<HTMLInputElement>(".swt-cell-editor")!.value = "Quince";
    // The press on the + leaves the editor (saved) as the + inserts
    void controller.saveEditing();
    pointInsert({ key: tableKey(), axis: "row", at: 3, beside: { after: 2 } });
    document.querySelector<HTMLElement>(".swt-insert")!.click();
    await vi.waitFor(() => expect(rows()).toBe(before + 1), { timeout: 2000 });
    expect(text).toContain("| Quince |");
    expect(flashes).toEqual([]);
    await vi.waitFor(() => expect(editor.querySelector("table")!.rows.length).toBe(before));
    await new Promise((resolve) => setTimeout(resolve, 60));
  });

  it("refuses to save when the table changed underneath", async () => {
    await setup(PAGE);
    clickOn(cell(1, 0));
    setText(text.replace("| Pear | 3 |", "| Plum | 3 |"));
    const field = editor.querySelector<HTMLInputElement>(".swt-cell-editor")!;
    field.value = "Kiwi";
    key(field, "Enter");
    await flush();
    expect(text).not.toContain("Kiwi");
    expect(flashes.length).toBe(1);
  });

  it("offers to name unnamed columns instead of enhancing a shifted table", async () => {
    await setup("| A | | C |\n|---|---|---|\n| 1 | 2 | 3 |\n");
    expect(editor.querySelector(".sb-table-widget")!.classList.contains("swt-table")).toBe(false);
    const button = editor.querySelector<HTMLElement>(".swt-notice button")!;
    button.click();
    await flush();
    expect(text).toBe("| A | Column 2 | C |\n|---|---|---|\n| 1 | 2 | 3 |\n");
    expect(cursorMoves).toEqual([]);
    await controller.scan();
    expect(editor.querySelector(".sb-table-widget")!.classList.contains("swt-table")).toBe(true);
  });

  it("stays out of the way when tables render without positions", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await setup(PAGE);
    document.body.replaceChildren();
    editor.replaceChildren();
    document.body.append(editor);
    renderPage(PAGE, editor, cursorMoves);
    for (const el of Array.from(editor.querySelectorAll("[data-pos]"))) el.removeAttribute("data-pos");
    await controller.scan();
    await controller.scan();
    clickOn(cell(1, 0));
    expect(editor.querySelector(".swt-cell-editor")).toBeNull();
    expect(cursorMoves.length).toBe(1);
    expect(flashes.length).toBe(1);
  });

  describe("in the page's view, as SilverBullet lays it out", () => {
    // The page scrolls in CodeMirror's scroller below the top bar (top 55, 500
    // high); the table is 1000px down the page, 300 high, its rows 30 high.
    // jsdom has no layout: the rectangles follow the scroller's scrollTop.
    const SCROLLER_TOP = 55;
    let scroller: HTMLElement;
    let viewHeight: number;
    const layOut = (pageHeight: number) => {
      scroller = document.createElement("div");
      scroller.className = "cm-scroller";
      scroller.style.overflowY = "auto";
      document.body.append(scroller);
      scroller.append(editor);
      viewHeight = 500;
      Object.defineProperty(scroller, "scrollHeight", { configurable: true, get: () => pageHeight });
      Object.defineProperty(scroller, "clientHeight", { configurable: true, get: () => Math.min(pageHeight, viewHeight) });
      const rect = (top: number, height: number) =>
        ({ top, bottom: top + height, left: 0, right: 800, width: 800, height, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;
      vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
        if (this === scroller) return rect(SCROLLER_TOP, viewHeight);
        const widget = this.closest(".sb-table-widget");
        if (!widget || !widget.isConnected) return rect(0, 0);
        const tableTop = SCROLLER_TOP + (pageHeight > 500 ? 1000 : 5) - scroller.scrollTop;
        if (this === widget || this.tagName === "TABLE") return rect(tableTop, 300);
        const tr = this.closest("tr");
        return tr ? rect(tableTop + tr.rowIndex * 30, 30) : rect(0, 0);
      });
    };
    const top = () => editor.querySelector<HTMLElement>(".sb-table-widget")!.getBoundingClientRect().top;
    // What SilverBullet's editor does while it measures a table rendered anew: the page jumps
    const jumpAfterWrite = () => {
      const watched = api as unknown as { replaceRange: (from: number, to: number, insert: string) => unknown };
      const replace = watched.replaceRange.bind(watched);
      watched.replaceRange = async (from, to, insert) => {
        await replace(from, to, insert);
        scroller.scrollTop = 0;
        setTimeout(() => {
          scroller.scrollTop = 4000;
          scroller.dispatchEvent(new Event("scroll"));
        }, 0);
      };
    };

    it("keeps a table written where it was in the view, though the editor scrolls the page as it renders it anew", async () => {
      await setup(PAGE, { "silverware.table.editor.enterKey": "save" });
      layOut(5000);
      scroller.scrollTop = 900;
      const before = top();
      jumpAfterWrite();
      clickOn(cell(3, 1));
      editor.querySelector<HTMLInputElement>(".swt-cell-editor")!.value = "7";
      key(editor.querySelector(".swt-cell-editor")!, "Enter");
      await flush();
      await controller.scan();
      expect(text).toContain("| Fig | 7 |");
      expect(top()).toBe(before);
      // The editor's later scrolling too
      await flush();
      await flush();
      expect(top()).toBe(before);
      // The user scrolls: the page is theirs again
      window.dispatchEvent(new WheelEvent("wheel"));
      scroller.scrollTop = 100;
      scroller.dispatchEvent(new Event("scroll"));
      expect(scroller.scrollTop).toBe(100);
    });

    it("keeps the + adding a row low on a long page from scrolling the page, and swallows the click that ends the press", async () => {
      await setup(PAGE);
      layOut(5000);
      scroller.scrollTop = 900;
      const before = top();
      jumpAfterWrite();
      const mark = document.querySelector<HTMLElement>(".swt-insert")!;
      pointInsert({ key: tableKey(), axis: "row", at: 4, beside: { after: 3 } });
      mark.classList.add("swt-visible");
      const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 });
      mark.dispatchEvent(down);
      expect(down.defaultPrevented).toBe(true);
      await flush();
      await controller.scan();
      expect(text).toBe(PAGE.replace("| Fig | 2 |\n", "| Fig | 2 |\n| | |\n"));
      expect(top()).toBe(before);
      // The press ends over whatever is there now (a link, say): it reaches nothing
      const link = document.createElement("a");
      link.dataset.ref = "Elsewhere";
      editor.append(link);
      const reached: string[] = [];
      for (const type of ["mouseup", "click"]) link.addEventListener(type, () => reached.push(type));
      link.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true, button: 0 }));
      link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, detail: 1 }));
      expect(reached).toEqual([]);
      expect(text).toBe(PAGE.replace("| Fig | 2 |\n", "| Fig | 2 |\n| | |\n"));
      // The next click is a click
      link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, detail: 1 }));
      expect(reached).toEqual(["click"]);
      // Another press right after the + is not swallowed
      pointInsert({ key: tableKey(), axis: "row", at: 1, beside: {} });
      mark.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
      link.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
      link.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true, button: 0 }));
      link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, detail: 1 }));
      expect(reached).toEqual(["click", "mouseup", "click"]);
    });

    it("leaves holding the header to the browser (position: sticky) for a table that fits its width (against the page) and for a wide one (against its box)", async () => {
      await setup(PAGE);
      layOut(5000);
      scroller.scrollTop = 1100;
      const widget = editor.querySelector<HTMLElement>(".sb-table-widget")!;
      const table = widget.querySelector("table")!;
      Object.defineProperty(widget, "clientWidth", { configurable: true, value: 800 });
      // A few frames: the sticky update runs in one, after other work queued for frames
      const settle = async () => {
        scroller.dispatchEvent(new Event("scroll"));
        for (let i = 0; i < 3; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
      };
      // Fits: the browser moves it (no transform), the script only marks it held
      Object.defineProperty(table, "offsetWidth", { configurable: true, value: 800 });
      Object.defineProperty(document.querySelector("thead")!, "getBoundingClientRect", {
        configurable: true,
        value: () => new DOMRect(0, SCROLLER_TOP + STICKY_GAP, 800, 30),
      });
      await settle();
      expect(widget.classList.contains("swt-sticky-native")).toBe(true);
      expect(document.querySelector<HTMLElement>("thead")!.style.transform).toBe("");
      expect(document.querySelector("thead")!.classList.contains("swt-stuck")).toBe(true);
      // Wider than its box (it scrolls sideways in it): sticky against its box, held as low as the page has it
      Object.defineProperty(table, "offsetWidth", { configurable: true, value: 1200 });
      Object.defineProperty(widget, "scrollWidth", { configurable: true, value: 1200 });
      await settle();
      expect(widget.classList.contains("swt-sticky-native")).toBe(false);
      expect(widget.classList.contains("swt-sticky-inside")).toBe(true);
      expect(document.querySelector<HTMLElement>("thead")!.style.transform).toBe("");
    });

    it("holds the header of a table scrolling in a box of its own no further than the box's bottom, as the page takes the box up past the view", async () => {
      await setup(PAGE);
      layOut(5000);
      const widget = editor.querySelector<HTMLElement>(".sb-table-widget")!;
      // A box 100 high its 300 high table scrolls in (a maximum height)
      Object.defineProperty(widget, "clientHeight", { configurable: true, value: 100 });
      Object.defineProperty(widget, "scrollHeight", { configurable: true, value: 300 });
      Object.defineProperty(widget, "clientWidth", { configurable: true, value: 800 });
      Object.defineProperty(document.querySelector("thead")!, "offsetHeight", { configurable: true, value: 30 });
      // The page scrolled 150 past the box's top: the box ends 50 above the view's top, the table 150 below it
      scroller.scrollTop = 1150;
      scroller.dispatchEvent(new Event("scroll"));
      for (let i = 0; i < 3; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
      // Held at the box's bottom (100 less the header's 30), not at the view's top (150 in): out of view with its box
      expect(widget.classList.contains("swt-sticky-inside")).toBe(true);
      expect(widget.style.getPropertyValue("--swt-box-top")).toBe("70px");
    });

    it("gives a table rendered anew after a write how its last rendering was held before it is laid out, not restyled whole after", async () => {
      await setup(PAGE, { "silverware.table.editor.enterKey": "save" });
      layOut(5000);
      const widget = editor.querySelector<HTMLElement>(".sb-table-widget")!;
      Object.defineProperty(widget, "clientHeight", { configurable: true, value: 100 });
      Object.defineProperty(widget, "scrollHeight", { configurable: true, value: 300 });
      Object.defineProperty(widget, "clientWidth", { configurable: true, value: 800 });
      Object.defineProperty(document.querySelector("thead")!, "offsetHeight", { configurable: true, value: 30 });
      scroller.scrollTop = 1150;
      scroller.dispatchEvent(new Event("scroll"));
      for (let i = 0; i < 3; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
      expect(widget.style.getPropertyValue("--swt-box-top")).toBe("70px");
      // The frames held back: what the new rendering has once enhanced, before the sticky update of a frame
      const queued: FrameRequestCallback[] = [];
      const frames = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => queued.push(callback));
      try {
        clickOn(cell(1, 1));
        editor.querySelector<HTMLInputElement>(".swt-cell-editor")!.value = "7";
        key(editor.querySelector(".swt-cell-editor")!, "Enter");
        await flush();
        await controller.scan();
        const anew = editor.querySelector<HTMLElement>(".sb-table-widget.swt-table")!;
        expect(anew).not.toBe(widget);
        expect(anew.classList.contains("swt-sticky-inside")).toBe(true);
        expect(anew.style.getPropertyValue("--swt-box-top")).toBe("70px");
      } finally {
        frames.mockRestore();
        for (const callback of queued) callback(performance.now());
      }
    });

    it("gives a table that fitted its width, rendered anew after a write, its variables but not its box clipped: it scrolls to the cell to edit next though now wider", async () => {
      await setup(PAGE, { "silverware.table.editor.enterKey": "save" });
      layOut(5000);
      scroller.scrollTop = 1100;
      const widget = editor.querySelector<HTMLElement>(".sb-table-widget")!;
      Object.defineProperty(widget, "clientWidth", { configurable: true, value: 800 });
      Object.defineProperty(widget.querySelector("table")!, "offsetWidth", { configurable: true, value: 800 });
      scroller.dispatchEvent(new Event("scroll"));
      for (let i = 0; i < 3; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
      expect(widget.classList.contains("swt-sticky-native")).toBe(true);
      const top = widget.style.getPropertyValue("--swt-sticky-top");
      expect(top).not.toBe("");
      const queued: FrameRequestCallback[] = [];
      const frames = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => queued.push(callback));
      try {
        clickOn(cell(1, 1));
        editor.querySelector<HTMLInputElement>(".swt-cell-editor")!.value = "7";
        key(editor.querySelector(".swt-cell-editor")!, "Enter");
        await flush();
        await controller.scan();
        const anew = editor.querySelector<HTMLElement>(".sb-table-widget.swt-table")!;
        expect(anew).not.toBe(widget);
        expect(anew.classList.contains("swt-sticky-native")).toBe(false);
        expect(anew.style.getPropertyValue("--swt-sticky-top")).toBe(top);
      } finally {
        frames.mockRestore();
        for (const callback of queued) callback(performance.now());
      }
    });

    it("gives a table rendered anew how SilverBullet's last rendering of it was held, never a table Silverware Table drew (the sheet's)", async () => {
      await setup(PAGE);
      layOut(5000);
      const widget = editor.querySelector<HTMLElement>(".sb-table-widget")!;
      Object.defineProperty(widget, "clientHeight", { configurable: true, value: 100 });
      Object.defineProperty(widget, "scrollHeight", { configurable: true, value: 300 });
      Object.defineProperty(widget, "clientWidth", { configurable: true, value: 800 });
      Object.defineProperty(document.querySelector("thead")!, "offsetHeight", { configurable: true, value: 30 });
      scroller.scrollTop = 1150;
      scroller.dispatchEvent(new Event("scroll"));
      const settle = async () => {
        for (let i = 0; i < 3; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
      };
      await settle();
      expect(widget.style.getPropertyValue("--swt-box-top")).toBe("70px");
      // Drawn elsewhere (the sheet): given nothing of SilverBullet's, and held its own way, which is not kept
      const elsewhere = document.createElement("div");
      document.body.append(elsewhere);
      renderPage(text, elsewhere, []);
      const drawn = elsewhere.querySelector<HTMLElement>(".sb-table-widget")!;
      drawn.classList.add("swt-drawn");
      Object.defineProperty(drawn, "clientWidth", { configurable: true, value: 800 });
      Object.defineProperty(drawn.querySelector("table")!, "offsetWidth", { configurable: true, value: 800 });
      const queued: FrameRequestCallback[] = [];
      let frames = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => queued.push(callback));
      await controller.scan();
      expect(drawn.classList.contains("swt-sticky-inside")).toBe(false);
      expect(drawn.style.getPropertyValue("--swt-box-top")).toBe("");
      frames.mockRestore();
      for (const callback of queued.splice(0)) callback(performance.now());
      await settle();
      expect(drawn.classList.contains("swt-sticky-native")).toBe(true);
      // The sheet gone, SilverBullet's table rendered anew: given its own last rendering's, not the drawn one's
      elsewhere.remove();
      frames = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => queued.push(callback));
      try {
        renderPage(text, editor, []);
        await controller.scan();
        const anew = editor.querySelector<HTMLElement>(".sb-table-widget.swt-table")!;
        expect(anew).not.toBe(widget);
        expect(anew.classList.contains("swt-sticky-inside")).toBe(true);
        expect(anew.style.getPropertyValue("--swt-box-top")).toBe("70px");
      } finally {
        frames.mockRestore();
        for (const callback of queued) callback(performance.now());
      }
    });

    it("holds a header at the view's top while the page scrolls (no room above it), the toolbar over its right end", async () => {
      await setup(PAGE);
      layOut(5000);
      // The table scrolled up past the top of the view: Sticky holds its header there
      scroller.scrollTop = 1100;
      const widget = editor.querySelector<HTMLElement>(".sb-table-widget")!;
      Object.defineProperty(widget, "clientWidth", { configurable: true, value: 800 });
      Object.defineProperty(widget.querySelector("table")!, "offsetWidth", { configurable: true, value: 800 });
      const bar = document.querySelector<HTMLElement>(".swt-bar")!;
      Object.defineProperty(bar, "offsetHeight", { configurable: true, value: 26 });
      const header = cell(0, 0).parentElement!;
      // (The user's decision, 2026-12-07: at the view's top, no empty band above it in the table's card)
      const held = SCROLLER_TOP;
      // Its own (a spy on the element would replace the prototype's mock for every element)
      Object.defineProperty(header, "getBoundingClientRect", {
        configurable: true,
        value: () => ({ top: held, bottom: held + 30, left: 0, right: 800, width: 800, height: 30, x: 0, y: held, toJSON: () => ({}) }) as DOMRect,
      });
      cell(1, 0).dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
      scroller.dispatchEvent(new Event("scroll"));
      await new Promise((resolve) => requestAnimationFrame(resolve));
      expect(document.querySelector("thead")!.classList.contains("swt-stuck")).toBe(true);
      expect(widget.style.getPropertyValue("--swt-sticky-top")).toBe("0px");
      const top = parseFloat(bar.style.top);
      expect(top).toBeGreaterThanOrEqual(held);
      expect(top + 26).toBeLessThanOrEqual(held + 30);
    });

    it("keeps the toolbar below the top bar on a page too short to scroll", async () => {
      await setup(PAGE);
      layOut(300);
      cell(1, 0).dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
      const bar = document.querySelector<HTMLElement>(".swt-bar.swt-visible")!;
      // No room above the header (just below the top bar): over the header instead
      expect(parseFloat(bar.style.top)).toBeGreaterThanOrEqual(SCROLLER_TOP);
    });

    // SilverBullet's scroll to its cursor as a cell's field takes the focus is Silverware Core's binding's (focuskept.ts)
    describe("on a touch screen, the focus and the on-screen keyboard (core/touch-keyboard.ts)", () => {
      // The window as an on-screen keyboard of `px` resizes it over http (Silverware Core's `keyboard.onRising` measures
      // the window, not the page's layout); put back after each test
      const innerHeight = Object.getOwnPropertyDescriptor(window, "innerHeight");
      const fullHeight = window.innerHeight;
      const keyboardUp = (px: number) => Object.defineProperty(window, "innerHeight", { configurable: true, value: fullHeight - px });
      afterEach(() => {
        if (innerHeight) Object.defineProperty(window, "innerHeight", innerHeight);
        else Reflect.deleteProperty(window, "innerHeight");
      });

      it("hands the focus back to the editor when a cell editor closes, but not on a touch screen (its keyboard would scroll the page to the editor's cursor)", async () => {
        await setup(PAGE, { "silverware.table.editor.enterKey": "save" });
        // Left unchanged with Enter: the table is not rendered anew
        const edit = (pointerType: string) => {
          cell(1, 1).dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType }));
          clickOn(cell(1, 1));
          const field = editor.querySelector<HTMLInputElement>(".swt-cell-editor")!;
          expect(document.activeElement).toBe(field);
          key(field, "Enter");
        };
        edit("mouse");
        await flush();
        expect(editor.querySelector(".swt-cell-editor")).toBeNull();
        expect(document.activeElement).toBe(editor);
        edit("touch");
        await flush();
        expect(editor.querySelector(".swt-cell-editor")).toBeNull();
        expect(document.activeElement).toBe(document.body);
        // The editor focused (SilverBullet focuses it when the page opens): a touch on the table takes its focus
        editor.focus();
        cell(2, 0).dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }));
        expect(document.activeElement).toBe(document.body);
        // A mouse press leaves it
        editor.focus();
        cell(2, 0).dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "mouse" }));
        expect(document.activeElement).toBe(editor);
        // Another plugin's field focused in a widget of the page (a database's, a grid's cell): a touch on the table takes
        // its focus too
        const widget = editor.appendChild(document.createElement("div"));
        widget.contentEditable = "false";
        const field = widget.appendChild(document.createElement("input"));
        field.focus();
        cell(2, 0).dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }));
        expect(document.activeElement).toBe(document.body);
        widget.remove();
        // A field outside the page's editor (SilverBullet's own, by its page's name): taken too
        const outside = document.body.appendChild(document.createElement("input"));
        outside.focus();
        cell(2, 0).dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }));
        expect(document.activeElement).toBe(document.body);
        outside.remove();
        // A field over the page (an overlay of Silverware Core's: a dialog's, a side panel's) keeps it
        const over = document.createElement("input");
        // (One a press beside leaves open, as a dialog over the page may)
        const overlay = overlays.open(over, { kind: "dialog", beside: "none" });
        over.focus();
        cell(2, 0).dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }));
        expect(document.activeElement).toBe(over);
        overlay.close();
      });

      it("scrolls the cell being edited back into view when an on-screen keyboard shrinks the view", async () => {
        await setup(PAGE, { "silverware.table.editor.enterKey": "save" });
        layOut(5000);
        // The last row at the bottom of the view
        scroller.scrollTop = 1000 + 3 * 30 + 30 - 500;
        clickOn(cell(3, 1));
        const field = editor.querySelector<HTMLElement>(".swt-cell-editor")!;
        expect(field.closest("td")!.getBoundingClientRect().bottom).toBe(SCROLLER_TOP + 500);
        // The keyboard shows (over http): the window resized, and SilverBullet shrinks its layout to what is above it
        keyboardUp(250);
        viewHeight = 250;
        window.dispatchEvent(new Event("resize"));
        expect(field.closest("td")!.getBoundingClientRect().bottom).toBe(SCROLLER_TOP + 250);
        expect(editor.querySelector(".swt-cell-editor")).toBe(field);
      });

      it("leaves the page where it is as the window resizes otherwise (a phone's address bar), and where the user scrolled it as the keyboard shows", async () => {
        await setup(PAGE, { "silverware.table.editor.enterKey": "save" });
        layOut(5000);
        scroller.scrollTop = 1000 + 3 * 30 + 30 - 500;
        clickOn(cell(3, 1));
        expect(editor.querySelector(".swt-cell-editor")).not.toBeNull();
        // An address bar showing: a shrink under a keyboard's
        keyboardUp(56);
        viewHeight = 444;
        window.dispatchEvent(new Event("resize"));
        expect(scroller.scrollTop).toBe(1000 + 3 * 30 + 30 - 500);
        // Gone again, the page then scrolled away by the user: the keyboard showing leaves it there
        keyboardUp(0);
        viewHeight = 500;
        window.dispatchEvent(new Event("resize"));
        scroller.scrollTop = 3000;
        keyboardUp(250);
        viewHeight = 250;
        window.dispatchEvent(new Event("resize"));
        expect(scroller.scrollTop).toBe(3000);
      });

      it("shows the cell Enter moved to above a keyboard that shows after the write, though the table written is kept in its place", async () => {
        await setup(PAGE);
        layOut(5000);
        // The last row at the bottom of the view
        scroller.scrollTop = 1000 + 3 * 30 + 30 - 500;
        clickOn(cell(2, 1));
        const field = editor.querySelector<HTMLInputElement>(".swt-cell-editor")!;
        field.value = "11";
        key(field, "Enter");
        await flush();
        await controller.scan();
        const td = editor.querySelector(".swt-cell-editor")!.closest("td")!;
        expect(td).toBe(cell(3, 1));
        // The keyboard shows for the new field, and the page scrolls to show it: the table written is not held against that
        keyboardUp(250);
        viewHeight = 250;
        window.dispatchEvent(new Event("resize"));
        scroller.dispatchEvent(new Event("scroll"));
        await flush();
        expect(td.getBoundingClientRect().bottom).toBeLessThanOrEqual(SCROLLER_TOP + 250);
      });

      it("scrolls the cell being edited above a keyboard that only shrinks the visual viewport", async () => {
        const visual = Object.assign(new EventTarget(), { offsetTop: 0, height: 768 });
        Object.defineProperty(window, "visualViewport", { configurable: true, value: visual });
        try {
          await setup(PAGE, { "silverware.table.editor.enterKey": "save" });
          layOut(5000);
          scroller.scrollTop = 1000 + 3 * 30 + 30 - 500;
          clickOn(cell(3, 1));
          const td = editor.querySelector(".swt-cell-editor")!.closest("td")!;
          // The layout keeps its size, the keyboard covers all but the top 300px of the window
          visual.height = 300;
          visual.dispatchEvent(new Event("resize"));
          expect(td.getBoundingClientRect().bottom).toBe(300);
        } finally {
          Reflect.deleteProperty(window, "visualViewport");
        }
      });
    });
  });
});

describe("Delete table", () => {
  useTablePage();

  const answer = (yes: boolean) => {
    const questions: string[] = [];
    api.confirm = (message: string) => {
      questions.push(message);
      return yes;
    };
    return questions;
  };

  it("asks, then deletes the table and the blank line after it in one edit", async () => {
    await setup("Intro\n\n| A |\n|---|\n| 1 |\n| 2 |\n\nAfter\n");
    const questions = answer(true);
    const before = edits;
    tableMenuItem(/^Delete table$/)!.click();
    await flush();
    await flush();
    expect(questions).toEqual(["Delete the table (2 rows) from the page? Ctrl+Z brings it back."]);
    expect(text).toBe("Intro\n\nAfter\n");
    expect(edits - before).toBe(1);
  });

  it("leaves the editor's cursor out of the table after it, also at the page's start", async () => {
    const selections: number[] = [];
    const extras = { setSelection: (from: number) => void selections.push(from) };
    const a = "| A |\n|---|\n| 1 |\n";
    const b = "| B |\n|---|\n| 2 |\n";
    await setup(`Intro\n\n${a}\n${b}`, {}, extras);
    answer(true);
    tableMenuItem(/^Delete table$/)!.click();
    await vi.waitFor(() => expect(text).toBe(`Intro\n\n${b}`));
    expect(selections.at(-1)!).toBeLessThan(text.indexOf("| B |"));
    // First on the page: one line break stays before the next table, the cursor on it
    await setup(`${a}\n${b}`, {}, extras);
    answer(true);
    tableMenuItem(/^Delete table$/)!.click();
    await vi.waitFor(() => expect(text).toBe(`\n${b}`));
    expect(selections.at(-1)!).toBe(0);
  });

  it("is the last item of the ⋯ menu, a danger one", async () => {
    await setup(PAGE);
    const item = tableMenuItem(/^Delete table$/)!;
    const items = Array.from(document.querySelectorAll(".swt-menu .swt-menu-item"));
    expect(items[items.length - 1]).toBe(item);
    expect(item.classList.contains("swt-danger")).toBe(true);
  });

  it("deletes the page's last table with the blank line before it, and nothing when the answer is no", async () => {
    await setup("Intro\n\n| A |\n|---|\n| 1 |\n");
    const asked = answer(false);
    tableMenuItem(/^Delete table$/)!.click();
    await vi.waitFor(() => expect(asked).toHaveLength(1));
    await flush();
    expect(text).toBe("Intro\n\n| A |\n|---|\n| 1 |\n");
    answer(true);
    tableMenuItem(/^Delete table$/)!.click();
    await flush();
    await flush();
    expect(text).toBe("Intro\n");
  });
});

describe("A table name two tables of the page have", () => {
  useTablePage();
  const TWICE = "| A |\n|---|\n| 1 |\n| <meta core.table core.name='prices'> |\n\n| B |\n|---|\n| 2 |\n| <meta core.table core.name='Prices'> |\n\n| C |\n|---|\n| 3 |\n| <meta core.table core.name='other'> |\n";
  const barName = (table: number) => {
    editor.querySelectorAll("table")[table]!.rows[1]!.cells[0]!.dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
    return document.querySelector<HTMLElement>(".swt-bar .swt-bar-name-table .swt-bar-name");
  };

  it("shows in red in the toolbar on each of them, whatever the setting, and is said once", async () => {
    await setup(TWICE, { "silverware.table.toolbarNames": "never" });
    expect(flashes.filter((f) => f.includes("2 tables on this page are named"))).toHaveLength(1);
    for (const table of [0, 1]) {
      const name = barName(table)!;
      expect(name.classList.contains("swt-attention")).toBe(true);
      expect(name.title).toContain("Another table on this page is named");
    }
    // A name of its own: not in the toolbar with the setting off
    expect(barName(2)).toBeNull();
    // The table's name field has no Remove name: an empty name does it
    toolbarName("table", 1);
    expect(document.querySelector(".swt-menu-name-clear")).toBeNull();
    // Rendered anew: not said again
    await controller.scan();
    expect(flashes.filter((f) => f.includes("are named"))).toHaveLength(1);
  });
});
