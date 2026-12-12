// @vitest-environment jsdom
import { render } from "preact";
import { describe, expect, it } from "vitest";
import { type MenuEntry, menuItem, menuSections, menuSeparator } from "../../../shared/menu.tsx";
import { MenuView } from "./menuview.tsx";

/** A menu of entries drawn in a box of its own */
function renderMenu(entries: readonly MenuEntry[]): HTMLElement {
  const box = document.createElement("div");
  render(<MenuView look={{ base: "x" }} title="Menu" entries={entries} close={() => undefined} />, box);
  document.body.replaceChildren(box);
  return box.firstElementChild as HTMLElement;
}

describe("A menu drawn", () => {
  it("shows a separator only between entries: none at its ends nor after another (sections between left out)", () => {
    const item = (label: string) => menuItem({ label, run: () => undefined });
    const menu = renderMenu([menuSeparator(), item("a"), menuSeparator(), menuSeparator(), item("b"), menuSeparator()]);
    const shown = [...menu.querySelectorAll(".x-menu-item, .x-menu-separator")].map((e) => (e.classList.contains("x-menu-separator") ? "---" : e.textContent));
    expect(shown).toEqual(["a", "---", "b"]);
  });

  it("joins sections with a separator between each two, an empty one adding none drawn", () => {
    const item = (label: string) => menuItem({ label, run: () => undefined });
    const entries = menuSections([[item("a")], [], [item("b"), item("c")]]);
    expect(entries.map((entry) => (entry.kind === "item" ? entry.label : entry.kind))).toEqual(["a", "separator", "separator", "b", "c"]);
    const menu = renderMenu(entries);
    expect([...menu.querySelectorAll(".x-menu-item, .x-menu-separator")].map((e) => (e.classList.contains("x-menu-separator") ? "---" : e.textContent))).toEqual(["a", "---", "b", "c"]);
  });

  it("draws a line of the caller's look and what the caller draws itself where their entries are", () => {
    const menu = renderMenu([{ kind: "text", text: "Reading…", class: "y-line" }, menuSeparator(), { kind: "content", content: <p class="y-own">Own</p> }]);
    expect([...menu.children].slice(1).map((e) => `${e.className}:${e.textContent}`)).toEqual(["y-line:Reading…", "x-menu-separator:", "y-own:Own"]);
  });

  it("puts an element given as it is where its entry is, the same element drawn again", () => {
    const given = document.createElement("p");
    given.className = "y-given";
    const box = document.createElement("div");
    const entries: MenuEntry[] = [menuItem({ label: "a", run: () => undefined }), { kind: "element", element: given }];
    // (Its owner's content drawn again: the same entries, a new list)
    const draw = () => render(<MenuView look={{ base: "x" }} title="Menu" entries={[...entries]} close={() => undefined} />, box);
    draw();
    expect(box.querySelector(".y-given")).toBe(given);
    draw();
    expect(box.querySelectorAll(".y-given")).toHaveLength(1);
    expect(given.isConnected || box.contains(given)).toBe(true);
  });
});
