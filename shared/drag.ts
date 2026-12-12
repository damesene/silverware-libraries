// Reordering by dragging, live, for any plugin's lists (the toolbar's
// settings' favourites, items within and across rows and the rows themselves;
// the values of Silverware Table's Choices dialog): once the pointer has moved a little,
// the element dragged moves in the document to where it would go, so it holds
// its place (dimmed) and the others slide aside (each animated from where it
// was: FLIP), while a copy of it follows the pointer. Where it goes is the gap
// nearest the pointer in the container under it (or the nearest container),
// not only over another element; a container that scrolls scrolls near its
// top or bottom. Esc cancels. Let go, the caller is told the
// container and the index it ended at, and draws the list anew from its values.
// An element dragged by itself, not by a handle (`hold`), is taken by a finger
// only once held still a moment, so a finger's move over the list scrolls it
// (as a database board's card and a timeline's bar are taken).
import { dragged } from "./clickordrag.ts";

export type Reorder = {
  // The element dragged
  readonly element: HTMLElement;
  // Where it may go, in order
  readonly containers: () => readonly HTMLElement[];
  // A container's elements in order (the one dragged among them once it is there)
  readonly items: (container: HTMLElement) => readonly HTMLElement[];
  // In lines that wrap (a row's items), or one under another (the rows)
  readonly flow: "inline" | "block";
  // The class base: `${base}-placeholder` on it while dragged, `${base}-ghost` on the copy
  readonly base: string;
  // Where the copy goes (the dialog: its look's variables are set there), else the body
  readonly layer?: HTMLElement;
  // Let go after moving: the container's index and the index it ends at; undefined: cancelled, or never moved
  readonly done: (to: { readonly container: number; readonly index: number } | undefined) => void;
  // Let go without moving (a click, a tap): told after `done`
  readonly clicked?: () => void;
  // A finger's press with `hold` never taken (moved before it was held: the list's scroll; or the browser's cancel for
  // it): no drag, `done` not told; what the caller showed as the press came (a dragging look) ends here
  readonly notTaken?: () => void;
  // A finger's press takes it only once held still HOLD_MS (moved before: the page's scroll, nothing told; let go
  // before: a tap, `clicked`); the element's CSS lets a finger pan (touch-action), a mouse's and a pen's take it at once
  readonly hold?: boolean;
};

// Near a scrolling container's top or bottom (px), it scrolls, by up to SCROLL_SPEED px a millisecond (12 a frame at
// 60 a second): by the time a frame took, so a slow machine's few frames scroll it as fast as many
const SCROLL_EDGE = 28;
const SCROLL_SPEED = 0.72;
// A frame's time taken for the first, and the most taken for one (a stall scrolls no further than a frame of 10 a second)
const FRAME_MS = 1000 / 60;
const MOST_FRAME_MS = 100;
// The others sliding aside
const SLIDE_MS = 150;
// A finger held this long, moved less than HOLD_PX, takes the element (`hold`)
const HOLD_MS = 400;
const HOLD_PX = 8;

