// What a plugin's bundle takes from Silverware Core's beside it, left out of its own (one module per window): the core
// itself (`silverware-core`, its src/api.ts for tsc, vitest and the playground), its formulas (`silverware-core/formulas`,
// its src/formulas.ts, a file of its own: `./silverware-core-formulas.js`) and Preact, which the core re-exports
// (docs/silverware-preact.md, *Choice*: one copy per window, pinned). A plugin writes Preact's own imports (`preact`,
// `preact/hooks`, JSX's `preact/jsx-runtime`, `@preact/signals`); each is the core's in its bundle. Any other module of
// Preact is refused: bundled, it would be a second copy of Preact, its hooks and signals blind to the core's.
// The core's test host (`silverware-core/testing`) and its formulas' internals for tests (`silverware-core/formulas/testing`)
// are refused too: tests (and the playground, the test host) alone take them.

/** Preact's modules the core re-exports, each name of them an export of src/api.ts (scripts/coreneeds.test.ts) */
export const PREACT_MODULES = ["preact", "preact/hooks", "preact/jsx-runtime", "@preact/signals"];

const CORE = "./silverware-core.js";
// The core's formulas, a file of their own beside it (silverware-core/src/formulas.ts): loaded by a plugin importing them alone
const FORMULAS = "./silverware-core-formulas.js";
const PREACT = /^(preact|@preact\/[^/]+)(\/.*)?$/;

// The core's test host (silverware-core/src/testing.ts): a SilverBullet in memory, for tests and the playground alone
const TESTING = /^silverware-core\/testing$/;
const testingRefused = () => ({
  errors: [{ text: "silverware-core/testing is Silverware Core's test host (a SilverBullet in memory), for unit tests and the playground alone: a plugin's bundle never imports it" }],
});
// Its formulas' internals a test needs (silverware-core/src/formulas/testing.ts)
const FORMULAS_TESTING = /^silverware-core\/formulas\/testing$/;
const formulasTestingRefused = () => ({
  errors: [{ text: "silverware-core/formulas/testing is the formulas' internals for unit tests alone: a plugin's bundle never imports it" }],
});

const refused = (path) => ({ errors: [{ text: `${path} is not re-exported by Silverware Core (${PREACT_MODULES.join(", ")}): bundled, it would be a second Preact` }] });

/** esbuild's plugin for a plugin's bundle (never the core's own, which bundles Preact) */
export const coreBeside = {
  name: "silverware-core",
  setup(build) {
    build.onResolve({ filter: /^silverware-core$/ }, () => ({ path: CORE, external: true }));
    build.onResolve({ filter: /^silverware-core\/formulas$/ }, () => ({ path: FORMULAS, external: true }));
    build.onResolve({ filter: TESTING }, testingRefused);
    build.onResolve({ filter: FORMULAS_TESTING }, formulasTestingRefused);
    build.onResolve({ filter: PREACT }, ({ path }) => (PREACT_MODULES.includes(path) ? { path: CORE, external: true } : refused(path)));
  },
};

/** esbuild's plugin for the playground, whose pages bundle the core from its source: Preact's other modules refused alike
 * in our code (Preact's own packages import theirs, `@preact/signals` its `@preact/signals-core`) */
export const preactOfCore = {
  name: "preact-of-core",
  setup(build) {
    build.onResolve({ filter: PREACT }, ({ path, importer }) =>
      PREACT_MODULES.includes(path) || /[\\/]node_modules[\\/]/.test(importer) ? undefined : refused(path),
    );
  },
};
