// A button of a plugin's own island (a dialog's, a panel's): of type button (no form to submit), a press running `run`
// with its default prevented; its text its children, or an icon's markup (`html`, named then by the `title` and
// `aria-label` the caller gives). One for every plugin (docs/silverware-preact.md, *State in an island*).
import type { ButtonHTMLAttributes, ComponentChildren, Ref, TargetedMouseEvent } from "preact";

export type ButtonProps = {
  readonly run: (event: TargetedMouseEvent<HTMLButtonElement>) => void;
  /** An icon's markup in place of children */
  readonly html?: string | undefined;
  readonly children?: ComponentChildren;
  /** Its element, as drawn (a component's `ref` is no element's) */
  readonly buttonRef?: Ref<HTMLButtonElement> | undefined;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "onClick">;

export function Button({ run, html, children, buttonRef, ...rest }: ButtonProps) {
  return (
    <button
      ref={buttonRef}
      type="button"
      {...rest}
      onClick={(event) => {
        event.preventDefault();
        run(event);
      }}
      {...(html === undefined ? {} : { dangerouslySetInnerHTML: { __html: html } })}
    >
      {html === undefined ? children : undefined}
    </button>
  );
}
