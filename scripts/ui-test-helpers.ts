// What every plugin's interaction tests (each plugin's ui-tests/helpers.ts) share: kept here once, re-exported by
// each helpers file so a test imports it from its own.
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { loaded, watchReloads } from "./silverbullet-loaded.ts";
import { silverBulletsOwnError } from "./silverbullet-noise.ts";
import { configFile, silverbulletServer } from "./silverbullet-servers.ts";

/**
 * Where an element is once laid out: waited for (a write, a hover or a save may render it anew meanwhile, and
 * SilverBullet draws a widget's element anew with any change of its editor: a box read at once may be none). For a
 * single read; inside an `expect.poll` read `boundingBox()` itself, a null only polled again
 */
export async function boxOf(target: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  let box: { x: number; y: number; width: number; height: number } | null = null;
  await expect.poll(async () => (box = await target.boundingBox()) !== null).toBe(true);
  return box!;
}

// As a user on each device presses (the baselines open their parts so: a desktop clicks, a phone taps)

/** Whether the page is a phone's (a touch screen: no hover, a long press for a menu) */
export const onPhone = (page: Page) => page.evaluate(() => matchMedia("(pointer: coarse)").matches);

/** A press as a user makes it: a click, a tap at its centre on a phone */
export async function press(page: Page, target: Locator): Promise<void> {
  if (!(await onPhone(page))) return target.click();
  await expect(target).toBeVisible();
  await target.scrollIntoViewIfNeeded();
  const box = await boxOf(target);
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
}

type Commands = { clientSystem?: { commandHook?: { buildAllCommands(): Map<string, unknown> } } };

/**
 * Waits until Space Lua has defined a command (it loads after the page): its plugin started. Asked of a client that may
 * still be starting (a page loaded again: its client there, its system not yet), as not yet defined, not as an error
 */
export async function commandDefined(page: Page, name: string): Promise<void> {
  await page.waitForFunction((command) => !!(window as unknown as { client?: Commands }).client?.clientSystem?.commandHook?.buildAllCommands().has(command), name);
}

/** A command run as the palette would, once Space Lua has defined it (it loads after the page) */
export async function runCommand(page: Page, name: string): Promise<void> {
  await commandDefined(page, name);
  await page.evaluate((command) => void (window as unknown as { client: { runCommandByName(name: string): Promise<void> } }).client.runCommandByName(command), name);
}

/** The page's text in SilverBullet's editor now */
export function editorText(page: Page): Promise<string> {
  return page.evaluate(() => (window as unknown as { client: { editorView: { state: { doc: { toString(): string } } } } }).client.editorView.state.doc.toString());
}

/** Whether a markdown field takes typing: not read only, its content read (`data-reading` gone) */
export function fieldReady(field: Locator): Promise<boolean> {
  return field.evaluate((root: HTMLElement) => root.dataset.reading === undefined && !(root instanceof HTMLTextAreaElement && root.readOnly));
}

/**
 * Runs `action`, which asks a question to confirm, answers it (`yes`: OK) and gives the question: SilverBullet's own
 * dialog there (`editor.confirm`, which the browser's dialog event misses), the browser's confirm in the playground
 */
export async function answerConfirm(page: Page, onSilverBullet: boolean, yes: boolean, action: () => Promise<void>): Promise<string> {
  if (onSilverBullet) {
    await action();
    const prompt = page.locator("dialog.sb-modal-box .sb-prompt");
    const question = (await prompt.locator("label").textContent()) ?? "";
    await prompt.locator(".sb-prompt-buttons button", { hasText: yes ? "Ok" : "Cancel" }).click();
    await expect(prompt).toHaveCount(0);
    return question;
  }
  const asked = new Promise<string>((resolve) =>
    page.once("dialog", (dialog) => {
      resolve(dialog.message());
      void (yes ? dialog.accept() : dialog.dismiss());
    }),
  );
  await action();
  return asked;
}

/**
 * Silverware Editor's CodeMirror loaded and evaluated (it loads when the browser is idle after SilverBullet starts: a
 * field opened before is the stand-in's, a plain text area), so a field opened next is CodeMirror's: its file's request
 * seen ended, then the module imported here too, which resolves once it is evaluated (its own import's handler, there
 * first, has kept it by then). SilverBullet only: the playground loads no Silverware Editor, so it fails there at once
 */
