// The editing surfaces (docs/silverware-core.md, *Services* E), one registry per window for every plugin: the fields a
// plugin edits markdown in (Silverware Editor's editors: a grid's cell, a database's peek; Silverware Table's cell's
// field, a text control: shared/editor.ts' `textControlSurface`), each registered as it is
// made and ended as it is destroyed, and the page's own editor, the host's. The core keeps the surface focused, always
// one of them, so a tool acting on the text edited (Silverware Toolbar, Silverware Assets) asks it and picks none of its
// own. The surface focused stays while the focus is, in this order:
//   (a) within the surface's element (its shadow root too);
//   (b) in a companion of an editor, any plugin's (`data-silverware-editor-companion`, shared/editor.ts, marked by
//       `markCompanion`): what acts on a field without being opened from it (Silverware Toolbar's bar, popup and panel,
//       Silverware Layout's handle's box); what a field opens is its own by (d), no mark;
//   (c) in the host's own elements that take the focus for a while and give it back (SilverBullet's command palette,
//       its filter box: the binding knows them), and as the host gives it back to its page's editor from there, the
//       surface focused again (a press into the page meanwhile is the user's: the page then).
//   (d) in an overlay of the stack opened from the surface (its opener, through overlays opened from overlays: a menu
//       of a dialog of a field's), the overlay its logical child (the user, 2026-11-30).
// Focus anywhere else (the page's text, another field, a plugin's own input) makes the page's editor the surface
// focused; focus gone to nothing (a press beside, the window left) keeps it.
// Host-free: the core's binding hands what knows the host's DOM (`provideSurfaces`, as it loads); without one (a unit
// test, the playground) the page's editor is a surface with no element, and nothing is the host's.
// One listener of the document's `focusin` (capture), added as this module is evaluated in a document, before any
// plugin's: the `focusin` listener an editor's blur adds as it waits (shared/editor.ts `companionBlur`) sees the field
// given back first. The hold of the host's element ends with the next focus, or a while after the element is gone.
import { type ReadonlySignal, signal } from "@preact/signals";
import { COMPANION_ATTRIBUTE, type EditingSurface } from "../../shared/editor.ts";
import { composedClosest, composedContains } from "../../shared/shadow.ts";
import { stack } from "./ui/stack.ts";

/** The host's own editor of the page */
export type PageSurface = {
  readonly kind: "page";
  /** Its text's element (none: the host has none drawn, or no binding) */
  element(): HTMLElement | undefined;
  /** The keyboard's focus given to it */
  focus(): void;
};

/** A plugin's field registered by the plugin making it (Silverware Editor's editors) */
export type FieldSurface = { readonly kind: "field"; readonly field: EditingSurface };

/** What the text edited is in: the page's editor or a field */
export type Surface = PageSurface | FieldSurface;

/** What the host's binding hands the surfaces: its page's editor and its own elements holding the focus a while */
export type SurfacesSide = {
  /** The page's editor's text element a node is in (not a widget's in it, not a dialog's); none where it is in none */
  pageOf(node: Node): HTMLElement | undefined;
  /** The page's editor's text element, none where none is drawn */
  pageElement(): HTMLElement | undefined;
  /** The keyboard's focus given to the page's editor */
  focusPage(): void;
  /**
   * Whether a node is in an element of the host's that takes the focus for a while and gives it back (its command
   * palette, its filter box, a hidden field keeping a phone's keyboard up as it runs a command)
   */
  holds(node: Node): boolean;
  /** Whether such an element still holds the focus it took (its palette still in the page, its keyboard's keeper still focused) */
  stillHolds(node: Node): boolean;
};

let side: SurfacesSide | undefined;

const PAGE: PageSurface = {
  kind: "page",
  element: () => side?.pageElement(),
  focus: () => side?.focusPage(),
};

