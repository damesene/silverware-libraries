// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type TestHost, testHost } from "silverware-core/testing";
import type { Settings } from "../config.ts";
import { Controller, MORE_ACTION } from "./controller.ts";
import type { Toolbar } from "./toolbars.ts";
// (SilverBullet's page as the binding tells it, as it loads)
import "../host/silverbullet/dom.ts";
// (The core's page geometry handed SilverBullet's panels, as its binding does as it loads: none without it)
import { page, providePage } from "../../../silverware-core/src/page.ts";
import { navPanelsOf } from "../../../silverware-core/src/host/silverbullet/navpanels.ts";
import { surfaces } from "silverware-core";
import { provideSurfaces } from "../../../silverware-core/src/surfaces.ts";
import { surfacesSideOf } from "../../../silverware-core/src/host/silverbullet/surfaces.ts";
import { COMPANION_ATTRIBUTE, textareaEditor, type TextEditor } from "../../../shared/editor.ts";
import type { Action } from "./action.ts";

// Docked at the bottom, shown always: shown as the controller starts, room kept for it
const DOCKED: Toolbar = { name: "Docked", useFor: ["click", "touch"], placement: "bottom", show: "always", rows: [[{ id: MORE_ACTION.id }]] };
const SETTINGS: Settings = { toolbars: [DOCKED], modules: new Set(), wordAtCaret: false, migrated: {} };
// The docked bar's height (jsdom lays nothing out)
const HEIGHT = 48;

const placed = (element: Element, left: number, right: number) => (element.getBoundingClientRect = () => new DOMRect(left, 0, right - left, 700));

/** The core's test host, an empty page open, its selection read by a spy */
function hostOf(): TestHost {
  return testHost({ pages: { Page: "" }, open: "Page", overrides: { getSelection: vi.fn(async () => ({ from: 0, to: 0 })) } });
}

/** SilverBullet's space tree over the left part of the page's editor (a phone's) */
function spaceTree(): HTMLElement {
  const tree = Object.assign(document.createElement("div"), { className: "sb-nav-root sb-nav-root-lhs" });
  placed(tree, 0, 300);
  return tree;
}

const bar = () => document.querySelector(".swb-bar");
const shown = () => !!bar()?.classList.contains("swb-visible");
const rootVariable = (name: string) => document.documentElement.style.getPropertyValue(name);