export async function editorLoaded(page: Page): Promise<void> {
  if (!(await page.evaluate(() => "client" in window))) throw new Error("editorLoaded: SilverBullet only (the playground loads no Silverware Editor)");
  const file = await page.waitForFunction(() => performance.getEntriesByType("resource").find((entry) => entry.name.includes("silverware-editor-codemirror.js") && (entry as PerformanceResourceTiming).responseEnd > 0)?.name);
  const url = (await file.jsonValue()) as string;
  await page.evaluate(async (from) => void (await import(from)), url);
}

/**
 * The page's grids drawn (Silverware Layout's `<grid>`, `count` of them; one shown from an embedded page not counted).
 * SilverBullet draws them by its custom syntax, a definition of Space Lua's: once its scripts are loaded, which the
 * page loaded (`loaded`, scripts/silverbullet-loaded.ts: its widgets ready follow its scripts) has waited for, its
 * editor's state built anew after them and after its first index; the count alone is waited for here. Measured
 * (2026-12-04, 112 calls over Layout's, Editor's and Assets' suites): the grids were there at once each time and
 * stayed (none drawn anew a moment later), so neither the page loaded again nor a pause is needed. SilverBullet only:
 * the playground draws no grid of SilverBullet's, so it fails there at once
 */
export async function gridsDrawn(page: Page, count = 1): Promise<void> {
  if (!(await page.evaluate(() => "client" in window))) throw new Error("gridsDrawn: SilverBullet only (the playground draws no grid of SilverBullet's)");
  await expect(page.locator("#sb-main").getByTestId("swl-grid")).toHaveCount(count);
}

/**
 * Silverware Core's `overlays.overWindow` ended: nothing shown over the whole window any more, as the plugins reading
 * it (Silverware Toolbar standing back) are told. Its end comes some 100 ms after the last mark
 * (`data-silverware-over-window`) leaves the page (silverware-core/src/ui/marks.ts, `ENDED_MS`), so a test waiting for
 * a plugin's own class or the mark alone acts before it. The core's module imported here is the one the plugins have
 * (one module per window, by its URL). SilverBullet only: the playground loads no core's bundle
 */
export async function overWindowEnded(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const url = performance.getEntriesByType("resource").find((entry) => /\/silverware-core\.js(\?|$)/.test(entry.name))?.name;
    if (!url) throw new Error("overWindowEnded: Silverware Core's bundle not loaded (SilverBullet only)");
    const core = (await import(url)) as { overlays: { overWindow: { subscribe(told: (shown: boolean) => void): () => void } } };
    await new Promise<void>((resolve) => {
      let ended = false;
      let stop: (() => void) | undefined;
      // (Told at once as it subscribes, then as it changes)
      stop = core.overlays.overWindow.subscribe((shown) => {
        if (shown || ended) return;
        ended = true;
        stop?.();
        resolve();
      });
      if (ended) stop();
    });
  });
}

type Runs = { runCommandByName(name: string): Promise<void>; clientSystem?: { commandHook?: { buildAllCommands(): Map<string, unknown> } } };

/**
 * A command run as SilverBullet's palette would, where this SilverBullet has it (Navigate: Tree from its 3.0; a
 * plugin's once defined, which `commandDefined` waits for): whether it did. Not waited for (its run may wait for the
 * user, a dialog of its), a failure of it not told here; what it shows is waited for by the test
 */
export async function runSilverBulletCommand(page: Page, name: string): Promise<boolean> {
  return page.evaluate((command) => {
    const client = (window as unknown as { client?: Runs }).client;
    if (!client?.clientSystem?.commandHook?.buildAllCommands().has(command)) return false;
    void client.runCommandByName(command);
    return true;
  }, name);
}

/**
 * SilverBullet's System: Reload, as its palette runs it, waited for until Space Lua has run again (each plugin's init
 * and API pages run again on the modules already loaded, docs/silverware-core.md *Probes* 2; probed 2026-11-26: a
 * block counting its runs had run once more as this returned). What a plugin starts after its init page returns (a
 * database's modules, an editor's CodeMirror) is not waited for: a test waits for what it shows
 */
export async function reloadSpaceLua(page: Page): Promise<void> {
  await page.evaluate(() => (window as unknown as { client: { runCommandByName(name: string): Promise<void> } }).client.runCommandByName("System: Reload"));
}

