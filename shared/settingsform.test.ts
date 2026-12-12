import { describe, expect, it, vi } from "vitest";
import { SettingsForm } from "./settingsform.ts";

describe("a settings dialog's form", () => {
  it("closes at once where nothing changed, asks where something did, and never while it saves", async () => {
    let changed = false;
    const ask = vi.fn(async () => false);
    const form = new SettingsForm({ changed: () => changed, question: "Close?", ask, failed: () => undefined });
    expect(await form.dismiss()).toBe(true);
    changed = true;
    expect(await form.dismiss()).toBe(false);
    expect(ask).toHaveBeenCalledWith("Close?");
    let done = () => {};
    const saved = form.save(() => new Promise<void>((resolve) => (done = resolve)));
    expect(form.saving.value).toBe(true);
    expect(await form.dismiss()).toBe(false);
    // (A second save while one runs: none)
    expect(await form.save(async () => undefined)).toBe(false);
    done();
    expect(await saved).toBe(true);
    expect(form.saving.value).toBe(false);
  });

  it("tells a save that failed and leaves the form as it was", async () => {
    const failed = vi.fn();
    const form = new SettingsForm({ changed: () => true, question: "Close?", ask: async () => true, failed });
    expect(
      await form.save(async () => {
        throw new Error("read-only");
      }),
    ).toBe(false);
    expect(failed).toHaveBeenCalledWith(new Error("read-only"));
    expect(form.saving.value).toBe(false);
  });
});
