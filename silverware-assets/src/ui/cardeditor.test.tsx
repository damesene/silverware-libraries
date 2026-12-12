// @vitest-environment jsdom
// The card's and the link's editors in the settings window's Appearance tab, as a user meets them: a part hidden by
// its ×, the focus on its chip; a chip shown again, the focus on its part; saved by Save, nothing by Cancel; Esc with
// changes asks first.
import { afterEach, describe, expect, it } from "vitest";
import { drawnUntil } from "../../../shared/testing/drawn.ts";
import { readAssetSettings } from "../model/settings.ts";
import { mediaTabs } from "./mediatab.tsx";
import { SettingsWindow } from "./settingswindow.tsx";

afterEach(() => document.body.replaceChildren());

const input = () => ({
  settings: readAssetSettings({}).settings,
  types: [
    { name: "image", label: "Images", icon: "<svg></svg>" },
    { name: "pdf", label: "PDF", icon: "<svg></svg>", document: true },
  ],
  actions: [{ name: "open-tab", label: "Open in a new tab" }],
});

const appearance = () => document.querySelector<HTMLElement>('[data-swa-panel="appearance"]')!;
const button = (text: string) => [...document.querySelectorAll<HTMLButtonElement>(".swa-dialog button")].find((one) => one.textContent === text)!;
const look = (name: string) => appearance().querySelector<HTMLElement>(`[data-swa-look="${name}"]`)!;
const segment = (name: string) => [...appearance().querySelectorAll<HTMLButtonElement>(".swa-segment")].find((one) => one.textContent === name)!;

/** The window opened on the Appearance tab, its look picked */
async function opened(name: string, store: { canSave: boolean; confirm: (question: string) => Promise<boolean> } = { canSave: true, confirm: async () => true }) {
  const saved: unknown[] = [];
  new SettingsWindow(document).open(
    mediaTabs(input(), async (settings) => void saved.push(settings)),
    store,
  );
  document.querySelector<HTMLButtonElement>('.swa-dialog-tab[data-swa-tab="appearance"]')!.click();
  segment(name).click();
  await drawnUntil(() => !look(name.toLowerCase()).hidden);
  return saved;
}

