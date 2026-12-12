// @vitest-environment jsdom
// The toolbar's bar drawn by Preact: its rows of buttons named for a reader, a press running its action, its buttons
// kept across drawings where they are the same action at the same place, docked lines with … at the last one's end.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Action } from "./action.ts";
import { Bar, type Shown } from "./bar.tsx";

const action = (id: string, label: string, extra: Partial<Action> = {}): Action => ({ id, label, icon: "<svg></svg>", group: "Format", ...extra });
const BOLD = action("formats.bold", "Bold");
const ITALIC = action("formats.italic", "Italic");
const MORE = action("actions.more", "More");
type ShownAction = Extract<Shown, { action: Action }>;
const shown = (one: Action, extra: Partial<ShownAction> = {}): ShownAction => ({ action: one, active: false, enabled: true, labeled: false, ...extra });
const RECT = { left: 10, top: 40, right: 60, bottom: 60, width: 50, height: 20 };

let bar: Bar | undefined;
function made() {
  const run = vi.fn();
  bar = new Bar(document, { run, state: () => ({ active: false, enabled: true }), choices: () => {}, ownIcon: (value) => value });
  return { bar, run };
}
const buttons = () => [...document.querySelectorAll<HTMLButtonElement>('[data-testid="swb-bar"] [data-testid="swb-button"]')];

afterEach(() => {
  bar?.remove();
  bar = undefined;
  document.body.innerHTML = "";
});

describe("the toolbar's bar", () => {
  it("draws its rows of buttons, each named, pressed or not, … at the end; a press runs its action", async () => {
    const { bar, run } = made();
    bar.show([[shown(BOLD, { active: true }), { separator: true }], [shown(ITALIC, { labeled: true })]], RECT, 0, shown(MORE));
    await vi.waitFor(() => expect(buttons()).toHaveLength(3));
    expect(buttons().map((button) => [button.getAttribute("aria-label"), button.getAttribute("aria-pressed")])).toEqual([
      ["Bold", "true"],
      ["Italic", "false"],
      ["More", "false"],
    ]);
    expect(document.querySelectorAll('[data-testid="swb-row"]')).toHaveLength(2);
    expect(bar.element.getAttribute("role")).toBe("toolbar");
    buttons()[1]!.click();
    expect(run).toHaveBeenCalledWith(ITALIC);
  });

  it("keeps a button across drawings where it is the same action at the same place", async () => {
    const { bar } = made();
    bar.show([[shown(BOLD), shown(ITALIC)]], RECT, 0);
    await vi.waitFor(() => expect(buttons()).toHaveLength(2));
    const [bold] = buttons();
    bar.show([[shown(BOLD, { active: true }), shown(MORE)]], RECT, 0);
    await vi.waitFor(() => expect(buttons()[1]?.getAttribute("aria-label")).toBe("More"));
    expect(buttons()[0]).toBe(bold);
    expect(bold!.getAttribute("aria-pressed")).toBe("true");
  });

  it("docked: a line a row, rows of separators alone left out, … at the last line's end", async () => {
    const { bar } = made();
    bar.dock([[shown(BOLD)], [{ separator: true }], [shown(ITALIC)]], { edge: "bottom", line: 600, left: 0, width: 400 }, shown(MORE), false);
    await vi.waitFor(() => expect(buttons()).toHaveLength(3));
    expect(bar.docked).toBe(true);
    expect(buttons().map((button) => button.getAttribute("aria-label"))).toEqual(["Bold", "Italic", "More"]);
    bar.hide();
    expect(bar.shown).toBe(false);
  });
});
