// Whether a write was refused, read alike by the core, the built-in views, the peek and a view of the user's (the kit's
// `isRefused`): one function, in the layer each of them may import.
import type { Refused, Result } from "../core/core.ts";

/** Whether a call wrote nothing, and why (its `cause`) */
export function isRefused(result: Result): result is Refused {
  return !!result && typeof result === "object" && "problem" in result;
}
