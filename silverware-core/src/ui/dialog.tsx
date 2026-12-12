// A modal dialog over the page (docs/silverware-core.md, *Services* C, once shared/dialog.ts, every plugin's
// dialogs drawn here, one stack for all), drawn by the core in Preact and laid in the overlays' stack. Its frame and classes are by the caller's base
// (`base`: the table's `swt-dialog` and `swt-settings`, the toolbar's `swb-dialog`), the DOM as shared/dialog.ts drew
// it, so themes and users' styles keep working: `${base}-backdrop` (with the caller's classes beside it), the box
// `${base}`, `${base}-head` with `${base}-titles` (`${base}-title`, `${base}-subtitle`) and `${base}-close`, an optional
// bar under the head (a row of tabs), `${base}-body` and an optional `${base}-foot`; its CSS the template
// shared/dialog.css. Its keys are its own (the stack keeps them from the page), Tab stays in it, Esc, × or a press on
// the backdrop close it once `dismiss` agrees, and the focus goes back where it was. With `peek`, a button by the ×
// (`${base}-peek`) puts the dialog aside (out of the stack's order meanwhile) until `${base}-peek-back` brings it back:
// the page under it is the user's meanwhile, the dialog kept as it was; `peeked(on)` tells the caller; `${base}-peeking`
// on the backdrop meanwhile. With `above`, it opens over the dialog the caller has open, which stays under it (Esc, ×
// or a press beside close the top one alone); without, the caller's dialogs open are closed first. Over any other
// plugin's overlay it opens on top, as the stack lays everything.
import { computed, type ReadonlySignal, signal } from "@preact/signals";
import { page } from "../page.ts";
import { stack, type Overlay } from "./stack.ts";
import { type Content, hasContent, Holding, mount, type Mounted } from "./mount.tsx";

export type DialogLook = {
  /** The classes' base */
  readonly base: string;
  /** Classes beside the backdrop's own (the table's UI_CLASS) */
  readonly backdropClass?: string;
  /** The × button's icon (an SVG's markup) */
  readonly closeIcon: string;
  /** The peek button's icon (an SVG's markup): dialogs that ask for `peek` have it only where the look gives one */
  readonly peekIcon?: string;
};

export type DialogOptions = {
  readonly title: string;
  /** A line under the title (what the dialog is for) */
  readonly subtitle?: string;
  /** The subtitle's tooltip (its whole text where the look cuts it with an ellipsis) */
  readonly subtitleTitle?: string;
  /** A class of the dialog's box, for its own look */
  readonly className?: string;
  /** Between the head and the body (a row of tabs) */
  readonly bar?: Content;
  readonly content: Content;
  /** Buttons under the content */
  readonly footer?: Content;
  /**
   * Esc, × or a press beside it: whether it closes (else it stays). A confirmation asked here in a dialog of the same
   * caller's is closed before it answers: a dialog of the caller's still over the one asked keeps it open
   */
  readonly dismiss?: () => boolean | Promise<boolean>;
  /** Closed, whichever way */
  readonly closed?: () => void;
  /** A button to look at the page under it for a moment (what the dialog changes there, shown as it changes) */
  readonly peek?: boolean;
  /** Put aside (true) and back (false), whichever way (its button, Back to the dialog, Esc) */
  readonly peeked?: (on: boolean) => void;
  /** Held from the top of the window, not centered: what grows in it grows downwards (`${base}-backdrop-top`) */
  readonly anchor?: "top";
  /** Opened over the caller's dialog open now, which stays under it (and closes with it); else that one is closed first */
  readonly above?: boolean;
  /**
   * What it is opened from, its logical parent in the stack (default: what had the focus as it opened): a field it acts
   * on, so the focus in it keeps that field's editing (rule (d))
   */
  readonly opener?: Node;
};

export type Dialog = {
  readonly element: HTMLElement;
  /** Closed as Esc closes it: once `dismiss` agrees */
  dismiss(): Promise<void>;
  /** Closed at once */
  close(): void;
};

