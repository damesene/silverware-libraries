// The icons of the user's types of file, drawn alike in every plugin (shared/icons.tsx `definedIconMarkup`): an image
// only by its prefix (the user's decision, 2026-12-11; no set of Silverware Icons is named url, data or file):
// `url:<address>` on the web, `data:…` given inline (a data URI, as it is), `file:<path>` a file of the space from its
// root (its URL the binding's: `takeFileUrl`); SVG's text as it is; an icon of a set (`lucide:file`) or text of any
// length (an emoji, a word) by Silverware Icons' API where it is offered, else its stand-in. Read as drawn, so a type
// defined before the API was taken draws by it.
import { definedIconMarkup, escapeMarkup, type Icons, iconsOf, isSvgMarkup } from "../../../shared/icons.tsx";

let icons: Icons = iconsOf(undefined);

/** Silverware Icons' API as the core's services gave it (none: the stand-in) */
export function takeIcons(given: Icons | undefined): void {
  icons = iconsOf(given);
}

// A file of the space's URL as its host serves it (SilverBullet's binding gives it); without one, its path
let fileUrl = (path: string): string => path;

/** How the host serves a file of the space at a URL (the binding's: SilverBullet's `.fs/`) */
export function takeFileUrl(given: (path: string) => string): void {
  fileUrl = given;
}

/**
 * The address of a type's icon given as an image: `url:<address>` its address, `data:…` itself (a data URI), `file:<path>`
 * the space's file at that path from its root (a leading / or none alike); none where it is no image
 */
export function iconImage(value: string): string | undefined {
  const given = value.trim();
  if (given.startsWith("url:")) return given.slice(4).trim() || undefined;
  if (given.startsWith("data:")) return given;
  if (given.startsWith("file:")) {
    const path = given.slice(5).trim().replace(/^\/+/, "");
    return path ? fileUrl(path) : undefined;
  }
  return undefined;
}

/** A type's icon as markup where it is no image (SVG's text, an icon of a set, a text); else undefined (an image: `iconImage`) */
export function iconMarkup(value: string): string | undefined {
  if (/^\s*(url|data|file):/.test(value)) return undefined;
  if (isSvgMarkup(value)) return value;
  return definedIconMarkup(icons, value.trim(), "swa-defined");
}

/** A type's icon as markup whatever its form: its own (`iconMarkup`), or an image of 16 px (`iconImage`); none where an image's prefix gives no address (`url:` alone) */
export function iconHtml(value: string): string {
  const markup = iconMarkup(value);
  if (markup !== undefined) return markup;
  const image = iconImage(value);
  return image === undefined ? "" : `<img src="${escapeMarkup(image)}" alt="" width="16" height="16">`;
}
