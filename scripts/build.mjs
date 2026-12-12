// Bundles each library's src/index.ts into the .js file next to its library page.
// --check builds in memory and fails when a committed bundle differs from its sources, or a style page's shared block
// from its template (scripts/sharedstyles.mjs). Both fail where a plugin's version has no changelog entry (scripts/versions.mjs), and
// --check where a plugin's gate of Silverware Core is not as scripts/coregate.mjs writes it, or an API page's block telling
// a definition's mistake not as scripts/definenotice.mjs writes it.
import * as esbuild from "esbuild";
import { readFile, writeFile } from "node:fs/promises";
import { coreBeside } from "./coreexternal.mjs";
import { coreGates } from "./coregate.mjs";
import { definitionNotices } from "./definenotice.mjs";
import { iconFiles } from "./icons/index.mjs";
import { LIBRARIES, PLUGINS } from "./plugins.mjs";
import { sharedStyles } from "./sharedstyles.mjs";
import { checkVersions } from "./versions.mjs";

const libraries = LIBRARIES;
// Files bundled beside a library's and copied beside it from a package, loaded by it when needed (each plugin's `beside`
// and `copied`, scripts/plugins.mjs)
const beside = PLUGINS.flatMap((plugin) => plugin.beside ?? []);
const copied = PLUGINS.flatMap((plugin) => plugin.copied ?? []);
const watch = process.argv.includes("--watch");
const check = process.argv.includes("--check");

let stale = 0;
for (const { entry, outfile, name } of [...libraries.map((name) => ({ entry: `${name}/src/index.ts`, outfile: `${name}/${name}.js`, name })), ...beside.map((file) => ({ ...file, name: file.entry }))]) {
  const options = {
    entryPoints: [entry],
    outfile,
    bundle: true,
    format: "esm",
    target: "es2022",
    // SilverBullet downloads the bundle as committed: as small as it can be (the playground and tests use src/)
    minify: true,
    legalComments: "inline",
    logLevel: check ? "warning" : "info",
    // A plugin's `silverware-core` and Preact are the core's bundle beside its own, imported as it is (one module per
    // window: scripts/coreexternal.mjs)
    plugins: name === "silverware-core" ? [] : [coreBeside],
  };
  if (watch) {
    const ctx = await esbuild.context(options);
    await ctx.watch();
  } else if (check) {
    const result = await esbuild.build({ ...options, write: false });
    const built = result.outputFiles[0].text;
    // The working copy may have CRLF line endings on Windows; git commits LF
    const committed = (await readFile(options.outfile, "utf8").catch(() => "")).replaceAll("\r\n", "\n");
    if (built !== committed) {
      console.error(`${options.outfile} does not match ${name}: run npm run build`);
      stale++;
    }
  } else {
    await esbuild.build(options);
  }
}
// The files copied from packages, as the package installed has them
for (const { from, to } of copied) {
  const text = (await readFile(from, "utf8")).replaceAll("\r\n", "\n");
  if (check) {
    const committed = (await readFile(to, "utf8").catch(() => "")).replaceAll("\r\n", "\n");
    if (committed !== text) {
      console.error(`${to} does not match ${from}: run npm run build`);
      stale++;
    }
  } else await writeFile(to, text);
}
// Silverware Icons' sets beside its bundle and its manifest (scripts/icons/index.mjs), made from the packages as installed
for (const { path, text } of iconFiles()) {
  if (check) {
    const committed = (await readFile(path, "utf8").catch(() => "")).replaceAll("\r\n", "\n");
    if (committed !== text) {
      console.error(`${path} does not match its set's sources: run npm run build`);
      stale++;
    }
  } else await writeFile(path, text);
}
// The CSS of what shared/ draws, in each plugin's style page (scripts/sharedstyles.mjs)
stale += await sharedStyles(check);
// A mistake in a definition told alike, a block in each API page defining define… functions (scripts/definenotice.mjs)
stale += await definitionNotices(check);
// Silverware Core's gate in each plugin's API page (scripts/coregate.mjs)
stale += await coreGates(check);
// Each plugin's version and its changelog's entry (scripts/versions.mjs)
if (!watch) stale += await checkVersions(libraries);
if (stale) process.exit(1);
