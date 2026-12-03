// The popup of every action, under the toolbar: a search field focused as it
// opens (what is typed finds actions: core/search.ts), the actions by their
// groups, one of them current. An action offering choices (Turn into) is one
// item that opens them in the popup's place, a back arrow over them, as the
// table's column menu opens its types; searching finds the choices too, under
// its label. The keys are its own: ↑ ↓ (and Tab, Shift+Tab) go along the
// actions, PageUp / PageDown by five, Enter runs the current one (or opens its
// choices, as → does), Esc closes it (in the choices: back, as ← on an empty
// field and Backspace there do); a click runs one. Actions not offered for the
// selection show dimmed and are skipped. Laid in Silverware Core's overlays'
// stack, one of the menus open across plugins: its keys kept from the host, its
// Esc (from anywhere) and a press beside it the stack's; the focus given back
// by its owner, to what the toolbar acts on.
import { composing } from "../../../shared/keys.ts";
import { ICONS } from "../icons.ts";
import type { Action } from "./action.ts";
import { type Box, placeByToolbar, roomAbove } from "./place.ts";
import { type Entry, entriesOf, findEntries } from "./search.ts";
import { type Overlay, overlays, surfaces } from "silverware-core";

export type PopupOptions = {
  // The modules' actions, in their order
  readonly actions: readonly Action[];
  // An action's state for the selection
  readonly state: (action: Action) => { readonly active: boolean; readonly enabled: boolean };
  // The toolbar's place, the popup under it (undefined: none on screen, the popup at the top of the view)
  readonly rect: Box | undefined;
  readonly viewTop: number;
  // Over the toolbar, not under it (docked at the bottom: the keyboard under it)
  readonly above?: boolean;
  // Opened at this action's choices (Turn into from a docked toolbar)
  readonly choices?: Action;
  readonly run: (action: Action) => void;
  // Icons beside the search field (the settings): run as an action is, found by the search too where they are among `actions`
  readonly tools?: readonly Action[];
  // Closed without running (Esc, a press elsewhere: `beside`, the press may have made a selection meanwhile)
  readonly closed: (beside: boolean) => void;
  // What a press in does not close it (the toolbar: its … closes it, its actions run)
  readonly keeps?: readonly Node[];
};

// How many actions PageUp / PageDown go by
const PAGE = 5;

export class Popup {
  readonly element: HTMLElement;
  private readonly input: HTMLInputElement;
  private readonly list: HTMLElement;
  private readonly tools: HTMLElement;
  private options: PopupOptions | undefined;
  // Its place in the overlays' stack while it is open
  private overlay: Overlay | undefined;
  // The actions found and shown, in order, and the current one's index among them
  private found: Entry[] = [];
  private current = -1;
  // The action whose choices are shown (Turn into), else the actions
  private level: Action | undefined;

