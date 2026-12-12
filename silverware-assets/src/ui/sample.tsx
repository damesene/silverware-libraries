// What the settings' samples are made of (the Appearance tab: a preview's label, a card, a link; docs/archive/silverware-assets-label.md):
// a property shown in a sample, drawn as the page draws it, its name and a × over it as it is pointed at, focused or
// chosen (a click, a tap: a finger has no pointing), nothing moving; a chip of a property not shown, in a row over the
// sample; the sample files whose values the samples show; a type's icon and a menu's marker as the page draws them
// (ui/card.ts). Each editor (ui/labeleditor.tsx; ui/cardeditor.tsx, a card's and a link's) puts them together and keeps
// what is shown. Drawn by Preact, in the settings window's tree.
import type { ComponentChildren, Ref } from "preact";
import { afterDrawn } from "../../../shared/afterdrawn.ts";
import { MENU_MARKER_SVG } from "./card.ts";
import { iconImage, iconMarkup } from "./definedicons.ts";

const BASE = "swa-sample";

/** A sample file of a type (a type not named here: a file's) */
const FILES: Readonly<Record<string, { readonly name: string; readonly alt: string; readonly size: string }>> = {
  image: { name: "lake.jpg", alt: "Sunset over the lake", size: "2.4 MB" },
  video: { name: "trip.mp4", alt: "Our trip", size: "48 MB" },
  audio: { name: "interview.mp3", alt: "Interview", size: "6.1 MB" },
  pdf: { name: "report.pdf", alt: "Quarterly report", size: "860 KB" },
  archive: { name: "project.zip", alt: "Project files", size: "12 MB" },
  file: { name: "minutes.odt", alt: "Meeting minutes", size: "48 KB" },
};

/** The sample file of a type: its name, alt text and size */
export const sampleFile = (type: string | undefined) => FILES[type ?? "file"] ?? FILES.file!;

/** An SVG's markup given the text's size where it gives none of its own (as ui/card.ts' iconElement sizes it) */
const sizedSvg = (svg: string) => svg.replace(/^(\s*<svg\b)([^>]*)>/, (whole, open: string, attrs: string) => (/\s(width|height)\s*=/.test(attrs) ? whole : `${open} width="1em" height="1em"${attrs}>`));

/** A type's icon as the page draws it (ui/card.ts' iconElement): SVG text, an icon of a set or a text inlined, else an image (`url:`, `data:`, `file:`: ui/definedicons.ts `iconImage`); `class` beside its own, a test id where given */
export function Icon({ icon, class: className, testId }: { readonly icon: string; readonly class?: string; readonly testId?: string }) {
  const classes = className ? `swa-icon ${className}` : "swa-icon";
  // (The type's own markup: its SVG, an icon of a set, an emoji, drawn as every plugin draws a definition's icon)
  const markup = iconMarkup(icon);
  if (markup !== undefined) return <span class={classes} data-testid={testId} aria-hidden="true" dangerouslySetInnerHTML={{ __html: sizedSvg(markup) }} />;
  return (
    <span class={classes} data-testid={testId} aria-hidden="true">
      <img src={iconImage(icon) ?? ""} alt="" width="16" height="16" />
    </span>
  );
}

/** A menu's marker as the page draws it (ui/card.ts' menuMarker), hidden from assistive technology: a sample's */
export function MenuMarker({ where, class: className }: { readonly where: "link" | "card"; readonly class?: string }) {
  return <span class={`swa-menu-marker swa-${where}-marker${className ? ` ${className}` : ""}`} data-testid={`swa-${where}-marker`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: MENU_MARKER_SVG }} />;
}

/** The class a property's content takes in a sample (beside its own) */
export const VALUE_CLASS = `${BASE}-value`;

export type SampleItemProps = {
  readonly field: string;
  // Its name (over it) and what it is (its tooltip)
  readonly name: string;
  readonly hint: string;
  // What it shows, as the page draws it (its element given VALUE_CLASS beside its own)
  readonly children: ComponentChildren;
  // What a screen reader says of it (none: its name)
  readonly spoken?: string;
  readonly selected: boolean;
  // A class beside its own (a label's property: `swa-label-<field>`)
  readonly class?: string;
  // Hidden by its × or Delete; none: it cannot be (no ×)
  readonly hide?: () => void;
  // Chosen or let go: by a click where it is not dragged (else the drag tells a press without a move), by Esc let go
  readonly choose?: (chosen: boolean) => void;
  // Its other keys, after its own (a label's: Alt+arrows, Esc)
  readonly keys?: (event: KeyboardEvent) => void;
  // A press on it (a drag of it)
  readonly pressed?: (event: PointerEvent) => void;
  readonly element?: Ref<HTMLSpanElement>;
};

