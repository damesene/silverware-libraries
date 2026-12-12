// @vitest-environment jsdom
// The settings dialog's Alignment tab: a row per kind registered, the default written as none, and the saved
// defaults of kinds not registered now (their plugin not loaded) kept as the rows shown are saved.
import { render } from "preact";
import { describe, expect, it } from "vitest";
import { type DialogTabPart } from "./pagedialog.tsx";
import { alignTab } from "./aligntab.tsx";

/** The tab drawn as the dialog draws it: again as what it reads changes */
function TabView({ tab }: { readonly tab: DialogTabPart }) {
  return <>{tab.view()}</>;
}

const KINDS = [
  { key: "silverware-table/table", kind: { id: "table", name: "Table", align: "center" as const } },
  { key: "silverware-assets/preview", kind: { id: "preview", name: "File: preview", align: "left" as const } },
];

describe("the Alignment tab", () => {
  it("saves the rows shown, a kind's own default as none, and keeps the saved ones of kinds not registered", async () => {
    let saved: Readonly<Record<string, string>> | undefined;
    const tab = alignTab(KINDS, { "silverware-chart/chart": "right", "silverware-assets/preview": "center" }, async (alignments) => {
      saved = alignments;
      return undefined;
    });
    const panel = document.createElement("div");
    render(<TabView tab={tab} />, panel);
    const selects = [...panel.querySelectorAll("select")];
    expect(selects.map((select) => select.value)).toEqual(["", "center"]);
    expect(tab.changed()).toBe(false);
    selects[0]!.value = "right";
    selects[0]!.dispatchEvent(new Event("change"));
    selects[1]!.value = "";
    selects[1]!.dispatchEvent(new Event("change"));
    expect(tab.changed()).toBe(true);
    await tab.save();
    expect(saved).toEqual({ "silverware-chart/chart": "right", "silverware-table/table": "right" });
  });
});
