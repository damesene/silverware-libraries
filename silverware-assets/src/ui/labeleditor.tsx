// The editor of a preview's label in the settings (docs/archive/silverware-assets-label.md): one editor, a sample of a
// preview as the page draws it (its type's icon in a box), its label's lines made of the properties shown, each as its
// sample value (as on the page); the properties not shown a row of chips of their names over it. A property shown,
// pointed at, focused or chosen (a click, a tap: a finger has no pointing) shows its name and a × over it, nothing
// moving (its text is not swapped for its name: the line would reflow under the pointer). Dragged (a
// finger: held first), a property moves within its line, to the other, or up to the row (hidden); a chip of the row
// dragged into a line is shown there, clicked shown where it was (shared/drag.ts). × or Delete hides a property, Alt+←
// → moves it a step (past an end into the other line), Alt+↑ ↓ to the other line, Esc lets it go. Each change is told
// (a type's label made its own so, by its caller: the settings window's Save follows). Its state in signals, read by its
// `view()` where its owner draws it (docs/silverware-preact.md, *State in an island*); a drag moves the element dragged
// itself, put back where it was as the drag ends, before the label as let go is drawn.
import { batch, signal } from "@preact/signals";
import type { VNode } from "preact";
import { reorder } from "../../../shared/drag.ts";
import { LABEL_FIELDS, type LabelField, type PreviewLabel } from "../model/settings.ts";
import type { LabelValues } from "./label.ts";
import { HiddenRow, Icon, SampleChip, SampleItem, SampleStage, sampleFile, sampleFocus, VALUE_CLASS } from "./sample.tsx";

const FIELD_NAMES: Readonly<Record<LabelField, string>> = { icon: "Icon", alt: "Alt text", name: "Name", size: "Size", modified: "Date changed" };
const FIELD_HINTS: Readonly<Record<LabelField, string>> = {
  icon: "The file type's icon",
  alt: "The embed's alt text, else the file's name",
  name: "The file's name",
  size: "The file's size",
  modified: "The date the file was last changed",
};
const PLACES = ["above", "below"] as const;
type Place = (typeof PLACES)[number];
/** Where a chip goes: a place, before the chip shown there at `index` (none there: after the last), or off */
export type ChipTarget = { readonly place: Place | "off"; readonly index: number };
const PLACE_NAMES: Readonly<Record<Place | "off", string>> = { above: "Above the preview", below: "Below the preview", off: "Not shown" };
const BASE = "swa-label-edit";

export type LabelEditor = {
  /** Shows a label: its type's (its sample, its icon) */
  show(label: PreviewLabel, type: { readonly name: string; readonly icon: string } | undefined): void;
  /** What it shows as it is now, read where its owner draws it */
  view(): VNode;
};

/** Where a property is: its place, its index there */
function whereIs(label: PreviewLabel, field: LabelField): { readonly place: Place; readonly index: number } | undefined {
  for (const place of PLACES) {
    const index = label[place].findIndex((part) => part.field === field);
    if (index >= 0) return { place, index };
  }
  return undefined;
}

/** The properties shown in a place, in order */
export const shownIn = (label: PreviewLabel, place: Place) => label[place].filter((part) => part.on).map((part) => part.field);

/**
 * A property put where a chip goes: off, hidden where it is (its place kept, to come back to); in a place, shown there
 * before the property shown at `index` (counted without it), else after the last shown there
 */
export function placedPart(label: PreviewLabel, field: LabelField, to: ChipTarget): PreviewLabel {
  const from = whereIs(label, field);
  if (!from) return label;
  if (to.place === "off") return { ...label, [from.place]: label[from.place].map((part) => (part.field === field ? { ...part, on: false } : part)) };
  const lists = { above: [...label.above], below: [...label.below] };
  lists[from.place].splice(from.index, 1);
  const target = lists[to.place];
  const shown = target.filter((part) => part.on);
  const before = shown[to.index];
  const last = shown.at(-1);
  const at = before ? target.indexOf(before) : last ? target.indexOf(last) + 1 : 0;
  target.splice(at, 0, { field, on: true });
  return lists;
}

