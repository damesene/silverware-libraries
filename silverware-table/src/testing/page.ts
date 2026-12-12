// A page for testing Silverware Table in jsdom: tables rendered the way SilverBullet
// renders them, the core's test host over the page's text, and helpers to click and type.
// Test files call useTablePage() inside their describe; the page's state is
// exported as live bindings, so `text` is always the page's current text.
import type { SourceProvider } from "../sources.ts";
import { afterEach, beforeEach, vi } from "vitest";
import { type SilverBulletApi, testHost } from "silverware-core/testing";
import type { Layout } from "../../../shared/layout.ts";
import type { TablePlatform } from "../core/platform.ts";
import { tablePageWriter } from "../host/silverbullet/platform.ts";
import { silverBulletBinding } from "../host/silverbullet/binding.ts";
import { Controller } from "../controller.ts";
import type { InsertControls, InsertTarget } from "../core/insert.ts";
import { findTables, parseTable, writesMetaRow, writtenMeta } from "../markdown.ts";
import { metaTagPattern } from "../tags.ts";
import type { TableKey } from "../core/tables.ts";

export let text: string;
export let editor: HTMLElement;
export let cursorMoves: number[];
export let flashes: string[];
// The edits written (each one replaceRange, one undo step)
export let edits: number;
export let controller: Controller;
/** A function of SilverBullet's API as a test replaces it: answering at once or later */
type Answering<F> = F extends (...args: infer A) => unknown ? (...args: A) => unknown : F;
/**
 * The core's test host's API in memory, which the page's platform calls as SilverBullet's (each call the member it has
 * then): a test replaces a member to watch an edit or answer a question
 */
export let api: { [K in keyof SilverBulletApi]: Answering<SilverBulletApi[K]> };

/**
 * What a test gives beside the page, as SilverBullet would hand it over: each of the editor's and the space's members
 * given makes the platform's member (one not given is not the platform's: the core's test host's memory has them all),
 * the settings saved by the test's own store, the table's own (`markdownToHtml`, `evalExpression`) and Silverware
 * Layout's API
 */
export type PageExtras = {
  readonly getCurrentPage?: () => string | Promise<string>;
  readonly writePage?: (name: string, text: string) => unknown;
  readonly replaceRange?: (from: number, to: number, text: string) => unknown;
  readonly getCursor?: () => number | Promise<number>;
  readonly setSelection?: (from: number, to: number) => unknown;
  readonly undo?: () => unknown;
  readonly redo?: () => unknown;
  readonly navigate?: (ref: string) => unknown;
  readonly readPage?: (name: string) => string | Promise<string>;
  readonly listPages?: () => unknown;
  readonly confirm?: (message: string, options?: { readonly destructive?: boolean }) => boolean | Promise<boolean>;
  readonly saveSettings?: (values: Readonly<Record<string, unknown>>) => unknown;
  readonly reloadUI?: () => unknown;
  readonly markdownToHtml?: (markdown: string) => string | Promise<string>;
  readonly evalExpression?: (expression: string) => unknown;
  readonly layout?: Layout;
};

export const PAGE = "Intro\n\n| Name | Qty |\n|---|---|\n| Pear | 3 |\n| apple | 10 |\n| Fig | 2 |\n";

/** Changes the page's text behind Silverware Table's back, as an edit elsewhere would */
export function setText(next: string): void {
  text = next;
}

