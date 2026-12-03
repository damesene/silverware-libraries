// SilverBullet's side of the overlays' stack (src/ui/stack.ts): its own elements laid over the page, which a press in
// is not beside an overlay of ours (its modal box: a prompt, a confirmation; its notifications), as Silverware
// Database's peek kept them until step 7, unit 8 (its `ModuleHost.overPage`, seen in 3.0.0); its page's editor (an Esc
// there is no field's of ours: the surfaces' side says which it is); a shortcut of its own pressed in an overlay, which
// keeps every key from it, said to do nothing there (shared/silverbullet/keptkeys.ts, of its commands). The core's
// binding hands it as it loads (index.ts).
import { keptKeys } from "../../../../shared/silverbullet/keptkeys.ts";
import type { SurfacesSide } from "../../surfaces.ts";
import type { OverlaysSide } from "../../ui/stack.ts";

const OWN_SELECTOR = ".sb-modal-box, .sb-notifications, .sb-notification";

/** SilverBullet's own elements over the page, its page's editor (by its surfaces' side), the keys kept from it told */
export function overlaysSideOf(surfaces?: Pick<SurfacesSide, "pageOf">, commands?: () => unknown, tell?: (message: string) => void): OverlaysSide {
  const keyKept = keptKeys(commands, tell);
  return {
    ...(surfaces ? { isPageEditor: (node: Node) => !!surfaces.pageOf(node) } : {}),
    ...(keyKept ? { keyKept } : {}),
    ownsNode: (node) => {
      const element = node.nodeType === 1 ? (node as Element) : node.parentElement;
      return !!element?.closest(OWN_SELECTOR);
    },
  };
}
