// The editors of a card and of a link's icon in the settings' Appearance tab, in the spirit of a preview's label
// (ui/labeleditor.tsx, ui/sample.tsx): a sample of each as the page draws it, its properties shown in it (pointed at,
// focused or chosen: their name and a × over them), those not shown a row of chips over it. Neither moves anything: a
// card is laid out as it is (its icon at the left, its name, its size and date under it), a link has its icon alone.
// A card's name is always shown (a card without it would be an icon, which a link already is). Each keeps what it shows
// in signals, which its `view()` reads where its owner draws it (docs/silverware-preact.md, *State in an island*).
import { signal } from "@preact/signals";
import type { VNode } from "preact";
import type { CardField } from "../model/settings.ts";
import { dateText } from "./card.ts";
import { HiddenRow, Icon, MenuMarker, SampleChip, SampleItem, SampleStage, sampleFile, sampleFocus, VALUE_CLASS } from "./sample.tsx";

// What a card may show besides its name, in the order it shows them
const CARD_PARTS = ["icon", "size", "modified"] as const;
type CardPart = (typeof CARD_PARTS)[number];
const CARD_NAMES: Readonly<Record<CardPart, string>> = { icon: "Icon", size: "Size", modified: "Date changed" };
const CARD_HINTS: Readonly<Record<CardPart, string>> = { icon: "The file type's icon", size: "The file's size", modified: "The date the file was last changed" };

/** A card's fields as a card keeps them: its icon where on, its name, its size and date where on */
export const cardFields = (on: ReadonlySet<CardPart>): CardField[] => [...(on.has("icon") ? (["icon"] as const) : []), "name", ...(on.has("size") ? (["size"] as const) : []), ...(on.has("modified") ? (["modified"] as const) : [])];

/** An editor of the settings' samples: what it shows as it is now, read where its owner draws it */
export type SampleEditor = { view(): VNode };

/** A card's editor: a sample card (a PDF's, as the page draws it), its icon, size and date shown or hidden */
export function cardEditor(card: readonly CardField[], icon: string, changed: (card: CardField[]) => void, date = dateText(Date.now()) ?? ""): SampleEditor {
  const on = signal<ReadonlySet<CardPart>>(new Set(CARD_PARTS.filter((part) => card.includes(part))));
  const selected = signal<CardPart | "marker" | undefined>(undefined);
  const elements = sampleFocus();
  const sample = sampleFile("pdf");
  const shown = (part: CardPart, to: boolean) => {
    const next = new Set(on.value);
    if (to) next.add(part);
    else next.delete(part);
    on.value = next;
    changed(cardFields(next));
  };
  return {
    view() {
      const parts = on.value;
      const itemOf = (part: CardPart, content: VNode) => (
        <SampleItem
          field={part}
          name={CARD_NAMES[part]}
          hint={`${CARD_HINTS[part]}. × to hide it`}
          selected={selected.value === part}
          element={elements.item(part)}
          hide={() => {
            selected.value = undefined;
            shown(part, false);
            elements.focus(part, "chip");
          }}
          choose={(chosen) => {
            selected.value = chosen ? part : undefined;
            elements.focus(part, "item");
          }}
        >
          {content}
        </SampleItem>
      );
      return (
        <div class="swa-sample-editor swa-card-edit">
          <HiddenRow>
            {CARD_PARTS.filter((part) => !parts.has(part)).map((part) => (
              <SampleChip
                key={part}
                field={part}
                name={CARD_NAMES[part]}
                hint={`${CARD_HINTS[part]}. Click to show it`}
                element={elements.chip(part)}
                show={() => {
                  shown(part, true);
                  elements.focus(part, "item");
                }}
              />
            ))}
          </HiddenRow>
          <SampleStage>
            <div class="swa-sample-card-holder">
              {/* The card as the page draws it (ui/card.ts' classes), its parts shown as items */}
              <div class="swa-card swa-sample-card" data-testid="swa-card">
                {parts.has("icon") ? itemOf("icon", <Icon icon={icon} class={VALUE_CLASS} />) : null}
                <span class="swa-card-text">
                  <span class="swa-card-name">{sample.name}</span>
                  {parts.has("size") || parts.has("modified") ? (
                    <span class="swa-card-meta">
                      {parts.has("size") ? itemOf("size", <span class={`swa-card-size ${VALUE_CLASS}`} data-testid="swa-card-size">{sample.size}</span>) : null}
                      {parts.has("modified") ? itemOf("modified", <span class={`swa-card-modified ${VALUE_CLASS}`}>{date}</span>) : null}
                    </span>
                  ) : null}
                </span>
                <SampleItem
                  field="marker"
                  name="Menu"
                  hint="A small arrow after a card's name, its menu's way in; it cannot be hidden"
                  selected={selected.value === "marker"}
                  element={elements.item("marker")}
                  choose={(chosen) => {
                    selected.value = chosen ? "marker" : undefined;
                    elements.focus("marker", "item");
                  }}
                >
                  <MenuMarker where="card" class={VALUE_CLASS} />
                </SampleItem>
              </div>
            </div>
          </SampleStage>
          <div class="swa-sample-hint">Click a hidden part to show it, × to hide one. The arrow after the name opens the file's menu.</div>
        </div>
      );
    },
  };
}

/**
 * A link's editor: a sentence with a link to a file (a PDF's), its icon shown or hidden; the small arrow after the link
 * always (the menu's way in, which cannot be hidden)
 */
export function linkEditor(shown: boolean, icon: string, changed: (shown: boolean) => void): SampleEditor {
  const on = signal(shown);
  const selected = signal<"icon" | "marker" | undefined>(undefined);
  const elements = sampleFocus();
  const sample = sampleFile("pdf");
  const set = (to: boolean) => {
    on.value = to;
    selected.value = undefined;
    changed(to);
    elements.focus("icon");
  };
  const choose = (field: "icon" | "marker") => (chosen: boolean) => {
    selected.value = chosen ? field : undefined;
    elements.focus(field, "item");
  };
  return {
    view() {
      return (
        <div class="swa-sample-editor swa-link-edit">
          <HiddenRow>{on.value ? null : <SampleChip field="icon" name="Icon" hint="The file type's icon before a link to a file. Click to show it" element={elements.chip("icon")} show={() => set(true)} />}</HiddenRow>
          <SampleStage>
            <p class="swa-sample-sentence">
              {"See "}
              <span class="swa-sample-link">
                {on.value ? (
                  <SampleItem field="icon" name="Icon" hint="The file type's icon before a link to a file. × to hide it" selected={selected.value === "icon"} element={elements.item("icon")} hide={() => set(false)} choose={choose("icon")}>
                    <Icon icon={icon} class={`swa-link-icon ${VALUE_CLASS}`} testId="swa-link-icon" />
                  </SampleItem>
                ) : null}
                {sample.name}
                <SampleItem field="marker" name="Menu" hint="A small arrow after a link to a file, its menu's way in; it cannot be hidden" selected={selected.value === "marker"} element={elements.item("marker")} choose={choose("marker")}>
                  <MenuMarker where="link" class={VALUE_CLASS} />
                </SampleItem>
              </span>
              {" for the numbers."}
            </p>
          </SampleStage>
          <div class="swa-sample-hint">× hides the icon. The arrow after the link opens the file's menu.</div>
        </div>
      );
    },
  };
}
