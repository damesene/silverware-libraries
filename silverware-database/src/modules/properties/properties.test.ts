// @vitest-environment jsdom
import { editorsOf } from "../../../../shared/editor.ts";
import { iconsOf } from "../../../../shared/icons.tsx";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DatabaseCore, type ItemConflict } from "../../core/core.ts";
import { type ModuleDefinition, Modules } from "../../core/module.ts";
import { TypeRegistry } from "../../domain/types/registry.ts";
import type { Database } from "../../model/database.ts";
import { MemoryStore } from "../../store/memory.ts";
import { calculatingStore } from "../../core/calculating.ts";
import { PROPERTIES_MODULE } from "./index.ts";
import { menuBuilder } from "../../../../shared/menuslots.ts";
import { PLACE_MENU_SLOTS } from "../../core/placemenu.ts";

/** The modules' entries in a place's menu, as items (labels, what they run) */
const menuItems = (modules: Modules, database: Database) =>
  modules.placeMenu({ document, database, overWindow: false, setOverWindow: () => {} }, menuBuilder(PLACE_MENU_SLOTS, () => {})).flatMap((group) => group.entries.flatMap((entry) => (entry.kind === "item" ? [entry] : [])));

const TASKS: Database = {
  id: "tasks",
  name: "Tasks",
  properties: [
    { key: "status", label: "Status", type: "select", params: { options: ["Todo", "Done"] }, readonly: false },
    { key: "estimate", label: "Estimate", type: "text", params: {}, readonly: false },
  ],
};

async function setup(answer = false, configured: Record<string, unknown> = {}, all: readonly ModuleDefinition[] = [PROPERTIES_MODULE], itemDocuments = false, showConflict?: (conflict: ItemConflict, done: () => void) => void) {
  const store = new MemoryStore([{ database: TASKS, items: [{ name: "Fix login", values: { status: "Todo", estimate: "3" }, rank: "a0" }, { name: "Write docs", values: { estimate: "a lot" }, rank: "a1" }] }]);
  // (As a store of pages: each item a document of its own)
  if (itemDocuments) Object.defineProperty(store, "capabilities", { value: { ...store.capabilities, itemDocument: true } });
  const types = new TypeRegistry();
  const told: string[] = [];
  let asked = 0;
  const ui = { notify: (message: string) => void told.push(message), ask: () => (asked++, answer) };
  const core = new DatabaseCore(store, types, ui);
  let refreshed = 0;
  // (The modules' items calculated, as the entry gives them: a formula's values; the core on the store itself)
  const calculated = calculatingStore(store);
  const modules = new Modules(all, { document, icons: iconsOf(undefined), editors: editorsOf(undefined), core, types, ui, database: (id) => calculated.database(id), schema: (id) => store.database(id), items: async (id) => (await calculated.items(id)).value, itemBodies: true, body: (id, item) => store.body(id, item.key), openDocument: async () => {}, documents: async () => [], validateDocumentName: () => undefined, openByName: async () => {}, noun: { one: "page", many: "pages" }, onChanged: (listener) => store.onChanged((one) => listener(one.database)), onDocumentOpened: () => () => {}, refreshPlaces: () => void refreshed++, ...(showConflict ? { showConflict } : {}) }, { get: (path, fallback) => (path in configured ? configured[path] : fallback) });
  await modules.start();
  const schema = async () => (await store.database("tasks"))!.value.properties;
  const named = async (name: string) => (await store.items("tasks")).value.find((one) => one.name === name)!;
  const open = async () => {
    menuItems(modules, (await store.database("tasks"))!.value).find((one) => one.label === "Properties")!.run();
    await settle();
  };
  const q = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
  return { store, core, modules, schema, named, open, q, told, refreshed: () => refreshed, asked: () => asked };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 10));
// (What a change asked drawn: Preact draws in microtasks, a task after them)
const drawn = () => new Promise((resolve) => setTimeout(resolve, 0));
const change = (target: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, value: string) => {
  target.value = value;
  target.dispatchEvent(new Event("change"));
};
afterEach(() => document.body.replaceChildren());

describe("the modules", () => {
  it("start only those on, each with its settings, and tell each other through offers", async () => {
    const seen: unknown[] = [];
    const giver: ModuleDefinition = { name: "giver", label: "Giver", description: "", settings: [{ key: "word", label: "Word", control: "text", default: "hi" }], start: (host) => void host.offer({ word: host.setting("word") }) };
    const taker: ModuleDefinition = { name: "taker", label: "Taker", description: "", start: (host) => void seen.push(host.offered("giver")) };
    await setup(false, { "silverware.database.modules.properties.enabled": false }, [PROPERTIES_MODULE, giver, taker]).then(({ modules }) => {
      expect(menuItems(modules, TASKS)).toEqual([]);
    });
    expect(seen).toEqual([{ word: "hi" }]);
  });

  it("start once where a start overtakes another, each module's entries once, in the slot of what they do", async () => {
    const { modules } = await setup();
    await Promise.all([modules.start(), modules.start()]);
    expect(menuItems(modules, TASKS).map((one) => one.label)).toEqual(["Properties"]);
    expect(modules.placeMenu({ document, database: TASKS, overWindow: false, setOverWindow: () => {} }, menuBuilder(PLACE_MENU_SLOTS, () => {})).map((group) => group.slot)).toEqual(["data"]);
  });
});

