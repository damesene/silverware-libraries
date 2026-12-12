// A menu's entries drawn (`MenuView`, by Preact), what it shows of its own as it is used in its signals: the core's
// menu (menu.tsx) alone draws one, the plugins give its entries as data (shared/menu.tsx). Its classes by the caller's
// base, styled by the template shared/menu.css in each plugin's style page.
import { Component, type ComponentChild, Fragment } from "preact";
import { signal } from "@preact/signals";
import { composing } from "../../../shared/keys.ts";
import type { MenuBack, MenuDetail, MenuEntry, MenuLook, MenuNaming } from "../../../shared/menu.tsx";

/** What a menu draws: its look, title and entries, a way back where it is a submenu, its title a name to set */
export type MenuViewProps = {
  readonly look: MenuLook;
  readonly title: string;
  readonly entries: readonly MenuEntry[];
  readonly back?: MenuBack | undefined;
  readonly naming?: MenuNaming | undefined;
  /** Its × pressed (as Esc: its owner knows how it closes) */
  readonly close: () => void;
  /** A key on it, after its own (Esc: its owner's), and on its way down (Tab past its edges: its owner's) */
  readonly keyDown?: (event: KeyboardEvent) => void;
  readonly keyDownCapture?: (event: KeyboardEvent) => void;
};

// Ids tying a name field to its refusal (aria-describedby)
let problemIds = 0;

// A ×: what closes
const CLOSE =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

/** aria-checked of a state: "true" or "false", none where it has none */
const checkedOf = (state: boolean | undefined): string | undefined => (state === undefined ? undefined : String(state));

/** The entry a list to pick from starts at: its choice (an item or a tile checked), by its place among the entries */
function choiceOf(entries: readonly MenuEntry[], list: boolean): number | undefined {
  if (!list) return undefined;
  const at = entries.findIndex((entry) => (entry.kind === "item" && entry.checked === true) || (entry.kind === "tiles" && entry.options.some((option) => option.checked === true)));
  return at < 0 ? undefined : at;
}

/** The title as a field: its refusal's id, why the name typed was refused, a save going on */
type Naming = { readonly id: string; readonly problem?: string; readonly refused: boolean; readonly saving: boolean };

/** A detail's bubble: the item's entry it shows, where (its top, at the left) */
type Detail = { readonly at: number; readonly detail: MenuDetail; readonly top: number; readonly left: boolean };

/**
 * A menu of entries (`role="menu"`), its classes by `look.base` (`swt`: swt-menu-item…). What it shows of its own as it
 * is used (opened at its choice and the pointer still, the title a field, a detail's bubble) is in its signals, drawn
 * again as they change (in a microtask: a test reads it after a task). Drawn anew for other content (its owner keys
 * it), never changed in place: a submenu is another menu
 */
export class MenuView extends Component<MenuViewProps> {
  // A list to pick from opened at its choice: the pointer not moved since (no item under it shown hovered), the choice
  // marked while it has the focus
  private readonly choice = choiceOf(this.props.entries, !!this.props.back);
  private readonly still = signal(this.choice !== undefined);
  private readonly current = signal(this.choice !== undefined);
  private readonly naming = signal<Naming | undefined>(undefined);
  private field: HTMLInputElement | null = null;
  // Where the focus goes once a change is drawn: the title's field (the pencil pressed), the menu (its naming left)
  private focusTo: "field" | "refused" | "menu" | undefined;
  // One bubble for the details, made as the first shows (kept, hidden, as none is hovered)
  private readonly detail = signal<Detail | undefined>(undefined);
  private readonly detailShown = signal(false);
  private bubble: HTMLElement | null = null;
  private held: HTMLElement | undefined;
  // The item whose detail is to be placed beside it once the bubble is drawn
  private unplaced: HTMLElement | undefined;
  private root: HTMLElement | null = null;

