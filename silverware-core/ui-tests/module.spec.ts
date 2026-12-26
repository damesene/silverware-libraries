// One Silverware Core per window (docs/silverware-core.md; one Preact for every plugin, docs/silverware-preact.md): a
// plugin's bundle imports the core as `./silverware-core.js` beside it (scripts/coreexternal.mjs), each gate by
// `js.importFromSpace`; both must be the one module, evaluated once, or a plugin's Preact would be another's.
import { CORE_VERSION, expect, test } from "./helpers.ts";

// A module beside the core importing it as a plugin's bundle does, telling whether a module handed to it is that one
const PROBE = 'import * as core from "./silverware-core.js";\nexport const sameAs = (other) => other.render === core.render && other.signal === core.signal && other.VERSION === core.VERSION;\nexport const version = core.VERSION;\n';

const PAGE = [
  "# Module",
  "",
  'Probe: ${(function() local probe = js.importFromSpace("Library/damesene/swk-probe.js") local core = js.importFromSpace("Library/damesene/silverware-core.js") return (probe.sameAs(core) and "one core " or "two cores ") .. probe.version end)()}',
  "",
].join("\n");

test("a plugin's bundle and the gates share the one core module, its Preact with it", async ({ page, space, libraryFiles }) => {
  await libraryFiles("swk-probe.js", () => PROBE);
  await space.open({ Page: PAGE }, "Page");
  await expect(page.locator("#sb-editor")).toContainText(`Probe: one core ${CORE_VERSION}`);
});
