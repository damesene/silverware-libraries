// @vitest-environment jsdom
// The settings dialog's Markdown tab: a line on top, a section per setting under its heading (what SilverBullet does,
// the box, what on and off give), each box saved as its setting.
import { render } from "preact";
import { describe, expect, it } from "vitest";
import type { SyntaxModeSettings } from "../model/settings.ts";
import { type DialogTabPart } from "./pagedialog.tsx";
import { syntaxTab } from "./syntaxtab.tsx";

/** The tab drawn as the dialog draws it: again as what it reads changes */
function TabView({ tab }: { readonly tab: DialogTabPart }) {
  return <>{tab.view()}</>;
}

/** The tab's panel, drawn as the dialog draws it */
function drawn(tab: DialogTabPart): HTMLElement {
  const panel = document.createElement("div");
  render(<TabView tab={tab} />, panel);
  return panel;
}

describe("the Markdown tab", () => {
  it("says on top that the settings change SilverBullet's own behaviour, then a section per setting", () => {
    const tab = syntaxTab({ hideGrids: true, clickPlacesCursor: true }, async () => undefined);
    const panel = drawn(tab);
    expect(panel.querySelector(".swl-syntax-lead")!.textContent).toBe("These settings change how SilverBullet itself behaves. Turn one off to get SilverBullet's own behaviour back.");
    const sections = [...panel.querySelectorAll(".swl-syntax-section")].map((section) => ({
      heading: section.querySelector("h3")!.textContent,
      box: section.querySelector("label")!.textContent,
      notes: [...section.querySelectorAll(".swl-syntax-note")].map((note) => note.textContent),
    }));
    expect(sections).toEqual([
      { heading: "Links shown as markdown", box: "A click only places the cursor; Ctrl+click opens the link", notes: ["On: a click puts the cursor in the link, to edit it.", "Off (SilverBullet's own): a click opens it."] },
      {
        heading: "Plain markdown view",
        box: "Hide grids in this view",
        notes: ["On: <grid> and <cell> stay plain text, like the rest of the page.", "Off (SilverBullet's own): the grid is drawn under its markdown."],
      },
    ]);
    // (Headed as the dialog's rows are named)
    expect(panel.querySelector("h3")!.classList.contains("swl-dialog-row-name")).toBe(true);
  });

  it("saves each box as its setting, changed only where one differs from what is saved", async () => {
    let saved: SyntaxModeSettings | undefined;
    const tab = syntaxTab({ hideGrids: true, clickPlacesCursor: true }, async (settings) => {
      saved = settings;
      return undefined;
    });
    expect(tab.changed()).toBe(false);
    const panel = drawn(tab);
    const [clicks, hide] = [...panel.querySelectorAll<HTMLInputElement>("input[type=checkbox]")];
    hide!.checked = false;
    hide!.dispatchEvent(new Event("change"));
    expect(tab.changed()).toBe(true);
    await tab.save();
    expect(saved).toEqual({ hideGrids: false, clickPlacesCursor: true });
    clicks!.checked = false;
    clicks!.dispatchEvent(new Event("change"));
    await tab.save();
    expect(saved).toEqual({ hideGrids: false, clickPlacesCursor: false });
  });
});
