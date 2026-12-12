// The Markdown tab of the settings dialog: how the page's markdown is met, two settings each changing what SilverBullet
// itself does (off: SilverBullet's own, said so on top and in each note). A click on a link shown as its markdown (the
// caret in it, or all of them in the plain markdown view) placing the cursor alone, and, in the plain markdown view
// (Editor: Toggle Markdown Syntax Rendering), its grids hidden. Each under a heading of when it applies, a sentence of
// what SilverBullet does then, the box as what we do, and what on and off give. Saved on Save, as every tab. Drawn by
// the dialog (Preact) from its state, each box's tick (a signal: the dialog's Save follows it).
import { signal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import type { SyntaxModeSettings } from "../model/settings.ts";
import type { DialogTabPart } from "./pagedialog.tsx";

export function syntaxTab(settings: SyntaxModeSettings, save: (settings: SyntaxModeSettings) => Promise<string | undefined>): DialogTabPart {
  const ticked = signal({ clickPlacesCursor: settings.clickPlacesCursor, hideGrids: settings.hideGrids });
  const current = (): SyntaxModeSettings => ({ hideGrids: ticked.value.hideGrids, clickPlacesCursor: ticked.value.clickPlacesCursor });
  // A setting's section: its heading (as the dialog's other tabs name their rows), what SilverBullet does, the box, the notes
  const section = (heading: string, sentence: string, which: keyof SyntaxModeSettings, label: string, ...notes: string[]): ComponentChildren => (
    <section class="swl-syntax-section">
      <h3 class="swl-dialog-row-name swl-syntax-heading">{heading}</h3>
      <p class="swl-syntax-text">{sentence}</p>
      <label class="swl-syntax-check">
        <input
          type="checkbox"
          checked={ticked.value[which]}
          onChange={(event) => (ticked.value = { ...ticked.peek(), [which]: event.currentTarget.checked })}
        />
        {label}
      </label>
      {notes.map((note) => (
        <p key={note} class="swl-syntax-note">
          {note}
        </p>
      ))}
    </section>
  );
  return {
    id: "markdown",
    title: "Markdown",
    class: "swl-syntax",
    view: () => (
      <>
        <p class="swl-syntax-lead">These settings change how SilverBullet itself behaves. Turn one off to get SilverBullet's own behaviour back.</p>
        {section(
          "Links shown as markdown",
          "A link shows as markdown while the cursor is in it, and in the plain markdown view. SilverBullet opens it on a click there too, which makes it hard to edit.",
          "clickPlacesCursor",
          "A click only places the cursor; Ctrl+click opens the link",
          "On: a click puts the cursor in the link, to edit it.",
          "Off (SilverBullet's own): a click opens it.",
        )}
        {section(
          "Plain markdown view",
          "SilverBullet can show a page as plain markdown, without formatting (command Editor: Toggle Markdown Syntax Rendering). It still draws grids there, under their markdown.",
          "hideGrids",
          "Hide grids in this view",
          "On: <grid> and <cell> stay plain text, like the rest of the page.",
          "Off (SilverBullet's own): the grid is drawn under its markdown.",
        )}
      </>
    ),
    changed: () => current().hideGrids !== settings.hideGrids || current().clickPlacesCursor !== settings.clickPlacesCursor,
    save: () => save(current()),
  };
}
