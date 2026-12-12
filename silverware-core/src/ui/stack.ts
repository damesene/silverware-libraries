// The overlays' stack (docs/silverware-core.md, *Services* C), one per window for every plugin: what a plugin lays over
// the page and closes again (a dialog, a menu, a side panel) goes on top as it opens, so one plugin's never comes out
// under another's opened after it, and the keys and presses are the top one's:
//   - Esc goes to the top one alone (pressed in any overlay of the stack, or anywhere where the top one asks for it: a
//     menu whose opener kept the focus), after what the focus is in had its say (a field's own list closed first: an
//     Esc whose default is prevented is not the overlay's). Tab stays in the topmost one that asks (a dialog) where
//     the focus is in it, those over it asking nothing (an option's colors laid in a dialog: Tab still the dialog's).
//     Every key typed in an overlay is kept from the host (SilverBullet takes its shortcuts at the document).
//   - A press beside the top one closes it alone (or does what it asks): a press on another overlay of the stack is no
//     press beside that one (only the top one hears presses; on one under it, it is beside the top one, a menu over a
//     dialog closed by a press in the dialog), as the press begins (or as it ends, `besideOnRelease`: an overlay laid in
//     a flow, whose going would move what the press is on). None in what the top one keeps (its opener), in a
//     companion of an editor (a toolbar's bar acting on a field in it), in a `dialog` element, or in the host's own
//     elements laid over the page (its modal, its notifications: the binding's `ownsNode`).
//   - The focus goes back, as one closes, to where it was as it opened (in the one under it, another plugin's too),
//     where it is still in what closes or at nothing; a focus the user moved elsewhere stays, as does one going
//     elsewhere as its owner closes it (during a `focusout`: Tab past it). Closed by a press beside,
//     a task after it, where the press left the focus at nothing; or as the press begins, where the overlay asks
//     (`focusBackOnPress`: a menu from a field).
//   - One menu open across plugins: one asking it (`oneOpen`: the core's menus, a plugin's own popup laid as one) closes
//     the top one asking it too as it opens.
// Its layers: `sheet`, `sheetPanel`, `menu` and `dialog` of layers.ts ordered by the place in the stack (a menu
// opened from a dialog over it, a dialog opened from a menu over that), each at least its own layer; over a sheet, over
// the sheet's own panels too. An overlay whose layer is its own gets no inline z-index (its style page's rule holds);
// the other layers (`lifted`, `overWindow`, `control`, `dragged`) are not the stack's. The `--sw-layer-*` variables are
// set as this module is evaluated in a document, before any plugin starts (none sets them).
// The marks every plugin knows (`data-silverware-over-window`, `data-silverware-side-panel`) are written on an
// overlay's element as it asks, as the plugins write them today; the signals following them are marks.ts'.
// Host-free: the binding hands what is the host's own (`provideOverlays`); without one, nothing is.
import { batch, type ReadonlySignal, signal } from "@preact/signals";
import { COMPANION_ATTRIBUTE } from "../../../shared/editor.ts";
import { type Layer, LAYERS, layerVariable } from "./layers.ts";
import { OVER_WINDOW_ATTRIBUTE } from "../../../shared/overwindow.ts";
import { composing, isTextField } from "../../../shared/keys.ts";
import { composedClosest, composedContains, deepActiveElement } from "../../../shared/shadow.ts";
import { SIDE_PANEL_ATTRIBUTE } from "./sidepanelmark.ts";

/** The layers the stack orders */
export type OverlayKind = "sheet" | "sheetPanel" | "menu" | "dialog";

