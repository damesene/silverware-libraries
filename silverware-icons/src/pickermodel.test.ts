// @vitest-environment jsdom
// The picker's state alone (`PickerModel`), without its view: what is listed for a set, a group and a search, the
// current icon, the keys' moves among the icons and Enter's pick.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Drawing } from "./draw.ts";
import { PickerModel, ROW_GROUPS } from "./picker.tsx";
import { Registry } from "./registry.ts";
import type { DrawData, SearchData, SearchIcon, SetEntry } from "./set.ts";

const ENTRIES: SetEntry[] = [
  { name: "emoji", label: "Emoji", kind: "text", license: "MIT", search: "emoji-search.js" },
  { name: "lucide", label: "Icons", kind: "svg", license: "ISC", draw: "lucide.js", search: "lucide-search.js" },
];
// Ten faces and three foods: more icons than a row holds (8 where the list is not laid out) in the first group
const FACES: SearchIcon[] = Array.from({ length: 10 }, (_, i) => [String.fromCodePoint(0x1f600 + i), `face ${i}`, i === 3 ? "wink" : "smile", ["smileys"]]);
const FOODS: SearchIcon[] = [
  ["🍔", "hamburger", "burger", ["food"]],
  ["🍕", "pizza", "slice", ["food"]],
  ["🍎", "apple", "fruit", ["food"]],
];
const FILES: Record<string, DrawData | SearchData> = {
  "emoji-search.js": {
    groups: [
      { id: "smileys", label: "Smileys", icon: "😀" },
      { id: "food", label: "Food", icon: "🍔" },
    ],
    icons: [...FACES, ...FOODS],
  },
  "lucide.js": { icons: { house: ["M1 1"] }, aliases: {} },
  "lucide-search.js": {
    groups: Array.from({ length: ROW_GROUPS + 1 }, (_, i) => ({ id: `g${i}`, label: `Group ${i}`, icon: "lucide:house" })),
    icons: [["house", "House", "home", ["g0"]]],
  },
};

async function model(options: { sets?: string[] } = {}) {
  const registry: Registry = new Registry(ENTRIES, async (file) => FILES[file], () => drawing.fill());
  const drawing: Drawing = new Drawing(registry, () => document);
  const picked = vi.fn();
  const made = new PickerModel(registry, drawing, window as Window & typeof globalThis, { ...options, picked });
  await vi.waitFor(() => expect(made.data.value).toBeDefined());
  return { model: made, picked };
}

const values = (m: PickerModel) => m.listing.value.shown.map((one) => one.value);
const titles = (m: PickerModel) => {
  const listed = m.listing.value.listed;
  return "none" in listed ? listed.none : listed.sections.map((one) => one.title);
};
function key(m: PickerModel, name: string): boolean {
  const e = new KeyboardEvent("keydown", { key: name, cancelable: true });
  m.keyDown(e);
  return e.defaultPrevented;
}

beforeEach(() => localStorage.clear());

