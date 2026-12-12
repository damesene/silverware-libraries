import { describe, expect, it } from "vitest";
import type { Property } from "../../model/database.ts";
import { builtProperty, draftChanged, type Entry, entryChanged, optionDrafts, schemaEditOf } from "./draft.ts";

const STATUS: Property = { key: "status", label: "Status", type: "select", params: { options: ["Todo", "Done"], colors: { Done: "green" } }, readonly: false };
const ESTIMATE: Property = { key: "estimate", label: "Estimate", type: "number", params: {}, readonly: false };
const DATABASE = { id: "tasks", name: "Tasks", properties: [STATUS, ESTIMATE] };
const hasOptions = (type: string) => type === "select";
const saved = (property: Property): Entry => ({ id: property.key, saved: property, property, options: hasOptions(property.type) ? optionDrafts(property) : undefined });

describe("the properties' draft", () => {
  it("is no change as read, in the schema's order", () => {
    const entries = [saved(STATUS), saved(ESTIMATE)];
    expect(entries.map((one) => entryChanged(one, hasOptions))).toEqual([false, false]);
    expect(draftChanged(entries, DATABASE, hasOptions)).toBe(false);
    expect(draftChanged([...entries].reverse(), DATABASE, hasOptions)).toBe(true);
  });

  it("builds a select's options as edited: trimmed, empty and repeated ones left out, a color kept by its option's name", () => {
    const entry = saved(STATUS);
    entry.options![1]!.text = " Finished ";
    entry.options!.push({ was: undefined, text: "", color: undefined }, { was: undefined, text: "Todo", color: undefined });
    expect(builtProperty(entry, hasOptions).params).toEqual({ options: ["Todo", "Finished"], colors: { Finished: "green" } });
    expect(entryChanged(entry, hasOptions)).toBe(true);
  });

  it("makes the core's edit: a rename of an option with its values, a property removed with its values, one added without a key", () => {
    const status = saved(STATUS);
    status.options![0]!.text = "Open";
    const estimate: Entry = { ...saved(ESTIMATE), removed: { values: true } };
    const added: Entry = { id: "new:1", saved: undefined, property: { key: "", label: "Due", type: "date", params: {}, readonly: false }, options: undefined };
    const edit = schemaEditOf([status, estimate, added], { revision: "r1", name: "Tasks", showsConflict: false }, hasOptions);
    expect(edit).toEqual({
      revision: "r1",
      properties: [
        { from: "status", label: "Status", type: "select", params: { options: ["Open", "Done"], colors: { Done: "green" } }, readonly: false, renames: { Todo: "Open" } },
        { label: "Due", type: "date", params: {}, readonly: false },
      ],
      removedValues: ["estimate"],
      label: "Change the properties of Tasks",
      showsConflict: false,
    });
  });

  it("renames no option of a list left for a formula, its list kept out of its params", () => {
    const status = saved(STATUS);
    status.options![0]!.text = "Open";
    status.property = { ...status.property, params: { ...status.property.params, optionsFormula: "=UNIQUE([phase])" } };
    const edit = schemaEditOf([status], { revision: "r1", name: "Tasks", showsConflict: true }, hasOptions);
    expect(edit.properties[0]).toEqual({ from: "status", label: "Status", type: "select", params: { colors: { Done: "green" }, optionsFormula: "=UNIQUE([phase])" }, readonly: false });
  });
});
