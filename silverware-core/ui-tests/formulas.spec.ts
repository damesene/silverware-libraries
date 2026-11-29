// The formulas' engine is a file of its own beside the core's (docs/silverware-core.md, *Services* G): loaded by
// Silverware Table and Database, which import it, and by nothing else, so a space without them loads none of it.
import type { Page } from "@playwright/test";
import { commandDefined } from "../../scripts/ui-test-helpers.ts";
import { expect, test } from "./helpers.ts";

const FORMULAS = /\/silverware-core-formulas\.js(\?|$)/;
const CORE = /\/silverware-core\.js(\?|$)/;

/** Every script's URL the page imports from now on (a file of the space fetched otherwise, by its sync, aside) */
function requested(page: Page): string[] {
  const urls: string[] = [];
  // (The context's: a request of a service worker too)
  page.context().on("request", (request) => void (request.resourceType() === "script" && urls.push(request.url())));
  return urls;
}

test("a space with Silverware Table loads the formulas' file beside the core's", async ({ page, space }) => {
  // (What tells the next test's request is not there by its absence alone)
  const urls = requested(page);
  await space.open({ Page: "# Page\n" }, "Page");
  await commandDefined(page, "Silverware Table: Settings");
  expect(urls.some((url) => CORE.test(url))).toBe(true);
  expect(urls.some((url) => FORMULAS.test(url))).toBe(true);
});

test("a space without Silverware Table and Database loads no formulas' file, the other plugins started", async ({ page, space, libraryFiles }) => {
  // (Their pages that load their bundles gone: the space as if they were not installed)
  for (const name of ["silverware-table-init.md", "silverware-table-api.md", "silverware-database-init.md", "silverware-database-api.md"]) await libraryFiles(name, () => undefined);
  const urls = requested(page);
  await space.open({ Page: "# Page\n" }, "Page");
  await commandDefined(page, "Silverware Toolbar: Settings");
  await commandDefined(page, "Silverware Tags: Manager");
  expect(urls.some((url) => CORE.test(url))).toBe(true);
  expect(urls.filter((url) => FORMULAS.test(url))).toEqual([]);
});