/** Text put at the page's end through SilverBullet's editor, as typed: its widgets drawn for it */
export async function appendToPage(page: Page, text: string): Promise<void> {
  await page.evaluate((text) => {
    const view = (window as unknown as { client: { editorView: { state: { doc: { length: number } }; dispatch(spec: unknown): void } } }).client.editorView;
    view.dispatch({ changes: { from: view.state.doc.length, insert: text } });
  }, text);
}

// SilverBullet on a phone scrolls its editor to its own cursor each time it takes its editor for focused while it sees
// a keyboard (its client/components/keyboard_bar.tsx and client/lib/keyboard_viewport.ts, 3.0.0): what Silverware
// Core's binding keeps a field of ours from (silverware-core/src/host/silverbullet/focuskept.ts). Two ways it sees one:

/**
 * A key typed in the page's text (Shift, which moves nothing: a real key, not an Android keyboard's 229) while no on-screen keyboard is
 * measured: SilverBullet takes a hardware keyboard for there for the session (its `hardwareKeyboard`), as over plain
 * http (no VirtualKeyboard API, the layout resized with the keyboard: none measured) the first Enter did on a phone
 */
export async function hostSeesHardwareKeyboard(page: Page): Promise<void> {
  await expect(page.locator("#sb-main .cm-content")).toBeFocused();
  await page.keyboard.press("Shift");
}

/**
 * An on-screen keyboard as Chromium's VirtualKeyboard API tells one over https (`navigator.virtualKeyboard`, which
 * SilverBullet has overlay the page, pinning its layout above it): 300 px up while an editable element has the focus
 * (its shadow root's too), down when none has, in three steps a few frames apart as its animation. Set before the
 * page loads (it is read as SilverBullet and the plugins start): the page loaded again after this
 */
export async function standInVirtualKeyboard(page: Page): Promise<void> {
  await page.addInitScript((up) => {
    const keyboard = new EventTarget() as EventTarget & { overlaysContent: boolean; boundingRect: DOMRect };
    let height = 0;
    keyboard.overlaysContent = false;
    Object.defineProperty(keyboard, "boundingRect", { get: () => new DOMRect(0, innerHeight - height, innerWidth, height) });
    Object.defineProperty(Navigator.prototype, "virtualKeyboard", { configurable: true, get: () => keyboard });
    const editable = (element: Element | null): boolean => {
      let at = element;
      while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
      return !!at && (at.tagName === "INPUT" || at.tagName === "TEXTAREA" || (at as HTMLElement).isContentEditable);
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const follow = () => {
      clearTimeout(timer);
      const wanted = editable(document.activeElement) ? up : 0;
      if (wanted === height) return;
      const steps = [0.33, 0.66, 1].map((part) => Math.round(height + (wanted - height) * part));
      const step = () => {
        height = steps.shift()!;
        keyboard.dispatchEvent(new Event("geometrychange"));
        if (steps.length) timer = setTimeout(step, 60);
      };
      timer = setTimeout(step, 80);
    };
    document.addEventListener("focusin", follow, true);
    document.addEventListener("focusout", () => setTimeout(follow, 0), true);
  }, STAND_IN_KEYBOARD);
}

/**
 * Text typed as an Android on-screen keyboard types it (into whatever the browser's input method takes it for, not
 * necessarily the element with the focus): each key a keydown of no key known (`Unidentified`, code 229), the word
 * composed letter by letter, then committed. With an Android user agent CodeMirror takes such text through an
 * EditContext (Chromium's), which a key event with text, as `keyboard.type` sends, does not show
 */
export async function typeByOnScreenKeyboard(page: Page, text: string): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const key = { key: "Unidentified", windowsVirtualKeyCode: 229, nativeVirtualKeyCode: 229 };
  try {
    for (let typed = 1; typed <= text.length; typed++) {
      await cdp.send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...key });
      await cdp.send("Input.imeSetComposition", { text: text.slice(0, typed), selectionStart: typed, selectionEnd: typed });
      await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", ...key });
    }
    await cdp.send("Input.insertText", { text });
  } finally {
    await cdp.detach();
  }
}

/** How high the stand-in on-screen keyboard rises (`standInVirtualKeyboard`), in px */
export const STAND_IN_KEYBOARD = 300;

