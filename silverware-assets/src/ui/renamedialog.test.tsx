// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { drawnUntil } from "../../../shared/testing/drawn.ts";
import { overlays } from "silverware-core";
import { DIALOG_LOOK } from "./dialoglook.ts";
import { openRenameDialog, type RenameResult } from "./renamedialog.tsx";

afterEach(() => document.body.replaceChildren());

describe("the Rename dialog", () => {
  it("gives a file of the web a title alone, said why; Esc gives nothing back", async () => {
    const given: (RenameResult | undefined)[] = [];
    const dialogs = overlays.dialogs(document, DIALOG_LOOK);
    openRenameDialog(dialogs, { of: "embed", title: "", untitled: "cat.png", why: "A file of the web: its name is the site's." }, (result) => given.push(result));
    const dialog = document.querySelector<HTMLElement>(".swa-rename-window")!;
    expect(dialog.querySelector('input[aria-label="File name"]')).toBeNull();
    expect(dialog.textContent).toContain("A file of the web: its name is the site's.");
    const title = dialog.querySelector<HTMLInputElement>('input[aria-label="Title"]')!;
    // A title that cannot be written: said, Save refused
    title.value = "a | b";
    title.dispatchEvent(new Event("input", { bubbles: true }));
    await drawnUntil(() => dialog.querySelector<HTMLButtonElement>(".swa-dialog-save")!.disabled);
    expect(dialog.textContent).toContain("This title cannot be written: a title holds none of |.");
    title.value = "  A cat ";
    title.dispatchEvent(new Event("input", { bubbles: true }));
    await drawnUntil(() => !dialog.querySelector<HTMLButtonElement>(".swa-dialog-save")!.disabled);
    dialog.querySelector<HTMLButtonElement>(".swa-dialog-save")!.click();
    expect(given).toEqual([{ title: "A cat" }]);
    openRenameDialog(dialogs, { of: "embed", title: "", untitled: "cat.png", why: "A file of the web: its name is the site's." }, (result) => given.push(result));
    document.querySelector(".swa-rename-window")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await expect.poll(() => given.length).toBe(2);
    expect(given[1]).toBeUndefined();
  });

  it("keeps a name refused in its field, with why, Save off; the title as the name; Enter saves; a late listing after it closed draws nothing", async () => {
    const given: (RenameResult | undefined)[] = [];
    const dialogs = overlays.dialogs(document, DIALOG_LOOK);
    let list: (paths: readonly string[]) => void = () => undefined;
    const input = { of: "embed" as const, title: "", untitled: "a.png", file: { path: "Notes/a.png", paths: () => new Promise<readonly string[]>((resolve) => (list = resolve)) } };
    openRenameDialog(dialogs, input, (result) => given.push(result));
    const dialog = document.querySelector<HTMLElement>(".swa-rename-window")!;
    const name = dialog.querySelector<HTMLInputElement>('input[aria-label="File name"]')!;
    const save = () => dialog.querySelector<HTMLButtonElement>(".swa-dialog-save")!;
    const note = () => [...dialog.querySelectorAll(".swa-rename-note")].at(-1)!.textContent;
    // (The title's field focused as it opens; the name's folder and extension shown, not edited)
    expect(document.activeElement).toBe(dialog.querySelector('input[aria-label="Title"]'));
    expect(name.value).toBe("a");
    const type = (field: HTMLInputElement, text: string) => {
      field.value = text;
      field.dispatchEvent(new Event("input", { bubbles: true }));
    };
    // The space's files still read: said, Save off
    type(name, "b");
    await drawnUntil(() => note() === "Looking at the space's files…");
    expect(save().disabled).toBe(true);
    list(["Notes/a.png", "Notes/b.png"]);
    // Another file's name: refused with why, kept as typed
    await drawnUntil(() => note() === 'Not renamed: "Notes/b.png" is another file.');
    expect([name.value, name.hasAttribute("aria-invalid"), save().disabled]).toEqual(["b", true, true]);
    // One SilverBullet refuses: why, kept
    type(name, "b#c");
    await drawnUntil(() => note()!.startsWith("Not renamed: "));
    expect([name.value, save().disabled]).toEqual(["b#c", true]);
    // The title as the name
    type(dialog.querySelector<HTMLInputElement>('input[aria-label="Title"]')!, "A lake");
    const fromTitle = dialog.querySelector<HTMLButtonElement>(".swa-rename-from-title")!;
    await drawnUntil(() => !fromTitle.disabled);
    fromTitle.click();
    await drawnUntil(() => name.value === "A lake" && !save().disabled);
    expect(document.activeElement).toBe(name);
    // Enter in a field saves
    name.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    expect(given).toEqual([{ title: "A lake", path: "Notes/A lake.png" }]);
    // A listing coming after it closed: nothing drawn, nothing given again
    let late: (paths: readonly string[]) => void = () => undefined;
    openRenameDialog(dialogs, { ...input, file: { ...input.file, paths: () => new Promise<readonly string[]>((resolve) => (late = resolve)) } }, (result) => given.push(result));
    document.querySelector<HTMLButtonElement>(".swa-rename-window .swa-dialog-cancel")!.click();
    late(["Notes/a.png"]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(given).toEqual([{ title: "A lake", path: "Notes/A lake.png" }, undefined]);
    expect(document.querySelector(".swa-rename-window")).toBeNull();
  });
});
