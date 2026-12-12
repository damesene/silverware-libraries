// @vitest-environment jsdom
// The settings window: its tabs, Save only once something changed, each changed tab saved, closed after; a problem
// said and the window kept; the Markdown tab's boxes.
import { afterEach, describe, expect, it } from "vitest";
import { drawnUntil } from "../../../shared/testing/drawn.ts";
import { markdownTab, SettingsWindow } from "./settingswindow.tsx";

afterEach(() => document.body.replaceChildren());

const store = { canSave: true, confirm: async () => true };
const panel = () => document.querySelector<HTMLElement>('[data-swa-panel="markdown"]')!;
const button = (text: string) => [...document.querySelectorAll<HTMLButtonElement>(".swa-dialog button")].find((one) => one.textContent === text)!;

describe("the settings window", () => {
  it("saves the tabs that changed on Save, then closes", async () => {
    const saved: unknown[] = [];
    const tab = markdownTab({ hideAssets: true }, async (settings) => void saved.push(settings));
    new SettingsWindow(document).open([tab], store);
    expect(document.querySelector(".swa-dialog-tab")?.textContent).toBe("Markdown");
    expect(button("Save").disabled).toBe(true);
    const boxes = panel().querySelectorAll<HTMLInputElement>("input[type=checkbox]");
    boxes[0]!.checked = false;
    boxes[0]!.dispatchEvent(new Event("change", { bubbles: true }));
    await drawnUntil(() => !button("Save").disabled);
    button("Save").click();
    await expect.poll(() => saved).toEqual([{ hideAssets: false }]);
    await expect.poll(() => document.querySelector(".swa-dialog")).toBeNull();
  });

  it("says why a tab was not saved, the window kept", async () => {
    const tab = markdownTab({ hideAssets: true }, async () => "Library/Config is read-only");
    new SettingsWindow(document).open([tab], store);
    const box = panel().querySelector<HTMLInputElement>("input[type=checkbox]")!;
    box.checked = false;
    box.dispatchEvent(new Event("change", { bubbles: true }));
    await drawnUntil(() => !button("Save").disabled);
    button("Save").click();
    await expect.poll(() => document.querySelector(".swa-dialog-note")?.textContent).toBe("Not saved: Library/Config is read-only");
    expect(document.querySelector(".swa-dialog")).not.toBeNull();
  });

  it("changes nothing where settings cannot be saved", () => {
    const tab = markdownTab({ hideAssets: true }, async () => undefined);
    new SettingsWindow(document).open([tab], { ...store, canSave: false });
    expect(panel().querySelector<HTMLInputElement>("input")!.disabled).toBe(true);
    expect(button("Save").disabled).toBe(true);
  });
});