/**
 * The stand-in on-screen keyboard risen whole (`standInVirtualKeyboard`), and the frame after its last step drawn: what
 * follows its geometry (a field revealed above it, at once and a frame later) has done so
 */
export async function standInKeyboardRisen(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(() => (navigator as unknown as { virtualKeyboard: { boundingRect: DOMRect } }).virtualKeyboard.boundingRect.height)).toBe(STAND_IN_KEYBOARD);
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}

/** The stand-in on-screen keyboard down (`standInVirtualKeyboard`): it goes a few frames after the focus leaves */
export async function standInKeyboardDown(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(() => (navigator as unknown as { virtualKeyboard: { boundingRect: DOMRect } }).virtualKeyboard.boundingRect.height)).toBe(0);
}

/**
 * The window made `by` px shorter (or taller, less than 0), as a phone's browser does as its address bar shows or goes
 * while the page scrolls (some 56 px), and the frame after it drawn: what follows the window's size has done so
 */
export async function windowResizedBy(page: Page, by: number): Promise<void> {
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: size.width, height: size.height - by });
  await expect.poll(() => page.evaluate(() => innerHeight)).toBe(size.height - by);
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}

/**
 * A finger moved from one point to another, held there and lifted, as Chrome gets it (Playwright's touchscreen only
 * taps). Held, so Chrome starts no fling as it is lifted: a tap soon after would stop that fling and Chrome would drop
 * the tap (no click). The events are stamped a frame apart and the hold a while, in the past, as no real time passes.
 */
export async function swipe(page: Page, x: number, y: number, toX: number, toY: number, steps = 10): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const frame = 0.016;
  const hold = 0.2;
  const start = Date.now() / 1000 - (steps * frame + hold) - 1;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }], timestamp: start });
  for (let i = 1; i <= steps; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + ((toX - x) * i) / steps, y: y + ((toY - y) * i) / steps }], timestamp: start + i * frame });
  }
  const end = start + steps * frame + hold;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: toX, y: toY }], timestamp: end });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [], timestamp: end });
  await cdp.detach();
}

/** SilverBullet's editor's scroller scrolled by `by` px, as a finger would */
export async function scrollPageBy(page: Page, by: number): Promise<void> {
  await page.evaluate((by) => void (document.querySelector<HTMLElement>("#sb-main .cm-scroller")!.scrollTop += by), by);
}

/** SilverBullet's editor's scroller scrolled so an element's top lies `above` px over the window's bottom */
export async function laidAboveWindowBottom(target: Locator, above: number): Promise<void> {
  await target.evaluate((element, above) => {
    const scroller = document.querySelector<HTMLElement>("#sb-main .cm-scroller")!;
    scroller.scrollTop += element.getBoundingClientRect().top - (innerHeight - above);
  }, above);
}

/**
 * The field with the focus (within a shadow root too) and the part of the window seen round it, in px of the window:
 * SilverBullet's scroller's box, above the virtual keyboard where one is up
 */
export function focusedFieldAndSeen(page: Page): Promise<{ readonly top: number; readonly bottom: number; readonly seenTop: number; readonly seenBottom: number }> {
  return page.evaluate(() => {
    let field = document.activeElement;
    while (field?.shadowRoot?.activeElement) field = field.shadowRoot.activeElement;
    if (!field || field === document.body) throw new Error("nothing has the focus");
    const box = field.getBoundingClientRect();
    const scroller = document.querySelector<HTMLElement>("#sb-main .cm-scroller")!.getBoundingClientRect();
    const keyboard = (navigator as unknown as { virtualKeyboard?: { boundingRect: DOMRect } }).virtualKeyboard?.boundingRect;
    const keyboardTop = keyboard && keyboard.height > 0 ? keyboard.top : innerHeight;
    return { top: box.top, bottom: box.bottom, seenTop: scroller.top, seenBottom: Math.min(scroller.bottom, keyboardTop) };
  });
}

/**
 * SilverBullet's own Hide keyboard pressed (its keyboard bar's, shown while it takes its editor for focused with a
 * keyboard seen): its editor blurred, so it scrolls to its cursor no more until its editor is focused again (after 3.0.1
 * its Browse mode too: the page's text not editable, the widgets used as ever). Waits for
 * the bar shown first (SilverBullet's scroll to its cursor, as the bar came, done by the time the bar goes)
 */
