// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { drawnUntil } from "../../../shared/testing/drawn.ts";
import { allConditions, allFormats, clearCustomDefinitions } from "../conditions/index.ts";
import { defineFormats } from "../index.ts";
import { SAMPLE_DELAY_MS } from "./conditionsdialog.tsx";
import { cell, controller, cursorMoves, editor, flashes, flush, renderPage, setText, setup, tableMenuItem, text, useTablePage } from "../testing/page.ts";
import { asInLibraryPage } from "../../../shared/testing/librarypage.ts";

const here = dirname(fileURLToPath(import.meta.url));

const META = (rules: string, more = "") => `| <meta core.table conditions.-c-score.rules='${rules}'${more}> |\n`;
const TABLE = "| Name | Score |\n|---|---|\n| Pear | 10 |\n| Fig | 60 |\n| Kiwi | 90 |\n";

// A cell by its row in the markdown (a row pinned to the bottom is rendered apart from the body)
const at = (row: number, column: number) => (row === 0 ? cell(0, column) : document.querySelector<HTMLTableRowElement>(`tr[data-swt-row="${row}"]`)!.cells[column]!);
const formatted = (row: number, column = 1) => at(row, column).classList.contains("swt-cf");
const fill = (row: number, column = 1) => at(row, column).style.getPropertyValue("--swt-cf-fill");
const item = (label: string | RegExp) =>
  Array.from(document.querySelectorAll<HTMLElement>(".swt-menu-item")).find((b) => (typeof label === "string" ? b.textContent === label : label.test(b.textContent!)));
// An item pressed once what the menu shows is drawn (a submenu shown a moment after the item opening it is pressed)
const press = async (label: string | RegExp) => (await drawnUntil(() => item(label) ?? null)).click();
const openColumnMenu = (column: number) => {
  cell(1, column).dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
  document.querySelector(".swt-grip-column")!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }));
  window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, button: 0 }));
};
const dialog = () => document.querySelector<HTMLElement>(".swt-cf-dialog");
// The dialog's sample drawn anew after its delay: time moved on by the fake timers the test starts before its setup
const sampled = () => vi.advanceTimersByTimeAsync(SAMPLE_DELAY_MS);
// The first rule's editor opened by its line (drawn by Preact after the press)
const openRule = async () => {
  dialog()!.querySelector<HTMLElement>(".swt-cf-summary")!.click();
  await flush();
};
// The dialog put aside (its eye), and back
const peek = () => document.querySelector<HTMLElement>(".swt-dialog-peek")!.click();
const back = () => document.querySelector<HTMLElement>(".swt-dialog-peek-back")!.click();