describe("The toolbar and the core's page geometry", () => {
  let controller: Controller | undefined;

  beforeEach(() => {
    // The page's editor laid out, as the core's panels measure what lies over it, the caret in its text (shown always,
    // the toolbar is shown again at the caret as the modules' actions are read)
    document.body.innerHTML = `<div id="sb-main"><div id="sb-editor"><div class="cm-editor"><div class="cm-content">The end</div></div></div></div>`;
    placed(document.querySelector(".cm-editor")!, 0, 400);
    const caret = document.createRange();
    caret.setStart(document.querySelector(".cm-content")!.firstChild!, 4);
    document.getSelection()!.removeAllRanges();
    document.getSelection()!.addRange(caret);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(HEIGHT);
    providePage({ panels: navPanelsOf(document) });
  });

  afterEach(() => {
    controller?.stop();
    controller = undefined;
    providePage({});
    vi.restoreAllMocks();
    page.setRoom("top", undefined);
    page.setRoom("bottom", undefined);
    document.getSelection()!.removeAllRanges();
    document.body.innerHTML = "";
  });

  function start(made = hostOf()): TestHost {
    controller = new Controller(document, made.host, {}, SETTINGS, () => [MORE_ACTION], () => [], async () => {});
    controller.start();
    return made;
  }

  it("keeps the room of the bar docked on the core's page, and gives it back as it stops", async () => {
    start();
    await vi.waitFor(() => expect(shown()).toBe(true), { timeout: 5_000 });
    // The variables the other plugins read (--sw-room-bottom) and the style page's own, both its height
    expect(rootVariable("--sw-room-bottom")).toBe(`${HEIGHT}px`);
    expect(rootVariable("--swb-docked-bottom")).toBe(`${HEIGHT}px`);
    expect(rootVariable("--sw-room-top")).toBe("");
    expect(page.room.bottom.value).toBe(HEIGHT);
    controller!.stop();
    controller = undefined;
    expect(rootVariable("--sw-room-bottom")).toBe("");
    expect(page.room.bottom.value).toBeUndefined();
  });

  it("stays, shown always and docked, as its actions are read anew with no caret in the page's text", async () => {
    start();
    await vi.waitFor(() => expect(shown()).toBe(true), { timeout: 5_000 });
    // The page's text without the focus (SilverBullet's editor not focused yet, a command's action done elsewhere)
    document.getSelection()!.removeAllRanges();
    const showBar = vi.spyOn(Controller.prototype as unknown as { showBar: () => void }, "showBar");
    controller!.refreshActions();
    // Shown again at its edge: the bar kept, its room too
    await vi.waitFor(() => expect(showBar).toHaveBeenCalled(), { timeout: 5_000 });
    expect(shown()).toBe(true);
    expect(rootVariable("--sw-room-bottom")).toBe(`${HEIGHT}px`);
  });

  it("stands back as the core's page tells a panel came over the page, its room given back, and shows again as it goes, nothing else told", async () => {
    start();
    await vi.waitFor(() => expect(shown()).toBe(true), { timeout: 5_000 });
    const tree = spaceTree();
    document.body.append(tree);
    await vi.waitFor(() => expect(shown()).toBe(false), { timeout: 5_000 });
    expect(rootVariable("--sw-room-bottom")).toBe("");
    tree.remove();
    await vi.waitFor(() => expect(shown()).toBe(true), { timeout: 5_000 });
    expect(rootVariable("--sw-room-bottom")).toBe(`${HEIGHT}px`);
  });

  it("shows nothing, nor reads the page for it, while a panel lies over the page as it starts", async () => {
    document.body.append(spaceTree());
    const made = start();
    // (Its read of the page, shown always, comes as it starts: none there)
    expect(made.api.getSelection).not.toHaveBeenCalled();
    expect(shown()).toBe(false);
    expect(rootVariable("--sw-room-bottom")).toBe("");
  });

  it("shows without the core's binding (the playground): no panels then", async () => {
    providePage({});
    document.body.append(spaceTree());
    start();
    await vi.waitFor(() => expect(shown()).toBe(true), { timeout: 5_000 });
  });

  it("follows the core's panels while it runs, and no more once stopped", () => {
    start();
    const watch = vi.fn<(listener: () => void) => () => void>();
    const end = vi.fn();
    watch.mockReturnValue(end);
    // (Handed while the controller watches: the core's page watches the new panels at once)
    providePage({ panels: { beside: (view) => view, overPage: () => false, watch } });
    expect(watch).toHaveBeenCalledTimes(1);
    controller!.stop();
    controller = undefined;
    expect(end).toHaveBeenCalledTimes(1);
  });
});