export async function hostKeyboardHidden(page: Page): Promise<void> {
  const dismiss = page.locator(".sb-keyboard-bar .sb-keyboard-bar-dismiss");
  await expect(dismiss).toBeVisible();
  await page.touchscreen.tap(...(await boxOf(dismiss).then((box) => [box.x + box.width / 2, box.y + box.height / 2] as const)));
  await expect(page.locator(".sb-keyboard-bar")).toHaveCount(0);
  await expect(page.locator("#sb-main .cm-content")).not.toBeFocused();
}

/**
 * The Space Lua as saved running in the page (the settings in Library/Config with it): SilverBullet after 3.0.1 starts a
 * page on the Space Lua it kept from before, and loads what was saved since a moment later. Before it kept none: at once
 */
export async function savedLuaRunning(page: Page): Promise<void> {
  const running = () =>
    page.evaluate(async () => {
      type Client = { systemReady?: boolean; toolingPayload?: { etag?: string }; clientSystem?: { loadLuaScriptsInFlight?: unknown } };
      const { client } = window as unknown as { client?: Client };
      if (!client?.systemReady || client.clientSystem?.loadLuaScriptsInFlight) return false;
      const loaded = client.toolingPayload?.etag;
      return !loaded || (await fetch(new URL(".tooling", document.baseURI), { cache: "no-store" })).headers.get("etag") === loaded;
    });
  await expect.poll(running).toBe(true);
}

/** SilverBullet's editor's scroller scrolled to the page's start or end, as a finger would */
export async function scrollPage(page: Page, to: "start" | "end"): Promise<void> {
  await page.evaluate((to) => {
    const scroller = document.querySelector<HTMLElement>("#sb-main .cm-scroller")!;
    scroller.scrollTop = to === "start" ? 0 : scroller.scrollHeight;
  }, to);
}

/**
 * SilverBullet's cursor put by a tap in the page's last line (`text`, a part of it), its editor focused there (in its
 * Browse mode, which Hide keyboard before put it in, by a double tap: one tap puts no cursor there)
 */
export async function hostCursorAtTheEnd(page: Page, text: string): Promise<void> {
  await scrollPage(page, "end");
  const line = page.locator("#sb-main .cm-line", { hasText: text });
  if (await page.getByRole("button", { name: "Browse without keyboard", pressed: true }).isVisible()) await doubleTap(page, line);
  else await line.tap();
  await expect(page.locator("#sb-main .cm-content")).toBeFocused();
}

/** Two quick taps in an element's middle, as Chrome gets them, stamped 100 ms apart whatever time the machine takes */
async function doubleTap(page: Page, target: Locator): Promise<void> {
  const box = await boxOf(target);
  const touchPoints = [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }];
  const cdp = await page.context().newCDPSession(page);
  const start = Date.now() / 1000 - 1;
  for (const at of [start, start + 0.1]) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints, timestamp: at });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [], timestamp: at + 0.03 });
  }
  await cdp.detach();
}

/**
 * The page's scroll followed from now (SilverBullet's editor's scroller): where it was, and the furthest it has been
 * from there since (`moved`, in px), so a test tells the page went to SilverBullet's cursor a while, as its scroll took
 * it, from the page scrolled a little by what a field shows. SilverBullet only
 */
export async function followPageScroll(page: Page): Promise<{ readonly start: number; moved(): Promise<number> }> {
  const start = await page.evaluate(() => {
    const scroller = document.querySelector<HTMLElement>("#sb-main .cm-scroller")!;
    const followed = { start: scroller.scrollTop, moved: 0 };
    (window as unknown as { swPageScroll: typeof followed }).swPageScroll = followed;
    scroller.addEventListener("scroll", () => void (followed.moved = Math.max(followed.moved, Math.abs(scroller.scrollTop - followed.start))));
    return scroller.scrollTop;
  });
  return { start, moved: () => page.evaluate(() => (window as unknown as { swPageScroll: { moved: number } }).swPageScroll.moved) };
}

/**
 * Errors of the page a test fails on, gathered as they come: thrown in it or logged as errors, but SilverBullet's own
 * (scripts/silverbullet-noise.ts) and a 404 (SilverBullet answers what it looks for and does not find with one, which
 * the page logs). A suite's own exceptions stay in its helpers: `alsoAllowed`, thrown or logged
 */