export type OverlayOptions = {
  /** Its layer, the least it lies at */
  readonly kind: OverlayKind;
  /** Esc while it is on top (default: closed) */
  readonly escape?: () => void;
  /** Esc wherever the focus is, not only within the stack's overlays (a menu whose opener kept the focus) */
  readonly escapeAnywhere?: boolean;
  /**
   * A press beside it while it is on top (default: closed); `"none"`: it stays. Given the event the press is handled
   * at: its pointerdown, or (`besideOnRelease`) the click ending it, or the pointerup of a press sending no click
   */
  readonly beside?: ((event: Event) => void) | "none";
  /**
   * A press beside it closes it (or does what `beside` asks) as the press ends, not as it begins: an overlay laid in a
   * flow (an option's colors under its row in a dialog), whose going moves what is under the press, so a press on what
   * lies below it would land elsewhere once it is gone. `"touch"`: a finger's press alone, so a finger scrolling the page
   * beside it leaves it open (a touch given up), a tap closing it; a mouse's and a pen's as they begin (a pen selects by
   * a drag, as a mouse does: what it selects is seen with the overlay gone)
   */
  readonly besideOnRelease?: boolean | "touch";
  /** Nodes a press in is not beside it (what opened it) */
  readonly keeps?: readonly Node[];
  /** Tab and Shift-Tab kept within it (a dialog) */
  readonly tabWithin?: boolean;
  /** Marked as shown over the whole window (`data-silverware-over-window`) */
  readonly overWindow?: boolean;
  /** Marked as a side panel (`data-silverware-side-panel`) */
  readonly sidePanel?: boolean;
  /** Where the focus goes back as it closes (default: what had it as it opened) */
  readonly returnFocus?: HTMLElement | null;
  /**
   * What it was opened from, its logical parent (default: what had the focus as it opened): an overlay opened from an
   * editing surface is the surface's, the surface focused staying while the focus is in it (src/surfaces.ts, rule (d))
   */
  readonly opener?: Node | null;
  /**
   * The focus given back as it closes by a press beside too, as the press begins (a menu opened from a field: the field
   * not left for the page under what was chosen; the press may still move it after); else only where the press left it
   * at nothing
   */
  readonly focusBackOnPress?: boolean;
  /** Told once it is closed, whichever way */
  readonly closed?: () => void;
  /**
   * One of the menus open across plugins (the core's menus, a plugin's own popup of the kind): as it opens, the top one
   * closes where it is one of them too (not one it is laid in or opened from: its `opener` there), before what has the
   * focus is read
   */
  readonly oneOpen?: boolean;
};

/** An overlay open in the stack */
export type Overlay = {
  readonly element: HTMLElement;
  readonly kind: OverlayKind;
  /** Whether it is still open */
  readonly isOpen: boolean;
  /** Whether it is the top one (keys and presses are its) */
  readonly onTop: boolean;
  /** Its z-index now (its layer's, or over the one under it) */
  readonly z: number;
  /** What it was opened from (its logical parent), none where nothing had the focus */
  readonly opener: Node | undefined;
  /** Put aside (out of the stack's order meanwhile: a dialog peeked under, the page the user's) or back */
  setAside(on: boolean): void;
  /** Closed at once, with the overlays over it first */
  close(): void;
  /**
   * A node laid elsewhere taken as the overlay's own while it is (what floats out of it into the body: a press in it is
   * not beside it, an Esc there not from outside); given back, the way to end that
   */
  adopt(node: Node): () => void;
  /**
   * What it was opened from drawn anew (a menu's anchor, its tool drawn anew): the new element its opener, and what the
   * focus goes back to as it closes, where either was the old
   */
  reopened(from: Node, to: HTMLElement): void;
};

/**
 * What the host's binding hands the stack: its own elements laid over the page, which a press in is not beside ours; its
 * page's editor (an Esc there is no field's of ours); what a key kept from it tells (a shortcut of its own that does
 * nothing in an overlay, said once)
 */
export type OverlaysSide = {
  ownsNode(node: Node): boolean;
  isPageEditor?(node: Node): boolean;
  keyKept?(event: KeyboardEvent): void;
};

type Entry = {
  readonly overlay: Overlay;
  readonly options: OverlayOptions;
  returnFocus: HTMLElement | null;
  // The caret in what had the focus as it opened, an editable element's (SilverBullet's editor): put back with the focus
  readonly caret: Caret | undefined;
  opener: Node | undefined;
  readonly unlisten: () => void;
  aside: boolean;
  // Nodes laid elsewhere taken as its own (`adopt`), each with the end of its keys' listening
  readonly adopted: Map<Node, () => void>;
  z: number;
  // The inline z-index the element had before the stack set its own (put back as the stack's goes), where it set one
  zBefore: string | undefined;
};

