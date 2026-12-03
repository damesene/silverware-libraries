// Silverware Core's test host (`silverware-core/testing`), an entry of its own beside src/api.ts: the real host over a
// SilverBullet in memory (src/host/silverbullet/testing.ts), for the plugins' unit tests and the playground alone. No
// plugin's bundle imports it (scripts/coreexternal.mjs refuses it; scripts/coreneeds.test.ts lets tests and the
// playground alone name it); nothing of the core's own files does (src/isolation.test.ts). Its exports carry `@since`
// as the API's do, though a test runs the core from its source and no plugin's need is raised by them.

/**
 * The real host (src/host.ts' `Host`) over a SilverBullet API in memory: `testHost(options)` gives the host with the
 * memory a test reads and changes (its pages, the editor's page and selection, the notifications shown, the places of
 * elements), its API handed over (`hand` anew, as a load of Space Lua) and SilverBullet's events told (`told`)
 * @since 1.0
 */
export { type Notification, type Selection, type TestHost, type TestHostOptions, testHost } from "./host/silverbullet/testing.ts";

/**
 * SilverBullet's API as the core's API page hands it over, and the events it tells: what a test replaces a member of
 * (`overrides`, `hand`) or tells (`told`)
 * @since 1.0
 */
export type { SilverBulletApi, SilverBulletEvent } from "./host/silverbullet/testing.ts";

/**
 * A playground's page laid out as SilverBullet's (CodeMirror's editor in `#sb-main`): the overlays' stack told which is
 * its page's editor (an Esc there no field's of ours) and its own elements over the page, as the core's binding tells
 * them in SilverBullet
 * @since 1.0
 */
export { silverBulletPage } from "./host/silverbullet/testing.ts";