// Renders tables the way SilverBullet does: a .sb-table-widget per table with
// data-pos on the table, its rows and cells, and a click handler that moves
// the cursor into the table (which shows its markdown)
export function renderPage(page: string, into: HTMLElement, moves: number[]): void {
  into.replaceChildren();
  for (const range of findTables(page)) {
    const model = parseTable(range.text);
    const widget = document.createElement("span");
    widget.className = "sb-table-widget";
    widget.addEventListener("click", () => moves.push(range.from));
    const table = document.createElement("table");
    table.dataset.pos = String(range.from);
    const thead = document.createElement("thead");
    const tbody = document.createElement("tbody");
    model.rows.forEach((row, r) => {
      const tr = document.createElement("tr");
      tr.dataset.pos = String(range.from + r);
      for (const cell of row.cells) {
        // SilverBullet leaves out empty header cells
        if (r === 0 && cell === "") continue;
        const td = document.createElement("td");
        if (cell.startsWith("[[")) {
          const a = document.createElement("a");
          a.dataset.ref = cell.slice(2, -2);
          a.textContent = cell.slice(2, -2);
          td.append(a);
        } else {
          // A formula's <meta> tag is not shown; hashtags are links, as SilverBullet renders them
          const shown = cell.replace(metaTagPattern(), "").replace(/\*/g, "").trim();
          for (const part of shown.split(/((?:^|(?<=\s))#[^\s#]+)/)) {
            if (!part.startsWith("#")) {
              if (part) td.append(part);
              continue;
            }
            const tag = document.createElement("a");
            tag.className = "hashtag sb-hashtag";
            tag.dataset.tagName = part.slice(1);
            tag.dataset.ref = `tag:${part.slice(1)}`;
            tag.textContent = part;
            td.append(tag);
          }
        }
        tr.append(td);
      }
      (r === 0 ? thead : tbody).append(tr);
    });
    // The metadata row renders too, its <meta> unseen
    if (writesMetaRow(model)) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      // With its attributes, as SilverBullet renders it (verified)
      const meta = document.createElement("meta");
      for (const [name, value] of Object.entries(writtenMeta(model))) meta.setAttribute(name, value);
      td.append(meta);
      tr.append(td);
      tbody.append(tr);
    }
    table.append(thead, tbody);
    widget.append(table);
    into.append(widget);
  }
}

// Most tests check the markdown byte for byte as written, so formatting is off
// unless a test turns it on; so is storing metadata (on by default): what a
// test stores it says so, and a view (a sort, a width) writes nothing
export async function setup(page: string, settings: Record<string, unknown> = {}, extras: PageExtras = {}, sources?: SourceProvider): Promise<void> {
  const config: Record<string, unknown> = { "silverware.table.autoFormat": false, "silverware.table.metadata": false, ...settings };
  // A test setting up twice, or without useTablePage: the controller before goes (else it watched the next pages too)
  controller?.stop();
  text = page;
  editor = document.createElement("div");
  editor.className = "cm-content";
  editor.tabIndex = 0;
  document.body.append(editor);
  cursorMoves = [];
  flashes = [];
  edits = 0;
  renderPage(text, editor, cursorMoves);
  // (SilverBullet's API in memory over the page's text; a member a test gives in its place)
  const given = <F extends (...args: never[]) => unknown>(f: F | undefined) => f && (async (...args: Parameters<F>) => await f(...args));
  const made = testHost({
    open: "Test",
    overrides: {
      getText: async () => text,
      getCurrentPage: async () => (extras.getCurrentPage ? await extras.getCurrentPage() : "Test"),
      // (No page but the open one is written where the test writes none)
      writePage: async (name, content) => {
        if (!extras.writePage) throw new Error("pages are not written here");
        await extras.writePage(name, content);
      },
      replaceRange: async (from, to, insert) => {
        if (extras.replaceRange) return void (await extras.replaceRange(from, to, insert));
        text = text.slice(0, from) + insert + text.slice(to);
        edits++;
        renderPage(text, editor, cursorMoves);
      },
      moveCursor: async (pos) => void cursorMoves.push(pos),
      flash: (message) => void flashes.push(message),
      getConfig: async (path, defaultValue) => (path in config ? config[path] : defaultValue),
      // (The browser's, as a page without SilverBullet's dialog asks)
      confirm: async (message, options) => (extras.confirm ? Boolean(await extras.confirm(message, options)) : Boolean(window.confirm(message))),
      ...(extras.getCursor ? { getCursor: given(extras.getCursor) as () => Promise<number> } : {}),
      ...(extras.setSelection ? { setSelection: given(extras.setSelection) as (from: number, to: number) => Promise<void> } : {}),
      ...(extras.undo ? { undo: given(extras.undo) as () => Promise<void> } : {}),
      ...(extras.redo ? { redo: given(extras.redo) as () => Promise<void> } : {}),
      ...(extras.navigate ? { navigate: given(extras.navigate) as (ref: string) => Promise<void> } : {}),
      ...(extras.readPage ? { readPage: given(extras.readPage) as (name: string) => Promise<string> } : {}),
      ...(extras.listPages ? { listPages: given(extras.listPages) } : {}),
      ...(extras.reloadUI ? { reloadUI: given(extras.reloadUI) as () => Promise<void> } : {}),
    },
  });
  api = made.api as typeof api;
  // (Made of the core's test host as SilverBullet's platform is of its host: a test replaces a member of `api` to watch
  // or answer it; a member SilverBullet would not hand over here is not the platform's)
  const { editor: pageEditor, space, ui, settings: configured } = made.host.platform;
  const platform: TablePlatform = {
    editor: {
      documentName: pageEditor.documentName,
      text: pageEditor.text,
      moveCursor: pageEditor.moveCursor,
      ...(extras.getCursor ? { cursor: pageEditor.cursor } : {}),
      ...(extras.setSelection ? { select: pageEditor.select } : {}),
      ...(extras.undo ? { undo: pageEditor.undo } : {}),
      ...(extras.redo ? { redo: pageEditor.redo } : {}),
      ...(extras.navigate ? { open: pageEditor.open } : {}),
    },
    ...(extras.readPage ? { space: { read: space.read, list: extras.listPages ? space.list : () => [], folderSeparator: "/", noun: { one: "page", many: "pages" } } } : {}),
    ui: { notify: ui.notify, ask: ui.ask, ...(extras.reloadUI ? { reload: ui.reload } : {}) },
    settings: { get: configured.get, ...(extras.saveSettings ? { save: async (values: Readonly<Record<string, unknown>>) => void (await extras.saveSettings!(values)) } : {}) },
    renderer: {
      ...(extras.markdownToHtml ? { markdownToHtml: (markdown: string) => extras.markdownToHtml!(markdown) } : {}),
      ...(extras.evalExpression ? { evaluate: (expression: string) => extras.evalExpression!(expression) } : {}),
    },
    ...(extras.layout === undefined ? {} : { layout: extras.layout }),
  };
  controller = new Controller(document, platform, tablePageWriter(platform, made.host.writer), silverBulletBinding, sources);
  controller.start();
  await controller.scan();
  // The settings are read asynchronously: tests start once they are
  await flush();
}

/** A fresh page for each test, and Silverware Table stopped after it */
export function useTablePage(): void {
  beforeEach(() => {
    document.body.replaceChildren();
    delete (globalThis as Record<string, unknown>).__silverwareTable;
    // Most tests edit with a click: edit mode (select mode is the default in a browser that kept nothing)
    localStorage.setItem("silverware.table.editMode", "on");
  });
  afterEach(() => {
    controller?.stop();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
}

export const cell = (row: number, column: number) => editor.querySelectorAll("table")[0]!.rows[row]!.cells[column]!;

export const bodyTexts = () =>
  Array.from(editor.querySelectorAll<HTMLTableRowElement>("tr[data-swt-row]:not(.swt-hidden)")).map((tr) => tr.cells[0]!.textContent);

export const press = (target: Element, type: string, init: MouseEventInit = {}) =>
  target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...init }));

