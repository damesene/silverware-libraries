// The core's binding of SilverBullet, made once as the core's bundle is evaluated (once per window): the host every
// plugin takes (src/host.ts), our widgets kept from SilverBullet's widget menu (src/widgets.ts), and what the core's
// API page calls as Space Lua loads: SilverBullet's API handed over, its events told.
import { provideHost } from "../../host.ts";
import { keepOwnWidgets } from "../../widgets.ts";
import { keepWidget, type SilverBulletApi, type SilverBulletEvent, silverBulletHost } from "./silverbullet.ts";

const made = silverBulletHost();
provideHost(made.host);
keepOwnWidgets(keepWidget);

/** SilverBullet's API, handed over by the core's API page each load */
export function silverBulletApi(api: SilverBulletApi): void {
  made.handed(api);
}

/** One of SilverBullet's events, told by the core's API page's listeners, with the page it is of where it has one */
export function silverBulletEvent(event: SilverBulletEvent, page?: string): void {
  made.told(event, page);
}
