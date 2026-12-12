// @vitest-environment jsdom
// The settings dialog: what it shows, what Save writes, and the init page naming every setting as it does.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HEIGHT_DESCRIPTION, HEIGHT_LABEL, heightOf, MODULE_DESCRIPTIONS, MODULE_LABELS, MODULE_NAMES, type ModuleName } from "./config.ts";
import { ChartSettingsDialog, type ChartSettingsStore } from "./settings.tsx";

const allOn = Object.fromEntries(MODULE_NAMES.map((name) => [name, true])) as Record<ModuleName, boolean>;

function opened(store: Partial<ChartSettingsStore> = {}) {
  const saves: Record<string, unknown>[] = [];
  const reload = vi.fn(async () => {});
  const dialog = new ChartSettingsDialog(document, {
    read: async () => ({ height: "300px", modules: { ...allOn } }),
    canSave: true,
    save: async (values) => void saves.push({ ...values }),
    reload,
    confirm: async () => true,
    notify: () => {},
    ...store,
  });
  return { dialog, saves, reload };
}

const q = <T extends Element>(selector: string) => document.querySelector<T>(selector)!;

afterEach(() => {
  document.body.innerHTML = "";
});

describe("Silverware Chart's settings dialog", () => {
  it("shows the height and each module by its name, and saves only what changed, then reloads", async () => {
    const { dialog, saves, reload } = opened();
    await dialog.open();
    await vi.waitFor(() => expect(q(".swc-settings-save")).not.toBeNull());
    expect(document.querySelector<HTMLInputElement>('[data-swc-setting="silverware.chart.height"] input')!.value).toBe("300px");
    expect([...document.querySelectorAll('[data-testid="swc-settings-name"]')].map((n) => n.textContent)).toEqual([HEIGHT_LABEL, ...MODULE_NAMES.map((name) => MODULE_LABELS[name])]);
    expect(q<HTMLButtonElement>(".swc-settings-save").disabled).toBe(true);
    q<HTMLInputElement>('[data-swc-module="insert"]').click();
    const height = q<HTMLInputElement>('[data-swc-setting="silverware.chart.height"] input');
    height.value = "";
    height.dispatchEvent(new Event("input", { bubbles: true }));
    await vi.waitFor(() => expect(q<HTMLButtonElement>(".swc-settings-save").disabled).toBe(false));
    expect(q(".swc-settings-note").textContent).toBe("They apply once the page reloads.");
    q<HTMLButtonElement>(".swc-settings-save").click();
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1), { timeout: 5_000 });
    // (The height emptied: back to its default)
    expect(saves).toEqual([{ "silverware.chart.modules.insert.enabled": false, "silverware.chart.height": undefined }]);
    expect(dialog.isOpen).toBe(false);
  });

  it("asks before closing where something changed, and closes at once where nothing did", async () => {
    const confirm = vi.fn(async () => false);
    const { dialog } = opened({ confirm });
    await dialog.open();
    await vi.waitFor(() => expect(q(".swc-settings-save")).not.toBeNull());
    q<HTMLButtonElement>('[data-swc-module="mermaid"]').click();
    q(".swc-settings").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await vi.waitFor(() => expect(confirm).toHaveBeenCalledWith("Close the Silverware Chart settings without saving your changes?"));
    expect(dialog.isOpen).toBe(true);
    q<HTMLButtonElement>('[data-swc-module="mermaid"]').click();
    q(".swc-settings").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await vi.waitFor(() => expect(dialog.isOpen).toBe(false));
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  it("only shows them where they cannot be saved, closing without a question", async () => {
    const confirm = vi.fn(async () => true);
    const { dialog } = opened({ canSave: false, confirm });
    await dialog.open();
    await vi.waitFor(() => expect(q(".swc-settings-note").textContent).toBe("Settings cannot be saved here."));
    q<HTMLInputElement>('[data-swc-module="types"]').click();
    await vi.waitFor(() => expect(q<HTMLInputElement>('[data-swc-module="types"]').checked).toBe(false));
    expect(q<HTMLButtonElement>(".swc-settings-save").disabled).toBe(true);
    q(".swc-settings").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await vi.waitFor(() => expect(dialog.isOpen).toBe(false));
    expect(confirm).not.toHaveBeenCalled();
  });
});

describe("the settings' names", () => {
  it("are the Configuration Manager's too (the init page's labels and descriptions)", () => {
    const init = readFileSync(join(import.meta.dirname, "..", "silverware-chart-init.md"), "utf8");
    const named = (description: string, label: string) => init.includes(`description = "${description}"`) && new RegExp(`description = "${description.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}",?\\s*ui = \\{ category = "Silverware Chart", label = "${label}"`).test(init);
    expect(named(HEIGHT_DESCRIPTION, HEIGHT_LABEL)).toBe(true);
    for (const name of MODULE_NAMES) expect(named(MODULE_DESCRIPTIONS[name], MODULE_LABELS[name]), name).toBe(true);
  });

  it("read a height of digits alone as pixels", () => {
    expect([heightOf(300), heightOf("300"), heightOf(" 20em "), heightOf(""), heightOf(0), heightOf("0")]).toEqual(["300px", "300px", "20em", undefined, undefined, undefined]);
  });
});
