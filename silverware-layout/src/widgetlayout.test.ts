// @vitest-environment jsdom
// The widgets laid out and their handle over SilverBullet's page (host/silverbullet/dom.ts, as the playground imitates
// it) and Silverware Core's page geometry: the handle steps back from a panel lying over the page as the core tells one
// came or went, and a widget whose sizes follow the content's scale is shown and written at the scale of 1.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LayoutProvider } from "../../shared/layout.ts";
import { Registry } from "./core/registry.ts";
import { silverBulletPage } from "./host/silverbullet/dom.ts";
import { layOutWidgets } from "./widgetlayout.ts";
// (The core's page geometry handed SilverBullet's panels, as its binding does as it loads: none without it)
import { page as pageGeometry, providePage } from "../../silverware-core/src/page.ts";
import { navPanelsOf } from "../../silverware-core/src/host/silverbullet/navpanels.ts";
import { surfaces } from "silverware-core";
import { COMPANION_ATTRIBUTE } from "../../shared/editor.ts";

const at = (element: Element, left: number, top: number, right: number, bottom: number) => (element.getBoundingClientRect = () => new DOMRect(left, top, right - left, bottom - top));

/** SilverBullet's page imitated (jsdom lays nothing out: its scroller the window's 1024 px, a widget 100 to 500 px in it) and its widgets laid out */
function laidOut(provider: Partial<LayoutProvider> = {}) {
  document.body.innerHTML = `<div id="sb-editor"><div id="sb-main"><div class="cm-editor"><div class="cm-scroller"><div class="cm-content"><div class="w"></div></div></div></div></div></div>`;
  // (The handle looks beside a widget's edge for another: nothing there)
  document.elementFromPoint = () => null;
  at(document.querySelector("#sb-editor")!, 0, 0, 1024, 768);
  at(document.querySelector(".cm-scroller")!, 0, 0, 1024, 768);
  const widget = document.querySelector<HTMLElement>(".w")!;
  at(widget, 100, 100, 500, 300);
  const write = vi.fn<LayoutProvider["write"]>(async () => undefined);
  const registry = new Registry(() => undefined);
  registry.register({ name: "test", selector: ".w", read: () => ({ width: "400" }), write, ...provider });
  const { handle } = layOutWidgets(document, silverBulletPage(document), registry, { guides: () => [], enabled: () => true, problem: () => undefined });
  const point = () => widget.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: 300, clientY: 200 }));
  return { widget, handle, write, point };
}

afterEach(() => {
  vi.restoreAllMocks();
  providePage({});
  pageGeometry.setContentScale(1);
  document.body.innerHTML = "";
});

describe("the widgets' layout over the core's page geometry", () => {
  it("hides the handle while a panel over the page (the space tree) would lie under it, as the core tells it came, and shows it as it goes", async () => {
    providePage({ panels: navPanelsOf(document) });
    const { widget, handle, point } = laidOut();
    point();
    expect(handle.shownFor).toBe(widget);
    // The space tree opened over the page's left part (it scrolls and resizes nothing): the handle, beside the widget's
    // right edge at 506 px, under it
    const tree = Object.assign(document.createElement("div"), { className: "sb-nav-root sb-nav-root-lhs" });
    at(tree, 0, 0, 600, 768);
    document.body.append(tree);
    await vi.waitFor(() => expect(handle.shownFor).toBeUndefined(), { timeout: 5_000 });
    // Closed: the handle back beside its widget, kept meanwhile
    tree.remove();
    await vi.waitFor(() => expect(handle.shownFor).toBe(widget), { timeout: 5_000 });
  });

  it("marks its handle a companion of an editor through the core for a widget in an editor's field alone", async () => {
    const mark = vi.spyOn(surfaces, "markCompanion");
    const { widget, handle, point } = laidOut();
    point();
    expect(handle.shownFor).toBe(widget);
    const box = mark.mock.calls.at(-1)![0];
    expect(mark).toHaveBeenLastCalledWith(box, false);
    expect(box.hasAttribute(COMPANION_ATTRIBUTE)).toBe(false);
    // The same widget drawn in a field's shadow root (a grid's cell edited): pointed at, the handle its editor's companion
    const field = document.createElement("div");
    widget.replaceWith(field);
    field.attachShadow({ mode: "open" }).append(widget);
    await vi.waitFor(() => expect(widget.hasAttribute("data-swl-in-shadow")).toBe(true), { timeout: 5_000 });
    // (Out of its shadow root to the document's listener)
    widget.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, composed: true, clientX: 300, clientY: 200 }));
    expect(mark).toHaveBeenLastCalledWith(box, true);
    expect(box.hasAttribute(COMPANION_ATTRIBUTE)).toBe(true);
    expect(surfaces.keeps(box)).toBe(true);
  });

  it("without the core's binding (the playground) no panel narrows the view: the handle stays", async () => {
    const { widget, handle, point } = laidOut();
    point();
    const tree = Object.assign(document.createElement("div"), { className: "sb-nav-root sb-nav-root-lhs" });
    at(tree, 0, 0, 600, 768);
    document.body.append(tree);
    expect(silverBulletPage(document).view()).toEqual({ top: 0, bottom: 768 });
    window.dispatchEvent(new Event("resize"));
    expect(handle.shownFor).toBe(widget);
  });

  it("tells the view's watcher as the core's panels change, not as it starts, and no more once ended", async () => {
    // (The core's one watcher: what it is told reaches every subscriber, a handle of another test's too)
    let tell = () => {};
    const watch = (listener: () => void) => {
      tell = listener;
      return () => undefined;
    };
    providePage({ panels: { beside: (view) => view, overPage: () => false, watch } });
    const listener = vi.fn();
    const stop = silverBulletPage(document).watchView!(listener);
    expect(listener).not.toHaveBeenCalled();
    tell();
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    tell();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("a widget whose sizes follow the content's scale: widened by the arrow keys, shown and written at the scale of 1", async () => {
    const { widget, handle, write, point } = laidOut({ scales: true });
    pageGeometry.setContentScale(1.5);
    point();
    expect(handle.shownFor).toBe(widget);
    // 400 px on the screen, 10 more: 410 / 1.5 kept
    document.querySelector<HTMLElement>(".swl-handle-bar")!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(widget.getAttribute("data-swl-width")).toBe("273");
    await vi.waitFor(() => expect(write).toHaveBeenCalledWith(widget, { width: "273" }), { timeout: 5_000 });
  });

  it("a widget whose sizes do not follow it: written as on the screen, whatever the scale", async () => {
    const { widget, write, point } = laidOut();
    pageGeometry.setContentScale(1.5);
    point();
    document.querySelector<HTMLElement>(".swl-handle-bar")!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    await vi.waitFor(() => expect(write).toHaveBeenCalledWith(widget, { width: "410" }), { timeout: 5_000 });
  });
});