describe("the card's and the link's editors", () => {
  it("hide a card's part by its ×, the focus on its chip; show it again by the chip, the focus on it; Save keeps the card", async () => {
    const saved = await opened("Card");
    const card = look("card");
    const chips = () => [...card.querySelectorAll('[data-swa-place="off"] [data-swa-field]')].map((one) => one.getAttribute("data-swa-field"));
    const item = (field: string) => card.querySelector<HTMLElement>(`.swa-sample-item[data-swa-field="${field}"]`);
    // (The default card: its icon shown, its size and date not)
    expect(chips()).toEqual(["size", "modified"]);
    item("icon")!.querySelector<HTMLButtonElement>(".swa-sample-remove")!.click();
    await drawnUntil(() => chips().length === 3);
    expect(chips()).toEqual(["icon", "size", "modified"]);
    await drawnUntil(() => document.activeElement === card.querySelector('[data-swa-place="off"] [data-swa-field="icon"]'));
    expect(button("Save").disabled).toBe(false);
    card.querySelector<HTMLButtonElement>('[data-swa-place="off"] [data-swa-field="modified"]')!.dispatchEvent(new MouseEvent("click", { detail: 0, bubbles: true }));
    await drawnUntil(() => item("modified"));
    await drawnUntil(() => document.activeElement === item("modified"));
    // (A part chosen: its name and × shown, Esc lets it go)
    item("modified")!.click();
    await drawnUntil(() => item("modified")!.getAttribute("aria-current") === "true");
    item("modified")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await drawnUntil(() => item("modified")!.getAttribute("aria-current") === null);
    button("Save").click();
    await drawnUntil(() => saved.length === 1);
    expect((saved[0] as { card: { fields: string[] } }).card.fields).toEqual(["name", "modified"]);
    await drawnUntil(() => !document.querySelector(".swa-dialog"));
  });

  it("hide and show a link's icon; Cancel keeps nothing, Esc with changes asks first and stays where told no", async () => {
    const asked: string[] = [];
    let answer = false;
    const saved = await opened("Link", { canSave: true, confirm: async (question) => (asked.push(question), answer) });
    const link = look("link");
    const icon = () => link.querySelector<HTMLElement>('.swa-sample-item[data-swa-field="icon"]');
    icon()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true, cancelable: true }));
    await drawnUntil(() => !icon());
    await drawnUntil(() => document.activeElement === link.querySelector('[data-swa-place="off"] [data-swa-field="icon"]'));
    await drawnUntil(() => !button("Save").disabled);
    // Esc: asked, told no, still open
    document.querySelector(".swa-settings-window")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await drawnUntil(() => asked.length === 1);
    expect(asked).toEqual(["Close the settings without saving your changes?"]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(document.querySelector(".swa-dialog")).not.toBeNull();
    // Shown again by its chip: nothing changed any more, Esc closes unasked
    link.querySelector<HTMLButtonElement>('[data-swa-place="off"] [data-swa-field="icon"]')!.dispatchEvent(new MouseEvent("click", { detail: 0, bubbles: true }));
    await drawnUntil(() => icon());
    await drawnUntil(() => button("Save").disabled);
    icon()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true, cancelable: true }));
    await drawnUntil(() => !icon());
    // Cancel: closed unasked, nothing saved
    button("Cancel").click();
    await drawnUntil(() => !document.querySelector(".swa-dialog"));
    expect([saved, asked.length]).toEqual([[], 1]);
  });

  it("the Files tab: a type's own choice said in its row and saved; the Appearance tab's label followed by Save", async () => {
    const saved = await opened("Preview");
    // A preview's label: its All files row open, a property shown by its chip: Save on
    const preview = look("preview");
    const allRow = preview.querySelector<HTMLElement>('[data-swa-row-type="*"]')!;
    if (allRow.querySelector(".swa-type-head")!.getAttribute("aria-expanded") !== "true") allRow.querySelector<HTMLButtonElement>(".swa-type-head")!.click();
    const chip = () => allRow.querySelector<HTMLButtonElement>('[data-swa-place="off"] [data-swa-field="size"]');
    await drawnUntil(() => chip());
    chip()!.dispatchEvent(new MouseEvent("click", { detail: 0, bubbles: true }));
    await drawnUntil(() => !button("Save").disabled);
    // Files: a type's row opened, its own view picked: said in its row as it is closed
    document.querySelector<HTMLButtonElement>('.swa-dialog-tab[data-swa-tab="assets"]')!.click();
    const files = document.querySelector<HTMLElement>('[data-swa-panel="assets"]')!;
    const row = () => files.querySelector<HTMLElement>('.swa-file-types [data-swa-row-type="pdf"]')!;
    row().querySelector<HTMLButtonElement>(".swa-type-head")!.click();
    const select = await drawnUntil(() => row().querySelector<HTMLSelectElement>('select[aria-label="PDF: shown as"]'));
    select.value = "card";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    row().querySelector<HTMLButtonElement>(".swa-type-head")!.click();
    await drawnUntil(() => row().querySelector(".swa-type-summary")?.textContent === "Shown as Card");
    expect(document.activeElement).toBe(row().querySelector(".swa-type-head"));
    button("Save").click();
    await drawnUntil(() => saved.length === 1);
    const settings = saved[0] as { views: { types: object }; preview: { labels: { default: { below: { field: string; on: boolean }[] } } } };
    expect(settings.views.types).toEqual({ pdf: "card" });
    expect(settings.preview.labels.default.below.find((part) => part.field === "size")).toEqual({ field: "size", on: true });
  });
});