describe("The toolbar and the core's editing surfaces", () => {
  let controller: Controller | undefined;
  let field: TextEditor;
  let ends: (() => void)[] = [];
  // An action writing X in place of the selection
  const X: Action = { id: "formats.x", label: "X", icon: "", group: "Test", edit: (context) => ({ from: context.from, to: context.to, insert: "X" }) };

  beforeEach(() => {
    // SilverBullet's page's editor, its command palette open, a field of a plugin's (a grid's cell), an input elsewhere
    document.body.innerHTML = `<div id="sb-main"><div id="sb-editor"><div class="cm-editor"><div class="cm-content" tabindex="0">Page text</div></div></div></div><div class="sb-nav-root sb-nav-root-modal"><input class="palette"></div><input class="elsewhere">`;
    provideSurfaces(surfacesSideOf(document));
    field = textareaEditor(document, { text: "Cell text", selection: { from: 0, to: 4 } });
    document.body.append(field.element);
    // (Silverware Editor registers its own editors; this one stands for them)
    ends.push(surfaces.register(field));
  });

  afterEach(() => {
    controller?.stop();
    controller = undefined;
    for (const end of ends) end();
    ends = [];
    provideSurfaces(undefined);
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  function start(made = hostOf()): TestHost {
    const settings: Settings = { ...SETTINGS, toolbars: [{ ...DOCKED, show: "selection" }] };
    controller = new Controller(document, made.host, {}, settings, () => [X, MORE_ACTION], () => [], async () => {});
    controller.start();
    return made;
  }

  const run = (action: Action) => (controller as unknown as { run(action: Action): Promise<void> }).run(action);
  const $ = (selector: string) => document.querySelector<HTMLElement>(selector)!;

  it("writes an action into the field the core says is focused, not the page", async () => {
    const made = start();
    const replace = vi.spyOn(made.api, "replaceRange");
    field.focus();
    field.setSelection(0, 4);
    await run(X);
    expect(field.getText()).toBe("X text");
    expect(replace).not.toHaveBeenCalled();
  });

  it("keeps writing into the field while the focus is in its bar, its popup, any companion or SilverBullet's command palette", async () => {
    start();
    // (Its own elements marked companions through the core)
    for (const element of document.querySelectorAll(".swb-bar, .swb-popup")) expect(element.hasAttribute(COMPANION_ATTRIBUTE)).toBe(true);
    field.focus();
    field.setSelection(0, 4);
    const companion = document.createElement("button");
    document.body.append(companion);
    surfaces.markCompanion(companion);
    companion.focus();
    await run(X);
    expect(field.getText()).toBe("X text");
    field.setSelection(2, 6);
    $(".palette").focus();
    await run(X);
    expect(field.getText()).toBe("X X");
  });

  it("writes into the page's text once the focus went anywhere else", async () => {
    const made = start();
    const replace = vi.spyOn(made.api, "replaceRange");
    field.focus();
    $(".elsewhere").focus();
    await run(X);
    expect(field.getText()).toBe("Cell text");
    expect(replace).toHaveBeenCalledWith(0, 0, "X");
    expect(made.pages.get("Page")).toBe("X");
  });
});

describe("The toolbar's popup and panel and a selection made while one is open", () => {
  const BY_SELECTION: Toolbar = { name: "Float", useFor: ["click", "touch"], placement: "selection", show: "selection", rows: [[{ id: MORE_ACTION.id }]] };
  // An action of a panel of its own (the emoji picker's kind)
  const PANEL: Action = { id: "actions.panel", label: "Panel", icon: "", group: "Test", panel: ({ element }) => void element.append(document.createElement("input")) };
  let controller: Controller | undefined;
  let ends: (() => void)[] = [];
  // Where the editor's selection is, as the host reads it
  const selection = { from: 0, to: 3 };

  afterEach(() => {
    controller?.stop();
    controller = undefined;
    for (const end of ends) end();
    ends = [];
    provideSurfaces(undefined);
    vi.restoreAllMocks();
    document.getSelection()!.removeAllRanges();
    document.body.innerHTML = "";
  });

  function start(): HTMLElement {
    document.body.innerHTML = `<div id="sb-main"><div id="sb-editor"><div class="cm-editor"><div class="cm-content" contenteditable="true">The end of it</div></div></div></div>`;
    selection.from = 0;
    selection.to = 3;
    const made = testHost({ pages: { Page: "The end of it" }, open: "Page", overrides: { getSelection: vi.fn(async () => ({ ...selection })) } });
    controller = new Controller(document, made.host, {}, { ...SETTINGS, toolbars: [BY_SELECTION] }, () => [PANEL, MORE_ACTION], () => [], async () => {});
    controller.start();
    return document.querySelector<HTMLElement>(".cm-content")!;
  }

  /** A range of the text (jsdom lays nothing out: its boxes given) */
  const rangeOf = (node: Node, from: number, to: number) => {
    const range = document.createRange();
    range.setStart(node, from);
    range.setEnd(node, to);
    range.getClientRects = () => [new DOMRect(10, 10, 30, 16)] as unknown as DOMRectList;
    range.getBoundingClientRect = () => new DOMRect(10, 10, 30, 16);
    return range;
  };
  const inner = () => controller as unknown as { selected(range: Range | undefined): Promise<void>; run(action: Action): Promise<void> };
  const popupShown = () => !!document.querySelector(".swb-popup.swb-visible");
  const panelShown = () => !!document.querySelector(".swb-panel.swb-visible");

  it("closes the popup as another place of the text is selected with the focus out of it, not as the text is drawn anew under the same selection", async () => {
    const content = start();
    await inner().selected(rangeOf(content.firstChild!, 0, 3));
    await controller!.showActions();
    expect(popupShown()).toBe(true);
    // The focus back in the text, the line drawn anew (another node), the same place selected: kept
    content.focus();
    content.replaceChildren(document.createTextNode("The end of it"));
    await inner().selected(rangeOf(content.firstChild!, 0, 3));
    expect(popupShown()).toBe(true);
    // Another place selected (a long press): closed
    Object.assign(selection, { from: 4, to: 7 });
    await inner().selected(rangeOf(content.firstChild!, 4, 7));
    expect(popupShown()).toBe(false);
  });

  it("closes an action's panel alike: kept as the text is drawn anew, closed by another place selected", async () => {
    const content = start();
    await inner().selected(rangeOf(content.firstChild!, 0, 3));
    await inner().run(PANEL);
    expect(panelShown()).toBe(true);
    content.focus();
    content.replaceChildren(document.createTextNode("The end of it"));
    await inner().selected(rangeOf(content.firstChild!, 0, 3));
    expect(panelShown()).toBe(true);
    Object.assign(selection, { from: 4, to: 7 });
    await inner().selected(rangeOf(content.firstChild!, 4, 7));
    expect(panelShown()).toBe(false);
  });

  it("compares with the popup's own context where no toolbar shows (opened by its command), not one a toolbar was shown by before", async () => {
    const content = start();
    // A toolbar shown by a selection, then gone with it
    await inner().selected(rangeOf(content.firstChild!, 0, 3));
    await inner().selected(undefined);
    // The popup by its command at another place, no selection of the page's to show a toolbar by
    Object.assign(selection, { from: 4, to: 7 });
    document.getSelection()!.removeAllRanges();
    await controller!.showActions();
    expect(popupShown()).toBe(true);
    content.focus();
    // That same place told: kept
    await inner().selected(rangeOf(content.firstChild!, 4, 7));
    expect(popupShown()).toBe(true);
  });

  it("closes the popup as the same place is selected in another field", async () => {
    // (The toolbar shown by a field's own selection, a range jsdom lays nothing out for: its boxes given)
    const proto = Range.prototype as unknown as Record<string, unknown>;
    proto.getClientRects = () => [new DOMRect(10, 10, 30, 16)];
    proto.getBoundingClientRect = () => new DOMRect(10, 10, 30, 16);
    ends.push(() => {
      delete proto.getClientRects;
      delete proto.getBoundingClientRect;
    });
    start();
    provideSurfaces(surfacesSideOf(document));
    const one = textareaEditor(document, { text: "The end of it", selection: { from: 0, to: 3 } });
    const two = textareaEditor(document, { text: "The end of it", selection: { from: 0, to: 3 } });
    document.body.append(one.element, two.element);
    ends.push(surfaces.register(one), surfaces.register(two));
    one.focus();
    one.setSelection(0, 3);
    const range = () => rangeOf(document.querySelector(".cm-content")!.firstChild!, 0, 3);
    await inner().selected(range());
    await controller!.showActions();
    expect(popupShown()).toBe(true);
    // The same from and to, in the other field
    two.focus();
    two.setSelection(0, 3);
    await inner().selected(range());
    expect(popupShown()).toBe(false);
  });
});