export function pageErrors(page: Page, alsoAllowed?: RegExp): string[] {
  const errors: string[] = [];
  gathered.set(page, errors);
  // (Read by its stack: SilverBullet's own, as it starts, thrown in its client alone)
  page.on("pageerror", (e) => void (silverBulletsOwnError(e.stack ?? e.message) || alsoAllowed?.test(e.message) || errors.push(e.message)));
  page.on("console", (m) => {
    const text = m.text();
    if (m.type() === "error" && !/404/.test(text) && !alsoAllowed?.test(text) && !silverBulletsOwnError(text)) errors.push(text);
  });
  return errors;
}

// Each page's errors as `pageErrors` gathers them, for `expectNoPageErrorsYet`
const gathered = new WeakMap<Page, string[]>();

/**
 * A fixture's own list of the page's errors made the one `expectNoPageErrorsYet` reads (a fixture that gathers them
 * itself, as Silverware Table's with its log, not by `pageErrors`)
 */
export function gatherPageErrors(page: Page, errors: string[]): void {
  gathered.set(page, errors);
}

/**
 * No error in the page so far (as `pageErrors` or a fixture's own list, `gatherPageErrors`, gathered them): checked before a test marks itself failing for a known bug
 * (`test.fail(true, "Known …")`), so an error of the page before it is a failure, not taken for the known one (the
 * fixture checks the errors only after the test)
 */
export function expectNoPageErrorsYet(page: Page): void {
  const errors = gathered.get(page);
  if (!errors) throw new Error("expectNoPageErrorsYet: the page's errors are not gathered (pageErrors, gatherPageErrors)");
  expect(errors, "errors in the page before the known bug's mark").toEqual([]);
}

/** A test's pages in its worker's SilverBullet space */
export type Space = {
  /** The folder of this test's pages in the space (`<root>/<test's title> <id>`) */
  readonly folder: string;
  /** Pages written (by their names under the folder), and files beside them (an image: its name with its extension), the page `open` of them opened, the plugins started */
  open(pages: Readonly<Record<string, string>>, open: string, files?: Readonly<Record<string, Uint8Array | string>>): Promise<void>;
  /** Another of the pages written opened, the plugins started */
  goTo(name: string): Promise<void>;
};

/**
 * A space fixture's body (`base.extend({ space: (…) => withSpace(…) })`): a test's pages written into its worker's space
 * under `root/<test>`, a page opened and waited for until loaded and the commands `started` are defined (its plugins
 * started), and after the test the pages, Silverware Assets' previews of their files and Library/Config put back as
 * they were. Against a real SilverBullet only
 */
export async function withSpace(page: Page, root: string, started: readonly string[], use: (space: Space) => Promise<void>): Promise<void> {
  const server = silverbulletServer(test.info().parallelIndex, process.env.SW_SB_SPACE ?? "");
  // (Its title's start and its id's end: two titles alike in their first words are two folders)
  const folder = `${root}/${test.info().title.replace(/[^\w ]/g, "").slice(0, 40).trim()} ${test.info().testId.slice(-6)}`;
  const configPath = configFile(server.space);
  const configBefore = existsSync(configPath) ? await readFile(configPath, "utf8") : undefined;
  let watching = false;
  const goTo = async (name: string) => {
    // (SilverBullet's first index, complete, builds the editor's state anew: waited for, as what a test does before it
    // would be undone: scripts/silverbullet-loaded.ts)
    if (!watching) await watchReloads(page);
    watching = true;
    await page.goto(`http://127.0.0.1:${server.port}/${folder}/${name}`);
    await page.waitForFunction(() => !!(window as unknown as { client?: { editorView?: unknown } }).client?.editorView);
    await loaded(page);
    for (const command of started) await commandDefined(page, command);
  };
  await use({
    folder,
    open: async (pages, open, files = {}) => {
      // (The files first: a page indexed before what it embeds is there drew it missing)
      for (const [name, content] of Object.entries(files)) {
        const file = join(server.space, folder, name);
        await mkdir(dirname(file), { recursive: true });
        await writeFile(file, content);
      }
      for (const [name, text] of Object.entries(pages)) {
        const file = join(server.space, folder, `${name}.md`);
        await mkdir(dirname(file), { recursive: true });
        await writeFile(file, text);
      }
      await goTo(open);
    },
    goTo,
  });
  // (The page closed first: an open client would take Library/Config written under it for a change of its own)
  await page.close();
  await rm(join(server.space, folder), { recursive: true, force: true });
  // (Previews Silverware Assets kept of its files: silverware-assets/src/core/stored.ts)
  await rm(join(server.space, "_silverware-assets-previews", folder), { recursive: true, force: true });
  if (configBefore === undefined) await rm(configPath, { force: true });
  else await writeFile(configPath, configBefore);
}