type Shown = {
  readonly backdrop: HTMLElement;
  readonly overlay: Overlay;
  readonly options: DialogOptions;
  readonly peeking: ReadonlySignal<boolean>;
  setPeek(on: boolean): void;
};

/**
 * The part of the window the visual viewport shows (what an on-screen keyboard leaves) on the backdrop, as
 * `--sw-view-top` and `--sw-view-height`, kept as it changes: a plugin's CSS fits its dialog in it. Focused, a field
 * (with what holds it marked `data-sw-reveal`) is scrolled into what is left once the keyboard has come. Written on the
 * root's element itself, as the stack writes its z-index there (mount.tsx: drawn once)
 */
function followView(backdrop: HTMLElement): () => void {
  const win = backdrop.ownerDocument.defaultView;
  const view = win?.visualViewport;
  if (!win || !view) return () => undefined;
  const place = () => {
    backdrop.style.setProperty("--sw-view-top", `${view.offsetTop}px`);
    backdrop.style.setProperty("--sw-view-height", `${view.height}px`);
    const active = backdrop.ownerDocument.activeElement;
    if (active instanceof win.HTMLElement && backdrop.contains(active) && active.matches("input, textarea")) {
      const shown = active.closest<HTMLElement>("[data-sw-reveal]") ?? active;
      win.requestAnimationFrame(() => shown.scrollIntoView?.({ block: "nearest" }));
    }
  };
  place();
  // (The visual viewport resized or moved; the virtual keyboard's rectangle changes neither)
  return page.onSeenChange(backdrop.ownerDocument, (change) => change !== "keyboard" && place());
}

/** A caller's dialogs, by its look: one open, or several where each asks to be `above` */
export class Dialogs {
  // The caller's dialogs open, the one on top last
  private readonly shown: Shown[] = [];

  constructor(
    private readonly doc: Document,
    private readonly look: DialogLook,
  ) {}

  private get top(): Shown | undefined {
    return this.shown[this.shown.length - 1];
  }

  get isOpen(): boolean {
    return this.shown.some((shown) => shown.backdrop.isConnected);
  }

  /** Whether the open dialog is put aside (peek): the page under it is the user's meanwhile */
  get isPeeking(): boolean {
    return !!this.top?.peeking.peek();
  }

  /** Whether a node is an open dialog's */
  contains(node: Node): boolean {
    return this.shown.some((shown) => shown.backdrop.contains(node));
  }

