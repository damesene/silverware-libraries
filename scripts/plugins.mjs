// The plugins of the repository, the one list every script reads: a new plugin is written here alone (README.md,
// *Adding a plugin*). Silverware Core first, the library the others need (docs/silverware-core.md). Read by
// scripts/build.mjs (bundles, the files beside them, versions), deploy.mjs, coregate.mjs (each plugin's need of the
// core), versions.mjs, stylevariables.mjs, playground.mjs and the core's gate tests. What cannot read it (REPO.md,
// README.md, the root CLAUDE.md's table, the plugin folders on disk, knip.jsonc's entries of the files beside a bundle,
// .gitattributes' vendored marks) is checked against it by scripts/plugins.test.ts; Playwright, vitest, tsc and CI's
// jobs (scripts/ui-test-groups.mjs) find every plugin's files by their folders. A plugin drawing shared/'s CSS is
// named in scripts/sharedstyles.mjs too, by the templates it takes (data of each template, not a list of the plugins).
//
// Each plugin:
// - `folder`: its folder, `silverware-<name>` (its library page `<folder>/<folder>.md`, its bundle `<folder>/<folder>.js`)
// - `prefix`: its CSS classes', data attributes' and CSS variables' prefix, without the `-`
// - `needsCore`: the core's version (major.minor) the plugin is built against, the oldest it starts with (a core of the
//   same major, that minor or later); every plugin but the core. Raised where the plugin imports an export of the core
//   newer than it (each export's `@since`, scripts/coreneeds.test.ts); its gate is written by scripts/coregate.mjs
// - `styleVariables`: its style page reads the styling API's variables of its own (`--<prefix>-<name>`) beside the
//   shared `--sw-*` (scripts/stylevariables.mjs, which keeps the plugins having fewer than every one)
// - `versionFile`: where its code states its `VERSION` too, checked against its library page (scripts/versions.mjs)
// - `beside`: files bundled beside its bundle, loaded by it when needed (scripts/build.mjs)
// - `copied`: files copied unchanged beside its bundle from a package, loaded by it when needed (scripts/build.mjs)
// - `playground`: its playground page's entry (scripts/playground.mjs)
export const PLUGINS = [
  {
    folder: "silverware-core",
    prefix: "swk",
    versionFile: "silverware-core/src/api.ts",
    // The formulas' engine (Silverware Table and Database import it, its `silverware-core` the core's bundle as a plugin's)
    beside: [{ entry: "silverware-core/src/formulas.ts", outfile: "silverware-core/silverware-core-formulas.js" }],
  },
  { folder: "silverware-table", prefix: "swt", needsCore: "1.0", styleVariables: true, playground: "playground/playground.ts" },
  { folder: "silverware-toolbar", prefix: "swb", needsCore: "1.0", styleVariables: true, playground: "playground/toolbar.ts" },
  { folder: "silverware-tags", prefix: "swg", needsCore: "1.0", styleVariables: true, playground: "playground/tags.ts" },
  {
    folder: "silverware-chart",
    prefix: "swc",
    needsCore: "1.0",
    styleVariables: true,
    // Chart.js (src/chartjs.ts)
    beside: [{ entry: "silverware-chart/src/chartjs.ts", outfile: "silverware-chart/silverware-chart-chartjs.js" }],
  },
  { folder: "silverware-database", prefix: "swd", needsCore: "1.0", styleVariables: true, versionFile: "silverware-database/src/version.ts", playground: "playground/database.ts" },
  { folder: "silverware-icons", prefix: "swi", needsCore: "1.0", styleVariables: true, playground: "playground/icons.ts" },
  { folder: "silverware-layout", prefix: "swl", needsCore: "1.0", styleVariables: true, playground: "playground/layout.ts" },
  { folder: "silverware-assets", prefix: "swa", needsCore: "1.0", styleVariables: true },
  {
    folder: "silverware-assets-pdf",
    prefix: "swa-pdf",
    needsCore: "1.0",
    styleVariables: true,
    // pdf.js and its worker (src/pdfjs/load.ts)
    copied: [
      { from: "node_modules/pdfjs-dist/build/pdf.min.mjs", to: "silverware-assets-pdf/silverware-assets-pdf-pdfjs.js" },
      { from: "node_modules/pdfjs-dist/build/pdf.worker.min.mjs", to: "silverware-assets-pdf/silverware-assets-pdf-pdfjs-worker.js" },
    ],
  },
  {
    folder: "silverware-assets-docx",
    prefix: "swa-docx",
    needsCore: "1.0",
    styleVariables: true,
    // docx-preview and JSZip (src/vendor.ts)
    beside: [{ entry: "silverware-assets-docx/src/vendor.ts", outfile: "silverware-assets-docx/silverware-assets-docx-docxpreview.js" }],
  },
  {
    folder: "silverware-assets-xlsx",
    prefix: "swa-xlsx",
    needsCore: "1.0",
    styleVariables: true,
    // ExcelJS (src/vendor.ts)
    beside: [{ entry: "silverware-assets-xlsx/src/vendor.ts", outfile: "silverware-assets-xlsx/silverware-assets-xlsx-exceljs.js" }],
  },
  {
    folder: "silverware-editor",
    prefix: "swe",
    needsCore: "1.0",
    // CodeMirror (src/vendor.ts)
    beside: [{ entry: "silverware-editor/src/vendor.ts", outfile: "silverware-editor/silverware-editor-codemirror.js" }],
  },
];

/** Each plugin's folder, in the list's order */
export const LIBRARIES = PLUGINS.map((plugin) => plugin.folder);
