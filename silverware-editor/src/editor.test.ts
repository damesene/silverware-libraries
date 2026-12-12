// @vitest-environment jsdom
// Silverware Editor: the stand-in (a `<textarea>`) and the CodeMirror editor, both one `TextEditor` (the keys' names:
// shared/keys.test.ts); the editing surfaces found. CodeMirror is imported here from vendor.ts (in SilverBullet it is a file beside the
// bundle, loaded when idle).
import { afterEach, describe, expect, it, vi } from "vitest";
import { COMPANION_ATTRIBUTE, COMPANION_LOOK_MS, editorsOf, textareaEditor, type TextEditor } from "../../shared/editor.ts";
import { codeMirrorEditor, highlightCode } from "./codemirror.ts";
import * as cm from "./vendor.ts";
import { forceParsing } from "@codemirror/language";
import { surfaces } from "silverware-core";
import { provideSurfaces } from "../../silverware-core/src/surfaces.ts";

/**
 * A CodeMirror editor made as the module makes it, its text parsed whole before a test reads what it draws: CodeMirror
 * parses within a time budget and the rest a moment later, drawing again then, and a loaded machine (every test file at
 * once) left the last lines drawn as written as a test read them
 */
function parsedEditor(...args: Parameters<typeof codeMirrorEditor>): ReturnType<typeof codeMirrorEditor> {
  const editor = codeMirrorEditor(...args);
  const view = cm.EditorView.findFromDOM(editor.element.shadowRoot!.querySelector<HTMLElement>(".cm-editor")!);
  // (Found always: a test reading its drawing unparsed would pass or fail by the machine's load)
  if (!view) throw new Error("the editor's view was not found to parse its text");
  forceParsing(view, view.state.doc.length, 60_000);
  return editor;
}

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

const key = (init: KeyboardEventInit) => new KeyboardEvent("keydown", init);

/** The same checks for both editors: a `TextEditor` either way */
function behaves(name: string, make: (options: Parameters<typeof textareaEditor>[1]) => TextEditor) {
  describe(name, () => {
    it("holds its text and selection, a range replaced, read-only, its keys first, changes told", () => {
      const changes: string[] = [];
      const done = vi.fn(() => true);
      const editor = make({ text: "Hello world", className: "my-field", label: "A field", selection: { from: 6, to: 11 }, keys: { "Mod-Enter": done }, onChange: (text) => changes.push(text) });
        expect(editor.element.classList.contains("my-field")).toBe(true);
      expect(editor.getText()).toBe("Hello world");
      expect(editor.getSelection()).toMatchObject({ from: 6, to: 11 });
      editor.replaceRange(6, 11, "there");
      expect(editor.getText()).toBe("Hello there");
      expect(changes.at(-1)).toBe("Hello there");
      editor.setText("Other");
      expect(editor.getText()).toBe("Other");
      editor.setSelection(0, 2);
      expect(editor.getSelection()).toMatchObject({ from: 0, to: 2 });
      editor.readOnly = true;
      expect(editor.readOnly).toBe(true);
      editor.readOnly = false;
      // A key of the plugin's, its press kept from the page's editor
      const outside = vi.fn();
      document.body.addEventListener("keydown", outside);
      const target = editor.element.matches("textarea") ? editor.element : editor.element.shadowRoot!.querySelector(".cm-content")!;
      target.dispatchEvent(key({ key: "Enter", ctrlKey: true, bubbles: true, cancelable: true }));
      expect(done).toHaveBeenCalled();
      expect(outside).not.toHaveBeenCalled();
      editor.destroy();
    });
  });
}

behaves("the stand-in (a <textarea>)", (options) => textareaEditor(document, options));
behaves("the CodeMirror editor", (options) => parsedEditor(cm, document, options, { made: () => undefined, gone: () => undefined }));

describe("the CodeMirror editor's own", () => {
  const make = (options: Partial<Parameters<typeof codeMirrorEditor>[2]> = {}) =>
    parsedEditor(cm, document, { text: "", ...options }, { made: () => undefined, gone: () => undefined });
  const content = (editor: TextEditor) => editor.element.shadowRoot!.querySelector<HTMLElement>(".cm-content")!;

  it("keeps the text a plugin puts in out of its history: undone, it stays", () => {
    const editor = make();
    editor.setText("Read from the page");
    content(editor).dispatchEvent(key({ key: "z", ctrlKey: true, bubbles: true, cancelable: true }));
    expect(editor.getText()).toBe("Read from the page");
    editor.destroy();
  });

  it("lets a key of the plugin's that it did not take through to its own keys", () => {
    const enter = vi.fn(() => false);
    const editor = make({ text: "- one", keys: { Enter: enter } });
    content(editor).dispatchEvent(key({ key: "Enter", bubbles: true, cancelable: true }));
    expect(enter).toHaveBeenCalled();
    expect(editor.getText()).toBe("- one\n- ");
    editor.destroy();
  });
});

