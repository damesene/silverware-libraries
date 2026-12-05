// What Silverware Toolbar offers the other plugins (docs/silverware-core.md, *Services* F): actions of their own on its
// bar, defined as a user's custom actions are (its library page, "Custom actions": the same definitions, the same
// checks), offered through Silverware Core's services by its key (`TOOLBAR`). Silverware Assets and Layout take it for
// their buttons; an extension of anyone's alike. Kept by who defined them, not reset as Space Lua loads again: a
// plugin started again defines its own again, replacing them.
import type { ServiceKey } from "./services.ts";

/** What Silverware Toolbar offers */
export type Toolbar = {
  /**
   * Actions of `by`'s (a plugin's title, an extension's name), replacing those it defined before (of a name another
   * defined too, the one defined last counts; the user's custom actions over all); `definitions` as
   * `silverware.toolbar.defineActions` takes them (a definition, a list, or a function given the helpers giving them).
   * What is wrong with any, as one text; undefined where all is well
   */
  defineActions(by: string, definitions: unknown): string | undefined;
};

/** Silverware Toolbar's API as Silverware Core's services offer it (its version: a member added is a minor, one changed a major) */
export const TOOLBAR: ServiceKey<Toolbar> = { name: "toolbar", version: "1.0", title: "Silverware Toolbar" };
