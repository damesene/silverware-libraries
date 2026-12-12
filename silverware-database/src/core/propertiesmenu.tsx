// Visible properties in ⋯ (the place's own, any view's that shows properties): which
// of the database's properties the view shows, as Notion has it per view: the
// properties in the schema's order, each with its eye, Hide all or Show all.
// What is hidden is the view's (`look.hiddenProperties`, kept in its block),
// the schema the same for every view. The list is a component in the menu (its
// `content` entry): its changes are written at once and drawn in it, the menu
// staying open.
import { useLayoutEffect, useRef } from "preact/hooks";
import type { MenuEntry } from "../../../shared/menu.tsx";
import { useHostValue } from "./hostvalue.ts";
import { ICONS } from "./icons.ts";
import type { ToAll } from "./applyall.ts";
import type { PlaceMenuBuilder } from "./placemenu.ts";
import type { ViewDefinition, ViewHost } from "./view.ts";

/** What had the focus in the properties' list as it changed something: a property's eye, Hide all */
export type PropertiesFocus = { readonly part: "eye" | "all"; readonly property?: string };

/** The focus put back in the properties' list (the menu opened again on a place drawn anew) */
export function focusPropertyList(menu: HTMLElement, focus: PropertiesFocus): void {
  const row = focus.property === undefined ? undefined : [...menu.querySelectorAll<HTMLElement>(".swd-shown-row")].find((one) => one.dataset.property === focus.property);
  const target = focus.part === "all" ? menu.querySelector<HTMLElement>(".swd-shown-all") : row?.querySelector<HTMLElement>(".swd-shown-eye");
  target?.focus({ preventScroll: true });
}

/**
 * The Visible properties submenu's entry of ⋯ (none where the view shows no property:
 * `properties: false`); `changing` told before the list writes a change (the
 * place may be drawn anew by it, the menu with it: opened again so); `toAll`:
 * what is shown given to every other view of the place
 */
export function propertiesEntry(view: ViewDefinition, host: ViewHost, menu: PlaceMenuBuilder, changing?: (focus: PropertiesFocus) => void, toAll?: ToAll): MenuEntry | undefined {
  if (view.properties === false) return undefined;
  const all = host.database.peek().properties.length;
  const shown = host.look.peek().shownProperties.length;
  const none = all ? {} : { disabled: "The database has no property" };
  return menu.submenu({ label: "Visible properties", icon: ICONS.shown, value: { text: shown === all ? "All shown" : `${shown} of ${all} shown` }, ...none }, () => [
    { kind: "content", content: <PropertyList host={host} changing={changing} /> },
    ...(toAll ? [menu.separator(), menu.item({ label: "Apply to all views", hint: "Every other view of this block shows the same properties", ...toAll })] : []),
  ]);
}

/** The properties as a list in the menu: each its name and eye; Hide all or Show all. Written at once and drawn anew in place, the focus kept, the menu staying open */
function PropertyList({ host, changing }: { readonly host: ViewHost; readonly changing?: ((focus: PropertiesFocus) => void) | undefined }) {
  const box = useRef<HTMLDivElement>(null);
  // What is hidden as shown, taken again once a change of it is written
  const [hiddenShown, take] = useHostValue(host, (one) => one.look.peek().hiddenProperties);
  // What had the focus as a change was written: given back once the list is drawn after it
  const refocus = useRef<PropertiesFocus | undefined>(undefined);
  useLayoutEffect(() => {
    const focus = refocus.current;
    refocus.current = undefined;
    if (focus && box.current) focusPropertyList(box.current, focus);
  });
  const set = (hidden: readonly string[], focus: PropertiesFocus) => {
    changing?.(focus);
    return host.setHiddenProperties(hidden).then(() => {
      refocus.current = focus;
      take();
    });
  };
  const { properties } = host.database.peek();
  // (Each change read against what is hidden as it is made: one written meanwhile kept)
  const hiddenNow = () => host.look.peek().hiddenProperties;
  const hidden = new Set(hiddenShown);
  const allHidden = properties.length > 0 && properties.every((one) => hidden.has(one.key));
  return (
    <div ref={box} class="swd-shown-list">
      <div class="swd-shown-head">
        <span>Shown in this view</span>
        <button class="swd-shown-all" type="button" onClick={(event) => (event.preventDefault(), void set(allHidden ? [] : properties.map((one) => one.key), { part: "all" }))}>
          {allHidden ? "Show all" : "Hide all"}
        </button>
      </div>
      <div class="swd-shown-rows" role="list" aria-label="Properties shown in this view">
        {properties.map((property) => {
          const shown = !hidden.has(property.key);
          return (
            <div key={property.key} class={`swd-shown-row${shown ? "" : " swd-shown-off"}`} data-testid="swd-shown-row" role="listitem" data-property={property.key}>
              <span class="swd-shown-label">{property.label}</span>
              <button
                class="swd-shown-eye" data-testid="swd-shown-eye"
                type="button"
                title={shown ? `Hide ${property.label} in this view` : `Show ${property.label} in this view`}
                aria-pressed={shown}
                aria-label={`Show ${property.label}`}
                dangerouslySetInnerHTML={{ __html: shown ? ICONS.shown : ICONS.hidden }}
                onClick={(event) => {
                  event.preventDefault();
                  const kept = hiddenNow().filter((one) => one !== property.key);
                  void set(shown ? [...kept, property.key] : kept, { part: "eye", property: property.key });
                }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
