// @vitest-environment jsdom
import { overlays } from "silverware-core";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Media } from "../core/media.ts";
import { textOf, typeOf } from "../domain/listing.ts";
import { TypeRegistry } from "../domain/types/registry.ts";
import type { Database, Item, ItemKey } from "../model/database.ts";
import { editIn, flatHost } from "./testing.tsx";

const types = new TypeRegistry();
const DATABASE: Database = { id: "trips", name: "Trips", properties: [{ key: "photos", label: "Photos", type: "files", params: {}, readonly: false }] };
const item = (photos?: unknown): Item => ({ key: "page-1" as ItemKey, name: "Holiday", values: photos === undefined ? {} : { photos: photos as string[] }, rank: "a0", revision: "1" });

/** A host for one item, its files the space's given, recording what is written; `upload` the dialog's answer, as it comes */
function setup(options: { readonly media?: boolean; readonly upload?: () => Promise<readonly { target: string; title?: string }[] | undefined> } = {}) {
  const writes: unknown[][] = [];
  const uploads: string[] = [];
  const media: Media = {
    draw: (target) => Object.assign(document.createElement("span"), { className: "swd-media", textContent: target }),
    open: () => undefined,
    url: (target) => `.fs/${target}`,
    files: async () => ["Photos/sunset.jpg", "Photos/sunrise.jpg", "Docs/report.pdf", "Docs/a@2x.png"],
    ...(options.upload ? { upload: (database: string) => (uploads.push(database), options.upload!()) } : {}),
  };
  const host = flatHost({
    document,
    database: DATABASE,
    type: (property: Database["properties"][number]) => typeOf(types, property),
    text: (one: Item, key: string) => textOf(one, key, DATABASE, types),
    update: async (one: Item, key: string, value: unknown) => (writes.push([one.values[key], key, value]), { problem: "", cause: "unchanged" }),
    notify: () => undefined,
    ...(options.media === false ? {} : { media }),
  });
  const cell = document.createElement("td");
  document.body.append(cell, Object.assign(document.createElement("button"), { className: "outside" }));
  let shown = 0;
  const edit = (value?: unknown) => editIn(host, cell, item(value), "photos", () => void shown++);
  const panel = () => document.querySelector<HTMLElement>(".swd-editor-files")!;
  const names = () => [...panel().querySelectorAll<HTMLElement>(".swd-files-row")].map((one) => one.title);
  const search = () => panel().querySelector<HTMLInputElement>(".swd-editor-search")!;
  const type = async (text: string) => {
    search().value = text;
    search().dispatchEvent(new Event("input"));
    await drawn();
  };
  const key = (target: Element, name: string, more: KeyboardEventInit = {}) => target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...more }));
  const leave = () => document.querySelector<HTMLButtonElement>(".outside")!.focus();
  return { writes, uploads, edit, panel, names, search, type, key, leave, shown: () => shown };
}

// (What the editor draws anew drawn)
const drawn = () => new Promise((resolve) => setTimeout(resolve));
afterEach(() => document.body.replaceChildren());

