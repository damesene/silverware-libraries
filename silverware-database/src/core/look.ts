// How an item's look shows, the one place of it (ItemLook in the model): a
// view says only which of its elements is the item and where its icon goes,
// through its host (`icon`, `itemProps`), never reading the look itself.
// The icon a span of its own, its size the CSS of where it is (1em: as the
// text around it); the color a mark on the item's element (`data-swd-item-color`,
// the palette's color's name or `own`) and `--swd-item` (a color), which each
// view's CSS uses its way (a card tinted, a row's stripe). Its color: its own
// (set in its peek), else, where the view colors its items by a property
// (Color by in ⋯), the color of its value's option there.
import { type ComponentChild, h } from "preact";
import type { Icons } from "../../../shared/icons.tsx";
import { type Color, colorShown, isColor } from "../domain/colors.ts";
import { validateIcon } from "../domain/look.ts";
import type { PropertyType } from "../domain/types/type.ts";
import type { Item, Property } from "../model/database.ts";
import type { ItemProps, OwnItemProps } from "./view.ts";
import { choiceColor, readableColor } from "../views/values.tsx";

/** What a view colors its items by: a property whose values are options, each with its color (Color by in ⋯) */
export type ColorBy = { readonly property: Property; readonly type: PropertyType };

/** The properties a view may color its items by: those whose values are options of colors (a select's, a multi-select's) */
export function colorable(properties: readonly Property[], typeOf: (property: Property) => PropertyType): Property[] {
  return properties.filter((one) => typeOf(one).look === "options");
}

// The class base of an icon of the user's (`swd-own-icon`: shared/icons.css, the style page's shared-icons block)
const OWN_ICON = "swd-own";

/** The color an item shows: its own, else its value's option's where the view colors by a property (a list's first value); none */
export function itemColor(item: Item, by?: ColorBy): Color | undefined {
  const own = item.look?.color;
  if (own && isColor(own)) return colorShown(own);
  if (!by) return undefined;
  const value = item.values[by.property.key];
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === "string" && first ? choiceColor(by.property, first, by.type) : undefined;
}

/** An item's icon as a child of the element drawing the item, hidden from a screen reader (its name says the item); null where it has none */
export function itemIconChild(item: Item, icons: Icons): ComponentChild {
  const icon = item.look?.icon;
  if (!icon || validateIcon(icon)) return null;
  return h("span", { class: "swd-item-icon", "aria-hidden": "true", "data-testid": "swd-item-icon", dangerouslySetInnerHTML: { __html: icons.markup(icon, OWN_ICON) } });
}

/** An icon of the user's as a child (an emoji, `lucide:house`), in a span of `own.class`, hidden from a screen reader */
export function ownIconChild(value: string, icons: Icons, own?: { readonly class?: string }): ComponentChild {
  return h("span", { class: own?.class, "aria-hidden": "true", dangerouslySetInnerHTML: { __html: icons.markup(value, OWN_ICON) } });
}

/** A style as text, from text or an object (a custom property's name kept as it is, another's in dashes) */
function styleText(style: string | Readonly<Record<string, string | number>>): string {
  if (typeof style === "string") return style;
  return Object.entries(style)
    .map(([name, value]) => `${name.startsWith("--") ? name : name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}: ${value}`)
    .join("; ");
}

/**
 * The attributes of the element drawing an item: its key (how the place finds it again), its color (`data-swd-item-color`,
 * `--swd-item`), the group the element draws it in where given; a view's own joined to them (`class`, `className` and
 * `style` joined, not replaced)
 */
export function itemPropsOf(item: Item, by: ColorBy | undefined, own?: OwnItemProps): ItemProps {
  const { class: ownClass, className, style: ownStyle, group, ...rest } = own ?? {};
  const props: Record<string, unknown> = { ...rest, "data-item": item.key };
  if (group !== undefined) props["data-in-group"] = group;
  const shown = itemColor(item, by);
  const ownColor = shown?.startsWith("#");
  if (shown !== undefined) props["data-swd-item-color"] = ownColor ? "own" : shown;
  const color = shown !== undefined && ownColor ? { "--swd-item": readableColor(shown) } : undefined;
  if (color && ownStyle !== undefined) props.style = typeof ownStyle === "string" ? `${styleText(color)}; ${ownStyle}` : { ...color, ...ownStyle };
  else if (color || ownStyle !== undefined) props.style = color ?? ownStyle;
  const classes = [ownClass, className].filter((one) => typeof one === "string" && one).join(" ");
  if (classes) props.class = classes;
  return props;
}
