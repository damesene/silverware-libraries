// The core's binding of SilverBullet, made once as the core's bundle is evaluated (once per window): the host every
// plugin takes (src/host.ts), our widgets kept from SilverBullet's widget menu (src/widgets.ts), SilverBullet's panels
// and editor's area for the page's geometry (src/page.ts), and what the core's API page calls as Space Lua loads:
// SilverBullet's API handed over, its events told; its page's editor and command palette for the editing surfaces
// (src/surfaces.ts); its own elements over the page for the overlays' stack (src/ui/stack.ts).
import { provideHost } from "../../host.ts";
import { providePage } from "../../page.ts";
import { provideSurfaces } from "../../surfaces.ts";
import { provideOverlays } from "../../ui/stack.ts";
import { keepOwnWidgets } from "../../widgets.ts";
import { editorAreaOf } from "./editorarea.ts";
import { navPanelsOf } from "./navpanels.ts";
import { overlaysSideOf } from "./overlays.ts";
import { surfacesSideOf } from "./surfaces.ts";
import { keepWidget, type SilverBulletApi, type SilverBulletEvent, silverBulletHost } from "./silverbullet.ts";

const made = silverBulletHost();
provideHost(made.host);
keepOwnWidgets(keepWidget);
// (No document where the bundle is evaluated without a window: nothing to measure)
if (typeof document !== "undefined") {
  providePage({ panels: navPanelsOf(document), editorArea: editorAreaOf(document) });
  const surfaces = surfacesSideOf(document);
  provideSurfaces(surfaces);
  provideOverlays(overlaysSideOf(surfaces, () => made.host.commands(), (message) => made.host.platform.ui.notify(message)));
}

/** SilverBullet's API, handed over by the core's API page each load */
export function silverBulletApi(api: SilverBulletApi): void {
  made.handed(api);
}

/** One of SilverBullet's events, told by the core's API page's listeners, with the page it is of where it has one */
export function silverBulletEvent(event: SilverBulletEvent, page?: string): void {
  made.told(event, page);
}