describe("a value of files edited", () => {
  it("lists its files, takes one out by ×, moves one by Alt+↓, and writes the list as left, each as it was written", async () => {
    const { writes, edit, panel, names, key, leave } = setup();
    edit(["[[Photos/a.png]]", "[[Photos/b.png|B]]", "https://example.com/c.jpg"]);
    expect(names()).toEqual(["a.png", "B", "c.jpg"]);
    expect(document.activeElement).toBe(panel().querySelector(".swd-editor-search"));
    panel().querySelectorAll<HTMLButtonElement>(".swd-files-remove")[0]!.click();
    await drawn();
    expect(names()).toEqual(["B", "c.jpg"]);
    key(panel().querySelectorAll(".swd-files-grip")[0]!, "ArrowDown", { altKey: true });
    await drawn();
    expect(names()).toEqual(["c.jpg", "B"]);
    // (The moved one's grip focused again)
    expect(document.activeElement).toBe(panel().querySelectorAll(".swd-files-grip")[1]);
    leave();
    await vi.waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toEqual([["[[Photos/a.png]]", "[[Photos/b.png|B]]", "https://example.com/c.jpg"], "photos", ["https://example.com/c.jpg", "[[Photos/b.png|B]]"]]);
  });

  it("adds a file of the space found by words of its name, or an address typed, by Enter or a press; one there already, or one no link can name, said", async () => {
    const { writes, edit, panel, names, search, type, key } = setup();
    edit(["[[Photos/sunset.jpg]]"]);
    await vi.waitFor(async () => {
      await type("photos sun");
      expect(panel().querySelectorAll(".swd-files-found-item")).toHaveLength(1);
    });
    // (Those added not offered again; each its name, its folder under it)
    expect(panel().querySelector(".swd-files-found-item")!.textContent).toBe("sunrise.jpgPhotos");
    key(search(), "Enter");
    await drawn();
    expect(names()).toEqual(["sunset.jpg", "sunrise.jpg"]);
    expect(search().value).toBe("");
    await type("https://example.com/pics/cat.png");
    panel().querySelector<HTMLButtonElement>(".swd-files-found-item")!.click();
    await drawn();
    expect(names()).toEqual(["sunset.jpg", "sunrise.jpg", "cat.png"]);
    await type("a@2x");
    panel().querySelector<HTMLButtonElement>(".swd-files-found-item")!.click();
    await drawn();
    expect(panel().querySelector(".swd-editor-note")!.textContent).toBe(`"Docs/a@2x.png" cannot be linked: no "@" in a file's name`);
    await type("nothing like it");
    key(search(), "Enter");
    await drawn();
    expect(panel().querySelector(".swd-editor-note")!.textContent).toBe("No file of the space has that name: type an address with its https://, or a link ([[folder/name.png]])");
    // (A link typed or pasted: its file, whether the space lists it or not)
    await type("[[Notes/drawing.svg]]");
    key(search(), "Enter");
    await drawn();
    expect(names()).toEqual(["sunset.jpg", "sunrise.jpg", "cat.png", "drawing.svg"]);
    // Enter in the search with nothing typed: written
    await type("");
    key(search(), "Enter");
    await vi.waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]![2]).toEqual(["[[Photos/sunset.jpg]]", "[[Photos/sunrise.jpg]]", "https://example.com/pics/cat.png", "[[Notes/drawing.svg]]"]);
  });

  it("writes nothing where the list is left as it was, nor on Esc; every file out takes the value off", async () => {
    const one = setup();
    one.edit(["[[a.png]]"]);
    one.leave();
    await vi.waitFor(() => expect(one.shown()).toBe(1));
    expect(one.writes).toEqual([]);
    one.edit(["[[a.png]]"]);
    one.panel().querySelector<HTMLButtonElement>(".swd-files-remove")!.click();
    one.key(one.panel(), "Escape");
    one.leave();
    expect(one.writes).toEqual([]);
    one.edit(["[[a.png]]"]);
    one.panel().querySelector<HTMLButtonElement>(".swd-files-remove")!.click();
    await drawn();
    one.leave();
    await vi.waitFor(() => expect(one.writes).toEqual([[["[[a.png]]"], "photos", undefined]]));
  });

  it("uploads into the item's database, the dialog opened from the popup keeping it (rule (d)): the files added once written; those written after it was left added to the value as written then", async () => {
    let answer!: (targets: readonly { target: string; title?: string }[] | undefined) => void;
    const { writes, uploads, edit, panel, names, leave } = setup({ upload: () => new Promise((resolve) => (answer = resolve)) });
    edit(["[[a.png]]"]);
    const upload = panel().querySelector<HTMLButtonElement>(".swd-files-upload")!;
    expect(upload.disabled).toBe(false);
    upload.click();
    expect(uploads).toEqual(["trips"]);
    // (The focus going to the dialog opened from it, the focus on + Add files… as it opened, and a press there with the
    // focus in it: not left, so what it gives is added to the list)
    const dialog = overlays.open(Object.assign(document.createElement("div"), { innerHTML: "<button>Insert</button>" }), { kind: "dialog" });
    expect(dialog.opener).toBe(upload);
    dialog.element.querySelector("button")!.focus();
    dialog.element.querySelector("button")!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    expect(panel()).not.toBeNull();
    answer([{ target: "Databases/db-trips/files/b.png" }]);
    await vi.waitFor(() => expect(names()).toEqual(["a.png", "b.png"]));
    expect(document.activeElement).toBe(upload);
    dialog.close();
    // Again, the popup left before the files are written: added to what it wrote
    upload.click();
    leave();
    await vi.waitFor(() => expect(writes).toHaveLength(1));
    answer([{ target: "Databases/db-trips/files/c.png", title: "Sea" }]);
    await vi.waitFor(() => expect(writes).toHaveLength(2));
    expect(writes[1]).toEqual([["[[a.png]]", "[[Databases/db-trips/files/b.png]]"], "photos", ["[[a.png]]", "[[Databases/db-trips/files/b.png]]", "[[Databases/db-trips/files/c.png|Sea]]"]]);
  });

  it("a file's menu: downloaded by its file's name (not its title), Enter on Download its own; the last file taken out, the focus on + Add files…", async () => {
    const { writes, edit, panel, key } = setup({ upload: async () => undefined });
    edit(["[[Photos/beach.png|Beach]]"]);
    panel().querySelector<HTMLButtonElement>(".swd-files-more")!.click();
    const download = panel().querySelector<HTMLAnchorElement>('.swd-files-menu a[role="menuitem"]')!;
    expect(download.getAttribute("download")).toBe("beach.png");
    key(download, "Enter");
    panel().querySelector<HTMLButtonElement>(".swd-files-remove")!.click();
    await drawn();
    // (The focus kept in the popup, which it leaves only with the focus: nothing written, still open)
    expect(document.activeElement).toBe(panel().querySelector(".swd-files-upload"));
    expect(writes).toEqual([]);
  });

  it("a file's menu is an overlay of Silverware Core's stack where it is drawn: Esc closes it alone, its ⋯ focused; a press beside it in the popup closes it, the popup kept; drawn anew with the list, closed", async () => {
    const { writes, edit, panel, key } = setup({ upload: async () => undefined });
    edit(["[[a.png]]", "[[b.png]]"]);
    const more = () => panel().querySelector<HTMLButtonElement>(".swd-files-more")!;
    const menu = () => panel().querySelector<HTMLElement>(".swd-files-menu")!;
    more().click();
    expect([overlays.top.value?.element, menu().hidden, overlays.top.value?.opener]).toEqual([menu(), false, more()]);
    key(document.activeElement!, "Escape");
    expect([overlays.top.value, menu().hidden, menu().parentElement?.className, document.activeElement]).toEqual([undefined, true, "swd-files-menu-box", more()]);
    // (A press in the popup beside it: closed, the popup kept)
    more().click();
    panel().querySelector(".swd-files-upload")!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    expect([overlays.top.value, menu().hidden, writes]).toEqual([undefined, true, []]);
    // (Its row drawn anew, a file taken out: the menu open goes with it)
    more().click();
    panel().querySelectorAll<HTMLButtonElement>(".swd-files-remove")[1]!.click();
    await drawn();
    expect([overlays.top.value, panel().querySelectorAll(".swd-files-row").length]).toEqual([undefined, 1]);
  });

  it("a link pasted on it, with no file: the host's dialog opened with that link", async () => {
    const { edit, panel, uploads } = setup({ upload: async () => undefined });
    edit([]);
    const paste = (text: string) => {
      const data = { files: [] as unknown as FileList, types: ["text/plain"], getData: (type: string) => (type === "text/plain" ? text : "") };
      const event = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), { clipboardData: data });
      panel().dispatchEvent(event);
      return event.defaultPrevented;
    };
    // (Words left to whatever takes them; an address: the dialog asked, for the item's database)
    expect(paste("just words")).toBe(false);
    expect(uploads).toEqual([]);
    expect(paste(" https://example.com/cat.png ")).toBe(true);
    expect(uploads).toEqual(["trips"]);
  });

  it("without the host's files: an address still added, no search of the space, no upload (said why)", async () => {
    const { edit, panel, names, type, key, search } = setup({ media: false });
    edit([]);
    expect(search().placeholder).toBe("Type an address (https://…)");
    // (No button: the field adds what it can)
    expect(panel().querySelector(".swd-files-upload")).toBeNull();
    await type("https://example.com/a.png");
    key(search(), "Enter");
    await drawn();
    expect(names()).toEqual(["a.png"]);
  });

  it("is a text field where the value does not read as files (kept as it is)", () => {
    const { edit } = setup();
    edit("plain words");
    expect(document.querySelector(".swd-editor-files")).toBeNull();
    expect(document.querySelector<HTMLInputElement>("input.swd-editor")!.value).toBe("plain words");
  });
});