// Each field registered, with how many registrations of it are not ended yet
const fields = new Map<EditingSurface, { readonly surface: FieldSurface; count: number }>();
const focusedSurface = signal<Surface>(PAGE, { name: "surfaces.focused" });
// The focus taken by the host's own element (its palette) from a field focused: given back to it as the host gives it
// to its page's editor; the element holding it, looked at every `HELD_LOOK_MS` while the hold lasts, and since when it
// is seen holding it no more (gone from the page, or a keeper of the keyboard blurred; the hold ends `HELD_GONE_MS`
// after: the host then gave the focus to nothing)
let heldFrom: FieldSurface | undefined;
let heldBy: Node | undefined;
let heldGoneAt: number | undefined;
let heldLook: ReturnType<typeof setInterval> | undefined;
// How long a hold outlives the host's element holding it: the palette taken out, the focus at nothing until the host
// gives it to its editor (some 25 ms in SilverBullet 3.0.0, 2026-12-01)
const HELD_GONE_MS = 1000;
const HELD_LOOK_MS = 250;
// Where the last press of the pointer was, until the focus moves next (not into what keeps the surface) or a task after
// its click or its cancel: a press into the page's text is the user's going there, never the host giving the focus back
// (a press in the palette, picking a command, is none)
let pressedAt: Node | undefined;

const elementOf = (node: Node): Element | undefined => (node.nodeType === 1 ? (node as Element) : (node.parentElement ?? undefined));

/** The field a node is in (its element's shadow root too; not one taken out of the page), none where it is in none */
function fieldAt(node: Node): FieldSurface | undefined {
  for (const { surface } of fields.values()) if (surface.field.element.isConnected && composedContains(surface.field.element, node)) return surface;
  return undefined;
}

/**
 * The surface an overlay a node is in was opened from, through overlays opened from overlays (rule (d)): a field, the
 * page's editor, or a companion's (`"companion"`: whichever is focused); none where it is in no overlay, or its opener
 * is no longer in the page (a field drawn anew meanwhile: the rule holds no more, the focus there is elsewhere)
 */
function overlaySurface(node: Node): Surface | "companion" | undefined {
  const origin = stack.origin(node);
  if (!origin?.isConnected) return undefined;
  const field = fieldAt(origin);
  if (field) return field;
  if (side?.pageOf(origin)) return PAGE;
  const element = elementOf(origin);
  return element && composedClosest(element, `[${COMPANION_ATTRIBUTE}]`) ? "companion" : undefined;
}

/** The hold of the host's element ended */
function endHold(): void {
  clearInterval(heldLook);
  heldFrom = heldBy = heldGoneAt = heldLook = undefined;
}

/** The field the host holds the focus for now, where its hold has not ended (its element gone `HELD_GONE_MS` ago) */
function held(): FieldSurface | undefined {
  if (!heldFrom) return undefined;
  if (heldBy && side?.stillHolds(heldBy)) heldGoneAt = undefined;
  else {
    heldGoneAt ??= Date.now();
    if (Date.now() - heldGoneAt > HELD_GONE_MS) endHold();
  }
  return heldFrom;
}

/** A field's focus held by the host's element: its hold looked at as it lasts, so it ends whether or not anything asks */
function startHold(field: FieldSurface, by: Node): void {
  endHold();
  [heldFrom, heldBy] = [field, by];
  heldLook = setInterval(() => void held(), HELD_LOOK_MS);
}

/**
 * Whether the focus at a node keeps the surface focused: a companion of an editor's, an overlay opened from that
 * surface (rule (d)) or from a companion, or the host's own element holding it a while; at nothing (none, the body),
 * while the host holds it
 */
function keeps(target: EventTarget | null | undefined): boolean {
  // (Asked by its type, not its class: a node of another window's realm)
  const node = target && typeof (target as Partial<Node>).nodeType === "number" ? (target as Node) : undefined;
  // (Nothing, the focus gone to the document's body: kept while the host holds it, its palette going before it gives
  // the focus back)
  if (!node || node === node.ownerDocument?.body) return held() !== undefined;
  const element = elementOf(node);
  if (element && composedClosest(element, `[${COMPANION_ATTRIBUTE}]`)) return true;
  const from = overlaySurface(node);
  if (from === "companion" || (from && from === focusedSurface.peek())) return true;
  return !!side?.holds(node);
}