describe("The picker's model", () => {
  it("a set of characters listed by its groups, the first icon current and named", async () => {
    const { model: m } = await model();
    expect(m.set.value?.name).toBe("emoji");
    expect(titles(m)).toEqual(["Smileys", "Food"]);
    expect(values(m)).toHaveLength(13);
    expect(m.current.value).toBe(0);
    expect(m.name.value).toBe("face 0");
    expect(m.active.value).toBe(`${m.prefix}-0`);
    // (Few groups: a row of their icons, All first, the row shown)
    expect(m.dropdown.value).toBe(false);
    expect(m.groupsRow.value?.map((one) => one.label)).toEqual(["All", "Smileys", "Food"]);
    expect(m.groupsHidden.value).toBe(false);
  });

  it("a set of many groups: a dropdown of them, its row hidden; an SVG set's icons by their reference", async () => {
    const { model: m } = await model();
    m.show(m.sets.find((one) => one.name === "lucide")!);
    expect(titles(m)).toBe("Loading…");
    await vi.waitFor(() => expect(values(m)).toEqual(["lucide:house"]));
    expect(m.dropdown.value).toBe(true);
    expect(m.groupsRow.value).toBeUndefined();
    expect(m.groupsHidden.value).toBe(true);
    expect(localStorage.getItem("silverware.icons.lastSet")).toBe("lucide");
  });

  it("a group picked: its icons alone; All again: every group's", async () => {
    const { model: m } = await model();
    m.pickGroup("food");
    expect(titles(m)).toEqual(["Food"]);
    expect(values(m)).toEqual(["🍔", "🍕", "🍎"]);
    expect(m.current.value).toBe(0);
    m.pickGroup(undefined);
    expect(titles(m)).toEqual(["Smileys", "Food"]);
  });

  it("the search by label, keywords and a group's label, within the group picked; nothing found said", async () => {
    const { model: m } = await model();
    m.typed("wink");
    expect(titles(m)).toEqual(["Found"]);
    expect(values(m)).toEqual([FACES[3]![0]]);
    m.typed("food");
    expect(values(m)).toEqual(["🍔", "🍕", "🍎"]);
    m.pickGroup("food");
    m.typed("apple");
    expect(titles(m)).toEqual(["Found in Food"]);
    expect(values(m)).toEqual(["🍎"]);
    m.typed("wink");
    expect(titles(m)).toBe("Nothing found");
    expect(m.name.value).toBe("");
  });

  it("the current icon kept within the list as it is set", async () => {
    const { model: m } = await model();
    m.setCurrent(99);
    expect(m.current.value).toBe(12);
    expect(m.name.value).toBe("apple");
    m.setCurrent(-5);
    expect(m.current.value).toBe(0);
  });

  it("the arrows move among the icons: sideways by one, up and down by a row of the current one's section", async () => {
    const { model: m } = await model();
    expect(m.columns.value).toBe(8);
    expect(key(m, "ArrowRight")).toBe(true);
    expect(m.current.value).toBe(1);
    key(m, "ArrowLeft");
    key(m, "ArrowLeft");
    expect(m.current.value).toBe(0);
    key(m, "ArrowDown");
    expect(m.current.value).toBe(8);
    key(m, "ArrowUp");
    expect(m.current.value).toBe(0);
    // (A section of fewer icons than a row: a row is as many as it has)
    m.setCurrent(11);
    key(m, "ArrowUp");
    expect(m.current.value).toBe(8);
    // (Other keys left alone)
    expect(key(m, "a")).toBe(false);
  });

  it("while searching, left and right are the field's until ↓ goes into the icons", async () => {
    const { model: m } = await model();
    m.typed("face");
    expect(key(m, "ArrowRight")).toBe(false);
    expect(m.current.value).toBe(0);
    key(m, "ArrowDown");
    key(m, "ArrowRight");
    expect(m.current.value).toBe(9);
    // (Typed again: the field's once more)
    m.typed("face 1");
    expect(key(m, "ArrowRight")).toBe(false);
  });

  it("Enter picks the current icon as written and keeps it among those used last, listed first next time", async () => {
    const { model: m, picked } = await model();
    m.setCurrent(10);
    expect(key(m, "Enter")).toBe(true);
    expect(picked).toHaveBeenCalledWith("🍔");
    const { model: again } = await model();
    expect(titles(again)).toEqual(["Used last", "Smileys", "Food"]);
    expect(values(again)[0]).toBe("🍔");
  });

  it("the rows laid out by the list's width, those in view and a few round them drawn", async () => {
    const { model: m } = await model();
    // (Smileys' title, its two rows; Food's title, its row)
    expect(m.layout.value.rows.map((row) => row.title ?? row.items!.length)).toEqual(["Smileys", 8, 2, "Food", 3]);
    m.box.value = { width: 4 * 36, height: 36, top: 0 };
    expect(m.columns.value).toBe(4);
    expect(m.layout.value.rows.map((row) => row.title ?? row.items!.length)).toEqual(["Smileys", 4, 4, 2, "Food", 3]);
    expect(m.drawn.value).toEqual({ from: 0, to: 6 });
  });
});