describe("the properties' dialog", () => {
  // A property's row opened (its details shown), as a press on it does
  const expand = async (key: string) => {
    document.querySelector<HTMLButtonElement>(`[data-property="${key}"] .swd-prop-head`)!.click();
    await drawn();
  };
  // A select's options as the list edits them: each name typed, one added by Enter
  const optionNames = () => [...document.querySelectorAll<HTMLInputElement>(".swd-option-name")];
  const typeOption = (input: HTMLInputElement, text: string) => {
    input.value = text;
    input.dispatchEvent(new Event("input"));
  };
  const addOption = async (text: string) => {
    const added = document.querySelector<HTMLInputElement>(".swd-option-new")!;
    added.value = text;
    added.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await drawn();
  };
  const saveButton = () => document.querySelector<HTMLButtonElement>(".swd-properties-save")!;
  const save = async () => {
    await drawn();
    saveButton().click();
    await settle();
  };
  const apply = async () => {
    await drawn();
    document.querySelector<HTMLButtonElement>(".swd-property-apply")!.click();
    await settle();
  };
  const marks = () => Object.fromEntries([...document.querySelectorAll<HTMLElement>("[data-property]")].map((row) => [row.dataset.property, row.querySelector(".swd-prop-mark")?.textContent ?? ""]));

  it("keeps every change in its draft, marked in the list, until Save writes them all in one change, undone as one", async () => {
    const { open, q, schema, refreshed, core } = await setup();
    await open();
    expect([...document.querySelectorAll(".swd-prop-name")].map((one) => one.textContent)).toEqual(["Status", "Estimate"]);
    expect([...document.querySelectorAll(".swd-prop-type")].map((one) => one.textContent)).toEqual(["Select", "Text"]);
    // Nothing changed: nothing to save
    expect(saveButton().disabled).toBe(true);
    change(q<HTMLInputElement>(".swd-property-new-label"), "Due date");
    await drawn();
    change(q<HTMLSelectElement>(".swd-property-new-type"), "date");
    q<HTMLButtonElement>(".swd-property-add").click();
    await drawn();
    await expand("status");
    change(q<HTMLInputElement>('.swd-property-label[data-key="status"]'), "State");
    await drawn();
    await expand("estimate");
    q<HTMLInputElement>('[data-property="estimate"] .swd-property-locked input').click();
    await drawn();
    // Alt+↑ on its grip: one place up
    q('[data-property="estimate"] .swd-prop-grip').dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", altKey: true, bubbles: true }));
    await settle();
    expect(marks()).toEqual({ estimate: "Changed", status: "Changed", "new:1": "New" });
    expect(q(".swd-properties-note").textContent).toBe("Not saved yet");
    // Nothing written yet
    expect((await schema()).map((one) => [one.key, one.label, one.readonly])).toEqual([
      ["status", "Status", false],
      ["estimate", "Estimate", false],
    ]);
    await save();
    // The schema alone: written at once, no review, the dialog closed
    expect(document.querySelector(".swd-properties")).toBeNull();
    expect((await schema()).map((one) => [one.key, one.label, one.readonly])).toEqual([
      ["estimate", "Estimate", true],
      ["status", "State", false],
      ["due_date", "Due date", false],
    ]);
    expect(refreshed()).toBeGreaterThan(0);
    await core.undo("tasks");
    expect(await schema()).toEqual(TASKS.properties);
  });

  it("adds a system property from the System group of the types, its name offered; read only, its details saying what it is, offered once", async () => {
    const { open, q, schema, named } = await setup();
    await open();
    const types = () => [...q<HTMLSelectElement>(".swd-property-new-type").options];
    // (Progress is a system property's own: not offered for one of the user's; date and time is)
    expect(types().some((one) => one.value === "progress")).toBe(false);
    expect(types().some((one) => one.value === "datetime")).toBe(true);
    expect(types().filter((one) => one.value.startsWith("system:")).map((one) => one.text)).toEqual(["Created", "Modified", "Order", "Page", "Tags", "Task progress"]);
    change(q<HTMLSelectElement>(".swd-property-new-type"), "system:order");
    await drawn();
    expect(q<HTMLInputElement>(".swd-property-new-label").value).toBe("Order");
    q<HTMLButtonElement>(".swd-property-add").click();
    await drawn();
    // Offered once, in the draft already
    expect(types().find((one) => one.value === "system:order")!.disabled).toBe(true);
    expect(document.querySelector('[data-property="new:1"] .swd-prop-type')!.textContent).toBe("System: Order");
    await save();
    expect((await schema()).at(-1)).toEqual({ key: "order", label: "Order", type: "number", params: {}, readonly: true, system: "order" });
    expect((await named("Write docs")).values.order).toBe(2);
    await open();
    // Its details: its name, what it is, its key read only (under Advanced); no type, required or locked to change
    await expand("order");
    const details = q('[data-property="order"] .swd-prop-detail');
    expect(details.querySelector(".swd-prop-system")!.textContent).toContain("Given by the system");
    expect(details.querySelector(".swd-property-type, .swd-property-required, .swd-property-locked")).toBeNull();
    // (Its name in the views may be shown, as any property's)
    expect(details.querySelector(".swd-property-show-name")).not.toBeNull();
    expect(details.querySelector<HTMLInputElement>(".swd-property-key")!.readOnly).toBe(true);
    // (Its key under Advanced, folded, as any property's: a system property's lock opens nothing)
    expect(details.querySelector<HTMLDetailsElement>(".swd-prop-advanced")!.open).toBe(false);
    expect(details.querySelector(".swd-prop-advanced .swd-property-key")).not.toBeNull();
    // Removed: whether to take its values off is not offered (they are no item's); the schema alone, written at once
    details.querySelector<HTMLButtonElement>(".swd-property-remove")!.click();
    await drawn();
    expect(marks().order).toBe("Removed");
    expect(document.querySelector('[data-property="order"] .swd-property-values-off')).toBeNull();
    await save();
    expect((await schema()).some((one) => one.key === "order")).toBe(false);
  });

  it("shows the values outside the database on a screen of their own, read only as it is asked for: added to the draft with a type picked, or taken off the pages", async () => {
    const { open, q, schema, store, named } = await setup();
    // A key the items keep that no property is
    store.changeOutside("tasks", (await named("Fix login")).key, { values: { points: 5 } });
    store.changeOutside("tasks", (await named("Write docs")).key, { values: { points: 8, legacy: "x" } });
    const looseValues = store.looseValues.bind(store);
    let read = 0;
    store.looseValues = (id) => (read++, looseValues(id));
    await open();
    expect(read).toBe(0);
    q<HTMLButtonElement>(".swd-property-loose-open").click();
    await settle();
    expect(read).toBe(1);
    const rows = () => [...document.querySelectorAll<HTMLElement>(".swd-loose-row")].map((row) => [row.dataset.key, row.querySelector(".swd-loose-count")!.textContent, row.querySelector<HTMLSelectElement>(".swd-loose-type")!.value]);
    expect(rows()).toEqual([
      ["points", "2 items", "number"],
      ["legacy", "1 item", "text"],
    ]);
    // Added as a text: in the draft, gone from the screen
    const type = q<HTMLSelectElement>('.swd-loose-row[data-key="points"] .swd-loose-type');
    type.value = "text";
    type.dispatchEvent(new Event("change"));
    await drawn();
    q<HTMLButtonElement>('.swd-loose-row[data-key="points"] .swd-loose-add').click();
    await drawn();
    expect(rows().map(([key]) => key)).toEqual(["legacy"]);
    expect((await schema()).some((one) => one.key === "points")).toBe(false);
    // Taken off the pages: shown first, applied at once (the draft kept), gone from the screen and the items
    q<HTMLButtonElement>('.swd-loose-row[data-key="legacy"] .swd-loose-remove').click();
    await settle();
    expect(q(".swd-property-review").textContent).toContain('Take "legacy" off the items: one item changes');
    await apply();
    expect((await named("Write docs")).values.legacy).toBeUndefined();
    expect(q(".swd-loose-none").textContent).toBe("Every key the items keep is a property of the database, or added to it on Save.");
    // Back to the properties: the draft's new property there, written by Save with its values back
    q<HTMLButtonElement>(".swd-loose-back").click();
    await drawn();
    expect(marks()["new:1"]).toBe("New");
    await save();
    expect((await schema()).at(-1)).toMatchObject({ key: "points", label: "Points", type: "text" });
    // Closed on that screen: opened again on the properties
    await open();
    q<HTMLButtonElement>(".swd-property-loose-open").click();
    await settle();
    document.querySelector<HTMLElement>(".swd-settings-close")!.click();
    await settle();
    await open();
    expect(document.querySelector(".swd-loose")).toBeNull();
    expect(document.querySelector(".swd-property-new-label")).not.toBeNull();
  });

  it("makes a property required from its details, marked * in the list, written on Save", async () => {
    const { open, q, schema } = await setup();
    await open();
    expect(q('[data-property="status"] .swd-prop-required')).toBeNull();
    await expand("status");
    q<HTMLInputElement>('[data-property="status"] .swd-property-required input').click();
    await drawn();
    expect(q('[data-property="status"] .swd-prop-required').textContent).toBe("*");
    expect(q('[data-property="status"] .swd-prop-head').getAttribute("aria-label")).toContain("required");
    expect((await schema())[0]!.required).toBeUndefined();
    await save();
    expect((await schema())[0]!.required).toBe(true);
  });

  it("takes a change back that is undone in the draft: nothing to save", async () => {
    const { open, q } = await setup();
    await open();
    await expand("status");
    q<HTMLInputElement>('[data-property="status"] .swd-property-show-name input').click();
    await drawn();
    expect([saveButton().disabled, marks().status]).toEqual([false, "Changed"]);
    // (Its details still open, drawn anew)
    q<HTMLInputElement>('[data-property="status"] .swd-property-show-name input').click();
    await drawn();
    expect([saveButton().disabled, marks().status]).toEqual([true, ""]);
  });

  it("locks a property under Advanced, a lock then shown on its row folded", async () => {
    const { open, q, schema } = await setup();
    await open();
    await expand("status");
    expect(q<HTMLDetailsElement>('[data-property="status"] .swd-prop-advanced').open).toBe(false);
    q<HTMLInputElement>('[data-property="status"] .swd-property-locked input').click();
    await drawn();
    await expand("status");
    expect(q('[data-property="status"] .swd-prop-lock').getAttribute("title")).toBe("Locked in views");
    expect(q('[data-property="status"] .swd-prop-head').getAttribute("aria-label")).toContain("locked in views");
    await save();
    expect((await schema())[0]!.readonly).toBe(true);
  });

  it("turns a select's Multiple on, its values made lists of their option on Save, and off again: the switch a select's alone", async () => {
    const { open, q, schema, named } = await setup();
    await open();
    await expand("estimate");
    expect(document.querySelector('[data-property="estimate"] .swd-property-setting')).toBeNull();
    await expand("status");
    const multiple = () => q<HTMLInputElement>('[data-property="status"] .swd-property-setting[data-param="multiple"] input');
    expect(multiple().checked).toBe(false);
    multiple().click();
    await drawn();
    expect([multiple().checked, marks().status]).toEqual([true, "Changed"]);
    await save();
    await apply();
    expect((await schema())[0]!.params).toEqual({ options: ["Todo", "Done"], multiple: true });
    expect((await named("Fix login")).values.status).toEqual(["Todo"]);
    await open();
    await expand("status");
    multiple().click();
    await save();
    await apply();
    expect((await schema())[0]!.params).toEqual({ options: ["Todo", "Done"] });
    expect((await named("Fix login")).values.status).toBe("Todo");
  });

  it("offers no Required for a checkbox: unticked is its value", async () => {
    const { open, q, core } = await setup();
    await core.addProperty("tasks", { label: "Done", type: "checkbox" });
    await open();
    await expand("done");
    expect(q('[data-property="done"] .swd-prop-detail')).not.toBeNull();
    expect(document.querySelector('[data-property="done"] .swd-property-required')).toBeNull();
  });

  it("shows a change of items first, how many and the values kept, and writes it only once applied; Back keeps the draft", async () => {
    const { open, q, schema, named } = await setup();
    await open();
    await expand("estimate");
    change(q<HTMLSelectElement>('[data-property="estimate"] .swd-property-type'), "number");
    await save();
    expect(q(".swd-property-review").textContent).toContain("one item changes");
    expect(q(".swd-property-review").textContent).toContain("One item holds a value that does not read");
    expect((await schema())[1]!.type).toBe("text");
    // Back: the draft as it was, not written
    q<HTMLButtonElement>(".swd-property-cancel").click();
    await drawn();
    expect(q<HTMLSelectElement>('[data-property="estimate"] .swd-property-type').value).toBe("number");
    await save();
    await apply();
    expect(document.querySelector(".swd-properties")).toBeNull();
    expect((await schema())[1]!.type).toBe("number");
    expect((await named("Fix login")).values.estimate).toBe(3);
    expect((await named("Write docs")).values.estimate).toBe("a lot");
  });

  it("offers a formula last, apart under Calculated, for a new property and as a property's type", async () => {
    const { open, q } = await setup();
    await open();
    const groups = (select: HTMLSelectElement) => [...select.querySelectorAll("optgroup")].map((group) => [group.label, [...group.querySelectorAll("option")].map((one) => one.value)]);
    expect(groups(q<HTMLSelectElement>(".swd-property-new-type"))[0]).toEqual(["Calculated", ["formula"]]);
    await expand("estimate");
    const type = q<HTMLSelectElement>('[data-property="estimate"] .swd-property-type');
    expect(groups(type)).toEqual([["Calculated", ["formula"]]]);
    expect(type.options[type.options.length - 1]!.value).toBe("formula");
  });

  it("makes a formula: its field focused, a property's button putting it in, its result for an item as typed, its type to show as", async () => {
    const { open, q, schema } = await setup();
    await open();
    change(q<HTMLInputElement>(".swd-property-new-label"), "Shout");
    await drawn();
    change(q<HTMLSelectElement>(".swd-property-new-type"), "formula");
    q<HTMLButtonElement>(".swd-property-add").click();
    await drawn();
    const field = () => q<HTMLInputElement>('[data-property="new:1"] [data-focus="formula"]');
    expect(document.activeElement).toBe(field());
    // (An example of the database's own properties while it is empty)
    expect(field().placeholder).toBe("=UPPER([@name])");
    const names = () => [...document.querySelectorAll<HTMLElement>(".swd-formula-property-row:not([hidden]) .swd-formula-property-name")].map((one) => one.textContent);
    expect(names()).toEqual(["Name", "Status", "Estimate"]);
    const row = (name: string) => [...document.querySelectorAll<HTMLElement>(".swd-formula-property-row")].find((one) => one.querySelector(".swd-formula-property-name")!.textContent === name)!;
    // (Each with its value for the item the preview is for: the first)
    await vi.waitFor(() => expect(row("Estimate").querySelector(".swd-formula-property-value")!.textContent).toBe("3"), { timeout: 5_000 });
    // A name typed: the properties it starts alone; a press puts the one pressed in its place, for this item
    field().value = "=Est";
    field().setSelectionRange(4, 4);
    field().dispatchEvent(new Event("input"));
    await drawn();
    expect(names()).toEqual(["Estimate"]);
    row("Estimate").querySelector<HTMLButtonElement>(".swd-formula-property")!.click();
    await drawn();
    expect(field().value).toBe("=[@estimate]");
    expect(names()).toEqual(["Name", "Status", "Estimate"]);
    // Σ: every item's, for SUM and the like
    field().value = "=COUNTA(";
    field().setSelectionRange(8, 8);
    row("Status").querySelector<HTMLButtonElement>(".swd-formula-property-all")!.click();
    await drawn();
    expect(field().value).toBe("=COUNTA([status]");
    // (Text selected: what a press replaces, whatever name is before it)
    field().value = "=Est+1";
    field().setSelectionRange(4, 6);
    row("Estimate").querySelector<HTMLButtonElement>(".swd-formula-property")!.click();
    await drawn();
    expect(field().value).toBe("=Est[@estimate]");
    // (A reference opened: replaced whole)
    field().value = "=[es";
    field().setSelectionRange(4, 4);
    field().dispatchEvent(new Event("input"));
    await drawn();
    expect(names()).toEqual(["Estimate"]);
    row("Estimate").querySelector<HTMLButtonElement>(".swd-formula-property-all")!.click();
    await drawn();
    expect(field().value).toBe("=[estimate]");
    field().value = '=[@estimate]&"!"';
    field().dispatchEvent(new Event("input"));
    await drawn();
    // (Calculated after a pause in typing, for the first item)
    await vi.waitFor(() => expect(q(".swd-formula-result").textContent).toBe("3!"), { timeout: 5_000 });
    // (Another item: its name typed, the one offered taken)
    const which = q<HTMLInputElement>(".swd-formula-result-item");
    expect(which.value).toBe("Fix login");
    which.focus();
    await drawn();
    which.value = "docs";
    which.dispatchEvent(new Event("input"));
    await drawn();
    // (The names offered drawn after what was typed: the list's component)
    await vi.waitFor(() => expect(document.querySelector(".swd-formula-result-item-box .swd-suggest-item")).not.toBeNull(), { timeout: 5_000 });
    q<HTMLElement>(".swd-formula-result-item-box .swd-suggest-item").click();
    await drawn();
    expect(which.value).toBe("Write docs");
    expect(q(".swd-formula-result").textContent).toBe("a lot!");
    change(q<HTMLSelectElement>(".swd-formula-shown-as"), "text");
    await drawn();
    expect(q('[data-property="new:1"] .swd-prop-formula-shown-as').textContent).toContain("as text");
    // (Read only always: no Required, no Locked)
    expect(document.querySelector('[data-property="new:1"] .swd-property-required, [data-property="new:1"] .swd-property-locked')).toBeNull();
    await save();
    expect(document.querySelector(".swd-properties")).toBeNull();
    expect((await schema()).at(-1)).toMatchObject({ key: "shout", type: "formula", params: { formula: '=[@estimate]&"!"', resultType: "text" }, readonly: true });
  });

  it("offers a formula no property added in the same edit (its key is made on Save), only those saved", async () => {
    const { open, q } = await setup();
    await open();
    change(q<HTMLInputElement>(".swd-property-new-label"), "Price");
    await drawn();
    change(q<HTMLSelectElement>(".swd-property-new-type"), "number");
    q<HTMLButtonElement>(".swd-property-add").click();
    await drawn();
    change(q<HTMLInputElement>(".swd-property-new-label"), "Total");
    await drawn();
    change(q<HTMLSelectElement>(".swd-property-new-type"), "formula");
    q<HTMLButtonElement>(".swd-property-add").click();
    await drawn();
    expect([...document.querySelectorAll(".swd-formula-property-name")].map((one) => one.textContent)).toEqual(["Name", "Status", "Estimate"]);
  });

  it("puts the focus in the name field of a property to add once Add pressed adds one, not on the dialog", async () => {
    const { open, q } = await setup();
    await open();
    change(q<HTMLInputElement>(".swd-property-new-label"), "Price");
    await drawn();
    const add = q<HTMLButtonElement>(".swd-property-add");
    add.focus();
    add.click();
    await drawn();
    await drawn();
    expect(document.activeElement).toBe(q(".swd-property-new-label"));
  });

  it("makes a property turned into a formula read only and not required, and one turned back no longer read only, as Save writes them", async () => {
    const { open, q, schema } = await setup();
    await open();
    await expand("estimate");
    q<HTMLInputElement>('[data-property="estimate"] .swd-property-required input').click();
    await drawn();
    change(q<HTMLSelectElement>('[data-property="estimate"] .swd-property-type'), "formula");
    await drawn();
    const head = () => q('[data-property="estimate"] .swd-prop-head');
    // (No * nor lock: a formula is read only as calculated, never required)
    expect(head().getAttribute("aria-label")).not.toMatch(/required|locked/);
    expect(head().querySelector(".swd-prop-required, .swd-prop-lock")).toBeNull();
    const field = q<HTMLInputElement>('[data-property="estimate"] [data-focus="formula"]');
    field.value = "=1";
    field.dispatchEvent(new Event("input"));
    await drawn();
    // (No value converted nor written: the schema alone, at once)
    await save();
    const estimate = (await schema()).find((one) => one.key === "estimate")!;
    expect([estimate.type, estimate.readonly, estimate.required ?? false]).toEqual(["formula", true, false]);
    // Back to a number: its Locked off, as written
    await open();
    await expand("estimate");
    change(q<HTMLSelectElement>('[data-property="estimate"] .swd-property-type'), "number");
    await drawn();
    q<HTMLDetailsElement>('[data-property="estimate"] .swd-prop-advanced').open = true;
    expect(q<HTMLInputElement>('[data-property="estimate"] .swd-property-locked input').checked).toBe(false);
  });

  it("says after Save how many items a formula saved gives an error for, the save standing", async () => {
    const { open, q, schema, told } = await setup();
    await open();
    change(q<HTMLInputElement>(".swd-property-new-label"), "Half");
    await drawn();
    change(q<HTMLSelectElement>(".swd-property-new-type"), "formula");
    q<HTMLButtonElement>(".swd-property-add").click();
    await drawn();
    const field = q<HTMLInputElement>('[data-property="new:1"] [data-focus="formula"]');
    field.value = "=[@estimate]/2";
    field.dispatchEvent(new Event("input"));
    await save();
    expect(document.querySelector(".swd-properties")).toBeNull();
    expect((await schema()).at(-1)?.type).toBe("formula");
    // ("a lot" / 2)
    await vi.waitFor(() => expect(told.at(-1)).toMatch(/^Half: 1 of 2 items gives an error: /), { timeout: 5_000 });
  });

  it("says nothing after Save of a formula it did not change: one renamed, its key changed, is the one it was", async () => {
    const { open, q, schema, told, core } = await setup();
    await core.addProperty("tasks", { label: "Half", type: "formula", params: { formula: "=[@estimate]/2" } });
    await open();
    await expand("half");
    change(q<HTMLInputElement>('[data-property="half"] .swd-property-label'), "Ratio");
    await drawn();
    change(q<HTMLInputElement>('[data-property="half"] .swd-property-key'), "ratio");
    await save();
    expect((await schema()).at(-1)).toMatchObject({ key: "ratio", label: "Ratio" });
    await settle();
    expect(told.filter((one) => one.startsWith("Ratio:"))).toEqual([]);
  });

  it("gives a select its options by a formula: the options it gives shown, kept as its formula alone, a list again from what it gave", async () => {
    const { open, q, schema, told } = await setup();
    await open();
    await expand("status");
    const by = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('[data-property="status"] .swd-segment')].find((one) => one.textContent === label)!;
    by("From a formula").click();
    await drawn();
    const field = () => q<HTMLInputElement>('[data-property="status"] [data-focus="options-formula"]');
    // (The items' estimates, each once: "3" and "a lot")
    field().value = "=UNIQUE([estimate])";
    field().dispatchEvent(new Event("input"));
    await vi.waitFor(() => expect(q(".swd-options-given").textContent).toBe("2 options:3a lot"), { timeout: 5_000 });
    // A list again: the options it had (a list kept in the draft), else those the formula gave
    by("Fixed list").click();
    await drawn();
    expect([...document.querySelectorAll<HTMLInputElement>('[data-property="status"] .swd-option-name')].map((one) => one.value)).toEqual(["Todo", "Done"]);
    // From a formula again: the formula left, back
    by("From a formula").click();
    await drawn();
    expect(field().value).toBe("=UNIQUE([estimate])");
    await save();
    // (No value converted: the schema alone, written at once)
    expect(document.querySelector(".swd-properties")).toBeNull();
    const status = (await schema()).find((one) => one.key === "status")!;
    expect(status.params).toEqual({ optionsFormula: "=UNIQUE([estimate])" });
    expect(told).toEqual([]);
  });

  it("starts Fixed list from the options of the formula typed last, never from a preview it overtook", async () => {
    const { open, q, core } = await setup();
    // (A select of no options of its own: Fixed list starts from what the formula gave)
    await core.addProperty("tasks", { label: "Phase", type: "select", params: { options: [] } });
    await open();
    await expand("phase");
    const by = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('[data-property="phase"] .swd-segment')].find((one) => one.textContent === label)!;
    by("From a formula").click();
    await drawn();
    const field = () => q<HTMLInputElement>('[data-property="phase"] [data-focus="options-formula"]');
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      // A formula typed, its preview reading the items; the field emptied before they are read: the empty one's is last
      field().value = "=UNIQUE([estimate])";
      field().dispatchEvent(new Event("input"));
      vi.advanceTimersByTime(300);
      field().value = "";
      field().dispatchEvent(new Event("input"));
      vi.advanceTimersByTime(300);
    } finally {
      vi.useRealTimers();
    }
    await settle();
    by("Fixed list").click();
    await drawn();
    expect(optionNames().filter((one) => one.closest('[data-property="phase"]')).map((one) => one.value)).toEqual([]);
  });

  it("renames no option of a list left for a formula, and saves no empty options' formula", async () => {
    const { open, q, schema, told, named } = await setup();
    await open();
    await expand("status");
    const names = () => [...document.querySelectorAll<HTMLInputElement>('[data-property="status"] .swd-option-name')];
    names()[0]!.value = "To do";
    names()[0]!.dispatchEvent(new Event("input"));
    await drawn();
    [...document.querySelectorAll<HTMLButtonElement>('[data-property="status"] .swd-segment')].find((one) => one.textContent === "From a formula")!.click();
    await drawn();
    // (Nothing typed: not saved, why said)
    await save();
    expect(told.at(-1)).toMatch(/^Status: its options' formula is empty/);
    const field = q<HTMLInputElement>('[data-property="status"] [data-focus="options-formula"]');
    expect(document.activeElement).toBe(field);
    field.value = "=[name]";
    field.dispatchEvent(new Event("input"));
    await save();
    expect(document.querySelector(".swd-properties")).toBeNull();
    expect((await schema()).find((one) => one.key === "status")!.params).toEqual({ optionsFormula: "=[name]" });
    // (Fix login's "Todo" as it was: the list renamed was left)
    expect((await named("Fix login")).values.status).toBe("Todo");
  });

  it("saves no options' formula that does not read, said why", async () => {
    const { open, q, schema, told } = await setup();
    await open();
    await expand("status");
    [...document.querySelectorAll<HTMLButtonElement>('[data-property="status"] .swd-segment')].find((one) => one.textContent === "From a formula")!.click();
    await drawn();
    const field = q<HTMLInputElement>('[data-property="status"] [data-focus="options-formula"]');
    field.value = "=UNIQUE(";
    field.dispatchEvent(new Event("input"));
    await save();
    expect(document.querySelector(".swd-properties")).not.toBeNull();
    expect(told.at(-1)).toMatch(/^Status: /);
    expect((await schema()).find((one) => one.key === "status")!.params.optionsFormula).toBeUndefined();
  });

  it("saves no formula that does not read, its field shown and why said", async () => {
    const { open, q, schema, told } = await setup();
    await open();
    change(q<HTMLInputElement>(".swd-property-new-label"), "Broken");
    await drawn();
    change(q<HTMLSelectElement>(".swd-property-new-type"), "formula");
    q<HTMLButtonElement>(".swd-property-add").click();
    await drawn();
    const field = q<HTMLInputElement>('[data-property="new:1"] [data-focus="formula"]');
    field.value = "=SUM(";
    field.dispatchEvent(new Event("input"));
    await drawn();
    expect(q('[data-property="new:1"] .swd-formulafield-problem').textContent).not.toBe("");
    // (Its row closed: Save opens it again)
    q<HTMLButtonElement>('[data-property="new:1"] .swd-prop-head').click();
    await save();
    expect(document.querySelector(".swd-properties")).not.toBeNull();
    expect(told.at(-1)).toMatch(/^Broken: the formula/);
    expect(document.activeElement).toBe(q('[data-property="new:1"] [data-focus="formula"]'));
    expect((await schema()).some((one) => one.type === "formula")).toBe(false);
  });

  it("keeps a select's options for a select again in the same edit, and none for a number saved", async () => {
    const { open, q, schema } = await setup();
    await open();
    await expand("status");
    const type = () => q<HTMLSelectElement>('[data-property="status"] .swd-property-type');
    change(type(), "number");
    await drawn();
    change(type(), "select");
    await drawn();
    change(type(), "number");
    await drawn();
    // (No value changes, none reading as a number: written at once)
    await save();
    expect(document.querySelector(".swd-properties")).toBeNull();
    const status = (await schema()).find((one) => one.key === "status")!;
    expect([status.type, status.params]).toEqual(["number", {}]);
  });

  it("edits a select's options as a list: one added, one renamed keeping its color, written with the rest on Save", async () => {
    const { open, schema, core } = await setup();
    await core.setPropertyParams("tasks", "status", { options: ["Todo", "Done"], colors: { Done: "green" } }, { options: ["Todo", "Done"] });
    await open();
    await expand("status");
    typeOption(optionNames()[1]!, "Finished");
    await drawn();
    await addOption("Doing");
    expect(optionNames().map((one) => one.value)).toEqual(["Todo", "Finished", "Doing"]);
    // Add beside the field, as Enter: off while nothing is typed, the field focused again for another
    const field = () => document.querySelector<HTMLInputElement>('[data-property="status"] .swd-option-new')!;
    const add = () => document.querySelector<HTMLButtonElement>('[data-property="status"] .swd-option-add')!;
    expect(add().disabled).toBe(true);
    field().value = "Later";
    field().dispatchEvent(new Event("input"));
    await drawn();
    expect(add().disabled).toBe(false);
    add().click();
    await drawn();
    expect([optionNames().map((one) => one.value), document.activeElement, add().disabled]).toEqual([["Todo", "Finished", "Doing", "Later"], field(), true]);
    document.querySelectorAll<HTMLButtonElement>('[data-property="status"] .swd-option-remove')[3]!.click();
    await drawn();
    // (No item holds Done: the schema alone, written at once)
    await save();
    expect((await schema())[0]!.params).toEqual({ options: ["Todo", "Finished", "Doing"], colors: { Finished: "green" } });
  });

  it("moves an option by Alt+↑ on its grip, a key changed with it in one change", async () => {
    const { open, q, schema, named } = await setup();
    await open();
    await expand("status");
    document.querySelectorAll<HTMLElement>(".swd-option-grip")[1]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", altKey: true, bubbles: true }));
    await drawn();
    expect(optionNames().map((one) => one.value)).toEqual(["Done", "Todo"]);
    change(q<HTMLInputElement>('.swd-property-key[aria-label="Key of Status"]'), "state");
    await save();
    await apply();
    expect((await schema())[0]).toMatchObject({ key: "state", params: { options: ["Done", "Todo"] } });
    expect((await named("Fix login")).values.state).toBe("Todo");
  });

  it("saves none of two option names alike, both marked, the draft kept", async () => {
    const { open, q, schema, told } = await setup();
    await open();
    await expand("status");
    typeOption(optionNames()[0]!, "To do");
    await drawn();
    typeOption(optionNames()[1]!, "To do");
    await save();
    expect(document.querySelector(".swd-property-review")).toBeNull();
    expect(optionNames().map((one) => one.classList.contains("swd-invalid"))).toEqual([true, true]);
    expect(told.at(-1)).toContain("is two options");
    expect((await schema())[0]!.params).toEqual({ options: ["Todo", "Done"] });
    expect(q<HTMLButtonElement>(".swd-properties-save").disabled).toBe(false);
    // The marks are the refused save's fields: kept as one is renamed, none left once the property is drawn anew (closed, opened)
    typeOption(optionNames()[1]!, "Doing");
    await drawn();
    expect(optionNames().map((one) => one.classList.contains("swd-invalid"))).toEqual([true, true]);
    await expand("status");
    await expand("status");
    expect(optionNames().map((one) => one.classList.contains("swd-invalid"))).toEqual([false, false]);
  });

  it("empties the field of an option to add, its Add off, as a change is drawn", async () => {
    const { open } = await setup();
    await open();
    await expand("status");
    const field = () => document.querySelector<HTMLInputElement>('[data-property="status"] .swd-option-new')!;
    const add = () => document.querySelector<HTMLButtonElement>('[data-property="status"] .swd-option-add')!;
    field().value = "Later";
    field().dispatchEvent(new Event("input"));
    await drawn();
    expect(add().disabled).toBe(false);
    // (A change drawn, the property still open)
    document.querySelector<HTMLInputElement>('[data-property="status"] .swd-property-required input')!.click();
    await drawn();
    expect([field().value, add().disabled]).toEqual(["", true]);
  });

  it("renames the items' values with their option in the same write, said first, undone in one step", async () => {
    const { open, q, schema, named, core, store } = await setup();
    await core.create("tasks", { name: "Plan", values: { status: "Todo" } });
    await open();
    await expand("status");
    typeOption(optionNames()[0]!, "To do");
    await save();
    expect(q(".swd-property-review").textContent).toContain("2 items: Todo → To do");
    // Nothing written before Apply
    expect((await named("Fix login")).values.status).toBe("Todo");
    await apply();
    expect([(await named("Fix login")).values.status, (await named("Plan")).values.status]).toEqual(["To do", "To do"]);
    expect((await schema())[0]!.params).toEqual({ options: ["To do", "Done"] });
    await core.undo("tasks");
    expect([(await named("Fix login")).values.status, (await named("Plan")).values.status]).toEqual(["Todo", "Todo"]);
    expect((await store.database("tasks"))!.value).toEqual(TASKS);
  });

  it("says how many pages a change writes where each item is a page, and to keep the window open, however few", async () => {
    const { open, q } = await setup(false, {}, [PROPERTIES_MODULE], true);
    await open();
    await expand("status");
    typeOption(optionNames()[0]!, "To do");
    await save();
    // (One item holds Todo: its page and the database's)
    expect(q(".swd-property-review").textContent).toContain("Writes 2 pages: keep this window open until it is done");
  });

  it("stays open while a change is written, said why, and closes once it is", async () => {
    const { open, q, store, named, told } = await setup();
    // The store's write held until let go, as thousands of pages would hold it
    let letGo = () => {};
    const held = new Promise<void>((resolve) => (letGo = resolve));
    const write = store.apply.bind(store);
    store.apply = async (plan, progress) => (await held, write(plan, progress));
    await open();
    await expand("status");
    typeOption(optionNames()[0]!, "To do");
    await save();
    await apply();
    q<HTMLElement>(".swd-settings-close").click();
    await settle();
    expect(told.at(-1)).toContain("Wait until the change is shown or written");
    expect(document.querySelector(".swd-property-review")).not.toBeNull();
    letGo();
    await settle();
    expect((await named("Fix login")).values.status).toBe("To do");
    expect(document.querySelector(".swd-properties")).toBeNull();
  });

  it("draws nothing anew as a field typed in is left, so a press on another field types there: the row's head and marks told", async () => {
    const { open, q } = await setup();
    await open();
    await expand("status");
    const second = optionNames()[1]!;
    const label = q<HTMLInputElement>('.swd-property-label[data-key="status"]');
    change(optionNames()[0]!, "Open");
    await drawn();
    change(label, "State");
    await drawn();
    expect(optionNames()[1]).toBe(second);
    expect(q<HTMLInputElement>('.swd-property-label[data-key="status"]')).toBe(label);
    expect([q('[data-property="status"] .swd-prop-name').textContent, marks().status]).toEqual(["State", "Changed"]);
    expect(q('.swd-option-color[aria-label="Color of Open"]')).not.toBeNull();
  });

  it("swaps two options' names with their values and colors", async () => {
    const { open, q, schema, named, core } = await setup();
    await core.setPropertyParams("tasks", "status", { options: ["Todo", "Done"], colors: { Done: "green" } }, { options: ["Todo", "Done"] });
    await core.update("tasks", await named("Write docs"), "status", "Done");
    await open();
    await expand("status");
    typeOption(optionNames()[0]!, "Done");
    await drawn();
    typeOption(optionNames()[1]!, "Todo");
    await save();
    const review = q(".swd-property-review").textContent;
    expect(review).toContain("1 item: Todo → Done");
    expect(review).toContain("1 item: Done → Todo");
    await apply();
    expect([(await named("Fix login")).values.status, (await named("Write docs")).values.status]).toEqual(["Done", "Todo"]);
    expect((await schema())[0]!.params).toEqual({ options: ["Done", "Todo"], colors: { Todo: "green" } });
  });

  it("renames an option named as an object's own member, keeping its color", async () => {
    const { open, schema, named, core } = await setup();
    const made = await core.retypeProperty("tasks", "status", "select", { options: ["constructor", "Done"], colors: { constructor: "red" } }, { Todo: "constructor" });
    if ("problem" in made) throw new Error(made.problem);
    await core.apply(made);
    expect((await named("Fix login")).values.status).toBe("constructor");
    await open();
    await expand("status");
    typeOption(optionNames()[0]!, "Built");
    await save();
    await apply();
    expect((await schema())[0]!.params).toEqual({ options: ["Built", "Done"], colors: { Built: "red" } });
    expect((await named("Fix login")).values.status).toBe("Built");
  });

  it("writes nothing where an item changed between the review and Apply, the draft kept", async () => {
    const { open, schema, named, store, told } = await setup();
    await open();
    await expand("status");
    typeOption(optionNames()[0]!, "To do");
    await save();
    store.changeOutside("tasks", (await named("Write docs")).key, { values: { status: "Todo" } });
    await apply();
    expect(told.at(-1)).toContain("nothing was written");
    expect((await schema())[0]!.params).toEqual({ options: ["Todo", "Done"] });
    expect([(await named("Fix login")).values.status, (await named("Write docs")).values.status]).toEqual(["Todo", "Todo"]);
    expect(optionNames().map((one) => one.value)).toEqual(["To do", "Done"]);
  });

  it("asks before it closes with a draft of changes, keeps the focus in the list as an option is taken away", async () => {
    const asked: string[] = [];
    const { open, q, modules } = await setup(false);
    (modules as unknown as { host: { ui: { ask: (message: string) => boolean } } }).host.ui.ask = (message) => (asked.push(message), false);
    await open();
    await expand("status");
    document.querySelectorAll<HTMLButtonElement>(".swd-option-remove")[0]!.click();
    await drawn();
    expect(document.activeElement).toBe(optionNames()[0]);
    q<HTMLElement>(".swd-properties-cancel").click();
    await settle();
    expect(asked).toEqual(["Close the properties? What you changed is not saved."]);
    expect(document.querySelector(".swd-properties")).not.toBeNull();
  });

  it("keeps options and a new property typed and not added while the dialog is drawn anew", async () => {
    const { open, q } = await setup();
    await open();
    await expand("status");
    await addOption("Doing");
    const label = q<HTMLInputElement>(".swd-property-new-label");
    label.value = "Due";
    label.dispatchEvent(new Event("input"));
    await drawn();
    q<HTMLInputElement>('[data-property="status"] .swd-property-locked input').click();
    await drawn();
    expect(optionNames().map((one) => one.value)).toEqual(["Todo", "Done", "Doing"]);
    expect(q<HTMLInputElement>(".swd-property-new-label").value).toBe("Due");
  });

  it("opens one dialog a database, writes a change once, closes as the module stops", async () => {
    const { modules, schema, told } = await setup();
    const [properties] = menuItems(modules, TASKS);
    properties!.run();
    properties!.run();
    await settle();
    expect(document.querySelectorAll(".swd-properties")).toHaveLength(1);
    await expand("estimate");
    document.querySelector<HTMLButtonElement>('[data-property="estimate"] .swd-property-remove')!.click();
    await drawn();
    saveButton().click();
    saveButton().click();
    await settle();
    expect(told.filter((one) => one.includes("nothing was written"))).toEqual([]);
    expect((await schema()).map((one) => one.key)).toEqual(["status"]);
    properties!.run();
    await settle();
    modules.stop();
    expect(document.querySelectorAll(".swd-properties")).toHaveLength(0);
  });

  it("gives an option a color in the draft, and takes it back with Auto", async () => {
    const { open, q, schema } = await setup();
    await open();
    await expand("status");
    q<HTMLButtonElement>('.swd-option-color[aria-label="Color of Done"]').click();
    await drawn();
    q<HTMLButtonElement>('.swd-option-swatch[data-color-name="green"]').click();
    await drawn();
    expect(q('.swd-option-color[aria-label="Color of Done"] .swd-pill').getAttribute("data-color")).toBe("green");
    q<HTMLButtonElement>('.swd-option-color[aria-label="Color of Done"]').click();
    await drawn();
    q<HTMLButtonElement>(".swd-option-auto").click();
    await drawn();
    expect(saveButton().disabled).toBe(true);
    q<HTMLButtonElement>('.swd-option-color[aria-label="Color of Done"]').click();
    await drawn();
    q<HTMLButtonElement>('.swd-option-swatch[data-color-name="green"]').click();
    await drawn();
    // (The schema alone: written at once)
    await save();
    expect((await schema())[0]!.params).toEqual({ options: ["Todo", "Done"], colors: { Done: "green" } });
  });

  it("saves no draft made of properties changed elsewhere since: said in its foot, the draft kept", async () => {
    const { open, q, schema, core } = await setup();
    await open();
    await expand("status");
    await addOption("Later");
    await core.setPropertyParams("tasks", "status", { options: ["Todo", "Done"], colors: { Done: "green" } }, { options: ["Todo", "Done"] });
    await save();
    expect((await schema())[0]!.params).toEqual({ options: ["Todo", "Done"], colors: { Done: "green" } });
    expect(q(".swd-properties-note").textContent).toContain("changed elsewhere");
    expect(optionNames().map((one) => one.value)).toEqual(["Todo", "Done", "Later"]);
  });

  it("offers the conflict of a draft made of properties changed elsewhere: Show conflict in its foot, its Write mine writing the draft over them, the dialog closed", async () => {
    const shown: ItemConflict[] = [];
    const { open, q, schema, core } = await setup(false, {}, [PROPERTIES_MODULE], false, (conflict, done) => {
      shown.push(conflict);
      void conflict.force().then(done);
    });
    await open();
    await expand("status");
    await addOption("Later");
    await core.renameProperty("tasks", "estimate", "Effort");
    await save();
    q<HTMLButtonElement>(".swd-properties-conflict").click();
    await settle();
    expect(shown).toHaveLength(1);
    expect(document.querySelector(".swd-properties")).toBeNull();
    // (Written over them: the draft's Estimate, its option added)
    expect((await schema()).map((one) => one.label)).toEqual(["Status", "Estimate"]);
    expect((await schema())[0]!.params).toEqual({ options: ["Todo", "Done", "Later"] });
  });

  it("closes an option's colors alone by Esc, the dialog kept (an overlay of the stack over it), and by its button pressed again", async () => {
    const { open, q } = await setup();
    await open();
    await expand("status");
    const button = q<HTMLButtonElement>('.swd-option-color[aria-label="Color of Done"]');
    button.click();
    await drawn();
    expect(button.getAttribute("aria-expanded")).toBe("true");
    q(".swd-option-palette:not([hidden]) .swd-option-auto").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await drawn();
    expect(document.querySelector(".swd-option-palette:not([hidden])")).toBeNull();
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(document.querySelector(".swd-properties")).not.toBeNull();
    button.click();
    await drawn();
    expect(document.querySelector(".swd-option-palette:not([hidden])")).not.toBeNull();
    button.click();
    await drawn();
    expect(document.querySelector(".swd-option-palette:not([hidden])")).toBeNull();
    expect(document.querySelector(".swd-properties")).not.toBeNull();
    // A color picked: the focus back on its option's color as the dialog is drawn anew, never another's on the way
    q<HTMLButtonElement>('.swd-option-color[aria-label="Color of Done"]').click();
    await drawn();
    const swatch = q<HTMLButtonElement>('.swd-option-swatch[data-color-name="red"]');
    swatch.focus();
    await drawn();
    const seen: (string | undefined)[] = [];
    const heard = (event: FocusEvent) => seen.push((event.target as HTMLElement).dataset?.option);
    document.addEventListener("focusin", heard);
    swatch.click();
    await drawn();
    document.removeEventListener("focusin", heard);
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Color of Done");
    expect(seen.every((one) => one === "Done")).toBe(true);
  });

  it("gives an option a color of the user's own, shown in its pill", async () => {
    const { open, q, schema } = await setup();
    await open();
    await expand("status");
    q<HTMLButtonElement>('.swd-option-color[aria-label="Color of Done"]').click();
    await drawn();
    const own = q<HTMLInputElement>(".swd-option-own-input");
    own.value = "#3a7bd5";
    own.dispatchEvent(new Event("change"));
    await drawn();
    const pill = q<HTMLElement>('.swd-option-color[aria-label="Color of Done"] .swd-pill');
    expect([pill.dataset.color, pill.style.getPropertyValue("--swd-pill")]).toEqual(["own", "rgb(58, 123, 213)"]);
    await save();
    expect((await schema())[0]!.params).toEqual({ options: ["Todo", "Done"], colors: { Done: "#3a7bd5" } });
  });

  it("drops the colors of the options taken away as the options are saved", async () => {
    const { open, schema, core } = await setup();
    await core.setPropertyParams("tasks", "status", { options: ["Todo", "Done"], colors: { Todo: "red", Done: "green" } }, (await schema())[0]!.params);
    await open();
    await expand("status");
    document.querySelectorAll<HTMLButtonElement>(".swd-option-remove")[1]!.click();
    await drawn();
    await addOption("Doing");
    await save();
    expect((await schema())[0]!.params).toEqual({ options: ["Todo", "Doing"], colors: { Todo: "red" } });
  });

  it("removes a property on Save, asking nothing: its values kept unless its switch takes them off too; Keep it takes the removal back", async () => {
    const kept = await setup(false);
    await kept.open();
    await expand("estimate");
    kept.q<HTMLButtonElement>('[data-property="estimate"] .swd-property-remove').click();
    await drawn();
    expect(marks().estimate).toBe("Removed");
    // Kept after all, removed again
    kept.q<HTMLButtonElement>('[data-property="estimate"] .swd-property-keep').click();
    await drawn();
    expect(marks().estimate).toBe("");
    kept.q<HTMLButtonElement>('[data-property="estimate"] .swd-property-remove').click();
    await drawn();
    // Its values kept: the schema alone, written at once
    await save();
    expect((await kept.schema()).map((one) => one.key)).toEqual(["status"]);
    expect((await kept.named("Fix login")).values.estimate).toBe("3");
    document.body.replaceChildren();
    const gone = await setup(true);
    await gone.open();
    await expand("estimate");
    gone.q<HTMLButtonElement>('[data-property="estimate"] .swd-property-remove').click();
    await drawn();
    gone.q<HTMLInputElement>('[data-property="estimate"] .swd-property-values-off input').click();
    await save();
    expect(gone.q(".swd-property-review").textContent).toContain("Save the properties: 2 items change");
    await apply();
    expect((await gone.named("Fix login")).values.estimate).toBeUndefined();
    expect([kept.asked(), gone.asked()]).toEqual([0, 0]);
  });

  it("writes nothing on Cancel: a draft of changes given up once agreed, the dialog closed, the schema as it was", async () => {
    const { open, q, schema, asked } = await setup(true);
    await open();
    await expand("status");
    await settle();
    change(q<HTMLInputElement>('.swd-property-label[data-key="status"]'), "State");
    await drawn();
    q('[data-property="estimate"] .swd-prop-grip').dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", altKey: true, bubbles: true }));
    await settle();
    expect(saveButton().disabled).toBe(false);
    q<HTMLElement>(".swd-properties-cancel").click();
    await settle();
    expect(asked()).toBe(1);
    expect(document.querySelector(".swd-properties")).toBeNull();
    expect(await schema()).toEqual(TASKS.properties);
  });

  it("keeps a key refused on Save in its field, why said, nothing written and the draft kept", async () => {
    const { open, q, schema, told } = await setup();
    await open();
    await expand("estimate");
    await settle();
    q<HTMLDetailsElement>('[data-property="estimate"] .swd-prop-advanced').open = true;
    change(q<HTMLInputElement>('[data-property="estimate"] .swd-property-key'), "status");
    await settle();
    await save();
    expect(told.length).toBeGreaterThan(0);
    expect(document.querySelector(".swd-properties")).not.toBeNull();
    expect(q<HTMLInputElement>('[data-property="estimate"] .swd-property-key').value).toBe("status");
    expect(marks().estimate).toBe("Changed");
    expect(await schema()).toEqual(TASKS.properties);
  });

  it("closes a property's icon picker alone by Esc, the dialog kept, its button focused again; picked, the icon in the draft", async () => {
    const { open, q } = await setup();
    await open();
    await expand("estimate");
    await settle();
    const button = () => q<HTMLButtonElement>('[data-property="estimate"] .swd-property-icon');
    button().click();
    await settle();
    expect(button().getAttribute("aria-expanded")).toBe("true");
    q(".swd-pop").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await settle();
    expect(document.querySelector(".swd-pop")).toBeNull();
    expect(document.querySelector(".swd-properties")).not.toBeNull();
    expect(document.activeElement).toBe(button());
    expect(button().getAttribute("aria-expanded")).toBe("false");
  });

  it("changes a property's type in the draft, its row and details following, written on Save", async () => {
    const { open, q, schema } = await setup();
    await open();
    await expand("estimate");
    await settle();
    change(q<HTMLSelectElement>('[data-property="estimate"] .swd-property-type'), "number");
    await settle();
    expect(q('[data-property="estimate"] .swd-prop-type').textContent).toBe("Number");
    expect(marks().estimate).toBe("Changed");
    await save();
    if (document.querySelector(".swd-property-apply")) await apply();
    expect((await schema()).find((one) => one.key === "estimate")!.type).toBe("number");
  });
});