  open(options: DialogOptions): Dialog {
    if (!options.above) this.close();
    const { base, closeIcon, peekIcon, backdropClass } = this.look;
    const peeking = signal(false);
    const withPeek = !!options.peek && !!peekIcon;
    let shown: Shown;
    const setPeek = (on: boolean) => {
      if (peeking.peek() === on) return;
      peeking.value = on;
      shown.overlay.setAside(on);
      options.peeked?.(on);
    };
    let dialogBox: HTMLDivElement | null = null;
    let peekButton: HTMLButtonElement | null = null;
    let backButton: HTMLButtonElement | null = null;
    const backdropClasses = computed(() => `${backdropClass ? `${backdropClass} ` : ""}${base}-backdrop${options.anchor === "top" ? ` ${base}-backdrop-top` : ""}${peeking.value ? ` ${base}-peeking` : ""}`);
    const pressed = computed((): "true" | "false" => (peeking.value ? "true" : "false"));
    // A press on the backdrop closes it; one in it stays in it (while the page is looked at, presses reach the page)
    const backdropDown = (event: MouseEvent) => {
      if (event.target === event.currentTarget && !peeking.peek() && this.top === shown) {
        event.preventDefault();
        void this.dismissShown(shown);
      }
    };
    const mounted: Mounted = mount(
      this.doc,
      // biome-ignore lint/a11y/noStaticElementInteractions: the backdrop, a press beside the dialog closing it as Esc does
      <div class={backdropClasses} data-testid={`${base}-backdrop`} onMouseDown={backdropDown}>
        <div ref={(box) => void (dialogBox = box)} class={`${base}${options.className ? ` ${options.className}` : ""}`} role="dialog" aria-modal="true" aria-label={options.title} tabIndex={-1} data-testid={base}>
          <div class={`${base}-head`} data-testid={`${base}-head`}>
            <div class={`${base}-titles`}>
              <h2 class={`${base}-title`} data-testid={`${base}-title`}>
                {options.title}
              </h2>
              {options.subtitle ? (
                <p class={`${base}-subtitle`} data-testid={`${base}-subtitle`} title={options.subtitleTitle}>
                  {options.subtitle}
                </p>
              ) : null}
            </div>
            {withPeek ? (
              <button
                ref={(button) => void (peekButton = button)}
                class={`${base}-peek`}
                data-testid={`${base}-peek`}
                type="button"
                title="Put the dialog aside to work in the page under it; Back to the dialog brings it back"
                aria-label="Put the dialog aside, to the page under it"
                aria-pressed={pressed}
                onClick={() => {
                  setPeek(true);
                  backButton?.focus({ preventScroll: true });
                }}
                dangerouslySetInnerHTML={{ __html: peekIcon! }}
              />
            ) : null}
            <button class={`${base}-close`} data-testid={`${base}-close`} type="button" title="Close (Esc)" aria-label="Close (Esc)" onClick={() => void this.dismissShown(shown)} dangerouslySetInnerHTML={{ __html: closeIcon }} />
          </div>
          {hasContent(options.bar) ? options.bar : null}
          <Holding class={`${base}-body`} testId={`${base}-body`} content={options.content} />
          {hasContent(options.footer) ? <Holding class={`${base}-foot`} testId={`${base}-foot`} content={options.footer} /> : null}
        </div>
        {withPeek ? (
          <button
            ref={(button) => void (backButton = button)}
            class={`${base}-peek-back`}
            data-testid={`${base}-peek-back`}
            type="button"
            onClick={() => {
              setPeek(false);
              peekButton?.focus({ preventScroll: true });
            }}
          >
            Back to the dialog
          </button>
        ) : null}
      </div>,
    );
    const backdrop = mounted.element;
    const unfollow = followView(backdrop);
    const overlay = stack.open(backdrop, {
      kind: "dialog",
      tabWithin: true,
      // (Its backdrop takes every press beside its box: one beside the backdrop is the host's, or none)
      beside: "none",
      ...(options.opener ? { opener: options.opener } : {}),
      escape: () => (peeking.peek() ? setPeek(false) : void this.dismissShown(shown)),
      closed: () => {
        unfollow();
        mounted.unmount();
        const at = this.shown.indexOf(shown);
        if (at >= 0) this.shown.splice(at, 1);
        options.closed?.();
      },
    });
    shown = { backdrop, overlay, options, peeking, setPeek };
    this.shown.push(shown);
    (dialogBox as HTMLDivElement | null)?.focus({ preventScroll: true });
    return {
      element: dialogBox!,
      dismiss: () => (this.top === shown ? this.dismissShown(shown) : Promise.resolve()),
      close: () => shown.overlay.close(),
    };
  }

  /** Closes the caller's dialog on top once its `dismiss` agrees */
  async dismiss(): Promise<void> {
    const top = this.top;
    if (top) await this.dismissShown(top);
  }

  /** Closes every dialog of the caller's open */
  close(): void {
    this.shown[0]?.overlay.close();
  }

  private async dismissShown(shown: Shown): Promise<void> {
    if (shown.options.dismiss && !(await shown.options.dismiss())) return;
    // (Still the caller's top one: one opened above it while it was asked stays)
    if (this.top === shown && shown.overlay.isOpen) shown.overlay.close();
  }
}
