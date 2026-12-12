// SilverBullet's own prompts (its confirm, prompt and filter box: a modal of its own) take the focus as they open and
// leave it at nothing, the body, as they go (3.0.0: gone before their answer is given). Asked from a dialog of ours
// (a toolbar deleted, the settings closed with changes kept), the dialog lost its keys: Esc and Tab reached it no
// more, what was typed went nowhere. So the focus goes back where it was as the answer comes, where it is still at
// nothing (a prompt whose answer moved it, SilverBullet's editor focused after its own command, keeps it there).
import { deepActiveElement } from "../../../../shared/shadow.ts";

/** A prompt of the host's answered, the focus given back where it was before it opened where it was left at nothing */
export async function answeredKeepingFocus<T>(asked: () => Promise<T>): Promise<T> {
  const doc = typeof document === "undefined" ? undefined : document;
  const before = doc ? deepActiveElement(doc) : null;
  try {
    return await asked();
  } finally {
    const HtmlElement = doc?.defaultView?.HTMLElement;
    if (doc && HtmlElement && before instanceof HtmlElement && before !== doc.body && before.isConnected) {
      const now = deepActiveElement(doc);
      if (!now || now === doc.body) before.focus({ preventScroll: true });
    }
  }
}
