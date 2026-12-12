// Icons as the plugins draw and pick them (docs/silverware-icons.md): Silverware Icons' API, offered through Silverware
// Core's services by its key (`ICONS`), or its stand-in without it (`iconsOf`); how a value is written (`<set>:<name>`
// or text) is iconref.ts's, pure, which this file gives on.

import { render } from "preact";
import { iconLabelOf, isReference, referenceOf } from "./iconref.ts";
import type { ServiceKey } from "./services.ts";

export { type IconReference, iconLabelOf, isReference, referenceOf } from "./iconref.ts";


export type PickOptions = {
  // The tabs: these sets (none: all; one: no tabs)
  readonly sets?: readonly string[];
  // A value picked, as it is written (an emoji's character, `lucide:house`)
  readonly picked: (value: string) => void;
  // Told once a set's icons are shown (the picker grew: the caller places its panel again)
  readonly shown?: () => void;
  // The search field's icon (markup of the caller's icons)
  readonly searchIcon?: string;
};

/** What a plugin draws and picks icons with: Silverware Icons' API (`ICONS`), or the stand-in without it */
export type Icons = {
  // A value's markup in `<base>-icon`: text as itself; a set's icon an element drawing itself (its SVG, a placeholder
  // drawn as it comes into a page once its set is in, or a stand-in: a dotted box, its title why). Kept and put into
  // a page whenever and wherever (a shadow root too): it is drawn there (from 1.1)
  markup(value: string, base: string): string;
  // A value as text (a tooltip, a screen reader): text itself, an icon its label
  text(value: string): string;
  // The picker in `into` (its children replaced), the function given back ending it
  pick(into: HTMLElement, options: PickOptions): () => void;
};

/**
 * Silverware Icons' API as Silverware Core's services offer it (its version: a member added is a minor, one changed a
 * major). 1.1: markup may be kept and put into a page any time after it is made (an icon's element draws itself there)
 */
export const ICONS: ServiceKey<Icons> = { name: "icons", version: "1.1", title: "Silverware Icons" };

// Where Silverware Icons is installed from (its page in the repository, as REPO.md lists it)
const ICONS_PAGE = "https://github.com/damesene/silverware-libraries/blob/main/silverware-icons/silverware-icons.md";

/**
 * The icons a plugin draws and picks with: Silverware Icons' API as taken from Silverware Core's services (`ICONS`: of a
 * version that fits, the core says), where it is there; else the stand-in (text as itself, an icon a dotted box saying
 * it needs Silverware Icons, the picker's place saying so). A plugin calls it once and never asks which it got
 */
export function iconsOf(given: Icons | undefined): Icons {
  return given ?? STAND_IN;
}

/** The stand-in picker's place: what is needed, and where it is installed from (styled here: without Silverware Icons, no style page of it is installed) */
function IconsNeeded() {
  return (
    <p style="margin: 0; padding: 12px; line-height: 1.4;">
      {"Emoji and icons need "}
      <a href={ICONS_PAGE} target="_blank" rel="noopener">
        Silverware Icons
      </a>
      {". Install it as you installed this plugin."}
    </p>
  );
}

const STAND_IN: Icons = {
  markup: (value, base) =>
    isReference(value) ? `<span class="${base}-icon ${base}-icon-missing" title="Needs Silverware Icons"></span>` : `<span class="${base}-icon">${escapeMarkup(value)}</span>`,
  text: (value) => {
    const reference = referenceOf(value);
    return reference ? iconLabelOf(reference.name) : value;
  },
  pick: (into) => {
    // (Its place drawn by Preact, a root of its own there until the picker ends)
    // A note drawn there before (no cleanup between) taken off first, so the new one is drawn into an empty element
    render(null, into);
    into.replaceChildren();
    render(<IconsNeeded />, into);
    return () => render(null, into);
  },
};

/** Whether a value is SVG's text (a definition's icon drawn as it is) */
export function isSvgMarkup(value: string): boolean {
  return value.trimStart().startsWith("<svg");
}

/**
 * A definition's icon as markup, alike in every plugin (a column type's, a menu entry's, an action's, a view's, a
 * file type's): SVG's text as it is; an icon of a set (`lucide:rocket`) or a short text (an emoji) drawn by `icons`
 */
export function definedIconMarkup(icons: Icons, value: string, base: string): string {
  return isSvgMarkup(value) ? value : icons.markup(value, base);
}

/** Text made safe in markup and its attributes */
export function escapeMarkup(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
