// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
// @ts-expect-error: a script of the build (plain JavaScript), its functions tested as they are
import { sharedBlock } from "../../../scripts/sharedstyles.mjs";
import { Dialogs, type DialogLook, type DialogOptions } from "./dialog.tsx";
import { stack } from "./stack.ts";

const LOOK: DialogLook = { base: "swt-dialog", backdropClass: "swt-ui", closeIcon: "<svg><path d='x'></path></svg>", peekIcon: "<svg><circle></circle></svg>" };

// What shared/dialog.ts drew for `options()` (with its subtitle, tabs, foot and peek; and held at the top, bare), as
// `dom` writes it: recorded before it went (step 7), the frame themes and users' styles select
const DREW_FULL = "<div class=\"swt-ui swt-dialog-backdrop\"><div aria-label=\"Settings\" aria-modal=\"true\" class=\"swt-dialog swt-settings\" role=\"dialog\" tabindex=\"-1\"><div class=\"swt-dialog-head\"><div class=\"swt-dialog-titles\"><h2 class=\"swt-dialog-title\">Settings</h2><p class=\"swt-dialog-subtitle\">Page/Sub</p></div><button aria-label=\"Put the dialog aside, to the page under it\" aria-pressed=\"false\" class=\"swt-dialog-peek\" title=\"Put the dialog aside to work in the page under it; Back to the dialog brings it back\" type=\"button\"><svg><circle></circle></svg></button><button aria-label=\"Close (Esc)\" class=\"swt-dialog-close\" title=\"Close (Esc)\" type=\"button\"><svg><path d=\"x\"></path></svg></button></div><nav class=\"swt-dialog-tabs\"></nav><div class=\"swt-dialog-body\"><p>Body</p></div><div class=\"swt-dialog-foot\"><button type=\"button\">Save</button></div></div><button class=\"swt-dialog-peek-back\" type=\"button\">Back to the dialog</button></div>";
const DREW_TOP = "<div class=\"swt-ui swt-dialog-backdrop swt-dialog-backdrop-top\"><div aria-label=\"Settings\" aria-modal=\"true\" class=\"swt-dialog swt-settings\" role=\"dialog\" tabindex=\"-1\"><div class=\"swt-dialog-head\"><div class=\"swt-dialog-titles\"><h2 class=\"swt-dialog-title\">Settings</h2></div><button aria-label=\"Close (Esc)\" class=\"swt-dialog-close\" title=\"Close (Esc)\" type=\"button\"><svg><path d=\"x\"></path></svg></button></div><div class=\"swt-dialog-body\"><p>Body</p></div></div></div>";

/** An element's DOM as text, each element's attributes in order of their names (what is drawn, not the order set; a test id, which only tests read, left out) */
function dom(node: Node): string {
  if (node.nodeType === 3) return node.textContent ?? "";
  const element = node as Element;
  const attributes = [...element.attributes]
    .filter((a) => a.name !== "style" && a.name !== "data-testid")
    .map((a) => `${a.name}="${a.value}"`)
    .sort();
  return `<${element.localName}${attributes.map((a) => ` ${a}`).join("")}>${[...element.childNodes].map(dom).join("")}</${element.localName}>`;
}

/** The options of one dialog */
function options(more: Partial<DialogOptions> = {}): DialogOptions {
  return { title: "Settings", subtitle: "Page/Sub", className: "swt-settings", content: <p>Body</p>, footer: <button type="button">Save</button>, bar: <nav class="swt-dialog-tabs" />, peek: true, ...more };
}

const open: { close(): void }[] = [];
afterEach(() => {
  for (const one of open.splice(0)) one.close();
  document.body.innerHTML = "";
});

function opened(dialogs: Dialogs, given: DialogOptions) {
  const dialog = dialogs.open(given);
  open.push(dialogs);
  return dialog;
}