  override render() {
    const { look, title, entries, back, naming } = this.props;
    const p = look.base;
    // A separator only between entries: none at the ends nor after another (where the sections between were left out)
    const shown = entries
      .map((entry, at) => ({ entry, at }))
      .filter(({ entry }, i) => entry.kind !== "separator" || (i > 0 && entries[i - 1]!.kind !== "separator" && entries.slice(i + 1).some((e) => e.kind !== "separator")));
    const naming$ = this.naming.value;
    const detail = this.detail.value;
    return (
      <div
        ref={(element) => void (this.root = element)}
        role="menu"
        aria-label={title}
        {...{ [`data-${p}-list`]: back ? "" : undefined }}
        class={this.still.value ? `${p}-menu-still` : undefined}
        tabIndex={this.choice === undefined ? -1 : undefined}
        onPointerMove={() => void (this.still.value = false)}
        onKeyDown={(event) => {
          this.keys(event);
          this.props.keyDown?.(event);
        }}
        onKeyDownCapture={this.props.keyDownCapture}
      >
        <div class={`${p}-menu-title${naming$ ? ` ${p}-naming` : ""}`} data-testid={`${p}-menu-title`}>
          {naming$ && naming ? (
            <input
              key="name"
              ref={(field) => void (this.field = field)}
              class={`${p}-menu-name`}
              data-testid={`${p}-menu-name`}
              type="text"
              placeholder="name"
              aria-label={naming.label}
              autocomplete="off"
              spellcheck={false}
              aria-describedby={naming$.id}
              aria-invalid={naming$.refused ? "true" : undefined}
              defaultValue={naming.name ?? ""}
              onKeyDown={(event) => this.nameKeys(event)}
            />
          ) : (
            <>
              {back ? <button key="back" class={`${p}-menu-back`} data-testid={`${p}-menu-back`} type="button" title="Back" aria-label="Back" dangerouslySetInnerHTML={{ __html: back.icon }} onClick={(event) => (event.preventDefault(), back.run())} /> : null}
              <span key="title" class={`${p}-menu-title-text`} data-testid={`${p}-menu-title-text`} title={title}>
                {title}
              </span>
              {naming ? (
                <button
                  key="rename"
                  class={`${p}-menu-rename`}
                  data-testid={`${p}-menu-rename`}
                  type="button"
                  title={naming.disabled ? `${naming.label}: ${naming.disabled}` : naming.label}
                  aria-label={naming.label}
                  aria-disabled={naming.disabled ? "true" : undefined}
                  dangerouslySetInnerHTML={{ __html: look.renameIcon ?? "" }}
                  onClick={(event) => {
                    event.preventDefault();
                    if (!naming.disabled) this.startNaming();
                  }}
                />
              ) : null}
              {/* A × closing it, as Esc or a press beside it do (on a touch screen a tap beside it may land on something) */}
              <button
                key="close"
                class={`${p}-menu-close`}
                data-testid={`${p}-menu-close`}
                type="button"
                title="Close"
                aria-label="Close"
                dangerouslySetInnerHTML={{ __html: look.closeIcon ?? CLOSE }}
                onClick={(event) => (event.preventDefault(), this.props.close())}
              />
            </>
          )}
        </div>
        {naming$ ? (
          <div class={`${p}-menu-name-problem`} data-testid={`${p}-menu-name-problem`} id={naming$.id} role="alert" hidden={!naming$.refused}>
            {naming$.problem}
          </div>
        ) : null}
        {naming$ && naming?.clear && naming.name ? (
          <button
            class={`${p}-menu-item ${p}-menu-name-clear`}
            data-testid={`${p}-menu-name-clear`}
            type="button"
            title={naming.clear.title}
            onClick={(event) => {
              event.preventDefault();
              if (!this.naming.value?.saving) this.save("");
            }}
          >
            <span class={`${p}-icon`} dangerouslySetInnerHTML={{ __html: look.closeIcon ?? CLOSE }} />
            <span class={`${p}-label`} data-testid={`${p}-menu-label`}>
              {naming.clear.label}
            </span>
          </button>
        ) : null}
        {shown.map(({ entry, at }) => this.entry(entry, at))}
        {detail ? (
          <div ref={(element) => void (this.bubble = element)} class={`${p}-menu-detail${detail.left ? ` ${p}-left` : ""}`} role="tooltip" hidden={!this.detailShown.value} style={{ top: `${detail.top}px` }}>
            {this.detailParts(detail.detail)}
          </div>
        ) : null}
      </div>
    );
  }

