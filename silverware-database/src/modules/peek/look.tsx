// The peek's look of an item: its icon and its color, over its name (as
// Notion's page), each a button opening its picker under it in the panel's top
// (views/popover.tsx): the icons' choice (Silverware Icons); the palette's colors, its own color,
// None. What is picked is handed to `write` (the core's `setLook` through the
// panel), the look as a whole. Drawn by the panel (modules/peek/panel.tsx), the
// picker open its state (`open`): `LookRow` the row of the two buttons, `LookPicker`
// the picker open, the last child of the panel's top. The buttons are known by the
// panel's refs (`buttons`): what a picker is placed under, and what is focused again.
import { useLayoutEffect, useRef } from "preact/hooks";
import type { ModuleHost } from "../../core/module.ts";
import { COLORS, isColor } from "../../domain/colors.ts";
import type { Item, ItemLook } from "../../model/database.ts";
import { IconChoice, Popover } from "../../views/popover.tsx";

/** The picker open, if any */
export type LookPicked = "icon" | "color";

export type LookProps = {
  readonly host: ModuleHost;
  readonly item: Item;
  readonly open: LookPicked | undefined;
  /** The picker of a button pressed opened, the same one closed (`undefined`); `refocus`: its button focused again */
  readonly toggle: (picker: LookPicked | undefined, refocus?: boolean) => void;
  /** The item's look as it is to be (`{}`: none), the button to focus again once drawn anew */
  readonly write: (look: ItemLook, refocus: LookPicked) => void;
  /** The two buttons, as drawn */
  readonly buttons: Readonly<Record<LookPicked, { current: HTMLButtonElement | null }>>;
};

/** An element given the item's color by its host (its color's attributes alone: no item's mark, the peek is no view) */
function Swatch({ host, item }: { readonly host: ModuleHost; readonly item: Item }) {
  const { "data-swd-item-color": color, style } = host.look.itemProps(item);
  return <span class="swd-peek-swatch" data-swd-item-color={color as string | undefined} style={style as Record<string, string> | undefined} />;
}

/** The icon's and the color's buttons of `item` */
export function LookRow({ host, item, open, toggle, buttons }: LookProps) {
  const look = item.look ?? {};
  const iconLabel = look.icon ? "Change the icon" : "Add an icon";
  const colorName = look.color ? (look.color.startsWith("#") ? "Own color" : look.color[0]!.toUpperCase() + look.color.slice(1)) : "Color";
  const press = (picker: LookPicked) => (event: MouseEvent) => {
    event.preventDefault();
    toggle(open === picker ? undefined : picker);
  };
  const icon = host.look.icon(item);
  return (
    <div class="swd-peek-look">
      {/* The icon: the item's own, larger, else a quiet button to add one */}
      <button ref={buttons.icon} type="button" class={`swd-peek-icon${look.icon ? "" : " swd-peek-icon-none"}`} data-testid="swd-peek-icon" title={iconLabel} aria-label={iconLabel} aria-haspopup="dialog" aria-expanded={open === "icon" ? "true" : "false"} onClick={press("icon")}>
        {icon ?? <span class="swd-peek-icon-add">☺ Add icon</span>}
      </button>
      {/* The color: its swatch and name */}
      <button ref={buttons.color} type="button" class={`swd-peek-color${look.color ? "" : " swd-peek-color-none"}`} data-testid="swd-peek-color" title="Color" aria-label={`Color: ${look.color ?? "none"}`} aria-haspopup="dialog" aria-expanded={open === "color" ? "true" : "false"} onClick={press("color")}>
        <Swatch host={host} item={item} />
        <span class="swd-peek-color-name">{colorName}</span>
      </button>
    </div>
  );
}

/** The picker open, under its button in the panel's top (held there as it scrolls) */
export function LookPicker({ host, item, open, toggle, write, buttons }: LookProps) {
  if (!open) return null;
  const look = item.look ?? {};
  const done = (next: ItemLook) => {
    toggle(undefined);
    write(next, open);
  };
  const button = () => buttons[open].current;
  const close = (refocus: boolean) => toggle(undefined, refocus);
  if (open === "icon")
    return (
      <Popover key="icon" button={button} label="Icon" close={close}>
        <IconChoice icons={host.icons} title="Icon" pick={(icon) => done(withPart(look, "icon", icon))} remove={look.icon ? () => done(withPart(look, "icon", undefined)) : undefined} />
      </Popover>
    );
  return (
    <Popover key="color" button={button} label="Color" close={close}>
      <ColorChoice host={host} item={item} pick={(value) => done(withPart(look, "color", value))} />
    </Popover>
  );
}

/** The palette's colors, None first, and its own color (the browser's picker, kept as #rrggbb); the one picked focused as it opens */
function ColorChoice({ host, item, pick }: { readonly host: ModuleHost; readonly item: Item; readonly pick: (value: string | undefined) => void }) {
  const look = item.look ?? {};
  // (The one picked, focused as it opens)
  const picked = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    picked.current?.focus({ preventScroll: true });
  }, []);
  const option = (value: string | undefined, label: string) => (
    <button
      ref={look.color === value ? picked : undefined}
      type="button"
      class="swd-peek-pop-color" data-testid="swd-peek-pop-color"
      title={label}
      aria-label={label}
      aria-pressed={look.color === value ? "true" : "false"}
      onClick={(event) => {
        event.preventDefault();
        pick(value);
      }}
    >
      <Swatch host={host} item={{ ...item, look: value ? { color: value } : {} }} />
    </button>
  );
  return (
    <>
      <div class="swd-pop-head" data-testid="swd-pop-head">
        <span class="swd-pop-title" data-testid="swd-pop-title">Color</span>
      </div>
      <div class="swd-peek-pop-colors">
        {option(undefined, "None")}
        {COLORS.map((name) => option(name, name[0]!.toUpperCase() + name.slice(1)))}
        <input
          class="swd-peek-pop-own" data-testid="swd-peek-pop-own"
          type="color"
          aria-label="Own color"
          title="Own color"
          value={look.color?.startsWith("#") ? look.color : "#4a6cf7"}
          onChange={(event) => {
            const own = event.currentTarget;
            if (isColor(own.value)) pick(own.value.toLowerCase());
          }}
        />
      </div>
    </>
  );
}

/** A look with one part set (undefined: taken off), the other kept */
function withPart(look: ItemLook, part: keyof ItemLook, value: string | undefined): ItemLook {
  const next = { ...look };
  if (value === undefined) delete next[part];
  else next[part] = value;
  return next;
}
