// Silverware Core's bundle (silverware-core.js): one module per window, imported by every plugin's bundle and by its
// API page's gate (`js.importFromSpace`), evaluated once (docs/silverware-core.md, *Probes*). Exports what api.ts
// does: the plugins' bundles take this file as their `silverware-core` module; and its binding of SilverBullet
// (src/host/silverbullet/), what the core's API page hands SilverBullet's API and its events to.
export * from "./api.ts";
export { silverBulletApi, silverBulletEvent, silverBulletLoaded, silverBulletLoading } from "./host/silverbullet/index.ts";
