// Serves a page that runs the libraries without SilverBullet, on mock data:
//   npm run playground
import * as esbuild from "esbuild";
import { writeFileSync } from "node:fs";
import { preactOfCore } from "./coreexternal.mjs";
import { iconFiles } from "./icons/index.mjs";
import { PLUGINS } from "./plugins.mjs";

// Silverware Icons' sets beside the icons playground's bundle (the manifest is src/'s, committed)
for (const { path, text } of iconFiles()) if (!path.endsWith(".ts")) writeFileSync(`playground/${path.split("/").pop()}`, text);

const port = Number(process.env.PORT ?? 8000);
// HOST=0.0.0.0 serves it to the local network too (e.g. to try it on a phone)
const host = process.env.HOST ?? "127.0.0.1";

const ctx = await esbuild.context({
  // Each plugin's playground page (its `playground`, scripts/plugins.mjs)
  entryPoints: PLUGINS.flatMap((plugin) => (plugin.playground ? [plugin.playground] : [])),
  outdir: "playground",
  bundle: true,
  format: "esm",
  target: "es2022",
  sourcemap: true,
  write: false,
  loader: { ".md": "text" },
  // Silverware Core from its source, bundled into each page (one per page, as one per window in SilverBullet); its test
  // host too, a SilverBullet in memory (refused in a plugin's bundle)
  alias: {
    "silverware-core": "./silverware-core/src/api.ts",
    "silverware-core/formulas": "./silverware-core/src/formulas.ts",
    "silverware-core/testing": "./silverware-core/src/testing.ts",
  },
  plugins: [preactOfCore],
  logLevel: "info",
});
await ctx.watch();
await ctx.serve({ servedir: "playground", host, port });
console.log(`Playground: http://localhost:${port}/`);
