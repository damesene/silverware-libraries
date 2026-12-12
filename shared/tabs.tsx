// Tabs over panels, for any of the plugins: a bar of buttons (`${base}-tabs`,
// each `${base}-tab` with `aria-selected` and `data-<prefix>-tab`) and the
// panels (`${base}-panel`, `data-<prefix>-panel`), all hidden but the one
// picked, the first at the start. Drawn by Preact (`TabButtons` in the bar's box the caller gives, `TabPanel`):
// the tab picked is the caller's state, a click telling it (`select`); the caller puts the bar and the panels where it
// wants them (a dialog's bar and body).
import type { ComponentChildren } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";

/** A tab as its button shows it */
export type TabTitle = { readonly id: string; readonly title: string };

type TabsProps = {
  readonly base: string;
  readonly prefix: string;
  readonly tabs: readonly TabTitle[];
  /** The tab picked */
  readonly selected: string;
  /** A tab's button pressed: the caller picks it */
  readonly select: (id: string) => void;
};

/**
 * The bar's buttons, for a bar whose box is given (`${base}-tabs`, `role="tablist"`: a dialog's, drawn once by Silverware
 * Core); the one picked scrolled wholly into the bar as it is picked, pressed or picked by the caller (the bar scrolled
 * sideways where it is wider than its box)
 */
export function TabButtons({ base, prefix, tabs, selected, select }: TabsProps) {
  const buttons = useRef<HTMLElement[]>([]);
  const shown = useRef(selected);
  useLayoutEffect(() => {
    if (shown.current === selected) return;
    shown.current = selected;
    buttons.current[tabs.findIndex((tab) => tab.id === selected)]?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [selected]);
  return (
    <>
      {tabs.map((tab, i) => (
        <button
          key={tab.id}
          ref={(button) => void (button ? (buttons.current[i] = button) : undefined)}
          class={`${base}-tab`}
          type="button"
          role="tab"
          {...{ [`data-${prefix}-tab`]: tab.id }}
          aria-selected={tab.id === selected}
          onClick={(event) => {
            select(tab.id);
            event.currentTarget.scrollIntoView?.({ block: "nearest", inline: "nearest" });
          }}
        >
          {tab.title}
        </button>
      ))}
    </>
  );
}

/**
 * A tab's panel, hidden but where its tab is the one picked; `attrs`, data attributes of its own beside its marks (its
 * `data-<prefix>-panel` set after them, so never replaced). Silverware Assets' Files and Appearance panels keep the
 * `data-swa-tab` they had before Preact, a name their buttons take too with another value: nothing reads it on a panel,
 * kept so their DOM is as it was (the rendering baselines)
 */
export function TabPanel({ base, prefix, id, selected, class: className, attrs, children }: { readonly base: string; readonly prefix: string; readonly id: string; readonly selected: string; readonly class?: string; readonly attrs?: Readonly<Record<`data-${string}`, string>>; readonly children?: ComponentChildren }) {
  return (
    <div class={className ? `${className} ${base}-panel` : `${base}-panel`} role="tabpanel" {...attrs} {...{ [`data-${prefix}-panel`]: id }} hidden={id !== selected}>
      {children}
    </div>
  );
}