  constructor(private readonly doc: Document) {
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string) => {
      const e = doc.createElement(tag);
      e.className = className;
      return e;
    };
    this.element = el("div", "swb-floating swb-popup");
    // (Its search focused is not the editor it acts on left: shared/editor.ts)
    surfaces.markCompanion(this.element);
    this.element.setAttribute("role", "dialog");
    this.element.setAttribute("aria-label", "Every action");
    const search = el("label", "swb-search");
    search.innerHTML = ICONS.search;
    this.input = el("input", "swb-search-field");
    this.input.type = "text";
    this.input.placeholder = "Search actions";
    this.input.setAttribute("role", "combobox");
    this.input.setAttribute("aria-label", "Search actions");
    this.input.setAttribute("aria-autocomplete", "list");
    this.input.setAttribute("aria-controls", "swb-popup-list");
    this.input.autocomplete = "off";
    this.input.spellcheck = false;
    this.tools = el("span", "swb-popup-tools");
    // A press there keeps the search field's focus
    this.tools.addEventListener("mousedown", (e) => e.preventDefault());
    search.append(this.input, this.tools);
    this.list = el("div", "swb-list");
    this.list.id = "swb-popup-list";
    this.list.setAttribute("role", "listbox");
    this.element.append(search, this.list);
    this.input.addEventListener("input", () => this.update());
    this.input.addEventListener("keydown", (e) => this.onKey(e));
    // A press on an action keeps the search field's focus
    this.list.addEventListener("mousedown", (e) => e.preventDefault());
  }

  get isOpen(): boolean {
    return !!this.options;
  }

  owns(node: Node): boolean {
    return this.element.contains(node);
  }

  open(options: PopupOptions): void {
    this.options = options;
    this.level = options.choices?.choices ? options.choices : undefined;
    this.input.value = "";
    this.tools.replaceChildren(
      ...(options.tools ?? []).map((action) => {
        const button = this.doc.createElement("button");
        button.type = "button";
        button.className = "swb-popup-tool";
        button.dataset.swbAction = action.id;
        button.innerHTML = action.icon;
        button.title = action.label;
        button.setAttribute("aria-label", action.label);
        button.addEventListener("click", (e) => {
          e.preventDefault();
          this.close(true);
          options.run(action);
        });
        return button;
      }),
    );
    // (Laid in the body on top of the stack)
    const overlay = overlays.open(this.element, {
      kind: "menu",
      oneOpen: true,
      keeps: options.keeps ?? [],
      // (Its Esc from anywhere, as a menu's: the focus may have gone back to the text, a command run from SilverBullet's
      // palette)
      escapeAnywhere: true,
      // (The focus given back by its owner, to what it acts on: run, an action focuses that itself; closed, `closed`)
      returnFocus: null,
      // (A finger's press beside closes it as its tap ends: a finger scrolling the page beside it leaves it open; a
      // mouse's as it begins, so the bar sees the selection that press makes)
      besideOnRelease: "touch",
      // (Its choices shown: back to the actions)
      escape: () => (this.level ? this.back() : this.close()),
      beside: () => this.close(false, true),
      // (Closed by the stack: Esc, a press beside, another menu opened)
      closed: () => {
        if (this.overlay === overlay) this.close();
      },
    });
    this.overlay = overlay;
    this.element.classList.add("swb-visible");
    this.update();
    this.place(options.rect, options.viewTop, options.above);
    this.input.focus({ preventScroll: true });
  }

  /** The actions it lists replaced (read anew after it opened): what is typed finds among them, the one current and the list's scroll kept */
  setActions(actions: readonly Action[]): void {
    if (!this.options) return;
    this.options = { ...this.options, actions };
    // The choices shown (Turn into's), as the new actions have them: going back finds it among them
    const level = this.level;
    if (level) this.level = actions.find((action) => action.id === level.id) ?? level;
    const was = this.found[this.current]?.action.id;
    const scroll = this.list.scrollTop;
    this.update();
    // The current one still there: current again, the list scrolled as it was (it in view); else the first
    const again = this.found.findIndex((entry) => entry.action.id === was);
    if (again < 0) return;
    this.list.scrollTop = scroll;
    this.setCurrent(again);
  }

  place(rect: Box | undefined, viewTop: number, above = false): void {
    // Over the toolbar: the list as tall as the room above it leaves
    if (above && rect) this.list.style.maxHeight = `${Math.max(120, roomAbove(rect, viewTop) - (this.element.offsetHeight - this.list.offsetHeight))}px`;
    else this.list.style.removeProperty("max-height");
    placeByToolbar(this.element, rect, viewTop, above);
  }

  /** Closed; `ran`: an action was run (its handler goes on), else the owner is told (`beside`: by a press beside it) */
  close(ran = false, beside = false): void {
    const options = this.options;
    if (!options) return;
    this.options = undefined;
    this.element.classList.remove("swb-visible");
    const overlay = this.overlay;
    this.overlay = undefined;
    overlay?.close();
    if (!ran) options.closed(beside);
  }

  remove(): void {
    this.close();
    this.element.remove();
  }

  /**
   * The actions found by what is typed, by their groups, the first offered one
   * current: an action's choices when they are open; else, nothing typed, the
   * actions (one offering choices as one item), something typed, every action
   * and choice it finds
   */
  private update(): void {
    const options = this.options;
    if (!options) return;
    const query = this.input.value;
    const level = this.level;
    this.found = level
      ? findEntries(
          (level.choices ?? []).map((action) => ({ action, group: level.label })),
          query,
        )
      : query.trim()
        ? findEntries(entriesOf(options.actions), query)
        : byGroup(options.actions.filter((action) => action.listed !== false).map((action) => ({ action, group: action.group })));
    const doc = this.doc;
    const rows: HTMLElement[] = [];
    if (level) {
      const back = doc.createElement("button");
      back.type = "button";
      back.className = "swb-back";
      back.innerHTML = `${ICONS.back}<span></span>`;
      back.querySelector("span")!.textContent = level.label;
      back.setAttribute("aria-label", `Back from ${level.label}`);
      back.addEventListener("click", () => this.back());
      rows.push(back);
    }
    let group: string | undefined = level?.label;
    this.found.forEach((entry, i) => {
      if (entry.group !== group) {
        group = entry.group;
        const head = doc.createElement("div");
        head.className = "swb-group";
        head.setAttribute("role", "presentation");
        head.textContent = group;
        rows.push(head);
      }
      const { active, enabled } = options.state(entry.action);
      const row = doc.createElement("div");
      row.className = "swb-option";
      row.id = `swb-option-${i}`;
      row.setAttribute("role", "option");
      row.dataset.swbAction = entry.action.id;
      row.dataset.swbIndex = String(i);
      if (!enabled) row.setAttribute("aria-disabled", "true");
      // An action offering choices: an arrow, it opens them
      const end = entry.action.choices ? ICONS.chevron : active ? ICONS.check : "";
      row.innerHTML = `<span class="swb-icon">${entry.action.icon}</span><span class="swb-label"></span><span class="swb-check">${end}</span>`;
      if (entry.action.choices) row.setAttribute("aria-haspopup", "listbox");
      row.querySelector(".swb-label")!.textContent = entry.action.label;
      row.addEventListener("mousemove", () => this.setCurrent(i));
      row.addEventListener("click", () => this.runAt(i));
      rows.push(row);
    });
    if (!rows.length) {
      const none = doc.createElement("div");
      none.className = "swb-none";
      none.textContent = "No action found";
      rows.push(none);
    }
    this.list.replaceChildren(...rows);
    this.current = -1;
    this.input.removeAttribute("aria-activedescendant");
    this.setCurrent(this.next(-1, 1));
  }

  private enabled(i: number): boolean {
    const entry = this.found[i];
    return !!entry && !!this.options?.state(entry.action).enabled;
  }

  /** The next offered action from `i` going `step` (wrapping round), else -1 */
  private next(i: number, step: number): number {
    const n = this.found.length;
    for (let k = 1; k <= n; k++) {
      const j = (((i + step * k) % n) + n) % n;
      if (this.enabled(j)) return j;
    }
    return -1;
  }

  private setCurrent(i: number): void {
    if (i === this.current || (i >= 0 && !this.enabled(i))) return;
    const before = this.list.querySelector(".swb-current");
    before?.classList.remove("swb-current");
    before?.removeAttribute("aria-selected");
    this.current = i;
    const row = i >= 0 ? this.list.querySelector<HTMLElement>(`#swb-option-${i}`) : null;
    row?.classList.add("swb-current");
    row?.setAttribute("aria-selected", "true");
    row?.scrollIntoView?.({ block: "nearest" });
    if (row) this.input.setAttribute("aria-activedescendant", row.id);
    else this.input.removeAttribute("aria-activedescendant");
  }

  /** The current action run, or its choices opened */
  private runAt(i: number): void {
    const entry = this.found[i];
    const options = this.options;
    if (!entry || !options || !this.enabled(i)) return;
    if (entry.action.choices) {
      this.openChoices(entry.action);
      return;
    }
    this.close(true);
    options.run(entry.action);
  }

  /** An action's choices in the popup's place, the search field emptied for them */
  private openChoices(action: Action): void {
    this.level = action;
    this.input.value = "";
    this.update();
  }

  /** Back from the choices to the actions, the one they are of current */
  private back(): void {
    const level = this.level;
    if (!level) return;
    this.level = undefined;
    this.input.value = "";
    this.update();
    this.setCurrent(this.found.findIndex((entry) => entry.action === level));
    this.input.focus({ preventScroll: true });
  }

  private onKey(e: KeyboardEvent): void {
    // (Its keys kept from the editor and SilverBullet by the stack, at its element; Esc the stack's, after this)
    // Typing through an input method (Enter ends the composition): the field's
    if (composing(e)) return;
    const by = (step: number) => {
      e.preventDefault();
      this.setCurrent(this.next(this.current, step));
    };
    if (e.key === "ArrowDown" || (e.key === "Tab" && !e.shiftKey)) by(1);
    else if (e.key === "ArrowUp" || (e.key === "Tab" && e.shiftKey)) by(-1);
    else if (e.key === "PageDown" || e.key === "PageUp") {
      e.preventDefault();
      let i = this.current;
      for (let k = 0; k < PAGE; k++) {
        const j = this.next(i, e.key === "PageDown" ? 1 : -1);
        // Not round past the end
        if (j < 0 || (e.key === "PageDown" ? j < i : j > i)) break;
        i = j;
      }
      this.setCurrent(i);
    } else if (e.key === "Enter") {
      e.preventDefault();
      this.runAt(this.current);
    } else if (e.key === "ArrowRight" && this.found[this.current]?.action.choices && this.input.selectionStart === this.input.value.length) {
      e.preventDefault();
      this.runAt(this.current);
    } else if (this.level && ((e.key === "ArrowLeft" || e.key === "Backspace") && this.input.value === "")) {
      e.preventDefault();
      this.back();
    }
  }
}

/** Entries by their groups, each group where it first comes (the modules' order kept within it) */
function byGroup(entries: readonly Entry[]): Entry[] {
  const groups = [...new Set(entries.map((e) => e.group))];
  return groups.flatMap((group) => entries.filter((e) => e.group === group));
}
