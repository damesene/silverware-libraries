// The gestures module: a kind of favourite, the gesture button
// (`{ type = "gesture", tap = <an action's id>, up = <another's>, down = <another's>, show }`,
// `up` and `down` each optional): several actions in one. A click (a tap) runs
// `tap`; dragged up, its content rolls up as a reel under the pointer, `up`'s
// coming from below, and let go past half of it (or flicked) runs `up`; dragged
// down the same for `down`, its face coming from above; dragged back, nothing
// runs. `up`'s icon, small in its top right corner (`down`'s the bottom right), says what a
// swipe runs, on where that action is on (a swipe turns it off); the button is
// tinted while letting go would run one. The faces share one cell, so the
// button is as wide as the widest and never changes as it rolls. Mouse, pen and
// touch alike (pointer events); a sideways move is not the gesture's: the
// toolbar docked at the bottom scrolls (touch-action: pan-x leaves it to the
// browser, which cancels the press). Drawn by Preact in the bar's tree, its roll the button's own state.
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { Action, ToolbarModule } from "../core/action.ts";
import { fixedOf, type ItemHost, type ItemKind, type ShownItem } from "../core/items.ts";
import { ICONS } from "../icons.ts";

// How far a press moves before it is a drag (px)
const SLOP = 5;
// Let go past this share of the button's height: the swipe's action runs
const ARM_AT = 0.5;
// Flicked this fast (px/ms) at its end, past FLICK_AT: it runs too
const FLICK_SPEED = 0.5;
const FLICK_AT = 0.2;
// A move this long before the release still counts for a flick (ms)
const FLICK_MS = 80;
// The reel settling once let go (ms): the CSS's transition, kept in step
const SETTLE_MS = 180;
// The swipe's face kept a moment after its action ran, then rolled back
const HOLD_MS = 260;

// Up 1, down -1: the sign of the reel's roll
type Way = 1 | -1;

type Run = { readonly at: number; readonly from: number; readonly way: Way };

// Gesture buttons whose swipe ran a moment ago, by their favourite (the same object while the settings are): a button
// drawn anew after the action (the toolbar hidden and shown again) goes on from where the one before was
const fired = new WeakMap<object, Run>();

export function gesturesModule(): ToolbarModule {
  return { actions: () => [], itemKinds: () => [GESTURE] };
}

const GESTURE: ItemKind = {
  type: "gesture",
  label: "Gesture button",
  description: "Several actions in one",
  icon: ICONS.gesture,
  slots: [
    { key: "tap", label: "Click" },
    { key: "up", label: "Swipe up", optional: true },
    { key: "down", label: "Swipe down", optional: true },
  ],
  render: (shown, host) => <GestureButton shown={shown} host={host} />,
};

type State = { readonly active: boolean; readonly enabled: boolean };

// How the reel is rolled: `share` 0 the tap's face, 1 up's, -1 down's (none yet: never rolled); `rolling` following
// the pointer (no transition), `armed` letting go would run a swipe
type Roll = { readonly share?: number; readonly rolling: boolean; readonly armed: boolean };