let side: OverlaysSide | undefined;
const entries: Entry[] = [];
// Where the focus is going while a `focusout` is told (its `relatedTarget`, the document's focus at nothing meanwhile):
// an overlay its owner closes then (the focus gone from it) gives none back, the focus going on there; none between
let focusGoing: Node | undefined;
const count = signal(0, { name: "overlays.count" });
const topOne = signal<Overlay | undefined>(undefined, { name: "overlays.top" });

// A sheet's own panels lie over it (`sheetPanel`): what opens over a sheet goes over those too
const OVER_SHEET = LAYERS.sheetPanel - LAYERS.sheet + 1;

/** The host's side handed by its binding (once, as it loads; a test anew, undefined for none) */
export function provideOverlays(given: OverlaysSide | undefined): void {
  side = given;
}

const elementOf = (node: Node): Element | undefined => (node.nodeType === 1 ? (node as Element) : (node.parentElement ?? undefined));

/** The one Tab is kept within: the topmost not put aside that asks, those over it asking nothing */
function tabHolder(): Entry | undefined {
  for (let i = entries.length - 1; i >= 0; i--) if (!entries[i]!.aside && entries[i]!.options.tabWithin) return entries[i];
  return undefined;
}

/** The top one: the last not put aside */
function top(): Entry | undefined {
  for (let i = entries.length - 1; i >= 0; i--) if (!entries[i]!.aside) return entries[i];
  return undefined;
}

/** Each one's z-index by its place: at least its layer, over the one under it (over a sheet's panels, over a sheet) */
function order(): void {
  let under: Entry | undefined;
  for (const entry of entries) {
    const own = LAYERS[entry.options.kind];
    const z = entry.aside || !under ? own : Math.max(own, under.z + (under.options.kind === "sheet" ? OVER_SHEET : 1));
    entry.z = z;
    const { style } = entry.overlay.element;
    if (z !== own) {
      entry.zBefore ??= style.zIndex;
      style.zIndex = String(z);
    } else if (entry.zBefore !== undefined) {
      style.zIndex = entry.zBefore;
      entry.zBefore = undefined;
    }
    if (!entry.aside) under = entry;
  }
  batch(() => {
    count.value = entries.length;
    topOne.value = top()?.overlay;
  });
}

/** Whether a node is an entry's: in its element, or in a node it adopted */
const inEntry = (entry: Entry, node: Node): boolean => composedContains(entry.overlay.element, node) || [...entry.adopted.keys()].some((one) => composedContains(one, node));
/** The entry a node is in, none where it is in none */
const entryAt = (node: Node): Entry | undefined => entries.find((entry) => inEntry(entry, node));

/** Esc for an entry: the top one's, or one put aside its own (its way back) */
function escapeFor(entry: Entry | undefined): Entry | undefined {
  return entry?.aside ? entry : top();
}

function runEscape(entry: Entry, event: Event): void {
  event.preventDefault();
  if (entry.options.escape) entry.options.escape();
  else entry.overlay.close();
}

// What Tab stops at (an editor's field is its host, the element holding its open shadow root, `[tabindex]` or not)
const FOCUSABLE = "a[href], button, input, select, textarea, [contenteditable]:not([contenteditable='false']), [tabindex]:not([tabindex^='-'])";

/** The first (or last) element Tab stops at in an element's own shadow root, through nested roots; none where it has none */
function stopIn(root: ShadowRoot, last: boolean): HTMLElement | undefined {
  const all = Array.from(root.querySelectorAll<HTMLElement>("*"));
  for (const f of last ? all.reverse() : all) {
    if ((f as HTMLButtonElement).disabled || f.offsetParent === null) continue;
    const inner = f.shadowRoot ? stopIn(f.shadowRoot, last) : undefined;
    if (inner) return inner;
    if (f.matches(FOCUSABLE)) return f;
  }
  return undefined;
}

/**
 * Tab and Shift-Tab kept within an element: from its last stop to its first and back, a shadow root's host (an editor's
 * field) a stop where its root holds one, focused at that one
 */
