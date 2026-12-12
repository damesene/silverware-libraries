// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { drawnUntil } from "../../../shared/testing/drawn.ts";
import type { MenuEntry } from "../../../shared/menu.tsx";
import { menuItem } from "../../../shared/menu.tsx";
import { ToolMenu } from "./placemenu.ts";

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

/** A tool's button in the page, as a place draws it */
function button(): HTMLButtonElement {
  const one = document.createElement("button");
  document.body.append(one);
  return one;
}

/** A ⋯ of one submenu, its rows a list the caller draws (`content`), each row keyed by its name, the rows named as given */
function tool(rows: readonly string[], told: { closed: number }): ToolMenu {
  const list = <ul class="t-list">{rows.map((row) => <li key={row} data-row={row}>{row}</li>)}</ul>;
  const entries = (open: (heading: string, entries: readonly MenuEntry[]) => void): MenuEntry[] => [
    menuItem({ label: "Other", run: () => undefined }),
    menuItem({ label: "List", submenu: true, run: () => open("List", [{ kind: "content", content: list }]) }),
  ];
  return new ToolMenu(document, () => "Menu", entries, { closed: () => void told.closed++ });
}

describe("a place's tool menu handed on to the tool drawn after it", () => {
  it("stays the same menu, its submenu drawn anew in place from the new tool's entries, its rows the same nodes", async () => {
    const told = { closed: 0 };
    const before = tool(["a", "b"], told);
    const first = button();
    before.at(first);
    before.toggle(first);
    const menu = before.openAt(["List"])!;
    const row = await drawnUntil(() => menu.querySelector('[data-row="a"]'));
    const held = before.handOn()!;
    expect(held).toBeDefined();
    // (The place drawn anew: its button gone, the tool before closed as the place stops it, a new tool and button)
    first.remove();
    before.close();
    const after = tool(["a", "b", "c"], told);
    const second = button();
    after.at(second);
    const shown = after.adopt(held, ["List"]);
    expect(shown).toBe(menu);
    expect(menu.isConnected).toBe(true);
    await drawnUntil(() => menu.querySelectorAll("[data-row]").length === 3);
    expect(menu.querySelector('[data-row="a"]')).toBe(row);
    expect([...menu.querySelectorAll("[data-row]")].map((one) => one.textContent)).toEqual(["a", "b", "c"]);
    expect(after.isOpen).toBe(true);
    expect(before.isOpen).toBe(false);
    // (The tool before closes it no more; the new one does, told as the user's)
    before.close(true);
    expect(menu.isConnected).toBe(true);
    after.toggle(second);
    expect(menu.isConnected).toBe(false);
    expect(told.closed).toBe(1);
  });

  it("is closed where no tool takes it a while and its own is gone, placed by its own where that is still there", () => {
    vi.useFakeTimers();
    const told = { closed: 0 };
    const gone = tool(["a"], told);
    const first = button();
    gone.at(first);
    gone.toggle(first);
    const menu = gone.openAt(["List"])!;
    gone.handOn();
    first.remove();
    vi.advanceTimersByTime(10_000);
    expect(menu.isConnected).toBe(false);

    const kept = tool(["a"], told);
    const second = button();
    kept.at(second);
    kept.toggle(second);
    const again = kept.openAt(["List"])!;
    kept.handOn();
    // (Not drawn anew: the place's own close waits, then its tool has it as before)
    kept.close();
    expect(again.isConnected).toBe(true);
    vi.advanceTimersByTime(10_000);
    expect(again.isConnected).toBe(true);
    kept.close();
    expect(again.isConnected).toBe(false);
  });

  it("waits for a place drawn anew per change: two made before the first is drawn, the second drawing takes it too", async () => {
    const told = { closed: 0 };
    const zero = tool(["a"], told);
    const first = button();
    zero.at(first);
    zero.toggle(first);
    const menu = zero.openAt(["List"])!;
    const row = await drawnUntil(() => menu.querySelector('[data-row="a"]'));
    const held = zero.handOn()!;
    expect(zero.handOn()).toBe(held);
    first.remove();
    const one = tool(["a"], told);
    const second = button();
    one.at(second);
    expect(one.adopt(held, ["List"])).toBe(menu);
    // (The second change's drawing: the tool drawn first stops, the menu not closed, taken by the next)
    second.remove();
    one.close();
    expect(menu.isConnected).toBe(true);
    const two = tool(["a", "b"], told);
    const third = button();
    two.at(third);
    expect(two.adopt(held, ["List"])).toBe(menu);
    await drawnUntil(() => menu.querySelectorAll("[data-row]").length === 2);
    expect(menu.querySelector('[data-row="a"]')).toBe(row);
    expect(told.closed).toBe(0);
  });

  it("keeps the menu for a later change where the time of one drawn already runs out", () => {
    vi.useFakeTimers();
    const told = { closed: 0 };
    const zero = tool(["a"], told);
    const first = button();
    zero.at(first);
    zero.toggle(first);
    const menu = zero.openAt(["List"])!;
    const held = zero.handOn()!;
    first.remove();
    zero.close();
    const one = tool(["a"], told);
    const second = button();
    one.at(second);
    expect(one.adopt(held, ["List"])).toBe(menu);
    // (A second change near the end of the first's time, its write still on its way as that time runs out)
    vi.advanceTimersByTime(9_800);
    one.handOn();
    vi.advanceTimersByTime(300);
    // (Its drawing: the tool drawn before stops, the menu not closed, taken by the next)
    second.remove();
    one.close();
    expect(menu.isConnected).toBe(true);
    const two = tool(["a", "b"], told);
    const third = button();
    two.at(third);
    expect(two.adopt(held, ["List"])).toBe(menu);
    expect(told.closed).toBe(0);
  });
});