describe("Conditional formatting", () => {
  useTablePage();
  afterEach(() => clearCustomDefinitions());

  it("formats the cells a column's rule picks, from the table's metadata", async () => {
    await setup(TABLE + META('[{"when":["greater",{"value":50}],"format":"redFill"}]'));
    await flush();
    expect([1, 2, 3].map((r) => formatted(r))).toEqual([false, true, true]);
    expect(cell(2, 1).classList.contains("swt-cf-fill")).toBe(true);
    expect(fill(2)).toBe("var(--swt-cf-red-fill)");
    expect(cell(2, 1).style.getPropertyValue("--swt-cf-color")).toBe("var(--swt-cf-red-text)");
    // The rule's column only
    expect(formatted(2, 0)).toBe(false);
  });

  it("leaves the header and pinned rows and columns alone; a scale over the rest", async () => {
    const pinned = "| Name | Score |\n|---|---|\n| Pear | 10 |\n| Fig | 60 |\n| Total | 1000 |\n";
    await setup(pinned + `| <meta core.table core.pin-bottom='1' conditions.rules='[{"format":"colorScale"}]'> |\n`);
    await flush();
    expect(cell(0, 1).classList.contains("swt-cf")).toBe(false);
    expect(formatted(3)).toBe(false);
    expect(formatted(3, 0)).toBe(false);
    // The total pinned is no part of the scale: 60 is its largest
    expect(fill(1)).toBe("var(--swt-cf-red-fill)");
    expect(fill(2)).toBe("var(--swt-cf-green-fill)");
    // The whole table's rule: the text column too (no number: not formatted)
    expect(formatted(1, 0)).toBe(false);
  });

  it("grades a whole table's rule over its cells as one range, as a spreadsheet's; column by column where it says so", async () => {
    const page = "| A | B |\n|---|---|\n| 1 | 100 |\n| 9 | 900 |\n";
    await setup(page + `| <meta core.table conditions.rules='[{"format":"colorScale"}]'> |\n`);
    await flush();
    // As one range: 9 is near the smallest of all
    expect(fill(2, 0)).toMatch(/color-mix/);
    expect(fill(2, 1)).toBe("var(--swt-cf-green-fill)");
    controller.stop();
    document.body.replaceChildren();
    await setup(page + `| <meta core.table conditions.rules='[{"format":"colorScale","perColumn":true}]'> |\n`);
    await flush();
    // Each column on its own: 9 is its column's largest
    expect(fill(2, 0)).toBe("var(--swt-cf-green-fill)");
    expect(fill(1, 1)).toBe("var(--swt-cf-red-fill)");
  });

  it("takes a whole table's condition over its cells as one range too, column by column where it says so: the top values", async () => {
    const page = "| A | B |\n|---|---|\n| 1 | 100 |\n| 9 | 900 |\n";
    await setup(page + `| <meta core.table conditions.rules='[{"when":["top",{"count":1}],"format":"bold"}]'> |\n`);
    await flush();
    expect([formatted(1, 0), formatted(2, 0), formatted(1, 1), formatted(2, 1)]).toEqual([false, false, false, true]);
    controller.stop();
    document.body.replaceChildren();
    await setup(page + `| <meta core.table conditions.rules='[{"when":["top",{"count":1}],"format":"bold","perColumn":true}]'> |\n`);
    await flush();
    expect([formatted(1, 0), formatted(2, 0), formatted(1, 1), formatted(2, 1)]).toEqual([false, true, false, true]);
  });

  it("shows its icon in the toolbar of a table with rules; Conditional formatting… in the ⋯ menu always", async () => {
    await setup(TABLE, { "silverware.table.metadata": true });
    await flush();
    expect(tableMenuItem(/^Conditional formatting…/)).toBeDefined();
    expect(document.querySelector('.swt-bar [aria-label="Conditional formatting"]')).toBeNull();
    controller.stop();
    document.body.replaceChildren();
    await setup(TABLE + META('[{"format":"dataBar"}]'), { "silverware.table.metadata": true });
    await flush();
    cell(1, 0).dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
    expect(document.querySelector('.swt-bar [aria-label="Conditional formatting"]')).not.toBeNull();
    // A data bar: the share of the largest
    expect(cell(1, 1).style.getPropertyValue("--swt-cf-bar")).toBe("11.1%");
  });

  it("adds a quick rule from a column's menu: the table as it is while it is edited, shown so as the dialog is put aside, written on Save", async () => {
    vi.useFakeTimers();
    await setup(TABLE, { "silverware.table.metadata": true });
    await flush();
    openColumnMenu(1);
    await press(/^Conditional formatting/);
    await press("Greater than…");
    expect(dialog()).not.toBeNull();
    // The new rule's value typed in its field: the table as it was (the dialog's sample shows it)
    const value = dialog()!.querySelector<HTMLInputElement>('input[aria-label="Value"]')!;
    value.value = "50";
    value.dispatchEvent(new Event("input", { bubbles: true }));
    await sampled();
    await flush();
    expect([1, 2, 3].map((r) => formatted(r))).toEqual([false, false, false]);
    // Put aside: the table shows the rule before it is saved; back in the dialog, still
    peek();
    await flush();
    expect([1, 2, 3].map((r) => formatted(r))).toEqual([false, true, true]);
    back();
    await flush();
    expect([1, 2, 3].map((r) => formatted(r))).toEqual([false, true, true]);
    expect(text).toBe(TABLE);
    Array.from(dialog()!.querySelectorAll<HTMLButtonElement>("button")).find((b) => b.textContent === "Save")!.click();
    await flush();
    await controller.scan();
    expect(text).toBe(TABLE + META('[{"when":["greater",{"value":50}],"format":"redFill"}]'));
    expect([1, 2, 3].map((r) => formatted(r))).toEqual([false, true, true]);
  });

  it("leaves the table as it was when the dialog is cancelled", async () => {
    vi.useFakeTimers();
    await setup(TABLE, { "silverware.table.metadata": true });
    await flush();
    openColumnMenu(1);
    await press(/^Conditional formatting/);
    await press("Color scale");
    await sampled();
    await flush();
    expect(formatted(1)).toBe(false);
    // Shown in the table by the eye, taken back with the dialog cancelled
    peek();
    await flush();
    expect(formatted(1)).toBe(true);
    back();
    Array.from(dialog()!.querySelectorAll<HTMLButtonElement>("button")).find((b) => b.textContent === "Cancel")!.click();
    await flush();
    expect(formatted(1)).toBe(false);
    expect(text).toBe(TABLE);
  });

  it("shows the rules in the table as they are at each look away: an edit back in the dialog stays out of it until the next", async () => {
    await setup(TABLE + META('[{"when":["greater",{"value":50}],"format":"redFill"}]'), { "silverware.table.metadata": true });
    await flush();
    at(2, 1).dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2 }));
    await press("Conditional formatting…");
    await openRule();
    const value = dialog()!.querySelector<HTMLInputElement>('input[aria-label="Value"]')!;
    const type = async (text: string) => {
      value.value = text;
      value.dispatchEvent(new Event("input", { bubbles: true }));
      await flush();
    };
    await type("70");
    expect([1, 2, 3].map((r) => formatted(r))).toEqual([false, true, true]);
    peek();
    await flush();
    expect([1, 2, 3].map((r) => formatted(r))).toEqual([false, false, true]);
    back();
    await type("5");
    expect([1, 2, 3].map((r) => formatted(r))).toEqual([false, false, true]);
    peek();
    await flush();
    expect([1, 2, 3].map((r) => formatted(r))).toEqual([true, true, true]);
  });

  it("opens the table's rules from the cell menu where it has some, a first rule for the cell's column where it has none", async () => {
    const rightClick = (target: Element) => target.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2 }));
    await setup(TABLE + META('[{"format":"dataBar"}]'), { "silverware.table.metadata": true });
    await flush();
    rightClick(at(2, 1));
    await press("Conditional formatting…");
    expect(dialog()!.querySelectorAll(".swt-cf-line")).toHaveLength(1);
    expect(dialog()!.querySelector(".swt-cf-editor")).toBeNull();
    Array.from(dialog()!.querySelectorAll<HTMLButtonElement>("button")).find((b) => b.textContent === "Cancel")!.click();
    controller.stop();
    document.body.replaceChildren();
    await setup(TABLE, { "silverware.table.metadata": true });
    await flush();
    rightClick(at(2, 1));
    await press("Conditional formatting…");
    expect(dialog()!.querySelectorAll(".swt-cf-line")).toHaveLength(1);
    expect(dialog()!.querySelector<HTMLSelectElement>('select[aria-label="Applies to"]')!.selectedOptions[0]!.textContent).toBe("Column Score");
  });

  it("previews the rule edited on the table's own cells, across their values, and says how many it formats; anew as it changes", async () => {
    vi.useFakeTimers();
    await setup(TABLE + META('[{"when":["greater",{"value":50}],"format":"redFill"}]'), { "silverware.table.metadata": true });
    await flush();
    at(2, 1).dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2 }));
    await press("Conditional formatting…");
    await openRule();
    const cells = () => Array.from(dialog()!.querySelectorAll<HTMLElement>(".swt-cf-preview-cell")).map((c) => [c.textContent, c.classList.contains("swt-cf-fill")]);
    const count = () => dialog()!.querySelector(".swt-cf-preview > .swt-cf-description")!.textContent;
    expect(cells()).toEqual([
      ["10", false],
      ["60", true],
      ["90", true],
    ]);
    expect(count()).toBe("Formats 2 of 3 cells");
    const value = dialog()!.querySelector<HTMLInputElement>('input[aria-label="Value"]')!;
    value.value = "70";
    value.dispatchEvent(new Event("input", { bubbles: true }));
    await sampled();
    expect(cells().map(([, on]) => on)).toEqual([false, false, true]);
    expect(count()).toBe("Formats 1 of 3 cells");
  });

  it("helps a formula condition as it is typed: the table's columns and the functions offered, a function's syntax, why it does not read", async () => {
    await setup(TABLE + META('[{"when":["formula",{"formula":""}],"format":"bold"}]'), { "silverware.table.metadata": true });
    await flush();
    at(2, 1).dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2 }));
    await press("Conditional formatting…");
    await openRule();
    const field = dialog()!.querySelector<HTMLInputElement>("input.swt-formulafield-text")!;
    // As a key types: its input, then its keyup (which must leave the list open)
    const type = (text: string) => {
      field.focus();
      field.value = text;
      field.setSelectionRange(text.length, text.length);
      field.dispatchEvent(new Event("input", { bubbles: true }));
      field.dispatchEvent(new KeyboardEvent("keyup", { key: text[text.length - 1] ?? "", bubbles: true }));
    };
    const offered = () => Array.from(dialog()!.querySelectorAll(".swt-formulafield-choice .swt-formulafield-choice-name")).map((c) => c.textContent);
    // (What the field shows drawn after what was typed: its component's)
    const shows = (names: string[]) => vi.waitFor(() => expect(offered()).toEqual(names), { timeout: 5_000 });
    type("[@S");
    await shows(["Score"]);
    // The caret moved by an arrow: the list closes; typing opens it again
    field.dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowLeft", bubbles: true }));
    await shows([]);
    type("[@S");
    await shows(["Score"]);
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    expect(field.value).toBe("[@score]");
    // The dialog stays open (Enter was the list's), the list closed
    expect(dialog()).not.toBeNull();
    await shows([]);
    type("[@Score] > AVE");
    await shows(["AVERAGE", "AVERAGEIFS"]);
    // Esc closes the list, not the dialog
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await shows([]);
    expect(dialog()).not.toBeNull();
    type("[@Score] > ROUND(");
    await vi.waitFor(() => expect(dialog()!.querySelector(".swt-formulafield-syntax b")?.textContent).toBe("number"), { timeout: 5_000 });
    expect(dialog()!.querySelector(".swt-formulafield .swt-formulafield-problem")!.textContent).not.toBe("");
    type("[@Score] > 50");
    await vi.waitFor(() => expect(dialog()!.querySelector(".swt-formulafield .swt-formulafield-problem")!.textContent).toBe(""), { timeout: 5_000 });
    peek();
    await flush();
    expect([1, 2, 3].map((r) => formatted(r))).toEqual([false, true, true]);
  });

  it("shows a formula condition's formula in its rule's line; offers the columns as the table has them now (renamed while the dialog was aside)", async () => {
    await setup(TABLE + META('[{"when":["formula",{"formula":"[@score] &gt; 50"}],"format":"bold"}]'), { "silverware.table.metadata": true });
    await flush();
    at(2, 1).dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2 }));
    await press("Conditional formatting…");
    expect(dialog()!.querySelector(".swt-cf-when")!.textContent).toBe("Formula: [@score] > 50");
    await openRule();
    // The table's header renamed meanwhile (the dialog put aside): what is offered is its column now
    setText(text.replace("| Name | Score |", "| Name | Points |"));
    renderPage(text, editor, cursorMoves);
    await controller.scan();
    const field = dialog()!.querySelector<HTMLInputElement>("input.swt-formulafield-text")!;
    field.focus();
    field.value = "[@p";
    field.setSelectionRange(3, 3);
    field.dispatchEvent(new Event("input", { bubbles: true }));
    await vi.waitFor(() => expect(Array.from(dialog()!.querySelectorAll(".swt-formulafield-choice .swt-formulafield-choice-name")).map((c) => c.textContent)).toEqual(["Points"]), { timeout: 5_000 });
  });

  it("clears a column's rules from its menu", async () => {
    await setup(TABLE + META('[{"format":"dataBar"}]'), { "silverware.table.metadata": true });
    await flush();
    openColumnMenu(1);
    await press(/^Conditional formatting/);
    await press(/^Clear rules of this column/);
    await flush();
    await controller.scan();
    expect(text).toBe(TABLE);
  });

  it("formats by custom formats, and says once what failed", async () => {
    defineFormats(({ palette }: { palette: { red: string } }) => [
      { name: "urgent", label: "Urgent", look: (c: { text: string }) => (/urgent/i.test(c.text) ? { color: palette.red, bold: true } : undefined) },
      { name: "broken", label: "Broken", look: () => 42 },
    ]);
    const page = "| Task |\n|---|\n| URGENT fix |\n| later |\n";
    await setup(page + `| <meta core.table conditions.rules='[{"format":"urgent"},{"format":"broken"}]'> |\n`);
    await flush();
    expect(formatted(1, 0)).toBe(true);
    expect(cell(1, 0).style.getPropertyValue("--swt-cf-weight")).toBe("bold");
    expect(formatted(2, 0)).toBe(false);
    expect(flashes.filter((f) => f.includes("broken"))).toHaveLength(1);
  });

  it("documents every built-in condition and format on the library page", () => {
    const page = readFileSync(join(here, "../../silverware-table.md"), "utf8");
    for (const c of allConditions()) expect(page, c.name).toContain(`| ${c.label} | ${asInLibraryPage(c.description ?? "")} |`);
    for (const f of allFormats()) expect(page, f.name).toContain(`| ${f.label} |`);
  });
});