function tabWithin(element: HTMLElement, event: KeyboardEvent): void {
  const stops = Array.from(element.querySelectorAll<HTMLElement>("*")).filter(
    (f) => !(f as HTMLButtonElement).disabled && f.offsetParent !== null && (f.matches(FOCUSABLE) || (!!f.shadowRoot && !!stopIn(f.shadowRoot, false))),
  );
  if (stops.length === 0) return;
  const first = stops[0]!;
  const last = stops[stops.length - 1]!;
  const active = deepActiveElement(element.ownerDocument);
  if (!active) return;
  const focus = (stop: HTMLElement, atEnd: boolean) => ((stop.shadowRoot && stopIn(stop.shadowRoot, atEnd)) || stop).focus();
  if (event.shiftKey && composedContains(first, active)) {
    event.preventDefault();
    focus(last, true);
  } else if (!event.shiftKey && composedContains(last, active)) {
    event.preventDefault();
    focus(first, false);
  }
}

/**
 * The field outside the stack the focus is in (ours or not): an editable element (an editor's field, in a shadow root
 * too; a table's cell's input) in no overlay and not the host's page's editor; none where it is in none
 */
function fieldOutside(doc: Document): Element | undefined {
  const active = deepActiveElement(doc);
  if (!active || active === doc.body || entryAt(active) || side?.isPageEditor?.(active)) return undefined;
  // (A field: an editable element, an editor's; a browser's own text field; a list, which takes Esc as it is open)
  if (active instanceof HTMLElement && active.isContentEditable) return active;
  return isTextField(active) || active instanceof HTMLSelectElement ? active : undefined;
}

/**
 * Whether an Esc goes first to the field outside the stack the focus is in, before the top overlay asking Esc from
 * anywhere: not where that overlay is the field's (opened, through overlays opened from overlays, from within it or its
 * editor's host, or from a companion of an editor: a handle's menu at its box in a grid's cell); one opened from what
 * holds the field (the page's editor a table's cell is drawn in, a menu's anchor around a field) is not, whatever it
 * keeps. An overlay opened with no opener of its own takes what had the focus as its opener, so one a
 * script opens while a field merely has the focus counts as that field's
 */
function fieldFirst(entry: Entry, doc: Document): boolean {
  const field = fieldOutside(doc);
  if (!field) return false;
  const from = firstOpener(entry);
  const element = from ? elementOf(from) : undefined;
  if (!element) return true;
  // Opened from within the field itself, by its editor's host (an editor in a shadow root: its content drawn anew keeps
  // the host), or from a companion of an editor (a handle's box in a grid's cell, a toolbar's bar): the field's own. Any
  // editor's companion, not only the focused field's: the stack knows no editing surface (they import it), and a
  // companion shows for the field being edited or hovered, an overlay it opens taking the focus as it opens (the core's
  // menus) or opened by the field focused. One opened from what holds the field (the page's editor around a table's
  // cell) is not
  const root = field.getRootNode();
  const holder = root instanceof ShadowRoot ? root.host : field;
  return !(composedContains(holder, element) || !!composedClosest(element, `[${COMPANION_ATTRIBUTE}]`));
}

/** Keys typed in an overlay: kept from the host; Esc and Tab the stack's, once what has the focus let them go */
function listen(entry: () => Entry, element: HTMLElement, tab = true): () => void {
  const keep = (event: Event) => event.stopPropagation();
  const keydown = (event: KeyboardEvent) => {
    event.stopPropagation();
    // (A shortcut of the host's kept from it said so, once for every overlay: what a field in it told is not told again)
    side?.keyKept?.(event);
    if (event.defaultPrevented || composing(event)) return;
    const own = entry();
    if (event.key === "Escape") {
      const to = escapeFor(own);
      if (to) runEscape(to, event);
    } else if (tab && event.key === "Tab") {
      // (The one keeping Tab: the topmost asking, where the focus is in it; one over it asking nothing leaves it its)
      const holder = tabHolder();
      const node = origin(event);
      if (holder && node && inEntry(holder, node)) tabWithin(holder.overlay.element, event);
    }
  };
  element.addEventListener("keydown", keydown);
  element.addEventListener("keyup", keep);
  element.addEventListener("keypress", keep);
  return () => {
    element.removeEventListener("keydown", keydown);
    element.removeEventListener("keyup", keep);
    element.removeEventListener("keypress", keep);
  };
}

/**
 * Whether a node is in what keeps itself apart from our overlays: a `dialog` element, the host's own, and (for a press,
 * not for Esc: a menu opened from a toolbar's bar closes by Esc there) a companion of an editor
 */
