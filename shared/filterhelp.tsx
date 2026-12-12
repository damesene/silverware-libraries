// A filter field's help drawn (shared/filterhelp.ts says what it holds): its hints, each a button rewriting the
// field's text, and the values to tick into `=a|b`, each with how many have it. Drawn by Silverware Table's filter
// bubble (in its body) and Silverware Database's filter panel (under the field with the focus), the classes under the
// plugin's base (shared/filterhelp.css). What a press makes is handed to `apply`, as if typed into the field.
import { type FilterHint, type FilterValue, ticked, tickedOf } from "./filterhelp.ts";
import { normalizeForFilter } from "./filter.ts";

export type FilterHelpProps = {
  /** The plugin's base of the classes (`swt`, `swd`) */
  readonly base: string;
  /** The field's text now */
  readonly text: string;
  readonly hints: readonly FilterHint[];
  /** The values to tick (none: no list) */
  readonly values: readonly FilterValue[];
  /** The field's text a press makes: a hint's, or a value ticked or unticked */
  readonly apply: (text: string, by: "hint" | "tick") => void;
  /** Its presses take no focus (the field keeps it: where the field's blur writes) */
  readonly holdFocus?: boolean;
};

export function FilterHelp({ base, text, hints, values, apply, holdFocus }: FilterHelpProps) {
  const ticks = tickedOf(text);
  // (A press's focus kept where it is: the field's)
  const onMouseDown = holdFocus ? (event: MouseEvent) => event.preventDefault() : undefined;
  return (
    <>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: a press on its buttons keeps the field's focus, nothing of its own */}
      <div class={`${base}-filter-hints`} data-testid={`${base}-filter-hints`} onMouseDown={onMouseDown}>
        {hints.map((hint) => (
          <button
            key={hint.code}
            type="button"
            class={`${base}-filter-hint`}
            data-testid={`${base}-filter-hint`}
            tabIndex={-1}
            onClick={(event) => {
              event.preventDefault();
              apply(hint.apply(text.trim()), "hint");
            }}
          >
            <code>{hint.code}</code>
            {` ${hint.text}`}
          </button>
        ))}
      </div>
      {values.length ? (
        // biome-ignore lint/a11y/noStaticElementInteractions: a press on its values keeps the field's focus, nothing of its own
        <div class={holdFocus ? `${base}-filter-values ${base}-filter-values-held` : `${base}-filter-values`} data-testid={`${base}-filter-values`} onMouseDown={onMouseDown}>
          {values.map((one) => (
            // biome-ignore lint/a11y/useKeyWithClickEvents: a value ticked by a press beside the field, whose text the keys type the same filter in
            <label
              key={normalizeForFilter(one.value)}
              class={`${base}-filter-value`}
              data-testid={`${base}-filter-value`}
              onClick={
                holdFocus
                  ? (event) => {
                      // (Its box turned here, not by the label: the label would focus the box first, which takes the
                      // field's focus, on a phone the box left unturned)
                      event.preventDefault();
                      apply(ticked(text, values, one.value, !ticks.has(normalizeForFilter(one.value))), "tick");
                    }
                  : undefined
              }
            >
              <input type="checkbox" tabIndex={-1} checked={ticks.has(normalizeForFilter(one.value))} onChange={holdFocus ? undefined : (event) => apply(ticked(text, values, one.value, event.currentTarget.checked), "tick")} />
              <span class={`${base}-filter-value-label`} data-testid={`${base}-filter-value-label`}>{one.label || "(empty)"}</span>
              <span class={`${base}-filter-value-count`} data-testid={`${base}-filter-value-count`}>{String(one.count)}</span>
            </label>
          ))}
        </div>
      ) : null}
    </>
  );
}