/**
 * SilverBullet's notifications kept as they come, from the page's start: each shows a few seconds, gone before a page
 * loaded whole is read (`notifications`, their texts)
 */
export const recordNotifications = (page: Page) =>
  page.addInitScript(() => {
    const shown: Element[] = ((window as unknown as { __notifications: Element[] }).__notifications = []);
    new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (!(node instanceof Element)) continue;
          // (One added in the box, or the box added with its first)
          if (record.target instanceof Element && record.target.matches(".sb-notifications")) shown.push(node);
          else shown.push(...node.querySelectorAll(".sb-notifications > *"));
        }
      }
    }).observe(document, { childList: true, subtree: true });
  });

export const notifications = (page: Page) => page.evaluate(() => (window as unknown as { __notifications: Element[] }).__notifications.map((one) => one.textContent ?? ""));

/** Waits until the index has an object of `tag` holding `text` (its page's name, a block's ref): asked of the index itself, not of Space Lua, which loads after the page */
export async function waitForIndex(page: Page, tag: string, text: string): Promise<void> {
  type Client = { clientSystem: { localSyscall(name: string, args: unknown[]): Promise<unknown> } };
  await expect
    .poll(async () => {
      const found = await page.evaluate((one) => (window as unknown as { client: Client }).client.clientSystem.localSyscall("index.queryLuaObjects", [one, {}]), tag);
      return Array.isArray(found) && found.some((object) => JSON.stringify(object).includes(text));
    })
    .toBe(true);
}

/**
 * Waits until a worker's SilverBullet server lists files the test has just written into its space (`paths`, as the
 * space names them), each as written: its size and its time (the file's mtime in whole ms, truncated as the server gives it), so
 * a file a test before removed and this one wrote alike is not taken for this one's while the server still lists the
 * old. The server keeps its listing in memory, told of a change by its watcher some 100-250 ms after a write (probed
 * 2026-12-10, step S): a page opened before is loaded without them, a script page of them never run (Space Lua reads
 * `Library/` pages from that listing, `/.tooling`, as the client starts), and no later event loads it.
 */
export async function listedByServer(server: { readonly port: number; readonly space: string }, paths: readonly string[]): Promise<void> {
  const written = await Promise.all(paths.map(async (path) => {
    // (Its nanoseconds: `mtimeMs`, a float, can round up past the whole ms the server gives)
    const info = await stat(join(server.space, path), { bigint: true });
    return { path, size: Number(info.size), time: Number(info.mtimeNs / 1_000_000n) };
  }));
  await expect
    .poll(
      async () => {
        const response = await fetch(`http://127.0.0.1:${server.port}/.fs`);
        const listed = new Map(((await response.json()) as { name: string; size: number; lastModified: number }[]).map((one) => [one.name, one]));
        return written.filter(({ path, size, time }) => listed.get(path)?.size !== size || listed.get(path)?.lastModified !== time).map(({ path }) => path);
      },
      { message: "files written, not yet listed by the server", intervals: [25, 50, 100] },
    )
    .toEqual([]);
}

/**
 * A library fixture's body (`base.extend({ library: (…) => withLibrary(…) })`): files of the test's own under
 * `Library/<root>/<test's id>/` (a script's page: space-lua runs only under Library/), written before the space is
 * opened, so Space Lua loads them as it starts (each call waits until the server lists them, `listedByServer`); each
 * call gives their folder as the space names it. Removed as the test ends: the fixture's test closes its page first
 * (CLAUDE.md: a space's pages are not written while SilverBullet has them open)
 */