function apart(node: Node, companions = true): boolean {
  const element = elementOf(node);
  if (element && composedClosest(element, companions ? `[${COMPANION_ATTRIBUTE}], dialog` : "dialog")) return true;
  return !!side?.ownsNode(node);
}

/**
 * Whether a press at a node is beside the top one: not in it, nor in what it or the host keeps (one under it is
 * beside it); a press on a companion of an editor (Silverware Toolbar's bar) is none for an overlay of a field's
 * (opened, through overlays opened from overlays, from a field or a companion, or with the focus in a field inside it:
 * the field's tools act on it) and for a sheet (a side panel lies beside the page, the bar's chrome over both, docked
 * and shown always too), one opened elsewhere (a database's ⋯) closing as the toolbar is pressed
 */
function besideTop(entry: Entry, node: Node): boolean {
  if (inEntry(entry, node)) return false;
  if (entry.options.keeps?.some((kept) => composedContains(kept, node))) return false;
  return !apart(node, fieldsOwn(entry) || focusInFieldInside(entry, node) || entry.options.kind === "sheet");
}

/**
 * Whether the focus is in an open shadow root or a companion inside an overlay: taken as an editor's field there (a
 * database's peek's editor, which the toolbar acts on). The editing surfaces know the fields, but they import the
 * stack, so it reads the field's marks alone, as `fieldsOwn` does
 */
function focusInFieldInside(entry: Entry, node: Node): boolean {
  const doc = node.ownerDocument;
  const active = doc ? deepActiveElement(doc) : null;
  if (!active || !inEntry(entry, active)) return false;
  return active.getRootNode() !== active.ownerDocument || !!composedClosest(active, `[${COMPANION_ATTRIBUTE}]`);
}

/** What an overlay was opened from at last, outside the stack, through overlays opened from overlays */
function firstOpener(entry: Entry): Node | undefined {
  let at: Node | undefined = entry.opener;
  // (A chain no longer than the stack: an opener in an overlay opened after it would loop)
  for (let steps = 0; at && steps <= entries.length; steps++) {
    const next = entryAt(at);
    if (!next) break;
    at = next.opener;
  }
  return at;
}

/** Whether an overlay was opened from a field (an editor's shadow root) or a companion, through overlays opened from overlays */
function fieldsOwn(entry: Entry): boolean {
  const at = firstOpener(entry);
  const element = at ? elementOf(at) : undefined;
  if (!element) return false;
  return element.getRootNode() !== element.ownerDocument || !!composedClosest(element, `[${COMPANION_ATTRIBUTE}]`);
}

/** The layers set as CSS variables on the document's root (layers.ts), once, before any plugin starts */
function applyLayers(doc: Document): void {
  const style = doc.documentElement.style;
  for (const [layer, z] of Object.entries(LAYERS)) {
    const name = layerVariable(layer as Layer);
    if (style.getPropertyValue(name) !== String(z)) style.setProperty(name, String(z));
  }
}

/** The element a press or a key came from, within open shadow roots */
const origin = (event: Event): Node | undefined => {
  const first = event.composedPath()[0];
  return first && typeof (first as Partial<Node>).nodeType === "number" ? (first as Node) : undefined;
};

