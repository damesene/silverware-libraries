// The window's scrolls, its resizes and the part of it seen, told to every plugin by one listener of each per window
// (docs/silverware-core.md, *Services* D): what a plugin lays over the page follows them through the core's `page`
// (`onScroll`, `onResize`, `onSeenChange`), none of them listening to the window itself. Each source's listener is
// added as its first follower comes and taken off after its last goes; its followers are told in the order they came,
// synchronously in the event, as their own listeners were. One follower's error is the page's as an uncaught one
// would be (`reportError`), the others told all the same.
// Host-free: the window's own events, the visual viewport's and the VirtualKeyboard API's (Chromium), which every
// host's page has.

/** What changed of the part of the window seen */
export type SeenChange =
  /** The visual viewport resized: an on-screen keyboard came or went, a pinch zoomed */
  | "resized"
  /** The visual viewport moved over the page: a pinch panned, WebKit's keyboard pushed it */
  | "moved"
  /** The virtual keyboard's rectangle changed, where it lies over the page (the window and the visual viewport kept) */
  | "keyboard";

/** A source of events (one target's events, or several targets' read as one) with its followers */
type Source<T> = { readonly followers: Set<(value: T) => void>; stop?: () => void };

/** Each window's sources, by name */
const sources = new WeakMap<Window, Map<string, Source<unknown>>>();

/** `value` told to each follower (those of the moment it came: one may go or come meanwhile) */
function tell<T>(win: Window, followers: ReadonlySet<(value: T) => void>, value: T): void {
  for (const follower of Array.from(followers)) {
    if (!followers.has(follower)) continue;
    try {
      follower(value);
    } catch (error) {
      const report = (win as Window & { reportError?: (error: unknown) => void }).reportError;
      if (report) report.call(win, error);
      else console.error(error);
    }
  }
}

/**
 * `follower` added to the window's source `name`, its events listened to by `start` (given what tells a value, giving
 * its end) from its first follower to its last; the follower's end given back
 */
function follow<T>(win: Window, name: string, start: (told: (value: T) => void) => () => void, follower: (value: T) => void): () => void {
  let byName = sources.get(win);
  if (!byName) sources.set(win, (byName = new Map()));
  let source = byName.get(name) as Source<T> | undefined;
  if (!source) {
    const followers = new Set<(value: T) => void>();
    source = { followers };
    byName.set(name, source as Source<unknown>);
  }
  const { followers } = source;
  // (The same function following twice is told twice, as two listeners of its own would have been)
  const own = (value: T) => follower(value);
  followers.add(own);
  if (!source.stop) source.stop = start((value) => tell(win, followers, value));
  let followed = true;
  return () => {
    if (!followed) return;
    followed = false;
    followers.delete(own);
    if (followers.size || !source.stop) return;
    source.stop();
    source.stop = undefined;
  };
}

const none = (): void => undefined;

type VirtualKeyboard = EventTarget;
const virtualKeyboardOf = (win: Window): VirtualKeyboard | undefined => (win.navigator as { virtualKeyboard?: VirtualKeyboard } | undefined)?.virtualKeyboard;

/**
 * Anything in the document's window scrolled (the page, a box of it, a box of a plugin's: in capture, as it scrolls),
 * its target told; the end given back
 */
export function onScroll(doc: Document, listener: (target: EventTarget | null) => void): () => void {
  const win = doc.defaultView;
  if (!win) return none;
  return follow<EventTarget | null>(
    win,
    "scroll",
    (told) => {
      const scrolled = (event: Event) => told(event.target);
      win.addEventListener("scroll", scrolled, { capture: true, passive: true });
      return () => win.removeEventListener("scroll", scrolled, { capture: true });
    },
    listener,
  );
}

/** The document's window resized (its layout's size: a window made wider, a phone turned); the end given back */
export function onResize(doc: Document, listener: () => void): () => void {
  const win = doc.defaultView;
  if (!win) return none;
  return follow<void>(
    win,
    "resize",
    (told) => {
      const resized = () => told();
      win.addEventListener("resize", resized);
      return () => win.removeEventListener("resize", resized);
    },
    listener,
  );
}

/**
 * The part of the document's window seen changed (the visual viewport resized or moved, the virtual keyboard's
 * rectangle), what changed told: a follower takes the changes it needs. The visual viewport and the virtual keyboard
 * are those of the moment the first follower comes (a test's stand-in set before the page loads); the end given back
 */
export function onSeenChange(doc: Document, listener: (change: SeenChange) => void): () => void {
  const win = doc.defaultView;
  if (!win) return none;
  return follow<SeenChange>(
    win,
    "seen",
    (told) => {
      const view = win.visualViewport;
      const keyboard = virtualKeyboardOf(win);
      const resized = () => told("resized");
      const moved = () => told("moved");
      const geometry = () => told("keyboard");
      view?.addEventListener("resize", resized);
      view?.addEventListener("scroll", moved);
      keyboard?.addEventListener("geometrychange", geometry);
      return () => {
        view?.removeEventListener("resize", resized);
        view?.removeEventListener("scroll", moved);
        keyboard?.removeEventListener("geometrychange", geometry);
      };
    },
    listener,
  );
}
