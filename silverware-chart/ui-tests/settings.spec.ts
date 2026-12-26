// Silverware Chart's settings dialog, opened by its command: a module turned off, saved into the configuration page,
// shown off as the page has reloaded.
import { runCommand, savedLuaRunning } from "../../scripts/ui-test-helpers.ts";
import { expect, savedConfig, test } from "./helpers.ts";

test("Silverware Chart: Settings opens the dialog; a module switched off is saved and shown off after the reload", async ({ page, open }) => {
  await open("# Settings\n\nText.\n");
  await runCommand(page, "Silverware Chart: Settings");
  const dialog = page.getByRole("dialog", { name: "Silverware Chart settings" });
  await expect(dialog.getByRole("textbox", { name: /^Default height/ })).toHaveValue("300px");
  await dialog.getByRole("tab", { name: "Modules" }).click();
  const insert = dialog.getByRole("switch", { name: /^Insert a chart/ });
  await expect(insert).toBeChecked();
  await insert.uncheck();
  await expect(dialog.getByText("They apply once the page reloads.")).toBeVisible();
  await Promise.all([page.waitForEvent("load"), dialog.getByRole("button", { name: "Save and reload" }).click()]);
  await expect.poll(savedConfig).toContain('config.set("silverware.chart.modules.insert.enabled", false)');
  // Read anew as the dialog opens again
  await savedLuaRunning(page);
  await runCommand(page, "Silverware Chart: Settings");
  await dialog.getByRole("tab", { name: "Modules" }).click();
  await expect(dialog.getByRole("switch", { name: /^Insert a chart/ })).not.toBeChecked();
  await expect(dialog.getByRole("switch", { name: /^Mermaid charts/ })).toBeChecked();
});