function GestureButton({ shown, host }: { readonly shown: ShownItem; readonly host: ItemHost }) {
  const tap = shown.actions.tap!;
  const { up, down } = shown.actions;
  const tapState = host.state(tap);
  const swipes = new Map<Way, { readonly action: Action; readonly state: State }>();
  if (up) swipes.set(1, { action: up, state: host.state(up) });
  if (down) swipes.set(-1, { action: down, state: host.state(down) });
  const button = useRef<HTMLButtonElement>(null);
  const reel = useRef<HTMLSpanElement>(null);
  const [roll, setRoll] = useState<Roll>({ rolling: false, armed: false });
  // What the handlers read and change (the state as last set, not as last drawn), the press going on, its timers
  const now = useRef(roll);
  const press = useRef<Press | undefined>(undefined);
  // A drag ended: the click the browser may send after it is no click
  const dragged = useRef(false);
  const timers = useRef({ timeout: 0, frame: 0 });
  const set = (next: Partial<Roll>) => {
    now.current = { ...now.current, ...next };
    setRoll(now.current);
  };
  const win = () => button.current?.ownerDocument.defaultView ?? undefined;
  const follow = () => {
    win()?.clearTimeout(timers.current.timeout);
    set({ rolling: true });
  };
  const to = (share: number, armed: boolean) => set({ share, armed });
  const settle = (share: number) => set({ rolling: false, armed: share !== 0, share });
  /** A swipe ran: rolled on to its face, kept a moment, rolled back (from where it was let go, the time it ran) */
  const afterRun = (run: Run) => {
    const w = win();
    if (!w) return;
    follow();
    to(run.from, true);
    // Laid out where it was (drawn so before the next frame) before the transition takes it on
    w.cancelAnimationFrame(timers.current.frame);
    timers.current.frame = w.requestAnimationFrame(() => {
      void button.current?.offsetWidth;
      settle(run.way);
      const back = Math.max(0, run.at + SETTLE_MS + HOLD_MS - performance.now());
      timers.current.timeout = w.setTimeout(() => settle(0), back);
    });
  };
  // A swipe ran a moment ago (a button drawn anew after it): on from where the button before was
  useLayoutEffect(() => {
    const last = fired.get(shown.item);
    if (last && swipes.has(last.way) && performance.now() - last.at < SETTLE_MS + HOLD_MS) afterRun(last);
  }, []);
  useEffect(
    () => () => {
      const w = win();
      w?.clearTimeout(timers.current.timeout);
      w?.cancelAnimationFrame(timers.current.frame);
    },
    [],
  );

  const ways = [up ? `swipe up: ${up.label}` : "", down ? `swipe down: ${down.label}` : ""].filter(Boolean);
  const label = ways.length ? `${tap.label} (${ways.join(", ")})` : tap.label;
  const fixed = fixedOf(shown.width);
  const classes = ["swb-button", "swb-gesture", shown.labeled ? "swb-labeled" : "", up ? "swb-has-up" : "", down ? "swb-has-down" : "", roll.rolling ? "swb-rolling" : "", roll.armed ? "swb-armed" : "", fixed.class].filter(Boolean).join(" ");
  const style = { ...fixed.style, ...(roll.share === undefined ? {} : { "--swb-roll": String(roll.share), "--swb-rolled": String(Math.abs(roll.share)) }) };
  const face = (action: Action, which: string, state: State) => host.content(action, shown.labeled, `swb-gesture-face ${which}${state.enabled ? "" : " swb-off"}${state.active ? " swb-on" : ""}`, which);
  // What a swipe runs, small in the top right corner (up) or the bottom right (down), on where it is on for the selection (a swipe turns it off)
  const hint = (action: Action, which: string, state: State) => <span class={`swb-gesture-hint ${which}${state.active ? " swb-on" : ""}`} data-testid={which} data-swb-on={state.active ? "" : undefined} aria-hidden="true" dangerouslySetInnerHTML={{ __html: action.icon }} />;
  const end = (e: PointerEvent, cancelled: boolean) => {
    const pressed = press.current;
    if (!pressed || e.pointerId !== pressed.id) return;
    const { dragging, share, speed, lastT } = pressed;
    press.current = undefined;
    if (!dragging) return;
    const way: Way = share < 0 ? -1 : 1;
    const swipe = swipes.get(way);
    const flicked = Math.abs(share) >= FLICK_AT && speed * way >= FLICK_SPEED && e.timeStamp - lastT < FLICK_MS;
    if (cancelled || !swipe?.state.enabled || (Math.abs(share) < ARM_AT && !flicked)) {
      settle(0);
      return;
    }
    const run: Run = { at: performance.now(), from: share, way };
    fired.set(shown.item, run);
    afterRun(run);
    host.activate(swipe.action, e.currentTarget as HTMLElement);
  };
  return (
    <button
      ref={button}
      type="button"
      class={classes}
      data-testid="swb-gesture"
      // (Armed: let go now, it runs what the swipe reached; its state, as tests read it)
      data-swb-armed={roll.armed ? "" : undefined}
      style={style}
      data-swb-gesture={tap.id}
      data-swb-up={up?.id}
      data-swb-down={down?.id}
      title={label}
      aria-label={label}
      aria-pressed={tapState.active ? "true" : "false"}
      // Not disabled: a swipe's action may still run
      aria-disabled={tapState.enabled ? undefined : "true"}
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary || !swipes.size) return;
        dragged.current = false;
        press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dragging: false, share: 0, lastY: e.clientY, lastT: e.timeStamp, speed: 0, height: reel.current?.getBoundingClientRect().height || e.currentTarget.offsetHeight || 30 };
      }}
      onPointerMove={(e) => {
        const pressed = press.current;
        if (!pressed || e.pointerId !== pressed.id) return;
        const dx = e.clientX - pressed.x;
        const dy = pressed.y - e.clientY;
        if (!pressed.dragging) {
          if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
          // Sideways: not the gesture (the docked toolbar scrolls)
          if (Math.abs(dx) > Math.abs(dy)) {
            press.current = undefined;
            return;
          }
          pressed.dragging = true;
          dragged.current = true;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // (Released already: the next move or the release ends it)
          }
          follow();
        }
        const dt = e.timeStamp - pressed.lastT;
        if (dt > 0) pressed.speed = 0.6 * ((pressed.lastY - e.clientY) / dt) + 0.4 * pressed.speed;
        pressed.lastY = e.clientY;
        pressed.lastT = e.timeStamp;
        // Only the ways it has a swipe for
        pressed.share = Math.max(swipes.has(-1) ? -1 : 0, Math.min(swipes.has(1) ? 1 : 0, dy / pressed.height));
        const way: Way = pressed.share < 0 ? -1 : 1;
        to(pressed.share, Math.abs(pressed.share) >= ARM_AT && !!swipes.get(way)?.state.enabled);
        e.preventDefault();
      }}
      onPointerUp={(e) => end(e, false)}
      onPointerCancel={(e) => end(e, true)}
      onClick={(e) => {
        e.preventDefault();
        if (dragged.current) {
          dragged.current = false;
          return;
        }
        if (tapState.enabled) host.activate(tap, e.currentTarget);
      }}
    >
      <span ref={reel} class="swb-gesture-reel">
        {face(tap, "swb-gesture-tap", tapState)}
        {up ? face(up, "swb-gesture-up", swipes.get(1)!.state) : null}
        {down ? face(down, "swb-gesture-down", swipes.get(-1)!.state) : null}
      </span>
      {up ? hint(up, "swb-hint-up", swipes.get(1)!.state) : null}
      {down ? hint(down, "swb-hint-down", swipes.get(-1)!.state) : null}
    </button>
  );
}

type Press = {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  dragging: boolean;
  // How far it is rolled: 0 tap's face, 1 up's, -1 down's
  share: number;
  lastY: number;
  lastT: number;
  // Upward (px/ms; down negative), smoothed
  speed: number;
  readonly height: number;
};