/** A property hidden shown again where it was */
export function shownAgain(label: PreviewLabel, field: LabelField): PreviewLabel {
  const from = whereIs(label, field);
  return from ? { ...label, [from.place]: label[from.place].map((part) => (part.field === field ? { ...part, on: true } : part)) } : label;
}

/** Where Alt+arrow takes a property shown: ← → a step (past an end into the other place), ↑ ↓ to the other place; none where it goes nowhere */
export function steppedTo(label: PreviewLabel, field: LabelField, key: string): ChipTarget | undefined {
  const from = whereIs(label, field);
  if (!from) return undefined;
  const shown = shownIn(label, from.place);
  const index = shown.indexOf(field);
  const other: Place = from.place === "above" ? "below" : "above";
  const otherEnd = (place: Place) => (place === "above" ? shownIn(label, "above").length : 0);
  if (key === "ArrowLeft") return index > 0 ? { place: from.place, index: index - 1 } : from.place === "below" ? { place: "above", index: otherEnd("above") } : undefined;
  if (key === "ArrowRight") return index < shown.length - 1 ? { place: from.place, index: index + 1 } : from.place === "above" ? { place: "below", index: 0 } : undefined;
  if (key === "ArrowUp") return from.place === "below" ? { place: other, index: otherEnd(other) } : undefined;
  if (key === "ArrowDown") return from.place === "above" ? { place: other, index: 0 } : undefined;
  return undefined;
}

/** The values of a type's sample file (the date: today's, as the page writes it) */
function sampleOf(type: { readonly name: string; readonly icon: string } | undefined, date: string): LabelValues {
  const sample = sampleFile(type?.name);
  return { name: sample.name, ...(type ? { icon: type.icon } : {}), alt: sample.alt, size: sample.size, modified: date };
}

/** A property's content in a line, as the page draws it (ui/label.ts' labelPart): its text, the icon drawn */
function labelPart(field: LabelField, text: string) {
  if (field === "icon")
    return (
      <span class={`swa-label-icon ${VALUE_CLASS}`} data-testid={VALUE_CLASS} aria-hidden="true">
        <Icon icon={text} />
      </span>
    );
  return (
    <span class={`swa-label-${field} ${VALUE_CLASS}`} data-testid={VALUE_CLASS}>
      {text}
    </span>
  );
}

