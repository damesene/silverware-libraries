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
// by its owner, to what the toolbar acts on. Drawn by Preact once, from its
// state (signals its view reads: docs/silverware-preact.md, *State in an
// island*): its search field and its rows kept across drawings; its outer
// element drawn once, shown and placed by the popup.
import { computed, signal } from "@preact/signals";
import { type ComponentChildren, render } from "preact";
import { afterDrawn } from "../../../shared/afterdrawn.ts";
import { escapeMarkup } from "../../../shared/icons.tsx";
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
  // The toolbar's place, the popup under it (undefined: none on screen, the popup at the top of the view): read as the
  // popup is placed, once what was shown with it is drawn (the toolbar shown with it is placed as its rows are drawn)
  readonly rect: () => Box | undefined;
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
  private input: HTMLInputElement | null = null;
  private list: HTMLElement | null = null;
  private readonly options = signal<PopupOptions | undefined>(undefined);
  // Its place in the overlays' stack while it is open
  private overlay: Overlay | undefined;
  // What is typed in its search field
  private readonly query = signal("");
  // The action whose choices are shown (Turn into), else the actions
  private readonly level = signal<Action | undefined>(undefined);
  /**
   * The actions found by what is typed, by their groups: an action's choices
   * when they are open; else, nothing typed, the actions (one offering choices
   * as one item), something typed, every action and choice it finds
   */
  private readonly found = computed<readonly Entry[]>(() => {
    const options = this.options.value;
    if (!options) return [];
    const query = this.query.value;
    const level = this.level.value;
    return level
      ? findEntries(
          (level.choices ?? []).map((action) => ({ action, group: level.label })),
          query,
        )
      : query.trim()
        ? findEntries(entriesOf(options.actions), query)
        : byGroup(options.actions.filter((action) => action.listed !== false).map((action) => ({ action, group: action.group })));
  });
  // The current one's index among those found
  private readonly current = signal(-1);
  // Over the toolbar: the list as tall as the room above it leaves (px; none: the style page's)
  private readonly listMax = signal<number | undefined>(undefined);
  // Where it was asked to be placed last (what a placement after the list's height is drawn takes)
  private placing: { readonly rect: Box | undefined; readonly viewTop: number; readonly above: boolean } | undefined;

  constructor(doc: Document) {
    const holder = doc.createDocumentFragment();
    render(<div class="swb-floating swb-popup" data-testid="swb-popup" role="dialog" aria-label="Every action" />, holder);
    this.element = holder.firstElementChild as HTMLElement;
    // (Its search focused is not the editor it acts on left: shared/editor.ts)
    surfaces.markCompanion(this.element);
    render(<PopupView popup={this} />, this.element);
  }

  get isOpen(): boolean {
    return !!this.options.peek();
  }

  owns(node: Node): boolean {
    return this.element.contains(node);
  }

  /** What it shows, as its state is now (read by its view: drawn again as a signal read changes) */
  view(): ComponentChildren {
    const options = this.options.value;
    const level = this.level.value;
    const current = this.current.value;
    const listMax = this.listMax.value;
    const rows: ComponentChildren[] = [];
    if (level)
      rows.push(
        <button key="back" type="button" class="swb-back" data-testid="swb-back" aria-label={`Back from ${level.label}`} dangerouslySetInnerHTML={{ __html: `${ICONS.back}<span>${escapeMarkup(level.label)}</span>` }} onClick={() => this.back()} />,
      );
    let group: string | undefined = level?.label;
    const keys = new Set<string>();
    this.found.value.forEach((entry, i) => {
      if (entry.group !== group) {
        group = entry.group;
        // (A group may come twice where its matches are apart: each heading a key of its own)
        let heading = `group:${group}`;
        while (keys.has(heading)) heading += "+";
        keys.add(heading);
        rows.push(
          <div key={heading} class="swb-group" data-testid="swb-group" role="presentation">
            {group}
          </div>,
        );
      }
      const { active, enabled } = options ? options.state(entry.action) : { active: false, enabled: false };
      // (Kept across drawings by what it is: the same action in its group)
      let key = `${entry.group}:${entry.action.id}`;
      while (keys.has(key)) key += "+";
      keys.add(key);
      // An action offering choices: an arrow, it opens them
      const end = entry.action.choices ? ICONS.chevron : active ? ICONS.check : "";
      const isCurrent = i === current;
      rows.push(
        // biome-ignore lint/a11y/useFocusableInteractive lint/a11y/useKeyWithClickEvents: picked by the keys of the search field, the combobox whose active descendant it is
        <div
          key={key}
          class={isCurrent ? "swb-option swb-current" : "swb-option"} data-testid="swb-option"
          id={`swb-option-${i}`}
          role="option"
          data-swb-action={entry.action.id}
          data-swb-index={String(i)}
          aria-disabled={enabled ? undefined : "true"}
          aria-selected={isCurrent ? "true" : undefined}
          aria-haspopup={entry.action.choices ? "listbox" : undefined}
          dangerouslySetInnerHTML={{ __html: `<span class="swb-icon" data-testid="swb-icon">${entry.action.icon}</span><span class="swb-label" data-testid="swb-label">${escapeMarkup(entry.action.label)}</span><span class="swb-check">${end}</span>` }}
          onMouseMove={() => this.setCurrent(i)}
          onClick={() => this.runAt(i)}
        />,
      );
    });
    if (!rows.length)
      rows.push(
        <div key="none" class="swb-none">
          No action found
        </div>,
      );
    return [
      <label key="search" class="swb-search" data-testid="swb-search">
        <MarkupSvg markup={ICONS.search} />
        <input
          ref={(input) => void (this.input = input)}
          class="swb-search-field" data-testid="swb-search-field"
          type="text"
          placeholder="Search actions"
          role="combobox"
          aria-label="Search actions"
          // (Its list of actions is shown with it, always)
          aria-expanded="true"
          aria-autocomplete="list"
          aria-controls="swb-popup-list"
          aria-activedescendant={current >= 0 ? `swb-option-${current}` : undefined}
          autocomplete="off"
          spellcheck={false}
          value={this.query.value}
          onInput={(e) => this.typed(e.currentTarget.value)}
          onKeyDown={(e) => this.onKey(e)}
        />
        {/* A press there keeps the search field's focus */}
        {/* biome-ignore lint/a11y/noStaticElementInteractions: a press on its buttons keeps the search field's focus, nothing of its own */}
        <span class="swb-popup-tools" onMouseDown={(e) => e.preventDefault()}>
          {(options?.tools ?? []).map((action) => (
            <button
              key={action.id}
              type="button"
              class="swb-popup-tool" data-testid="swb-popup-tool"
              data-swb-action={action.id}
              title={action.label}
              aria-label={action.label}
              dangerouslySetInnerHTML={{ __html: action.icon }}
              onClick={(e) => {
                e.preventDefault();
                this.close(true);
                options!.run(action);
              }}
            />
          ))}
        </span>
      </label>,
      // A press on an action keeps the search field's focus
      <div key="list" ref={(list) => void (this.list = list)} class="swb-list" data-testid="swb-list" id="swb-popup-list" role="listbox" style={listMax === undefined ? undefined : { maxHeight: `${listMax}px` }} onMouseDown={(e) => e.preventDefault()}>
        {rows}
      </div>,
    ];
  }

  open(options: PopupOptions): void {
    this.options.value = options;
    this.level.value = options.choices?.choices ? options.choices : undefined;
    this.query.value = "";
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
      escape: () => (this.level.peek() ? this.back() : this.close()),
      beside: () => this.close(false, true),
      // (Closed by the stack: Esc, a press beside, another menu opened)
      closed: () => {
        if (this.overlay === overlay) this.close();
      },
    });
    this.overlay = overlay;
    this.element.classList.add("swb-visible");
    this.update();
    // (Placed as what it lists is drawn: its height measured)
    afterDrawn(() => {
      if (this.options.peek() === options) this.place(options.rect(), options.viewTop, options.above);
    });
    this.input?.focus({ preventScroll: true });
  }

  /** The actions it lists replaced (read anew after it opened): what is typed finds among them, the one current and the list's scroll kept */
  setActions(actions: readonly Action[]): void {
    const options = this.options.peek();
    if (!options) return;
    // The choices shown (Turn into's), as the new actions have them: going back finds it among them
    const level = this.level.peek();
    if (level) this.level.value = actions.find((action) => action.id === level.id) ?? level;
    const was = this.found.peek()[this.current.peek()]?.action.id;
    const scroll = this.list?.scrollTop ?? 0;
    this.options.value = { ...options, actions };
    this.update();
    // The current one still there: current again, the list scrolled as it was (it in view); else the first
    const again = this.found.peek().findIndex((entry) => entry.action.id === was);
    if (again < 0) return;
    afterDrawn(() => {
      if (this.list) this.list.scrollTop = scroll;
    });
    this.setCurrent(again);
  }

  place(rect: Box | undefined, viewTop: number, above = false): void {
    // Over the toolbar: the list as tall as the room above it leaves
    const listMax = above && rect && this.list ? Math.max(120, roomAbove(rect, viewTop) - (this.element.offsetHeight - this.list.offsetHeight)) : undefined;
    this.placing = { rect, viewTop, above };
    if (listMax === this.listMax.peek()) return placeByToolbar(this.element, rect, viewTop, above);
    this.listMax.value = listMax;
    // (Placed by its height as the list's is drawn: where it was asked last, a place asked meanwhile not undone)
    afterDrawn(() => {
      const last = this.placing;
      if (this.isOpen && last) placeByToolbar(this.element, last.rect, last.viewTop, last.above);
    });
  }

  /** Closed; `ran`: an action was run (its handler goes on), else the owner is told (`beside`: by a press beside it) */
  close(ran = false, beside = false): void {
    const options = this.options.peek();
    if (!options) return;
    this.options.value = undefined;
    this.element.classList.remove("swb-visible");
    const overlay = this.overlay;
    this.overlay = undefined;
    overlay?.close();
    if (!ran) options.closed(beside);
  }

  remove(): void {
    this.close();
    render(null, this.element);
    this.element.remove();
  }

  /** What is typed: the actions found by it, the first offered one current */
  private typed(query: string): void {
    this.query.value = query;
    this.update();
  }

  /** The first offered action of those found current (what is found changed) */
  private update(): void {
    if (!this.options.peek()) return;
    this.current.value = -1;
    this.setCurrent(this.next(-1, 1), true);
  }

  private enabled(i: number): boolean {
    const entry = this.found.peek()[i];
    return !!entry && !!this.options.peek()?.state(entry.action).enabled;
  }

  /** The next offered action from `i` going `step` (wrapping round), else -1 */
  private next(i: number, step: number): number {
    const n = this.found.peek().length;
    for (let k = 1; k <= n; k++) {
      const j = (((i + step * k) % n) + n) % n;
      if (this.enabled(j)) return j;
    }
    return -1;
  }

  /** The current action, drawn so and scrolled into view; `always`: scrolled to whatever it is (what is found changed) */
  private setCurrent(i: number, always = false): void {
    if (!always && (i === this.current.peek() || (i >= 0 && !this.enabled(i)))) return;
    if (i < 0 || this.enabled(i)) this.current.value = i;
    afterDrawn(() => {
      const current = this.current.peek();
      const row = current >= 0 ? this.list?.querySelector<HTMLElement>(`#swb-option-${current}`) : null;
      row?.scrollIntoView?.({ block: "nearest" });
    });
  }

  /** The current action run, or its choices opened */
  private runAt(i: number): void {
    const entry = this.found.peek()[i];
    const options = this.options.peek();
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
    this.level.value = action;
    this.query.value = "";
    this.update();
  }

  /** Back from the choices to the actions, the one they are of current */
  private back(): void {
    const level = this.level.peek();
    if (!level) return;
    this.level.value = undefined;
    this.query.value = "";
    this.update();
    this.setCurrent(this.found.peek().findIndex((entry) => entry.action === level));
    this.input?.focus({ preventScroll: true });
  }

  private onKey(e: KeyboardEvent): void {
    // (Its keys kept from the editor and SilverBullet by the stack, at its element; Esc the stack's, after this)
    // Typing through an input method (Enter ends the composition): the field's
    if (composing(e)) return;
    const current = this.current.peek();
    const by = (step: number) => {
      e.preventDefault();
      this.setCurrent(this.next(current, step));
    };
    const input = this.input;
    if (e.key === "ArrowDown" || (e.key === "Tab" && !e.shiftKey)) by(1);
    else if (e.key === "ArrowUp" || (e.key === "Tab" && e.shiftKey)) by(-1);
    else if (e.key === "PageDown" || e.key === "PageUp") {
      e.preventDefault();
      let i = current;
      for (let k = 0; k < PAGE; k++) {
        const j = this.next(i, e.key === "PageDown" ? 1 : -1);
        // Not round past the end
        if (j < 0 || (e.key === "PageDown" ? j < i : j > i)) break;
        i = j;
      }
      this.setCurrent(i);
    } else if (e.key === "Enter") {
      e.preventDefault();
      this.runAt(current);
    } else if (e.key === "ArrowRight" && this.found.peek()[current]?.action.choices && input && input.selectionStart === input.value.length) {
      e.preventDefault();
      this.runAt(current);
    } else if (this.level.peek() && (e.key === "ArrowLeft" || e.key === "Backspace") && input?.value === "") {
      e.preventDefault();
      this.back();
    }
  }
}

/** The popup's rows drawn by it, again as a signal they read changes */
function PopupView({ popup }: { readonly popup: Popup }) {
  return <>{popup.view()}</>;
}

/** An icon's markup (an `<svg>` of its attributes and content) drawn as an element of Preact's, beside others */
function MarkupSvg({ markup }: { readonly markup: string }) {
  const [, attributes = "", content = ""] = /^<svg([^>]*)>([\s\S]*)<\/svg>$/.exec(markup.trim()) ?? [];
  const props = Object.fromEntries([...attributes.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, name, value]) => [name!, value!]));
  return <svg {...props} dangerouslySetInnerHTML={{ __html: content }} />;
}

/** Entries by their groups, each group where it first comes (the modules' order kept within it) */
function byGroup(entries: readonly Entry[]): Entry[] {
  const groups = [...new Set(entries.map((e) => e.group))];
  return groups.flatMap((group) => entries.filter((e) => e.group === group));
}