describe("an editor left", () => {
  it("is told so once the companion that had the focus is taken away (no focus event tells it)", async () => {
    // (Fake timers: the editor's look at where the focus is, every COMPANION_LOOK_MS, comes as the test moves the time)
    vi.useFakeTimers();
    const left = vi.fn();
    const editor = textareaEditor(document, { text: "x", onBlur: left });
    const companion = document.createElement("div");
    companion.setAttribute(COMPANION_ATTRIBUTE, "");
    const search = companion.appendChild(document.createElement("input"));
    document.body.append(editor.element, companion);
    editor.focus();
    search.focus();
    companion.remove();
    await vi.advanceTimersByTimeAsync(COMPANION_LOOK_MS);
    expect(left).toHaveBeenCalledTimes(1);
    editor.destroy();
  });

  it("is told so once the focus is out of it and of what acts on it (a toolbar's popup), not as it goes there or comes back", () => {
    const left = vi.fn();
    const editor = textareaEditor(document, { text: "x", onBlur: left });
    const companion = document.createElement("div");
    companion.setAttribute(COMPANION_ATTRIBUTE, "");
    const search = companion.appendChild(document.createElement("input"));
    const elsewhere = document.createElement("input");
    document.body.append(editor.element, companion, elsewhere);
    editor.focus();
    search.focus();
    expect(left).not.toHaveBeenCalled();
    editor.focus();
    search.focus();
    elsewhere.focus();
    expect(left).toHaveBeenCalledTimes(1);
    editor.focus();
    elsewhere.focus();
    expect(left).toHaveBeenCalledTimes(2);
    editor.destroy();
  });
});

