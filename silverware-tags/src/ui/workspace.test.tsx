// @vitest-environment jsdom
// The tags' window: what it focuses as it opens and as it is used (its elements known by refs, shared/elementrefs.ts),
// over a space in memory and the built-in modules.
import { afterEach, describe, expect, it, vi } from "vitest";
import { readCatalog } from "../core/catalog.ts";
import type { ModuleHost } from "../core/module.ts";
import { applyPlan, makePlan } from "../core/plan.ts";
import { removeModule } from "../modules/remove.ts";
import { renameModule } from "../modules/rename.tsx";
import { memorySpace, writerOf } from "../space/memory.ts";
import { Workspace } from "./workspace.tsx";

function opened() {
  const space = memorySpace({ A: "#todo #idea\n\n- [ ] do #todo/later", B: "- item #todo #done" });
  const writer = writerOf(space);
  const catalog = () => readCatalog(space);
  const moduleHost = { space, catalog, offer: () => {}, review: async () => {}, open: () => {} } as unknown as ModuleHost;
  const modules = [renameModule(moduleHost), removeModule(moduleHost)];
  const workspace = new Workspace(document, {
    catalog,
    metaApart: false,
    views: () => [],
    tagParts: (tag, host) => modules.flatMap((module) => (module.tagParts ? [module.tagParts(tag, host)] : [])),
    tagActions: () => modules.flatMap((module) => module.tagActions?.() ?? []),
    tagsActions: () => modules.flatMap((module) => module.tagsActions?.() ?? []),
    navigate: () => {},
    plan: async (operation, progress) => makePlan(writer, await catalog(), operation, progress),
    apply: (plan, progress) => applyPlan(writer, plan, progress),
    undo: () => undefined,
  });
  return workspace;
}

const q = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector);
const tagRow = (tag: string) => q(`[data-testid="swg-tag-item"][data-swg-tag="${tag}"] [data-testid="swg-tag-row"]`)!;

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("the tags' window, what it focuses", () => {
  it("opens with its search focused; ↓ picks the next tag and brings it into view", async () => {
    const seen: Element[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      seen.push(this);
    };
    const workspace = opened();
    await workspace.show();
    await vi.waitFor(() => expect(document.activeElement?.getAttribute("data-testid")).toBe("swg-search"));
    const picked = () => q('[data-testid="swg-tag-item"][aria-selected="true"]')?.getAttribute("data-swg-tag");
    const before = picked();
    document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    await vi.waitFor(() => expect(picked()).not.toBe(before));
    await vi.waitFor(() => expect(seen.map((one) => one.getAttribute("data-swg-tag"))).toContain(picked()));
  });

  it("opened at a tag's name: the rename field focused, its text selected", async () => {
    const workspace = opened();
    await workspace.show("tags", { tag: "todo", focus: "name" });
    await vi.waitFor(() => expect(document.activeElement?.getAttribute("data-testid")).toBe("swg-name-field"));
    const field = document.activeElement as HTMLInputElement;
    expect([field.value, field.selectionStart, field.selectionEnd]).toEqual(["todo", 0, 4]);
  });

  it("a review focuses Apply, and keeps an option changed focused as it is read anew", async () => {
    const workspace = opened();
    await workspace.show("tags", "idea");
    await vi.waitFor(() => expect(q('[data-swg-action="remove"]')).not.toBeNull());
    q<HTMLButtonElement>('[data-swg-action="remove"]')!.click();
    await vi.waitFor(() => expect(document.activeElement?.getAttribute("data-testid")).toBe("swg-apply"));
    // (An option's control, changed: read anew, the same option focused)
    const option = q<HTMLInputElement>('.swg-review-options input[type="checkbox"]') ?? q<HTMLSelectElement>(".swg-review-options select");
    expect(option).not.toBeNull();
    if (option instanceof HTMLInputElement) option.click();
    else {
      option!.selectedIndex = (option!.selectedIndex + 1) % option!.options.length;
      option!.dispatchEvent(new Event("change", { bubbles: true }));
    }
    await vi.waitFor(() => expect(q(".swg-review-options")?.contains(document.activeElement)).toBe(true));
  });

  it("Merge into… for tags picked together asks for the name, its field focused", async () => {
    const workspace = opened();
    await workspace.show("tags", "idea");
    await vi.waitFor(() => expect(tagRow("done")).not.toBeNull());
    tagRow("done").dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true }));
    const merge = () => [...document.querySelectorAll<HTMLButtonElement>('[data-testid="swg-button"]')].find((button) => button.textContent === "Merge into…");
    await vi.waitFor(() => expect(merge()).toBeDefined());
    merge()!.click();
    await vi.waitFor(() => expect(q('[data-testid="swg-ask"]')?.contains(document.activeElement)).toBe(true));
    expect(document.activeElement?.tagName).toBe("INPUT");
  });
});