export function reorder(e: PointerEvent, options: Reorder): void {
  const { element, base } = options;
  const doc = element.ownerDocument;
  const win = doc.defaultView!;
  const start = { x: e.clientX, y: e.clientY };
  const box = element.getBoundingClientRect();
  const grab = { x: e.clientX - box.left, y: e.clientY - box.top };
  let ghost: HTMLElement | undefined;
  // Its copy made, following the pointer from now on, where the pointer is
  const lift = (x: number, y: number) => {
    ghost = element.cloneNode(true) as HTMLElement;
    ghost.classList.add(`${base}-ghost`);
    ghost.dataset.testid = `${base}-ghost`;
    ghost.removeAttribute("id");
    // A picture of it: no second field or button for a screen reader, nor for what counts them
    ghost.setAttribute("aria-hidden", "true");
    ghost.inert = true;
    ghost.style.width = `${box.width}px`;
    ghost.style.height = `${box.height}px`;
    ghost.style.left = `${x - grab.x}px`;
    ghost.style.top = `${y - grab.y}px`;
    (options.layer ?? doc.body).append(ghost);
    element.classList.add(`${base}-placeholder`);
  };
  // A finger's press with `hold`: waiting to be held (taken once the timer runs out)
  const waiting = !!options.hold && e.pointerType === "touch";
  let holding = 0;
  // Its moves, once taken, the drag's: kept from scrolling (told for every move: the browser asks as it may scroll)
  const keep = (t: TouchEvent) => {
    if (ghost && t.cancelable) t.preventDefault();
  };
  // A long press's own menu (the system's), never while a finger holds it
  const noMenu = (c: Event) => c.preventDefault();

  const move = (m: PointerEvent) => {
    if (m.pointerId !== e.pointerId) return;
    if (!ghost) {
      if (waiting) {
        // Moved before it was held: the page's scroll, not a drag
        if (Math.hypot(m.clientX - start.x, m.clientY - start.y) > HOLD_PX) notTaken();
        return;
      }
      // (A press without it is a click or a focus)
      if (!dragged(start, m.clientX, m.clientY)) return;
      lift(m.clientX, m.clientY);
    }
    m.preventDefault();
    ghost!.style.left = `${m.clientX - grab.x}px`;
    ghost!.style.top = `${m.clientY - grab.y}px`;
    last = { x: m.clientX, y: m.clientY };
    place(m.clientX, m.clientY);
    if (!scrolling) scroll();
  };

  // A container that scrolls, or a box around it that does (a long list in a box), scrolls while the pointer is near its top or bottom
  const scrollerOf = scrollers();
  let last = start;
  let scrolling = 0;
  // The last frame's time, while it scrolls on; none as it starts
  let scrolled: number | undefined;
  const scroll = (time?: number) => {
    scrolling = 0;
    // (A frame's time may be before the move that started it: its frame begun first, taken as a frame)
    const since = time !== undefined && scrolled !== undefined ? time - scrolled : 0;
    const took = since > 0 ? Math.min(since, MOST_FRAME_MS) : FRAME_MS;
    scrolled = undefined;
    if (!ghost) return;
    const found = containerAt(options.containers(), last.x, last.y, scrollerOf);
    const container = found && scrollerOf(found);
    if (!container) return;
    const r = container.getBoundingClientRect();
    const by = last.y < r.top + SCROLL_EDGE ? -1 : last.y > r.bottom - SCROLL_EDGE ? 1 : 0;
    if (!by) return;
    const edge = by < 0 ? r.top + SCROLL_EDGE - last.y : last.y - (r.bottom - SCROLL_EDGE);
    // (Ended at its end alone: a frame whose scroll the browser took back, its scroll anchoring as the element was placed
    // above what shows, scrolled none, and the list stopped short of its top under load)
    const end = by < 0 ? 0 : container.scrollHeight - container.clientHeight;
    if (by < 0 ? container.scrollTop <= end : container.scrollTop >= end - 1) return;
    container.scrollTop += by * Math.ceil((SCROLL_SPEED * took * Math.min(edge, SCROLL_EDGE)) / SCROLL_EDGE);
    place(last.x, last.y);
    scrolled = time ?? win.performance.now();
    scrolling = win.requestAnimationFrame(scroll);
  };

  /** The element moved in the document to the gap nearest the point, the others sliding there from where they were */
  const place = (x: number, y: number) => {
    const containers = options.containers();
    const container = containerAt(containers, x, y, scrollerOf);
    if (!container) return;
    const others = options.items(container).filter((item) => item !== element);
    const index = options.flow === "inline" ? inlineIndex(others, x, y) : blockIndex(others, y);
    const next = others[index];
    if (element.parentElement === container && (next ? element.nextElementSibling === next : !nextItem(element, others))) return;
    const before = new Map(containers.flatMap((c) => options.items(c)).filter((item) => item !== element).map((item) => [item, item.getBoundingClientRect()] as const));
    if (next) container.insertBefore(element, next);
    else if (others.length) others[others.length - 1]!.after(element);
    else container.prepend(element);
    for (const [item, was] of before) {
      const now = item.getBoundingClientRect();
      const dx = was.left - now.left;
      const dy = was.top - now.top;
      if (!dx && !dy) continue;
      item.style.transition = "none";
      item.style.transform = `translate(${dx}px, ${dy}px)`;
      win.requestAnimationFrame(() => {
        item.style.transition = `transform ${SLIDE_MS}ms ease`;
        item.style.transform = "";
        // Its slide over, nothing of it left on the element
        win.setTimeout(() => {
          if (!item.style.transform) item.style.transition = "";
        }, SLIDE_MS);
      });
    }
  };

  // Its listeners gone
  const leave = () => {
    win.clearTimeout(holding);
    win.removeEventListener("pointermove", move, true);
    win.removeEventListener("pointerup", up, true);
    win.removeEventListener("pointercancel", cancel, true);
    win.removeEventListener("keydown", key, true);
    win.removeEventListener("touchmove", keep, true);
    win.removeEventListener("contextmenu", noMenu, true);
    win.cancelAnimationFrame(scrolling);
  };
  // A finger's press never taken (its scroll before it was held, or the browser's cancel for it): its listeners gone, the
  // caller told only that (`notTaken`)
  const notTaken = () => {
    leave();
    options.notTaken?.();
  };
  // A drag is no click: the one the browser sends as the pointer goes up (to what holds both the press and where it was let
  // go: a table's cell, which a click edits) taken before anyone has it; none sent, the catch gone with this turn
  const noClick = () => {
    const swallow = (c: MouseEvent) => {
      c.preventDefault();
      c.stopPropagation();
      win.removeEventListener("click", swallow, true);
    };
    win.addEventListener("click", swallow, true);
    win.setTimeout(() => win.removeEventListener("click", swallow, true), 0);
  };
  // `held`: ended while the pointer is still down (Esc): the click its going up sends taken too
  const finish = (dropped: boolean, held = false) => {
    leave();
    const moved = !!ghost;
    ghost?.remove();
    element.classList.remove(`${base}-placeholder`);
    if (moved && held) {
      const upped = (u: PointerEvent) => {
        if (u.pointerId !== e.pointerId) return;
        win.removeEventListener("pointerup", upped, true);
        noClick();
      };
      win.addEventListener("pointerup", upped, true);
    }
    if (!dropped || !moved) {
      options.done(undefined);
      if (dropped) options.clicked?.();
      return;
    }
    noClick();
    const containers = options.containers();
    const container = containers.findIndex((c) => c.contains(element));
    const index = container < 0 ? -1 : options.items(containers[container]!).indexOf(element);
    options.done(container < 0 || index < 0 ? undefined : { container, index });
  };
  const up = (u: PointerEvent) => {
    if (u.pointerId === e.pointerId) finish(true);
  };
  const cancel = (c: PointerEvent) => {
    if (c.pointerId !== e.pointerId) return;
    // (The browser took a finger's move not held yet for a scroll: nothing to tell)
    if (waiting && !ghost) notTaken();
    else finish(false);
  };
  // Esc cancels the drag, not the dialog
  const key = (k: KeyboardEvent) => {
    if (k.key !== "Escape" || !ghost) return;
    k.preventDefault();
    k.stopPropagation();
    finish(false, true);
  };
  win.addEventListener("pointermove", move, true);
  win.addEventListener("pointerup", up, true);
  win.addEventListener("pointercancel", cancel, true);
  win.addEventListener("keydown", key, true);
  if (waiting) {
    win.addEventListener("touchmove", keep, { capture: true, passive: false });
    win.addEventListener("contextmenu", noMenu, true);
    holding = win.setTimeout(() => {
      // (Drawn anew meanwhile: nothing to take)
      if (!element.isConnected) return notTaken();
      lift(last.x, last.y);
      place(last.x, last.y);
    }, HOLD_MS);
  }
}