{
  const doc = typeof document === "undefined" ? undefined : document;
  const win = doc?.defaultView;
  if (doc && win) {
    applyLayers(doc);
    // Where the focus is going, while its `focusout` is told (the window's capture: before any owner hears it); ended as
    // it arrives, or a task later where it never arrives
    win.addEventListener(
      "focusout",
      (event) => {
        const to = event.relatedTarget;
        const going = (focusGoing = to && typeof (to as Partial<Node>).nodeType === "number" ? (to as Node) : undefined);
        if (going) setTimeout(() => focusGoing === going && (focusGoing = undefined), 0);
      },
      true,
    );
    win.addEventListener("focusin", () => void (focusGoing = undefined), true);
    // A press beside the top one, as it begins; one that asks it as the press ends, the same press, at the click it
    // sends (its target hit before the overlay goes; a tap's click comes after the finger is up, hit then; a mouse's
    // drag sends one too, to what holds both its ends). A press that sends none closes it as it is up (a button not the
    // primary one); a touch given up (turned into a scroll) closes nothing. Waiting for a click that never comes, the
    // overlay stays until the next press, which decides alone: beside it, followed as this one was (closed at its
    // click); in it, nothing closes. An overlay the press opened over it meanwhile (a control opening its own on
    // pointerdown) leaves it open under it, closed with that one
    // (One press followed at a time: any new press, a second finger's too, ends the following of the one before. A
    // known limit: a right press beside may get no pointerup, the host's own context menu taking it, the overlay then
    // waiting for the next press; a press of chorded buttons ends at the pointerup of the last, none of them a click)
    let pressed: { readonly entry: Entry; readonly pointer: number } | undefined;
    // A press ended, waiting for its click
    let released: Entry | undefined;
    const pressBeside = (entry: Entry, event: Event) => {
      const { beside } = entry.options;
      if (beside === "none") return;
      if (beside) beside(event);
      else closeFrom(entry, true);
    };
    win.addEventListener(
      "pointerdown",
      (event) => {
        pressed = undefined;
        // (A press ended whose click never came: this one decides)
        released = undefined;
        const entry = top();
        const node = origin(event);
        if (!entry || !node || !besideTop(entry, node)) return;
        const { besideOnRelease } = entry.options;
        if (besideOnRelease === true || (besideOnRelease === "touch" && event.pointerType === "touch")) pressed = { entry, pointer: event.pointerId };
        else pressBeside(entry, event);
      },
      true,
    );
    win.addEventListener(
      "pointerup",
      (event) => {
        const was = pressed;
        if (!was || was.pointer !== event.pointerId) return;
        pressed = undefined;
        // (No click after a button not the primary one: closed now, its target hit already)
        if (event.button !== 0) {
          if (was.entry === top()) pressBeside(was.entry, event);
        } else released = was.entry;
      },
      true,
    );
    win.addEventListener(
      "click",
      (event) => {
        const was = released;
        // (A click no press sent, a key's or a script's, is none of it: still waiting)
        if (!was || event.detail === 0) return;
        released = undefined;
        const node = origin(event);
        // (A click landing in it is no press beside it)
        if (was === top() && node && besideTop(was, node)) pressBeside(was, event);
      },
      true,
    );
    // (A key typed after a press whose click never came: the user gone on, the press ended)
    win.addEventListener("keydown", () => void (released = undefined), true);
    win.addEventListener(
      "pointercancel",
      (event) => {
        if (pressed?.pointer === event.pointerId) pressed = undefined;
      },
      true,
    );
    // Esc outside every overlay, for a top one that asks for it (within one, its element's listener has it, after what
    // the focus is in). Not where the focus is in a field outside the stack (ours or not: a table's cell edited, a grid's
    // cell's field, a lifted editor) that the top one is no overlay of: that field has it first, as it ends its editing;
    // one it leaves (its default not prevented, not stopped) closes the top one as it reaches the window. An overlay
    // opened from that field (Silverware Toolbar's Turn into's list over a grid's cell, its popup with the focus back in
    // the text) is the field's own: Esc closes it first, the field still edited
    const anywhere = (event: KeyboardEvent): Entry | undefined => {
      if (event.key !== "Escape" || event.defaultPrevented || composing(event)) return undefined;
      const entry = top();
      const node = origin(event);
      // (Not the host's own prompt's Esc, nor one in a dialog element: theirs)
      if (!entry?.options.escapeAnywhere || (node && (entryAt(node) || apart(node, false)))) return undefined;
      return entry;
    };
    win.addEventListener(
      "keydown",
      (event) => {
        const entry = anywhere(event);
        if (!entry || fieldFirst(entry, win.document)) return;
        event.stopPropagation();
        runEscape(entry, event);
      },
      true,
    );
    win.addEventListener("keydown", (event) => {
      const entry = anywhere(event);
      if (entry && fieldFirst(entry, win.document)) runEscape(entry, event);
    });
  }
}

/**
 * An element laid over the page in the stack, on top (put into the document's body where it is in no document): its
 * keys, presses beside and focus back as the stack's rules say; given back, to close it (taken out of the document)
 */
