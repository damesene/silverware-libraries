import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Silverware Core from its source (in SilverBullet the plugins' bundles import its bundle beside theirs)
  resolve: {
    alias: [
      // (The formulas' internals a test needs, for tests alone: scripts/coreexternal.mjs refuses it in a bundle)
      { find: /^silverware-core\/formulas\/testing$/, replacement: fileURLToPath(new URL("./silverware-core/src/formulas/testing.ts", import.meta.url)) },
      { find: /^silverware-core\/formulas$/, replacement: fileURLToPath(new URL("./silverware-core/src/formulas.ts", import.meta.url)) },
      // (Its test host, for tests and the playground alone: scripts/coreexternal.mjs refuses it in a bundle)
      { find: /^silverware-core\/testing$/, replacement: fileURLToPath(new URL("./silverware-core/src/testing.ts", import.meta.url)) },
      { find: /^silverware-core$/, replacement: fileURLToPath(new URL("./silverware-core/src/api.ts", import.meta.url)) },
    ],
  },
  test: {
    include: ["*/src/**/*.test.{ts,tsx}", "shared/**/*.test.{ts,tsx}", "playground/*.test.ts", "scripts/*.test.ts"],
  },
});
