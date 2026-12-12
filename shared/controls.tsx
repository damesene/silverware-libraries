// A settings dialog's controls, for any of the plugins, by a class base
// (`swt-settings`, the toolbar's `swb-settings`): a setting's row
// (`${base}-row`: its name and hint, `${base}-label` / `-name` / `-hint`, left;
// its control right) and a switch (`${base}-switch`: a checkbox drawn as one,
// `${base}-knob`). And joined buttons, one pressed (`Segments`), by the
// plugin's own base (`swl`): `${base}-segments`, `${base}-segment`, the look of
// a menu's segmented entry (shared/segments.css, the same classes). Drawn by
// Preact (`SettingRow`, `Switch`, `Segments`, in a plugin's tree).
import type { ComponentChildren } from "preact";
import { arrowStep } from "./keys.ts";
import { useRef } from "preact/hooks";
import { uniqueId } from "./ids.ts";

type LabelProps = { readonly base: string; readonly name: string; readonly hint?: string | undefined };

/** A setting's name, and under it what it does where it says more than its name */
export function SettingLabel({ base, name, hint, nameId }: LabelProps & { readonly nameId?: string }) {
  return (
    <span class={`${base}-label`}>
      <span id={nameId} class={`${base}-name`} data-testid={`${base}-name`}>
        {name}
      </span>
      {hint ? (
        <span class={`${base}-hint`} data-testid={`${base}-hint`}>
          {hint}
        </span>
      ) : null}
    </span>
  );
}

/**
 * A setting's row: its name (and hint) left, its control (the children) right; a label, so a click on the name works the
 * control. `attrs`: the row's own attributes beyond its kind (a `data-*` naming the setting); `class`: a class beside its own;
 * `group`: its children no one field (a button, a list of controls), the row no label (a press on its name would press
 * their first)
 */
export function SettingRow({ base, name, hint, attrs, class: className, group, children }: LabelProps & { readonly attrs?: Readonly<Record<`data-${string}`, string>>; readonly class?: string | undefined; readonly group?: boolean; readonly children?: ComponentChildren }) {
  const classes = className ? `${base}-row ${className}` : `${base}-row`;
  // (A group's name its name shown, by an id: no label to name it)
  const nameId = useRef<string>(undefined);
  if (group) {
    nameId.current ??= uniqueId(`${base}-row-name`);
    return (
      <div {...attrs} class={classes} data-testid={`${base}-row`} role="group" aria-labelledby={nameId.current}>
        <SettingLabel base={base} name={name} hint={hint} nameId={nameId.current} />
        {children}
      </div>
    );
  }
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the control it labels is its children, one field
    <label {...attrs} class={classes} data-testid={`${base}-row`}>
      <SettingLabel base={base} name={name} hint={hint} />
      {children}
    </label>
  );
}

type SwitchProps = {
  readonly base: string;
  readonly on: boolean;
  readonly changed: (on: boolean) => void;
  /** The box's own attributes beyond its kind (a `data-*` naming what it switches), and the switch's */
  readonly box?: Readonly<Record<`data-${string}` | `aria-${string}`, string>>;
  readonly span?: Readonly<{ [key: `data-${string}`]: string; "aria-label"?: string | undefined; title?: string | undefined }>;
  /** A class of the switch's beside its own (a chart's item's control) */
  readonly class?: string | undefined;
  /** Not to be switched now (a dialog saving) */
  readonly disabled?: boolean;
};

/** A switch: a checkbox drawn as one, ticked as `on` says (drawn again with what a change made of it) */
export function Switch({ base, on, changed, box, span, class: className, disabled }: SwitchProps) {
  return (
    <span {...span} class={className ? `${base}-switch ${className}` : `${base}-switch`} data-testid={`${base}-switch`}>
      {/* biome-ignore lint/a11y/useAriaPropsForRole: a native checkbox says its state by `checked`; ARIA in HTML forbids aria-checked on one */}
      <input {...box} type="checkbox" role="switch" checked={on} disabled={disabled} onChange={(event) => changed(event.currentTarget.checked)} />
      <span class={`${base}-knob`} data-testid={`${base}-knob`} />
    </span>
  );
}

/** A choice of a segmented control: its value, what it shows (text or an icon's markup) and says */
export type Segment<T extends string> = { readonly value: T; readonly label: string; readonly html?: string; readonly title?: string };

type SegmentsProps<T extends string> = {
  readonly base: string;
  readonly name: string;
  readonly segments: readonly Segment<T>[];
  /** The one pressed; another pressed is told (`changed`), drawn pressed once it is given here */
  readonly value: T;
  readonly changed: (value: T) => void;
  /** Not to be pressed now (a setting that cannot be saved here) */
  readonly disabled?: boolean;
};

/**
 * Joined buttons side by side, one pressed: a radio group (`role="radiogroup"`, each button `role="radio"` with
 * `aria-checked`), the arrow keys moving the choice and the focus with it. Not in a SettingRow's label: a click on the
 * name would press its first button
 */
export function Segments<T extends string>({ base, name, segments, value, changed, disabled }: SegmentsProps<T>) {
  const pick = (to: T) => {
    if (to !== value) changed(to);
  };
  return (
    <span class={`${base}-segments`} role="radiogroup" aria-label={name}>
      {segments.map((segment, i) => (
        <button
          key={segment.value}
          class={`${base}-segment`}
          type="button"
          role="radio"
          data-value={segment.value}
          aria-label={segment.title ?? segment.label}
          title={segment.title}
          aria-checked={segment.value === value}
          tabIndex={segment.value === value ? 0 : -1}
          disabled={disabled}
          dangerouslySetInnerHTML={segment.html ? { __html: segment.html } : undefined}
          onClick={(event) => {
            event.preventDefault();
            pick(segment.value);
          }}
          onKeyDown={(event) => {
            const step = arrowStep(event.key);
            if (!step) return;
            event.preventDefault();
            const at = (i + step + segments.length) % segments.length;
            // (Its button there already: the focus moves at once, its pressing drawn as the value comes back)
            (event.currentTarget.parentElement?.children[at] as HTMLElement | undefined)?.focus();
            pick(segments[at]!.value);
          }}
        >
          {segment.html ? undefined : segment.label}
        </button>
      ))}
    </span>
  );
}
