// @vitest-environment jsdom
import { effect } from "@preact/signals";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COMPANION_ATTRIBUTE, type EditingSurface } from "../../shared/editor.ts";
import { surfacesSideOf } from "./host/silverbullet/surfaces.ts";
import { provideSurfaces, surfaces } from "./surfaces.ts";
import { stack } from "./ui/stack.ts";

/** A field as Silverware Editor's: an element taking the focus (a shadow root's where `shadow`), counted as focused by its `focus` */
function field(shadow = false): EditingSurface & { inner: HTMLElement; focused: number } {
  const element = document.createElement("div");
  document.body.append(element);
  let inner: HTMLElement = element;
  if (shadow) {
    inner = document.createElement("div");
    inner.tabIndex = 0;
    element.attachShadow({ mode: "open" }).append(inner);
  } else element.tabIndex = 0;
  const made = {
    element,
    inner,
    focused: 0,
    getText: () => "",
    getSelection: () => ({ from: 0, to: 0 }),
    setSelection: () => {},
    replaceRange: () => {},
    selectionRect: () => undefined,
    focus: () => {
      made.focused++;
      inner.focus();
    },
  };
  return made;
}

/** SilverBullet's page's editor, a widget in it, and its command palette as 3.0 draws them */
function silverBullet() {
  document.body.innerHTML = `
    <div id="sb-main"><div class="cm-editor"><div class="cm-content" contenteditable="true" tabindex="0"><div class="cm-line">Text</div><div contenteditable="false"><input class="widget"></div></div></div></div>
    <div class="sb-modal"><div class="sb-nav-root sb-nav-root-modal"><input class="sb-nav-input"></div></div>
    <input class="elsewhere">`;
  const $ = <E extends HTMLElement>(selector: string) => document.querySelector<E>(selector)!;
  return { content: $(".cm-content"), line: $(".cm-line"), widget: $("input.widget"), palette: $("input.sb-nav-input"), elsewhere: $("input.elsewhere") };
}

/** A press of the pointer on an element, as the window's capture has it (its click after, where `click`) */
const press = (element: Element, click = false) => {
  element.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  element.dispatchEvent(new Event("pointerup", { bubbles: true }));
  if (click) element.dispatchEvent(new Event("click", { bubbles: true }));
};

let ends: (() => void)[] = [];
beforeEach(() => {
  provideSurfaces(undefined);
  document.body.innerHTML = "";
});
afterEach(() => {
  for (const end of ends) end();
  ends = [];
  (document.activeElement as HTMLElement | null)?.blur();
});
const registered = (made: EditingSurface) => {
  const end = surfaces.register(made);
  ends.push(end);
  return end;
};

