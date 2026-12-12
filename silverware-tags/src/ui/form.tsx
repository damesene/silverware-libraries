// The parts the modules' dialogs are made of: a field with its label, a check
// box, one of several, a line saying what will happen or what is wrong. Drawn
// by Preact, each as its owner's state says.
import type { ComponentChildren } from "preact";
import { useRef } from "preact/hooks";

/** A field with its label above it */
export function Labelled({ label, hint, children }: { readonly label: string; readonly hint?: string; readonly children?: ComponentChildren }) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the field it labels is its children, one field
    <label class="swg-form-row">
      <span class="swg-form-label">{label}</span>
      {children}
      {hint ? <span class="swg-form-hint">{hint}</span> : null}
    </label>
  );
}

/** A check box with its label after it, ticked as `checked` says (drawn again with what a change made of it) */
export function Checkbox({ label, checked, changed, title }: { readonly label: string; readonly checked: boolean; readonly changed?: (on: boolean) => void; readonly title?: string }) {
  return (
    <label class="swg-check" title={title}>
      <input type="checkbox" checked={checked} onChange={(e) => changed?.(e.currentTarget.checked)} />
      <span>{label}</span>
    </label>
  );
}

/** One of several with its label before it: a list, or (`buttons`) radio buttons */
export function Choice({ label, choices, chosen, changed, buttons = false }: { readonly label: string; readonly choices: readonly string[]; readonly chosen: number; readonly changed: (index: number) => void; readonly buttons?: boolean }) {
  // The radio buttons' group, its own name for as long as it is drawn
  const group = useRef(`swg-choice-${Math.random().toString(36).slice(2)}`);
  const name = <span class="swg-form-label">{label}</span>;
  if (!buttons)
    return (
      <label class="swg-choice">
        {name}
        <select class="swg-field swg-select" data-testid="swg-select" aria-label={label} value={String(chosen)} onChange={(e) => changed(Number(e.currentTarget.value))}>
          {choices.map((text, i) => (
            <option key={i} value={String(i)}>
              {text}
            </option>
          ))}
        </select>
      </label>
    );
  return (
    <div class="swg-choice" role="radiogroup" aria-label={label}>
      {name}
      <div class="swg-choice-buttons">
        {choices.map((text, i) => (
          <label key={i} class="swg-check">
            <input type="radio" name={group.current} value={String(i)} checked={i === chosen} onChange={(e) => e.currentTarget.checked && changed(i)} />
            <span>{text}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

/** A line under a form: what will happen, or (`error`) what is wrong */
export function Note({ text, error = false }: { readonly text: string; readonly error?: boolean }) {
  return (
    <p class={error ? "swg-note swg-error" : "swg-note"} data-testid="swg-note" aria-live="polite">
      {text}
    </p>
  );
}