function open(element: HTMLElement, options: OverlayOptions): Overlay {
  // (Laid once: opened again, the overlay it is)
  const already = entries.find((one) => one.overlay.element === element);
  if (already) return already.overlay;
  if (options.oneOpen) closeOneOpen(element, options.opener ?? undefined);
  const doc = element.ownerDocument;
  let entry: Entry;
  const overlay: Overlay = {
    element,
    kind: options.kind,
    get isOpen() {
      return entries.includes(entry);
    },
    get onTop() {
      return top() === entry;
    },
    get z() {
      return entry.z;
    },
    get opener() {
      return entry.opener;
    },
    setAside(on: boolean) {
      if (!entries.includes(entry) || entry.aside === on) return;
      entry.aside = on;
      order();
    },
    close: () => closeFrom(entry),
    reopened: (from: Node, to: HTMLElement) => {
      if (entry.opener === from) entry.opener = to;
      if (entry.returnFocus === from) entry.returnFocus = to;
    },
    adopt: (node: Node) => {
      // (Its keys the overlay's as its element's are: Esc after what has the focus there, to the top one)
      // (Tab not kept in it: the browser moves the focus on from what floats, as before it was adopted)
      if (!entry.adopted.has(node)) entry.adopted.set(node, node.nodeType === 1 ? listen(() => entry, node as HTMLElement, false) : () => undefined);
      return () => {
        entry.adopted.get(node)?.();
        entry.adopted.delete(node);
      };
    },
  };
  // (What had the focus: none where it was at nothing, the body)
  const active = deepActiveElement(doc);
  const focused = active === doc.body ? null : active;
  entry = { overlay, options, returnFocus: options.returnFocus === undefined ? asHTMLElement(focused) : options.returnFocus, caret: caretIn(doc, focused), opener: (options.opener === undefined ? focused : options.opener) ?? undefined, unlisten: listen(() => entry, element), aside: false, adopted: new Map(), z: LAYERS[options.kind], zBefore: undefined };
  if (options.overWindow) element.setAttribute(OVER_WINDOW_ATTRIBUTE, "");
  if (options.sidePanel) element.setAttribute(SIDE_PANEL_ATTRIBUTE, "");
  entries.push(entry);
  if (!element.isConnected) doc.body.append(element);
  order();
  return overlay;
}

/**
 * One menu open across plugins: the top one closed where it asks to be the one open (`oneOpen`), unless what opens is
 * laid in it or opened from inside it (its opener there: a menu's anchor in a popup); the focus given back as it
 * closes, so what opens next reads it as it was before
 */
function closeOneOpen(...from: readonly (Node | undefined)[]): void {
  const entry = top();
  if (entry?.options.oneOpen && !from.some((node) => node && inEntry(entry, node))) closeFrom(entry);
}

/**
 * A selection's ends as they were (not a live range: one whose node went is not put back elsewhere), with their nodes'
 * text then (one written meanwhile, its offsets meaning another place, is not put back either; an element's end,
 * holding no text, is taken as it is)
 */
type Caret = { readonly anchor: Node; readonly anchorOffset: number; readonly focus: Node; readonly focusOffset: number; readonly texts: readonly (string | null)[] };

/**
 * The document's selection where it lies in an editable element having the focus (an editor's caret). Focused again
 * with the selection elsewhere (a dialog's field took it), the browser puts it at the element's start, which an editor
 * (CodeMirror) may read as its own: its cursor lost. (An editor in a shadow root gives none: the document's selection
 * there is its host's)
 */
function caretIn(doc: Document, element: Element | null): Caret | undefined {
  // (A field's own selection is not the document's: its nodes are none of the field's)
  if (!element) return undefined;
  const selection = doc.getSelection();
  const { anchorNode: anchor, focusNode: focus } = selection ?? {};
  if (!selection || !anchor || !focus || !element.contains(anchor) || !element.contains(focus)) return undefined;
  return { anchor, anchorOffset: selection.anchorOffset, focus, focusOffset: selection.focusOffset, texts: [anchor.nodeValue, focus.nodeValue] };
}

/**
 * The caret put back in what gets the focus back, where the selection is no more in it and its nodes are still there
 * as they were
 */
