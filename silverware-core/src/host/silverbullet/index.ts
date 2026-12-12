// The core's binding of SilverBullet, made once as the core's bundle is evaluated (once per window): the host every
// plugin takes (src/host.ts), our widgets kept from SilverBullet's widget menu (src/widgets.ts), SilverBullet's panels
// and editor's area and its markdown shown as written for the page's geometry (src/page.ts), and what the core's API page calls as Space Lua loads:
// SilverBullet's API handed over, its events told; its page's editor and command palette for the editing surfaces
// (src/surfaces.ts); its own elements over the page for the overlays' stack (src/ui/stack.ts); a field of ours revealed
// above the on-screen keyboard, as SilverBullet does for its cursor (src/reveal.ts).
import { provideHost } from "../../host.ts";
import { providePage } from "../../page.ts";
import { provideSurfaces } from "../../surfaces.ts";
import { provideOverlays } from "../../ui/stack.ts";
import { revealFieldsAboveKeyboard } from "../../reveal.ts";
import { keepOwnWidgets } from "../../widgets.ts";
import { servicesLoaded, servicesLoading } from "../../services.ts";
import { editorAreaOf } from "./editorarea.ts";
import { navPanelsOf } from "./navpanels.ts";
import { syntaxModeOf } from "./syntaxmode.ts";
import { overlaysSideOf } from "./overlays.ts";
import { surfacesSideOf } from "./surfaces.ts";
import { keepWidget, type SilverBulletApi, type SilverBulletEvent, silverBulletHost } from "./silverbullet.ts";

const made = silverBulletHost();
provideHost(made.host);
keepOwnWidgets(keepWidget);
// (No document where the bundle is evaluated without a window: nothing to measure)
if (typeof document !== "undefined") {
  providePage({ panels: navPanelsOf(document), editorArea: editorAreaOf(document), syntaxMode: syntaxModeOf(document, (name) => made.host.uiOption(name)) });
  const surfaces = surfacesSideOf(document);
  provideSurfaces(surfaces);
  provideOverlays(overlaysSideOf(surfaces, () => made.host.commands(), (message) => made.host.platform.ui.notify(message)));
  revealFieldsAboveKeyboard(document);
}

/** SilverBullet's API, handed over by the core's API page each load */
export function silverBulletApi(api: SilverBulletApi): void {
  made.handed(api);
}

/** One of SilverBullet's events, told by the core's API page's listeners, with the page it is of where it has one */
export function silverBulletEvent(event: SilverBulletEvent, page?: string): void {
  made.told(event, page);
}

/** Space Lua loads (again; the core's API page's first block): the services' takings of the load before end */
export function silverBulletLoading(): void {
  servicesLoading();
}

/** Space Lua has loaded (the core's API page's last block): a service that does not fit, or is needed and missing, told */
export function silverBulletLoaded(): void {
  servicesLoaded((message) => made.host.platform.ui.notify(message, { type: "error" }));
}
