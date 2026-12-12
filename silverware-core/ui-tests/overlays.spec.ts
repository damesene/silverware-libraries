// The overlays' stack in SilverBullet (docs/silverware-core.md, *Services* C; docs/silverware-core-work.md, step 6's
// *Done when*): two callers' overlays one over another (a dialog of one, a menu of the other opened from it: keys kept
// from SilverBullet, Esc to the top one, the focus back, a press beside), a holder leaving the page with what floats
// from it, and CodeMirror taking a block out of its view and back with a panel floated from it. The callers are a probe
// module beside the core importing it as a plugin's bundle does (no plugin: step 6, decision 3), its frames styled by
// the templates (shared/dialog.css) written for its bases, as a plugin's style page will have them.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
// @ts-expect-error: a script of the build (plain JavaScript), its functions tested as they are
import { sharedBlock } from "../../scripts/sharedstyles.mjs";
import { expect, test } from "./helpers.ts";

const template = (name: string) => readFileSync(join(import.meta.dirname, "..", "..", "shared", name), "utf8");

// The probe's look: the dialog's frame from its template, the menu's box and the floated panel placed by the core
const CSS = [
  sharedBlock(template("dialog.css"), "shared-dialog", "probe-dialog"),
  ".probe-dialog { width: 360px; }",
  ".probe-b-popup { position: fixed; z-index: var(--sw-layer-menu); min-width: 160px; background: Canvas; border: 1px solid GrayText; }",
  ".probe-floating { position: absolute; background: Canvas; border: 1px solid GrayText; }",
].join("\n");

// Two callers of the core, A drawing a dialog, B a menu opened from A's button; what floats from a block of the page
const PROBE = `import * as core from "./silverware-core.js";
document.head.insertAdjacentHTML("beforeend", ${JSON.stringify(`<style>${CSS}</style>`)});
const nodes = (html) => document.createRange().createContextualFragment(html);
const dialogs = new core.Dialogs(document, { base: "probe-dialog", closeIcon: "<svg viewBox='0 0 16 16'><path d='M4 4l8 8M12 4l-8 8' stroke='currentColor'/></svg>" });
const openMenu = (at) => core.overlays.menu(document, { look: { base: "probe-b" }, title: "B's menu", at, entries: [{ kind: "item", label: "One", run: () => {} }] });
const holder = () => [...document.querySelectorAll("#sb-main .cm-content [contenteditable='false']")].find((e) => e.textContent.includes("swk-holder"));
window.swkOverlays = {
  dialog() {
    // (Its content Preact's children, as a plugin's: the field focused by the caller once it is drawn)
    const content = core.h("div", null, core.h("input", { "aria-label": "A's field" }), core.h("button", { type: "button", onClick: (e) => openMenu(e.currentTarget) }, "More"));
    dialogs.open({ title: "A's dialog", content }).element.querySelector("input").focus();
  },
  lift() {
    const at = holder();
    const panel = nodes('<div class="probe-floating" data-testid="probe-lifted">Lifted</div>').firstElementChild;
    at.append(panel);
    core.overlays.float(panel, at, { at: "under", home: () => nodes('<span class="probe-home" hidden></span>').firstChild });
  },
  float() {
    const at = holder();
    const panel = nodes('<div class="probe-floating" data-testid="probe-floating">Floated</div>').firstElementChild;
    at.append(panel);
    window.swkPanel = panel;
    window.swkHolder = at;
    window.swkStop = core.overlays.float(panel, at, { at: "under", home: () => nodes('<span class="probe-home" hidden></span>').firstChild });
  },
  stop: () => window.swkStop(),
  same: () => holder() === window.swkHolder,
  where: () => (!window.swkPanel.isConnected ? (window.swkPanel.parentNode ? "beside its mark, out of the page" : "gone") : window.swkPanel.parentElement === document.body ? "in the body" : "in the page"),
};
export const ready = () => "ready";
`;

const PROBE_LINE = 'Probe: ${(function() return js.importFromSpace("Library/damesene/swk-overlays-probe.js").ready() end)()}';
const HOLDER_LINE = 'Holder: ${(function() return "swk-holder" end)()}';

type Probe = { swkOverlays: { dialog(): void; lift(): void; float(): void; stop(): void; same(): boolean; where(): string } };
const call = (page: Page, name: "dialog" | "lift" | "float") => page.evaluate((n) => (window as unknown as Probe).swkOverlays[n](), name);

async function opened(page: Page, space: { open(pages: Record<string, string>, open: string): Promise<void> }, text: string): Promise<void> {
  await space.open({ Page: text }, "Page");
  await expect(page.locator("#sb-editor")).toContainText("Probe: ready");
}