function caretBack(doc: Document, back: HTMLElement, caret: Caret | undefined): void {
  const selection = doc.getSelection();
  if (!caret || !selection || (selection.anchorNode && back.contains(selection.anchorNode))) return;
  const nodes = [caret.anchor, caret.focus];
  if (!nodes.every((node, i) => node.isConnected && back.contains(node) && node.nodeValue === caret.texts[i])) return;
  try {
    selection.setBaseAndExtent(caret.anchor, caret.anchorOffset, caret.focus, caret.focusOffset);
  } catch {
    // (An offset past its node's end, the node changed meanwhile: the focus alone, as before)
  }
}

const asHTMLElement = (element: Element | null): HTMLElement | null => (element && typeof (element as HTMLElement).focus === "function" ? (element as HTMLElement) : null);

/**
 * An entry closed, with those over it first, each its focus given back and then told (in that order, after all are
 * closed: one told may open another). Closed by a press beside, the focus given back only where the press left it at
 * nothing, after it moved it (a press into a field keeps the field)
 */
function closeFrom(from: Entry, byPress = false): void {
  const at = entries.indexOf(from);
  if (at < 0) return;
  const closed = entries.splice(at).reverse();
  batch(() => {
    for (const entry of closed) {
      const { element } = entry.overlay;
      const doc = element.ownerDocument;
      // (Closed as the focus leaves for somewhere: that is where it is, not at nothing)
      const active = focusGoing ?? deepActiveElement(doc);
      const focusInside = !!active && inEntry(entry, active);
      const atNothing = (now: Node | null) => !now || now === doc.body;
      entry.unlisten();
      for (const end of entry.adopted.values()) end();
      entry.adopted.clear();
      // (Taken out as the caller gave it: its own inline z-index back)
      if (entry.zBefore !== undefined) element.style.zIndex = entry.zBefore;
      element.remove();
      const back = entry.returnFocus;
      if (back && (focusInside || atNothing(active))) {
        const focusBack = () => {
          caretBack(doc, back, entry.caret);
          back.focus({ preventScroll: true });
        };
        if (!byPress || entry.options.focusBackOnPress) back.isConnected && focusBack();
        else setTimeout(() => back.isConnected && atNothing(deepActiveElement(doc)) && focusBack(), 0);
      }
    }
    order();
  });
  for (const entry of closed) {
    try {
      entry.options.closed?.();
    } catch (error) {
      // (One caller's failure leaves the others told, and the stack whole)
      console.error(error);
    }
  }
}

/** The overlays' stack, one per window */
export const stack = {
  open,
  /**
   * The top one closed where it is one of the menus open across plugins (`oneOpen`): what opens one, before it reads the
   * focus; not where what opens it (its anchor) is in it
   */
  closeOneOpen: (from?: Node) => closeOneOpen(from),
  /** How many overlays are open (put aside ones too) */
  count: count as ReadonlySignal<number>,
  /** The overlay a node is in, none where it is in none */
  at: (node: Node): Overlay | undefined => entryAt(node)?.overlay,
  /**
   * What a node in an overlay was opened from at last, through overlays opened from overlays (a menu from a dialog
   * from a field: the field's node); none where it is in no overlay, or the chain ends at nothing
   */
  origin: (node: Node): Node | undefined => {
    let at: Node | undefined = node;
    // (A chain no longer than the stack: an opener in an overlay opened after it would loop)
    for (let steps = 0; steps <= entries.length; steps++) {
      const entry: Entry | undefined = at ? entryAt(at) : undefined;
      if (!entry) return steps === 0 ? undefined : at;
      at = entry.opener;
      if (!at) return undefined;
    }
    return undefined;
  },
  /**
   * Whether a node is in an overlay opened from within `from`, through overlays opened from overlays (a dialog opened
   * from a plugin's popup, a menu of that dialog's): what the popup's own going is not, as a field's overlay is the
   * field's (rule (d)). `from` may lie in an overlay itself (a popup in a side panel); a node in `from` is none of it
   */
  openedFrom: (node: Node, from: Node): boolean => {
    let at: Node | undefined = node;
    // (A chain no longer than the stack: an opener in an overlay opened after it would loop)
    for (let steps = 0; at && steps <= entries.length; steps++) {
      const entry = entryAt(at);
      if (!entry || composedContains(from, at)) return steps > 0 && composedContains(from, at);
      at = entry.opener;
    }
    return false;
  },
  /** The top one, none where none is open (a signal: what draws by it follows it) */
  top: topOne as ReadonlySignal<Overlay | undefined>,
};