/** A property shown in a sample: its content, its name and its × over it (pointed at, focused or chosen) */
export function SampleItem({ field, name, hint, children, spoken, selected, class: className, hide, choose, keys, pressed, element }: SampleItemProps) {
  return (
    <span
      ref={element}
      class={className ? `${BASE}-item ${className}` : `${BASE}-item`} data-testid={`${BASE}-item`}
      title={hint}
      data-swa-field={field}
      role="listitem"
      // biome-ignore lint/a11y/noNoninteractiveTabindex: an item focused to act on by its keys (Delete hides it, Alt+arrows move it), its name and × shown as it is; no widget's role fits (an option's arrows would pick)
      tabIndex={0}
      aria-label={spoken ?? name}
      aria-current={selected ? "true" : undefined}
      onClick={choose ? () => choose(!selected) : undefined}
      onPointerDown={pressed}
      onKeyDown={(e) => {
        if ((e.key === "Delete" || e.key === "Backspace") && hide) {
          e.preventDefault();
          hide();
          return;
        }
        if (e.key === "Escape" && selected && choose) {
          e.preventDefault();
          e.stopPropagation();
          choose(false);
          return;
        }
        keys?.(e);
      }}
    >
      {/* (Its name and its × together over it: nothing of the line under them) */}
      <span class={`${BASE}-bar`}>
        <span class={`${BASE}-tag`} data-testid={`${BASE}-tag`} aria-hidden="true">
          {name}
        </span>
        {hide ? (
          <button
            type="button"
            class={`${BASE}-remove`} data-testid={`${BASE}-remove`}
            title={`Hide ${name}`}
            aria-label={`Hide ${name}`}
            tabIndex={-1}
            // (The × its own: no drag nor choice from it)
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              hide();
            }}
          >
            ×
          </button>
        ) : null}
      </span>
      {children}
    </span>
  );
}

/** A chip of a property not shown: shown by a click, Space or Enter; `pressed`, a pointer's press is its editor's drag (which tells one without a move); `element` its button, for its editor's focus */
export function SampleChip({ field, name, hint, show, pressed, element }: { readonly field: string; readonly name: string; readonly hint: string; readonly show: () => void; readonly pressed?: (event: PointerEvent) => void; readonly element?: Ref<HTMLButtonElement> }) {
  return (
    <button
      ref={element}
      type="button"
      class={`${BASE}-chip`} data-testid={`${BASE}-chip`}
      title={hint}
      data-swa-field={field}
      // (A chip is an item of its row's list, as before: Preact's types know no such role of a button)
      {...({ role: "listitem" } as Record<string, string>)}
      onPointerDown={pressed}
      // (Dragged: a pointer's press is the drag's, which tells one without a move; Space or Enter a click of no pointer)
      onClick={(e) => {
        if (!pressed || e.detail === 0) show();
      }}
    >
      {name}
    </button>
  );
}

/** The row of the properties not shown, over a sample: its name, its list (`list`: its element's class and attributes, what a drag drops into to hide one) */
export function HiddenRow({ class: className, "data-testid": testId, list, children }: { readonly class?: string; readonly "data-testid"?: string; readonly list?: Ref<HTMLDivElement>; readonly children?: ComponentChildren }) {
  return (
    <div class={`${BASE}-hidden`}>
      <span class={`${BASE}-hidden-name`}>Not shown</span>
      <div ref={list} class={className ? `${className} ${BASE}-list` : `${BASE}-list`} data-testid={testId} data-swa-place="off" role="list" aria-label="Not shown">
        {children}
      </div>
    </div>
  );
}

/** A sample's ground: its sample in the middle */
export const SampleStage = ({ children }: { readonly children?: ComponentChildren }) => <div class={`${BASE}-stage`}>{children}</div>;

/**
 * A sample's elements of its properties by field, a chip's and an item's (given by their refs): one focused once a
 * change is drawn, the one asked (`chip`, `item`) or the one in the page (a property is a chip or an item, never both)
 */
export function sampleFocus() {
  const chips = new Map<string, HTMLElement>();
  const items = new Map<string, HTMLElement>();
  const kept = (map: Map<string, HTMLElement>, field: string) => (element: HTMLElement | null) => void (element ? map.set(field, element) : undefined);
  return {
    chip: (field: string) => kept(chips, field),
    item: (field: string) => kept(items, field),
    focus(field: string, as?: "chip" | "item"): void {
      afterDrawn(() => {
        const found = as === "chip" ? [chips.get(field)] : as === "item" ? [items.get(field)] : [items.get(field), chips.get(field)];
        found.find((element) => element?.isConnected)?.focus();
      });
    },
  };
}