/** The item after the element among the others, if any (whether it is already last) */
function nextItem(element: HTMLElement, others: readonly HTMLElement[]): HTMLElement | undefined {
  for (let next = element.nextElementSibling; next; next = next.nextElementSibling) if (others.includes(next as HTMLElement)) return next as HTMLElement;
  return undefined;
}

/** How a container's scrolling box is found: one per drag, a container's boxes that may scroll found once */
type Scrollers = (container: HTMLElement) => HTMLElement | undefined;

/**
 * The box that scrolls a container up and down: the container itself, else the nearest around it that does; none where
 * none does. Which boxes around a container may scroll (their overflow) is read once per drag, as the pointer moves
 * dozens of times a second; whether one scrolls now (its content taller than it: a list an item was dragged into) each time.
 */
function scrollers(): Scrollers {
  const mayScroll = new WeakMap<HTMLElement, readonly HTMLElement[]>();
  return (container) => {
    let boxes = mayScroll.get(container);
    if (!boxes) {
      const found: HTMLElement[] = [];
      for (let one: HTMLElement | null = container; one; one = one.parentElement) {
        const overflow = one.ownerDocument.defaultView?.getComputedStyle(one).overflowY;
        if (overflow === "auto" || overflow === "scroll") found.push(one);
      }
      mayScroll.set(container, (boxes = found));
    }
    return boxes.find((one) => one.scrollHeight > one.clientHeight);
  };
}

/** A container's part in view: its box cut to the box that scrolls it (a list longer than its box: the part the box shows) */
function shownRect(container: HTMLElement, scrollerOf: Scrollers): { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number } {
  const r = container.getBoundingClientRect();
  const scroller = scrollerOf(container);
  if (!scroller || scroller === container) return r;
  const s = scroller.getBoundingClientRect();
  return { left: Math.max(r.left, s.left), right: Math.min(r.right, s.right), top: Math.max(r.top, s.top), bottom: Math.min(r.bottom, s.bottom) };
}

/** The container the point is in, else the one nearest it up or down */
function containerAt(containers: readonly HTMLElement[], x: number, y: number, scrollerOf: Scrollers): HTMLElement | undefined {
  let nearest: HTMLElement | undefined;
  let distance = Infinity;
  for (const container of containers) {
    const r = shownRect(container, scrollerOf);
    if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return container;
    const d = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
    if (d < distance) {
      distance = d;
      nearest = container;
    }
  }
  return nearest;
}

/** Where a point falls among items in lines that wrap: after every item on a line above, and those on its line left of it (by their middle) */
function inlineIndex(items: readonly HTMLElement[], x: number, y: number): number {
  let index = 0;
  for (const item of items) {
    const r = item.getBoundingClientRect();
    if (r.bottom <= y || (r.top <= y && x > r.left + r.width / 2)) index++;
  }
  return index;
}

/** Where a point falls among items one under another: after those whose middle is above it */
function blockIndex(items: readonly HTMLElement[], y: number): number {
  return items.filter((item) => {
    const r = item.getBoundingClientRect();
    return r.top + r.height / 2 < y;
  }).length;
}
