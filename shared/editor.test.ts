// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { textareaEditor, textControlSurface } from "./editor.ts";

describe("A text control as an editing surface", () => {
  afterEach(() => document.body.replaceChildren());

  it("reads and sets its text's selection, replaces a range telling its input, says whether it is one inline line", () => {
    const field = document.createElement("input");
    field.value = "Pear tree";
    document.body.append(field);
    const surface = textControlSurface(field, { inline: true });
    expect(surface.element).toBe(field);
    expect(surface.inline).toBe(true);
    surface.setSelection(9, 5);
    expect(surface.getSelection()).toMatchObject({ from: 5, to: 9 });
    const told: string[] = [];
    field.addEventListener("input", () => told.push(field.value));
    surface.replaceRange(0, 4, "**Pear**");
    expect(surface.getText()).toBe("**Pear** tree");
    expect(told).toEqual(["**Pear** tree"]);
    // (Places past its end held to it)
    surface.replaceRange(40, 50, "!");
    expect(surface.getText()).toBe("**Pear** tree!");
    // (One line: a line break a space)
    surface.replaceRange(14, 14, " ![[a.png]]\n![[b.png]]");
    expect(surface.getText()).toBe("**Pear** tree! ![[a.png]] ![[b.png]]");
    expect(surface.selectionRect()).toBeUndefined();
    expect(textControlSurface(document.createElement("textarea")).inline).toBeUndefined();
  });

  it("is what the stand-in's editor reads and writes by: a range replaced grows it and tells its change", () => {
    const changes: string[] = [];
    const editor = textareaEditor(document, { text: "one", onChange: (text) => changes.push(text) });
    document.body.append(editor.element);
    editor.replaceRange(3, 3, " two");
    expect(editor.getText()).toBe("one two");
    expect(changes).toEqual(["one two"]);
    editor.setSelection(0, 3);
    expect(editor.getSelection()).toEqual({ from: 0, to: 3, backward: false });
    editor.destroy();
  });
});
