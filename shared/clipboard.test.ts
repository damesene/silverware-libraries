// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { writingClipboard, writeClipboard } from "./clipboard.ts";

describe("writeClipboard", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete (navigator as { clipboard?: unknown }).clipboard;
    delete (document as { execCommand?: unknown }).execCommand;
  });

  it("writes with the Clipboard API where the page has it", async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    await writeClipboard(document, "a\tb");
    expect(writeText).toHaveBeenCalledWith("a\tb");
  });

  it("copies with the copy command without it (a page over http), text and HTML, the focus kept", async () => {
    const data: Record<string, string> = {};
    const button = document.body.appendChild(document.createElement("button"));
    button.focus();
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      value: (command: string) => {
        const event = new Event("copy", { bubbles: true, cancelable: true });
        Object.defineProperty(event, "clipboardData", { value: { setData: (type: string, value: string) => (data[type] = value) } });
        document.activeElement!.dispatchEvent(event);
        return command === "copy";
      },
    });
    await writeClipboard(document, "a\tb", "<table></table>");
    expect(data).toEqual({ "text/plain": "a\tb", "text/html": "<table></table>" });
    expect(document.activeElement).toBe(button);
    expect(document.querySelector("textarea")).toBeNull();
    // An empty text (nothing selected in the field): still this copy's, whatever else listens
    const other = vi.fn();
    window.addEventListener("copy", (e) => !writingClipboard() && other(e), true);
    await writeClipboard(document, "");
    expect(data["text/plain"]).toBe("");
    expect(other).not.toHaveBeenCalled();
    // The Clipboard API refusing: the copy command instead
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async () => Promise.reject(new Error("not focused")) } });
    await writeClipboard(document, "c");
    expect(data["text/plain"]).toBe("c");
    delete (navigator as { clipboard?: unknown }).clipboard;
    // The browser refusing: an error to show
    Object.defineProperty(document, "execCommand", { configurable: true, value: () => false });
    await expect(writeClipboard(document, "x")).rejects.toThrow("the browser did not copy");
    button.remove();
  });

  it("puts the document's selection back with the focus (an editor's caret in a contenteditable kept)", async () => {
    const editor = document.body.appendChild(document.createElement("div"));
    editor.contentEditable = "true";
    editor.textContent = "Hello there";
    editor.focus();
    const caret = document.createRange();
    caret.setStart(editor.firstChild!, 5);
    caret.collapse(true);
    getSelection()!.removeAllRanges();
    getSelection()!.addRange(caret);
    Object.defineProperty(document, "execCommand", { configurable: true, value: () => true });
    await writeClipboard(document, "copied");
    const now = getSelection()!;
    expect([now.rangeCount, now.anchorNode, now.anchorOffset]).toEqual([1, editor.firstChild, 5]);
    editor.remove();
  });
});
