// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { keepFocusFromHost } from "./focuskept.ts";

afterEach(() => document.body.replaceChildren());

/** SilverBullet's editor's content holding a widget of ours with a field, and its page's own text beside it */
function editor(): { content: HTMLElement; widget: HTMLElement; field: HTMLInputElement; told: string[]; seen: string[] } {
  const content = document.createElement("div");
  content.contentEditable = "true";
  // (jsdom focuses no editable element by that alone)
  content.tabIndex = 0;
  const widget = document.createElement("div");
  widget.contentEditable = "false";
  const field = document.createElement("input");
  widget.append(field);
  content.append(widget);
  document.body.append(content);
  const told: string[] = [];
  const seen: string[] = [];
  // As SilverBullet's markup bar listens (bubbling, at the document), and as Silverware Core's surfaces do (capture)
  const listen = (type: string, capture: boolean, into: string[]) => document.addEventListener(type, (event) => into.push(`${type} ${(event.target as Element).tagName}`), capture);
  for (const type of ["focusin", "focusout"]) {
    listen(type, false, told);
    listen(type, true, seen);
  }
  return { content, widget, field, told, seen };
}

describe("The focus in a widget of ours kept from SilverBullet's taking its editor for focused", () => {
  it("a field's focusin stops at the widget, bubbling: SilverBullet's listener at the document is not told, a capture listener and the widget's own are", () => {
    const { widget, field, told, seen } = editor();
    const own: string[] = [];
    widget.addEventListener("focusin", () => own.push("focusin"));
    keepFocusFromHost(widget);
    // (Marked again as the plugin finds it again: still kept)
    keepFocusFromHost(widget);
    field.focus();
    expect(document.activeElement).toBe(field);
    expect(told).toEqual([]);
    expect(seen).toEqual(["focusin INPUT"]);
    expect(own).toEqual(["focusin"]);
  });

  it("its focusout goes on, and a focus in the page's text is told as before", () => {
    const { content, widget, field, told } = editor();
    keepFocusFromHost(widget);
    field.focus();
    content.focus();
    expect(told).toEqual(["focusout INPUT", "focusin DIV"]);
  });

  it("a focusout with the focus still in the widget (the window left) is not told either", () => {
    const { widget, field, told, seen } = editor();
    keepFocusFromHost(widget);
    field.focus();
    // (As the browser tells it as the window loses the focus: the field still the document's active element)
    field.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    expect(document.activeElement).toBe(field);
    expect(told).toEqual([]);
    expect(seen).toEqual(["focusin INPUT", "focusout INPUT"]);
  });

  it("in SilverBullet's Browse mode (the content not editable) the selection is told as the focus comes and as a press is let go, before CodeMirror reads it with a change of the DOM; never while the page is edited", () => {
    const { content, widget, field } = editor();
    const main = document.createElement("div");
    main.id = "sb-main";
    content.className = "cm-content";
    content.replaceWith(main);
    main.append(content);
    keepFocusFromHost(widget);
    let changes = 0;
    const count = () => void changes++;
    document.addEventListener("selectionchange", count);
    const press = () => {
      field.blur();
      field.focus();
      const focused = changes;
      field.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
      const told = [focused, changes];
      changes = 0;
      return told;
    };
    expect(press()).toEqual([0, 0]);
    content.setAttribute("contenteditable", "false");
    expect(press()).toEqual([1, 2]);
    document.removeEventListener("selectionchange", count);
  });

  it("a widget not kept tells it as SilverBullet's own widgets do", () => {
    const { field, told } = editor();
    field.focus();
    expect(told).toEqual(["focusin INPUT"]);
  });
});