  /** An entry's button; a disabled one says why in its title and does nothing */
  private button(className: string, run: () => void, disabled: string | undefined, props: { readonly title?: string | undefined; readonly [attribute: string]: unknown }, children?: ComponentChild) {
    const { title, ...rest } = props;
    return (
      <button
        {...rest}
        class={className}
        type="button"
        title={disabled ? (title ?? disabled) : title}
        aria-disabled={disabled ? "true" : undefined}
        onClick={(event: MouseEvent) => {
          event.preventDefault();
          if (!disabled) run();
        }}
      >
        {children}
      </button>
    );
  }

  private icon(svg: string | undefined) {
    return <span class={`${this.props.look.base}-icon`} dangerouslySetInnerHTML={{ __html: svg ?? "" }} />;
  }

  private entry(entry: MenuEntry, at: number) {
    const p = this.props.look.base;
    if (entry.kind === "separator") return <div key={at} class={`${p}-menu-separator`} role="separator" />;
    if (entry.kind === "text") return <div key={at} class={entry.class}>{entry.text}</div>;
    if (entry.kind === "content") return <Fragment key={at}>{entry.content}</Fragment>;
    // (In a box of no box of its own, Preact giving it no children: the element put in as it is drawn)
    if (entry.kind === "element") return <div key={at} style={{ display: "contents" }} ref={(box) => void (box && box.firstChild !== entry.element && box.replaceChildren(entry.element))} />;
    if (entry.kind === "item") {
      const detail = entry.detail;
      const shows = !!detail && !entry.disabled;
      const value = entry.value;
      const highlight = entry.highlight;
      const current = this.current.value && this.choice === at;
      const over = (on: boolean) => () => highlight?.(on);
      return (
        <Fragment key={at}>
          {this.button(
            `${p}-menu-item${entry.danger ? ` ${p}-danger` : ""}${entry.submenu ? ` ${p}-menu-sub` : ""}${current ? ` ${p}-menu-current` : ""}`,
            entry.run,
            entry.disabled,
            {
              title: !shows && entry.hint && !entry.disabled ? entry.hint : undefined,
              role: entry.checked === undefined ? "menuitem" : "menuitemcheckbox",
              "aria-checked": checkedOf(entry.checked),
              "data-testid": `${p}-menu-item`,
              // (A danger's entry as its state, as tests read it, the class internal: `data-swl-danger`)
              [`data-${p}-danger`]: entry.danger ? "" : undefined,
              "aria-haspopup": entry.submenu ? "menu" : undefined,
              onMouseEnter: (event: MouseEvent) => (over(true)(), shows && this.showDetail(at, event.currentTarget as HTMLElement, detail)),
              onFocus: (event: FocusEvent) => (over(true)(), shows && this.showDetail(at, event.currentTarget as HTMLElement, detail)),
              onMouseLeave: () => (over(false)(), shows && this.hideDetail()),
              onBlur: () => (over(false)(), shows && this.hideDetail(), current && this.leaveCurrent()),
            },
            <>
              {this.icon(entry.icon)}
              <span class={`${p}-label`} data-testid={`${p}-menu-label`}>
                {entry.label}
                {value ? ": " : null}
                {value?.icon ? <span class={`${p}-menu-value-icon`} dangerouslySetInnerHTML={{ __html: value.icon }} /> : null}
                {value?.text}
              </span>
            </>,
          )}
        </Fragment>
      );
    }
    if (entry.kind === "actions")
      return (
        <div key={at} class={`${p}-menu-actions`} role="group">
          {entry.options.map((option, i) => (
            <Fragment key={i}>
              {this.button(
                `${p}-action`,
                option.run,
                option.disabled,
                // As a row's buttons say it: the action, and why it cannot be used now
                { title: option.disabled ? `${option.title}: ${option.disabled}` : option.title, role: "menuitem", "aria-label": option.title, "data-testid": `${p}-action` },
                <>
                  {this.icon(option.icon)}
                  <span class={`${p}-action-caption`}>{option.caption}</span>
                </>,
              )}
            </Fragment>
          ))}
        </div>
      );
    if (entry.kind === "tiles")
      return (
        <div key={at} class={`${p}-menu-tiles`} role="group">
          {entry.options.map((option, i) => {
            const current = this.current.value && this.choice === at && option.checked === true;
            return (
              <Fragment key={i}>
                {this.button(
                  `${p}-menu-tile${current ? ` ${p}-menu-current` : ""}`,
                  option.run,
                  option.disabled,
                  { role: option.checked === undefined ? "menuitem" : "menuitemradio", "aria-checked": checkedOf(option.checked), "data-testid": `${p}-menu-tile`, ...(current ? { onBlur: () => this.leaveCurrent() } : {}) },
                  <>
                    {this.icon(option.icon)}
                    <span class={`${p}-label`} data-testid={`${p}-menu-label`}>
                      {option.label}
                    </span>
                  </>,
                )}
              </Fragment>
            );
          })}
        </div>
      );
    return (
      <div key={at} class={`${p}-menu-segmented${entry.key ? ` ${p}-menu-row-${entry.key}` : ""}`} data-testid={`${p}-menu-segmented`}>
        <span class={`${p}-label${entry.attention ? ` ${p}-attention` : ""}`} data-testid={`${p}-menu-label`} title={entry.hint}>
          {entry.label}
        </span>
        <div class={`${p}-segments`} role="group" aria-label={entry.label}>
          {entry.options.map((option, i) => (
            <Fragment key={i}>
              {this.button(`${p}-segment`, option.run, option.disabled, {
                title: option.disabled ? `${option.title}: ${option.disabled}` : option.title,
                role: option.active === undefined ? "menuitem" : "menuitemradio",
                "aria-checked": checkedOf(option.active),
                "aria-label": option.title,
                "data-testid": `${p}-segment`,
                dangerouslySetInnerHTML: { __html: option.icon },
              })}
            </Fragment>
          ))}
        </div>
      </div>
    );
  }