describe("the CodeMirror editor's live preview", () => {
  const make = (text: string, selection = 0, readOnly = false) => {
    const editor = parsedEditor(cm, document, { text, selection, readOnly }, { made: () => undefined, gone: () => undefined });
    const root = editor.element.shadowRoot!;
    const lines = () => [...root.querySelectorAll(".cm-line")].map((line) => line.textContent);
    return { editor, root, lines };
  };

  it("says it shows the markdown as rendered, the stand-in not", () => {
    expect(make("x").editor.preview).toBe(true);
    expect(textareaEditor(document, { text: "x" }).preview).toBe(false);
  });

  it("hides the marks away from the selection, shows those it touches", () => {
    const { editor, lines } = make("x\n# Title\nsome **bold**, *it* and `code`\n[text](https://a.b) and [[Page]], [[Page|alias]]", 0);
    expect(lines()).toEqual(["x", "Title", "some bold, it and code", "text and Page, alias"]);
    editor.setSelection(25);
    expect(lines()[2]).toBe("some bold, *it* and code");
    editor.setSelection(9);
    expect(lines()[1]).toBe("# Title");
    editor.destroy();
  });

  it("draws a hashtag as SilverBullet does, as written; none in code, a URL or a heading's mark", () => {
    const { editor, root } = make("x\nA #tag and #<two words>, `#code`, https://a.b/#frag\n# Title #inner\n```\n#fenced\n```", 0);
    expect([...root.querySelectorAll(".swe-hashtag")].map((tag) => tag.textContent)).toEqual(["#tag", "#<two words>", "#inner"]);
    editor.destroy();
  });

  it("draws a task's checkbox, toggling it, a done task struck through, a bullet for a list's mark", () => {
    const { editor, root, lines } = make("x\n- [ ] open\n- [x] done\n* item", 0);
    // (A bullet and a box each with the space after it, in its room)
    expect(lines()).toEqual(["x", "•open", "•done", "•item"]);
    const boxes = [...root.querySelectorAll<HTMLInputElement>("input.swe-checkbox")];
    expect(boxes.map((box) => box.checked)).toEqual([false, true]);
    expect(root.querySelector(".swe-task-done")?.textContent).toBe("done");
    boxes[0]!.click();
    expect(editor.getText()).toBe("x\n- [x] open\n- [x] done\n* item");
    expect(editor.getSelection()).toEqual({ from: 0, to: 0, backward: false });
    editor.destroy();
  });

  it("hangs a list's next lines after its columns, as the page's: its indent (a tab to its stop), its mark and the space after it, a task's box", () => {
    const { editor, root } = make("x\n- item\n1. first\n- [ ] top\n  - [ ] nested\n1. [ ] numbered\n\t- [ ] tabbed", 0);
    const hangs = [...root.querySelectorAll<HTMLElement>(".cm-line.swe-list-line")].map((line) => line.style.getPropertyValue("--swe-list-hang"));
    expect(hangs).toEqual([2, 3, 6, 8, 7, 10].map((columns) => `calc(${columns} * var(--editor-column, 1ch))`));
    editor.destroy();
  });

  it("draws an embed where its plugin draws it, its markdown where the caret is (its drawing ended); another embed as written", () => {
    const ended: string[] = [];
    const embed = (markdown: string) => {
      const name = /[\w-]+\.png/.exec(markdown)?.[0];
      return name
        ? {
            key: markdown,
            draw: (container: HTMLElement, signal: AbortSignal) => {
              const picture = container.ownerDocument.createElement("img");
              picture.className = "test-picture";
              picture.setAttribute("src", `/files/${name}`);
              container.append(picture);
              signal.addEventListener("abort", () => ended.push(name));
            },
          }
        : undefined;
    };
    const editor = parsedEditor(cm, document, { text: "x\n![[photo.png|A|40]] and ![B](other.png)\n![[file.pdf]]", selection: 0, drawing: { embed } }, { made: () => undefined, gone: () => undefined });
    const root = editor.element.shadowRoot!;
    const pictures = () => [...root.querySelectorAll<HTMLImageElement>(".swe-embed > img")].map((one) => one.getAttribute("src"));
    expect(pictures()).toEqual(["/files/photo.png", "/files/other.png"]);
    expect(root.querySelectorAll(".cm-line")[2]!.textContent).toBe("![[file.pdf]]");
    editor.setSelection(4);
    expect(pictures()).toEqual(["/files/other.png"]);
    expect(ended).toEqual(["photo.png"]);
    expect(root.querySelectorAll(".cm-line")[1]!.textContent).toContain("![[photo.png|A|40]]");
    editor.destroy();
  });

  it("keeps an embed and a table drawn beside the caret a press put there (`keepsDrawn`), until the caret moves or the text changes", () => {
    const embed = (markdown: string) => (markdown.includes(".png") ? { key: markdown, draw: (container: HTMLElement) => container.append(Object.assign(container.ownerDocument.createElement("img"), { className: "test-picture" })) } : undefined);
    const text = "x\n\n![[photo.png|A|40]]\n\n| H |\n| --- |\n| 1 |";
    const atEmbed = text.indexOf("\n\n| H");
    const open = (selection: number, keepsDrawn?: boolean) => parsedEditor(cm, document, { text, selection, drawing: { embed }, ...(keepsDrawn ? { keepsDrawn } : {}) }, { made: () => undefined, gone: () => undefined });
    const shown = (editor: ReturnType<typeof open>) => [...editor.element.shadowRoot!.querySelectorAll(".cm-line")].map((line) => line.textContent).filter(Boolean);
    // (Without it, the caret beside them shows their markdown)
    const plain = open(atEmbed);
    expect(shown(plain)).toContain("![[photo.png|A|40]]");
    plain.destroy();
    const kept = open(atEmbed, true);
    expect(shown(kept).some((line) => line!.includes("![["))).toBe(false);
    // (Set again where it is, as a field focused sets it: still kept)
    kept.setSelection(atEmbed);
    expect(shown(kept).some((line) => line!.includes("![["))).toBe(false);
    kept.setSelection(atEmbed - 1);
    expect(shown(kept)).toContain("![[photo.png|A|40]]");
    kept.setSelection(atEmbed);
    expect(shown(kept)).toContain("![[photo.png|A|40]]");
    kept.destroy();
    const table = open(text.length, true);
    expect(shown(table)).not.toContain("| H |");
    table.destroy();
    // (A Backspace beside it takes it whole, no character of its hidden markdown; a caret put inside its markdown
    // shows it)
    const erased = open(atEmbed, true);
    erased.element.shadowRoot!.querySelector<HTMLElement>(".cm-content")!.dispatchEvent(key({ key: "Backspace", bubbles: true, cancelable: true }));
    expect(erased.getText()).toBe(text.replace("![[photo.png|A|40]]", ""));
    erased.destroy();
    // (A Delete before it alike)
    const before = open(text.indexOf("![["), true);
    before.element.shadowRoot!.querySelector<HTMLElement>(".cm-content")!.dispatchEvent(key({ key: "Delete", bubbles: true, cancelable: true }));
    expect(before.getText()).toBe(text.replace("![[photo.png|A|40]]", ""));
    before.destroy();
    // (A table kept drawn: a Backspace beside it shows its markdown, nothing taken; the next one is a character's)
    const kept2 = open(text.length, true);
    kept2.element.shadowRoot!.querySelector<HTMLElement>(".cm-content")!.dispatchEvent(key({ key: "Backspace", bubbles: true, cancelable: true }));
    expect(kept2.getText()).toBe(text);
    expect(shown(kept2)).toContain("| H |");
    kept2.element.shadowRoot!.querySelector<HTMLElement>(".cm-content")!.dispatchEvent(key({ key: "Backspace", bubbles: true, cancelable: true }));
    expect(kept2.getText()).toBe(text.slice(0, -1));
    kept2.destroy();
    // (A word's deletion alike, and a Delete before it)
    const word = open(text.length, true);
    word.element.shadowRoot!.querySelector<HTMLElement>(".cm-content")!.dispatchEvent(key({ key: "Backspace", ctrlKey: true, bubbles: true, cancelable: true }));
    expect(word.getText()).toBe(text);
    word.destroy();
    const tableAt = text.indexOf("| H");
    const ahead = open(tableAt, true);
    ahead.element.shadowRoot!.querySelector<HTMLElement>(".cm-content")!.dispatchEvent(key({ key: "Delete", bubbles: true, cancelable: true }));
    expect(ahead.getText()).toBe(text);
    ahead.destroy();
    const inside = open(text.indexOf("|A|"), true);
    expect(shown(inside)).toContain("![[photo.png|A|40]]");
    inside.destroy();
    const tableShown = open(text.length);
    expect(shown(tableShown)).toContain("| H |");
    tableShown.destroy();
  });

  it("draws a link's icon before it where the plugin draws one, its markdown the link's to edit", () => {
    const drawn: string[] = [];
    const linkIcon = (markdown: string) =>
      markdown.includes(".pdf")
        ? {
            key: markdown,
            interactive: true,
            draw: (container: HTMLElement, _signal: AbortSignal, edit?: { replace(markdown: string): boolean }) => {
              drawn.push(markdown);
              const icon = Object.assign(container.ownerDocument.createElement("button"), { className: "test-icon" });
              icon.addEventListener("click", () => edit?.replace("![[a.pdf]]"));
              container.append(icon);
            },
          }
        : undefined;
    const editor = parsedEditor(cm, document, { text: "x\n[[a.pdf]] and [[Page]] and [doc](b.pdf)", selection: 0, drawing: { linkIcon } }, { made: () => undefined, gone: () => undefined });
    const root = editor.element.shadowRoot!;
    expect(drawn).toEqual(["[[a.pdf]]", "[doc](b.pdf)"]);
    expect(root.querySelectorAll(".swe-embed .test-icon")).toHaveLength(2);
    // (Each in its link's colour: a wiki link's, a markdown link's)
    expect([...root.querySelectorAll(".swe-link-lead")].map((lead) => lead.classList.contains("swe-link-lead-wiki"))).toEqual([true, false]);
    // (The link's text still shown after its icon)
    expect(root.querySelectorAll(".cm-line")[1]!.textContent).toBe("a.pdf and Page and doc");
    root.querySelector<HTMLElement>(".test-icon")!.click();
    expect(editor.getText()).toBe("x\n![[a.pdf]] and [[Page]] and [doc](b.pdf)");
    editor.destroy();
  });

  it("draws after a link's text what the plugin draws there (a file's menu's arrow), its markdown the link's to edit", () => {
    const linkAfter = (markdown: string) =>
      markdown.includes(".pdf")
        ? {
            key: `${markdown}\nafter`,
            interactive: true,
            draw: (container: HTMLElement, _signal: AbortSignal, edit?: { replace(markdown: string): boolean }) => {
              const arrow = Object.assign(container.ownerDocument.createElement("span"), { className: "test-after", textContent: "▾" });
              arrow.addEventListener("click", () => edit?.replace("![[a.pdf]]"));
              container.append(arrow);
            },
          }
        : undefined;
    const editor = parsedEditor(cm, document, { text: "x\n[[a.pdf]] and [[Page]]", selection: 0, drawing: { linkAfter } }, { made: () => undefined, gone: () => undefined });
    const root = editor.element.shadowRoot!;
    expect(root.querySelectorAll(".test-after")).toHaveLength(1);
    // (After the link's text, before what follows it)
    expect(root.querySelectorAll(".cm-line")[1]!.textContent).toBe("a.pdf▾ and Page");
    // Its edit: the link's markdown, the one before the widget, replaced
    root.querySelector<HTMLElement>(".test-after")!.click();
    expect(editor.getText()).toBe("x\n![[a.pdf]] and [[Page]]");
    editor.destroy();
  });

  // (An Alt+press is left to CodeMirror, which places the caret by the pointer: jsdom lays nothing out, the UI tests hold it)
  it("follows a link by what is drawn before it as a part of it (a file's icon, no presses of its own), as by its text", () => {
    const opened: string[] = [];
    const linkIcon = (markdown: string) => ({ key: markdown, draw: (container: HTMLElement) => void container.append(Object.assign(container.ownerDocument.createElement("span"), { className: "test-icon", textContent: "▣" })) });
    const editor = parsedEditor(cm, document, { text: "x\n[[a.pdf]] and more", selection: 0, drawing: { linkIcon }, openLink: (markdown) => opened.push(markdown) }, { made: () => undefined, gone: () => undefined });
    const root = editor.element.shadowRoot!;
    root.querySelector(".test-icon")!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
    expect([opened, editor.getSelection().from]).toEqual([["[[a.pdf]]"], 0]);
    editor.destroy();
  });

  it("follows a link pressed where its user does (a new tab by Ctrl or the middle button), the caret not moved", () => {
    const opened: [string, boolean][] = [];
    const editor = parsedEditor(cm, document, { text: "x\n[[Notes|My notes]] and [site](https://example.com)", selection: 0, openLink: (markdown, how) => opened.push([markdown, how.newTab]) }, { made: () => undefined, gone: () => undefined });
    const root = editor.element.shadowRoot!;
    const press = (selector: string, init: MouseEventInit) => root.querySelector(selector)!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, ...init }));
    press(".swe-wiki-link", { button: 0 });
    press(".swe-link", { button: 0, ctrlKey: true });
    press(".swe-wiki-link", { button: 1 });
    expect(opened).toEqual([
      ["[[Notes|My notes]]", false],
      ["[site](https://example.com)", true],
      ["[[Notes|My notes]]", true],
    ]);
    expect(editor.getSelection().from).toBe(0);
    // (A double press's second press follows it no more)
    press(".swe-wiki-link", { button: 0, detail: 2 });
    expect(opened).toHaveLength(3);
    editor.destroy();
  });

  it("draws a URL of its own as a link, an autolink's brackets hidden, followed as the markdown link it stands for", () => {
    const opened: string[] = [];
    const editor = parsedEditor(cm, document, { text: "x\nsee https://a.b/c and <https://x.y>", selection: 0, openLink: (markdown) => opened.push(markdown) }, { made: () => undefined, gone: () => undefined });
    const root = editor.element.shadowRoot!;
    expect([...root.querySelectorAll(".cm-line")].map((line) => line.textContent)).toEqual(["x", "see https://a.b/c and https://x.y"]);
    const links = [...root.querySelectorAll(".swe-link")];
    expect(links.map((one) => one.textContent)).toEqual(["https://a.b/c", "https://x.y"]);
    for (const one of links) one.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
    expect(opened).toEqual(["[https://a.b/c](https://a.b/c)", "[https://x.y](https://x.y)"]);
    editor.destroy();
  });

  it("takes no address without its scheme for a link, nor a URL in a link's text for one of its own", () => {
    const opened: string[] = [];
    const editor = parsedEditor(cm, document, { text: "x\nsee www.a.b, bob@a.b and [see *https://a.b*](Other)", selection: 0, openLink: (markdown) => opened.push(markdown) }, { made: () => undefined, gone: () => undefined });
    const root = editor.element.shadowRoot!;
    const links = [...root.querySelectorAll(".swe-link")];
    expect(links.map((one) => one.textContent)).toEqual(["see https://a.b"]);
    // (The URL's own element in the link's text)
    const url = [...links[0]!.querySelectorAll("*")].find((one) => one.textContent === "https://a.b")!;
    url.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
    expect(opened).toEqual(["[see *https://a.b*](Other)"]);
    editor.destroy();
  });

  it("picks a code block's language by its info's first word exactly, a tag's data block YAML", () => {
    expect(["cs", "C#", "python title=x", "text", "jsonc", "context", "#task"].map((info) => cm.codeLanguage(info)?.name ?? null)).toEqual(["csharp", "csharp", "python", null, null, null, "yaml"]);
  });

  it("highlights a code's text for another plugin as its code blocks are: its parts in order, each in its token's look; none of a language it does not know", async () => {
    const parts = (await highlightCode(cm, 'return "x";', "cs"))!;
    expect(parts.map((part) => part.text).join("")).toBe('return "x";');
    expect(parts.find((part) => part.text === "return")?.look).toEqual({ "font-weight": "bold" });
    expect(parts.find((part) => part.text === '"x"')?.look?.color).toContain("--editor-code-string-color");
    expect(await highlightCode(cm, "x", "nope")).toBeUndefined();
  });

  it("hides a quote's `>` on the lines of a code block in it", () => {
    const { editor, lines } = make("x\n> ```js\n> let a = 1;\n> ```\n> after", 0);
    expect(lines()).toEqual(["x", "```js", "let a = 1;", "```", "after"]);
    editor.destroy();
  });

  it("draws a highlight, a superscript and a subscript in their looks, their marks where the selection touches them", () => {
    const { editor, root, lines } = make("x\na ==marked== x^2^ H~2~O", 0);
    expect(lines()[1]).toBe("a marked x2 H2O");
    expect(["swe-highlight", "swe-sup", "swe-sub"].map((one) => root.querySelector(`.${one}`)?.textContent)).toEqual(["marked", "2", "2"]);
    editor.setSelection(6);
    expect(lines()[1]).toBe("a ==marked== x2 H2O");
    editor.destroy();
  });

  it("marks a heading's line by its level (an ATX heading's, as the page's editor sizes), a strong text and inline code, for the page's look of them", () => {
    const { editor, root } = make("x\n# One\n## Two\nThree\n===\n**b** `c`", 0);
    expect([...root.querySelectorAll(".cm-line")].map((line) => [...line.classList].filter((one) => /^swe-h\d$/.test(one)).join(""))).toEqual(["", "swe-h1", "swe-h2", "", "", ""]);
    expect([".swe-strong", ".swe-inline-code"].map((one) => root.querySelector(one)?.textContent)).toEqual(["b", "c"]);
    editor.destroy();
  });

  it("draws a quote with its bar, its `>` in its room shown where the selection touches it", () => {
    const { editor, root, lines } = make("x\n> quoted\n> more", 0);
    expect(lines()).toEqual(["x", "quoted", "more"]);
    expect([...root.querySelectorAll(".cm-line")].map((line) => line.classList.contains("swe-quote"))).toEqual([false, true, true]);
    editor.setSelection(2);
    expect(lines()[1]).toBe("> quoted");
    editor.destroy();
  });

  it("draws an indented code block as a card, a URL in a table's cell as a link", () => {
    const { editor, root } = make("x\n\n    code\n    more\n\n| a |\n|---|\n| https://a.b |", 0);
    const card = [...root.querySelectorAll(".cm-line")].map((line) => [...line.classList].filter((one) => one.startsWith("swe-code")).join(" "));
    expect(card.slice(2, 4)).toEqual(["swe-code-line swe-code-first", "swe-code-line swe-code-last"]);
    expect(root.querySelector(".swe-table td .swe-link")?.textContent).toBe("https://a.b");
    editor.destroy();
  });

  it("hides an escape's backslash where the caret is not on it, as the page draws it", () => {
    const editor = parsedEditor(cm, document, { text: "x\nA \\[estimate: 5] b", selection: 0 }, { made: () => undefined, gone: () => undefined });
    const line = () => editor.element.shadowRoot!.querySelectorAll(".cm-line")[1]!.textContent;
    expect(line()).toBe("A [estimate: 5] b");
    editor.setSelection(5);
    expect(line()).toBe("A \\[estimate: 5] b");
    editor.destroy();
  });

  it("puts the page's rules of what an embed draws into its root, by their prefixes, none of the editor's own", async () => {
    const sheet = document.createElement("style");
    sheet.textContent = ".test-picture { color: red } [data-test-view] img { width: 1px } .cm-line { color: blue } @media (min-width: 1px) { .test-picture { margin: 1px } .other { margin: 2px } }";
    document.head.append(sheet);
    const embed = () => ({ key: "k", draw: (container: HTMLElement) => container.append(Object.assign(container.ownerDocument.createElement("i"), { className: "test-picture" })) });
    const editor = parsedEditor(cm, document, { text: "x\n![[a.png]]", selection: 0, drawing: { embed } }, { made: () => undefined, gone: () => undefined });
    await Promise.resolve();
    const styles = editor.element.shadowRoot!.querySelector("style[data-swe-page-styles]")!.textContent!;
    expect(styles).toContain(".test-picture");
    expect(styles).toContain("[data-test-view] img");
    expect(styles).toContain("@media");
    expect(styles).not.toContain(".cm-line");
    expect(styles).not.toContain(".other");
    editor.destroy();
    sheet.remove();
  });

  it("draws a table as one, its markdown where the selection touches it; a press in a cell puts the caret at its start", () => {
    const text = "x\n| a | *b* | c |\n|:--|--:|:-:|\n| 1 |  | [[Page]] \\| y |\n| 2 |\n\nz";
    const { editor, root, lines } = make(text, 0);
    const cells = () => [...root.querySelectorAll(".swe-table tr")].map((row) => [...row.children].map((cell) => cell.textContent));
    expect(cells()).toEqual([
      ["a", "b", "c"],
      ["1", "", "Page | y"],
      ["2", "", ""],
    ]);
    expect(root.querySelector(".swe-table th em")?.textContent).toBe("b");
    expect([...root.querySelectorAll<HTMLElement>(".swe-table th")].map((cell) => cell.style.textAlign)).toEqual(["left", "right", "center"]);
    expect(lines()).toEqual(["x", "", "z"]);
    const cell = root.querySelectorAll(".swe-table td")[2]!;
    cell.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
    expect(editor.getSelection().from).toBe(text.indexOf("[[Page"));
    expect(root.querySelector(".swe-table")).toBeNull();
    expect(lines()[1]).toBe("| a | b | c |");
    editor.destroy();
  });

  it("puts the caret at a pressed cell's start in a table indented on its lines", () => {
    const text = "x\n\n  | a | b |\n  |---|---|\n  | 1 | 2 |";
    const { editor, root } = make(text, 0);
    root.querySelectorAll(".swe-table td")[1]!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
    expect(editor.getSelection().from).toBe(text.lastIndexOf("2"));
    editor.destroy();
  });

  it("draws a fenced code block as one card, its fences' marks where the selection touches it, else its language alone", () => {
    const text = "x\n```csharp\nreturn 1;\n```\nz";
    const { editor, root } = make(text, 0);
    const card = () => [...root.querySelectorAll(".cm-line")].map((line) => [...line.classList].filter((one) => one.startsWith("swe-code")).join(" "));
    expect(card()).toEqual(["", "swe-code-line swe-code-first swe-code-fence", "swe-code-line", "swe-code-line swe-code-last swe-code-fence", ""]);
    expect(root.querySelector(".swe-code-fence .swe-code-info")?.textContent).toBe("csharp");
    editor.setSelection(text.indexOf("1;"));
    expect(card()).toEqual(["", "swe-code-line swe-code-first", "swe-code-line", "swe-code-line swe-code-last", ""]);
    expect(root.querySelector(".swe-code-info")).toBeNull();
    editor.destroy();
  });

  it("highlights a fenced code block in its language, by the names SilverBullet's editor knows", async () => {
    const { editor, root } = make("```cs\nreturn \"text\";\n```\n```unknown\nreturn \"text\";\n```\n```#tag\nkey: 1\n```", 0);
    const view = cm.EditorView.findFromDOM(root.querySelector<HTMLElement>(".cm-editor")!)!;
    // (Its language loaded as the block is first parsed, the block parsed again then)
    const token = (line: number, text: string) => [...root.querySelectorAll(".cm-line")[line]!.querySelectorAll("span")].some((span) => span.textContent === text);
    await vi.waitFor(
      () => {
        forceParsing(view, view.state.doc.length, 60_000);
        expect(token(1, "return")).toBe(true);
      },
      { timeout: 5_000 },
    );
    expect(token(1, '"text"')).toBe(true);
    expect(token(4, "return")).toBe(false);
    // (A tag's data block YAML)
    await vi.waitFor(
      () => {
        forceParsing(view, view.state.doc.length, 60_000);
        expect(token(7, "key")).toBe(true);
      },
      { timeout: 5_000 },
    );
    editor.destroy();
  });

  it("draws a horizontal rule as a line, its `---` where the selection touches it", () => {
    const { editor, root, lines } = make("x\n\n---\n\nz", 0);
    expect(lines()).toEqual(["x", "", "", "", "z"]);
    expect(root.querySelectorAll(".cm-line")[2]!.classList.contains("swe-hr")).toBe(true);
    editor.setSelection(4);
    expect(lines()[2]).toBe("---");
    expect(root.querySelector(".swe-hr")).toBeNull();
    editor.destroy();
  });

  it("shows no source in a read-only editor, its checkboxes not toggled", () => {
    const { editor, root, lines } = make("**bold** [ ]\n- [ ] task", 0, true);
    expect(lines()).toEqual(["bold [ ]", "•task"]);
    root.querySelector<HTMLInputElement>("input.swe-checkbox")!.click();
    expect(editor.getText()).toBe("**bold** [ ]\n- [ ] task");
    editor.destroy();
  });
});

