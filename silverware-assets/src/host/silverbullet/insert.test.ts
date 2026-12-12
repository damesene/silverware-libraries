// @vitest-environment jsdom
// The field a file is pasted or dropped into: Silverware Core's editing surfaces (Silverware Editor's fields registered
// there), never one found on its own.
import { afterEach, describe, expect, it } from "vitest";
import { surfaces } from "silverware-core";
import { textareaEditor } from "../../../../shared/editor.ts";
import { fieldAt } from "./insert.ts";

afterEach(() => void (document.body.innerHTML = ""));

describe("the field files go into", () => {
  it("is the one registered with the core that a node is in, its shadow root's too; none for an editor not registered nor once it is ended", () => {
    const registered = textareaEditor(document, { text: "x" });
    const other = textareaEditor(document, { text: "y" });
    const holder = document.createElement("div");
    const inner = document.createElement("span");
    holder.attachShadow({ mode: "open" }).append(inner);
    registered.element.append(holder);
    document.body.append(registered.element, other.element);
    const end = surfaces.register(registered);
    expect(fieldAt(registered.element)).toBe(registered);
    expect(fieldAt(inner)).toBe(registered);
    expect(fieldAt(other.element)).toBeUndefined();
    expect(fieldAt(document.body)).toBeUndefined();
    end();
    expect(fieldAt(registered.element)).toBeUndefined();
    registered.destroy();
    other.destroy();
  });
});