/** The focus come to a node: the surface focused by the rules above */
function focusedAt(node: Node): void {
  const field = fieldAt(node);
  // (In an overlay opened from a surface, that surface: the overlay its logical child, rule (d))
  const opened = field ? undefined : overlaySurface(node);
  if (field || (opened && opened !== "companion")) {
    pressedAt = undefined;
    endHold();
    focusedSurface.value = (field ?? opened) as Surface;
    return;
  }
  if (keeps(node)) {
    const now = focusedSurface.peek();
    if (side?.holds(node) && now.kind === "field" && heldFrom !== now) startHold(now, node);
    else if (heldFrom && side?.holds(node)) heldBy = node;
    return;
  }
  const pressed = pressedAt;
  pressedAt = undefined;
  const from = held();
  endHold();
  // (Given back by the host to its page's editor, not pressed into: the field it was taken from focused again)
  const pressedIntoPage = !!pressed && !!side?.pageOf(pressed);
  if (from && !pressedIntoPage && fields.has(from.field) && from.field.element.isConnected && side?.pageOf(node)) {
    from.field.focus();
    return;
  }
  focusedSurface.value = PAGE;
}

{
  const doc = typeof document === "undefined" ? undefined : document;
  const win = doc?.defaultView;
  if (doc && win) {
    doc.addEventListener("focusin", (event) => event.target instanceof win.Node && focusedAt(event.target), true);
    // (A touch's focus moves at its emulated mousedown, after its pointerup: kept until a task after its click)
    win.addEventListener("pointerdown", (event) => void (pressedAt = event.target instanceof win.Node ? event.target : undefined), true);
    for (const type of ["click", "pointercancel"])
      win.addEventListener(type, () => {
        const was = pressedAt;
        setTimeout(() => pressedAt === was && (pressedAt = undefined), 0);
      }, true);
  }
}

/** The host's side handed by its binding (once, as it loads; a test anew, undefined for none) */
export function provideSurfaces(given: SurfacesSide | undefined): void {
  side = given;
  endHold();
  pressedAt = undefined;
}

/**
 * A field registered (as it is made): the surface focused while the focus is in it; what ends it given back (as it is
 * destroyed), once each. Registered twice, it is ended by the second end alone
 */
function register(field: EditingSurface): () => void {
  const entry = fields.get(field) ?? { surface: { kind: "field", field } as FieldSurface, count: 0 };
  entry.count++;
  fields.set(field, entry);
  const { surface } = entry;
  const active = field.element.ownerDocument.activeElement;
  if (active && composedContains(field.element, active)) focusedSurface.value = surface;
  let ended = false;
  return () => {
    if (ended || fields.get(field) !== entry) return;
    ended = true;
    if (--entry.count > 0) return;
    fields.delete(field);
    if (heldFrom === surface) endHold();
    if (focusedSurface.peek() === surface) focusedSurface.value = PAGE;
  };
}

/** The surface a node is in: a field registered (its shadow root too), else the page's editor's text; none where it is in neither */
function at(node: Node): Surface | undefined {
  return fieldAt(node) ?? (side?.pageOf(node) ? PAGE : undefined);
}

/** An element marked a companion of an editor (`on`; else unmarked): the focus there keeps the surface focused */
function markCompanion(element: Element, on = true): void {
  element.toggleAttribute(COMPANION_ATTRIBUTE, on);
}

/** The editing surfaces, one registry per window */
export const surfaces = {
  register,
  at,
  /** The surface focused, always one: the page's editor where no field is (a field taken out of the page without its end may stay: check its element) */
  focused: focusedSurface as ReadonlySignal<Surface>,
  markCompanion,
  /**
   * Whether the focus at a node keeps the surface focused (a companion, the host's palette; nothing or the body while the
   * palette holds the focus, as it closes): not a surface left
   */
  keeps: (node: EventTarget | null | undefined): boolean => keeps(node),
};