describe("the core's dialogs", () => {
  it("draw the frame as shared/dialog.ts drew it (recorded as it went, step 7), its classes by the caller's base", () => {
    const cases: [Partial<DialogOptions>, string][] = [
      [{}, DREW_FULL],
      [{ anchor: "top", subtitle: undefined, bar: undefined, footer: undefined, peek: false }, DREW_TOP],
    ];
    for (const [more, drew] of cases) {
      opened(new Dialogs(document, LOOK), options(more));
      expect(dom(document.body.lastElementChild!)).toBe(drew);
    }
  });

  it("give the subtitle the tooltip asked for (its whole text where the look cuts it), none where none is", () => {
    const titled = opened(new Dialogs(document, LOOK), options({ subtitle: "=SUM(A1:A9)", subtitleTitle: "=SUM(A1:A9)" }));
    expect(titled.element.querySelector(".swt-dialog-subtitle")!.getAttribute("title")).toBe("=SUM(A1:A9)");
    titled.close();
    const plain = opened(new Dialogs(document, LOOK), options());
    expect(plain.element.querySelector(".swt-dialog-subtitle")!.hasAttribute("title")).toBe(false);
  });

  it("lay it in the stack as a dialog, its box focused, the focus back as it closes", () => {
    const outside = document.body.appendChild(document.createElement("input"));
    outside.focus();
    const dialogs = new Dialogs(document, LOOK);
    const dialog = opened(dialogs, options());
    expect([stack.top.value?.element, stack.top.value?.kind, document.activeElement]).toEqual([dialog.element.parentElement, "dialog", dialog.element]);
    dialog.close();
    expect([document.activeElement, dialogs.isOpen, dialog.element.isConnected]).toEqual([outside, false, false]);
  });

  it("take what they are opened from as their opener where given (a field they act on), else what had the focus, its focus back alike", () => {
    const outside = document.body.appendChild(document.createElement("input"));
    const field = document.body.appendChild(document.createElement("div"));
    outside.focus();
    const dialogs = new Dialogs(document, LOOK);
    const given = opened(dialogs, options({ opener: field }));
    expect([stack.top.value?.opener, stack.origin(given.element)]).toEqual([field, field]);
    given.close();
    expect(document.activeElement).toBe(outside);
    opened(dialogs, options());
    expect(stack.top.value?.opener).toBe(outside);
  });

  it("take Preact's children as content", () => {
    opened(new Dialogs(document, LOOK), options({ content: <b class="drawn">Drawn</b>, footer: undefined }));
    expect(document.querySelector(".swt-dialog-body > b.drawn")?.textContent).toBe("Drawn");
  });

  it("close by Esc, × or a press on the backdrop once dismiss agrees, told once", async () => {
    let agree = false;
    const closed = vi.fn();
    const dialogs = new Dialogs(document, LOOK);
    const dialog = opened(dialogs, options({ dismiss: () => agree, closed }));
    const esc = () => dialog.element.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    esc();
    document.querySelector<HTMLButtonElement>(".swt-dialog-close")!.click();
    const backdrop = dialog.element.parentElement!;
    backdrop.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    await Promise.resolve();
    expect(dialogs.isOpen).toBe(true);
    agree = true;
    // (A press in the box is not one on the backdrop)
    dialog.element.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    await Promise.resolve();
    expect(dialogs.isOpen).toBe(true);
    esc();
    await vi.waitFor(() => expect(dialogs.isOpen).toBe(false), { timeout: 5_000 });
    expect(closed).toHaveBeenCalledOnce();
  });

  it("open one above another where asked, the top one closed alone; else the caller's open one closed first", async () => {
    const dialogs = new Dialogs(document, LOOK);
    const first = opened(dialogs, options());
    const second = opened(dialogs, options({ title: "Functions", above: true }));
    expect(stack.top.value?.element).toBe(second.element.parentElement);
    second.element.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(second.element.isConnected).toBe(false), { timeout: 5_000 });
    expect(first.element.isConnected).toBe(true);
    expect(document.activeElement).toBe(first.element);
    opened(dialogs, options({ title: "Other" }));
    expect(first.element.isConnected).toBe(false);
    // (Another caller's open one stays: each caller's own)
    const other = opened(new Dialogs(document, { ...LOOK, base: "swb-dialog" }), options({ title: "Toolbar" }));
    expect([document.querySelectorAll(".swt-dialog").length, other.element.isConnected]).toEqual([1, true]);
  });

  it("put aside by peek, out of the stack's order, Esc or Back bringing it back", async () => {
    const peeked = vi.fn();
    const dialogs = new Dialogs(document, LOOK);
    const dialog = opened(dialogs, options({ peeked }));
    const backdrop = dialog.element.parentElement!;
    const peek = backdrop.querySelector<HTMLButtonElement>(".swt-dialog-peek")!;
    const back = backdrop.querySelector<HTMLButtonElement>(".swt-dialog-peek-back")!;
    // (The signals' classes and attributes drawn as signals' bindings draw them: before the next frame)
    const drawn = (on: boolean) => vi.waitFor(() => expect([backdrop.classList.contains("swt-dialog-peeking"), peek.getAttribute("aria-pressed")]).toEqual([on, String(on)]), { timeout: 5_000 });
    peek.click();
    expect([dialogs.isPeeking, document.activeElement, stack.top.value]).toEqual([true, back, undefined]);
    await drawn(true);
    back.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    expect([dialogs.isPeeking, stack.top.value?.element]).toEqual([false, backdrop]);
    await drawn(false);
    peek.click();
    back.click();
    expect([dialogs.isPeeking, document.activeElement, peeked.mock.calls]).toEqual([false, peek, [[true], [false], [true], [false]]]);
  });

  it("have their frame's CSS a template, written for a base as the shared styles are", () => {
    const template = readFileSync(join(import.meta.dirname, "../../../shared/dialog.css"), "utf8");
    const block = sharedBlock(template, "shared-dialog", "swk-test-dialog");
    for (const part of ["-backdrop {", " {", "-head {", "-title {", "-close,", "-body {", "-foot {", "-peeking > .swk-test-dialog-peek-back {"]) expect(block).toContain(`.swk-test-dialog${part}`);
    expect(block).not.toContain("__base__");
  });

  it("keep both where a dialog opened above one while its dismiss was asked: the one asked does not close under it", async () => {
    let agree: (yes: boolean) => void = () => {};
    const dialogs = new Dialogs(document, LOOK);
    const first = opened(dialogs, options({ dismiss: () => new Promise<boolean>((done) => (agree = done)) }));
    const asked = dialogs.dismiss();
    const second = opened(dialogs, options({ title: "Over", above: true }));
    agree(true);
    await asked;
    expect([first.element.isConnected, second.element.isConnected]).toEqual([true, true]);
  });

  it("draw no box for a bar or a footer that draws nothing, and Preact's bar as the head's sibling", () => {
    opened(new Dialogs(document, LOOK), options({ footer: null, bar: <nav class="swt-dialog-tabs">Tabs</nav> }));
    expect(document.querySelector(".swt-dialog-foot")).toBeNull();
    expect(document.querySelector(".swt-dialog-head + nav.swt-dialog-tabs")?.textContent).toBe("Tabs");
  });

  it("leave nothing behind once closed: its signals' bindings gone with it", async () => {
    const dialogs = new Dialogs(document, LOOK);
    const dialog = opened(dialogs, options());
    const backdrop = dialog.element.parentElement!;
    backdrop.querySelector<HTMLButtonElement>(".swt-dialog-peek")!.click();
    dialog.close();
    await new Promise((done) => requestAnimationFrame(() => done(undefined)));
    expect([backdrop.isConnected, backdrop.classList.contains("swt-dialog-peeking"), document.body.children.length]).toEqual([false, false, 0]);
  });
});
