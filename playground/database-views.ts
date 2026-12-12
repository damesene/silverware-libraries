// The playground's own view, written against the view API alone (core/view.ts, its types only), as a user's own view
// is, so the playground tries that API too: the raw data a view gets.
import { h } from "preact";
import type { ViewDefinition } from "../silverware-database/src/core/view.ts";

export const DEBUG_VIEWS: readonly ViewDefinition[] = [
  {
    name: "raw",
    label: "Raw",
    // (Its items drawn without their colors)
    colors: false,
    icon: "{}",
    settings: [{ key: "indent", label: "Indent", hint: "Spaces of the JSON's indent", control: "number", default: 2 }],
    component: ({ host }) =>
      h("pre", { class: "dbg-raw" }, JSON.stringify({ database: host.database.value, items: host.items.value }, null, Number(host.setting("indent")) || 0)),
  },
];