export const clickOn = (target: Element) => {
  press(target, "mousedown");
  press(target, "click");
};

/** The open menu closed by Esc, as a user's Esc reaches it (the menu has the focus) */
export function closeMenu(): void {
  const open = document.querySelector(".swt-menu [role=menu]");
  if (open) key(open, "Escape");
}

export const key = (target: Element, k: string, init: KeyboardEventInit = {}) =>
  target.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...init }));

/** What is due now run (a task later): under a test's fake timers by moving them, which a timer of 0 would wait for in vain */
export const flush = (): Promise<unknown> => (vi.isFakeTimers() ? vi.advanceTimersByTimeAsync(0) : new Promise((resolve) => setTimeout(resolve, 0)));

/** An item of the toolbar's ⋯ menu, by its label, the menu opened over the first body row of table `table` */
export function tableMenuItem(label: RegExp, table = 0): HTMLElement | undefined {
  editor.querySelectorAll("table")[table]!.rows[1]!.cells[0]!.dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
  if (!document.querySelector(".swt-menu")) document.querySelector<HTMLElement>(".swt-bar .swt-bar-more")!.click();
  return Array.from(document.querySelectorAll<HTMLElement>(".swt-menu .swt-menu-item")).find((b) => label.test(b.textContent!));
}

/**
 * A name of a table (its own, or what holds it: its sheet) clicked: in the
 * toolbar's row of names (the toolbarNames setting), else in the table's ⋯
 * menu (the table's: the pencil in its title; its sheet's: the first button of its row);
 * its field open
 */
