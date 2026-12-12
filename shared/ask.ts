// A question answered yes or no: the platform's own (`ui.ask`, SilverBullet's confirmation), else the browser's
// (a playground, a test's document). One for every plugin's settings and deletes.
import type { Platform } from "./platform.ts";

/** Whether the user said yes; `destructive` where the yes takes something away (shown so where the platform can) */
export async function confirmed(ui: Pick<Platform["ui"], "ask">, question: string, options: { readonly destructive?: boolean; readonly win?: Window | null } = {}): Promise<boolean> {
  if (ui.ask) return !!(await (options.destructive ? ui.ask(question, { destructive: true }) : ui.ask(question)));
  return (options.win ?? globalThis).confirm?.(question) ?? false;
}
