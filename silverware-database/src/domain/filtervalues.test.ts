import { describe, expect, it } from "vitest";
import type { Database, Item, ItemKey } from "../model/database.ts";
import { filterHelp } from "./filtervalues.ts";
import { listItems } from "./listing.ts";
import { TypeRegistry } from "./types/registry.ts";

const types = new TypeRegistry();
const DB: Database = {
  id: "tasks",
  name: "Tasks",
  properties: [
    { key: "status", label: "Status", type: "select", params: { options: ["Todo", "Doing", "Done", "Blocked"] }, readonly: false },
    { key: "labels", label: "Labels", type: "select", params: { options: ["red", "green", "blue"], multiple: true }, readonly: false },
    { key: "owner", label: "Owner", type: "person", params: { options: ["ada", "bob"] }, readonly: false },
    { key: "tags", label: "Tags", type: "tags", params: {}, readonly: false },
    { key: "estimate", label: "Estimate", type: "number", params: {}, readonly: false },
    { key: "done", label: "Done", type: "checkbox", params: {}, readonly: false },
  ],
};
const item = (name: string, values: Item["values"]): Item => ({ key: name as ItemKey, name, values, rank: undefined, revision: "1" });
const ITEMS = [
  item("A", { status: "Done", labels: ["red", "green"], owner: "ada", tags: ["work", "home"], estimate: 3, done: true }),
  item("B", { status: "Todo", labels: ["green"], tags: ["work"], estimate: 10, done: false }),
  item("C", { status: "Odd", labels: [], estimate: 12 }),
];
const offered = (key: string) => filterHelp(ITEMS, DB, types, key).values.map((one) => [one.label || "(empty)", one.count]);
const codes = (key: string) => filterHelp(ITEMS, DB, types, key).hints.map((one) => one.code);
const names = (items: readonly Item[]) => items.map((one) => one.name);

describe("the filter's help of a property", () => {
  it("offers a select's options in their order, unused ones at 0, then values none of them, none of an option last", () => {
    expect(offered("status")).toEqual([["Todo", 1], ["Doing", 0], ["Done", 1], ["Blocked", 0], ["Odd", 1]]);
    expect(offered("owner")).toEqual([["@ada", 1], ["@bob", 0], ["(empty)", 2]]);
  });

  it("offers each element of a list on its own, counted by items", () => {
    expect(offered("labels")).toEqual([["red", 1], ["green", 2], ["blue", 0], ["(empty)", 1]]);
    expect(offered("tags")).toEqual([["work", 2], ["home", 1], ["(empty)", 1]]);
  });

  it("offers a checkbox's values as the filter reads them, and comparing first for numbers", () => {
    expect(offered("done")).toEqual([["true", 1], ["false", 1], ["(empty)", 1]]);
    expect(codes("estimate")).toEqual([">10", "<10", ">=10", "=text", "!text", "a|b"]);
    expect(codes("name")).toEqual(["=text", "!text", "a|b", "/^a.*z$/"]);
  });

  it("offers no values where more than a few differ, but a property's options always", () => {
    const many = Array.from({ length: 13 }, (_, at) => item(`N${at}`, { status: "Todo" }));
    expect(filterHelp(many, DB, types, "name").values).toEqual([]);
    expect(filterHelp(many, DB, types, "status").values).toHaveLength(4);
  });
});

describe("a filter over a property of lists", () => {
  it("keeps an item having a value ticked among others, and none of them by !", () => {
    expect(names(listItems(ITEMS, DB, types, { filter: { labels: "=red" } }))).toEqual(["A"]);
    expect(names(listItems(ITEMS, DB, types, { filter: { labels: "=green|blue" } }))).toEqual(["A", "B"]);
    expect(names(listItems(ITEMS, DB, types, { filter: { labels: "!=red" } }))).toEqual(["B", "C"]);
    expect(names(listItems(ITEMS, DB, types, { filter: { labels: "=red, green" } }))).toEqual(["A"]);
    expect(names(listItems(ITEMS, DB, types, { filter: { labels: "=|" } }))).toEqual(["C"]);
    expect(names(listItems(ITEMS, DB, types, { filter: { tags: "=home" } }))).toEqual(["A"]);
  });
});
