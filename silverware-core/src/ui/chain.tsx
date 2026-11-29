// The chain Preact runs through, proven before anything is built on it (docs/silverware-core-work.md, step 2): a
// component of the core's, in JSX, with a hook and a signal, rendered by the core's Preact. Exported by no public
// module (not in the bundle); gone when the core's first overlay (step 6) carries the proof.
import { type Signal, useSignal } from "@preact/signals";
import { useLayoutEffect, useRef } from "preact/hooks";

/** A count kept by a signal of its own, raised by its button; `outside` drawn beside it as it changes, `onDrawn` told the button once drawn */
export function Chain({ outside, onDrawn }: { readonly outside: Signal<string>; readonly onDrawn?: (button: HTMLButtonElement) => void }) {
  const count = useSignal(0);
  const button = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (button.current) onDrawn?.(button.current);
  }, []);
  return (
    <p class="swk-chain">
      <button ref={button} type="button" onClick={() => count.value++}>
        {count}
      </button>
      <span>{outside}</span>
    </p>
  );
}
