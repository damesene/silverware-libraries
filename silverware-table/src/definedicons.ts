// The icons of the user's definitions (a column type's, a menu entry's), drawn alike in every plugin
// (shared/icons.tsx `definedIconMarkup`): SVG's text as it is, an icon of a set or a short text by Silverware Icons'
// API where it is offered, else its stand-in. Read as drawn, so a definition read before the API was taken draws by it.
import { definedIconMarkup, type Icons, iconsOf } from "../../shared/icons.tsx";

let icons: Icons = iconsOf(undefined);

/** Silverware Icons' API as the core's services gave it (none: the stand-in) */
export function takeIcons(given: Icons | undefined): void {
  icons = iconsOf(given);
}

/** A definition's icon as markup */
export function definedIcon(value: string): string {
  return definedIconMarkup(icons, value, "swt-own");
}