describe("the editors' API", () => {
  it("is the stand-in without Silverware Editor, a <textarea> each", () => {
    const standIn = editorsOf(undefined);
    expect(standIn.create(document, { text: "x" }).element.tagName).toBe("TEXTAREA");
  });

  it("makes CodeMirror's editors once it is loaded, the stand-in's before", async () => {
    const { api, loadCodeMirror } = await import("./index.ts");
    expect(api.create(document, { text: "before" }).element.tagName).toBe("TEXTAREA");
    // (In a test the file beside the bundle is not there: the module handed over as the loader would give it)
    await loadCodeMirror(async () => cm);
    const editor = api.create(document, { text: "after" });
    expect(editor.element.shadowRoot!.querySelector(".cm-content")).not.toBeNull();
    expect(editor.element.shadowRoot!.querySelector(".cm-line")).not.toBeNull();
    editor.destroy();
  });

  it("registers CodeMirror's editors with Silverware Core as made, ended as destroyed; the stand-in's none", async () => {
    const { api, loadCodeMirror } = await import("./index.ts");
    await loadCodeMirror(async () => cm);
    const editor = api.create(document, { text: "x" });
    document.body.append(editor.element);
    const inside = editor.element.shadowRoot!.querySelector(".cm-line")!;
    expect(surfaces.at(inside)).toEqual({ kind: "field", field: editor });
    editor.focus();
    expect(surfaces.focused.value).toEqual({ kind: "field", field: editor });
    editor.destroy();
    expect(surfaces.at(inside)).toBeUndefined();
    expect(surfaces.focused.value.kind).toBe("page");
    const standIn = textareaEditor(document, { text: "x" });
    document.body.append(standIn.element);
    standIn.focus();
    expect(surfaces.at(standIn.element)).toBeUndefined();
    expect(surfaces.focused.value.kind).toBe("page");
    standIn.destroy();
    editor.element.remove();
    standIn.element.remove();
  });

  it("tells a CodeMirror editor left as Silverware Core's surface focused leaves it: not while the host's command palette or a companion has the focus", async () => {
    const { api, loadCodeMirror } = await import("./index.ts");
    await loadCodeMirror(async () => cm);
    const palette = document.createElement("input");
    const elsewhere = document.createElement("input");
    document.body.append(palette, elsewhere);
    provideSurfaces({ pageOf: () => undefined, pageElement: () => undefined, focusPage: () => {}, holds: (node) => node === palette, stillHolds: (node) => node.isConnected });
    try {
      const left = vi.fn();
      const editor = api.create(document, { text: "x", onBlur: left });
      document.body.append(editor.element);
      // (Its content focused as a press would: CodeMirror's own focus reads the selection by what jsdom lacks)
      const content = editor.element.shadowRoot!.querySelector<HTMLElement>(".cm-content")!;
      content.focus();
      palette.focus();
      expect(left).not.toHaveBeenCalled();
      content.focus();
      palette.focus();
      elsewhere.focus();
      expect(left).toHaveBeenCalledTimes(1);
      // The palette closing, the focus gone to nothing before the host gives it back: not left, looked at as long
      // (Fake timers: the editor's look at where the focus is comes as the test moves the time)
      vi.useFakeTimers();
      content.focus();
      palette.focus();
      palette.blur();
      await vi.advanceTimersByTimeAsync(COMPANION_LOOK_MS * 2);
      expect(left).toHaveBeenCalledTimes(1);
      content.focus();
      expect(left).toHaveBeenCalledTimes(1);
      editor.destroy();
      editor.element.remove();
    } finally {
      vi.useRealTimers();
      provideSurfaces(undefined);
      palette.remove();
      elsewhere.remove();
    }
  });
});