describe("the surface focused", () => {
  it("is the page's editor where no field is, with no element without a binding", () => {
    const focused = surfaces.focused.value;
    expect(focused.kind).toBe("page");
    if (focused.kind === "page") expect(focused.element()).toBeUndefined();
  });

  it("is a field registered as the focus comes in it, the page's editor as it goes anywhere else", () => {
    const one = field();
    registered(one);
    one.focus();
    expect(surfaces.focused.value).toEqual({ kind: "field", field: one });
    const input = document.createElement("input");
    document.body.append(input);
    input.focus();
    expect(surfaces.focused.value.kind).toBe("page");
  });

  it("is a field drawn in a shadow root as the focus comes in it there", () => {
    const one = field(true);
    registered(one);
    one.inner.focus();
    expect(surfaces.focused.value).toEqual({ kind: "field", field: one });
    expect(surfaces.at(one.inner)).toEqual({ kind: "field", field: one });
  });

  it("stays as the focus goes into a companion of any plugin's, marked through the core, and from one field to another", () => {
    const [one, two] = [field(), field()];
    registered(one);
    registered(two);
    one.focus();
    const companion = document.createElement("div");
    const search = document.createElement("input");
    companion.append(search);
    document.body.append(companion);
    surfaces.markCompanion(companion);
    expect(companion.hasAttribute(COMPANION_ATTRIBUTE)).toBe(true);
    search.focus();
    expect(surfaces.focused.value).toEqual({ kind: "field", field: one });
    expect(surfaces.keeps(search)).toBe(true);
    two.focus();
    expect(surfaces.focused.value).toEqual({ kind: "field", field: two });
    // (Unmarked: the focus there is elsewhere)
    surfaces.markCompanion(companion, false);
    expect(companion.hasAttribute(COMPANION_ATTRIBUTE)).toBe(false);
    search.focus();
    expect(surfaces.focused.value.kind).toBe("page");
  });

  it("stays as the focus goes into an overlay opened from the field, through overlays opened from it (rule (d)); not one opened from elsewhere", () => {
    const one = field(true);
    registered(one);
    one.focus();
    // A dialog opened as the field had the focus (its opener), a menu opened from the dialog's button
    const dialog = document.createElement("div");
    const button = dialog.appendChild(document.createElement("button"));
    const opened = stack.open(dialog, { kind: "dialog" });
    expect(opened.opener).toBe(one.inner);
    button.focus();
    expect([surfaces.focused.value, surfaces.keeps(button)]).toEqual([{ kind: "field", field: one }, true]);
    const menu = document.createElement("div");
    const item = menu.appendChild(document.createElement("button"));
    const over = stack.open(menu, { kind: "menu", opener: button });
    item.focus();
    expect(surfaces.focused.value).toEqual({ kind: "field", field: one });
    over.close();
    opened.close();
    // Opened from elsewhere: the focus there is elsewhere
    const outside = document.body.appendChild(document.createElement("input"));
    const other = document.createElement("div");
    const input = other.appendChild(document.createElement("input"));
    const elsewhere = stack.open(other, { kind: "dialog", opener: outside });
    input.focus();
    expect([surfaces.focused.value.kind, surfaces.keeps(input)]).toEqual(["page", false]);
    elsewhere.close();
  });

  it("is the surface an overlay was opened from as the focus comes into it, not the one focused since; none where its field ended", () => {
    const [a, b] = [field(), field()];
    registered(a);
    const endB = surfaces.register(b);
    b.focus();
    const dialog = document.createElement("div");
    const input = dialog.appendChild(document.createElement("input"));
    const opened = stack.open(dialog, { kind: "dialog" });
    a.focus();
    expect(surfaces.keeps(input)).toBe(false);
    input.focus();
    expect(surfaces.focused.value).toEqual({ kind: "field", field: b });
    expect(surfaces.keeps(input)).toBe(true);
    a.focus();
    endB();
    b.element.remove();
    input.focus();
    expect(surfaces.focused.value.kind).toBe("page");
    opened.close();
    // (Opened with the focus at nothing: no opener)
    (document.activeElement as HTMLElement | null)?.blur();
    const loose = stack.open(document.createElement("div"), { kind: "menu" });
    expect(loose.opener).toBeUndefined();
    loose.close();
  });

  it("stays as the focus goes into an overlay opened from a companion, whichever field is focused", () => {
    const one = field();
    registered(one);
    one.focus();
    const companion = document.body.appendChild(document.createElement("button"));
    surfaces.markCompanion(companion);
    const dialog = document.createElement("div");
    const input = dialog.appendChild(document.createElement("input"));
    const opened = stack.open(dialog, { kind: "dialog", opener: companion });
    input.focus();
    expect([surfaces.focused.value, surfaces.keeps(input)]).toEqual([{ kind: "field", field: one }, true]);
    // (Its opener taken out of the page: the rule holds no more)
    companion.remove();
    one.focus();
    input.focus();
    expect([surfaces.focused.value.kind, surfaces.keeps(input)]).toEqual(["page", false]);
    opened.close();
  });

  it("stays as the focus goes to nothing (a press beside, the window left)", () => {
    const one = field();
    registered(one);
    one.focus();
    one.element.blur();
    expect(document.activeElement).toBe(document.body);
    expect(surfaces.focused.value).toEqual({ kind: "field", field: one });
  });

  it("is a field registered with the focus in it already, and the page's editor once it is ended; ended twice, nothing", () => {
    const one = field();
    one.element.focus();
    const end = registered(one);
    expect(surfaces.focused.value).toEqual({ kind: "field", field: one });
    end();
    expect(surfaces.focused.value.kind).toBe("page");
    expect(surfaces.at(one.element)).toBeUndefined();
    const two = field();
    registered(two);
    two.focus();
    end();
    expect(surfaces.focused.value).toEqual({ kind: "field", field: two });
  });

  it("keeps a field registered twice until its second end; finds none taken out of the page", () => {
    const one = field();
    const first = surfaces.register(one);
    const second = registered(one);
    first();
    first();
    expect(surfaces.at(one.element)).toEqual({ kind: "field", field: one });
    second();
    expect(surfaces.at(one.element)).toBeUndefined();
    const two = field();
    registered(two);
    two.element.remove();
    expect(surfaces.at(two.element)).toBeUndefined();
  });

  it("tells its subscribers as it changes, not as the focus moves within it", () => {
    const one = field();
    registered(one);
    let told = 0;
    ends.push(effect(() => void (surfaces.focused.value, told++)));
    one.focus();
    const companion = document.createElement("button");
    document.body.append(companion);
    surfaces.markCompanion(companion);
    companion.focus();
    one.focus();
    expect(told).toBe(2);
  });
});

