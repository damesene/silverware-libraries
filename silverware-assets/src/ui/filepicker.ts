// The browser's picker of the device's files, opened from a dialog (the insert dialog's Browse…): a hidden input of
// files put in the body, clicked, taken away once it gives what was picked. No island: the browser draws the picker.
import { el } from "../../../shared/elements.ts";

/** The device's files picked (several), told as the picker gives them */
export function pickFiles(doc: Document, picked: (files: readonly File[]) => void): void {
  const input = el(doc, "input", { attrs: { type: "file", multiple: "" } });
  input.hidden = true;
  input.addEventListener("change", () => {
    const files = [...(input.files ?? [])];
    input.remove();
    picked(files);
  });
  doc.body.append(input);
  input.click();
}
