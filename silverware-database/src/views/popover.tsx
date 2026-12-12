// A picker opened under its button, in a box the caller names (the peek's top,
// a property's details): one at a time, closed by Esc (the place around it
// staying open), a press beside it, or what is picked, its button focused
// again; and the icons' choice drawn in one (Silverware Icons' picker, its
// icons and emoji; a title, Remove), as an item's icon and a property's are picked.
//
// Preact's (`Popover`, `IconChoice`): drawn by what holds them (the peek's top, the Properties dialog's body), their
// state, open or not, its own.
import type { ComponentChildren } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import type { Icons } from "../../../shared/icons.tsx";
import { useFloatPanel } from "./float.ts";

export type PopoverProps = {
  /** Its button: what it is placed under, and what a press of is not beside it (the button's own press toggles it) */
  readonly button: () => HTMLElement | null;
  readonly label: string;
  /** Closed by Esc (`refocus`: its button focused again) or a press beside it */
  readonly close: (refocus: boolean) => void;
  readonly children: ComponentChildren;
};

/**
 * A picker's box, drawn by what holds it while it is open, as the last child of its holder: floated under its button once
 * what it shows is drawn (its children's layout effects run first)
 */
export function Popover({ button, label, close, children }: PopoverProps) {
  const box = useRef<HTMLDivElement>(null);
  const closing = useRef(close);
  closing.current = close;
  // (Its button as the latest drawing finds it: a drawing anew of what holds it gives another way to find it)
  const buttonOf = useRef(button);
  buttonOf.current = button;
  // Floated under its button (Silverware Core's floating): over what holds it whole, never cut by its scroller nor under
  // what lies beside it (a dialog's foot), followed as it scrolls
  const anchor = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    anchor.current = buttonOf.current();
  }, []);
  useFloatPanel(box, anchor, "under");
  useLayoutEffect(() => {
    const at = box.current;
    if (!at) return;
    const doc = at.ownerDocument;
    const beside = (event: PointerEvent) => {
      if (event.target instanceof Node && !at.contains(event.target) && !buttonOf.current()?.contains(event.target)) closing.current(false);
    };
    doc.addEventListener("pointerdown", beside, true);
    return () => doc.removeEventListener("pointerdown", beside, true);
  }, []);
  return (
    <div
      ref={box}
      class="swd-pop" data-testid="swd-pop"
      role="dialog"
      aria-label={label}
      onKeyDown={(event) => {
        // Esc closes the picker alone (the panel or dialog around it never told)
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        closing.current(true);
      }}
    >
      {children}
    </div>
  );
}

/** The icons' choice in a picker: its title, Remove where there is one to take off (`remove`), Silverware Icons' picker (its stand-in saying it is needed) in a box Preact gives no children */
export function IconChoice({ icons, title, pick, remove }: { readonly icons: Icons; readonly title: string; readonly pick: (icon: string) => void; readonly remove?: (() => void) | undefined }) {
  const at = useRef<HTMLDivElement>(null);
  const picked = useRef(pick);
  picked.current = pick;
  useLayoutEffect(() => (at.current ? icons.pick(at.current, { picked: (icon) => picked.current(icon) }) : undefined), []);
  return (
    <>
      <div class="swd-pop-head" data-testid="swd-pop-head">
        <span class="swd-pop-title" data-testid="swd-pop-title">{title}</span>
        {remove ? (
          <button
            type="button"
            class="swd-pop-remove"
            onClick={(event) => {
              event.preventDefault();
              remove();
            }}
          >
            Remove
          </button>
        ) : null}
      </div>
      <div ref={at} class="swd-pop-icons" />
    </>
  );
}