export async function withLibrary(root: string, use: (library: (files: Readonly<Record<string, string>>) => Promise<string>) => Promise<void>): Promise<void> {
  const info = test.info();
  const name = `Library/${root}/${info.testId}`;
  const server = silverbulletServer(info.parallelIndex, process.env.SW_SB_SPACE ?? "");
  const folder = join(server.space, name);
  try {
    await use(async (files) => {
      await mkdir(folder, { recursive: true });
      for (const [file, text] of Object.entries(files)) await writeFile(join(folder, file), text);
      // (Listed before the space is opened: Space Lua loads only what the server lists then)
      await listedByServer(server, Object.keys(files).map((file) => `${name}/${file}`));
      return name;
    });
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

/**
 * What the document has on top at an element's middle and inside each of its corners: whether each is the element or
 * in it (in a shadow root too), named by where it fails; a point outside the window `"outside view"` (the document has
 * nothing there to hit), not taken for one covered. What lies over it there by its stacking (another plugin's control,
 * a panel of the page) shows; visibility alone would not. Each corner is read `inset` px in, or past its own rounding
 * where that is more (its computed radii, elliptical too: a point r·(1 − 1/√2) in from the corner on the larger r is
 * inside the arc; a round control's corners so too). An element taking no pointer (`pointer-events: none`: a tip, a
 * mark following the pointer) is never what the document hits; `pointerless` reads it as one that takes it, its inline
 * `pointer-events` set for the reading alone and its `style` attribute put back as it was (its stacking unchanged).
 * Only the target is lifted: a layer over it that takes no pointer is still not hit, so not told covering it
 */
export async function onTopAt(target: Locator, inset = 3, { pointerless = false } = {}): Promise<Record<string, boolean | "outside view">> {
  await boxOf(target);
  return target.evaluate((element, { inset, pointerless }) => {
    const box = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    // A corner's radii in px, across and down (one value both; a share of the box's width across, of its height down;
    // no more than half the side, as CSS draws a radius too large for its box)
    const radii = (value: string): [number, number] => {
      const [across = "0", down = across] = value.split(" ");
      const px = (one: string, side: number) => Math.min(side / 2, one.endsWith("%") ? (parseFloat(one) / 100) * side : parseFloat(one) || 0);
      return [px(across, box.width), px(down, box.height)];
    };
    // In past the arc: (1 − d/r)² ≤ ½ on each axis once d ≥ r·(1 − 1/√2) for the larger r, so the two sum to 1 at most;
    // short of the box's middle
    const inFrom = (value: string) => Math.min(Math.max(inset, Math.ceil(Math.max(...radii(value)) * (1 - Math.SQRT1_2)) + 1), Math.min(box.width, box.height) / 2);
    const points: Record<string, [number, number]> = {
      middle: [box.left + box.width / 2, box.top + box.height / 2],
      "top left": [box.left + inFrom(style.borderTopLeftRadius), box.top + inFrom(style.borderTopLeftRadius)],
      "top right": [box.right - inFrom(style.borderTopRightRadius), box.top + inFrom(style.borderTopRightRadius)],
      "bottom left": [box.left + inFrom(style.borderBottomLeftRadius), box.bottom - inFrom(style.borderBottomLeftRadius)],
      "bottom right": [box.right - inFrom(style.borderBottomRightRadius), box.bottom - inFrom(style.borderBottomRightRadius)],
    };
    const within = (node: Element | null): boolean => {
      for (let at: Node | null = node; at; at = at.parentNode ?? (at instanceof ShadowRoot ? at.host : null)) if (at === element) return true;
      return false;
    };
    const deepest = (x: number, y: number) => {
      let found = document.elementFromPoint(x, y);
      while (found?.shadowRoot) {
        const inner = found.shadowRoot.elementFromPoint(x, y);
        if (!inner || inner === found) break;
        found = inner;
      }
      return found;
    };
    const outside = (x: number, y: number) => x < 0 || y < 0 || x >= window.innerWidth || y >= window.innerHeight;
    const was = element.getAttribute("style");
    if (pointerless) (element as HTMLElement).style.setProperty("pointer-events", "auto", "important");
    try {
      return Object.fromEntries(Object.entries(points).map(([name, [x, y]]) => [name, outside(x, y) ? "outside view" : within(deepest(x, y))]));
    } finally {
      if (pointerless) {
        if (was === null) element.removeAttribute("style");
        else element.setAttribute("style", was);
      }
    }
  }, { inset, pointerless });
}

/** Every point `onTopAt` reads on top */
export const ON_TOP = { middle: true, "top left": true, "top right": true, "bottom left": true, "bottom right": true };
