// @vitest-environment jsdom
// The Choices dialog's state (written against the dialog drawn by hand, step R1d1): the values edited in their fields,
// moved, added and removed, the focus with them, the way picked, why Save is refused, and what Save and Cancel write
import { describe, expect, it } from "vitest";
import { drawnUntil } from "../../../shared/testing/drawn.ts";
import { cell, cellMenuItem, controller, flush, key, setup, text, useTablePage } from "../testing/page.ts";

const LIST = `| <meta core.table columntypes.choice.status='["open","in progress","done"]'> |`;
const PAGE = ["| Task | Status #choice-status |", "|---|---|", "| A | done |", "| B | open |", "| C | later |", LIST, ""].join("\n");

describe("The Choices dialog", () => {
  useTablePage();
  const dialog = () => document.querySelector<HTMLElement>(".swt-choices-dialog");
  const values = () => Array.from(dialog()!.querySelectorAll<HTMLInputElement>(".swt-choices-values .swt-choices-value"));
  const texts = () => values().map((field) => field.value);
  const button = (label: string) => Array.from(dialog()!.querySelectorAll<HTMLButtonElement>("button")).find((b) => b.textContent === label)!;
  const removes = () => Array.from(dialog()!.querySelectorAll<HTMLButtonElement>(".swt-choices-values button[title^='Remove']"));
  const note = () => dialog()!.querySelector(".swt-choices-foot .swt-dialog-note")!;
  const way = (label: RegExp) => Array.from(dialog()!.querySelectorAll<HTMLLabelElement>(".swt-choices-way")).find((l) => label.test(l.textContent!))!.querySelector("input")!;
  const typeInto = (field: HTMLInputElement, value: string) => {
    field.value = value;
    field.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const open = async (page = PAGE) => {
    await setup(page, { "silverware.table.metadata": true });
    cellMenuItem(cell(0, 1), /^Edit the column's choices$/)!.click();
    return drawnUntil(() => dialog() && values().length > 0 && dialog());
  };
  const saved = async () => {
    button("Save").click();
    await flush();
    await controller.scan();
  };

  it("opens on the column's list, its first value focused; a value renamed is renamed in the cells on Save", async () => {
    await open();
    expect(texts()).toEqual(["open", "in progress", "done"]);
    expect(document.activeElement).toBe(values()[0]);
    expect(dialog()!.querySelector<HTMLInputElement>(".swt-choices-name")!.value).toBe("status");
    typeInto(values()[2]!, "finished");
    await saved();
    expect(dialog()).toBeNull();
    expect(text).toContain(`columntypes.choice.status='["open","in progress","finished"]'`);
    expect(text).toMatch(/\| A +\| finished +\|/);
    expect(text).toMatch(/\| C +\| later +\|/);
  });

  it("Enter in a value adds an empty one after it, focused; a value removed gives the focus to the next; what is typed stays", async () => {
    await open();
    typeInto(values()[0]!, "new");
    key(values()[0]!, "Enter");
    await drawnUntil(() => expect(texts()).toEqual(["new", "", "in progress", "done"]));
    await drawnUntil(() => expect(document.activeElement).toBe(values()[1]));
    typeInto(values()[1]!, "waiting");
    removes()[2]!.click();
    await drawnUntil(() => expect(texts()).toEqual(["new", "waiting", "done"]));
    await drawnUntil(() => expect(document.activeElement).toBe(values()[2]));
    button("Add value").click();
    await drawnUntil(() => expect(texts()).toEqual(["new", "waiting", "done", ""]));
    await drawnUntil(() => expect(document.activeElement).toBe(values()[3]));
    await saved();
    expect(text).toContain(`columntypes.choice.status='["new","waiting","done"]'`);
  });

  it("Alt+↓ and Alt+↑ move a value, the focus staying in its field; Save writes the order", async () => {
    await open();
    const first = values()[0]!;
    first.focus();
    key(first, "ArrowDown", { altKey: true });
    await drawnUntil(() => expect(texts()).toEqual(["in progress", "open", "done"]));
    expect(values()[1]).toBe(first);
    expect(document.activeElement).toBe(first);
    key(first, "ArrowDown", { altKey: true });
    await drawnUntil(() => expect(texts()).toEqual(["in progress", "done", "open"]));
    // (Past the end: nothing moves)
    key(first, "ArrowDown", { altKey: true });
    await flush();
    expect(texts()).toEqual(["in progress", "done", "open"]);
    key(values()[0]!, "ArrowUp", { altKey: true });
    await flush();
    expect(texts()).toEqual(["in progress", "done", "open"]);
    await saved();
    expect(text).toContain(`columntypes.choice.status='["in progress","done","open"]'`);
  });

  it("Take values from the column adds those the list has not", async () => {
    await open();
    button("Take values from the column").click();
    await drawnUntil(() => expect(texts()).toEqual(["open", "in progress", "done", "later"]));
  });

  it("refuses a value twice and a name that is no list's, saying why, the dialog and what was typed kept", async () => {
    await open();
    typeInto(values()[1]!, "Open");
    button("Save").click();
    await drawnUntil(() => expect(note().textContent).toBe(`"Open" is in the list twice.`));
    expect(note().classList.contains("swt-choices-problem")).toBe(true);
    expect(dialog()).not.toBeNull();
    expect(texts()).toEqual(["open", "Open", "done"]);
    typeInto(values()[1]!, "in progress");
    const name = dialog()!.querySelector<HTMLInputElement>(".swt-choices-name")!;
    typeInto(name, "Bad name");
    await drawnUntil(() => expect(dialog()!.querySelector(".swt-choices-tag")!.textContent).toBe("#choice-bad name"));
    button("Save").click();
    await drawnUntil(() => expect(note().textContent).toMatch(/^A list's name is lower case letters/));
    typeInto(name, "phase");
    await saved();
    expect(text).toContain("| Task | Status #choice-phase |");
    expect(text).toContain(`columntypes.choice.phase='["open","in progress","done"]'`);
    expect(text).not.toContain("columntypes.choice.status");
  });

  it("the column's values picked: the name and the list hidden, the note cleared; Save writes #choice", async () => {
    await open();
    typeInto(values()[1]!, "open");
    button("Save").click();
    await drawnUntil(() => expect(note().textContent).not.toBe(""));
    way(/^Column's values$/).click();
    await drawnUntil(() => expect(dialog()!.querySelector<HTMLElement>(".swt-choices-list")!.hidden).toBe(true));
    expect(dialog()!.querySelector<HTMLElement>(".swt-choices-name-row")!.hidden).toBe(true);
    expect(note().textContent).toBe("");
    await saved();
    expect(text).toContain("| Task | Status #choice |");
  });

  it("Cancel writes nothing", async () => {
    await open();
    typeInto(values()[0]!, "changed");
    button("Cancel").click();
    await flush();
    expect(dialog()).toBeNull();
    expect(text).toBe(PAGE);
  });
});