describe("over SilverBullet (its binding's side)", () => {
  beforeEach(() => provideSurfaces(surfacesSideOf(document)));

  it("finds the page's editor's text, not a widget's in it, nor what is elsewhere", () => {
    const sb = silverBullet();
    expect(surfaces.at(sb.line)).toMatchObject({ kind: "page" });
    expect(surfaces.at(sb.line.firstChild!)).toMatchObject({ kind: "page" });
    expect(surfaces.at(sb.widget)).toBeUndefined();
    expect(surfaces.at(sb.elsewhere)).toBeUndefined();
    const focused = surfaces.focused.value;
    if (focused.kind === "page") expect(focused.element()).toBe(sb.content);
  });

  it("keeps a field focused while its command palette has the focus, and gives it back as SilverBullet gives its editor the focus from there", () => {
    const sb = silverBullet();
    const one = field(true);
    registered(one);
    one.focus();
    sb.palette.focus();
    expect(surfaces.keeps(sb.palette)).toBe(true);
    expect(surfaces.focused.value).toEqual({ kind: "field", field: one });
    // (The palette gone first, the focus at nothing: kept, as the host holds it)
    sb.palette.blur();
    expect(surfaces.keeps(null)).toBe(true);
    expect(surfaces.keeps(document.body)).toBe(true);
    // (SilverBullet's editor focused as the palette closes)
    sb.content.focus();
    expect(one.focused).toBe(2);
    expect(one.element.shadowRoot!.activeElement).toBe(one.inner);
    expect(surfaces.focused.value).toEqual({ kind: "field", field: one });
    // Once given back, nothing is kept by nothing, and the page's text focused again is the page's
    expect(surfaces.keeps(null)).toBe(false);
    sb.content.focus();
    expect(surfaces.focused.value.kind).toBe("page");
  });

  it("makes the page's editor focused where the focus goes from the palette into the page by a press, or elsewhere", () => {
    const sb = silverBullet();
    const one = field();
    registered(one);
    one.focus();
    sb.palette.focus();
    // (A touch's focus moves after its pointerup, at its mousedown: the press still counts)
    press(sb.line);
    sb.content.focus();
    expect(one.focused).toBe(1);
    expect(surfaces.focused.value.kind).toBe("page");
    one.focus();
    sb.palette.focus();
    sb.elsewhere.focus();
    sb.content.focus();
    expect(surfaces.focused.value.kind).toBe("page");
  });

  it("gives the focus back where a command was picked in the palette by a press, its click done", () => {
    const sb = silverBullet();
    const one = field();
    registered(one);
    one.focus();
    sb.palette.focus();
    press(sb.palette, true);
    sb.content.focus();
    expect(one.focused).toBe(2);
    expect(surfaces.focused.value).toEqual({ kind: "field", field: one });
  });

  it("ends the hold a while after the palette is gone with the focus at nothing, nothing asking meanwhile; the field left then", () => {
    vi.useFakeTimers();
    try {
      const sb = silverBullet();
      const one = field();
      registered(one);
      one.focus();
      sb.palette.focus();
      sb.palette.closest(".sb-modal")!.remove();
      // (Its own look ends it, a second or so after, and stops: no timer left)
      vi.advanceTimersByTime(1600);
      expect(vi.getTimerCount()).toBe(0);
      expect(surfaces.keeps(null)).toBe(false);
      sb.content.focus();
      expect(one.focused).toBe(1);
      expect(surfaces.focused.value.kind).toBe("page");
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps the hold while the palette is gone a moment only, the focus given back then", () => {
    vi.useFakeTimers();
    try {
      const sb = silverBullet();
      const one = field();
      registered(one);
      one.focus();
      sb.palette.focus();
      sb.palette.closest(".sb-modal")!.remove();
      vi.advanceTimersByTime(500);
      expect(surfaces.keeps(null)).toBe(true);
      sb.content.focus();
      expect(one.focused).toBe(2);
      expect(surfaces.focused.value).toEqual({ kind: "field", field: one });
    } finally {
      vi.useRealTimers();
    }
  });

  it("forgets a press a task after its click or its cancel, and not as the focus goes through a companion", () => {
    vi.useFakeTimers();
    try {
      const sb = silverBullet();
      const one = field();
      registered(one);
      const companion = document.createElement("button");
      document.body.append(companion);
      surfaces.markCompanion(companion);
      // A press into the page clicked, a task gone: the host's giving back is no press
      one.focus();
      sb.palette.focus();
      press(sb.line, true);
      vi.advanceTimersByTime(0);
      sb.content.focus();
      expect(one.focused).toBe(2);
      // A press into the page cancelled (a scroll), a task gone: the same
      sb.palette.focus();
      sb.line.dispatchEvent(new Event("pointerdown", { bubbles: true }));
      sb.line.dispatchEvent(new Event("pointercancel", { bubbles: true }));
      vi.advanceTimersByTime(0);
      sb.content.focus();
      expect(one.focused).toBe(3);
      // A press into the page whose focus goes through a companion first: still the user's
      sb.palette.focus();
      press(sb.line);
      companion.focus();
      sb.content.focus();
      expect(one.focused).toBe(3);
      expect(surfaces.focused.value.kind).toBe("page");
    } finally {
      vi.useRealTimers();
    }
  });

  /** SilverBullet's keeper of a phone's keyboard, focused as it runs a command before its palette takes the focus */
  const keeper = () => {
    const input = document.createElement("input");
    input.type = "text";
    input.setAttribute("aria-hidden", "true");
    input.tabIndex = -1;
    document.body.append(input);
    return input;
  };

  it("keeps a field focused through SilverBullet's keeper of a phone's keyboard, then its palette, and gives it back from there", () => {
    const sb = silverBullet();
    const one = field(true);
    registered(one);
    one.focus();
    const kept = keeper();
    kept.focus();
    expect(surfaces.keeps(kept)).toBe(true);
    expect(surfaces.focused.value).toEqual({ kind: "field", field: one });
    sb.palette.focus();
    // (A command picked in the palette by a tap)
    press(sb.palette, true);
    sb.palette.blur();
    expect(surfaces.keeps(null)).toBe(true);
    sb.content.focus();
    expect(one.focused).toBe(2);
    expect(surfaces.focused.value).toEqual({ kind: "field", field: one });
  });

  it("takes no field of the body's own for the keeper but a hidden one out of Tab's way", () => {
    silverBullet();
    const one = field();
    registered(one);
    const plain = document.createElement("input");
    document.body.append(plain);
    const kept = keeper();
    expect(surfaces.keeps(kept)).toBe(true);
    expect(surfaces.keeps(plain)).toBe(false);
    // (Nor one hidden elsewhere than in the body itself)
    const inside = keeper();
    document.querySelector("#sb-main")!.append(inside);
    expect(surfaces.keeps(inside)).toBe(false);
  });

  it("ends the hold of the keeper a while after SilverBullet blurs it, the keeper kept in the page; the field left then", () => {
    vi.useFakeTimers();
    try {
      const sb = silverBullet();
      const one = field();
      registered(one);
      one.focus();
      const kept = keeper();
      kept.focus();
      vi.advanceTimersByTime(500);
      expect(surfaces.keeps(null)).toBe(true);
      // (Blurred, no palette after it: the focus at nothing)
      kept.blur();
      vi.advanceTimersByTime(1600);
      expect(vi.getTimerCount()).toBe(0);
      expect(surfaces.keeps(null)).toBe(false);
      sb.content.focus();
      expect(one.focused).toBe(1);
      expect(surfaces.focused.value.kind).toBe("page");
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps the hold of the keeper blurred with no palette after it a moment only, the focus given back then as from the palette", () => {
    vi.useFakeTimers();
    try {
      const sb = silverBullet();
      const one = field();
      registered(one);
      one.focus();
      const kept = keeper();
      kept.focus();
      // (A command that opens no palette: the keeper blurred, the focus at the body)
      kept.blur();
      expect(document.activeElement).toBe(document.body);
      expect(surfaces.keeps(document.body)).toBe(true);
      expect(surfaces.focused.value).toEqual({ kind: "field", field: one });
      vi.advanceTimersByTime(500);
      expect(surfaces.keeps(null)).toBe(true);
      // (SilverBullet's editor focused within the hold: the field focused again, its hold ended and its look stopped,
      // no timer left once jsdom's own of the focus have run)
      sb.content.focus();
      expect(one.focused).toBe(2);
      expect(surfaces.focused.value).toEqual({ kind: "field", field: one });
      expect(surfaces.keeps(null)).toBe(false);
      vi.advanceTimersByTime(0);
      expect(vi.getTimerCount()).toBe(0);
      expect(surfaces.focused.value).toEqual({ kind: "field", field: one });
    } finally {
      vi.useRealTimers();
    }
  });

  it("gives back no field ended while the palette had the focus", () => {
    const sb = silverBullet();
    const one = field();
    const end = registered(one);
    one.focus();
    sb.palette.focus();
    end();
    sb.content.focus();
    expect(one.focused).toBe(1);
    expect(surfaces.focused.value.kind).toBe("page");
  });

  it("gives the page's editor the focus as its surface asks", () => {
    const sb = silverBullet();
    const page = surfaces.focused.value;
    expect(page.kind).toBe("page");
    if (page.kind === "page") page.focus();
    expect(document.activeElement).toBe(sb.content);
  });
});
