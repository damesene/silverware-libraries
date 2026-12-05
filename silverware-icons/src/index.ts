// Silverware Icons (docs/silverware-icons.md): sets of icons the other plugins draw and offer to pick from. `api` is
// offered through Silverware Core's services (shared/icons.ts `ICONS`) as the module is evaluated, once per window: the
// other plugins take it there, an extension of anyone's alike.
import { services } from "silverware-core";
import { ICONS, type Icons, type PickOptions } from "../../shared/icons.ts";
import { Drawing } from "./draw.ts";
import { BUILT_IN_SETS } from "./manifest.ts";
import { picker } from "./picker.ts";
import { type Loader, Registry } from "./registry.ts";

// The sets' files beside the bundle: the bundle's own URL is the space's (js.importFromSpace imports /.fs/<path>)
const loadBeside: Loader = async (file) => ((await import(new URL(`./${file}`, import.meta.url).href)) as { default: unknown }).default;

const registry: Registry = new Registry(
  BUILT_IN_SETS,
  loadBeside,
  (on) => drawing.loading(on),
  () => drawing.fill(),
);
const drawing: Drawing = new Drawing(registry, () => (typeof document === "undefined" ? undefined : document));

/** What the other plugins get (shared/icons.ts `Icons`, its version the key's) */
export const api: Icons = {
  markup: (value: string, base: string): string => drawing.markup(value, base),
  text: (value: string): string => drawing.text(value),
  pick: (into: HTMLElement, options: PickOptions): (() => void) => picker(registry, drawing, into, options),
};

/** The user's sets (`silverware.icons.defineSets`): what was wrong, as one text to show; none where all is well */
export function defineSets(definitions: unknown): string | undefined {
  const value = definitions && typeof definitions === "object" && !Array.isArray(definitions) && "default" in definitions ? (definitions as { default: unknown }).default : definitions;
  const { problems, again } = registry.define(value);
  const lines = [
    ...(problems.length ? [`Silverware Icons: sets not defined: ${problems.join("; ")}`] : []),
    ...(again.length ? [`Silverware Icons: sets defined again (the last definition counts): ${again.join(", ")}`] : []),
  ];
  return lines.length ? lines.join("\n") : undefined;
}

/** Space Lua is loaded (again): the user's sets are made anew, replacing those of before */
export function resetDefinitions(): void {
  registry.anewDefinitions();
}

services.offer(ICONS, api);