  /** The choice it opened at no longer marked (the focus left it) */
  private leaveCurrent(): void {
    this.current.value = false;
  }

  /** A detail's parts: its title, ways to write it, what it does, notes (its content, an element, held after them) */
  private detailParts(detail: MenuDetail) {
    const p = this.props.look.base;
    return (
      <>
        <div class={`${p}-menu-detail-title`}>{detail.title}</div>
        {detail.code?.length ? (
          <div class={`${p}-menu-detail-code`}>
            {detail.code.map((form, i) => (
              <code key={i}>{form}</code>
            ))}
          </div>
        ) : null}
        {detail.text ? <p>{detail.text}</p> : null}
        {(detail.notes ?? []).map((note, i) => (
          <p key={`n${i}`} class={`${p}-menu-detail-note`}>
            {note}
          </p>
        ))}
      </>
    );
  }

  /** The bubble beside the menu showing an item's detail: right, or left where the right has no room; inside the window */
  private showDetail(at: number, item: HTMLElement, detail: MenuDetail): void {
    this.held?.remove();
    this.held = undefined;
    this.detail.value = { at, detail, top: item.offsetTop, left: false };
    this.detailShown.value = true;
    // Placed once it is drawn (componentDidUpdate)
    this.unplaced = item;
  }

  override componentDidUpdate(): void {
    this.focusDrawn();
    const item = this.unplaced;
    const bubble = this.bubble;
    const detail = this.detail.value;
    if (!item || !bubble || !detail) return;
    this.unplaced = undefined;
    // (Its content an element, made as it shows: a theme's preview, after what is drawn)
    const content = detail.detail.content?.();
    if (content) bubble.append((this.held = content));
    const view = bubble.ownerDocument.defaultView;
    const left = !!view && bubble.getBoundingClientRect().right > view.innerWidth - 8;
    // Inside the window: a tall bubble (a theme's preview) beside an item low in the menu goes up
    const below = view ? bubble.getBoundingClientRect().bottom - (view.innerHeight - 8) : 0;
    if (left || below > 0) this.detail.value = { ...detail, ...(left ? { left: true } : {}), ...(below > 0 ? { top: item.offsetTop - below } : {}) };
  }