export function labelEditor(changed: (label: PreviewLabel) => void, date: string): LabelEditor {
  const label = signal<PreviewLabel>({ above: [], below: [] });
  const type = signal<{ readonly name: string; readonly icon: string } | undefined>(undefined);
  // The property chosen (a click, a tap): its name and its × shown, as on hover; a property being dragged
  const selected = signal<LabelField | undefined>(undefined);
  const dragging = signal(false);
  // Its lists' elements, in the order the drag counts its containers in; its properties' elements, focused by field
  const lists: Record<Place | "off", HTMLElement | null> = { off: null, above: null, below: null };
  const targets = ["off", "above", "below"] as const;
  const elements = sampleFocus();

  const set = (next: PreviewLabel, focus?: LabelField) => {
    label.value = next;
    changed(next);
    if (focus) elements.focus(focus);
  };
  const hide = (field: LabelField) => {
    if (selected.value === field) selected.value = undefined;
    // (The focus to the row, where the property is now)
    set(placedPart(label.value, field, { place: "off", index: 0 }));
    elements.focus(field, "chip");
  };
  const choose = (field: LabelField | undefined) => {
    selected.value = field;
    if (field) elements.focus(field);
  };

  return {
    show: (next, of) =>
      batch(() => {
        label.value = next;
        type.value = of;
        selected.value = undefined;
      }),
    view() {
      /** A press on an element of a property: a drag of it (a press without a move: `clicked`) */
      const dragged = (field: LabelField, clicked: () => void) => (e: PointerEvent) => {
        if (e.button !== 0) return;
        const item = e.currentTarget as HTMLElement;
        // (No text selected by the drag; the element focused, so its keys work then)
        e.preventDefault();
        item.focus();
        dragging.value = true;
        // (Where it was: put back there as it ends, the label drawn as it was let go)
        const home = { parent: item.parentNode, next: item.nextSibling };
        reorder(e, {
          element: item,
          base: BASE,
          flow: "inline",
          hold: true,
          containers: () => [lists.off, lists.above, lists.below].filter((one): one is HTMLElement => !!one),
          items: (container) => [...container.querySelectorAll<HTMLElement>(":scope > [data-swa-field]")],
          // Let go: the property where it went; cancelled, or never moved: drawn again as the label is
          done: (to) => {
            if (home.parent && (item.parentNode !== home.parent || item.nextSibling !== home.next)) home.parent.insertBefore(item, home.next);
            dragging.value = false;
            if (to) set(placedPart(label.value, field, { place: targets[to.container]!, index: to.index }), field);
          },
          clicked,
          // (A finger's move before it was held: the dialog's scroll, nothing dragged)
          notTaken: () => void (dragging.value = false),
        });
      };
      const shown = label.value;
      const values = sampleOf(type.value, date);
      // A property shown: its value as the page draws it; pointed at, focused or chosen, its name over it and its ×
      const itemOf = (field: LabelField, value: string) => (
        <SampleItem
          key={field}
          field={field}
          name={FIELD_NAMES[field]}
          hint={`${FIELD_HINTS[field]}. Drag it to move it, × to hide it`}
          {...(field === "icon" ? {} : { spoken: `${FIELD_NAMES[field]}: ${value}` })}
          selected={selected.value === field}
          class={`swa-label-${field}`}
          element={elements.item(field)}
          hide={() => hide(field)}
          // (Chosen by a press without a move: the drag tells it; let go by Esc)
          pressed={dragged(field, () => choose(selected.value === field ? undefined : field))}
          keys={(e) => {
            if (e.key === "Escape" && selected.value) {
              e.preventDefault();
              e.stopPropagation();
              return choose(undefined);
            }
            if (!e.altKey || !e.key.startsWith("Arrow")) return;
            e.preventDefault();
            const to = steppedTo(label.value, field, e.key);
            if (to) set(placedPart(label.value, field, to), field);
          }}
        >
          {labelPart(field, value)}
        </SampleItem>
      );
      const line = (place: Place) => (
        <div
          ref={(element) => void (lists[place] = element)}
          class={`${BASE}-list ${BASE}-line ${BASE}-line-${place}`} data-testid={`${BASE}-list`}
          data-swa-place={place}
          role="list"
          aria-label={PLACE_NAMES[place]}
        >
          {shownIn(shown, place).flatMap((field) => (values[field] === undefined ? [] : [itemOf(field, values[field]!)]))}
        </div>
      );
      // (Those not shown in a steady order: the properties' own)
      const hidden = new Set([...shown.above, ...shown.below].filter((part) => !part.on).map((part) => part.field));
      return (
        <div class={dragging.value ? `swa-sample-editor ${BASE} ${BASE}-dragging` : `swa-sample-editor ${BASE}`} data-testid={BASE}>
          <HiddenRow class={`${BASE}-list`} data-testid={`${BASE}-list`} list={(element) => void (lists.off = element)}>
            {/* A property not shown: a chip of its name, shown where it was by a click, Space or Enter, or dragged into a place */}
            {LABEL_FIELDS.filter((field) => hidden.has(field)).map((field) => {
              const show = () => set(shownAgain(label.value, field), field);
              return <SampleChip key={field} field={field} name={FIELD_NAMES[field]} hint={`${FIELD_HINTS[field]}. Click to show it, or drag it above or below the preview`} show={show} pressed={dragged(field, show)} element={elements.chip(field)} />;
            })}
          </HiddenRow>
          {/* The sample: the label's lines (its properties shown, as their values) round a preview's box, as the page draws them */}
          <SampleStage>
            <div class={`${BASE}-sample`} data-testid={`${BASE}-sample`}>
              {line("above")}
              <div class={`${BASE}-preview`} aria-hidden="true">
                {type.value ? <Icon icon={type.value.icon} /> : null}
              </div>
              {line("below")}
            </div>
          </SampleStage>
          <div class="swa-sample-hint">Drag a property above or below the preview, or to the row above to hide it.</div>
        </div>
      );
    },
  };
}
