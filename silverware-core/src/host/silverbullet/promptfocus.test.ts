// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { answeredKeepingFocus } from "./promptfocus.ts";

afterEach(() => document.body.replaceChildren());

/** A button of ours focused, and SilverBullet's prompt as 3.0.0 shows it: its field focused, gone before it answers */
function asked(answer: (field: HTMLInputElement) => void = (field) => field.remove()): { button: HTMLButtonElement; prompt: () => Promise<boolean> } {
  const button = document.createElement("button");
  document.body.append(button);
  button.focus();
  const prompt = async () => {
    const field = document.createElement("input");
    document.body.append(field);
    field.focus();
    await Promise.resolve();
    answer(field);
    return true;
  };
  return { button, prompt };
}

describe("A prompt of the host's answered", () => {
  it("gives the focus back where it was, the prompt leaving it at nothing", async () => {
    const { button, prompt } = asked();
    expect(await answeredKeepingFocus(prompt)).toBe(true);
    expect(document.activeElement).toBe(button);
  });

  it("leaves it where the answer put it", async () => {
    const other = document.createElement("textarea");
    document.body.append(other);
    const { prompt } = asked((field) => {
      other.focus();
      field.remove();
    });
    await answeredKeepingFocus(prompt);
    expect(document.activeElement).toBe(other);
  });

  it("gives none back to what went meanwhile, nor where nothing had it", async () => {
    const { button, prompt } = asked((field) => {
      button.remove();
      field.remove();
    });
    await answeredKeepingFocus(prompt);
    expect(document.activeElement).toBe(document.body);
    (document.activeElement as HTMLElement).blur();
    const nothing = asked();
    nothing.button.blur();
    await answeredKeepingFocus(nothing.prompt);
    expect(document.activeElement).toBe(document.body);
  });

  it("gives it back where the prompt fails too", async () => {
    const { button } = asked();
    const failing = async () => {
      const field = document.createElement("input");
      document.body.append(field);
      field.focus();
      field.remove();
      throw new Error("refused");
    };
    await expect(answeredKeepingFocus(failing)).rejects.toThrow("refused");
    expect(document.activeElement).toBe(button);
  });
});