export function toolbarName(slot: "table" | "container", table = 0): HTMLElement {
  closeMenu();
  editor.querySelectorAll("table")[table]!.rows[1]!.cells[0]!.dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
  let name = document.querySelector<HTMLElement>(`.swt-bar .swt-bar-name-${slot} .swt-bar-name`);
  if (!name) {
    document.querySelector<HTMLElement>(".swt-bar .swt-bar-more")!.click();
    name = document.querySelector<HTMLElement>(slot === "table" ? ".swt-menu .swt-menu-rename" : `.swt-menu .swt-menu-row-${slot} .swt-segment`)!;
  }
  name.click();
  return name;
}

/** An item of the menu of a cell (or of the cells selected), by its label, the menu opened with a right click on it */
export function cellMenuItem(target: Element, label: RegExp): HTMLElement | undefined {
  closeMenu();
  target.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, clientX: 10, clientY: 10 }));
  return Array.from(document.querySelectorAll<HTMLElement>(".swt-menu .swt-menu-item, .swt-menu .swt-action, .swt-menu .swt-segment")).find((b) =>
    label.test(b.getAttribute("aria-label") ?? b.textContent!),
  );
}

/**
 * Names what the open menu is about: its title's pencil pressed, the name
 * typed, Enter; gives why it was refused (shown under the field), else nothing
 */
export async function nameInMenu(name: string): Promise<string | undefined> {
  const menu = document.querySelector<HTMLElement>(".swt-menu")!;
  // (What the menu shows drawn first, and its field once the pencil is pressed: Preact draws them in microtasks, waited
  // for by microtasks alone, as the refusal below)
  await microtasksUntil(() => !!menu.querySelector(".swt-menu-name, .swt-menu-rename"));
  // A name refused leaves the field open for another; one shown with its field started (startNaming) has it a moment after
  await microtasksUntil(() => !!menu.querySelector(".swt-menu-name"));
  if (!menu.querySelector(".swt-menu-name")) menu.querySelector<HTMLElement>(".swt-menu-rename")!.click();
  await microtasksUntil(() => !!menu.querySelector(".swt-menu-name"));
  const field = menu.querySelector<HTMLInputElement>(".swt-menu-name")!;
  field.value = name;
  field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  // (A refusal before taken off as the save starts: drawn in the first microtask, before any answer can come)
  await Promise.resolve();
  // A refusal comes back in microtasks, before jsdom's next frame (no layout: it would close the menu, seen out of view):
  // waited for until it shows or the name is taken (the field gone), the page read through the core's host meanwhile.
  // Microtasks alone, not `vi.waitFor`: a wait by timers lets that frame come first, and the menu closes under the test.
  const shown = () => menu.querySelector<HTMLElement>(".swt-menu-name-problem:not([hidden])") ?? (menu.querySelector(".swt-menu-name") === field ? undefined : field);
  await microtasksUntil(() => !!shown());
  const problem = menu.querySelector<HTMLElement>(".swt-menu-name-problem");
  if (problem && !problem.hidden) return problem.textContent!;
  await flush();
  await flush();
  return undefined;
}

/**
 * Microtasks gone through until `ready` holds (at most 100: what Preact draws, and a refusal, come back in a few), never
 * a timer: a wait by timers lets jsdom's next frame come first, which closes a menu seen out of view
 */
export async function microtasksUntil(ready: () => boolean): Promise<void> {
  for (let i = 0; i < 100 && !ready(); i++) await Promise.resolve();
}

/** A menu's buttons: its items, and the buttons of its rows and bars of icons (Move up, Copy 3 rows) */
export const menuButtons = (within: ParentNode = document) =>
  Array.from(within.querySelectorAll<HTMLElement>(".swt-menu-item, .swt-segment, .swt-action"));

/** What a menu's button is called: an item's text, an icon button's full name (its aria-label) */
export const buttonLabel = (button: Element) => button.getAttribute("aria-label") ?? button.textContent ?? "";

/** The controller's + controls (jsdom has no layout to hover them: their state is set as the pointer would) */
const insertControls = () => (controller as unknown as { insert: InsertControls }).insert;

/** A + shown where the pointer would bring it up (undefined: none), the pointer in the band around the table or not */
/** The key the core gives the page's table at `index` (as findTables counts them) */
export const tableKey = (index = 0): TableKey => controller.documentTables()[index]!.key;

export function pointInsert(at: InsertTarget | undefined, inBand = false): void {
  const insert = insertControls();
  insert.at = at;
  insert.inBand = inBand;
}

/** Whether the pointer counts as in the band around the table where a + inserts */
export const inInsertBand = () => insertControls().inBand;