  /** The focus where a change drawn asked for it: the title's field, its name selected, or the menu */
  private focusDrawn(): void {
    const to = this.focusTo;
    this.focusTo = undefined;
    if (to === "field") {
      this.field?.focus();
      this.field?.select();
    } else if (to === "refused") this.field?.focus();
    else if (to === "menu") this.root?.focus({ preventScroll: true });
  }

  private hideDetail(): void {
    this.detailShown.value = false;
  }

  /** The title a field (the pencil pressed), its name typed in it selected once it is drawn */
  private startNaming(): void {
    this.focusTo = "field";
    this.naming.value = { id: `${this.props.look.base}-menu-name-problem-${++problemIds}`, refused: false, saving: false };
  }

  private nameKeys(event: KeyboardEvent): void {
    // Keys composing a character (an IME; Safari ends one with an Enter not marked composing) are the composition's
    if (composing(event)) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      this.focusTo = "menu";
      this.naming.value = undefined;
    } else if (event.key === "Enter" && !this.naming.value?.saving) {
      event.preventDefault();
      event.stopPropagation();
      this.save((event.currentTarget as HTMLInputElement).value.trim());
    }
  }

  /** One save at a time, whichever field asked for it (Esc and the pencil again make a new one) */
  private save(name: string): void {
    const before = this.naming.value;
    if (!before || !this.props.naming) return;
    const saving: Naming = { ...before, saving: true, refused: false };
    this.naming.value = saving;
    void this.props.naming.save(name).then((why) => {
      // Left meanwhile (Esc, the menu closed): nothing to show
      if (this.naming.value !== saving) return;
      if (why === undefined || !this.field?.isConnected) return void (this.naming.value = { ...saving, saving: false });
      // (Focused once its refusal is drawn under it, so what reads the field reads the refusal with it)
      this.focusTo = "refused";
      this.naming.value = { ...saving, saving: false, problem: why, refused: true };
    });
  }

  private keys(e: KeyboardEvent): void {
    const p = this.props.look.base;
    const menu = e.currentTarget as HTMLElement;
    // SilverBullet hands stray keys back to the editor; keys in the menu stay here
    e.stopPropagation();
    // A name typed in the title: its keys are the field's
    if (e.target instanceof HTMLInputElement) return;
    // The title's buttons (the pencil) are Tab's, the arrows go along the entries
    const buttons = Array.from(menu.querySelectorAll<HTMLButtonElement>(`button:not([aria-disabled]):not(.${p}-menu-rename):not(.${p}-menu-close)`));
    const index = buttons.indexOf(menu.ownerDocument.activeElement as HTMLButtonElement);
    const focus = (i: number) => buttons[(i + buttons.length) % buttons.length]?.focus({ preventScroll: true });
    // Left and right go along a row of buttons too
    const inRow = index >= 0 && [`${p}-segment`, `${p}-action`, `${p}-menu-tile`].some((c) => buttons[index]!.classList.contains(c));
    if (e.key === "ArrowDown" || (e.key === "ArrowRight" && inRow)) {
      e.preventDefault();
      focus(index + 1);
    } else if (e.key === "ArrowUp" || (e.key === "ArrowLeft" && inRow)) {
      e.preventDefault();
      focus(index < 0 ? -1 : index - 1);
    } else if (e.key === "ArrowLeft" && this.props.back) {
      e.preventDefault();
      this.props.back.run();
    } else if (e.key === "Home") {
      e.preventDefault();
      focus(0);
    } else if (e.key === "End") {
      e.preventDefault();
      focus(-1);
    }
  }
}

/**
 * Focuses the menu itself: arrow keys then reach its entries, none looks selected yet. A list to pick from starts at
 * its choice instead (the item checked, marked as MenuView draws it): focused and highlighted, while the item that came
 * under the pointer as the list opened in the menu's place is not, until the pointer moves
 */
export function focusMenu(menu: HTMLElement, look: MenuLook): void {
  const p = look.base;
  (menu.querySelector<HTMLElement>(`:is(.${p}-menu-item, .${p}-menu-tile).${p}-menu-current`) ?? menu).focus({ preventScroll: true });
}