test("two callers' overlays one over another: keys kept from the page, Esc to the top one, the focus back, a press beside the top one", async ({ page, space, libraryFiles }) => {
  await libraryFiles("swk-overlays-probe.js", () => PROBE);
  await opened(page, space, ["# Page", "", PROBE_LINE, "", "Text of the page", ""].join("\n"));
  await page.locator("#sb-main .cm-line", { hasText: "Text of the page" }).click();
  await call(page, "dialog");
  const dialog = page.getByRole("dialog", { name: "A's dialog" });
  const field = dialog.getByRole("textbox", { name: "A's field" });
  await expect(field).toBeFocused();
  // Keys typed in the dialog are its own: SilverBullet's shortcut (its page picker's) never reaches the document, where
  // SilverBullet takes its shortcuts; the field takes what is typed after it, the page's text none of it
  await page.evaluate(() => {
    const heard: string[] = [];
    (window as unknown as { swkHeard: string[] }).swkHeard = heard;
    document.addEventListener("keydown", (event) => void heard.push(event.key));
  });
  await page.keyboard.press("ControlOrMeta+k");
  await page.keyboard.type("abc");
  await expect(field).toHaveValue("abc");
  expect(await page.evaluate(() => (window as unknown as { swkHeard: string[] }).swkHeard)).toEqual([]);
  await expect(page.locator("#sb-main .cm-content")).not.toContainText("abc");
  // B's menu over A's dialog
  await dialog.getByRole("button", { name: "More" }).click();
  const menu = page.getByTestId("probe-b-popup");
  await expect(menu).toBeVisible();
  const z = (testId: string) => page.getByTestId(testId).evaluate((e) => Number(getComputedStyle(e).zIndex));
  expect(await z("probe-b-popup")).toBeGreaterThan(await z("probe-dialog-backdrop"));
  // Esc: the top one alone, the focus back on what opened it
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "More" })).toBeFocused();
  // A press beside the menu, in the dialog under it: the menu closed, the dialog staying
  await dialog.getByRole("button", { name: "More" }).click();
  await expect(menu).toBeVisible();
  await dialog.getByRole("heading", { name: "A's dialog" }).click();
  await expect(menu).toHaveCount(0);
  await expect(dialog).toBeVisible();
  // Tab stays in the dialog
  await field.focus();
  // (Its stops: the × in its head, the field, its button: from the last, back to the first, and back again)
  await dialog.getByRole("button", { name: "More" }).focus();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: "Close (Esc)" })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(dialog.getByRole("button", { name: "More" })).toBeFocused();
  await expect(page.locator(".sb-nav-root-modal")).toHaveCount(0);
  // Esc closes the dialog, the focus back in the page's text
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.locator("#sb-main .cm-content")).toBeFocused();
});

test("what floats from a holder in the page goes as the holder leaves it", async ({ page, space, libraryFiles }) => {
  await libraryFiles("swk-overlays-probe.js", () => PROBE);
  await opened(page, space, ["# Page", "", PROBE_LINE, "", HOLDER_LINE, ""].join("\n"));
  await expect(page.locator("#sb-main .cm-content [contenteditable='false']", { hasText: "swk-holder" })).toBeAttached();
  await call(page, "lift");
  await expect(page.locator("body > [data-testid='probe-lifted']")).toBeVisible();
  // The holder's line written over (as SilverBullet's own edit: the cursor not taken there first): its widget out of
  // the page
  await page.evaluate(() => {
    const view = (window as unknown as { client: { editorView: { state: { doc: { toString(): string } }; dispatch(spec: unknown): void } } }).client.editorView;
    const text = view.state.doc.toString();
    const from = text.indexOf("Holder:");
    view.dispatch({ changes: { from, to: text.indexOf("\n", from), insert: "No holder" } });
  });
  await expect(page.locator("#sb-main .cm-content")).not.toContainText("swk-holder");
  await expect(page.locator("body > [data-testid='probe-lifted']")).toHaveCount(0);
});

test("a panel floated from a block goes back beside its mark while CodeMirror takes the block out of its view", async ({ page, space, libraryFiles }) => {
  await libraryFiles("swk-overlays-probe.js", () => PROBE);
  const lines = Array.from({ length: 400 }, (_, i) => `Line ${i + 1} of the page`);
  await opened(page, space, ["# Page", "", PROBE_LINE, "", HOLDER_LINE, "", ...lines, ""].join("\n"));
  await expect(page.locator("#sb-main .cm-content [contenteditable='false']", { hasText: "swk-holder" })).toBeAttached();
  await call(page, "float");
  const where = () => page.evaluate(() => (window as unknown as Probe).swkOverlays.where());
  expect(await where()).toBe("in the body");
  await expect(page.locator("body > [data-testid='probe-floating']")).toBeVisible();
  // Scrolled far: CodeMirror takes the block's line out of its view
  await page.locator("#sb-main .cm-scroller").evaluate((scroller) => scroller.scrollTo(0, scroller.scrollHeight));
  await expect.poll(where).toBe("beside its mark, out of the page");
  await expect(page.getByTestId("probe-floating")).toHaveCount(0);
  // Back: the block in the page again. Its widget the same element (a code widget's, SilverBullet keeping it): the panel
  // in the body again; drawn anew (an inline expression's, as here in 3.0.0): the panel left beside its mark in the
  // old one, out of the page, until what it belongs to ends it
  await page.locator("#sb-main .cm-scroller").evaluate((scroller) => scroller.scrollTo(0, 0));
  await expect(page.locator("#sb-main .cm-content [contenteditable='false']", { hasText: "swk-holder" })).toBeAttached();
  // (SilverBullet 3.0.0 draws an inline expression's widget anew: should it keep it, this fails, and the panel's way
  // back into the body is checked here instead)
  expect(await page.evaluate(() => (window as unknown as Probe).swkOverlays.same())).toBe(false);
  expect(await where()).toBe("beside its mark, out of the page");
  await page.evaluate(() => (window as unknown as Probe).swkOverlays.stop());
  expect(await where()).toBe("gone");
  await expect(page.getByTestId("probe-floating")).toHaveCount(0);
});
