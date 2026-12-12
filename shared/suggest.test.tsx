// @vitest-environment jsdom
import { render } from "preact";
import { useRef } from "preact/hooks";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type SuggestOptions, SuggestList, useSuggestions } from "./suggest.tsx";

const NAMES = ["ada", "bob", "adam"];
const key = (target: Element, name: string) => {
  const event = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
};
const type = (input: HTMLInputElement, text: string) => {
  input.value = text;
  input.dispatchEvent(new Event("input"));
};

/** A field and the names offered under it, as a plugin's component draws them */
function Field({ options, ariaLabel }: { readonly options: SuggestOptions; readonly ariaLabel?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const offered = useSuggestions(input, options);
  return (
    <div>
      <input ref={input} />
      <SuggestList state={offered} {...(ariaLabel ? { ariaLabel } : {})} />
    </div>
  );
}

/** The field drawn in the body (its list drawn by Preact as it changes: waited for) */
function drawn(options: SuggestOptions, ariaLabel?: string): { input: HTMLInputElement; list: HTMLElement } {
  const holder = document.createElement("div");
  document.body.append(holder);
  render(<Field options={options} {...(ariaLabel ? { ariaLabel } : {})} />, holder);
  return { input: holder.querySelector("input")!, list: holder.querySelector("ul")! };
}

function setup(whenEmpty?: boolean) {
  const taken: string[] = [];
  const { input, list } = drawn({ base: "x", suggest: (typed) => NAMES.filter((one) => one.includes(typed.trim())), take: (name) => void taken.push(name), label: (name) => `@${name}`, ...(whenEmpty ? { whenEmpty } : {}) });
  const shown = () => (list.hidden ? [] : [...list.querySelectorAll("li")].map((one) => [one.textContent, one.getAttribute("data-x-name")]));
  return { input, list, taken, shown };
}

const settled = (check: () => void) => vi.waitFor(check, { timeout: 5_000 });

afterEach(() => {
  for (const holder of document.body.children) render(null, holder);
  document.body.replaceChildren();
});

describe("a list of names offered under a field", () => {
  it("is a listbox named for assistive technology where its owner names it, unnamed where not", () => {
    const options = { base: "x", suggest: () => [], take: () => undefined };
    expect(drawn(options, "Files to add").list.getAttribute("aria-label")).toBe("Files to add");
    expect(drawn(options).list.hasAttribute("aria-label")).toBe(false);
    expect(drawn(options).list.getAttribute("role")).toBe("listbox");
  });

  it("shows a name's detail as a second line where one is given, the label alone where not", async () => {
    const { input, list } = drawn({ base: "x", suggest: () => ["Photos/a.png", "b.png"], take: () => undefined, label: (name) => name.slice(name.lastIndexOf("/") + 1), detail: (name) => (name.includes("/") ? name.slice(0, name.lastIndexOf("/")) : undefined) });
    type(input, "png");
    await settled(() => expect(list.querySelectorAll("li")).toHaveLength(2));
    const items = [...list.querySelectorAll("li")];
    expect(items.map((one) => [one.querySelector(".x-suggest-name")?.textContent, one.querySelector(".x-suggest-detail")?.textContent, one.textContent])).toEqual([
      ["a.png", "Photos", "a.pngPhotos"],
      [undefined, undefined, "b.png"],
    ]);
    expect(items[0]!.title).toBe("Photos");
  });

  it("offers once something is typed, by its labels, nothing picked until an arrow picks: Enter then takes it, Tab the first", async () => {
    const { input, taken, shown } = setup();
    input.focus();
    expect(shown()).toEqual([]);
    type(input, "ad");
    await settled(() => expect(shown()).toEqual([
      ["@ada", "ada"],
      ["@adam", "adam"],
    ]));
    // (Enter with nothing picked: the field's, not taken)
    expect(key(input, "Enter").defaultPrevented).toBe(false);
    key(input, "ArrowDown");
    key(input, "ArrowDown");
    key(input, "Enter");
    expect(taken).toEqual(["adam"]);
    await settled(() => expect(shown()).toEqual([]));
    type(input, "b");
    key(input, "Tab");
    expect(taken).toEqual(["adam", "bob"]);
  });

  it("offers every name with nothing typed where asked, as the field is focused (whatever it holds) and as it is cleared; Tab then leaves the field", async () => {
    const { input, taken, shown } = setup(true);
    input.value = "ada";
    input.focus();
    await settled(() => expect(shown().map(([, name]) => name)).toEqual(NAMES));
    expect(key(input, "Tab").defaultPrevented).toBe(false);
    expect(shown().map(([, name]) => name)).toEqual(NAMES);
    type(input, "bo");
    await settled(() => expect(shown().map(([, name]) => name)).toEqual(["bob"]));
    type(input, "");
    await settled(() => expect(shown().map(([, name]) => name)).toEqual(NAMES));
    expect(key(input, "Tab").defaultPrevented).toBe(false);
    expect(taken).toEqual([]);
    // Esc closes it alone; ↓ offers again
    key(input, "Escape");
    await settled(() => expect(shown()).toEqual([]));
    key(input, "ArrowDown");
    await settled(() => expect(shown().length).toBe(3));
  });

  it("takes a name clicked, the field keeping its focus as it is pressed, the press going no further", async () => {
    const { input, list, taken } = setup(true);
    const around: string[] = [];
    for (const type of ["mousedown", "click"]) document.body.addEventListener(type, () => void around.push(type));
    input.focus();
    await settled(() => expect(list.querySelectorAll("li")).toHaveLength(3));
    const item = list.querySelectorAll("li")[1]!;
    expect(item.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }))).toBe(false);
    item.click();
    expect([taken, around]).toEqual([["bob"], []]);
    await settled(() => expect(list.hidden).toBe(true));
  });
});
